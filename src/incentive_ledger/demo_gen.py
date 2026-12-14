from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .engine import IncentiveKernel
from .models import (
    AttributionMode,
    CampaignStatus,
    CampaignVersion,
    EntitlementBucket,
    InboundEvent,
    format_iso,
)
from .proposals import ProposalSurface

DEMO_SEED = 20261214
START_DT = datetime(2026, 11, 15, 0, 0, 0, tzinfo=timezone.utc)
END_DT = datetime(2026, 12, 14, 23, 59, 59, tzinfo=timezone.utc)


def _ts(day_offset: int, hour: int = 10, minute: int = 0) -> str:
    return format_iso(START_DT + timedelta(days=day_offset, hours=hour, minutes=minute))


def build_demo_kernel(seed: int = DEMO_SEED) -> IncentiveKernel:
    """Deterministic 30-day, ~400-event simulation across 6 incentive scenarios."""
    rng = random.Random(seed)
    kernel = IncentiveKernel()

    # 1. Referral Cashback ($25 cashback via InviteCode / TieredReferral)
    kernel.register_campaign(
        CampaignVersion(
            campaign_id="CMP-REFERRAL-CASHBACK",
            rule_version="v1",
            name="Invite-a-Friend $25 Cashback",
            effective_from="2026-11-15T00:00:00Z",
            effective_until="2026-12-31T23:59:59Z",
            status=CampaignStatus.RUNNING,
            exclusivity_group="acq_primary",
            attribution_mode=AttributionMode.TIERED_REFERRAL,
            benefit_type=EntitlementBucket.CASHBACK_CENTS,
            budget_pool_id="POOL-REFERRAL",
            reward_amount=2500,
            cents_per_unit=1,
            min_order_cents=5000,
            per_order_cap_cents=5000,
            expiry_days=45,
            tier_thresholds={"silver_min": 3, "silver_bonus_cents": 500, "gold_min": 6, "gold_bonus_cents": 1000},
        ),
        pool_owner="growth-acquisition",
        initial_budget_cents=600_000,  # $6,000.00
    )

    # 2. First-Order Tiered Coupon (v1 Nov 15-30: $15 off $100+; v2 Dec 1+: $20 off $120+)
    kernel.register_campaign(
        CampaignVersion(
            campaign_id="CMP-FIRST-ORDER-TIER",
            rule_version="v1",
            name="First-Order Tiered Coupon",
            effective_from="2026-11-15T00:00:00Z",
            effective_until="2026-12-01T00:00:00Z",
            status=CampaignStatus.ENDED,
            exclusivity_group="acq_primary",
            attribution_mode=AttributionMode.LAST_CLICK,
            benefit_type=EntitlementBucket.SCOPED_COUPON,
            budget_pool_id="POOL-FIRST-ORDER",
            reward_amount=1500,
            cents_per_unit=1,
            min_order_cents=10_000,
            per_order_cap_cents=2500,
            expiry_days=14,
            max_ingestion_delay_seconds=48 * 3600,
        ),
        pool_owner="checkout-conversion",
        initial_budget_cents=450_000,  # $4,500.00
    )
    kernel.register_campaign(
        CampaignVersion(
            campaign_id="CMP-FIRST-ORDER-TIER",
            rule_version="v2",
            name="First-Order Tiered Coupon",
            effective_from="2026-12-01T00:00:00Z",
            effective_until="2026-12-31T23:59:59Z",
            status=CampaignStatus.RUNNING,
            exclusivity_group="acq_primary",
            attribution_mode=AttributionMode.LAST_CLICK,
            benefit_type=EntitlementBucket.SCOPED_COUPON,
            budget_pool_id="POOL-FIRST-ORDER",
            reward_amount=2000,
            cents_per_unit=1,
            min_order_cents=12_000,
            per_order_cap_cents=2500,
            expiry_days=14,
            max_ingestion_delay_seconds=48 * 3600,
        ),
        pool_owner="checkout-conversion",
    )

    # 3. Double-Points Loyalty Promo (2x points = 20 pts / $1, 14-day FIFO expirable lots)
    kernel.register_campaign(
        CampaignVersion(
            campaign_id="CMP-DOUBLE-POINTS",
            rule_version="v1",
            name="2x Loyalty Points Promo",
            effective_from="2026-11-15T00:00:00Z",
            effective_until="2026-12-31T23:59:59Z",
            status=CampaignStatus.RUNNING,
            exclusivity_group="loyalty_multiplier",
            attribution_mode=AttributionMode.DIRECT_ORDER,
            benefit_type=EntitlementBucket.POINTS,
            budget_pool_id="POOL-DOUBLE-POINTS",
            reward_amount=2,  # 2x -> 20 pts per $1
            cents_per_unit=1,
            min_order_cents=3000,
            per_order_cap_cents=10_000,
            expiry_days=14,
        ),
        pool_owner="retention-loyalty",
        initial_budget_cents=500_000,  # $5,000.00
    )

    # 4. Budget-Capped Flash Pool ($2,500 hard cap -> hits auto-pause cleanly)
    kernel.register_campaign(
        CampaignVersion(
            campaign_id="CMP-FLASH-POOL",
            rule_version="v1",
            name="Budget-Capped Flash Pool ($250 Grant)",
            effective_from="2026-11-25T00:00:00Z",
            effective_until="2026-12-31T23:59:59Z",
            status=CampaignStatus.RUNNING,
            exclusivity_group="flash_sprint",
            attribution_mode=AttributionMode.DIRECT_ORDER,
            benefit_type=EntitlementBucket.CASHBACK_CENTS,
            budget_pool_id="POOL-FLASH",
            reward_amount=25_000,  # $250 per enterprise sprint conversion -> 10 grants = $2,500
            cents_per_unit=1,
            min_order_cents=50_000,
            per_order_cap_cents=25_000,
            expiry_days=30,
        ),
        pool_owner="enterprise-flash",
        initial_budget_cents=250_000,  # $2,500.00 exact cap
    )

    # 5. Coordinated Fraud Ring Defense (Open social referral pool)
    kernel.register_campaign(
        CampaignVersion(
            campaign_id="CMP-FRAUD-RING",
            rule_version="v1",
            name="Social Invite High-Reward Sprint",
            effective_from="2026-11-15T00:00:00Z",
            effective_until="2026-12-31T23:59:59Z",
            status=CampaignStatus.RUNNING,
            exclusivity_group="social_burst",
            attribution_mode=AttributionMode.INVITE_CODE,
            benefit_type=EntitlementBucket.CASHBACK_CENTS,
            budget_pool_id="POOL-SOCIAL",
            reward_amount=4000,  # $40.00
            cents_per_unit=1,
            min_order_cents=6000,
            per_order_cap_cents=4000,
            expiry_days=30,
        ),
        pool_owner="social-growth",
        initial_budget_cents=300_000,  # $3,000.00
    )

    # 6. Partial-Refund Clawback Cascade Campaign ($40 points grant on $200+ orders)
    kernel.register_campaign(
        CampaignVersion(
            campaign_id="CMP-CLAWBACK-CASCADE",
            rule_version="v1",
            name="High-Ticket Retention Bonus",
            effective_from="2026-11-15T00:00:00Z",
            effective_until="2026-12-31T23:59:59Z",
            status=CampaignStatus.RUNNING,
            exclusivity_group="vip_retention",
            attribution_mode=AttributionMode.DIRECT_ORDER,
            benefit_type=EntitlementBucket.POINTS,
            budget_pool_id="POOL-RETENTION",
            reward_amount=4000,  # 4,000 pts = $40.00
            cents_per_unit=1,
            min_order_cents=18_000,
            per_order_cap_cents=4000,
            expiry_days=45,
        ),
        pool_owner="vip-retention",
        initial_budget_cents=400_000,  # $4,000.00
    )

    cohort_metrics: dict[str, dict[str, int]] = {
        "CMP-REFERRAL-CASHBACK": {
            "exposed_treatment": 1400,
            "engaged_treatment": 620,
            "eligible_treatment": 380,
            "converted_treatment": 72,
            "retained_treatment": 58,
            "exposed_control": 350,
            "eligible_control": 95,
            "converted_control": 8,
            "contribution_margin_per_conversion_cents": 6200,
            "channel_cost_cents": 28_000,
            "ops_cost_cents": 12_000,
        },
        "CMP-FIRST-ORDER-TIER": {
            "exposed_treatment": 2100,
            "engaged_treatment": 840,
            "eligible_treatment": 500,
            "converted_treatment": 86,
            "retained_treatment": 54,
            "exposed_control": 520,
            "eligible_control": 125,
            "converted_control": 12,
            "contribution_margin_per_conversion_cents": 4800,
            "channel_cost_cents": 32_000,
            "ops_cost_cents": 9500,
        },
        "CMP-DOUBLE-POINTS": {
            "exposed_treatment": 1850,
            "engaged_treatment": 790,
            "eligible_treatment": 460,
            "converted_treatment": 94,
            "retained_treatment": 71,
            "exposed_control": 460,
            "eligible_control": 115,
            "converted_control": 14,
            "contribution_margin_per_conversion_cents": 4500,
            "channel_cost_cents": 15_000,
            "ops_cost_cents": 8000,
        },
        "CMP-FLASH-POOL": {
            "exposed_treatment": 420,
            "engaged_treatment": 190,
            "eligible_treatment": 110,
            "converted_treatment": 18,
            "retained_treatment": 15,
            "exposed_control": 110,
            "eligible_control": 28,
            "converted_control": 2,
            "contribution_margin_per_conversion_cents": 32_000,
            "channel_cost_cents": 18_000,
            "ops_cost_cents": 6000,
        },
        "CMP-FRAUD-RING": {
            "exposed_treatment": 900,
            "engaged_treatment": 310,
            "eligible_treatment": 160,
            "converted_treatment": 22,
            "retained_treatment": 11,
            "exposed_control": 220,
            "eligible_control": 40,
            "converted_control": 4,
            "contribution_margin_per_conversion_cents": 3800,
            "channel_cost_cents": 22_000,
            "ops_cost_cents": 19_000,
        },
        "CMP-CLAWBACK-CASCADE": {
            "exposed_treatment": 680,
            "engaged_treatment": 295,
            "eligible_treatment": 175,
            "converted_treatment": 34,
            "retained_treatment": 26,
            "exposed_control": 170,
            "eligible_control": 44,
            "converted_control": 4,
            "contribution_margin_per_conversion_cents": 9200,
            "channel_cost_cents": 12_000,
            "ops_cost_cents": 8500,
        },
    }
    kernel.cohort_metrics = cohort_metrics

    events: list[InboundEvent] = []
    ev_seq = 1

    def next_ev_id(prefix: str = "evt") -> str:
        nonlocal ev_seq
        val = f"{prefix}_{ev_seq:04d}"
        ev_seq += 1
        return val

    # --- Scenario 1: Referral Cashback (66 referrals + control + duplicate webhooks + re-attribution conflict) ---
    referrers = [f"u_advocate_{i:02d}" for i in range(1, 15)]
    for idx in range(66):
        day = idx % 28
        uid = f"u_ref_buy_{idx + 1:03d}"
        ref = referrers[idx % len(referrers)]
        order_id = f"ord_ref_{idx + 1:04d}"
        gross = rng.choice([7500, 9500, 12_500, 15_000])
        t_touch = _ts(day, 9, (idx * 7) % 50)
        t_order = _ts(day, 11, (idx * 11) % 50)
        t_rx = _ts(day, 11, ((idx * 11) % 50) + 1)
        events.append(
            InboundEvent(
                external_event_id=next_ev_id("touch"),
                event_type="touch",
                user_id=uid,
                campaign_id="CMP-REFERRAL-CASHBACK",
                channel="referral",
                referrer_id=ref,
                invite_code=f"INV-{ref[-2:]}",
                occurred_at=t_touch,
                received_at=t_touch,
                schema_version="2026-12",
                device_id=f"dev_clean_{uid}",
                ip_subnet=f"10.20.{idx % 200}.0/24",
            )
        )
        pay_ev_id = next_ev_id("pay")
        pay_ev = InboundEvent(
            external_event_id=pay_ev_id,
            event_type="payment_settled",
            user_id=uid,
            order_id=order_id,
            campaign_id="CMP-REFERRAL-CASHBACK",
            gross_cents=gross,
            fee_cents=int(gross * 0.029) + 30,
            channel="referral",
            cohort="control" if idx >= 56 else "treatment",
            referrer_id=ref,
            invite_code=f"INV-{ref[-2:]}",
            occurred_at=t_order,
            received_at=t_rx,
            schema_version="2026-12",
            device_id=f"dev_clean_{uid}",
            ip_subnet=f"10.20.{idx % 200}.0/24",
            payment_fingerprint=f"pm_{uid}",
        )
        events.append(pay_ev)

        # Partial consumption of cashback by 22 users
        if idx < 22:
            events.append(
                InboundEvent(
                    external_event_id=next_ev_id("cons"),
                    event_type="consume_entitlement",
                    user_id=uid,
                    order_id=f"ord_spend_{idx + 1:04d}",
                    consume_units=1500,
                    consume_bucket="cashback_cents",
                    consume_scope="global",
                    occurred_at=_ts(min(29, day + 2), 14, 10),
                    received_at=_ts(min(29, day + 2), 14, 10),
                    schema_version="2026-12",
                )
            )

        # Inject duplicate webhook replays on 3 orders
        if idx in {3, 14, 29}:
            events.append(
                InboundEvent(
                    external_event_id=pay_ev_id,  # exact duplicate external_event_id
                    event_type="payment_settled",
                    user_id=uid,
                    order_id=order_id,
                    campaign_id="CMP-REFERRAL-CASHBACK",
                    gross_cents=gross,
                    fee_cents=int(gross * 0.029) + 30,
                    channel="referral",
                    cohort="treatment",
                    referrer_id=ref,
                    occurred_at=t_order,
                    received_at=_ts(day, 12, 45),
                    schema_version="2026-12",
                )
            )

    # Named Re-Attribution Conflict case (paid ad network tries to steal referral order)
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("reattr"),
            event_type="reattribution_claim",
            user_id="u_ref_buy_001",
            order_id="ord_ref_0001",
            target_order_id="ord_ref_0001",
            campaign_id="CMP-REFERRAL-CASHBACK",
            gross_cents=12_500,
            channel="paid_search_bing",
            occurred_at=_ts(6, 16, 0),
            received_at=_ts(6, 16, 5),
            schema_version="2026-12",
        )
    )
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("reattr"),
            event_type="reattribution_claim",
            user_id="u_ref_buy_005",
            order_id="ord_ref_0005",
            target_order_id="ord_ref_0005",
            campaign_id="CMP-REFERRAL-CASHBACK",
            gross_cents=9500,
            channel="affiliate_coupon_blog",
            occurred_at=_ts(9, 18, 20),
            received_at=_ts(9, 18, 22),
            schema_version="2026-12",
        )
    )

    # --- Scenario 2: First-Order Tiered Coupon (v1 Nov 15-30 vs v2 Dec 1+, plus late v1 event & exclusivity conflict) ---
    for idx in range(56):
        day = idx % 29
        uid = f"u_first_{idx + 1:03d}"
        order_id = f"ord_fo_{idx + 1:04d}"
        gross = 13_500 if day >= 16 else 11_000
        ch = rng.choice(["organic_search", "newsletter", "paid_social"])
        events.append(
            InboundEvent(
                external_event_id=next_ev_id("touch"),
                event_type="touch",
                user_id=uid,
                campaign_id="CMP-FIRST-ORDER-TIER",
                channel=ch,
                occurred_at=_ts(day, 8, 15),
                received_at=_ts(day, 8, 15),
                schema_version="2026-12",
            )
        )
        events.append(
            InboundEvent(
                external_event_id=next_ev_id("pay"),
                event_type="payment_settled",
                user_id=uid,
                order_id=order_id,
                campaign_id="CMP-FIRST-ORDER-TIER",
                gross_cents=gross,
                fee_cents=int(gross * 0.029) + 30,
                channel=ch,
                cohort="control" if idx >= 46 else "treatment",
                occurred_at=_ts(day, 10, 30),
                received_at=_ts(day, 10, 31),
                schema_version="2026-12",
                device_id=f"dev_fo_{uid}",
                ip_subnet=f"172.16.{idx % 120}.0/24",
                payment_fingerprint=f"pm_fo_{uid}",
            )
        )

    # Exclusivity conflict test: same order tries to stack referral + first-order coupon (both acq_primary)
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("pay"),
            event_type="payment_settled",
            user_id="u_ref_buy_002",
            order_id="ord_ref_0002",
            campaign_id="CMP-FIRST-ORDER-TIER",
            gross_cents=15_000,
            fee_cents=0,
            channel="newsletter",
            cohort="treatment",
            occurred_at=_ts(1, 11, 20),
            received_at=_ts(1, 11, 21),
            schema_version="2026-12",
        )
    )

    # Late-arriving conversion: occurred Day 14 (v1 window Nov 29), received Day 19 (after v2 deployed Dec 1!)
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("pay_late"),
            event_type="payment_settled",
            user_id="u_late_v1",
            order_id="ord_late_v1_001",
            campaign_id="CMP-FIRST-ORDER-TIER",
            gross_cents=11_200,  # Qualifies under v1 ($100+), would fail v2 ($120+)!
            fee_cents=355,
            channel="organic_search",
            cohort="treatment",
            occurred_at=_ts(14, 21, 0),   # Nov 29 (v1 active)
            received_at=_ts(19, 9, 15),   # Dec 4 (108h late, after v2 deployed!)
            schema_version="2026-12",
        )
    )

    # --- Scenario 3: Double-Points Loyalty Promo (FIFO expirable lots + partial spend + expiry sweep) ---
    # Named anchor user `u_points_fifo` answering "Why did these 200 points disappear?"
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("pay"),
            event_type="payment_settled",
            user_id="u_points_fifo",
            order_id="ord_pts_fifo_1",
            campaign_id="CMP-DOUBLE-POINTS",
            gross_cents=10_000,  # grants 2,000 pts expiring Nov 30 (Day 15)
            fee_cents=320,
            channel="direct",
            cohort="treatment",
            occurred_at=_ts(1, 10, 0),
            received_at=_ts(1, 10, 0),
            schema_version="2026-12",
        )
    )
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("pay"),
            event_type="payment_settled",
            user_id="u_points_fifo",
            order_id="ord_pts_fifo_2",
            campaign_id="CMP-DOUBLE-POINTS",
            gross_cents=15_000,  # grants 3,000 pts on Dec 4 (expires Dec 18 -> still active!)
            fee_cents=465,
            channel="direct",
            cohort="treatment",
            occurred_at=_ts(19, 10, 0),
            received_at=_ts(19, 10, 0),
            schema_version="2026-12",
        )
    )
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("cons"),
            event_type="consume_entitlement",
            user_id="u_points_fifo",
            order_id="ord_pts_redeem_1",
            consume_units=1800,  # consumes 1,800 from Lot 1 (leaves 200 pts to expire on Nov 30!)
            consume_bucket="points",
            consume_scope="global",
            occurred_at=_ts(10, 15, 0),
            received_at=_ts(10, 15, 0),
            schema_version="2026-12",
        )
    )

    for idx in range(52):
        day = idx % 27
        uid = f"u_pts_{idx + 1:03d}"
        gross = rng.choice([5000, 8000, 12_000, 20_000])
        events.append(
            InboundEvent(
                external_event_id=next_ev_id("pay"),
                event_type="payment_settled",
                user_id=uid,
                order_id=f"ord_pts_{idx + 1:04d}",
                campaign_id="CMP-DOUBLE-POINTS",
                gross_cents=gross,
                fee_cents=int(gross * 0.029) + 30,
                channel="direct",
                cohort="control" if idx >= 44 else "treatment",
                occurred_at=_ts(day, 13, 0),
                received_at=_ts(day, 13, 1),
                schema_version="2026-12",
            )
        )
        if idx % 2 == 0 and idx < 44:
            pts_earn = (gross // 100) * 20
            spend = (pts_earn // 2)
            if spend > 0:
                events.append(
                    InboundEvent(
                        external_event_id=next_ev_id("cons"),
                        event_type="consume_entitlement",
                        user_id=uid,
                        order_id=f"ord_pts_use_{idx + 1:04d}",
                        consume_units=spend,
                        consume_bucket="points",
                        consume_scope="global",
                        occurred_at=_ts(min(29, day + 3), 16, 20),
                        received_at=_ts(min(29, day + 3), 16, 20),
                        schema_version="2026-12",
                    )
                )

    # --- Scenario 4: Budget-Capped Flash Pool ($2,500 cap, 10 grants @ $250 + 4 post-cap auto-paused!) ---
    for idx in range(14):
        day = 11 + (idx // 2)
        uid = f"u_flash_{idx + 1:03d}"
        events.append(
            InboundEvent(
                external_event_id=next_ev_id("pay"),
                event_type="payment_settled",
                user_id=uid,
                order_id=f"ord_flash_{idx + 1:04d}",
                campaign_id="CMP-FLASH-POOL",
                gross_cents=65_000,
                fee_cents=1915,
                channel="enterprise_flash",
                cohort="treatment",
                occurred_at=_ts(day, 10, idx),
                received_at=_ts(day, 10, idx),
                schema_version="2026-12",
            )
        )

    # --- Scenario 5: Coordinated Fraud Ring Defense (shared device, IP velocity burst, self-referral cycle A->B->C->A) ---
    # 5 clean users first on CMP-FRAUD-RING
    for idx in range(5):
        uid = f"u_soc_clean_{idx + 1:02d}"
        events.append(
            InboundEvent(
                external_event_id=next_ev_id("pay"),
                event_type="payment_settled",
                user_id=uid,
                order_id=f"ord_soc_clean_{idx + 1:03d}",
                campaign_id="CMP-FRAUD-RING",
                gross_cents=8500,
                fee_cents=277,
                channel="referral",
                cohort="treatment",
                referrer_id="u_advocate_01",
                invite_code="SOC-CLEAN",
                occurred_at=_ts(5 + idx, 14, 0),
                received_at=_ts(5 + idx, 14, 0),
                schema_version="2026-12",
                device_id=f"dev_soc_clean_{idx}",
                ip_subnet=f"192.0.2.{idx + 10}/24",
                payment_fingerprint=f"pm_soc_clean_{idx}",
            )
        )

    # Fraud ring burst: 6 accounts sharing device `dev_fraud_ring_99` & subnet `198.51.100.0/24` + cycle A->B->C->A
    ring_users = [f"u_ring_{i:02d}" for i in range(1, 7)]
    ring_refs = ["u_ring_03", "u_ring_01", "u_ring_02", "u_ring_01", "u_ring_02", "u_ring_03"]
    for idx, (uid, ref) in enumerate(zip(ring_users, ring_refs)):
        events.append(
            InboundEvent(
                external_event_id=next_ev_id("pay_ring"),
                event_type="payment_settled",
                user_id=uid,
                order_id=f"ord_ring_{idx + 1:03d}",
                campaign_id="CMP-FRAUD-RING",
                gross_cents=7200,
                fee_cents=239,
                channel="referral",
                cohort="treatment",
                referrer_id=ref,
                invite_code="RING-LOOP",
                occurred_at=_ts(18, 22, idx * 4),  # 6 accounts within 20 minutes!
                received_at=_ts(18, 22, idx * 4),
                schema_version="2026-12",
                device_id="dev_fraud_ring_99",
                ip_subnet="198.51.100.0/24",
                payment_fingerprint="pm_shared_burner_77",
            )
        )

    # --- Scenario 6: Partial-Refund Clawback Cascade ---
    # Named anchor user `u_clawback_demo`: $200 order -> 4,000 pts ($40) -> spends 2,500 pts ($25) -> 50% refund ($100)
    # Owes 2,000 pts ($20); freezes & reverses 1,500 unspent pts ($15); raises $5.00 (500 pts) clawback_deficit diff!
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("pay_cb"),
            event_type="payment_settled",
            user_id="u_clawback_demo",
            order_id="ord_cb_200",
            campaign_id="CMP-CLAWBACK-CASCADE",
            gross_cents=20_000,
            fee_cents=610,
            channel="direct",
            cohort="treatment",
            occurred_at=_ts(7, 11, 0),
            received_at=_ts(7, 11, 0),
            schema_version="2026-12",
        )
    )
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("cons_cb"),
            event_type="consume_entitlement",
            user_id="u_clawback_demo",
            order_id="ord_cb_spend_1",
            consume_units=2500,
            consume_bucket="points",
            consume_scope="global",
            occurred_at=_ts(10, 14, 0),
            received_at=_ts(10, 14, 0),
            schema_version="2026-12",
        )
    )
    events.append(
        InboundEvent(
            external_event_id=next_ev_id("ref_cb"),
            event_type="refund_settled",
            user_id="u_clawback_demo",
            order_id="ord_cb_200",
            gross_cents=10_000,  # 50% partial refund of $200
            fee_cents=0,
            channel="direct",
            occurred_at=_ts(13, 9, 30),
            received_at=_ts(13, 9, 31),
            schema_version="2026-12",
        )
    )

    # Additional retention orders + partial refunds (some clean unspent clawbacks, 2 deficit clawbacks)
    for idx in range(18):
        day = 4 + (idx % 20)
        uid = f"u_vip_{idx + 1:03d}"
        oid = f"ord_vip_{idx + 1:04d}"
        events.append(
            InboundEvent(
                external_event_id=next_ev_id("pay"),
                event_type="payment_settled",
                user_id=uid,
                order_id=oid,
                campaign_id="CMP-CLAWBACK-CASCADE",
                gross_cents=24_000,
                fee_cents=726,
                channel="direct",
                cohort="control" if idx >= 15 else "treatment",
                occurred_at=_ts(day, 12, 0),
                received_at=_ts(day, 12, 1),
                schema_version="2026-12",
            )
        )
        if idx in {1, 4}:
            # Consumes 1,000 pts, then 25% partial refund (owes 1,000 pts -> cleanly recovered from 3,000 unspent!)
            events.append(
                InboundEvent(
                    external_event_id=next_ev_id("cons"),
                    event_type="consume_entitlement",
                    user_id=uid,
                    order_id=f"ord_vip_use_{idx}",
                    consume_units=1000,
                    consume_bucket="points",
                    consume_scope="global",
                    occurred_at=_ts(day + 2, 11, 0),
                    received_at=_ts(day + 2, 11, 0),
                    schema_version="2026-12",
                )
            )
            events.append(
                InboundEvent(
                    external_event_id=next_ev_id("ref"),
                    event_type="refund_settled",
                    user_id=uid,
                    order_id=oid,
                    gross_cents=6000,  # 25% refund
                    fee_cents=0,
                    occurred_at=_ts(day + 4, 15, 0),
                    received_at=_ts(day + 4, 15, 0),
                    schema_version="2026-12",
                )
            )
        elif idx == 7:
            # Consumes 3,500 pts, then 50% partial refund -> $15.00 clawback deficit
            events.append(
                InboundEvent(
                    external_event_id=next_ev_id("cons"),
                    event_type="consume_entitlement",
                    user_id=uid,
                    order_id=f"ord_vip_use_{idx}",
                    consume_units=3500,
                    consume_bucket="points",
                    consume_scope="global",
                    occurred_at=_ts(day + 1, 11, 0),
                    received_at=_ts(day + 1, 11, 0),
                    schema_version="2026-12",
                )
            )
            events.append(
                InboundEvent(
                    external_event_id=next_ev_id("ref"),
                    event_type="refund_settled",
                    user_id=uid,
                    order_id=oid,
                    gross_cents=12_000,  # 50% refund -> owes 2,000, recovers 500, deficit 1,500 ($15.00)
                    fee_cents=0,
                    occurred_at=_ts(day + 3, 16, 0),
                    received_at=_ts(day + 3, 16, 0),
                    schema_version="2026-12",
                )
            )

    # Sort all events deterministically by received_at (while preserving causal occurred_at!)
    events.sort(key=lambda e: (e.received_at, e.external_event_id))

    for ev in events:
        kernel.process_event(ev, decided_at=ev.received_at)

    # Run lot expiry sweep at Day 29 (2026-12-14T23:00:00Z) so 14-day lots expire cleanly
    kernel.expire_lots(as_of="2026-12-14T23:00:00Z")

    # Seed 3 realistic PENDING_APPROVAL agent proposals for human governance demo
    surface = ProposalSurface(kernel)
    cb_diff = next(
        (d for d in kernel.attribution_gate.diffs if d.diff_type.value == "clawback_deficit"),
        kernel.attribution_gate.diffs[0],
    )
    surface.propose_review_resolution(
        target_id=cb_diff.diff_id,
        resolution_action="mark_adjusted",
        reason="Agent diagnostic verified clawback deficit against customer account balance; recommend ledger write-off or invoice offset.",
        proposer_id="agent:reconciliation-triage-v1",
        created_at="2026-12-14T23:10:00Z",
    )
    frozen_grant = next(
        (g for g in kernel.grants if g.status.value == "frozen"), None
    )
    if frozen_grant:
        surface.propose_review_resolution(
            target_id=frozen_grant.grant_id,
            resolution_action="reverse_frozen_grant",
            reason="Confirmed device cluster dev_fraud_ring_99 + circular referral loop; recommend reversing frozen reward while keeping paid order intact.",
            proposer_id="agent:risk-triage-v1",
            created_at="2026-12-14T23:12:00Z",
        )
    surface.propose_manual_adjustment(
        user_id="u_late_v1",
        bucket="scoped_coupon",
        delta_amount=1500,
        campaign_id="CMP-FIRST-ORDER-TIER",
        reason="Goodwill backfill for late-arriving v1 order ord_late_v1_001 (occurred Nov 29 under v1 rules, webhook arrived 108h late).",
        proposer_id="agent:support-copilot-v1",
        created_at="2026-12-14T23:15:00Z",
    )

    return kernel


def write_demo_bundle(out_path: Path, seed: int = DEMO_SEED) -> dict[str, Any]:
    kernel = build_demo_kernel(seed=seed)
    report = kernel.verify_reconciliation()
    if not report.passed or report.drift_cents != 0:
        raise RuntimeError(
            f"Demo simulation failed $0.00 reconciliation gate! drift={report.drift_cents} checks={report.checks}"
        )
    bundle = kernel.export_snapshot(seed=seed, generated_at="2026-12-14T23:30:00Z")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(bundle, indent=2, ensure_ascii=False), encoding="utf-8")
    return bundle
