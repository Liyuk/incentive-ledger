from __future__ import annotations

from dataclasses import dataclass, field
from datetime import timedelta

from .models import (
    CampaignVersion,
    InboundEvent,
    RiskAssessment,
    RiskDecision,
    format_iso,
    parse_iso,
)

RISK_RULE_VERSION = "risk_v3.2"


@dataclass
class RiskEngine:
    """Explainable risk governance chain returning replayable decision records
    and two-sided expected_risk_cost estimates.
    """

    rule_version: str = RISK_RULE_VERSION
    user_events_by_device: dict[str, set[str]] = field(default_factory=dict)
    user_events_by_ip: dict[str, list[tuple[str, str]]] = field(default_factory=dict)
    user_events_by_payment: dict[str, set[str]] = field(default_factory=dict)
    referral_edges: dict[str, set[str]] = field(default_factory=dict)  # referrer -> {invitees}
    assessments: list[RiskAssessment] = field(default_factory=list)

    def record_signals(self, event: InboundEvent, referrer_id: str | None = None) -> None:
        if event.device_id:
            self.user_events_by_device.setdefault(event.device_id, set()).add(event.user_id)
        if event.ip_subnet:
            self.user_events_by_ip.setdefault(event.ip_subnet, []).append(
                (event.occurred_at, event.user_id)
            )
        if event.payment_fingerprint:
            self.user_events_by_payment.setdefault(event.payment_fingerprint, set()).add(
                event.user_id
            )
        effective_ref = referrer_id or event.referrer_id
        if effective_ref:
            self.referral_edges.setdefault(effective_ref, set()).add(event.user_id)

    def _has_referral_cycle(self, start_user: str, referrer_id: str | None) -> list[str] | None:
        if not referrer_id:
            return None
        if referrer_id == start_user:
            return [start_user, start_user]
        # Check if start_user can reach referrer_id (meaning adding referrer_id -> start_user forms a cycle)
        visited: set[str] = set()
        stack: list[tuple[str, list[str]]] = [(start_user, [start_user])]
        while stack:
            node, path = stack.pop()
            if node == referrer_id:
                return [referrer_id] + path
            if node in visited:
                continue
            visited.add(node)
            for nxt in sorted(self.referral_edges.get(node, set())):
                if nxt not in visited:
                    stack.append((nxt, path + [nxt]))
        return None

    def compute_expected_risk_cost(
        self,
        *,
        exposed_budget_cents: int,
        lost_customer_value_cents: int,
        abuse_probability_bps: int,
        false_positive_probability_bps: int,
    ) -> int:
        """expected_risk_cost = abuse_prob * exposed_budget + fp_prob * lost_customer_value"""
        return (
            abuse_probability_bps * exposed_budget_cents
            + false_positive_probability_bps * lost_customer_value_cents
        ) // 10_000

    def evaluate(
        self,
        *,
        event: InboundEvent,
        campaign: CampaignVersion,
        exposed_budget_cents: int,
        decided_at: str,
        referrer_id: str | None = None,
        estimated_ltv_cents: int = 12_000,
    ) -> RiskAssessment:
        effective_ref = referrer_id or event.referrer_id
        self.record_signals(event, referrer_id=effective_ref)
        if event.referrer_id and event.referrer_id != effective_ref:
            self.record_signals(event, referrer_id=event.referrer_id)

        score = 5
        reasons: list[str] = []

        # 1. Self-referral / cycle check across resolved and incoming referral edges
        candidate_refs = []
        for candidate in (effective_ref, event.referrer_id):
            if candidate and candidate not in candidate_refs:
                candidate_refs.append(candidate)
        for cand_ref in candidate_refs:
            cycle = self._has_referral_cycle(event.user_id, cand_ref)
            if cycle is not None:
                score += 65
                reasons.append(f"self_referral_loop:{'->'.join(cycle)}")
                break

        # 2. Device cluster density check
        if event.device_id:
            users_on_dev = self.user_events_by_device.get(event.device_id, set())
            if len(users_on_dev) >= 3:
                score += 42
                reasons.append(
                    f"device_cluster_burst:{len(users_on_dev)}_accounts_on_{event.device_id}"
                )
            elif len(users_on_dev) == 2 and effective_ref in users_on_dev:
                score += 35
                reasons.append(f"shared_device_referral:{event.device_id}")

        # 3. IP subnet 60-minute velocity check
        if event.ip_subnet:
            now = parse_iso(event.occurred_at)
            cutoff = now - timedelta(minutes=60)
            recent_users = {
                uid
                for ts, uid in self.user_events_by_ip.get(event.ip_subnet, [])
                if cutoff <= parse_iso(ts) <= now
            }
            if len(recent_users) >= 4:
                score += 35
                reasons.append(
                    f"ip_velocity_burst:{len(recent_users)}_users_60m_{event.ip_subnet}"
                )
            elif len(recent_users) == 3:
                score += 20
                reasons.append(
                    f"ip_velocity_elevated:{len(recent_users)}_users_60m_{event.ip_subnet}"
                )

        # 4. Shared payment instrument across multiple accounts
        if event.payment_fingerprint:
            pay_users = self.user_events_by_payment.get(event.payment_fingerprint, set())
            if len(pay_users) >= 3:
                score += 35
                reasons.append(
                    f"shared_payment_instrument:{len(pay_users)}_accounts_{event.payment_fingerprint}"
                )

        score = min(100, score)
        if not reasons:
            reasons.append("clean_signals")

        # Graduated governance decision + two-sided expected risk cost
        if score >= 85:
            decision = RiskDecision.FREEZE if cycle or score >= 90 else RiskDecision.BLOCK
            abuse_bps = 9200
            fp_bps = 250
            expiry = format_iso(parse_iso(decided_at) + timedelta(days=14))
        elif score >= 60:
            decision = RiskDecision.BLOCK
            abuse_bps = 7500
            fp_bps = 600
            expiry = format_iso(parse_iso(decided_at) + timedelta(days=7))
        elif score >= 35:
            decision = RiskDecision.REVIEW
            abuse_bps = 4500
            fp_bps = 1200
            expiry = format_iso(parse_iso(decided_at) + timedelta(days=3))
        else:
            decision = RiskDecision.ALLOW
            abuse_bps = 200
            fp_bps = 50
            expiry = None

        expected_cost = self.compute_expected_risk_cost(
            exposed_budget_cents=exposed_budget_cents,
            lost_customer_value_cents=estimated_ltv_cents,
            abuse_probability_bps=abuse_bps,
            false_positive_probability_bps=fp_bps,
        )

        assessment = RiskAssessment(
            risk_id=f"risk_{len(self.assessments) + 1:05d}",
            user_id=event.user_id,
            order_id=event.order_id,
            campaign_id=campaign.campaign_id,
            risk_score=score,
            risk_reasons=reasons,
            rule_version=self.rule_version,
            decision=decision,
            action_expiry=expiry,
            exposed_budget_cents=exposed_budget_cents,
            lost_customer_value_cents=estimated_ltv_cents,
            abuse_probability_bps=abuse_bps,
            false_positive_probability_bps=fp_bps,
            expected_risk_cost_cents=expected_cost,
            decided_at=decided_at,
        )
        self.assessments.append(assessment)
        return assessment
