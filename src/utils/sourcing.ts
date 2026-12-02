import type {
  CurrencyCode,
  ProductCandidate,
  ProductCostModel,
  ProductGrade,
  ProductScores,
  SourcingStatus,
  Store,
} from '../types/temu';
import { formatMoney, safeDiv } from './metrics';

export const SOURCING_STATUS_META: Record<
  SourcingStatus,
  { label: string; badgeCls: string; dotColor: string }
> = {
  research: {
    label: '调研初筛',
    badgeCls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
    dotColor: '#94a3b8',
  },
  pricing: {
    label: '核价测算',
    badgeCls: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300',
    dotColor: '#06b6d4',
  },
  sampling: {
    label: '拿样质检',
    badgeCls: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
    dotColor: '#f59e0b',
  },
  launched: {
    label: '已上架测款',
    badgeCls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    dotColor: '#10b981',
  },
  dropped: {
    label: '已淘汰',
    badgeCls: 'bg-rose-500/15 text-rose-500',
    dotColor: '#f43f5e',
  },
};

export interface ProductEconomics {
  effectiveRevenueUsd: number;
  procurementUsd: number;
  firstMileUsd: number;
  lastMileUsd: number;
  platformFeeUsd: number;
  refundLossUsd: number;
  adCostUsd: number;
  totalCostUsd: number;
  netProfitUsd: number;
  netProfitCny: number;
  marginPct: number;
  roiPct: number;
  breakEvenRoas: number;
}

export function computeProductEconomics(
  cost: ProductCostModel,
  usdToCnyRate: number
): ProductEconomics {
  const rate = Math.max(1, usdToCnyRate || 7.22);
  const isFullyManaged = cost.fulfillmentMode === 'fully_managed';

  const effectiveRevenueUsd = isFullyManaged
    ? cost.supplyPriceCny > 0
      ? cost.supplyPriceCny / rate
      : cost.sellingPriceUsd
    : cost.sellingPriceUsd;

  const procurementUsd = cost.costCny / rate;
  const firstMileUsd = (cost.weightGrams / 1000) * (cost.shippingCostPerKgCny / rate);
  const lastMileUsd = isFullyManaged ? 0 : cost.lastMileUsd;
  const platformFeeUsd = isFullyManaged ? 0 : effectiveRevenueUsd * (cost.platformFeePct / 100);
  const refundLossUsd = effectiveRevenueUsd * (cost.refundRatePct / 100);
  const adCostUsd = effectiveRevenueUsd * (cost.targetTacosPct / 100);

  const totalCostUsd =
    procurementUsd + firstMileUsd + lastMileUsd + platformFeeUsd + refundLossUsd + adCostUsd;
  const netProfitUsd = effectiveRevenueUsd - totalCostUsd;
  const netProfitCny = netProfitUsd * rate;

  const marginPct = safeDiv(netProfitUsd, effectiveRevenueUsd) * 100;
  const hardCostUsd = procurementUsd + firstMileUsd + lastMileUsd;
  const roiPct = safeDiv(netProfitUsd, hardCostUsd) * 100;

  // Break-even ROAS before ad spend: 1 / pre-ad gross margin ratio
  const preAdProfitUsd =
    effectiveRevenueUsd - (procurementUsd + firstMileUsd + lastMileUsd + platformFeeUsd + refundLossUsd);
  const preAdMarginRatio = safeDiv(preAdProfitUsd, effectiveRevenueUsd);
  const breakEvenRoas = preAdMarginRatio > 0.01 ? 1 / preAdMarginRatio : 99;

  return {
    effectiveRevenueUsd,
    procurementUsd,
    firstMileUsd,
    lastMileUsd,
    platformFeeUsd,
    refundLossUsd,
    adCostUsd,
    totalCostUsd,
    netProfitUsd,
    netProfitCny,
    marginPct,
    roiPct,
    breakEvenRoas,
  };
}

export function computeWeightedScore(scores: ProductScores): number {
  const raw =
    scores.demand * 0.22 +
    scores.competition * 0.22 +
    scores.margin * 0.26 +
    scores.logistics * 0.15 +
    scores.compliance * 0.15;
  return Math.round(raw * 10); // 0..100
}

export function getGradeFromScore(totalScore: number): ProductGrade {
  if (totalScore >= 82) return 'S';
  if (totalScore >= 70) return 'A';
  if (totalScore >= 55) return 'B';
  return 'C';
}

export function getGradeMeta(grade: ProductGrade): { label: string; cls: string } {
  switch (grade) {
    case 'S':
      return {
        label: 'S · 强烈推荐',
        cls: 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-500/30',
      };
    case 'A':
      return {
        label: 'A · 优质潜力',
        cls: 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30',
      };
    case 'B':
      return {
        label: 'B · 谨慎观察',
        cls: 'bg-cyan-500/15 text-cyan-500 border border-cyan-500/30',
      };
    case 'C':
      return {
        label: 'C · 建议放弃',
        cls: 'bg-rose-500/15 text-rose-500 border border-rose-500/30',
      };
  }
}

export function generateCandidateMarkdown(params: {
  candidate: ProductCandidate;
  stores: Store[];
  currency: CurrencyCode;
  rate: number;
  includeFrontmatter: boolean;
}): string {
  const { candidate, stores, currency, rate, includeFrontmatter } = params;
  const storeName =
    stores.find((s) => s.id === candidate.targetStoreId)?.name ?? '未指定店铺';
  const econ = computeProductEconomics(candidate.costModel, rate);
  const totalScore = computeWeightedScore(candidate.scores);
  const grade = getGradeFromScore(totalScore);
  const modeLabel =
    candidate.costModel.fulfillmentMode === 'fully_managed' ? '全托管供货' : '半托管核价';

  const lines: string[] = [];
  if (includeFrontmatter) {
    lines.push('---');
    lines.push(`title: "Temu 选品评估 - ${candidate.title.replace(/"/g, '\\"')}"`);
    lines.push(`category: "${candidate.category}"`);
    lines.push(`store: "${storeName}"`);
    lines.push(`grade: "${grade}"`);
    lines.push(`score: ${totalScore}`);
    lines.push(`margin_pct: ${econ.marginPct.toFixed(1)}`);
    lines.push(`tags: [${candidate.tags.map((t) => `"${t}"`).join(', ')}]`);
    lines.push('---');
    lines.push('');
  }

  lines.push(`# 🔎 Temu 选品评估报告 | ${candidate.title}`);
  lines.push('');
  lines.push(
    `> **目标店铺**：${storeName} ｜ **类目**：${candidate.category} ｜ **模式**：${modeLabel} ｜ **综合评级**：**${grade} 级 (${totalScore}/100)** ｜ **当前阶段**：${SOURCING_STATUS_META[candidate.status].label}`
  );
  if (candidate.sourceUrl) {
    lines.push(`> **参考链接**：${candidate.sourceUrl}`);
  }
  lines.push('');

  lines.push('## 1. 市场热度与竞品基准');
  lines.push('');
  lines.push('| 竞品参考价 | 预估月销量 | 竞品评论数 | 评分 | 运营标签 |');
  lines.push('| ---: | ---: | ---: | ---: | :--- |');
  lines.push(
    `| ${formatMoney(candidate.competitorPriceUsd, currency, rate)} | ${candidate.estMonthlySales.toLocaleString('en-US')} 件 | ${candidate.reviewCount.toLocaleString('en-US')} | ${candidate.rating.toFixed(1)} ⭐ | ${candidate.tags.map((t) => `\`#${t}\``).join(' ') || '-'} |`
  );
  lines.push('');

  lines.push('## 2. 成本结构与盈利测算');
  lines.push('');
  lines.push('| 核算项 | 金额 | 备注 |');
  lines.push('| :--- | ---: | :--- |');
  lines.push(
    `| **有效结算收入** | ${formatMoney(econ.effectiveRevenueUsd, currency, rate)} | ${modeLabel} |`
  );
  lines.push(
    `| 采购成本 | ${formatMoney(econ.procurementUsd, currency, rate)} | ¥${candidate.costModel.costCny.toFixed(2)} |`
  );
  lines.push(
    `| 头程/集运物流 (${candidate.costModel.weightGrams}g) | ${formatMoney(econ.firstMileUsd, currency, rate)} | ¥${candidate.costModel.shippingCostPerKgCny}/kg |`
  );
  if (candidate.costModel.fulfillmentMode === 'semi_managed') {
    lines.push(
      `| 尾程派送费 | ${formatMoney(econ.lastMileUsd, currency, rate)} | 半托管自发货/海外仓 |`
    );
    lines.push(
      `| 平台扣点 (${candidate.costModel.platformFeePct}%) | ${formatMoney(econ.platformFeeUsd, currency, rate)} | - |`
    );
  }
  lines.push(
    `| 预估售后损耗 (${candidate.costModel.refundRatePct}%) | ${formatMoney(econ.refundLossUsd, currency, rate)} | - |`
  );
  lines.push(
    `| 预估广告费用 (${candidate.costModel.targetTacosPct}%) | ${formatMoney(econ.adCostUsd, currency, rate)} | - |`
  );
  lines.push(
    `| **单件净毛利** | **${formatMoney(econ.netProfitUsd, currency, rate)}** | 净毛利率 **${econ.marginPct.toFixed(1)}%** / 资金 ROI **${econ.roiPct.toFixed(0)}%** |`
  );
  lines.push(
    `| **广告保本 ROAS** | **${econ.breakEvenRoas.toFixed(2)}x** | 低于此线广告亏损 |`
  );
  lines.push('');

  lines.push('## 3. 五维蓝海评分');
  lines.push('');
  lines.push(
    `- 市场需求度：${candidate.scores.demand}/10\n- 蓝海低竞争度：${candidate.scores.competition}/10\n- 利润空间：${candidate.scores.margin}/10\n- 物流友好度：${candidate.scores.logistics}/10\n- 合规低风险：${candidate.scores.compliance}/10`
  );
  lines.push('');

  if (candidate.aiAnalysis) {
    lines.push('## 4. AI 选品分析与差异化策略');
    lines.push('');
    lines.push(`### 💡 综合结论\n${candidate.aiAnalysis.summary || '_无_'}\n`);
    lines.push(`### 🩹 竞品差评痛点\n${candidate.aiAnalysis.painPoints || '_无_'}\n`);
    lines.push(`### 🛡️ 合规与侵权风险\n${candidate.aiAnalysis.risks || '_无_'}\n`);
    lines.push(`### ✨ 差异化切入建议\n${candidate.aiAnalysis.differentiation || '_无_'}\n`);
  }

  if (candidate.notes.trim()) {
    lines.push(`## ${candidate.aiAnalysis ? '5' : '4'}. 人工备注与拿样跟踪`);
    lines.push('');
    lines.push(candidate.notes.trim());
    lines.push('');
  }

  lines.push('---');
  lines.push(`*导出自 Temu Pulse 选品实验室 · ${new Date().toLocaleString('zh-CN')}*`);
  return lines.join('\n');
}

export function generateSourcingPoolMarkdown(params: {
  candidates: ProductCandidate[];
  stores: Store[];
  currency: CurrencyCode;
  rate: number;
}): string {
  const { candidates, stores, currency, rate } = params;
  const storesById = Object.fromEntries(stores.map((s) => [s.id, s]));

  const lines: string[] = [];
  lines.push(`# 🧪 Temu 选品实验室候选池汇总 (${candidates.length} 款)`);
  lines.push('');
  lines.push(`> 导出时间：${new Date().toLocaleString('zh-CN')} ｜ 货币口径：${currency}`);
  lines.push('');
  lines.push('| 评级 | 候选商品 | 类目 | 目标店铺 | 阶段 | 售价/结算 | 单件净利 | 毛利率 | 保本ROAS |');
  lines.push('| :---: | :--- | :--- | :--- | :---: | ---: | ---: | ---: | ---: |');

  const sorted = [...candidates].sort(
    (a, b) => computeWeightedScore(b.scores) - computeWeightedScore(a.scores)
  );
  for (const c of sorted) {
    const econ = computeProductEconomics(c.costModel, rate);
    const score = computeWeightedScore(c.scores);
    const grade = getGradeFromScore(score);
    const sName = storesById[c.targetStoreId]?.name ?? '-';
    lines.push(
      `| **${grade}** (${score}) | ${c.title} | ${c.category} | ${sName} | ${SOURCING_STATUS_META[c.status].label} | ${formatMoney(econ.effectiveRevenueUsd, currency, rate)} | ${formatMoney(econ.netProfitUsd, currency, rate)} | ${econ.marginPct.toFixed(1)}% | ${econ.breakEvenRoas.toFixed(2)}x |`
    );
  }

  lines.push('');
  lines.push('---');
  lines.push('*导出自 Temu Pulse 选品实验室*');
  return lines.join('\n');
}
