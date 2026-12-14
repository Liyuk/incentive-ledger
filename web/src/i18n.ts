/// <reference path="./types.ts" />

namespace ILI18n {
  let currentLang: Lang = "en";

  export function getLang(): Lang {
    return currentLang;
  }

  export function setLang(lang: Lang): void {
    currentLang = lang;
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }

  export function resolveInitialLang(): Lang {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("lang");
    if (q === "zh" || q === "zh-cn" || q === "zh-CN") return "zh";
    if (q === "en") return "en";
    try {
      const saved = window.localStorage.getItem("il_lang");
      if (saved === "zh" || saved === "en") return saved;
    } catch {
      // ignore storage errors
    }
    return "en";
  }

  export function pick(en: string, zh: string): string {
    return currentLang === "zh" ? zh : en;
  }

  const CAMPAIGN_ZH: Record<string, string> = {
    "CMP-REFERRAL-CASHBACK": "邀请好友 $25 阶梯返现",
    "CMP-FIRST-ORDER-TIER": "首单阶梯满减券",
    "CMP-DOUBLE-POINTS": "双倍积分激励活动",
    "CMP-FLASH-POOL": "限额闪促预算池",
    "CMP-CLAWBACK-CASCADE": "高客单留存返现（追回级联）",
    "CMP-FRAUD-RING": "开放链接社交拉新（高风险环）",
  };

  export function campaignName(id: string, fallbackEn: string): string {
    if (currentLang === "zh" && CAMPAIGN_ZH[id]) return CAMPAIGN_ZH[id];
    return fallbackEn;
  }

  const CHECK_LABELS: Record<string, [string, string]> = {
    budget_pool_conservation: ["Budget Pool Conservation", "预算池守恒校验"],
    entitlement_lot_conservation: ["Entitlement FIFO Lot Conservation", "FIFO 权益批次守恒校验"],
    price_snapshot_arithmetic: ["PriceSnapshot Arithmetic", "算价快照算术守恒"],
    cross_ledger_grant_conservation: ["Cross-Ledger Grant Conservation", "跨账本发放与追回缺口守恒"],
    measurement_boundary_isolation: ["Measurement Boundary Isolation", "M 级度量与 S 级账本隔离校验"],
  };

  export function checkName(name: string): string {
    const pair = CHECK_LABELS[name];
    if (!pair) return name;
    return currentLang === "zh" ? `${pair[1]} (${name})` : `${pair[0]} (${name})`;
  }

  export function checkDetail(c: ReconciliationCheck, st: DemoBundle): string {
    if (currentLang !== "zh") return c.detail;
    if (c.name === "budget_pool_conservation") {
      return `已核验 ${st.budget_pools.length} 个预算池与 ${st.budget_entries.length} 条预算流水`;
    }
    if (c.name === "entitlement_lot_conservation") {
      return `已核验 ${st.entitlement_lots.length} 个 FIFO 批次与 ${st.entitlement_entries.length} 条权益流水`;
    }
    if (c.name === "price_snapshot_arithmetic") {
      return `已核验 ${st.price_snapshots.length} 份不可变 Quote/Commit/Charge/Settle 快照`;
    }
    if (c.name === "cross_ledger_grant_conservation") {
      const deficits = st.diffs.filter((d) => d.diff_type === "clawback_deficit").length;
      return `已核验 ${st.grants.length} 笔发放跨权益账、预算账与 ${deficits} 条追回缺口守恒`;
    }
    if (c.name === "measurement_boundary_isolation") {
      return "已确认 S 级核心账本内零概率度量 (Measurement) 数值污染";
    }
    return c.detail;
  }

  const DIFF_LABELS: Record<string, [string, string]> = {
    duplicate_event: ["duplicate_event", "重复事件 (duplicate_event)"],
    window_late: ["window_late", "跨窗迟到 (window_late)"],
    reattribution_conflict: ["reattribution_conflict", "抢归因冲突 (reattribution_conflict)"],
    clawback_deficit: ["clawback_deficit", "追回缺口 (clawback_deficit)"],
  };

  export function diffTypeLabel(dt: string): string {
    const pair = DIFF_LABELS[dt];
    if (!pair) return dt;
    return currentLang === "zh" ? pair[1] : pair[0];
  }

  const STATUS_LABELS: Record<string, [string, string]> = {
    open: ["open", "待处理 (open)"],
    adjusted: ["adjusted", "已调账 (adjusted)"],
    dismissed: ["dismissed", "已忽略 (dismissed)"],
    running: ["running", "运行中 (running)"],
    paused: ["paused", "已暂停 (paused)"],
    superseded: ["superseded", "已替代 (superseded)"],
    allow: ["ALLOW", "放行 (ALLOW)"],
    review: ["REVIEW", "复核 (REVIEW)"],
    block: ["BLOCK", "拦截 (BLOCK)"],
    freeze: ["FREEZE", "冻结 (FREEZE)"],
    PENDING_APPROVAL: ["PENDING_APPROVAL", "待四眼审批"],
    APPROVED: ["APPROVED", "已审批落账"],
  };

  export function statusLabel(s: string): string {
    const pair = STATUS_LABELS[s];
    if (!pair) return s;
    return currentLang === "zh" ? pair[1] : pair[0];
  }

  export function pluginLabel(p: string): string {
    if (currentLang !== "zh") return p;
    if (p === "LastClickPlugin") return "末次点击 (LastClickPlugin)";
    if (p === "InviteCodePlugin") return "邀请码绑定 (InviteCodePlugin)";
    if (p === "TieredReferralPlugin") return "阶梯裂变 (TieredReferralPlugin)";
    return p;
  }

  export function factTypeLabel(ft: string): string {
    if (currentLang !== "zh") return ft;
    if (ft === "payment_settled") return "支付结算 (payment_settled)";
    if (ft === "refund_settled") return "退款结算 (refund_settled)";
    return ft;
  }

  export function reasonCodeLabel(code: string): string {
    if (currentLang !== "zh") return code;
    if (code === "campaign_budget_paused") return "预算池触顶自动暂停 (campaign_budget_paused)";
    if (code === "exclusivity_conflict") return "活动互斥组拦截 (exclusivity_conflict)";
    if (code === "min_order_not_met") return "未达最低订单门槛 (min_order_not_met)";
    return code;
  }
}
