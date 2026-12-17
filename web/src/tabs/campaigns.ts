/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabCampaigns {
  let subtotalDollars = 120;
  let couponCode = "WELCOME20";
  let userTier: UserTier = "vip";
  let itemEligibility: ItemEligibility = "all";
  let applyWalletCredit = true;

  interface PromoCalcResult {
    subtotalCents: number;
    couponDiscountCents: number;
    tierDiscountCents: number;
    totalPromoDiscountCents: number;
    walletBurnCents: number;
    netCashChargeCents: number;
    gatewayFeeCents: number;
    estimatedCogsCents: number;
    netMarginCents: number;
    netMarginPct: number;
    marginOk: boolean;
    exclusivityNote: string;
    exclusivityNoteZh: string;
    campaignSlug: string;
    burnOrder: Array<{ step: string; stepZh: string; amountCents: number }>;
  }

  function calculatePromo(kernel: ILSandbox.BrowserLedgerKernel): PromoCalcResult {
    const subtotalCents = Math.max(2500, Math.min(30000, subtotalDollars * 100));
    const eligiblePct = itemEligibility === "all" ? 1.0 : itemEligibility === "electronics_only" ? 0.85 : 0.75;
    const eligibleSubtotal = Math.round(subtotalCents * eligiblePct);

    let couponDiscountCents = 0;
    let campaignSlug = "welcome_20";
    let exclusivityNote = "Applied acq_primary best offer (stacking with secondary referral codes blocked).";
    let exclusivityNoteZh = "已命中 acq_primary 互斥组最优折扣（禁止同组裂变券二次叠加）。";

    if (couponCode === "WELCOME20") {
      campaignSlug = "welcome_20";
      if (eligibleSubtotal >= 8000) {
        couponDiscountCents = 2000;
      } else {
        exclusivityNote = "WELCOME20 requires $80.00+ eligible cart subtotal.";
        exclusivityNoteZh = "WELCOME20 需满足 $80.00 以上合格商品金额。";
      }
    } else if (couponCode === "REFERRAL25") {
      campaignSlug = "referral_25";
      if (eligibleSubtotal >= 5000) {
        couponDiscountCents = 2500;
      } else {
        exclusivityNote = "REFERRAL25 requires $50.00+ eligible cart subtotal.";
        exclusivityNoteZh = "REFERRAL25 需满足 $50.00 以上合格商品金额。";
      }
    } else if (couponCode === "VIPCASHBACK") {
      campaignSlug = "q4_vip_cashback";
      if (eligibleSubtotal >= 15000) {
        couponDiscountCents = 4000;
        exclusivityNote = "Unlocked Q4 VIP $40.00 cap on $150+ cart.";
        exclusivityNoteZh = "满足 $150+ 门槛，已应用 Q4 VIP 最高 $40.00 折扣。";
      } else {
        exclusivityNote = "VIPCASHBACK requires $150.00+ eligible cart subtotal.";
        exclusivityNoteZh = "VIPCASHBACK 需满足 $150.00 以上合格商品金额。";
      }
    } else if (couponCode === "DOUBLEPTS") {
      campaignSlug = "loyalty_2x";
      couponDiscountCents = Math.min(3000, Math.round(eligibleSubtotal * 0.08));
      exclusivityNote = "Loyalty multiplier applies 8% instant value cap ($30.00 max).";
      exclusivityNoteZh = "双倍积分折算 8% 等值优惠（单笔封顶 $30.00）。";
    } else {
      exclusivityNote = "No coupon code applied; evaluating tier & wallet credits only.";
      exclusivityNoteZh = "未使用优惠码；仅评估会员等级与钱包赠金抵扣。";
    }

    let tierDiscountCents = 0;
    if (userTier === "vip") {
      tierDiscountCents = Math.min(1500, Math.round(eligibleSubtotal * 0.05));
    } else if (userTier === "new" && couponCode === "NONE") {
      tierDiscountCents = subtotalCents >= 5000 ? 1000 : 0;
    }

    const totalPromoDiscountCents = Math.min(subtotalCents, couponDiscountCents + tierDiscountCents);
    const afterPromoCents = Math.max(0, subtotalCents - totalPromoDiscountCents);

    const aliceAvail = Math.max(0, kernel.getAccountBalance("liab:wallet:user_alice"));
    const walletBurnCents = applyWalletCredit ? Math.min(aliceAvail, afterPromoCents, 2500) : 0;
    const netCashChargeCents = Math.max(0, afterPromoCents - walletBurnCents);

    const gatewayFeeCents = netCashChargeCents > 0 ? Math.round(netCashChargeCents * 0.029) + 30 : 0;
    const estimatedCogsCents = Math.round(subtotalCents * 0.52);
    const netMarginCents = netCashChargeCents - estimatedCogsCents - gatewayFeeCents;
    const netMarginPct = subtotalCents > 0 ? (netMarginCents / subtotalCents) * 100 : 0;

    return {
      subtotalCents,
      couponDiscountCents,
      tierDiscountCents,
      totalPromoDiscountCents,
      walletBurnCents,
      netCashChargeCents,
      gatewayFeeCents,
      estimatedCogsCents,
      netMarginCents,
      netMarginPct,
      marginOk: netMarginPct >= 12,
      exclusivityNote,
      exclusivityNoteZh,
      campaignSlug,
      burnOrder: [
        {
          step: "1. Campaign Coupon / Exclusivity Group",
          stepZh: "1. 活动优惠券（互斥组优选）",
          amountCents: couponDiscountCents,
        },
        {
          step: "2. Tier Benefit (VIP / New User)",
          stepZh: "2. 会员等级权益（VIP / 新客）",
          amountCents: tierDiscountCents,
        },
        {
          step: "3. Expiring Wallet Credit (FIFO Lot)",
          stepZh: "3. 钱包赠金优先核销 (FIFO 临期先扣)",
          amountCents: walletBurnCents,
        },
        {
          step: "4. Remaining Card / ACH Charge",
          stepZh: "4. 银行卡 / ACH 实付差额",
          amountCents: netCashChargeCents,
        },
      ],
    };
  }

  export function render(
    container: HTMLElement,
    kernel: ILSandbox.BrowserLedgerKernel,
    onMutated: () => void
  ): void {
    const st = kernel.state;
    const calc = calculatePromo(kernel);
    const activeCampaigns = st.campaigns.filter((c) => c.status !== "ended");

    const campaignsTableHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Promotional Campaigns & Budget Pools", "促销活动规则与预算池配置"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Deterministic campaign versions pinned at order timestamp with exclusivity groups and hard pool caps.",
                "按订单发生时间锁定规则版本，支持互斥组防叠券与预算池触顶自动熔断。"
              )
            )}</p>
          </div>
          ${ILUI.badge(`${activeCampaigns.length} ${ILI18n.pick("configured", "个活动")}`, "blue")}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Campaign", "活动代号与名称"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Rule Ver", "规则版本"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Exclusivity", "互斥组"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Min Cart / Cap", "门槛 / 单笔封顶"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Pool Utilization", "预算池消耗"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
              </tr>
            </thead>
            <tbody>
              ${activeCampaigns
                .map((c) => {
                  const pool = st.budget_pools.find((p) => p.pool_id === c.budget_pool_id);
                  const alloc = pool ? Math.max(1, pool.allocated_cents) : 1;
                  const used = pool ? pool.committed_outstanding_cents + pool.spent_realized_cents + pool.frozen_cents : 0;
                  const pct = Math.min(100, (used / alloc) * 100);
                  return `<tr>
                    <td>
                      <div class="cell-primary">${ILUI.esc(ILI18n.campaignDisplay(c.campaign_id, c.name))}</div>
                      <div class="mono muted-xs">${ILUI.esc(c.campaign_id)} · ${ILUI.esc(c.benefit_type)}</div>
                    </td>
                    <td>${ILUI.badge(c.rule_version, "slate")}</td>
                    <td class="mono muted-xs">${ILUI.esc(c.exclusivity_group)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(c.min_order_cents)} / ${ILUI.fmtCents(c.per_order_cap_cents)}</td>
                    <td>
                      <div class="mini-progress"><span style="width:${pct.toFixed(0)}%"></span></div>
                      <div class="mono muted-xs">${pool ? `${ILUI.fmtCents(used)} / ${ILUI.fmtCents(pool.allocated_cents)}` : "—"}</div>
                    </td>
                    <td>${ILUI.badge(ILI18n.statusLabel(c.status), ILUI.statusTone(c.status))}</td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    const simulatorHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Live Checkout Promo Calculator", "结账算价与补贴毛利试算器"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Test coupon stacking, FIFO credit burn order, and effective net margin before posting to the ledger.",
                "实时试算优惠券互斥、VIP 折扣叠加、FIFO 赠金扣减顺序与单笔净毛利安全线。"
              )
            )}</p>
          </div>
          <button type="button" id="postSimCheckoutBtn" class="btn-primary">${ILUI.esc(
            ILI18n.pick("Post Simulated Order to Ledger", "将试算订单写入账本")
          )}</button>
        </div>

        <div class="calc-layout">
          <div class="calc-controls">
            <div class="field">
              <label for="calcSubtotalRange">
                <span>${ILUI.esc(ILI18n.pick("Cart Subtotal", "购物车总额"))}</span>
                <strong class="mono">${ILUI.fmtCents(calc.subtotalCents)}</strong>
              </label>
              <input id="calcSubtotalRange" type="range" min="25" max="300" step="5" value="${subtotalDollars}" />
            </div>

            <div class="form-row-2">
              <div class="field">
                <label for="calcCouponSelect">${ILUI.esc(ILI18n.pick("Coupon Code", "优惠码"))}</label>
                <select id="calcCouponSelect">
                  <option value="WELCOME20" ${couponCode === "WELCOME20" ? "selected" : ""}>WELCOME20 ($20 off $80+)</option>
                  <option value="REFERRAL25" ${couponCode === "REFERRAL25" ? "selected" : ""}>REFERRAL25 ($25 off $50+)</option>
                  <option value="VIPCASHBACK" ${couponCode === "VIPCASHBACK" ? "selected" : ""}>VIPCASHBACK ($40 off $150+)</option>
                  <option value="DOUBLEPTS" ${couponCode === "DOUBLEPTS" ? "selected" : ""}>DOUBLEPTS (8% · $30 cap)</option>
                  <option value="NONE" ${couponCode === "NONE" ? "selected" : ""}>${ILUI.esc(ILI18n.pick("None (No Coupon)", "不使用优惠码"))}</option>
                </select>
              </div>
              <div class="field">
                <label for="calcTierSelect">${ILUI.esc(ILI18n.pick("User Tier", "会员等级"))}</label>
                <select id="calcTierSelect">
                  <option value="new" ${userTier === "new" ? "selected" : ""}>${ILUI.esc(ILI18n.pick("New Customer", "新客 (New)"))}</option>
                  <option value="standard" ${userTier === "standard" ? "selected" : ""}>${ILUI.esc(ILI18n.pick("Standard", "普通会员 (Standard)"))}</option>
                  <option value="vip" ${userTier === "vip" ? "selected" : ""}>${ILUI.esc(ILI18n.pick("VIP (+5% / $15 cap)", "VIP (+5% 封顶 $15)"))}</option>
                </select>
              </div>
            </div>

            <div class="form-row-2">
              <div class="field">
                <label for="calcEligibilitySelect">${ILUI.esc(ILI18n.pick("Item Eligibility", "商品适用范围"))}</label>
                <select id="calcEligibilitySelect">
                  <option value="all" ${itemEligibility === "all" ? "selected" : ""}>${ILUI.esc(ILI18n.pick("All Cart Items (100%)", "全品类商品 (100%)"))}</option>
                  <option value="electronics_only" ${itemEligibility === "electronics_only" ? "selected" : ""}>${ILUI.esc(ILI18n.pick("Electronics Only (85%)", "仅限数码品类 (85%)"))}</option>
                  <option value="exclude_clearance" ${itemEligibility === "exclude_clearance" ? "selected" : ""}>${ILUI.esc(ILI18n.pick("Exclude Clearance (75%)", "排除清仓商品 (75%)"))}</option>
                </select>
              </div>
              <div class="field">
                <label>${ILUI.esc(ILI18n.pick("Wallet Credit Burn", "钱包赠金核销"))}</label>
                <label class="checkbox-box">
                  <input id="calcWalletToggle" type="checkbox" ${applyWalletCredit ? "checked" : ""} />
                  <span>${ILUI.esc(ILI18n.pick("Burn user_alice credit (FIFO)", "优先核销 user_alice 赠金"))}</span>
                </label>
              </div>
            </div>

            <div class="calc-note">${ILUI.esc(ILI18n.pick(calc.exclusivityNote, calc.exclusivityNoteZh))}</div>
          </div>

          <div class="calc-output">
            <div class="calc-section-title">${ILUI.esc(ILI18n.pick("Stacked Discount & Credit Burn Order", "折扣叠加与赠金扣减顺序"))}</div>
            <div class="burn-list">
              ${calc.burnOrder
                .map(
                  (b) => `<div class="burn-row">
                    <span>${ILUI.esc(ILI18n.pick(b.step, b.stepZh))}</span>
                    <strong class="mono">${ILUI.fmtCents(b.amountCents)}</strong>
                  </div>`
                )
                .join("")}
            </div>

            <div class="margin-box">
              <div class="margin-box-head">
                <span>${ILUI.esc(ILI18n.pick("Effective Net Margin Check", "单笔有效净毛利校验"))}</span>
                ${ILUI.badge(
                  calc.marginOk
                    ? ILI18n.pick(`HEALTHY (${calc.netMarginPct.toFixed(1)}%)`, `毛利健康 (${calc.netMarginPct.toFixed(1)}%)`)
                    : ILI18n.pick(`LOW MARGIN (${calc.netMarginPct.toFixed(1)}%)`, `低毛利预警 (${calc.netMarginPct.toFixed(1)}%)`),
                  calc.marginOk ? "emerald" : "amber"
                )}
              </div>
              <div class="margin-grid">
                <div><span class="muted-xs">${ILUI.esc(ILI18n.pick("Net Cash Paid", "实收现金"))}</span><div class="mono">${ILUI.fmtCents(calc.netCashChargeCents)}</div></div>
                <div><span class="muted-xs">${ILUI.esc(ILI18n.pick("Est. COGS (52%)", "预估商品成本"))}</span><div class="mono">-${ILUI.fmtCents(calc.estimatedCogsCents)}</div></div>
                <div><span class="muted-xs">${ILUI.esc(ILI18n.pick("Stripe Fee", "通道手续费"))}</span><div class="mono">-${ILUI.fmtCents(calc.gatewayFeeCents)}</div></div>
                <div><span class="muted-xs">${ILUI.esc(ILI18n.pick("Net Margin", "订单净毛利"))}</span><div class="mono cell-amount">${ILUI.fmtCents(calc.netMarginCents)}</div></div>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    container.innerHTML = simulatorHtml + campaignsTableHtml;

    const subRange = document.getElementById("calcSubtotalRange") as HTMLInputElement | null;
    subRange?.addEventListener("input", () => {
      subtotalDollars = Number(subRange.value);
      render(container, kernel, onMutated);
    });

    const cSel = document.getElementById("calcCouponSelect") as HTMLSelectElement | null;
    cSel?.addEventListener("change", () => {
      couponCode = cSel.value;
      render(container, kernel, onMutated);
    });

    const tSel = document.getElementById("calcTierSelect") as HTMLSelectElement | null;
    tSel?.addEventListener("change", () => {
      userTier = tSel.value as UserTier;
      render(container, kernel, onMutated);
    });

    const eSel = document.getElementById("calcEligibilitySelect") as HTMLSelectElement | null;
    eSel?.addEventListener("change", () => {
      itemEligibility = eSel.value as ItemEligibility;
      render(container, kernel, onMutated);
    });

    const wChk = document.getElementById("calcWalletToggle") as HTMLInputElement | null;
    wChk?.addEventListener("change", () => {
      applyWalletCredit = wChk.checked;
      render(container, kernel, onMutated);
    });

    document.getElementById("postSimCheckoutBtn")?.addEventListener("click", () => {
      kernel.postSimulatedCheckout(
        calc.subtotalCents,
        calc.totalPromoDiscountCents,
        calc.walletBurnCents,
        calc.campaignSlug
      );
      onMutated();
    });
  }
}
