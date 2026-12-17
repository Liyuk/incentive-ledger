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

  const CAMPAIGN_SLUGS: Record<string, [string, string]> = {
    "CMP-FIRST-ORDER-TIER": ["welcome_20 · Welcome $20 Credit", "welcome_20 · 新客首单立减 $20"],
    "CMP-CLAWBACK-CASCADE": ["q4_vip_cashback · Q4 VIP Cashback", "q4_vip_cashback · Q4 VIP 满额返现"],
    "CMP-REFERRAL-CASHBACK": ["referral_25 · Refer-a-Friend $25", "referral_25 · 邀请好友 $25 返现"],
    "CMP-DOUBLE-POINTS": ["loyalty_2x · 2x Loyalty Credits", "loyalty_2x · 双倍积分权益"],
    "CMP-FLASH-POOL": ["flash_credit_250 · Enterprise Sprint $250", "flash_credit_250 · 限额闪促 $250 赠金"],
    "CMP-FRAUD-RING": ["social_invite_40 · Social Invite $40", "social_invite_40 · 社交裂变 $40 奖励"],
  };

  export function campaignDisplay(id: string, fallbackEn: string): string {
    const pair = CAMPAIGN_SLUGS[id];
    if (pair) return pick(pair[0], pair[1]);
    return fallbackEn;
  }

  export function campaignCode(id: string): string {
    if (id === "CMP-FIRST-ORDER-TIER") return "welcome_20";
    if (id === "CMP-CLAWBACK-CASCADE") return "q4_vip_cashback";
    if (id === "CMP-REFERRAL-CASHBACK") return "referral_25";
    if (id === "CMP-DOUBLE-POINTS") return "loyalty_2x";
    if (id === "CMP-FLASH-POOL") return "flash_credit_250";
    if (id === "CMP-FRAUD-RING") return "social_invite_40";
    return id;
  }

  const CHECK_LABELS: Record<string, [string, string]> = {
    double_entry_balance: ["Double-Entry Posting Balance", "复式分录借贷平衡 (Σ Debit == Σ Credit)"],
    budget_pool_conservation: ["Budget Pool Reserve Conservation", "营销预算池预留与余额守恒"],
    entitlement_lot_conservation: ["Wallet & FIFO Lot Conservation", "用户钱包与 FIFO 批次守恒"],
    price_snapshot_arithmetic: ["Order Price Snapshot Arithmetic", "订单算价快照算术守恒"],
    cross_ledger_grant_conservation: ["Cross-Ledger Grant & Clawback Parity", "跨账本发放与追回缺口一致性"],
    measurement_boundary_isolation: ["Read-Only Analytics Isolation", "分析度量与核心账本只读隔离"],
  };

  export function checkName(name: string): string {
    const pair = CHECK_LABELS[name];
    if (!pair) return name;
    return currentLang === "zh" ? `${pair[1]}` : `${pair[0]}`;
  }

  export function checkDetail(c: ReconciliationCheck, st: DemoBundle, entryCount = 0): string {
    if (currentLang !== "zh") {
      if (c.name === "double_entry_balance" && entryCount > 0) {
        return `Verified ${entryCount} journal entries (Σ Debit == Σ Credit)`;
      }
      if (c.name === "measurement_boundary_isolation") {
        return "Analytics metrics remain strictly read-only with zero ledger writes";
      }
      return c.detail;
    }
    if (c.name === "double_entry_balance") {
      return `已校验 ${entryCount} 笔复式凭证，每笔均满足 借方总额 == 贷方总额`;
    }
    if (c.name === "budget_pool_conservation") {
      return `已核验 ${st.budget_pools.length} 个资金池与 ${st.budget_entries.length} 条预算流水`;
    }
    if (c.name === "entitlement_lot_conservation") {
      return `已核验 ${st.entitlement_lots.length} 个 FIFO 权益批次与 ${st.entitlement_entries.length} 条账户流水`;
    }
    if (c.name === "price_snapshot_arithmetic") {
      return `已核验 ${st.price_snapshots.length} 份订单算价快照 (原价 − 折扣 = 实付)`;
    }
    if (c.name === "cross_ledger_grant_conservation") {
      const deficits = st.diffs.filter((d) => d.diff_type === "clawback_deficit").length;
      return `已核验 ${st.grants.length} 笔赠金发放跨账本守恒与 ${deficits} 笔追回缺口挂账`;
    }
    if (c.name === "measurement_boundary_isolation") {
      return "已确认统计分析指标完全只读隔离，零账本写入污染";
    }
    return c.detail;
  }

  const DIFF_LABELS: Record<string, [string, string]> = {
    duplicate_event: ["duplicate_event", "重复回调"],
    window_late: ["window_late", "延迟入账"],
    reattribution_conflict: ["reattribution_conflict", "归因冲突"],
    clawback_deficit: ["clawback_deficit", "追回缺口"],
  };

  export function diffTypeLabel(dt: string): string {
    const pair = DIFF_LABELS[dt];
    if (!pair) return dt;
    return currentLang === "zh" ? `${pair[1]} (${pair[0]})` : pair[0];
  }

  const STATUS_LABELS: Record<string, [string, string]> = {
    posted: ["posted", "已入账"],
    pending: ["pending", "待入账"],
    reversed: ["reversed", "已冲销"],
    active: ["active", "正常"],
    frozen: ["frozen", "已冻结"],
    open: ["open", "待处理"],
    adjusted: ["adjusted", "已调账"],
    dismissed: ["dismissed", "已关闭"],
    clawed_back: ["clawed_back", "已追回"],
    waived: ["waived", "已豁免"],
    running: ["active", "生效中"],
    paused: ["paused", "已暂停"],
    ended: ["ended", "已结束"],
    allow: ["allow", "放行"],
    review: ["review", "待复核"],
    block: ["block", "拦截"],
    freeze: ["freeze", "冻结"],
    PENDING_APPROVAL: ["pending_approval", "待四眼审批"],
    APPROVED: ["approved", "已审批落账"],
  };

  export function statusLabel(s: string): string {
    const pair = STATUS_LABELS[s];
    if (!pair) return s;
    return currentLang === "zh" ? pair[1] : pair[0];
  }

  export function groupLabel(g: AccountGroup): string {
    if (g === "LIABILITY") return pick("LIABILITY · User Credit Wallet", "负债类 · 用户赠金钱包");
    if (g === "EXPENSE") return pick("EXPENSE · Promo Subsidy", "费用类 · 营销补贴支出");
    if (g === "ASSET") return pick("ASSET · Platform Funding Pool", "资产类 · 平台资金池");
    if (g === "REVENUE") return pick("REVENUE · Settled Orders", "收入类 · 已结算订单");
    return pick("EQUITY · Funding Capital", "权益类 · 平台核定拨款");
  }
}
