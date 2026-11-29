import type {
  AggregatedMetrics,
  CurrencyCode,
  DailyMetricRecord,
  DailyReview,
  ReviewMood,
  Store,
} from '../types/temu';
import {
  aggregateRecords,
  computeDeltaPct,
  formatInt,
  formatMoney,
  formatPct,
  shiftDateStr,
} from './metrics';

export const MOOD_META: Record<ReviewMood, { label: string; emoji: string }> = {
  surge: { label: '爆单增长', emoji: '🚀' },
  steady: { label: '稳健达标', emoji: '📈' },
  flat: { label: '平稳持平', emoji: '⚖️' },
  alert: { label: '异常波动', emoji: '⚠️' },
  promo: { label: '大促冲量', emoji: '🔥' },
};

function fmtDelta(curr: number, prev: number, isRatioPoints = false): string {
  if (!prev && !curr) return '-';
  if (isRatioPoints) {
    const diff = curr - prev;
    if (!Number.isFinite(diff) || Math.abs(diff) < 0.005) return '0.00pp';
    return `${diff > 0 ? '+' : ''}${diff.toFixed(2)}pp`;
  }
  const pct = computeDeltaPct(curr, prev);
  if (pct === null) return '-';
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

export function generateDailyMarkdown(params: {
  date: string;
  storeId: string; // 'all' or specific store id
  stores: Store[];
  records: DailyMetricRecord[];
  review?: DailyReview;
  currency: CurrencyCode;
  rate: number;
  includeFrontmatter: boolean;
}): string {
  const { date, storeId, stores, records, review, currency, rate, includeFrontmatter } = params;
  const storesById = Object.fromEntries(stores.map((s) => [s.id, s]));
  const storeName = storeId === 'all' ? '全部店铺汇总' : (storesById[storeId]?.name ?? '未知店铺');

  const matchFilter = (r: DailyMetricRecord, targetDate: string) =>
    r.date === targetDate && (storeId === 'all' || r.storeId === storeId);

  const dayRecords = records.filter((r) => matchFilter(r, date));
  const prevDate = shiftDateStr(date, -1);
  const prevRecords = records.filter((r) => matchFilter(r, prevDate));

  const curr = aggregateRecords(dayRecords, storesById);
  const prev = aggregateRecords(prevRecords, storesById);
  const hasPrev = prevRecords.length > 0;

  const lines: string[] = [];

  if (includeFrontmatter) {
    lines.push('---');
    lines.push(`title: "Temu 每日复盘 - ${date} (${storeName})"`);
    lines.push(`date: ${date}`);
    lines.push(`store: "${storeName}"`);
    if (review) {
      lines.push(`status: "${MOOD_META[review.mood].label}"`);
      lines.push(`tags: [${review.tags.map((t) => `"${t}"`).join(', ')}]`);
    } else {
      lines.push('tags: ["Temu", "每日复盘"]');
    }
    lines.push(`gmv_usd: ${curr.gmvUsd.toFixed(2)}`);
    lines.push(`roas: ${curr.roas.toFixed(2)}`);
    lines.push('---');
    lines.push('');
  }

  lines.push(`# 📊 Temu 每日运营复盘 | ${date}`);
  lines.push('');
  lines.push(`> **店铺范围**：${storeName} ｜ **货币口径**：${currency}${review ? ` ｜ **当日状态**：${MOOD_META[review.mood].emoji} ${MOOD_META[review.mood].label}` : ''}`);
  if (review && review.tags.length > 0) {
    lines.push(`> **运营标签**：${review.tags.map((t) => `\`#${t}\``).join(' ')}`);
  }
  lines.push('');

  lines.push('## 1. 核心经营大盘');
  lines.push('');
  lines.push(`| 指标 | 当日数值 | 较前日 (${prevDate}) |`);
  lines.push('| :--- | ---: | ---: |');
  lines.push(`| **净销售额 (Net GMV)** | ${formatMoney(curr.netGmvUsd, currency, rate)} | ${hasPrev ? fmtDelta(curr.netGmvUsd, prev.netGmvUsd) : '-'} |`);
  lines.push(`| **毛销售额 (GMV)** | ${formatMoney(curr.gmvUsd, currency, rate)} | ${hasPrev ? fmtDelta(curr.gmvUsd, prev.gmvUsd) : '-'} |`);
  lines.push(`| **有效订单数** | ${formatInt(curr.orders)} | ${hasPrev ? fmtDelta(curr.orders, prev.orders) : '-'} |`);
  lines.push(`| **销售件数** | ${formatInt(curr.unitsSold)} | ${hasPrev ? fmtDelta(curr.unitsSold, prev.unitsSold) : '-'} |`);
  lines.push(`| **客单价 (AOV)** | ${formatMoney(curr.aovUsd, currency, rate)} | ${hasPrev ? fmtDelta(curr.aovUsd, prev.aovUsd) : '-'} |`);
  lines.push(`| **预估毛利 (扣除广告)** | ${formatMoney(curr.estimatedProfitUsd, currency, rate)} (${formatPct(curr.estimatedMarginPct, 1)}) | ${hasPrev ? fmtDelta(curr.estimatedProfitUsd, prev.estimatedProfitUsd) : '-'} |`);
  lines.push(`| **退款订单 / 退款率** | ${formatInt(curr.refundOrders)} 单 (${formatPct(curr.refundRate)}) | ${hasPrev ? fmtDelta(curr.refundRate, prev.refundRate, true) : '-'} |`);
  lines.push('');

  lines.push('## 2. 曝光与流量转化漏斗');
  lines.push('');
  lines.push('| 漏斗环节 | 数量 | 关键比率 | 环比变化 |');
  lines.push('| :--- | ---: | ---: | ---: |');
  lines.push(`| **商品曝光 (Impressions)** | ${formatInt(curr.impressions)} | - | ${hasPrev ? fmtDelta(curr.impressions, prev.impressions) : '-'} |`);
  lines.push(`| **商品点击 (Clicks)** | ${formatInt(curr.clicks)} | CTR ${formatPct(curr.ctr)} | ${hasPrev ? fmtDelta(curr.ctr, prev.ctr, true) : '-'} |`);
  lines.push(`| **加入购物车 (Add to Cart)** | ${formatInt(curr.addToCart)} | 加购率 ${formatPct(curr.addToCartRate)} | ${hasPrev ? fmtDelta(curr.addToCartRate, prev.addToCartRate, true) : '-'} |`);
  lines.push(`| **支付转化 (Orders)** | ${formatInt(curr.orders)} | CVR ${formatPct(curr.cvr)} | ${hasPrev ? fmtDelta(curr.cvr, prev.cvr, true) : '-'} |`);
  lines.push('');

  lines.push('## 3. 每日广告投放表现');
  lines.push('');
  lines.push('| 广告指标 | 当日表现 | 较前日 |');
  lines.push('| :--- | ---: | ---: |');
  lines.push(`| **广告花费 (Ad Spend)** | ${formatMoney(curr.adSpendUsd, currency, rate)} | ${hasPrev ? fmtDelta(curr.adSpendUsd, prev.adSpendUsd) : '-'} |`);
  lines.push(`| **广告销售额 (Ad GMV)** | ${formatMoney(curr.adGmvUsd, currency, rate)} | ${hasPrev ? fmtDelta(curr.adGmvUsd, prev.adGmvUsd) : '-'} |`);
  lines.push(`| **自然销售额 (Organic GMV)** | ${formatMoney(curr.organicGmvUsd, currency, rate)} | ${hasPrev ? fmtDelta(curr.organicGmvUsd, prev.organicGmvUsd) : '-'} |`);
  lines.push(`| **广告投产比 (ROAS)** | ${curr.roas.toFixed(2)}x | ${hasPrev ? fmtDelta(curr.roas, prev.roas) : '-'} |`);
  lines.push(`| **广告费比 (ACOS / TACOS)** | ${formatPct(curr.acos)} / ${formatPct(curr.tacos)} | ${hasPrev ? fmtDelta(curr.tacos, prev.tacos, true) : '-'} |`);
  lines.push(`| **广告订单 / CPC** | ${formatInt(curr.adOrders)} 单 / ${formatMoney(curr.cpcUsd, currency, rate)} | ${hasPrev ? fmtDelta(curr.adOrders, prev.adOrders) : '-'} |`);
  lines.push('');

  if (storeId === 'all' && dayRecords.length > 1) {
    lines.push('### 分店铺明细');
    lines.push('');
    lines.push('| 店铺 | 曝光 | CVR | 订单 | 净GMV | 广告花费 | ROAS |');
    lines.push('| :--- | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const r of dayRecords) {
      const m = aggregateRecords([r], storesById);
      const sName = storesById[r.storeId]?.name ?? r.storeId;
      lines.push(
        `| ${sName} | ${formatInt(m.impressions)} | ${formatPct(m.cvr)} | ${formatInt(m.orders)} | ${formatMoney(m.netGmvUsd, currency, rate)} | ${formatMoney(m.adSpendUsd, currency, rate)} | ${m.roas.toFixed(2)}x |`
      );
    }
    lines.push('');
  }

  lines.push('## 4. 每日运营复盘');
  lines.push('');
  lines.push('### 💡 今日核心总结');
  lines.push(review?.summary?.trim() || '_暂无记录_');
  lines.push('');
  lines.push('### ⚡ 关键运营动作');
  lines.push(review?.keyActions?.trim() || '_暂无记录_');
  lines.push('');
  lines.push('### 🔍 流量 / 广告异常诊断');
  lines.push(review?.anomalyDiagnosis?.trim() || '_暂无记录_');
  lines.push('');
  lines.push('### 🎯 明日优化计划');
  lines.push(review?.tomorrowPlan?.trim() || '_暂无记录_');
  lines.push('');
  lines.push('---');
  lines.push(`*导出自 Temu Pulse 运营指挥台 · ${new Date().toLocaleString('zh-CN')}*`);

  return lines.join('\n');
}

export function generatePeriodMarkdown(params: {
  startDate: string;
  endDate: string;
  storeId: string;
  stores: Store[];
  records: DailyMetricRecord[];
  reviews: DailyReview[];
  currency: CurrencyCode;
  rate: number;
  includeFrontmatter: boolean;
}): string {
  const { startDate, endDate, storeId, stores, records, reviews, currency, rate, includeFrontmatter } =
    params;
  const storesById = Object.fromEntries(stores.map((s) => [s.id, s]));
  const storeName = storeId === 'all' ? '全部店铺汇总' : (storesById[storeId]?.name ?? '未知店铺');

  const spanDays =
    Math.max(
      1,
      Math.round(
        (Date.parse(endDate + 'T00:00:00Z') - Date.parse(startDate + 'T00:00:00Z')) / 86_400_000
      ) + 1
    );
  const prevEnd = shiftDateStr(startDate, -1);
  const prevStart = shiftDateStr(startDate, -spanDays);

  const inRange = (r: { date: string; storeId: string }, s: string, e: string) =>
    r.date >= s && r.date <= e && (storeId === 'all' || r.storeId === storeId);

  const currRecords = records.filter((r) => inRange(r, startDate, endDate));
  const prevRecords = records.filter((r) => inRange(r, prevStart, prevEnd));
  const curr: AggregatedMetrics = aggregateRecords(currRecords, storesById);
  const prev: AggregatedMetrics = aggregateRecords(prevRecords, storesById);
  const hasPrev = prevRecords.length > 0;

  // Group by date for best/worst days
  const byDate = new Map<string, DailyMetricRecord[]>();
  for (const r of currRecords) {
    const list = byDate.get(r.date) ?? [];
    list.push(r);
    byDate.set(r.date, list);
  }
  const dailyTotals = Array.from(byDate.entries())
    .map(([date, list]) => ({ date, agg: aggregateRecords(list, storesById) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const bestDay = dailyTotals.reduce<(typeof dailyTotals)[0] | null>(
    (best, item) => (!best || item.agg.gmvUsd > best.agg.gmvUsd ? item : best),
    null
  );
  const bestRoasDay = dailyTotals.reduce<(typeof dailyTotals)[0] | null>(
    (best, item) => (!best || item.agg.roas > best.agg.roas ? item : best),
    null
  );

  const lines: string[] = [];

  if (includeFrontmatter) {
    lines.push('---');
    lines.push(`title: "Temu 周期运营报告 (${startDate} ~ ${endDate})"`);
    lines.push(`start_date: ${startDate}`);
    lines.push(`end_date: ${endDate}`);
    lines.push(`store: "${storeName}"`);
    lines.push('tags: ["Temu", "周期复盘", "周报"]');
    lines.push('---');
    lines.push('');
  }

  lines.push(`# 📈 Temu 周期运营复盘报告 | ${startDate} ~ ${endDate}`);
  lines.push('');
  lines.push(`> **店铺范围**：${storeName} ｜ **统计天数**：${curr.daysCount} 天（区间跨度 ${spanDays} 天）｜ **货币**：${currency}`);
  lines.push('');

  lines.push('## 1. 周期核心指标汇总');
  lines.push('');
  lines.push(`| 核心指标 | 本周期汇总 | 日均表现 | 环比上周期 (${prevStart} ~ ${prevEnd}) |`);
  lines.push('| :--- | ---: | ---: | ---: |');
  const divDays = Math.max(1, curr.daysCount);
  lines.push(
    `| **商品总曝光** | ${formatInt(curr.impressions)} | ${formatInt(curr.impressions / divDays)} | ${hasPrev ? fmtDelta(curr.impressions, prev.impressions) : '-'} |`
  );
  lines.push(
    `| **点击率 (CTR) / 转化率 (CVR)** | ${formatPct(curr.ctr)} / ${formatPct(curr.cvr)} | - | CVR ${hasPrev ? fmtDelta(curr.cvr, prev.cvr, true) : '-'} |`
  );
  lines.push(
    `| **有效订单数** | ${formatInt(curr.orders)} | ${(curr.orders / divDays).toFixed(1)} | ${hasPrev ? fmtDelta(curr.orders, prev.orders) : '-'} |`
  );
  lines.push(
    `| **净销售额 (Net GMV)** | ${formatMoney(curr.netGmvUsd, currency, rate)} | ${formatMoney(curr.netGmvUsd / divDays, currency, rate)} | ${hasPrev ? fmtDelta(curr.netGmvUsd, prev.netGmvUsd) : '-'} |`
  );
  lines.push(
    `| **广告总花费** | ${formatMoney(curr.adSpendUsd, currency, rate)} | ${formatMoney(curr.adSpendUsd / divDays, currency, rate)} | ${hasPrev ? fmtDelta(curr.adSpendUsd, prev.adSpendUsd) : '-'} |`
  );
  lines.push(
    `| **广告 ROAS / TACOS** | ${curr.roas.toFixed(2)}x / ${formatPct(curr.tacos)} | - | ROAS ${hasPrev ? fmtDelta(curr.roas, prev.roas) : '-'} |`
  );
  lines.push(
    `| **预估毛利 (扣除广告)** | ${formatMoney(curr.estimatedProfitUsd, currency, rate)} (${formatPct(curr.estimatedMarginPct, 1)}) | ${formatMoney(curr.estimatedProfitUsd / divDays, currency, rate)} | ${hasPrev ? fmtDelta(curr.estimatedProfitUsd, prev.estimatedProfitUsd) : '-'} |`
  );
  lines.push('');

  if (bestDay || bestRoasDay) {
    lines.push('### 🏆 周期高光时刻');
    if (bestDay) {
      lines.push(
        `- **峰值 GMV 日**：\`${bestDay.date}\`（GMV ${formatMoney(bestDay.agg.gmvUsd, currency, rate)}，订单 ${formatInt(bestDay.agg.orders)} 单，CVR ${formatPct(bestDay.agg.cvr)}）`
      );
    }
    if (bestRoasDay) {
      lines.push(
        `- **最高效广告日**：\`${bestRoasDay.date}\`（ROAS **${bestRoasDay.agg.roas.toFixed(2)}x**，TACOS ${formatPct(bestRoasDay.agg.tacos)}）`
      );
    }
    lines.push('');
  }

  if (storeId === 'all' && stores.length > 1) {
    lines.push('## 2. 多店铺表现对比');
    lines.push('');
    lines.push('| 店铺名称 | 曝光量 | CTR | CVR | 订单数 | 净 GMV | 广告花费 | ROAS | 预估毛利 |');
    lines.push('| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const s of stores) {
      const sRecords = currRecords.filter((r) => r.storeId === s.id);
      if (sRecords.length === 0) continue;
      const m = aggregateRecords(sRecords, storesById);
      lines.push(
        `| **${s.name}** | ${formatInt(m.impressions)} | ${formatPct(m.ctr)} | ${formatPct(m.cvr)} | ${formatInt(m.orders)} | ${formatMoney(m.netGmvUsd, currency, rate)} | ${formatMoney(m.adSpendUsd, currency, rate)} | ${m.roas.toFixed(2)}x | ${formatMoney(m.estimatedProfitUsd, currency, rate)} |`
      );
    }
    lines.push('');
  }

  const rangeReviews = reviews
    .filter(
      (rv) =>
        rv.date >= startDate &&
        rv.date <= endDate &&
        (storeId === 'all' || rv.storeId === storeId || rv.storeId === 'all')
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  lines.push(`## ${storeId === 'all' && stores.length > 1 ? '3' : '2'}. 每日复盘归档 (${rangeReviews.length} 篇)`);
  lines.push('');
  if (rangeReviews.length === 0) {
    lines.push('_该周期内暂无每日复盘记录。_');
  } else {
    for (const rv of rangeReviews) {
      const rvStoreName = rv.storeId === 'all' ? '全店大盘' : (storesById[rv.storeId]?.name ?? rv.storeId);
      const tagStr = rv.tags.length ? ` · ${rv.tags.map((t) => `#${t}`).join(' ')}` : '';
      lines.push(`### ${rv.date}｜${rvStoreName}（${MOOD_META[rv.mood].emoji} ${MOOD_META[rv.mood].label}${tagStr}）`);
      if (rv.summary.trim()) lines.push(`- **总结**：${rv.summary.trim().replace(/\n+/g, ' ')}`);
      if (rv.keyActions.trim()) lines.push(`- **关键动作**：${rv.keyActions.trim().replace(/\n+/g, '；')}`);
      if (rv.anomalyDiagnosis.trim()) lines.push(`- **异常诊断**：${rv.anomalyDiagnosis.trim().replace(/\n+/g, '；')}`);
      if (rv.tomorrowPlan.trim()) lines.push(`- **后续计划**：${rv.tomorrowPlan.trim().replace(/\n+/g, '；')}`);
      lines.push('');
    }
  }

  lines.push('---');
  lines.push(`*导出自 Temu Pulse 运营指挥台 · ${new Date().toLocaleString('zh-CN')}*`);
  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/markdown;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
