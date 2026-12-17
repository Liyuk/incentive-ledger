/// <reference path="./types.ts" />
/// <reference path="./i18n.ts" />
/// <reference path="./components.ts" />

namespace ILCharts {
  export interface BarSeriesItem {
    label: string;
    treatmentPct: number;
    controlPct: number;
    profitCents: number;
  }

  /** Render a crisp zero-CDN SVG grouped bar chart for Treatment vs Control conversion rates */
  export function renderLiftChart(items: BarSeriesItem[]): string {
    const w = 640;
    const h = 250;
    const padL = 48;
    const padR = 16;
    const padT = 28;
    const padB = 56;
    const chartW = w - padL - padR;
    const chartH = h - padT - padB;
    const maxPct = Math.max(25, ...items.map((d) => Math.max(d.treatmentPct, d.controlPct) * 1.15));

    const yGridSteps = 4;
    const gridLines: string[] = [];
    for (let i = 0; i <= yGridSteps; i++) {
      const val = (maxPct * i) / yGridSteps;
      const y = padT + chartH - (val / maxPct) * chartH;
      gridLines.push(
        `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3,3" />` +
          `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--muted)">${val.toFixed(0)}%</text>`
      );
    }

    const groupW = chartW / Math.max(1, items.length);
    const barW = Math.min(24, groupW * 0.3);
    const liftSuffix = ILI18n.pick("pp lift", "pp 提升");
    const bars = items
      .map((item, idx) => {
        const cx = padL + groupW * idx + groupW / 2;
        const hT = (item.treatmentPct / maxPct) * chartH;
        const hC = (item.controlPct / maxPct) * chartH;
        const yT = padT + chartH - hT;
        const yC = padT + chartH - hC;
        const lift = (item.treatmentPct - item.controlPct).toFixed(1);
        return `
          <g>
            <title>${ILUI.esc(item.label)}: ${ILI18n.pick("Treatment", "实验组")} ${item.treatmentPct.toFixed(1)}% vs ${ILI18n.pick("Control", "对照组")} ${item.controlPct.toFixed(1)}% (+${lift}pp)</title>
            <rect x="${(cx - barW - 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${barW.toFixed(1)}" height="${hT.toFixed(1)}" rx="2" fill="var(--primary)" />
            <rect x="${(cx + 2).toFixed(1)}" y="${yC.toFixed(1)}" width="${barW.toFixed(1)}" height="${hC.toFixed(1)}" rx="2" fill="#8C8A80" />
            <text x="${(cx - barW / 2 - 2).toFixed(1)}" y="${(yT - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--primary)">${item.treatmentPct.toFixed(1)}%</text>
            <text x="${(cx + barW / 2 + 2).toFixed(1)}" y="${(yC - 5).toFixed(1)}" text-anchor="middle" font-size="10" fill="var(--muted)">${item.controlPct.toFixed(1)}%</text>
            <text x="${cx.toFixed(1)}" y="${h - 24}" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--text)">${ILUI.esc(item.label)}</text>
            <text x="${cx.toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="9.5" fill="var(--green)">+${lift}${liftSuffix}</text>
          </g>`;
      })
      .join("");

    return `<svg class="svg-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${ILUI.esc(ILI18n.pick("Treatment versus Control conversion lift chart", "实验组与对照组转化率提升柱状图"))}">
      <g>
        <rect x="${padL}" y="6" width="10" height="10" rx="2" fill="var(--primary)" />
        <text x="${padL + 15}" y="15" font-size="11" fill="var(--text)" font-weight="600">${ILUI.esc(ILI18n.pick("Treatment Cohort", "实验组 (Treatment)"))}</text>
        <rect x="${padL + 160}" y="6" width="10" height="10" rx="2" fill="#8C8A80" />
        <text x="${padL + 175}" y="15" font-size="11" fill="var(--muted)" font-weight="600">${ILUI.esc(ILI18n.pick("Control Holdout", "对照保留组 (Control)"))}</text>
      </g>
      ${gridLines.join("")}
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - padR}" y2="${padT + chartH}" stroke="var(--border)" />
      ${bars}
    </svg>`;
  }

  /** Render ROI Waterfall SVG: Incremental Gross Value -> -Realized Subsidy -> -Channel Cost -> -Fraud/Ops -> Net Incremental Profit */
  export function renderRoiWaterfallChart(
    grossValueCents: number,
    realizedSubsidyCents: number,
    channelCostCents: number,
    fraudOpsCostCents: number,
    netProfitCents: number
  ): string {
    const w = 640;
    const h = 250;
    const padL = 62;
    const padR = 16;
    const padT = 28;
    const padB = 52;
    const chartW = w - padL - padR;
    const chartH = h - padT - padB;

    const s1 = grossValueCents;
    const s2 = s1 - realizedSubsidyCents;
    const s3 = s2 - channelCostCents;
    const s4 = s3 - fraudOpsCostCents;

    const steps = [
      {
        label: ILI18n.pick("Incr. Gross Value", "因果增量毛利"),
        start: 0,
        end: s1,
        delta: grossValueCents,
        color: "var(--primary)",
      },
      {
        label: ILI18n.pick("- Subsidy", "- 已实现补贴"),
        start: s2,
        end: s1,
        delta: -realizedSubsidyCents,
        color: "var(--amber)",
      },
      {
        label: ILI18n.pick("- Channel", "- 渠道成本"),
        start: s3,
        end: s2,
        delta: -channelCostCents,
        color: "#B45309",
      },
      {
        label: ILI18n.pick("- Fraud/Ops", "- 风险与运营"),
        start: s4,
        end: s3,
        delta: -fraudOpsCostCents,
        color: "var(--red)",
      },
      {
        label: ILI18n.pick("Net Incr. Profit", "因果净增量利润"),
        start: 0,
        end: netProfitCents,
        delta: netProfitCents,
        color: "var(--green)",
      },
    ];

    const maxVal = Math.max(100_000, grossValueCents * 1.15);
    const yOf = (val: number) => padT + chartH - (Math.max(0, val) / maxVal) * chartH;

    const gridLines: string[] = [];
    for (let i = 0; i <= 4; i++) {
      const val = (maxVal * i) / 4;
      const y = yOf(val);
      gridLines.push(
        `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3,3" />` +
          `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--muted)">$${Math.round(val / 100).toLocaleString("en-US")}</text>`
      );
    }

    const colW = chartW / steps.length;
    const barW = Math.min(54, colW * 0.56);
    const barsHtml = steps
      .map((st, idx) => {
        const cx = padL + colW * idx + colW / 2;
        const x = cx - barW / 2;
        const yTop = yOf(Math.max(st.start, st.end));
        const yBot = yOf(Math.min(st.start, st.end));
        const bh = Math.max(2, yBot - yTop);
        const valText = st.delta >= 0 ? `+${ILUI.fmtCents(st.delta)}` : ILUI.fmtCents(st.delta);
        const connector =
          idx < steps.length - 1
            ? `<line x1="${(x + barW).toFixed(1)}" y1="${(idx === 0 ? yTop : yBot).toFixed(1)}" x2="${(padL + colW * (idx + 1) + colW / 2 - barW / 2).toFixed(1)}" y2="${(idx === 0 ? yTop : yBot).toFixed(1)}" stroke="var(--muted)" stroke-dasharray="2,2" opacity="0.7" />`
            : "";
        return `
          <g>
            <title>${ILUI.esc(st.label)}: ${ILUI.esc(valText)}</title>
            ${connector}
            <rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${st.color}" />
            <text x="${cx.toFixed(1)}" y="${(yTop - 6).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="${st.color}">${ILUI.esc(valText)}</text>
            <text x="${cx.toFixed(1)}" y="${h - 18}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--text)">${ILUI.esc(st.label)}</text>
          </g>`;
      })
      .join("");

    const totalCost = realizedSubsidyCents + channelCostCents + fraudOpsCostCents;
    const roiPct = totalCost > 0 ? ((netProfitCents / totalCost) * 100).toFixed(1) : "0.0";
    const headerTitle = ILI18n.pick(`ROI Waterfall (Net ROI: +${roiPct}%)`, `ROI 利润瀑布图（净 ROI：+${roiPct}%）`);

    return `<svg class="svg-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${ILUI.esc(headerTitle)}">
      <text x="${padL}" y="15" font-size="11" font-weight="700" fill="var(--text)">${ILUI.esc(headerTitle)}</text>
      ${gridLines.join("")}
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - padR}" y2="${padT + chartH}" stroke="var(--border)" />
      ${barsHtml}
    </svg>`;
  }

  /** Render diminishing-returns cumulative profit curve SVG */
  export function renderDiminishingCurve(
    curve: Array<{ spent_cents: number; cumulative_profit_cents: number; campaign_id: string }>
  ): string {
    const w = 640;
    const h = 230;
    const padL = 62;
    const padR = 20;
    const padT = 20;
    const padB = 38;
    const chartW = w - padL - padR;
    const chartH = h - padT - padB;

    if (!curve.length) {
      return `<div class="kpi-sub" style="padding:24px;text-align:center;">${ILUI.esc(ILI18n.pick("No eligible budget tranches under current risk ceiling.", "当前风险暴露上限下没有可分配的活动预算分档。"))}</div>`;
    }

    const maxSpend = Math.max(100_000, curve[curve.length - 1].spent_cents);
    const maxProfit = Math.max(100_000, ...curve.map((c) => c.cumulative_profit_cents)) * 1.1;

    const pts = [{ spent_cents: 0, cumulative_profit_cents: 0, campaign_id: "START" }, ...curve];
    const coords = pts.map((p) => {
      const x = padL + (p.spent_cents / maxSpend) * chartW;
      const y = padT + chartH - (p.cumulative_profit_cents / maxProfit) * chartH;
      return { x, y, p };
    });

    const pathD = coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");
    const areaD = `${pathD} L${coords[coords.length - 1].x.toFixed(1)},${(padT + chartH).toFixed(1)} L${padL},${(padT + chartH).toFixed(1)} Z`;

    const gridLines: string[] = [];
    for (let i = 0; i <= 4; i++) {
      const val = (maxProfit * i) / 4;
      const y = padT + chartH - (val / maxProfit) * chartH;
      gridLines.push(
        `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3,3" />` +
          `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--muted)">$${Math.round(val / 100).toLocaleString("en-US")}</text>`
      );
    }

    const tipPrefix = ILI18n.pick("Budget", "预算");
    const tipProfit = ILI18n.pick("Incremental Profit", "预期增量利润");
    const dots = coords
      .filter((_, idx) => idx % 3 === 0 || idx === coords.length - 1)
      .map(
        (c) =>
          `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.5" fill="var(--green)" stroke="var(--surface)" stroke-width="1.5">` +
          `<title>${tipPrefix} ${ILUI.fmtCents(c.p.spent_cents)} → ${tipProfit} ${ILUI.fmtCents(c.p.cumulative_profit_cents)} (${c.p.campaign_id})</title></circle>`
      )
      .join("");

    return `<svg class="svg-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${ILUI.esc(ILI18n.pick("Diminishing returns budget optimization curve", "边际收益递减预算分配曲线"))}">
      ${gridLines.join("")}
      <path d="${areaD}" fill="var(--green-soft)" opacity="0.65" />
      <path d="${pathD}" fill="none" stroke="var(--green)" stroke-width="2.5" />
      ${dots}
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - padR}" y2="${padT + chartH}" stroke="var(--border)" />
      <text x="${padL}" y="${h - 10}" font-size="10" fill="var(--muted)">$0</text>
      <text x="${padL + chartW / 2}" y="${h - 10}" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--muted)">${ILUI.esc(ILI18n.pick("Allocated Campaign Budget", "已分配营销预算"))}</text>
      <text x="${w - padR}" y="${h - 10}" text-anchor="end" font-size="10" fill="var(--muted)">${ILUI.fmtCents(maxSpend)}</text>
    </svg>`;
  }

  /** Render Expected Risk Cost sensitivity SVG across abuse probability */
  export function renderRiskCostCurve(
    exposedCents: number,
    customerValueCents: number,
    fpAllowBps: number,
    fpReviewBps: number,
    fpBlockBps: number
  ): string {
    const w = 620;
    const h = 210;
    const padL = 54;
    const padR = 16;
    const padT = 24;
    const padB = 34;
    const chartW = w - padL - padR;
    const chartH = h - padT - padB;

    const probs = [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000];
    const calcCost = (abuseBps: number, fpBps: number, passFrac: number) =>
      Math.round((abuseBps * passFrac * exposedCents + fpBps * customerValueCents) / 10000);

    const sAllow = probs.map((p) => calcCost(p, fpAllowBps, 1.0));
    const sReview = probs.map((p) => calcCost(p, fpReviewBps, 0.35));
    const sBlock = probs.map((p) => calcCost(p, fpBlockBps, 0.05));
    const maxY = Math.max(1000, ...sAllow, ...sReview, ...sBlock) * 1.1;

    const toPath = (arr: number[], color: string) => {
      const d = arr
        .map((v, idx) => {
          const x = padL + (idx / (probs.length - 1)) * chartW;
          const y = padT + chartH - (v / maxY) * chartH;
          return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.3" />`;
    };

    const grid: string[] = [];
    for (let i = 0; i <= 3; i++) {
      const v = (maxY * i) / 3;
      const y = padT + chartH - (v / maxY) * chartH;
      grid.push(
        `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3,3" />` +
          `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--muted)">$${Math.round(v / 100)}</text>`
      );
    }

    return `<svg class="svg-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${ILUI.esc(ILI18n.pick("Expected risk cost sensitivity across abuse probability", "不同滥用概率下的预期风险成本敏感度曲线"))}">
      <g>
        <line x1="${padL}" y1="10" x2="${padL + 14}" y2="10" stroke="var(--red)" stroke-width="2.5" />
        <text x="${padL + 18}" y="14" font-size="10.5" fill="var(--text)">${ILUI.esc(ILI18n.pick("Allow", "放行 (Allow)"))}</text>
        <line x1="${padL + 95}" y1="10" x2="${padL + 109}" y2="10" stroke="var(--amber)" stroke-width="2.5" />
        <text x="${padL + 113}" y="14" font-size="10.5" fill="var(--text)">${ILUI.esc(ILI18n.pick("Review / Delay", "人工复核 / 延迟"))}</text>
        <line x1="${padL + 225}" y1="10" x2="${padL + 239}" y2="10" stroke="var(--primary)" stroke-width="2.5" />
        <text x="${padL + 243}" y="14" font-size="10.5" fill="var(--text)">${ILUI.esc(ILI18n.pick("Freeze / Block", "冻结 / 拦截"))}</text>
      </g>
      ${grid.join("")}
      ${toPath(sAllow, "var(--red)")}
      ${toPath(sReview, "var(--amber)")}
      ${toPath(sBlock, "var(--primary)")}
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - padR}" y2="${padT + chartH}" stroke="var(--border)" />
      <text x="${padL}" y="${h - 10}" font-size="10" fill="var(--muted)">${ILUI.esc(ILI18n.pick("0% Abuse", "0% 滥用概率"))}</text>
      <text x="${padL + chartW / 2}" y="${h - 10}" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--muted)">${ILUI.esc(ILI18n.pick("Suspected Abuse Probability", "疑似作弊/滥用概率"))}</text>
      <text x="${w - padR}" y="${h - 10}" text-anchor="end" font-size="10" fill="var(--muted)">${ILUI.esc(ILI18n.pick("100% Abuse", "100% 滥用概率"))}</text>
    </svg>`;
  }
}
