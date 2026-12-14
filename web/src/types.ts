type TabKey = "facts" | "decisions" | "exceptions" | "measurement";
type Lang = "en" | "zh";

interface ReconciliationCheck {
  name: string;
  passed: boolean;
  drift_cents: number;
  detail: string;
}

interface ReconciliationReport {
  passed: boolean;
  drift_cents: number;
  checks: ReconciliationCheck[];
  summary: {
    cash_facts_count: number;
    gross_settled_cents: number;
    gross_refunded_cents: number;
    budget_allocated_cents: number;
    budget_committed_cents: number;
    budget_realized_cents: number;
    budget_frozen_cents: number;
    budget_returned_cents: number;
    budget_available_cents: number;
    open_diffs_count: number;
  };
}

interface CampaignVersion {
  campaign_id: string;
  rule_version: string;
  name: string;
  effective_from: string;
  effective_until: string;
  status: string;
  exclusivity_group: string;
  attribution_mode: string;
  benefit_type: string;
  budget_pool_id: string;
  reward_amount: number;
  cents_per_unit: number;
  min_order_cents: number;
  per_order_cap_cents: number;
  expiry_days: number;
}

interface BudgetPool {
  pool_id: string;
  campaign_id: string;
  owner: string;
  allocated_cents: number;
  committed_outstanding_cents: number;
  spent_realized_cents: number;
  frozen_cents: number;
  returned_cents: number;
  available_cents: number;
  net_utilized_cents: number;
  auto_paused: boolean;
}

interface CashSettlementFact {
  fact_id: string;
  external_event_id: string;
  order_id: string;
  user_id: string;
  fact_type: string;
  gross_cents: number;
  fee_cents: number;
  net_cash_cents: number;
  currency: string;
  occurred_at: string;
  received_at: string;
  settled_at: string;
  schema_version: string;
  number_category: string;
}

interface EntitlementLot {
  lot_id: string;
  user_id: string;
  bucket: string;
  scope: string;
  grant_id: string;
  campaign_id: string;
  rule_version: string;
  cents_per_unit: number;
  granted_amount: number;
  adjusted_amount: number;
  used_amount: number;
  expired_amount: number;
  frozen_amount: number;
  reversed_amount: number;
  available_amount: number;
  occurred_at: string;
  decided_at: string;
  expires_at: string | null;
}

interface EntitlementEntry {
  entry_id: string;
  user_id: string;
  bucket: string;
  scope: string;
  entry_type: string;
  amount: number;
  lot_id: string;
  grant_id: string;
  campaign_id: string;
  rule_version: string;
  cents_per_unit: number;
  idempotency_key: string;
  occurred_at: string;
  received_at: string;
  decided_at: string;
  expires_at: string | null;
  reason: string;
  approver_id: string | null;
  number_category: string;
}

interface BudgetEntry {
  entry_id: string;
  pool_id: string;
  campaign_id: string;
  entry_type: string;
  amount_cents: number;
  grant_id: string | null;
  idempotency_key: string;
  occurred_at: string;
  decided_at: string;
  reason: string;
  from_committed: boolean;
  number_category: string;
}

interface PriceSnapshot {
  snapshot_id: string;
  order_id: string;
  user_id: string;
  stage: string;
  campaign_id: string;
  rule_version: string;
  exclusivity_group: string;
  gross_cents: number;
  discount_cents: number;
  subsidy_cents: number;
  net_cents: number;
  cap_cents: number;
  parent_snapshot_id: string | null;
  occurred_at: string;
  decided_at: string;
  number_category: string;
}

interface AttributionBinding {
  binding_id: string;
  user_id: string;
  referrer_id: string | null;
  campaign_id: string;
  rule_version: string;
  plugin_name: string;
  channel: string;
  invite_code: string | null;
  occurred_at: string;
  received_at: string;
  decided_at: string;
  immutable: boolean;
  number_category: string;
}

interface MeasurementAttribution {
  measurement_id: string;
  order_id: string;
  user_id: string;
  channel_weights: Record<string, string>;
  model_version: string;
  computed_at: string;
  number_category: string;
}

interface RiskAssessment {
  risk_id: string;
  user_id: string;
  order_id: string | null;
  campaign_id: string;
  risk_score: number;
  risk_reasons: string[];
  rule_version: string;
  decision: string;
  action_expiry: string | null;
  exposed_budget_cents: number;
  lost_customer_value_cents: number;
  abuse_probability_bps: number;
  false_positive_probability_bps: number;
  expected_risk_cost_cents: number;
  decided_at: string;
  number_category: string;
}

interface GrantOrder {
  grant_id: string;
  idempotency_key: string;
  campaign_id: string;
  rule_version: string;
  user_id: string;
  order_id: string;
  trigger_fact_id: string;
  bucket: string;
  scope: string;
  granted_units: number;
  cents_per_unit: number;
  budget_pool_id: string;
  budget_committed_cents: number;
  budget_realized_cents: number;
  budget_returned_cents: number;
  clawed_back_units: number;
  clawback_deficit_units: number;
  granted_cents: number;
  clawed_back_cents: number;
  clawback_deficit_cents: number;
  status: string;
  lot_id: string | null;
  risk_id: string | null;
  occurred_at: string;
  received_at: string;
  decided_at: string;
  cohort: string;
}

interface ReconciliationDiff {
  diff_id: string;
  diff_type: string;
  status: string;
  amount_cents: number;
  points_deficit: number;
  entity_id: string;
  user_id: string | null;
  order_id: string | null;
  campaign_id: string | null;
  created_at: string;
  summary: string;
  evidence: Record<string, unknown>;
  resolution_note: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
}

interface ProposalRecord {
  proposal_id: string;
  tool_name: string;
  proposer_id: string;
  target_entity_id: string;
  payload: Record<string, unknown>;
  reason: string;
  created_at: string;
  status: string;
  approver_id: string | null;
  approval_note: string | null;
  decided_at: string | null;
}

interface IneligibilityRecord {
  record_id: string;
  external_event_id: string;
  user_id: string;
  order_id: string | null;
  campaign_id: string | null;
  reason_code: string;
  detail: string;
  occurred_at: string;
  decided_at: string;
}

interface EventTimelineRow {
  external_event_id: string;
  event_type: string;
  user_id: string;
  order_id?: string | null;
  campaign_id?: string | null;
  rule_version?: string;
  occurred_at: string;
  received_at: string;
  decided_at: string;
  lateness_seconds?: number;
  outcome: string;
  diff_id?: string | null;
  grant_id?: string;
  risk_decision?: string;
  risk_score?: number;
}

interface CampaignEconomics {
  campaign_id: string;
  campaign_name: string;
  funnel: {
    exposed: number;
    engaged: number;
    eligible: number;
    granted: number;
    redeemed: number;
    retained: number;
  };
  control: {
    exposed: number;
    eligible: number;
    converted: number;
  };
  conversion_treatment_bps: number;
  conversion_control_bps: number;
  incremental_lift_bps: number;
  contribution_margin_per_conversion_cents: number;
  realized_subsidy_cents: number;
  committed_subsidy_cents: number;
  channel_cost_cents: number;
  fraud_and_ops_cost_cents: number;
  incremental_gross_value_cents: number;
  incremental_profit_cents: number;
  roi_bps: number;
}

interface OptimizerResult {
  total_budget_cents: number;
  allocated_total_cents: number;
  unallocated_reserve_cents: number;
  max_risk_exposure_bps: number;
  expected_total_profit_cents: number;
  allocations: Array<{
    campaign_id: string;
    name: string;
    allocated_cents: number;
    expected_profit_cents: number;
    risk_bps: number;
    risk_capped: boolean;
    marginal_roi_bps: number;
  }>;
  curve: Array<{
    spent_cents: number;
    cumulative_profit_cents: number;
    marginal_gain_cents: number;
    campaign_id: string;
  }>;
}

interface DemoBundle {
  seed: number;
  generated_at: string;
  reconciliation: ReconciliationReport;
  campaigns: CampaignVersion[];
  budget_pools: BudgetPool[];
  cash_facts: CashSettlementFact[];
  entitlement_lots: EntitlementLot[];
  entitlement_entries: EntitlementEntry[];
  budget_entries: BudgetEntry[];
  price_snapshots: PriceSnapshot[];
  attribution_bindings: AttributionBinding[];
  measurements: MeasurementAttribution[];
  risk_assessments: RiskAssessment[];
  grants: GrantOrder[];
  diffs: ReconciliationDiff[];
  ineligibility_log: IneligibilityRecord[];
  proposals: ProposalRecord[];
  event_timelines: EventTimelineRow[];
  economics: {
    campaigns: CampaignEconomics[];
    totals: {
      gross_settled_cents: number;
      gross_refunded_cents: number;
      incremental_profit_cents: number;
      realized_subsidy_cents: number;
      committed_liability_cents: number;
      fraud_prevented_cents: number;
      total_expected_risk_cost_cents: number;
    };
    optimizer_default: OptimizerResult;
  };
}
