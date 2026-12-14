from __future__ import annotations

from typing import Any

from .economics import optimize_budget_allocation
from .engine import IncentiveKernel
from .models import (
    CampaignStatus,
    CampaignVersion,
    DiffStatus,
    EntitlementBucket,
    GrantStatus,
    LedgerBoundaryViolationError,
    LedgerError,
    ProposalRecord,
    ProposalStatus,
    require_int_minor,
)

MCP_TOOL_CATALOG: list[dict[str, Any]] = [
    {
        "name": "trace_entitlement_timeline",
        "risk_level": "safe",
        "mode": "read_only",
        "description": "Trace complete Fact -> Attribution -> Risk -> Budget -> Lot -> Diff chain for a user.",
        "parameters": {"user_id": "string"},
    },
    {
        "name": "explain_ineligibility",
        "risk_level": "safe",
        "mode": "read_only",
        "description": "Explain why an order or event was quarantined, blocked, or auto-paused.",
        "parameters": {"entity_id": "string (event_id or order_id)"},
    },
    {
        "name": "inspect_reconciliation_diffs",
        "risk_level": "safe",
        "mode": "read_only",
        "description": "List typed ReconciliationDiff work items filtered by status or diff_type.",
        "parameters": {"status": "string | null", "diff_type": "string | null"},
    },
    {
        "name": "simulate_budget_impact",
        "risk_level": "safe",
        "mode": "read_only",
        "description": "Simulate constrained diminishing-returns budget allocation across campaigns.",
        "parameters": {"total_budget_cents": "integer", "max_risk_exposure_bps": "integer"},
    },
    {
        "name": "propose_manual_adjustment",
        "risk_level": "proposal_only",
        "mode": "pending_approval",
        "description": "Create a PENDING_APPROVAL entitlement adjustment draft requiring human approver_id.",
        "parameters": {
            "user_id": "string",
            "bucket": "string",
            "delta_amount": "integer",
            "campaign_id": "string",
            "reason": "string",
            "proposer_id": "string",
        },
    },
    {
        "name": "propose_campaign_version",
        "risk_level": "proposal_only",
        "mode": "pending_approval",
        "description": "Draft a new immutable CampaignVersion pending human approval before activation.",
        "parameters": {
            "campaign_id": "string",
            "new_rule_version": "string",
            "reward_amount": "integer",
            "min_order_cents": "integer",
            "effective_from": "ISO-8601",
            "effective_until": "ISO-8601",
            "reason": "string",
            "proposer_id": "string",
        },
    },
    {
        "name": "propose_review_resolution",
        "risk_level": "proposal_only",
        "mode": "pending_approval",
        "description": "Propose resolution for an open ReconciliationDiff or FROZEN grant pending human sign-off.",
        "parameters": {
            "target_id": "string (diff_id or grant_id)",
            "resolution_action": "unfreeze_grant | reverse_frozen_grant | mark_adjusted | dismiss_diff",
            "reason": "string",
            "proposer_id": "string",
        },
    },
]


class ProposalSurface:
    """Read + Proposal-Only MCP / Agent adapter enforcing human approval before any state commit."""

    def __init__(self, kernel: IncentiveKernel) -> None:
        self.kernel = kernel

    def list_tools(self) -> list[dict[str, Any]]:
        return list(MCP_TOOL_CATALOG)

    # --- Safe Read / Diagnostic Tools ---
    def trace_entitlement_timeline(self, user_id: str) -> dict[str, Any]:
        return self.kernel.trace_user_timeline(user_id)

    def explain_ineligibility(self, entity_id: str) -> dict[str, Any]:
        matches = [
            rec.to_dict()
            for rec in self.kernel.ineligibility_log
            if rec.external_event_id == entity_id or rec.order_id == entity_id
        ]
        diffs = [
            d.to_dict()
            for d in self.kernel.attribution_gate.diffs
            if d.entity_id == entity_id or d.order_id == entity_id
        ]
        risks = [
            r.to_dict()
            for r in self.kernel.risk_engine.assessments
            if r.order_id == entity_id or r.user_id == entity_id
        ]
        return {
            "query": entity_id,
            "ineligibility_records": matches,
            "reconciliation_diffs": diffs,
            "risk_assessments": risks,
        }

    def inspect_reconciliation_diffs(
        self,
        *,
        status: str | None = None,
        diff_type: str | None = None,
    ) -> list[dict[str, Any]]:
        res = []
        for d in self.kernel.attribution_gate.diffs:
            if status and d.status.value != status:
                continue
            if diff_type and d.diff_type.value != diff_type:
                continue
            res.append(d.to_dict())
        return res

    def simulate_budget_impact(
        self,
        *,
        total_budget_cents: int,
        max_risk_exposure_bps: int = 2500,
    ) -> dict[str, Any]:
        require_int_minor(total_budget_cents, "total_budget_cents")
        return optimize_budget_allocation(
            total_budget_cents=total_budget_cents,
            max_risk_exposure_bps=max_risk_exposure_bps,
        )

    # --- Proposal-Only Write Tools (NEVER mutate S-grade ledgers directly!) ---
    def propose_manual_adjustment(
        self,
        *,
        user_id: str,
        bucket: str,
        delta_amount: int,
        campaign_id: str,
        reason: str,
        proposer_id: str,
        created_at: str = "2026-12-14T08:00:00Z",
    ) -> ProposalRecord:
        require_int_minor(delta_amount, "delta_amount")
        EntitlementBucket(bucket)  # validate enum
        if not reason.strip() or not proposer_id.strip():
            raise LedgerError("Proposal requires non-empty reason and proposer_id")
        prop = ProposalRecord(
            proposal_id=f"prop_{len(self.kernel.proposals) + 1:05d}",
            tool_name="propose_manual_adjustment",
            proposer_id=proposer_id,
            target_entity_id=user_id,
            payload={
                "user_id": user_id,
                "bucket": bucket,
                "delta_amount": delta_amount,
                "campaign_id": campaign_id,
            },
            reason=reason,
            created_at=created_at,
            status=ProposalStatus.PENDING_APPROVAL,
        )
        self.kernel.proposals.append(prop)
        return prop

    def propose_campaign_version(
        self,
        *,
        campaign_id: str,
        new_rule_version: str,
        reward_amount: int,
        min_order_cents: int,
        effective_from: str,
        effective_until: str,
        reason: str,
        proposer_id: str,
        created_at: str = "2026-12-14T08:00:00Z",
    ) -> ProposalRecord:
        require_int_minor(reward_amount, "reward_amount")
        require_int_minor(min_order_cents, "min_order_cents")
        base = next((c for c in self.kernel.campaigns if c.campaign_id == campaign_id), None)
        if base is None:
            raise LedgerError(f"Unknown campaign_id: {campaign_id}")
        prop = ProposalRecord(
            proposal_id=f"prop_{len(self.kernel.proposals) + 1:05d}",
            tool_name="propose_campaign_version",
            proposer_id=proposer_id,
            target_entity_id=campaign_id,
            payload={
                "campaign_id": campaign_id,
                "new_rule_version": new_rule_version,
                "reward_amount": reward_amount,
                "min_order_cents": min_order_cents,
                "effective_from": effective_from,
                "effective_until": effective_until,
            },
            reason=reason,
            created_at=created_at,
            status=ProposalStatus.PENDING_APPROVAL,
        )
        self.kernel.proposals.append(prop)
        return prop

    def propose_review_resolution(
        self,
        *,
        target_id: str,
        resolution_action: str,
        reason: str,
        proposer_id: str,
        created_at: str = "2026-12-14T08:00:00Z",
    ) -> ProposalRecord:
        valid_actions = {"unfreeze_grant", "reverse_frozen_grant", "mark_adjusted", "dismiss_diff"}
        if resolution_action not in valid_actions:
            raise LedgerError(f"Unsupported resolution_action: {resolution_action}")
        prop = ProposalRecord(
            proposal_id=f"prop_{len(self.kernel.proposals) + 1:05d}",
            tool_name="propose_review_resolution",
            proposer_id=proposer_id,
            target_entity_id=target_id,
            payload={"target_id": target_id, "resolution_action": resolution_action},
            reason=reason,
            created_at=created_at,
            status=ProposalStatus.PENDING_APPROVAL,
        )
        self.kernel.proposals.append(prop)
        return prop

    # --- Explicit Human Approval Gate ---
    def approve_proposal(
        self,
        *,
        proposal_id: str,
        approver_id: str,
        approval_note: str,
        decided_at: str = "2026-12-14T08:05:00Z",
    ) -> ProposalRecord:
        if not approver_id.strip():
            raise LedgerBoundaryViolationError("Human approval requires non-empty approver_id")
        prop = next((p for p in self.kernel.proposals if p.proposal_id == proposal_id), None)
        if prop is None:
            raise LedgerError(f"Unknown proposal_id: {proposal_id}")
        if prop.status != ProposalStatus.PENDING_APPROVAL:
            raise LedgerError(f"Proposal {proposal_id} already {prop.status.value}")
        if approver_id == prop.proposer_id:
            raise LedgerBoundaryViolationError(
                f"Four-eyes separation enforced: approver_id ({approver_id}) cannot equal proposer_id"
            )

        if prop.tool_name == "propose_manual_adjustment":
            p = prop.payload
            camp = next(
                (c for c in self.kernel.campaigns if c.campaign_id == p["campaign_id"]),
                self.kernel.campaigns[0],
            )
            delta = p["delta_amount"]
            bucket = EntitlementBucket(p["bucket"])
            entry = self.kernel.entitlement_ledger.adjust(
                user_id=p["user_id"],
                bucket=bucket,
                scope="global",
                delta_amount=delta,
                campaign_id=camp.campaign_id,
                rule_version=camp.rule_version,
                cents_per_unit=camp.cents_per_unit,
                idempotency_key=f"prop_adj:{prop.proposal_id}",
                occurred_at=decided_at,
                decided_at=decided_at,
                reason=f"{prop.reason} (approved:{approval_note})",
                approver_id=approver_id,
            )
            cents = abs(delta) * camp.cents_per_unit
            if delta > 0 and cents > 0:
                self.kernel.budget_ledger.reserve(
                    pool_id=camp.budget_pool_id,
                    amount_cents=cents,
                    grant_id=entry.grant_id,
                    idempotency_key=f"bud_prop_adj:{prop.proposal_id}",
                    occurred_at=decided_at,
                    decided_at=decided_at,
                    reason=f"approved_manual_adjustment:{prop.proposal_id}",
                )
            elif delta < 0 and cents > 0:
                self.kernel.budget_ledger.release_commit(
                    pool_id=camp.budget_pool_id,
                    amount_cents=cents,
                    grant_id=entry.grant_id,
                    idempotency_key=f"bud_prop_rel:{prop.proposal_id}",
                    occurred_at=decided_at,
                    decided_at=decided_at,
                    reason=f"approved_negative_adjustment:{prop.proposal_id}",
                )

        elif prop.tool_name == "propose_campaign_version":
            p = prop.payload
            base = next(c for c in self.kernel.campaigns if c.campaign_id == p["campaign_id"])
            new_ver = CampaignVersion(
                campaign_id=base.campaign_id,
                rule_version=p["new_rule_version"],
                name=base.name,
                effective_from=p["effective_from"],
                effective_until=p["effective_until"],
                status=CampaignStatus.RUNNING,
                exclusivity_group=base.exclusivity_group,
                attribution_mode=base.attribution_mode,
                benefit_type=base.benefit_type,
                budget_pool_id=base.budget_pool_id,
                reward_amount=p["reward_amount"],
                cents_per_unit=base.cents_per_unit,
                min_order_cents=p["min_order_cents"],
                per_order_cap_cents=base.per_order_cap_cents,
                discount_bps=base.discount_bps,
                expiry_days=base.expiry_days,
            )
            self.kernel.campaigns.append(new_ver)

        elif prop.tool_name == "propose_review_resolution":
            p = prop.payload
            action = p["resolution_action"]
            tid = p["target_id"]
            if action in {"mark_adjusted", "dismiss_diff"}:
                diff = next((d for d in self.kernel.attribution_gate.diffs if d.diff_id == tid), None)
                if diff is None:
                    raise LedgerError(f"Diff {tid} not found")
                diff.status = DiffStatus.ADJUSTED if action == "mark_adjusted" else DiffStatus.DISMISSED
                diff.resolved_by = approver_id
                diff.resolved_at = decided_at
                diff.resolution_note = approval_note
            elif action == "unfreeze_grant":
                grant = next((g for g in self.kernel.grants if g.grant_id == tid), None)
                if grant is None or not grant.lot_id:
                    raise LedgerError(f"Frozen grant {tid} not found")
                lot = self.kernel.entitlement_ledger.lots[grant.lot_id]
                amt = lot.frozen_amount
                if amt > 0:
                    self.kernel.entitlement_ledger.unfreeze_lot(
                        lot_id=lot.lot_id,
                        amount=amt,
                        idempotency_key=f"prop_unfrz:{prop.proposal_id}",
                        occurred_at=decided_at,
                        decided_at=decided_at,
                        reason=approval_note,
                        approver_id=approver_id,
                    )
                    cents = amt * grant.cents_per_unit
                    if cents > 0:
                        self.kernel.budget_ledger.unfreeze(
                            pool_id=grant.budget_pool_id,
                            amount_cents=cents,
                            grant_id=grant.grant_id,
                            idempotency_key=f"bud_prop_unfrz:{prop.proposal_id}",
                            occurred_at=decided_at,
                            decided_at=decided_at,
                            reason=approval_note,
                        )
                        grant.budget_committed_cents += cents
                grant.status = GrantStatus.GRANTED
            elif action == "reverse_frozen_grant":
                grant = next((g for g in self.kernel.grants if g.grant_id == tid), None)
                if grant is None or not grant.lot_id:
                    raise LedgerError(f"Frozen grant {tid} not found")
                lot = self.kernel.entitlement_ledger.lots[grant.lot_id]
                amt = lot.frozen_amount
                if amt > 0:
                    self.kernel.entitlement_ledger.reverse_lot(
                        lot_id=lot.lot_id,
                        amount=amt,
                        idempotency_key=f"prop_rev_frz:{prop.proposal_id}",
                        occurred_at=decided_at,
                        decided_at=decided_at,
                        reason=approval_note,
                        from_frozen_first=True,
                    )
                    cents = amt * grant.cents_per_unit
                    if cents > 0:
                        self.kernel.budget_ledger.release_frozen(
                            pool_id=grant.budget_pool_id,
                            amount_cents=cents,
                            grant_id=grant.grant_id,
                            idempotency_key=f"bud_prop_relfrz:{prop.proposal_id}",
                            occurred_at=decided_at,
                            decided_at=decided_at,
                            reason=approval_note,
                        )
                    grant.clawed_back_units += amt
                grant.status = GrantStatus.CLAWED_BACK

        prop.status = ProposalStatus.APPROVED
        prop.approver_id = approver_id
        prop.approval_note = approval_note
        prop.decided_at = decided_at
        return prop
