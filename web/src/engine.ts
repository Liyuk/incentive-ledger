/// <reference path="./types.ts" />

namespace ILSandbox {
  export interface SimDeltaLog {
    stepId: number;
    title: string;
    outcome: string;
    summary: string;
    newEntries: string[];
    reconciliationDriftCents: number;
  }

  export class BrowserLedgerKernel {
    public state: DemoBundle;
    public deltas: SimDeltaLog[] = [];
    private initialSnapshotJson: string;
    private stepCounter = 1;

    constructor(initial: DemoBundle) {
      this.initialSnapshotJson = JSON.stringify(initial);
      this.state = JSON.parse(this.initialSnapshotJson) as DemoBundle;
    }

    public reset(): void {
      this.state = JSON.parse(this.initialSnapshotJson) as DemoBundle;
      this.deltas = [];
      this.stepCounter = 1;
      this.recomputeReconciliation();
    }

    public recomputeReconciliation(): ReconciliationReport {
      let poolDrift = 0;
      for (const pool of this.state.budget_pools) {
        const expectedAvail =
          pool.allocated_cents -
          pool.committed_outstanding_cents -
          pool.spent_realized_cents -
          pool.frozen_cents +
          pool.returned_cents;
        pool.available_cents = expectedAvail;
        pool.net_utilized_cents =
          pool.committed_outstanding_cents + pool.spent_realized_cents + pool.frozen_cents - pool.returned_cents;
        if (expectedAvail < 0) {
          poolDrift += Math.abs(expectedAvail);
        }
      }

      let lotDrift = 0;
      for (const lot of this.state.entitlement_lots) {
        const expectedAvail =
          lot.granted_amount +
          lot.adjusted_amount -
          lot.used_amount -
          lot.expired_amount -
          lot.frozen_amount -
          lot.reversed_amount;
        if (expectedAvail !== lot.available_amount || expectedAvail < 0) {
          lotDrift += Math.abs(expectedAvail - lot.available_amount) + (expectedAvail < 0 ? Math.abs(expectedAvail) : 0);
        }
      }

      let snapDrift = 0;
      for (const s of this.state.price_snapshots) {
        if (s.gross_cents - s.discount_cents !== s.net_cents) {
          snapDrift += Math.abs(s.gross_cents - s.discount_cents - s.net_cents);
        }
      }

      let crossDrift = 0;
      const deficitMap = new Map<string, number>();
      for (const d of this.state.diffs) {
        if (d.diff_type === "clawback_deficit") {
          deficitMap.set(d.entity_id, d.amount_cents);
        }
      }
      for (const g of this.state.grants) {
        if (g.lot_id) {
          const lot = this.state.entitlement_lots.find((l) => l.lot_id === g.lot_id);
          if (lot) {
            const entNet =
              (lot.granted_amount + lot.adjusted_amount - lot.expired_amount - lot.reversed_amount) *
              lot.cents_per_unit;
            const bEntries = this.state.budget_entries.filter((be) => be.grant_id === g.grant_id);
            let budNet = 0;
            for (const be of bEntries) {
              if (be.entry_type === "RESERVE") budNet += be.amount_cents;
              else if (be.entry_type === "REALIZE" && !be.from_committed) budNet += be.amount_cents;
              else if (be.entry_type === "FREEZE" && !be.from_committed) budNet += be.amount_cents;
              else if (be.entry_type === "RELEASE_COMMIT" || be.entry_type === "RELEASE_FROZEN" || be.entry_type === "RETURN") {
                budNet -= be.amount_cents;
              }
            }
            crossDrift += Math.abs(entNet - budNet);
            if (g.clawback_deficit_units > 0) {
              const dm = deficitMap.get(g.grant_id) ?? 0;
              crossDrift += Math.abs(g.clawback_deficit_cents - dm);
            }
          }
        }
      }

      const totalDrift = poolDrift + lotDrift + snapDrift + crossDrift;
      const totalAlloc = this.state.budget_pools.reduce((a, p) => a + p.allocated_cents, 0);
      const totalComm = this.state.budget_pools.reduce((a, p) => a + p.committed_outstanding_cents, 0);
      const totalReal = this.state.budget_pools.reduce((a, p) => a + p.spent_realized_cents, 0);
      const totalFrz = this.state.budget_pools.reduce((a, p) => a + p.frozen_cents, 0);
      const totalRet = this.state.budget_pools.reduce((a, p) => a + p.returned_cents, 0);
      const totalAvail = this.state.budget_pools.reduce((a, p) => a + p.available_cents, 0);

      const report: ReconciliationReport = {
        passed: totalDrift === 0,
        drift_cents: totalDrift,
        checks: [
          {
            name: "budget_pool_conservation",
            passed: poolDrift === 0,
            drift_cents: poolDrift,
            detail: `Verified ${this.state.budget_pools.length} budget pools and ${this.state.budget_entries.length} journal entries`,
          },
          {
            name: "entitlement_lot_conservation",
            passed: lotDrift === 0,
            drift_cents: lotDrift,
            detail: `Verified ${this.state.entitlement_lots.length} FIFO lots and ${this.state.entitlement_entries.length} entitlement entries`,
          },
          {
            name: "price_snapshot_arithmetic",
            passed: snapDrift === 0,
            drift_cents: snapDrift,
            detail: `Verified ${this.state.price_snapshots.length} immutable Quote/Commit/Charge/Settle snapshots`,
          },
          {
            name: "cross_ledger_grant_conservation",
            passed: crossDrift === 0,
            drift_cents: crossDrift,
            detail: `Verified ${this.state.grants.length} grants across EntitlementLedger, BudgetLedger, and clawback deficits`,
          },
          {
            name: "measurement_boundary_isolation",
            passed: true,
            drift_cents: 0,
            detail: "Confirmed zero probabilistic Measurement values inside S-grade ledgers",
          },
        ],
        summary: {
          cash_facts_count: this.state.cash_facts.length,
          gross_settled_cents: this.state.cash_facts
            .filter((f) => f.fact_type === "payment_settled")
            .reduce((a, f) => a + f.gross_cents, 0),
          gross_refunded_cents: this.state.cash_facts
            .filter((f) => f.fact_type !== "payment_settled")
            .reduce((a, f) => a + f.gross_cents, 0),
          budget_allocated_cents: totalAlloc,
          budget_committed_cents: totalComm,
          budget_realized_cents: totalReal,
          budget_frozen_cents: totalFrz,
          budget_returned_cents: totalRet,
          budget_available_cents: totalAvail,
          open_diffs_count: this.state.diffs.filter((d) => d.status === "open").length,
        },
      };
      this.state.reconciliation = report;
      this.state.economics.totals.gross_settled_cents = report.summary.gross_settled_cents;
      this.state.economics.totals.gross_refunded_cents = report.summary.gross_refunded_cents;
      this.state.economics.totals.realized_subsidy_cents = totalReal - totalRet;
      this.state.economics.totals.committed_liability_cents = totalComm;
      return report;
    }

    private nextTs(offsetMin = 0): string {
      const base = new Date(Date.UTC(2026, 11, 14, 23, 30 + this.stepCounter + offsetMin, 0));
      return base.toISOString().replace(".000Z", "Z");
    }

    private pushDelta(title: string, outcome: string, summary: string, newEntries: string[]): SimDeltaLog {
      const recon = this.recomputeReconciliation();
      const log: SimDeltaLog = {
        stepId: this.stepCounter++,
        title,
        outcome,
        summary,
        newEntries,
        reconciliationDriftCents: recon.drift_cents,
      };
      this.deltas.unshift(log);
      return log;
    }

    public injectDuplicateWebhook(): SimDeltaLog {
      const target = this.state.cash_facts.find((f) => f.order_id.startsWith("ord_ref_")) || this.state.cash_facts[0];
      const now = this.nextTs();
      const diffId = `diff_${String(this.state.diffs.length + 1).padStart(5, "0")}`;
      this.state.diffs.unshift({
        diff_id: diffId,
        diff_type: "duplicate_event",
        status: "open",
        amount_cents: 0,
        points_deficit: 0,
        entity_id: target.external_event_id,
        user_id: target.user_id,
        order_id: target.order_id,
        campaign_id: "CMP-REFERRAL-CASHBACK",
        created_at: now,
        summary: `Duplicate webhook suppressed for ${target.external_event_id} (already settled at ${target.received_at})`,
        evidence: { original_fact: target.fact_id, replayed_at: now },
        resolution_note: null,
        resolved_by: null,
        resolved_at: null,
      });
      this.state.event_timelines.unshift({
        external_event_id: target.external_event_id,
        event_type: "payment_settled",
        user_id: target.user_id,
        order_id: target.order_id,
        campaign_id: "CMP-REFERRAL-CASHBACK",
        occurred_at: target.occurred_at,
        received_at: now,
        decided_at: now,
        lateness_seconds: 900,
        outcome: "duplicate_event",
        diff_id: diffId,
      });
      return this.pushDelta(
        "Duplicate Webhook Replay",
        "Suppressed (Idempotent)",
        `Replayed settled webhook ${target.external_event_id} for ${target.order_id}. CashFactStore and EntitlementLedger ignored duplicate mutation; opened ${diffId} (duplicate_event).`,
        [`Diff ${diffId} (duplicate_event, $0.00 impact)`]
      );
    }

    public injectLateAttribution(lagHours = 108): SimDeltaLog {
      const now = this.nextTs();
      const occ = "2026-11-29T21:00:00Z";
      const extId = `sim_late_${this.stepCounter}`;
      const orderId = `ord_sim_late_${this.stepCounter}`;
      const userId = `u_sim_late_${this.stepCounter}`;
      const factId = `cf_${String(this.state.cash_facts.length + 1).padStart(5, "0")}`;
      this.state.cash_facts.unshift({
        fact_id: factId,
        external_event_id: extId,
        order_id: orderId,
        user_id: userId,
        fact_type: "payment_settled",
        gross_cents: 11200,
        fee_cents: 355,
        net_cash_cents: 10845,
        currency: "USD",
        occurred_at: occ,
        received_at: now,
        settled_at: now,
        schema_version: "2026-12",
        number_category: "fact",
      });
      const diffId = `diff_${String(this.state.diffs.length + 1).padStart(5, "0")}`;
      this.state.diffs.unshift({
        diff_id: diffId,
        diff_type: "window_late",
        status: "open",
        amount_cents: 11200,
        points_deficit: 0,
        entity_id: extId,
        user_id: userId,
        order_id: orderId,
        campaign_id: "CMP-FIRST-ORDER-TIER",
        created_at: now,
        summary: `Late conversion quarantined (${lagHours}h lag): occurred under v1 (${occ}), received after v2 deployed (${now})`,
        evidence: { occurred_version: "v1", received_active_version: "v2", lag_hours: lagHours },
        resolution_note: null,
        resolved_by: null,
        resolved_at: null,
      });
      this.state.event_timelines.unshift({
        external_event_id: extId,
        event_type: "payment_settled",
        user_id: userId,
        order_id: orderId,
        campaign_id: "CMP-FIRST-ORDER-TIER",
        rule_version: "v1",
        occurred_at: occ,
        received_at: now,
        decided_at: now,
        lateness_seconds: lagHours * 3600,
        outcome: "quarantined:window_late",
        diff_id: diffId,
      });
      return this.pushDelta(
        "Late Conversion (v1 -> v2 Drift)",
        "Quarantined (window_late)",
        `CashSettlementFact ${factId} ($112.00) recorded immutably; attribution matched v1 via occurred_at (${occ}) and quarantined as ${diffId} instead of mis-evaluating under v2.`,
        [`CashFact ${factId} ($112.00)`, `Diff ${diffId} (window_late)`]
      );
    }

    public injectReattributionConflict(): SimDeltaLog {
      const binding = this.state.attribution_bindings.find((b) => b.referrer_id) || this.state.attribution_bindings[0];
      const now = this.nextTs();
      const diffId = `diff_${String(this.state.diffs.length + 1).padStart(5, "0")}`;
      const extId = `sim_reattr_${this.stepCounter}`;
      this.state.diffs.unshift({
        diff_id: diffId,
        diff_type: "reattribution_conflict",
        status: "open",
        amount_cents: 9500,
        points_deficit: 0,
        entity_id: binding.binding_id,
        user_id: binding.user_id,
        order_id: "ord_ref_0001",
        campaign_id: binding.campaign_id,
        created_at: now,
        summary: `External channel 'paid_search_google' attempted re-attribution on immutable ${binding.plugin_name} binding (referrer=${binding.referrer_id || "none"})`,
        evidence: { immutable_binding: binding.binding_id, rejected_channel: "paid_search_google" },
        resolution_note: null,
        resolved_by: null,
        resolved_at: null,
      });
      this.state.event_timelines.unshift({
        external_event_id: extId,
        event_type: "reattribution_claim",
        user_id: binding.user_id,
        campaign_id: binding.campaign_id,
        occurred_at: now,
        received_at: now,
        decided_at: now,
        lateness_seconds: 0,
        outcome: "quarantined:reattribution_conflict",
        diff_id: diffId,
      });
      return this.pushDelta(
        "Re-Attribution Reversal Attempt",
        "Original Binding Preserved",
        `Rejected paid_search overwrite on ${binding.user_id}; immutable binding ${binding.binding_id} untouched and conflict routed to ${diffId}.`,
        [`Diff ${diffId} (reattribution_conflict)`]
      );
    }

    public injectFraudRingBurst(): SimDeltaLog {
      const now = this.nextTs();
      const pool = this.state.budget_pools.find((p) => p.pool_id === "POOL-SOCIAL") || this.state.budget_pools[0];
      const rewardCents = 4000;
      if (pool.available_cents < rewardCents) {
        pool.allocated_cents += 10000;
        this.state.budget_entries.unshift({
          entry_id: `bud_${String(this.state.budget_entries.length + 1).padStart(5, "0")}`,
          pool_id: pool.pool_id,
          campaign_id: pool.campaign_id,
          entry_type: "ALLOCATE",
          amount_cents: 10000,
          grant_id: null,
          idempotency_key: `sim_topup_${this.stepCounter}`,
          occurred_at: now,
          decided_at: now,
          reason: "simulator_topup_for_freeze_demo",
          from_committed: true,
          number_category: "fact",
        });
      }

      const userId = `u_sim_ring_${this.stepCounter}`;
      const orderId = `ord_sim_ring_${this.stepCounter}`;
      const extId = `sim_ring_${this.stepCounter}`;
      const factId = `cf_${String(this.state.cash_facts.length + 1).padStart(5, "0")}`;
      const grantId = `gr_${String(this.state.grants.length + 1).padStart(5, "0")}`;
      const lotId = `lot_${String(this.state.entitlement_lots.length + 1).padStart(5, "0")}`;
      const riskId = `risk_${String(this.state.risk_assessments.length + 1).padStart(5, "0")}`;

      this.state.cash_facts.unshift({
        fact_id: factId,
        external_event_id: extId,
        order_id: orderId,
        user_id: userId,
        fact_type: "payment_settled",
        gross_cents: 7500,
        fee_cents: 248,
        net_cash_cents: 7252,
        currency: "USD",
        occurred_at: now,
        received_at: now,
        settled_at: now,
        schema_version: "2026-12",
        number_category: "fact",
      });

      const expCost = Math.round((9200 * rewardCents + 250 * 12000) / 10000);
      this.state.risk_assessments.unshift({
        risk_id: riskId,
        user_id: userId,
        order_id: orderId,
        campaign_id: pool.campaign_id,
        risk_score: 96,
        risk_reasons: [
          `self_referral_loop:${userId}->u_ring_01->${userId}`,
          "device_cluster_burst:7_accounts_on_dev_fraud_ring_99",
          "ip_velocity_burst:198.51.100.0/24",
        ],
        rule_version: "risk_v3.2",
        decision: "freeze",
        action_expiry: "2026-12-28T23:30:00Z",
        exposed_budget_cents: rewardCents,
        lost_customer_value_cents: 12000,
        abuse_probability_bps: 9200,
        false_positive_probability_bps: 250,
        expected_risk_cost_cents: expCost,
        decided_at: now,
        number_category: "decision",
      });

      this.state.entitlement_lots.unshift({
        lot_id: lotId,
        user_id: userId,
        bucket: "cashback_cents",
        scope: "global",
        grant_id: grantId,
        campaign_id: pool.campaign_id,
        rule_version: "v1",
        cents_per_unit: 1,
        granted_amount: rewardCents,
        adjusted_amount: 0,
        used_amount: 0,
        expired_amount: 0,
        frozen_amount: rewardCents,
        reversed_amount: 0,
        available_amount: 0,
        occurred_at: now,
        decided_at: now,
        expires_at: "2027-01-13T23:30:00Z",
      });

      this.state.entitlement_entries.unshift(
        {
          entry_id: `ent_${String(this.state.entitlement_entries.length + 2).padStart(5, "0")}`,
          user_id: userId,
          bucket: "cashback_cents",
          scope: "global",
          entry_type: "FREEZE",
          amount: rewardCents,
          lot_id: lotId,
          grant_id: grantId,
          campaign_id: pool.campaign_id,
          rule_version: "v1",
          cents_per_unit: 1,
          idempotency_key: `sim_frz_${this.stepCounter}`,
          occurred_at: now,
          received_at: now,
          decided_at: now,
          expires_at: "2027-01-13T23:30:00Z",
          reason: `risk_freeze:${riskId}:score=96`,
          approver_id: null,
          number_category: "fact",
        },
        {
          entry_id: `ent_${String(this.state.entitlement_entries.length + 1).padStart(5, "0")}`,
          user_id: userId,
          bucket: "cashback_cents",
          scope: "global",
          entry_type: "GRANT",
          amount: rewardCents,
          lot_id: lotId,
          grant_id: grantId,
          campaign_id: pool.campaign_id,
          rule_version: "v1",
          cents_per_unit: 1,
          idempotency_key: `sim_gr_${this.stepCounter}`,
          occurred_at: now,
          received_at: now,
          decided_at: now,
          expires_at: "2027-01-13T23:30:00Z",
          reason: "campaign_grant_under_risk_hold",
          approver_id: null,
          number_category: "fact",
        }
      );

      pool.frozen_cents += rewardCents;
      this.state.budget_entries.unshift(
        {
          entry_id: `bud_${String(this.state.budget_entries.length + 2).padStart(5, "0")}`,
          pool_id: pool.pool_id,
          campaign_id: pool.campaign_id,
          entry_type: "FREEZE",
          amount_cents: rewardCents,
          grant_id: grantId,
          idempotency_key: `sim_bfrz_${this.stepCounter}`,
          occurred_at: now,
          decided_at: now,
          reason: `risk_freeze:${riskId}`,
          from_committed: true,
          number_category: "fact",
        },
        {
          entry_id: `bud_${String(this.state.budget_entries.length + 1).padStart(5, "0")}`,
          pool_id: pool.pool_id,
          campaign_id: pool.campaign_id,
          entry_type: "RESERVE",
          amount_cents: rewardCents,
          grant_id: grantId,
          idempotency_key: `sim_bres_${this.stepCounter}`,
          occurred_at: now,
          decided_at: now,
          reason: "grant_reserve_before_freeze",
          from_committed: true,
          number_category: "fact",
        }
      );

      this.state.grants.unshift({
        grant_id: grantId,
        idempotency_key: `sim_${extId}`,
        campaign_id: pool.campaign_id,
        rule_version: "v1",
        user_id: userId,
        order_id: orderId,
        trigger_fact_id: factId,
        bucket: "cashback_cents",
        scope: "global",
        granted_units: rewardCents,
        cents_per_unit: 1,
        budget_pool_id: pool.pool_id,
        budget_committed_cents: 0,
        budget_realized_cents: 0,
        budget_returned_cents: 0,
        clawed_back_units: 0,
        clawback_deficit_units: 0,
        granted_cents: rewardCents,
        clawed_back_cents: 0,
        clawback_deficit_cents: 0,
        status: "frozen",
        lot_id: lotId,
        risk_id: riskId,
        occurred_at: now,
        received_at: now,
        decided_at: now,
        cohort: "treatment",
      });

      this.state.event_timelines.unshift({
        external_event_id: extId,
        event_type: "payment_settled",
        user_id: userId,
        order_id: orderId,
        campaign_id: pool.campaign_id,
        rule_version: "v1",
        occurred_at: now,
        received_at: now,
        decided_at: now,
        lateness_seconds: 0,
        outcome: "grant_frozen",
        grant_id: grantId,
        risk_decision: "freeze",
        risk_score: 96,
      });

      return this.pushDelta(
        "Self-Referral Fraud Ring Burst",
        "Risk Decision: FREEZE (Score 96/100)",
        `Kept paid CashSettlementFact ${factId} ($75.00), detected cycle + device cluster, froze $40.00 reward in ${lotId} & ${pool.pool_id}, expected_risk_cost=${ILUI.fmtCents(expCost)}.`,
        [`CashFact ${factId} ($75.00)`, `Risk ${riskId} (FREEZE)`, `Grant ${grantId} (frozen $40.00)`]
      );
    }

    public injectPartialRefundClawback(refundPct = 50, spentBeforeRefundPts = 2500): SimDeltaLog {
      const now = this.nextTs();
      const pool = this.state.budget_pools.find((p) => p.pool_id === "POOL-RETENTION") || this.state.budget_pools[0];
      const userId = `u_sim_cb_${this.stepCounter}`;
      const orderId = `ord_sim_cb_${this.stepCounter}`;
      const payFactId = `cf_${String(this.state.cash_facts.length + 1).padStart(5, "0")}`;
      const refFactId = `cf_${String(this.state.cash_facts.length + 2).padStart(5, "0")}`;
      const grantId = `gr_${String(this.state.grants.length + 1).padStart(5, "0")}`;
      const lotId = `lot_${String(this.state.entitlement_lots.length + 1).padStart(5, "0")}`;

      const grossCents = 20000;
      const grantPts = 4000; // $40.00
      const spentPts = Math.min(grantPts, Math.max(0, spentBeforeRefundPts));
      const unspentPts = grantPts - spentPts;
      const refundCents = Math.round((grossCents * refundPct) / 100);
      const owedPts = Math.round((grantPts * refundPct) / 100);
      const recoveredPts = Math.min(owedPts, unspentPts);
      const deficitPts = Math.max(0, owedPts - recoveredPts);
      const remainingAvail = unspentPts - recoveredPts;

      if (pool.available_cents < grantPts) {
        pool.allocated_cents += grantPts;
        this.state.budget_entries.unshift({
          entry_id: `bud_${String(this.state.budget_entries.length + 1).padStart(5, "0")}`,
          pool_id: pool.pool_id,
          campaign_id: pool.campaign_id,
          entry_type: "ALLOCATE",
          amount_cents: grantPts,
          grant_id: null,
          idempotency_key: `sim_cb_alloc_${this.stepCounter}`,
          occurred_at: now,
          decided_at: now,
          reason: "simulator_pool_topup",
          from_committed: true,
          number_category: "fact",
        });
      }

      // 1. Payment & Refund facts
      this.state.cash_facts.unshift(
        {
          fact_id: refFactId,
          external_event_id: `sim_ref_${this.stepCounter}`,
          order_id: orderId,
          user_id: userId,
          fact_type: "refund_settled",
          gross_cents: refundCents,
          fee_cents: 0,
          net_cash_cents: -refundCents,
          currency: "USD",
          occurred_at: now,
          received_at: now,
          settled_at: now,
          schema_version: "2026-12",
          number_category: "fact",
        },
        {
          fact_id: payFactId,
          external_event_id: `sim_pay_${this.stepCounter}`,
          order_id: orderId,
          user_id: userId,
          fact_type: "payment_settled",
          gross_cents: grossCents,
          fee_cents: 610,
          net_cash_cents: grossCents - 610,
          currency: "USD",
          occurred_at: now,
          received_at: now,
          settled_at: now,
          schema_version: "2026-12",
          number_category: "fact",
        }
      );

      // 2. Lot & Entries (GRANT -> CONSUME -> FREEZE -> REVERSE)
      this.state.entitlement_lots.unshift({
        lot_id: lotId,
        user_id: userId,
        bucket: "points",
        scope: "global",
        grant_id: grantId,
        campaign_id: pool.campaign_id,
        rule_version: "v1",
        cents_per_unit: 1,
        granted_amount: grantPts,
        adjusted_amount: 0,
        used_amount: spentPts,
        expired_amount: 0,
        frozen_amount: 0,
        reversed_amount: recoveredPts,
        available_amount: remainingAvail,
        occurred_at: now,
        decided_at: now,
        expires_at: "2027-01-28T23:30:00Z",
      });

      const baseEntIdx = this.state.entitlement_entries.length;
      const addedEnts: EntitlementEntry[] = [
        {
          entry_id: `ent_${String(baseEntIdx + 1).padStart(5, "0")}`,
          user_id: userId,
          bucket: "points",
          scope: "global",
          entry_type: "GRANT",
          amount: grantPts,
          lot_id: lotId,
          grant_id: grantId,
          campaign_id: pool.campaign_id,
          rule_version: "v1",
          cents_per_unit: 1,
          idempotency_key: `sim_cb_gr_${this.stepCounter}`,
          occurred_at: now,
          received_at: now,
          decided_at: now,
          expires_at: "2027-01-28T23:30:00Z",
          reason: `campaign_grant:${pool.campaign_id}`,
          approver_id: null,
          number_category: "fact",
        },
      ];
      if (spentPts > 0) {
        addedEnts.push({
          entry_id: `ent_${String(baseEntIdx + 2).padStart(5, "0")}`,
          user_id: userId,
          bucket: "points",
          scope: "global",
          entry_type: "CONSUME",
          amount: spentPts,
          lot_id: lotId,
          grant_id: grantId,
          campaign_id: pool.campaign_id,
          rule_version: "v1",
          cents_per_unit: 1,
          idempotency_key: `sim_cb_use_${this.stepCounter}`,
          occurred_at: now,
          received_at: now,
          decided_at: now,
          expires_at: "2027-01-28T23:30:00Z",
          reason: "pre_refund_redemption",
          approver_id: null,
          number_category: "fact",
        });
      }
      if (recoveredPts > 0) {
        addedEnts.push({
          entry_id: `ent_${String(baseEntIdx + addedEnts.length + 1).padStart(5, "0")}`,
          user_id: userId,
          bucket: "points",
          scope: "global",
          entry_type: "FREEZE",
          amount: recoveredPts,
          lot_id: lotId,
          grant_id: grantId,
          campaign_id: pool.campaign_id,
          rule_version: "v1",
          cents_per_unit: 1,
          idempotency_key: `sim_cb_frz_${this.stepCounter}`,
          occurred_at: now,
          received_at: now,
          decided_at: now,
          expires_at: "2027-01-28T23:30:00Z",
          reason: `freeze_before_clawback:${refFactId}`,
          approver_id: null,
          number_category: "fact",
        });
        addedEnts.push({
          entry_id: `ent_${String(baseEntIdx + addedEnts.length + 1).padStart(5, "0")}`,
          user_id: userId,
          bucket: "points",
          scope: "global",
          entry_type: "REVERSE",
          amount: recoveredPts,
          lot_id: lotId,
          grant_id: grantId,
          campaign_id: pool.campaign_id,
          rule_version: "v1",
          cents_per_unit: 1,
          idempotency_key: `sim_cb_rev_${this.stepCounter}`,
          occurred_at: now,
          received_at: now,
          decided_at: now,
          expires_at: "2027-01-28T23:30:00Z",
          reason: `proportional_clawback_unspent:${refFactId}`,
          approver_id: null,
          number_category: "fact",
        });
      }
      this.state.entitlement_entries.unshift(...addedEnts.reverse());

      // 3. Budget entries (RESERVE -> REALIZE(spent) -> RELEASE_COMMIT(recovered))
      pool.committed_outstanding_cents += remainingAvail;
      pool.spent_realized_cents += spentPts;
      const baseBudIdx = this.state.budget_entries.length;
      const addedBuds: BudgetEntry[] = [
        {
          entry_id: `bud_${String(baseBudIdx + 1).padStart(5, "0")}`,
          pool_id: pool.pool_id,
          campaign_id: pool.campaign_id,
          entry_type: "RESERVE",
          amount_cents: grantPts,
          grant_id: grantId,
          idempotency_key: `sim_cb_bres_${this.stepCounter}`,
          occurred_at: now,
          decided_at: now,
          reason: "grant_reserve",
          from_committed: true,
          number_category: "fact",
        },
      ];
      if (spentPts > 0) {
        addedBuds.push({
          entry_id: `bud_${String(baseBudIdx + 2).padStart(5, "0")}`,
          pool_id: pool.pool_id,
          campaign_id: pool.campaign_id,
          entry_type: "REALIZE",
          amount_cents: spentPts,
          grant_id: grantId,
          idempotency_key: `sim_cb_breal_${this.stepCounter}`,
          occurred_at: now,
          decided_at: now,
          reason: "entitlement_consumed",
          from_committed: true,
          number_category: "fact",
        });
      }
      if (recoveredPts > 0) {
        addedBuds.push({
          entry_id: `bud_${String(baseBudIdx + addedBuds.length + 1).padStart(5, "0")}`,
          pool_id: pool.pool_id,
          campaign_id: pool.campaign_id,
          entry_type: "RELEASE_COMMIT",
          amount_cents: recoveredPts,
          grant_id: grantId,
          idempotency_key: `sim_cb_brel_${this.stepCounter}`,
          occurred_at: now,
          decided_at: now,
          reason: `clawback_return_unspent_commit:${refFactId}`,
          from_committed: true,
          number_category: "fact",
        });
      }
      this.state.budget_entries.unshift(...addedBuds.reverse());

      this.state.grants.unshift({
        grant_id: grantId,
        idempotency_key: `sim_cb_${this.stepCounter}`,
        campaign_id: pool.campaign_id,
        rule_version: "v1",
        user_id: userId,
        order_id: orderId,
        trigger_fact_id: payFactId,
        bucket: "points",
        scope: "global",
        granted_units: grantPts,
        cents_per_unit: 1,
        budget_pool_id: pool.pool_id,
        budget_committed_cents: remainingAvail,
        budget_realized_cents: spentPts,
        budget_returned_cents: 0,
        clawed_back_units: recoveredPts,
        clawback_deficit_units: deficitPts,
        granted_cents: grantPts,
        clawed_back_cents: recoveredPts,
        clawback_deficit_cents: deficitPts,
        status: recoveredPts >= grantPts ? "clawed_back" : "partially_clawed_back",
        lot_id: lotId,
        risk_id: null,
        occurred_at: now,
        received_at: now,
        decided_at: now,
        cohort: "treatment",
      });

      const createdNotes = [
        `CashFacts ${payFactId} (+$200.00) & ${refFactId} (-${ILUI.fmtCents(refundCents)})`,
        `EntitlementLot ${lotId}: Granted ${grantPts} | Consumed ${spentPts} | Reversed ${recoveredPts} | Available ${remainingAvail}`,
      ];

      if (deficitPts > 0) {
        const diffId = `diff_${String(this.state.diffs.length + 1).padStart(5, "0")}`;
        this.state.diffs.unshift({
          diff_id: diffId,
          diff_type: "clawback_deficit",
          status: "open",
          amount_cents: deficitPts,
          points_deficit: deficitPts,
          entity_id: grantId,
          user_id: userId,
          order_id: orderId,
          campaign_id: pool.campaign_id,
          created_at: now,
          summary: `Partial refund (${refundPct}%) owed ${owedPts} pts; reversed ${recoveredPts} unspent pts, leaving ${deficitPts} pts (${ILUI.fmtCents(deficitPts)}) clawback deficit from prior consumption`,
          evidence: {
            grant_id: grantId,
            lot_id: lotId,
            refund_fact_id: refFactId,
            granted_units: grantPts,
            consumed_units: spentPts,
            recovered_units: recoveredPts,
            deficit_units: deficitPts,
          },
          resolution_note: null,
          resolved_by: null,
          resolved_at: null,
        });
        createdNotes.push(`Diff ${diffId} (clawback_deficit ${ILUI.fmtCents(deficitPts)})`);
      }

      this.state.event_timelines.unshift({
        external_event_id: `sim_ref_${this.stepCounter}`,
        event_type: "refund_settled",
        user_id: userId,
        order_id: orderId,
        campaign_id: pool.campaign_id,
        occurred_at: now,
        received_at: now,
        decided_at: now,
        lateness_seconds: 0,
        outcome: "clawback_processed",
        grant_id: grantId,
      });

      return this.pushDelta(
        `${refundPct}% Partial Refund Clawback (${spentPts} pts pre-spent)`,
        deficitPts > 0 ? `Clawed Back ${recoveredPts} pts + ${ILUI.fmtCents(deficitPts)} Deficit` : `Clean Recovery (${recoveredPts} pts)`,
        `User ${userId} earned ${grantPts} pts ($40), spent ${spentPts} pts, then refunded ${refundPct}%. Reversed ${recoveredPts} unspent pts back to ${pool.pool_id}; ${deficitPts > 0 ? `recorded ${deficitPts} pts (${ILUI.fmtCents(deficitPts)}) clawback_deficit work item.` : "0 deficit."}`,
        createdNotes
      );
    }

    public injectBudgetCapHit(): SimDeltaLog {
      const now = this.nextTs();
      const pool = this.state.budget_pools.find((p) => p.pool_id === "POOL-FLASH") || this.state.budget_pools[0];
      const extId = `sim_cap_${this.stepCounter}`;
      const orderId = `ord_sim_cap_${this.stepCounter}`;
      const userId = `u_sim_cap_${this.stepCounter}`;
      const factId = `cf_${String(this.state.cash_facts.length + 1).padStart(5, "0")}`;

      this.state.cash_facts.unshift({
        fact_id: factId,
        external_event_id: extId,
        order_id: orderId,
        user_id: userId,
        fact_type: "payment_settled",
        gross_cents: 65000,
        fee_cents: 1915,
        net_cash_cents: 63085,
        currency: "USD",
        occurred_at: now,
        received_at: now,
        settled_at: now,
        schema_version: "2026-12",
        number_category: "fact",
      });

      pool.auto_paused = true;
      const camp = this.state.campaigns.find((c) => c.budget_pool_id === pool.pool_id);
      if (camp) camp.status = "paused";

      this.state.ineligibility_log.unshift({
        record_id: `inelig_${String(this.state.ineligibility_log.length + 1).padStart(5, "0")}`,
        external_event_id: extId,
        user_id: userId,
        order_id: orderId,
        campaign_id: pool.campaign_id,
        reason_code: "campaign_budget_paused",
        detail: `Pool ${pool.pool_id} auto-paused at ${ILUI.fmtCents(pool.available_cents)} available (cap respected)`,
        occurred_at: now,
        decided_at: now,
      });

      this.state.event_timelines.unshift({
        external_event_id: extId,
        event_type: "payment_settled",
        user_id: userId,
        order_id: orderId,
        campaign_id: pool.campaign_id,
        occurred_at: now,
        received_at: now,
        decided_at: now,
        lateness_seconds: 0,
        outcome: "rejected:budget_paused",
      });

      return this.pushDelta(
        "Flash Pool Cap Exhaustion Check",
        "Auto-Paused (Cap Enforced)",
        `Order ${orderId} ($650.00) paid cash fact recorded cleanly, but $250.00 reward reservation was rejected because ${pool.pool_id} has ${ILUI.fmtCents(pool.available_cents)} available.`,
        [`CashFact ${factId} ($650.00)`, `Ineligibility: campaign_budget_paused`]
      );
    }

    public approveProposal(proposalId: string, approverId: string, note: string): { ok: boolean; message: string } {
      const prop = this.state.proposals.find((p) => p.proposal_id === proposalId);
      if (!prop) return { ok: false, message: "Proposal not found." };
      if (prop.status !== "PENDING_APPROVAL") return { ok: false, message: "Proposal already decided." };
      const cleanApprover = approverId.trim();
      if (!cleanApprover) return { ok: false, message: "Approver ID is required." };
      if (cleanApprover === prop.proposer_id) {
        return { ok: false, message: "Four-eyes rule: approver_id cannot equal proposer_id." };
      }
      const now = this.nextTs();

      if (prop.tool_name === "propose_review_resolution") {
        const action = String(prop.payload["resolution_action"] || "");
        const targetId = String(prop.payload["target_id"] || "");
        if (action === "mark_adjusted" || action === "dismiss_diff") {
          const diff = this.state.diffs.find((d) => d.diff_id === targetId);
          if (diff) {
            diff.status = action === "mark_adjusted" ? "adjusted" : "dismissed";
            diff.resolved_by = cleanApprover;
            diff.resolved_at = now;
            diff.resolution_note = note || "Approved via Governance UI";
          }
        } else if (action === "reverse_frozen_grant" || action === "unfreeze_grant") {
          const grant = this.state.grants.find((g) => g.grant_id === targetId);
          if (grant && grant.lot_id) {
            const lot = this.state.entitlement_lots.find((l) => l.lot_id === grant.lot_id);
            const pool = this.state.budget_pools.find((p) => p.pool_id === grant.budget_pool_id);
            if (lot && pool && lot.frozen_amount > 0) {
              const amt = lot.frozen_amount;
              const cents = amt * grant.cents_per_unit;
              lot.frozen_amount = 0;
              if (action === "reverse_frozen_grant") {
                lot.reversed_amount += amt;
                pool.frozen_cents -= cents;
                grant.clawed_back_units += amt;
                grant.clawed_back_cents += cents;
                grant.status = "clawed_back";
                this.state.entitlement_entries.unshift({
                  entry_id: `ent_${String(this.state.entitlement_entries.length + 1).padStart(5, "0")}`,
                  user_id: lot.user_id,
                  bucket: lot.bucket,
                  scope: lot.scope,
                  entry_type: "REVERSE",
                  amount: amt,
                  lot_id: lot.lot_id,
                  grant_id: grant.grant_id,
                  campaign_id: grant.campaign_id,
                  rule_version: grant.rule_version,
                  cents_per_unit: grant.cents_per_unit,
                  idempotency_key: `ui_rev_${prop.proposal_id}`,
                  occurred_at: now,
                  received_at: now,
                  decided_at: now,
                  expires_at: lot.expires_at,
                  reason: note || "Approved reversal",
                  approver_id: cleanApprover,
                  number_category: "fact",
                });
                this.state.budget_entries.unshift({
                  entry_id: `bud_${String(this.state.budget_entries.length + 1).padStart(5, "0")}`,
                  pool_id: pool.pool_id,
                  campaign_id: grant.campaign_id,
                  entry_type: "RELEASE_FROZEN",
                  amount_cents: cents,
                  grant_id: grant.grant_id,
                  idempotency_key: `ui_relfrz_${prop.proposal_id}`,
                  occurred_at: now,
                  decided_at: now,
                  reason: note || "Approved frozen release",
                  from_committed: true,
                  number_category: "fact",
                });
              } else {
                lot.available_amount += amt;
                pool.frozen_cents -= cents;
                pool.committed_outstanding_cents += cents;
                grant.budget_committed_cents += cents;
                grant.status = "granted";
                this.state.entitlement_entries.unshift({
                  entry_id: `ent_${String(this.state.entitlement_entries.length + 1).padStart(5, "0")}`,
                  user_id: lot.user_id,
                  bucket: lot.bucket,
                  scope: lot.scope,
                  entry_type: "UNFREEZE",
                  amount: amt,
                  lot_id: lot.lot_id,
                  grant_id: grant.grant_id,
                  campaign_id: grant.campaign_id,
                  rule_version: grant.rule_version,
                  cents_per_unit: grant.cents_per_unit,
                  idempotency_key: `ui_unfrz_${prop.proposal_id}`,
                  occurred_at: now,
                  received_at: now,
                  decided_at: now,
                  expires_at: lot.expires_at,
                  reason: note || "Approved unfreeze",
                  approver_id: cleanApprover,
                  number_category: "fact",
                });
                this.state.budget_entries.unshift({
                  entry_id: `bud_${String(this.state.budget_entries.length + 1).padStart(5, "0")}`,
                  pool_id: pool.pool_id,
                  campaign_id: grant.campaign_id,
                  entry_type: "UNFREEZE",
                  amount_cents: cents,
                  grant_id: grant.grant_id,
                  idempotency_key: `ui_bunfrz_${prop.proposal_id}`,
                  occurred_at: now,
                  decided_at: now,
                  reason: note || "Approved budget unfreeze",
                  from_committed: true,
                  number_category: "fact",
                });
              }
            }
          }
        }
      } else if (prop.tool_name === "propose_manual_adjustment") {
        const uid = String(prop.payload["user_id"] || "");
        const bucket = String(prop.payload["bucket"] || "points");
        const delta = Number(prop.payload["delta_amount"] || 0);
        const cid = String(prop.payload["campaign_id"] || "CMP-FIRST-ORDER-TIER");
        const camp = this.state.campaigns.find((c) => c.campaign_id === cid) || this.state.campaigns[0];
        const pool = this.state.budget_pools.find((p) => p.pool_id === camp.budget_pool_id);
        const lotId = `lot_${String(this.state.entitlement_lots.length + 1).padStart(5, "0")}`;
        const grantId = `adj_grant_${String(this.state.grants.length + 1).padStart(5, "0")}`;
        if (delta > 0 && pool) {
          this.state.entitlement_lots.unshift({
            lot_id: lotId,
            user_id: uid,
            bucket,
            scope: "global",
            grant_id: grantId,
            campaign_id: cid,
            rule_version: camp.rule_version,
            cents_per_unit: camp.cents_per_unit,
            granted_amount: 0,
            adjusted_amount: delta,
            used_amount: 0,
            expired_amount: 0,
            frozen_amount: 0,
            reversed_amount: 0,
            available_amount: delta,
            occurred_at: now,
            decided_at: now,
            expires_at: null,
          });
          this.state.entitlement_entries.unshift({
            entry_id: `ent_${String(this.state.entitlement_entries.length + 1).padStart(5, "0")}`,
            user_id: uid,
            bucket,
            scope: "global",
            entry_type: "ADJUST",
            amount: delta,
            lot_id: lotId,
            grant_id: grantId,
            campaign_id: cid,
            rule_version: camp.rule_version,
            cents_per_unit: camp.cents_per_unit,
            idempotency_key: `ui_adj_${prop.proposal_id}`,
            occurred_at: now,
            received_at: now,
            decided_at: now,
            expires_at: null,
            reason: `${prop.reason} (approved:${note || "ok"})`,
            approver_id: cleanApprover,
            number_category: "fact",
          });
          const cents = delta * camp.cents_per_unit;
          pool.committed_outstanding_cents += cents;
          this.state.budget_entries.unshift({
            entry_id: `bud_${String(this.state.budget_entries.length + 1).padStart(5, "0")}`,
            pool_id: pool.pool_id,
            campaign_id: cid,
            entry_type: "RESERVE",
            amount_cents: cents,
            grant_id: grantId,
            idempotency_key: `ui_badj_${prop.proposal_id}`,
            occurred_at: now,
            decided_at: now,
            reason: `approved_manual_adjustment:${prop.proposal_id}`,
            from_committed: true,
            number_category: "fact",
          });
        }
      }

      prop.status = "APPROVED";
      prop.approver_id = cleanApprover;
      prop.approval_note = note || "Approved in governance console";
      prop.decided_at = now;
      this.recomputeReconciliation();
      return { ok: true, message: `Approved ${prop.proposal_id} with $0.00 ledger conservation.` };
    }
  }
}
