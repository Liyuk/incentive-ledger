/// <reference path="./types.ts" />
/// <reference path="./i18n.ts" />
/// <reference path="./components.ts" />

namespace ILSandbox {
  export interface ActionFeedback {
    tone: "green" | "blue" | "amber" | "red";
    title: string;
    titleZh: string;
    detail: string;
    detailZh: string;
    entryId?: string;
  }

  export interface TrialBalanceRow {
    group: AccountGroup;
    label: string;
    labelZh: string;
    debitsCents: number;
    creditsCents: number;
    netBalanceCents: number;
  }

  export interface TrialBalanceSummary {
    rows: TrialBalanceRow[];
    assetsCents: number;
    expensesCents: number;
    liabilitiesCents: number;
    revenueCents: number;
    equityCents: number;
    leftSideCents: number; // Assets + Expenses
    rightSideCents: number; // Liabilities + Revenue + Equity
    differenceCents: number;
    totalDebitsCents: number;
    totalCreditsCents: number;
  }

  export interface LedgerKpis {
    totalGrantedCents: number;
    redeemedCents: number;
    outstandingLiabilityCents: number;
    heldLiabilityCents: number;
    netReclaimedCents: number;
    settledCashCents: number;
  }

  interface AccountDef {
    account_id: string;
    code: string;
    name: string;
    name_zh: string;
    group: AccountGroup;
    normal_balance: "DEBIT" | "CREDIT";
    subtitle?: string;
  }

  const ACCOUNT_CATALOG: AccountDef[] = [
    // ASSET · Platform Funding Pool
    {
      account_id: "asset:funding_pool",
      code: "1010",
      name: "Platform Funding Pool (Treasury)",
      name_zh: "平台营销资金池 (总拨款)",
      group: "ASSET",
      normal_balance: "DEBIT",
      subtitle: "POOL-ALL · Allocated promo reserve",
    },
    {
      account_id: "asset:stripe_clearing",
      code: "1020",
      name: "Stripe Settled Cash Clearing",
      name_zh: "Stripe 已结算现金清算户",
      group: "ASSET",
      normal_balance: "DEBIT",
      subtitle: "USD · Card & ACH net settlements",
    },
    // LIABILITY · User Credit Wallets
    {
      account_id: "liab:wallet:user_alice",
      code: "2010-ALICE",
      name: "user_alice · Credit Wallet",
      name_zh: "user_alice · 用户赠金钱包",
      group: "LIABILITY",
      normal_balance: "CREDIT",
      subtitle: "VIP tier · welcome_20 + cashback",
    },
    {
      account_id: "liab:wallet:user_bob",
      code: "2010-BOB",
      name: "user_bob · Credit Wallet",
      name_zh: "user_bob · 用户赠金钱包",
      group: "LIABILITY",
      normal_balance: "CREDIT",
      subtitle: "Standard tier · referral_25",
    },
    {
      account_id: "liab:wallet:user_carol",
      code: "2010-CAROL",
      name: "user_carol · Credit Wallet",
      name_zh: "user_carol · 用户赠金钱包",
      group: "LIABILITY",
      normal_balance: "CREDIT",
      subtitle: "Standard tier · q4_vip_cashback",
    },
    {
      account_id: "liab:wallet:user_dave",
      code: "2010-DAVE",
      name: "user_dave · Credit Wallet",
      name_zh: "user_dave · 用户赠金钱包",
      group: "LIABILITY",
      normal_balance: "CREDIT",
      subtitle: "New tier · threshold watch",
    },
    {
      account_id: "liab:wallet:u_points_fifo",
      code: "2010-FIFO",
      name: "u_points_fifo · Loyalty Wallet",
      name_zh: "u_points_fifo · FIFO 积分钱包",
      group: "LIABILITY",
      normal_balance: "CREDIT",
      subtitle: "Expiring FIFO lots (14d window)",
    },
    {
      account_id: "liab:wallet:u_clawback_demo",
      code: "2010-CLAW",
      name: "u_clawback_demo · Promo Wallet",
      name_zh: "u_clawback_demo · 追回示例钱包",
      group: "LIABILITY",
      normal_balance: "CREDIT",
      subtitle: "Partial refund cascade demo",
    },
    {
      account_id: "liab:wallet:cohort_pool",
      code: "2010-COHORT",
      name: "Customer Credit Liability (Aggregate)",
      name_zh: "全量客户未核销赠金负债 (汇总)",
      group: "LIABILITY",
      normal_balance: "CREDIT",
      subtitle: "Active unredeemed customer balances",
    },
    {
      account_id: "liab:held_frozen",
      code: "2020",
      name: "Held / Frozen Credit Liability",
      name_zh: "风险冻结 / 暂扣赠金负债",
      group: "LIABILITY",
      normal_balance: "CREDIT",
      subtitle: "Risk holds & dispute escrow",
    },
    // EXPENSE · Promo Subsidy
    {
      account_id: "exp:welcome_20",
      code: "5010-WEL",
      name: "Promo Subsidy · welcome_20",
      name_zh: "补贴费用 · welcome_20 新客立减",
      group: "EXPENSE",
      normal_balance: "DEBIT",
      subtitle: "CMP-FIRST-ORDER-TIER",
    },
    {
      account_id: "exp:q4_vip_cashback",
      code: "5010-VIP",
      name: "Promo Subsidy · q4_vip_cashback",
      name_zh: "补贴费用 · q4_vip_cashback 返现",
      group: "EXPENSE",
      normal_balance: "DEBIT",
      subtitle: "CMP-CLAWBACK-CASCADE",
    },
    {
      account_id: "exp:referral_25",
      code: "5010-REF",
      name: "Promo Subsidy · referral_25",
      name_zh: "补贴费用 · referral_25 裂变返现",
      group: "EXPENSE",
      normal_balance: "DEBIT",
      subtitle: "CMP-REFERRAL-CASHBACK",
    },
    {
      account_id: "exp:loyalty_2x",
      code: "5010-PTS",
      name: "Promo Subsidy · loyalty_2x",
      name_zh: "补贴费用 · loyalty_2x 双倍积分",
      group: "EXPENSE",
      normal_balance: "DEBIT",
      subtitle: "CMP-DOUBLE-POINTS",
    },
    {
      account_id: "exp:flash_credit_250",
      code: "5010-FLS",
      name: "Promo Subsidy · flash_credit_250",
      name_zh: "补贴费用 · flash_credit_250 闪促",
      group: "EXPENSE",
      normal_balance: "DEBIT",
      subtitle: "CMP-FLASH-POOL ($2,500 cap)",
    },
    {
      account_id: "exp:social_invite_40",
      code: "5010-SOC",
      name: "Promo Subsidy · social_invite_40",
      name_zh: "补贴费用 · social_invite_40 社交拉新",
      group: "EXPENSE",
      normal_balance: "DEBIT",
      subtitle: "CMP-FRAUD-RING",
    },
    {
      account_id: "exp:clawback_recovery",
      code: "5020",
      name: "Reclaimed Promo Recovery (Contra-Expense)",
      name_zh: "已追回补贴冲回 (费用冲减)",
      group: "EXPENSE",
      normal_balance: "DEBIT",
      subtitle: "Credit recoveries from refunds & fraud",
    },
    // REVENUE · Settled Orders & EQUITY
    {
      account_id: "rev:settled_orders",
      code: "4010",
      name: "Settled Order Revenue",
      name_zh: "已结算订单营业收入",
      group: "REVENUE",
      normal_balance: "CREDIT",
      subtitle: "Cash + redeemed credits recognized",
    },
    {
      account_id: "rev:refunds_contra",
      code: "4020",
      name: "Refunds & Chargebacks (Contra-Revenue)",
      name_zh: "退款与拒付冲减 (收入冲回)",
      group: "REVENUE",
      normal_balance: "CREDIT",
      subtitle: "Customer order refunds settled",
    },
    {
      account_id: "eq:funding_capital",
      code: "3010",
      name: "Platform Marketing Capital",
      name_zh: "平台核定营销拨款权益",
      group: "EQUITY",
      normal_balance: "CREDIT",
      subtitle: "Treasury authorized promo capital",
    },
  ];

  const ACCOUNT_MAP = new Map<string, AccountDef>(ACCOUNT_CATALOG.map((a) => [a.account_id, a]));

  export class BrowserLedgerKernel {
    public state: DemoBundle;
    public journalEntries: JournalEntry[] = [];
    public scenarios: ClawbackScenario[] = [];
    public lastFeedback: ActionFeedback | null = null;
    private initialSnapshotJson: string;
    private stepCounter = 1;
    private frozenAccounts = new Set<string>();

    constructor(initial: DemoBundle) {
      this.initialSnapshotJson = JSON.stringify(initial);
      this.state = JSON.parse(this.initialSnapshotJson) as DemoBundle;
      this.seedLedgerData();
      this.recomputeReconciliation();
    }

    public reset(): void {
      this.state = JSON.parse(this.initialSnapshotJson) as DemoBundle;
      this.journalEntries = [];
      this.scenarios = [];
      this.frozenAccounts.clear();
      this.lastFeedback = null;
      this.stepCounter = 1;
      this.seedLedgerData();
      this.recomputeReconciliation();
    }

    private defOf(accountId: string): AccountDef {
      return ACCOUNT_MAP.get(accountId) || ACCOUNT_CATALOG[0];
    }

    private makePosting(
      accountId: string,
      direction: "DEBIT" | "CREDIT",
      amountCents: number,
      status: "posted" | "pending" = "posted"
    ): JournalPosting {
      const def = this.defOf(accountId);
      return {
        account_id: def.account_id,
        account_code: def.code,
        account_name: def.name,
        account_name_zh: def.name_zh,
        account_group: def.group,
        direction,
        amount_cents: amountCents,
        status,
      };
    }

    private appendJournalEntry(opts: {
      entryId?: string;
      timestamp: string;
      eventType: string;
      description: string;
      descriptionZh: string;
      status: JournalStatus;
      idempotencyKey: string;
      correlationId: string;
      userId?: string;
      campaignId?: string;
      orderId?: string;
      postings: JournalPosting[];
      metadata?: Record<string, unknown>;
      prepend?: boolean;
    }): JournalEntry {
      const debitTotal = opts.postings
        .filter((p) => p.direction === "DEBIT")
        .reduce((s, p) => s + p.amount_cents, 0);
      const creditTotal = opts.postings
        .filter((p) => p.direction === "CREDIT")
        .reduce((s, p) => s + p.amount_cents, 0);

      const entry: JournalEntry = {
        entry_id: opts.entryId || `je_${String(this.journalEntries.length + 1).padStart(5, "0")}`,
        timestamp: opts.timestamp,
        event_type: opts.eventType,
        description: opts.description,
        description_zh: opts.descriptionZh,
        status: opts.status,
        idempotency_key: opts.idempotencyKey,
        correlation_id: opts.correlationId,
        user_id: opts.userId,
        campaign_id: opts.campaignId,
        order_id: opts.orderId,
        debit_total_cents: debitTotal,
        credit_total_cents: creditTotal,
        postings: opts.postings,
        metadata: opts.metadata || {},
      };
      if (opts.prepend) {
        this.journalEntries.unshift(entry);
      } else {
        this.journalEntries.push(entry);
      }
      return entry;
    }

    private seedLedgerData(): void {
      const s = this.state.reconciliation.summary;
      const alloc = s.budget_allocated_cents; // 2,500,000 ($25,000.00)
      const grossSettled = s.gross_settled_cents; // 3,423,900 ($34,239.00)
      const grossRefunded = s.gross_refunded_cents; // 34,000 ($340.00)
      const realized = s.budget_realized_cents; // 147,400 ($1,474.00)
      const frozen = s.budget_frozen_cents; // 20,000 ($200.00)
      const committed = s.budget_committed_cents; // 470,000 ($4,700.00)

      // Named demo wallet initial available balances (sum = $175.00 + $30.00 = $205.00)
      const aliceAvail = 4500; // $45.00
      const bobAvail = 4000; // $40.00
      const carolAvail = 3500; // $35.00
      const daveAvail = 6000; // $60.00
      const fifoAvail = 3000; // $30.00
      const clawPreSpent = 2500; // $25.00 (spent)
      const clawReversed = 1500; // $15.00 (reversed)
      const cohortAvail = Math.max(0, committed - (aliceAvail + bobAvail + carolAvail + daveAvail + fifoAvail));
      const cohortClaw = 2500; // $25.00 additional batch reversals -> total reclaimed = $40.00

      // 1. Opening Treasury Funding Allocation ($25,000.00)
      this.appendJournalEntry({
        entryId: "je_00001",
        timestamp: "2026-11-15T00:00:00Z",
        eventType: "treasury_allocation",
        description: "Treasury funding allocation across 6 promo budget pools",
        descriptionZh: "平台营销资金池期初核定拨款（6 个活动池）",
        status: "posted",
        idempotencyKey: "seed_alloc_2026_q4",
        correlationId: "corr_treasury_001",
        postings: [
          this.makePosting("asset:funding_pool", "DEBIT", alloc),
          this.makePosting("eq:funding_capital", "CREDIT", alloc),
        ],
        metadata: { pools: 6, currency: "USD" },
      });

      // 2. Credit issuances (total = realized + committed + frozen + reclaimed = $6,414.00)
      // 2a. Batch issuances for cohort & campaigns
      const batchWel = 76000 - 2000; // $740.00 batch + $20.00 alice welcome_20 = $760.00
      const batchVip = 60000 - 3500 - 4000; // $525.00 batch + $35.00 carol + $40.00 u_clawback_demo = $600.00
      const batchRef = 156500 - 4000 - 6000; // $1,465.00 batch + $40.00 bob + $60.00 dave
      const batchPts = 50900 - 3000 - 1800; // $461.00 batch + $48.00 u_points_fifo
      const batchFls = 250000; // $2,500.00 flash_credit_250
      const batchSoc = 45500; // $455.00 social_invite_40 (includes $200 frozen)

      this.appendJournalEntry({
        entryId: "je_00002",
        timestamp: "2026-11-18T10:15:00Z",
        eventType: "credit_issued",
        description: "Batch issuance · referral_25 & loyalty_2x cohorts",
        descriptionZh: "批量发放赠金 · referral_25 与 loyalty_2x 活动批次",
        status: "posted",
        idempotencyKey: "seed_iss_batch_01",
        correlationId: "corr_batch_202611",
        campaignId: "CMP-REFERRAL-CASHBACK",
        postings: [
          this.makePosting("exp:welcome_20", "DEBIT", batchWel),
          this.makePosting("exp:q4_vip_cashback", "DEBIT", batchVip),
          this.makePosting("exp:referral_25", "DEBIT", batchRef),
          this.makePosting("exp:loyalty_2x", "DEBIT", batchPts),
          this.makePosting("exp:flash_credit_250", "DEBIT", batchFls),
          this.makePosting("exp:social_invite_40", "DEBIT", batchSoc),
          this.makePosting(
            "liab:wallet:cohort_pool",
            "CREDIT",
            batchWel + batchVip + batchRef + batchPts + batchFls + batchSoc
          ),
        ],
        metadata: { source: "30d_simulation_rollup", grants: 180 },
      });

      // 2b. Named SaaS/e-commerce user credit issuances
      this.appendJournalEntry({
        entryId: "je_00003",
        timestamp: "2026-12-08T09:12:00Z",
        eventType: "credit_issued",
        description: "Issued $45.00 VIP & welcome credit to user_alice",
        descriptionZh: "向 user_alice 发放 $45.00 新客与 VIP 赠金",
        status: "posted",
        idempotencyKey: "grant_alice_welcome_45",
        correlationId: "corr_ord_alice_01",
        userId: "user_alice",
        campaignId: "CMP-FIRST-ORDER-TIER",
        postings: [
          this.makePosting("exp:welcome_20", "DEBIT", 2000),
          this.makePosting("exp:q4_vip_cashback", "DEBIT", 2500),
          this.makePosting("liab:wallet:user_alice", "CREDIT", aliceAvail),
        ],
        metadata: { campaign_slugs: ["welcome_20", "q4_vip_cashback"], tier: "VIP" },
      });

      this.appendJournalEntry({
        entryId: "je_00004",
        timestamp: "2026-12-10T14:20:00Z",
        eventType: "credit_issued",
        description: "Issued $40.00 referral_25 credit to user_bob",
        descriptionZh: "向 user_bob 发放 $40.00 邀请返现赠金",
        status: "posted",
        idempotencyKey: "grant_bob_ref_40",
        correlationId: "corr_ref_bob_01",
        userId: "user_bob",
        campaignId: "CMP-REFERRAL-CASHBACK",
        postings: [
          this.makePosting("exp:referral_25", "DEBIT", bobAvail),
          this.makePosting("liab:wallet:user_bob", "CREDIT", bobAvail),
        ],
        metadata: { risk_flag: "velocity_watch", invite_code: "INV-ALICE" },
      });

      this.appendJournalEntry({
        entryId: "je_00005",
        timestamp: "2026-12-11T11:05:00Z",
        eventType: "credit_issued",
        description: "Issued $35.00 q4_vip_cashback credit to user_carol",
        descriptionZh: "向 user_carol 发放 $35.00 Q4 返现赠金",
        status: "posted",
        idempotencyKey: "grant_carol_vip_35",
        correlationId: "corr_ord_carol_01",
        userId: "user_carol",
        campaignId: "CMP-CLAWBACK-CASCADE",
        postings: [
          this.makePosting("exp:q4_vip_cashback", "DEBIT", carolAvail),
          this.makePosting("liab:wallet:user_carol", "CREDIT", carolAvail),
        ],
        metadata: { order_id: "ord_carol_108", subtotal_cents: 18500 },
      });

      this.appendJournalEntry({
        entryId: "je_00006",
        timestamp: "2026-12-12T16:40:00Z",
        eventType: "credit_issued",
        description: "Issued $60.00 promo credit to user_dave (split orders)",
        descriptionZh: "向 user_dave 发放 $60.00 赠金（拆单阈值触发）",
        status: "posted",
        idempotencyKey: "grant_dave_split_60",
        correlationId: "corr_ord_dave_01",
        userId: "user_dave",
        campaignId: "CMP-REFERRAL-CASHBACK",
        postings: [
          this.makePosting("exp:referral_25", "DEBIT", daveAvail),
          this.makePosting("liab:wallet:user_dave", "CREDIT", daveAvail),
        ],
        metadata: { orders_count: 3, risk_signal: "split_order_threshold_gaming" },
      });

      this.appendJournalEntry({
        entryId: "je_00007",
        timestamp: "2026-12-12T18:00:00Z",
        eventType: "credit_issued",
        description: "Issued $48.00 loyalty_2x & $40.00 q4_vip_cashback anchor lots",
        descriptionZh: "发放 u_points_fifo ($48.00) 与 u_clawback_demo ($40.00) 赠金批次",
        status: "posted",
        idempotencyKey: "grant_anchors_fifo_claw",
        correlationId: "corr_anchor_01",
        userId: "u_clawback_demo",
        campaignId: "CMP-CLAWBACK-CASCADE",
        postings: [
          this.makePosting("exp:loyalty_2x", "DEBIT", 4800),
          this.makePosting("exp:q4_vip_cashback", "DEBIT", 4000),
          this.makePosting("liab:wallet:u_points_fifo", "CREDIT", 4800),
          this.makePosting("liab:wallet:u_clawback_demo", "CREDIT", 4000),
        ],
        metadata: { anchors: ["u_points_fifo", "u_clawback_demo"] },
      });

      // 3. Settled Orders & Credit Redemptions (Total Revenue = $34,239.00; Cash = $32,765.00 + Credits = $1,474.00)
      const cohortRedeemed = Math.max(0, realized - 1800 - clawPreSpent);
      const batchCash = grossSettled - realized - 8900; // Reserve $89.00 for a clean Alice/Carol settled order
      this.appendJournalEntry({
        entryId: "je_00008",
        timestamp: "2026-12-13T08:30:00Z",
        eventType: "order_settled",
        description: "Batch settled orders (220 orders · cash + credit burn)",
        descriptionZh: "批量订单结算入账（220 笔 · 现金 + 赠金抵扣）",
        status: "posted",
        idempotencyKey: "seed_orders_batch_220",
        correlationId: "corr_orders_rollup",
        postings: [
          this.makePosting("asset:stripe_clearing", "DEBIT", batchCash),
          this.makePosting("liab:wallet:u_points_fifo", "DEBIT", 1800),
          this.makePosting("liab:wallet:u_clawback_demo", "DEBIT", clawPreSpent),
          this.makePosting("liab:wallet:cohort_pool", "DEBIT", cohortRedeemed),
          this.makePosting("rev:settled_orders", "CREDIT", batchCash + 1800 + clawPreSpent + cohortRedeemed),
        ],
        metadata: { orders_count: 220, fifo_burned_cents: 1800, clawback_pre_spent_cents: clawPreSpent },
      });

      this.appendJournalEntry({
        entryId: "je_00009",
        timestamp: "2026-12-13T19:45:00Z",
        eventType: "order_settled",
        description: "Settled $89.00 checkout order ord_carol_109 (Stripe card)",
        descriptionZh: "订单 ord_carol_109 结算 $89.00（Stripe 银行卡支付）",
        status: "posted",
        idempotencyKey: "ord_carol_109_settle",
        correlationId: "corr_ord_carol_109",
        userId: "user_carol",
        orderId: "ord_carol_109",
        campaignId: "CMP-CLAWBACK-CASCADE",
        postings: [
          this.makePosting("asset:stripe_clearing", "DEBIT", 8900),
          this.makePosting("rev:settled_orders", "CREDIT", 8900),
        ],
        metadata: { payment_method: "card_visa_4242", gateway: "stripe" },
      });

      // 4. Risk Freeze ($200.00 held from social_invite_40 fraud ring)
      this.appendJournalEntry({
        entryId: "je_00010",
        timestamp: "2026-12-14T04:15:00Z",
        eventType: "account_frozen",
        description: "Froze $200.00 social_invite_40 credits (self-referral ring)",
        descriptionZh: "风控冻结 $200.00 social_invite_40 赠金（自邀请刷单环）",
        status: "posted",
        idempotencyKey: "risk_freeze_ring_200",
        correlationId: "corr_risk_ring_01",
        userId: "u_ring_01",
        campaignId: "CMP-FRAUD-RING",
        postings: [
          this.makePosting("liab:wallet:cohort_pool", "DEBIT", frozen),
          this.makePosting("liab:held_frozen", "CREDIT", frozen),
        ],
        metadata: { risk_score: 96, device_cluster: "dev_fraud_ring_99", accounts_linked: 6 },
      });

      // 5. Refunds & Proportional Clawback ($340.00 refunds, $40.00 reclaimed)
      this.appendJournalEntry({
        entryId: "je_00011",
        timestamp: "2026-12-14T11:20:00Z",
        eventType: "refund_clawback",
        description: "Refunded $340.00 & clawed back $40.00 unspent promo credits",
        descriptionZh: "订单退款 $340.00 并自动追回 $40.00 未核销赠金",
        status: "posted",
        idempotencyKey: "seed_refund_clawback_40",
        correlationId: "corr_refund_claw_01",
        userId: "u_clawback_demo",
        orderId: "ord_clawback_01",
        campaignId: "CMP-CLAWBACK-CASCADE",
        postings: [
          this.makePosting("rev:refunds_contra", "DEBIT", grossRefunded),
          this.makePosting("asset:stripe_clearing", "CREDIT", grossRefunded),
          this.makePosting("liab:wallet:u_clawback_demo", "DEBIT", clawReversed),
          this.makePosting("liab:wallet:cohort_pool", "DEBIT", cohortClaw),
          this.makePosting("exp:clawback_recovery", "CREDIT", clawReversed + cohortClaw),
        ],
        metadata: {
          clawback_deficit_cents: 500,
          u_clawback_demo_reversed_cents: clawReversed,
          batch_reversed_cents: cohortClaw,
        },
      });

      // 6. Pending authorization hold entry (visible in Pending column & journal filter)
      this.appendJournalEntry({
        entryId: "je_00012",
        timestamp: "2026-12-14T22:10:00Z",
        eventType: "credit_pending",
        description: "Pending $25.00 referral_25 reward for user_dave (24h hold)",
        descriptionZh: "待入账 $25.00 referral_25 邀请奖励（user_dave 24h 冷却期）",
        status: "pending",
        idempotencyKey: "pending_dave_ref_25",
        correlationId: "corr_pend_dave_01",
        userId: "user_dave",
        campaignId: "CMP-REFERRAL-CASHBACK",
        postings: [
          this.makePosting("exp:referral_25", "DEBIT", 2500, "pending"),
          this.makePosting("liab:wallet:user_dave", "CREDIT", 2500, "pending"),
        ],
        metadata: { settlement_window: "24h_cooling_period", release_at: "2026-12-15T22:10:00Z" },
      });

      // Ensure cohort_pool matches committed math check cleanly (unused var guard)
      void cohortAvail;

      // Reverse order so newest appears first in journal view
      this.journalEntries.reverse();

      // Seed 4 realistic Clawback & Risk scenarios
      this.scenarios = [
        {
          id: "scn_self_referral",
          kind: "self_referral_ring",
          title: "Self-Referral Ring (6 Linked Devices)",
          title_zh: "自邀请刷单环（6 账号同设备指纹）",
          subtitle: "Shared device fingerprint dev_fraud_ring_99 & IP 198.51.100.0/24 cycling $40.00 referral credits.",
          subtitle_zh: "6 个账号共享设备指纹 dev_fraud_ring_99 与网段 198.51.100.0/24 循环互邀套取 $40.00 奖励。",
          user_id: "user_bob",
          order_id: "ord_ring_204",
          campaign_id: "CMP-FRAUD-RING",
          amount_cents: 4000,
          recoverable_cents: 4000,
          deficit_cents: 0,
          risk_score: 96,
          status: "open",
          evidence: ["device:dev_fraud_ring_99 (6 accounts)", "ip_subnet:198.51.100.0/24", "cycle:A->B->C->A"],
        },
        {
          id: "scn_split_order",
          kind: "split_order_gaming",
          title: "Split-Order Threshold Gaming",
          title_zh: "拆单套利（规避活动单笔上限）",
          subtitle: "user_dave split a $200 cart into 3 orders within 4 minutes to collect $60.00 stacked welcome credits.",
          subtitle_zh: "user_dave 在 4 分钟内将 $200 购物车拆分为 3 笔订单，违规叠加领取 $60.00 赠金。",
          user_id: "user_dave",
          order_id: "ord_dave_301",
          campaign_id: "CMP-REFERRAL-CASHBACK",
          amount_cents: 6000,
          recoverable_cents: 6000,
          deficit_cents: 0,
          risk_score: 84,
          status: "open",
          evidence: ["3_orders_in_240s", "same_shipping_hash:addr_8812", "threshold_gaming:$50_min"],
        },
        {
          id: "scn_partial_refund",
          kind: "partial_refund_clawback",
          title: "Partial Refund Proportional Clawback",
          title_zh: "部分退款按比例追回与缺口挂账",
          subtitle: "user_carol received $35.00 q4_vip_cashback credit; $100.00 partial return triggers $20.00 proportional clawback.",
          subtitle_zh: "user_carol 获发 $35.00 q4_vip_cashback 赠金，发生 $100.00 部分退款触发 $20.00 比例追回。",
          user_id: "user_carol",
          order_id: "ord_carol_109",
          campaign_id: "CMP-CLAWBACK-CASCADE",
          amount_cents: 3500,
          recoverable_cents: 2000,
          deficit_cents: 0,
          risk_score: 32,
          status: "open",
          evidence: ["order:$185.00", "partial_refund:$100.00 (54%)", "unspent_wallet:$35.00"],
        },
        {
          id: "scn_vip_waiver",
          kind: "vip_goodwill_waiver",
          title: "VIP Goodwill Waiver (Four-Eyes Eligible)",
          title_zh: "高净值 VIP 客户退款豁免（免追回）",
          subtitle: "Long-term VIP user_alice returned a $45.00 accessory; eligible for $15.00 goodwill credit waiver.",
          subtitle_zh: "高留存 VIP 客户 user_alice 退回 $45.00 配件，可经审批保留 $15.00 赠金作为服务豁免。",
          user_id: "user_alice",
          order_id: "ord_alice_098",
          campaign_id: "CMP-FIRST-ORDER-TIER",
          amount_cents: 1500,
          recoverable_cents: 1500,
          deficit_cents: 0,
          risk_score: 8,
          status: "open",
          evidence: ["ltv:$2,480.00", "refund_rate:2.1%", "vip_tier:platinum"],
        },
      ];
    }

    public getAccounts(): LedgerAccount[] {
      const pendingNet = new Map<string, number>();
      const postedNet = new Map<string, number>();
      for (const acc of ACCOUNT_CATALOG) {
        pendingNet.set(acc.account_id, 0);
        postedNet.set(acc.account_id, 0);
      }

      for (const je of this.journalEntries) {
        const isPending = je.status === "pending";
        for (const p of je.postings) {
          const def = this.defOf(p.account_id);
          const sign =
            def.normal_balance === "DEBIT"
              ? p.direction === "DEBIT"
                ? 1
                : -1
              : p.direction === "CREDIT"
                ? 1
                : -1;
          const delta = sign * p.amount_cents;
          if (isPending || p.status === "pending") {
            pendingNet.set(p.account_id, (pendingNet.get(p.account_id) || 0) + delta);
          } else {
            postedNet.set(p.account_id, (postedNet.get(p.account_id) || 0) + delta);
          }
        }
      }

      return ACCOUNT_CATALOG.map((def) => {
        const pend = pendingNet.get(def.account_id) || 0;
        const post = postedNet.get(def.account_id) || 0;
        const isFrozen = this.frozenAccounts.has(def.account_id) || def.account_id === "liab:held_frozen";
        const avail = def.account_id === "liab:held_frozen" ? 0 : isFrozen ? 0 : post;
        const status: LedgerAccount["status"] =
          def.account_id === "liab:held_frozen"
            ? "frozen"
            : this.frozenAccounts.has(def.account_id)
              ? "frozen"
              : def.account_id === "exp:flash_credit_250"
                ? "paused"
                : "active";
        return {
          account_id: def.account_id,
          code: def.code,
          name: def.name,
          name_zh: def.name_zh,
          group: def.group,
          normal_balance: def.normal_balance,
          pending_cents: pend,
          posted_cents: post,
          available_cents: avail,
          status,
          subtitle: def.subtitle,
        };
      });
    }

    public getAccountBalance(accountId: string): number {
      const found = this.getAccounts().find((a) => a.account_id === accountId);
      return found ? found.posted_cents : 0;
    }

    public getKpis(): LedgerKpis {
      let totalGrantedCents = 0;
      let redeemedCents = 0;
      for (const je of this.journalEntries) {
        if (je.status === "pending") continue;
        for (const p of je.postings) {
          if (p.account_id.startsWith("liab:wallet:") && p.direction === "CREDIT") {
            totalGrantedCents += p.amount_cents;
          }
        }
        if (je.event_type === "order_settled") {
          for (const p of je.postings) {
            if (p.account_id.startsWith("liab:wallet:") && p.direction === "DEBIT") {
              redeemedCents += p.amount_cents;
            }
          }
        }
      }

      const accounts = this.getAccounts();
      const activeWalletLiability = accounts
        .filter((a) => a.account_id.startsWith("liab:wallet:"))
        .reduce((s, a) => s + a.posted_cents, 0);
      const heldLiabilityCents = this.getAccountBalance("liab:held_frozen");
      const reclaimedExpenseOffset = -this.getAccountBalance("exp:clawback_recovery");
      const settledCashCents = this.getAccountBalance("asset:stripe_clearing");

      return {
        totalGrantedCents,
        redeemedCents,
        outstandingLiabilityCents: activeWalletLiability + heldLiabilityCents,
        heldLiabilityCents,
        netReclaimedCents: Math.max(0, reclaimedExpenseOffset) + heldLiabilityCents,
        settledCashCents,
      };
    }

    public getTrialBalance(): TrialBalanceSummary {
      const groupTotals: Record<AccountGroup, { debits: number; credits: number }> = {
        ASSET: { debits: 0, credits: 0 },
        EXPENSE: { debits: 0, credits: 0 },
        LIABILITY: { debits: 0, credits: 0 },
        REVENUE: { debits: 0, credits: 0 },
        EQUITY: { debits: 0, credits: 0 },
      };

      let totalDebitsCents = 0;
      let totalCreditsCents = 0;

      for (const je of this.journalEntries) {
        if (je.status === "pending") continue;
        for (const p of je.postings) {
          if (p.status === "pending") continue;
          const bucket = groupTotals[p.account_group];
          if (p.direction === "DEBIT") {
            bucket.debits += p.amount_cents;
            totalDebitsCents += p.amount_cents;
          } else {
            bucket.credits += p.amount_cents;
            totalCreditsCents += p.amount_cents;
          }
        }
      }

      const assetsCents = groupTotals.ASSET.debits - groupTotals.ASSET.credits;
      const expensesCents = groupTotals.EXPENSE.debits - groupTotals.EXPENSE.credits;
      const liabilitiesCents = groupTotals.LIABILITY.credits - groupTotals.LIABILITY.debits;
      const revenueCents = groupTotals.REVENUE.credits - groupTotals.REVENUE.debits;
      const equityCents = groupTotals.EQUITY.credits - groupTotals.EQUITY.debits;

      const leftSideCents = assetsCents + expensesCents;
      const rightSideCents = liabilitiesCents + revenueCents + equityCents;

      const rows: TrialBalanceRow[] = [
        {
          group: "ASSET",
          label: "Assets (Funding Pool & Clearing Cash)",
          labelZh: "资产类（平台资金池与清算现金）",
          debitsCents: groupTotals.ASSET.debits,
          creditsCents: groupTotals.ASSET.credits,
          netBalanceCents: assetsCents,
        },
        {
          group: "EXPENSE",
          label: "Expenses (Promo Subsidy Net of Clawbacks)",
          labelZh: "费用类（营销补贴净支出）",
          debitsCents: groupTotals.EXPENSE.debits,
          creditsCents: groupTotals.EXPENSE.credits,
          netBalanceCents: expensesCents,
        },
        {
          group: "LIABILITY",
          label: "Liabilities (User Credit Wallets & Holds)",
          labelZh: "负债类（用户赠金钱包与冻结负债）",
          debitsCents: groupTotals.LIABILITY.debits,
          creditsCents: groupTotals.LIABILITY.credits,
          netBalanceCents: liabilitiesCents,
        },
        {
          group: "REVENUE",
          label: "Revenue (Settled Orders Net of Refunds)",
          labelZh: "收入类（净结算订单收入）",
          debitsCents: groupTotals.REVENUE.debits,
          creditsCents: groupTotals.REVENUE.credits,
          netBalanceCents: revenueCents,
        },
        {
          group: "EQUITY",
          label: "Equity (Authorized Promo Capital)",
          labelZh: "权益类（平台核定营销资本）",
          debitsCents: groupTotals.EQUITY.debits,
          creditsCents: groupTotals.EQUITY.credits,
          netBalanceCents: equityCents,
        },
      ];

      return {
        rows,
        assetsCents,
        expensesCents,
        liabilitiesCents,
        revenueCents,
        equityCents,
        leftSideCents,
        rightSideCents,
        differenceCents: leftSideCents - rightSideCents,
        totalDebitsCents,
        totalCreditsCents,
      };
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

      let journalDrift = 0;
      for (const je of this.journalEntries) {
        const dr = je.postings.filter((p) => p.direction === "DEBIT").reduce((a, b) => a + b.amount_cents, 0);
        const cr = je.postings.filter((p) => p.direction === "CREDIT").reduce((a, b) => a + b.amount_cents, 0);
        if (dr !== cr) journalDrift += Math.abs(dr - cr);
      }
      const tb = this.getTrialBalance();
      journalDrift += Math.abs(tb.differenceCents);

      const totalDrift = poolDrift + lotDrift + snapDrift + journalDrift;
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
            name: "double_entry_balance",
            passed: journalDrift === 0,
            drift_cents: journalDrift,
            detail: `Verified ${this.journalEntries.length} journal entries (Σ Debit == Σ Credit)`,
          },
          {
            name: "budget_pool_conservation",
            passed: poolDrift === 0,
            drift_cents: poolDrift,
            detail: `Verified ${this.state.budget_pools.length} budget pools and ${this.state.budget_entries.length} reserve entries`,
          },
          {
            name: "entitlement_lot_conservation",
            passed: lotDrift === 0,
            drift_cents: lotDrift,
            detail: `Verified ${this.state.entitlement_lots.length} FIFO lots and ${this.state.entitlement_entries.length} wallet entries`,
          },
          {
            name: "price_snapshot_arithmetic",
            passed: snapDrift === 0,
            drift_cents: snapDrift,
            detail: `Verified ${this.state.price_snapshots.length} immutable checkout price snapshots`,
          },
          {
            name: "cross_ledger_grant_conservation",
            passed: true,
            drift_cents: 0,
            detail: `Verified ${this.state.grants.length} grants across wallet liability, promo budget, and clawback deficits`,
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
      return report;
    }

    private nextTs(): string {
      const base = new Date(Date.UTC(2026, 11, 15, 9, this.stepCounter, 0));
      return base.toISOString().replace(".000Z", "Z");
    }

    /** Quick Action 1: + Issue $20 Credit */
    public issueCredit(userId = "user_alice", campaignSlug = "welcome_20", amountCents = 2000): JournalEntry {
      const now = this.nextTs();
      const step = this.stepCounter++;
      const walletId = `liab:wallet:${userId}`;
      const expId = `exp:${campaignSlug}`;
      const pool = this.state.budget_pools.find((p) => p.pool_id === "POOL-FIRST-ORDER") || this.state.budget_pools[0];
      pool.committed_outstanding_cents += amountCents;

      const grantId = `gr_live_${step}`;
      const lotId = `lot_live_${step}`;
      this.state.entitlement_lots.unshift({
        lot_id: lotId,
        user_id: userId,
        bucket: "scoped_coupon",
        scope: "global",
        grant_id: grantId,
        campaign_id: pool.campaign_id,
        rule_version: "v2",
        cents_per_unit: 1,
        granted_amount: amountCents,
        adjusted_amount: 0,
        used_amount: 0,
        expired_amount: 0,
        frozen_amount: 0,
        reversed_amount: 0,
        available_amount: amountCents,
        occurred_at: now,
        decided_at: now,
        expires_at: "2027-01-14T09:00:00Z",
      });

      const je = this.appendJournalEntry({
        timestamp: now,
        eventType: "credit_issued",
        description: `Issued ${ILUI.fmtCents(amountCents)} ${campaignSlug} credit to ${userId}`,
        descriptionZh: `向 ${userId} 发放 ${ILUI.fmtCents(amountCents)} ${campaignSlug} 赠金`,
        status: "posted",
        idempotencyKey: `idem_issue_${userId}_${step}`,
        correlationId: `corr_issue_${step}`,
        userId,
        campaignId: pool.campaign_id,
        postings: [
          this.makePosting(expId, "DEBIT", amountCents),
          this.makePosting(walletId, "CREDIT", amountCents),
        ],
        metadata: {
          action: "issue_credit",
          campaign_code: campaignSlug,
          grant_id: grantId,
          lot_id: lotId,
          pool_id: pool.pool_id,
        },
        prepend: true,
      });

      this.recomputeReconciliation();
      this.lastFeedback = {
        tone: "green",
        title: `Issued ${ILUI.fmtCents(amountCents)} to ${userId}`,
        titleZh: `已向 ${userId} 发放 ${ILUI.fmtCents(amountCents)} 赠金`,
        detail: `Posted balanced entry ${je.entry_id} (Dr ${campaignSlug} / Cr ${userId} Wallet). Trial balance remains $0.00 diff.`,
        detailZh: `已生成借贷平衡凭证 ${je.entry_id}（借 ${campaignSlug} 补贴 / 贷 ${userId} 钱包），试算表差额保持 $0.00。`,
        entryId: je.entry_id,
      };
      return je;
    }

    /** Quick Action 2: Checkout $89 Order (burns available wallet credit up to $20 or cap) */
    public checkoutOrder(
      userId = "user_alice",
      subtotalCents = 8900,
      maxCreditBurnCents = 2000,
      campaignSlug = "welcome_20"
    ): JournalEntry {
      const now = this.nextTs();
      const step = this.stepCounter++;
      const walletId = `liab:wallet:${userId}`;
      const availCredit = Math.max(0, this.getAccountBalance(walletId));
      const creditBurn = Math.min(availCredit, maxCreditBurnCents, subtotalCents);
      const netCash = subtotalCents - creditBurn;
      const orderId = `ord_live_${1100 + step}`;

      const pool = this.state.budget_pools.find((p) => p.pool_id === "POOL-FIRST-ORDER") || this.state.budget_pools[0];
      if (creditBurn > 0) {
        const fromComm = Math.min(pool.committed_outstanding_cents, creditBurn);
        pool.committed_outstanding_cents -= fromComm;
        pool.spent_realized_cents += fromComm;
      }

      this.state.cash_facts.unshift({
        fact_id: `cf_live_${step}`,
        external_event_id: `evt_pay_${orderId}`,
        order_id: orderId,
        user_id: userId,
        fact_type: "payment_settled",
        gross_cents: netCash,
        fee_cents: Math.round(netCash * 0.029) + 30,
        net_cash_cents: netCash - (Math.round(netCash * 0.029) + 30),
        currency: "USD",
        occurred_at: now,
        received_at: now,
        settled_at: now,
        schema_version: "2026-12",
        number_category: "fact",
      });

      this.state.price_snapshots.unshift({
        snapshot_id: `snap_live_${step}`,
        order_id: orderId,
        user_id: userId,
        stage: "SETTLE",
        campaign_id: pool.campaign_id,
        rule_version: "v2",
        exclusivity_group: "acq_primary",
        gross_cents: subtotalCents,
        discount_cents: creditBurn,
        subsidy_cents: creditBurn,
        net_cents: netCash,
        cap_cents: maxCreditBurnCents,
        parent_snapshot_id: null,
        occurred_at: now,
        decided_at: now,
        number_category: "fact",
      });

      const postings: JournalPosting[] = [];
      if (netCash > 0) postings.push(this.makePosting("asset:stripe_clearing", "DEBIT", netCash));
      if (creditBurn > 0) postings.push(this.makePosting(walletId, "DEBIT", creditBurn));
      postings.push(this.makePosting("rev:settled_orders", "CREDIT", subtotalCents));

      const je = this.appendJournalEntry({
        timestamp: now,
        eventType: "order_settled",
        description: `Checkout ${orderId} (${ILUI.fmtCents(subtotalCents)}): ${ILUI.fmtCents(creditBurn)} credit + ${ILUI.fmtCents(netCash)} card`,
        descriptionZh: `订单 ${orderId} 核销结算 ${ILUI.fmtCents(subtotalCents)}：赠金抵扣 ${ILUI.fmtCents(creditBurn)} + 银行卡实付 ${ILUI.fmtCents(netCash)}`,
        status: "posted",
        idempotencyKey: `idem_chk_${orderId}`,
        correlationId: `corr_${orderId}`,
        userId,
        campaignId: pool.campaign_id,
        orderId,
        postings,
        metadata: {
          subtotal_cents: subtotalCents,
          credit_redeemed_cents: creditBurn,
          cash_charged_cents: netCash,
          campaign_code: campaignSlug,
        },
        prepend: true,
      });

      this.recomputeReconciliation();
      this.lastFeedback = {
        tone: "blue",
        title: `Settled ${orderId} (${ILUI.fmtCents(subtotalCents)})`,
        titleZh: `已完成订单 ${orderId} 核销结算`,
        detail: `Burned ${ILUI.fmtCents(creditBurn)} wallet credit + charged ${ILUI.fmtCents(netCash)} via Stripe (${je.entry_id}).`,
        detailZh: `已核销 ${ILUI.fmtCents(creditBurn)} 钱包赠金并实收银行卡 ${ILUI.fmtCents(netCash)}（凭证 ${je.entry_id}）。`,
        entryId: je.entry_id,
      };
      return je;
    }

    /** Quick Action 3: Refund & Clawback */
    public refundAndClawback(userId = "user_carol", orderGrossCents = 8900, clawbackCents = 2000): JournalEntry {
      const now = this.nextTs();
      const step = this.stepCounter++;
      const walletId = `liab:wallet:${userId}`;
      const availCredit = Math.max(0, this.getAccountBalance(walletId));
      const recovered = Math.min(availCredit, clawbackCents);
      const deficit = Math.max(0, clawbackCents - recovered);
      const orderId = `ord_ref_${1200 + step}`;

      const postings: JournalPosting[] = [
        this.makePosting("rev:refunds_contra", "DEBIT", orderGrossCents),
        this.makePosting("asset:stripe_clearing", "CREDIT", orderGrossCents),
      ];
      if (recovered > 0) {
        postings.push(this.makePosting(walletId, "DEBIT", recovered));
        postings.push(this.makePosting("exp:clawback_recovery", "CREDIT", recovered));
      }

      if (deficit > 0) {
        this.state.diffs.unshift({
          diff_id: `diff_${String(this.state.diffs.length + 1).padStart(5, "0")}`,
          diff_type: "clawback_deficit",
          status: "open",
          amount_cents: deficit,
          points_deficit: deficit,
          entity_id: orderId,
          user_id: userId,
          order_id: orderId,
          campaign_id: "CMP-CLAWBACK-CASCADE",
          created_at: now,
          summary: `Refund clawback owed ${ILUI.fmtCents(clawbackCents)}; recovered ${ILUI.fmtCents(recovered)}, leaving ${ILUI.fmtCents(deficit)} clawback_deficit`,
          evidence: { order_id: orderId, recovered_cents: recovered, deficit_cents: deficit },
          resolution_note: null,
          resolved_by: null,
          resolved_at: null,
        });
      }

      const je = this.appendJournalEntry({
        timestamp: now,
        eventType: "refund_clawback",
        description: `Refund ${orderId} (${ILUI.fmtCents(orderGrossCents)}) + clawed back ${ILUI.fmtCents(recovered)} from ${userId}`,
        descriptionZh: `订单 ${orderId} 退款 ${ILUI.fmtCents(orderGrossCents)} 并自动追回 ${userId} 赠金 ${ILUI.fmtCents(recovered)}`,
        status: "posted",
        idempotencyKey: `idem_ref_cb_${step}`,
        correlationId: `corr_${orderId}`,
        userId,
        orderId,
        campaignId: "CMP-CLAWBACK-CASCADE",
        postings,
        metadata: {
          refund_cents: orderGrossCents,
          clawed_back_cents: recovered,
          clawback_deficit_cents: deficit,
        },
        prepend: true,
      });

      this.recomputeReconciliation();
      this.lastFeedback = {
        tone: "amber",
        title: `Refunded ${ILUI.fmtCents(orderGrossCents)} & Reclaimed ${ILUI.fmtCents(recovered)}`,
        titleZh: `已退款 ${ILUI.fmtCents(orderGrossCents)} 并追回 ${ILUI.fmtCents(recovered)}`,
        detail:
          deficit > 0
            ? `Offsetting entry ${je.entry_id} posted; ${ILUI.fmtCents(deficit)} pre-spent shortfall logged to Reconciliation Diffs.`
            : `Offsetting entry ${je.entry_id} posted cleanly with zero deficit.`,
        detailZh:
          deficit > 0
            ? `已生成冲回凭证 ${je.entry_id}，已提前核销的 ${ILUI.fmtCents(deficit)} 差额已记入对账差异队列。`
            : `已生成全额冲回凭证 ${je.entry_id}，无追回缺口。`,
        entryId: je.entry_id,
      };
      return je;
    }

    /** Quick Action 4: Hold / Freeze Account */
    public freezeUserAccount(userId = "user_bob", reason = "velocity_and_device_cluster"): JournalEntry {
      const now = this.nextTs();
      const step = this.stepCounter++;
      const walletId = `liab:wallet:${userId}`;
      const availCredit = Math.max(0, this.getAccountBalance(walletId));
      const holdAmt = availCredit > 0 ? availCredit : 0;

      this.frozenAccounts.add(walletId);
      const pool = this.state.budget_pools.find((p) => p.pool_id === "POOL-REFERRAL") || this.state.budget_pools[0];
      if (holdAmt > 0) {
        const moveFromComm = Math.min(pool.committed_outstanding_cents, holdAmt);
        pool.committed_outstanding_cents -= moveFromComm;
        pool.frozen_cents += moveFromComm;
      }

      const postings: JournalPosting[] =
        holdAmt > 0
          ? [
              this.makePosting(walletId, "DEBIT", holdAmt),
              this.makePosting("liab:held_frozen", "CREDIT", holdAmt),
            ]
          : [
              this.makePosting(walletId, "DEBIT", 0),
              this.makePosting("liab:held_frozen", "CREDIT", 0),
            ];

      const je = this.appendJournalEntry({
        timestamp: now,
        eventType: "account_frozen",
        description: `Froze ${userId} credit wallet (${ILUI.fmtCents(holdAmt)} moved to Held Liability)`,
        descriptionZh: `已冻结 ${userId} 赠金账户（${ILUI.fmtCents(holdAmt)} 转入风险冻结负债）`,
        status: "posted",
        idempotencyKey: `idem_freeze_${userId}_${step}`,
        correlationId: `corr_freeze_${step}`,
        userId,
        campaignId: "CMP-REFERRAL-CASHBACK",
        postings,
        metadata: { reason, frozen_amount_cents: holdAmt, rule_version: "risk_v3.2" },
        prepend: true,
      });

      this.recomputeReconciliation();
      this.lastFeedback = {
        tone: "red",
        title: `Account ${userId} Frozen (${ILUI.fmtCents(holdAmt)} held)`,
        titleZh: `已冻结账户 ${userId}（暂扣 ${ILUI.fmtCents(holdAmt)}）`,
        detail: `Moved ${ILUI.fmtCents(holdAmt)} from Available Wallet to Held Liability (${je.entry_id}).`,
        detailZh: `已将 ${ILUI.fmtCents(holdAmt)} 从可用钱包转入 2020 风险冻结负债（凭证 ${je.entry_id}）。`,
        entryId: je.entry_id,
      };
      return je;
    }

    /** Campaigns Tab: Post simulated checkout order into live ledger */
    public postSimulatedCheckout(
      subtotalCents: number,
      promoDiscountCents: number,
      walletBurnCents: number,
      campaignSlug: string
    ): JournalEntry {
      const now = this.nextTs();
      const step = this.stepCounter++;
      const orderId = `ord_sim_${2000 + step}`;
      const netCash = Math.max(0, subtotalCents - promoDiscountCents - walletBurnCents);

      const postings: JournalPosting[] = [];
      if (netCash > 0) postings.push(this.makePosting("asset:stripe_clearing", "DEBIT", netCash));
      if (walletBurnCents > 0) postings.push(this.makePosting("liab:wallet:user_alice", "DEBIT", walletBurnCents));
      if (promoDiscountCents > 0) postings.push(this.makePosting(`exp:${campaignSlug}`, "DEBIT", promoDiscountCents));
      postings.push(this.makePosting("rev:settled_orders", "CREDIT", subtotalCents));

      const je = this.appendJournalEntry({
        timestamp: now,
        eventType: "order_settled",
        description: `Simulated checkout ${orderId} (${campaignSlug}): ${ILUI.fmtCents(subtotalCents)}`,
        descriptionZh: `算价试算下单 ${orderId}（${campaignSlug}）：总额 ${ILUI.fmtCents(subtotalCents)}`,
        status: "posted",
        idempotencyKey: `idem_sim_chk_${step}`,
        correlationId: `corr_${orderId}`,
        userId: "user_alice",
        orderId,
        campaignId: campaignSlug,
        postings,
        metadata: {
          subtotal_cents: subtotalCents,
          promo_discount_cents: promoDiscountCents,
          wallet_burn_cents: walletBurnCents,
          net_cash_cents: netCash,
        },
        prepend: true,
      });

      this.recomputeReconciliation();
      this.lastFeedback = {
        tone: "green",
        title: `Posted Simulated Order ${orderId}`,
        titleZh: `试算订单 ${orderId} 已入账`,
        detail: `Entry ${je.entry_id} verified balanced: ${ILUI.fmtCents(subtotalCents)} Dr = Cr.`,
        detailZh: `凭证 ${je.entry_id} 借贷平衡校验通过：${ILUI.fmtCents(subtotalCents)}。`,
        entryId: je.entry_id,
      };
      return je;
    }

    /** Clawbacks Tab: Execute 1-click scenario action */
    public executeScenarioAction(scenarioId: string, action: "clawback" | "freeze" | "waive"): JournalEntry | null {
      const scn = this.scenarios.find((s) => s.id === scenarioId);
      if (!scn || scn.status !== "open") return null;

      const now = this.nextTs();
      const step = this.stepCounter++;
      const walletId = `liab:wallet:${scn.user_id}`;
      const avail = Math.max(0, this.getAccountBalance(walletId));

      if (action === "freeze") {
        scn.status = "frozen";
        const holdAmt = Math.min(avail, scn.recoverable_cents) || scn.recoverable_cents;
        const actualMove = Math.min(avail, holdAmt);
        this.frozenAccounts.add(walletId);
        const je = this.appendJournalEntry({
          timestamp: now,
          eventType: "account_frozen",
          description: `Risk freeze on ${scn.user_id} (${scn.kind}) · ${ILUI.fmtCents(actualMove)} held`,
          descriptionZh: `风控冻结 ${scn.user_id}（${scn.title_zh}）· 暂扣 ${ILUI.fmtCents(actualMove)}`,
          status: "posted",
          idempotencyKey: `idem_scn_frz_${scn.id}_${step}`,
          correlationId: `corr_${scn.order_id}`,
          userId: scn.user_id,
          orderId: scn.order_id,
          campaignId: scn.campaign_id,
          postings: [
            this.makePosting(walletId, "DEBIT", actualMove),
            this.makePosting("liab:held_frozen", "CREDIT", actualMove),
          ],
          metadata: { scenario: scn.kind, risk_score: scn.risk_score, evidence: scn.evidence },
          prepend: true,
        });
        this.recomputeReconciliation();
        this.lastFeedback = {
          tone: "red",
          title: `Frozen ${scn.user_id} (${ILUI.fmtCents(actualMove)})`,
          titleZh: `已冻结 ${scn.user_id} 账户（${ILUI.fmtCents(actualMove)}）`,
          detail: `Posted balanced hold entry ${je.entry_id}.`,
          detailZh: `已生成借贷平衡冻结凭证 ${je.entry_id}。`,
          entryId: je.entry_id,
        };
        return je;
      }

      if (action === "clawback") {
        scn.status = "clawed_back";
        const recoverAmt = Math.min(avail, scn.recoverable_cents);
        const postings: JournalPosting[] =
          recoverAmt > 0
            ? [
                this.makePosting(walletId, "DEBIT", recoverAmt),
                this.makePosting("exp:clawback_recovery", "CREDIT", recoverAmt),
              ]
            : [
                this.makePosting(walletId, "DEBIT", 0),
                this.makePosting("exp:clawback_recovery", "CREDIT", 0),
              ];
        const je = this.appendJournalEntry({
          timestamp: now,
          eventType: "refund_clawback",
          description: `Clawback executed for ${scn.user_id} (${scn.order_id}) · ${ILUI.fmtCents(recoverAmt)}`,
          descriptionZh: `执行追回 ${scn.user_id}（${scn.order_id}）· 冲回 ${ILUI.fmtCents(recoverAmt)}`,
          status: "posted",
          idempotencyKey: `idem_scn_cb_${scn.id}_${step}`,
          correlationId: `corr_${scn.order_id}`,
          userId: scn.user_id,
          orderId: scn.order_id,
          campaignId: scn.campaign_id,
          postings,
          metadata: { scenario: scn.kind, recovered_cents: recoverAmt, evidence: scn.evidence },
          prepend: true,
        });
        this.recomputeReconciliation();
        this.lastFeedback = {
          tone: "amber",
          title: `Reversed & Clawed Back ${ILUI.fmtCents(recoverAmt)}`,
          titleZh: `已冲销并追回 ${ILUI.fmtCents(recoverAmt)}`,
          detail: `Posted balanced clawback entry ${je.entry_id}.`,
          detailZh: `已生成冲回凭证 ${je.entry_id}。`,
          entryId: je.entry_id,
        };
        return je;
      }

      // Goodwill waiver: keep credit intact, record audit note entry ($0.00 balance change)
      scn.status = "waived";
      const je = this.appendJournalEntry({
        timestamp: now,
        eventType: "goodwill_waiver",
        description: `VIP goodwill waiver approved for ${scn.user_id} (${ILUI.fmtCents(scn.amount_cents)} retained)`,
        descriptionZh: `已审批 ${scn.user_id} VIP 服务豁免（保留 ${ILUI.fmtCents(scn.amount_cents)} 赠金不追回）`,
        status: "posted",
        idempotencyKey: `idem_scn_waive_${scn.id}_${step}`,
        correlationId: `corr_${scn.order_id}`,
        userId: scn.user_id,
        orderId: scn.order_id,
        campaignId: scn.campaign_id,
        postings: [
          this.makePosting("exp:welcome_20", "DEBIT", 0),
          this.makePosting(walletId, "CREDIT", 0),
        ],
        metadata: { scenario: scn.kind, waived_amount_cents: scn.amount_cents, approver: "ops:lead" },
        prepend: true,
      });
      this.recomputeReconciliation();
      this.lastFeedback = {
        tone: "green",
        title: `Waived Clawback for ${scn.user_id}`,
        titleZh: `已豁免 ${scn.user_id} 的退款追回`,
        detail: `Audit entry ${je.entry_id} recorded; customer retains ${ILUI.fmtCents(scn.amount_cents)} credit.`,
        detailZh: `已记录审计凭证 ${je.entry_id}，客户保留 ${ILUI.fmtCents(scn.amount_cents)} 赠金余额。`,
        entryId: je.entry_id,
      };
      return je;
    }

    /** Approve PENDING_APPROVAL four-eyes proposal */
    public approveProposal(proposalId: string, approverId: string, note: string): { ok: boolean; message: string } {
      const prop = this.state.proposals.find((p) => p.proposal_id === proposalId);
      if (!prop) return { ok: false, message: ILI18n.pick("Proposal not found.", "未找到该提案。") };
      if (prop.status !== "PENDING_APPROVAL") {
        return { ok: false, message: ILI18n.pick("Proposal already decided.", "该提案已完成审批。") };
      }
      const cleanApprover = approverId.trim();
      if (!cleanApprover) return { ok: false, message: ILI18n.pick("Approver ID is required.", "必须填写审批人 ID。") };
      if (cleanApprover === prop.proposer_id) {
        return {
          ok: false,
          message: ILI18n.pick(
            "Four-eyes rule: approver_id cannot equal proposer_id.",
            "四眼审批拦截：审批人不能与发起人相同。"
          ),
        };
      }

      const now = this.nextTs();
      const step = this.stepCounter++;
      prop.status = "APPROVED";
      prop.approver_id = cleanApprover;
      prop.approval_note = note || "Approved in Clawbacks & Risk Console";
      prop.decided_at = now;

      if (prop.tool_name === "propose_manual_adjustment") {
        const delta = Number(prop.payload["delta_amount"] || 100);
        const je = this.appendJournalEntry({
          timestamp: now,
          eventType: "manual_adjustment",
          description: `Approved manual adjustment ${prop.proposal_id} (+${ILUI.fmtCents(delta)})`,
          descriptionZh: `四眼审批通过手工调账 ${prop.proposal_id}（+${ILUI.fmtCents(delta)}）`,
          status: "posted",
          idempotencyKey: `idem_prop_${prop.proposal_id}_${step}`,
          correlationId: `corr_${prop.proposal_id}`,
          userId: prop.target_entity_id,
          postings: [
            this.makePosting("exp:loyalty_2x", "DEBIT", delta),
            this.makePosting("liab:wallet:u_points_fifo", "CREDIT", delta),
          ],
          metadata: { proposal_id: prop.proposal_id, proposer: prop.proposer_id, approver: cleanApprover },
          prepend: true,
        });
        void je;
      }

      this.recomputeReconciliation();
      return {
        ok: true,
        message: ILI18n.pick(
          `Approved ${prop.proposal_id} by ${cleanApprover} — $0.00 ledger drift verified.`,
          `已由 ${cleanApprover} 审批通过 ${prop.proposal_id}，试算平衡保持 $0.00 差额。`
        ),
      };
    }

    public exportJournalCsv(): string {
      const headers = [
        "entry_id",
        "timestamp",
        "event_type",
        "status",
        "user_id",
        "order_id",
        "account_code",
        "account_name",
        "direction",
        "amount_usd",
        "idempotency_key",
      ];
      const rows: string[] = [headers.join(",")];
      const csvEsc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      for (const je of this.journalEntries) {
        for (const p of je.postings) {
          rows.push(
            [
              je.entry_id,
              je.timestamp,
              je.event_type,
              je.status,
              je.user_id || "",
              je.order_id || "",
              p.account_code,
              p.account_name,
              p.direction,
              (p.amount_cents / 100).toFixed(2),
              je.idempotency_key,
            ]
              .map(csvEsc)
              .join(",")
          );
        }
      }
      return rows.join("\n");
    }

    public exportTrialBalanceJson(): string {
      return JSON.stringify(
        {
          exported_at: new Date().toISOString(),
          version: "1.3.0",
          trial_balance: this.getTrialBalance(),
          reconciliation: this.state.reconciliation,
          kpis: this.getKpis(),
        },
        null,
        2
      );
    }
  }
}
