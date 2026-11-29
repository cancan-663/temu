import type {
  AggregatedMetrics,
  CurrencyCode,
  DailyMetricRecord,
  DateRangePreset,
  DerivedMetrics,
  Store,
} from '../types/temu';

export function safeDiv(numerator: number, denominator: number): number {
  if (!denominator || !Number.isFinite(denominator)) return 0;
  const val = numerator / denominator;
  return Number.isFinite(val) ? val : 0;
}

export function computeRecordDerived(
  record: Pick<
    DailyMetricRecord,
    | 'impressions'
    | 'clicks'
    | 'addToCart'
    | 'orders'
    | 'gmvUsd'
    | 'refundOrders'
    | 'refundAmountUsd'
    | 'adSpendUsd'
    | 'adImpressions'
    | 'adClicks'
    | 'adOrders'
    | 'adGmvUsd'
    | 'estimatedProfitUsd'
  >,
  marginRate = 0.24
): DerivedMetrics {
  const netGmvUsd = Math.max(0, record.gmvUsd - record.refundAmountUsd);
  const organicGmvUsd = Math.max(0, record.gmvUsd - record.adGmvUsd);
  const estimatedProfitUsd =
    record.estimatedProfitUsd !== undefined
      ? record.estimatedProfitUsd
      : netGmvUsd * marginRate - record.adSpendUsd;

  return {
    ctr: safeDiv(record.clicks, record.impressions) * 100,
    addToCartRate: safeDiv(record.addToCart, record.clicks) * 100,
    cvr: safeDiv(record.orders, record.clicks) * 100,
    aovUsd: safeDiv(record.gmvUsd, record.orders),
    netGmvUsd,
    refundRate: safeDiv(record.refundOrders, record.orders) * 100,
    organicGmvUsd,
    adCtr: safeDiv(record.adClicks, record.adImpressions) * 100,
    adCvr: safeDiv(record.adOrders, record.adClicks) * 100,
    cpcUsd: safeDiv(record.adSpendUsd, record.adClicks),
    roas: safeDiv(record.adGmvUsd, record.adSpendUsd),
    acos: safeDiv(record.adSpendUsd, record.adGmvUsd) * 100,
    tacos: safeDiv(record.adSpendUsd, record.gmvUsd) * 100,
    estimatedProfitUsd,
    estimatedMarginPct: safeDiv(estimatedProfitUsd, netGmvUsd) * 100,
  };
}

export function aggregateRecords(
  records: DailyMetricRecord[],
  storesById: Record<string, Store>
): AggregatedMetrics {
  const uniqueDates = new Set<string>();
  let impressions = 0;
  let clicks = 0;
  let addToCart = 0;
  let orders = 0;
  let unitsSold = 0;
  let gmvUsd = 0;
  let refundOrders = 0;
  let refundAmountUsd = 0;
  let adSpendUsd = 0;
  let adImpressions = 0;
  let adClicks = 0;
  let adOrders = 0;
  let adGmvUsd = 0;
  let totalProfitUsd = 0;

  for (const r of records) {
    uniqueDates.add(r.date);
    impressions += r.impressions;
    clicks += r.clicks;
    addToCart += r.addToCart;
    orders += r.orders;
    unitsSold += r.unitsSold;
    gmvUsd += r.gmvUsd;
    refundOrders += r.refundOrders;
    refundAmountUsd += r.refundAmountUsd;
    adSpendUsd += r.adSpendUsd;
    adImpressions += r.adImpressions;
    adClicks += r.adClicks;
    adOrders += r.adOrders;
    adGmvUsd += r.adGmvUsd;

    const marginRate = storesById[r.storeId]?.defaultMarginRate ?? 0.24;
    const net = Math.max(0, r.gmvUsd - r.refundAmountUsd);
    totalProfitUsd +=
      r.estimatedProfitUsd !== undefined ? r.estimatedProfitUsd : net * marginRate - r.adSpendUsd;
  }

  const derived = computeRecordDerived({
    impressions,
    clicks,
    addToCart,
    orders,
    gmvUsd,
    refundOrders,
    refundAmountUsd,
    adSpendUsd,
    adImpressions,
    adClicks,
    adOrders,
    adGmvUsd,
    estimatedProfitUsd: totalProfitUsd,
  });

  return {
    impressions,
    clicks,
    addToCart,
    orders,
    unitsSold,
    gmvUsd,
    refundOrders,
    refundAmountUsd,
    adSpendUsd,
    adImpressions,
    adClicks,
    adOrders,
    adGmvUsd,
    daysCount: uniqueDates.size,
    ...derived,
  };
}

export function computeDeltaPct(current: number, previous: number): number | null {
  if (!previous) return current > 0 ? 100 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function convertUsd(usdAmount: number, currency: CurrencyCode, rate: number): number {
  return currency === 'CNY' ? usdAmount * rate : usdAmount;
}

export function formatMoney(
  usdAmount: number,
  currency: CurrencyCode,
  rate: number,
  compact = false
): string {
  const val = convertUsd(usdAmount, currency, rate);
  const symbol = currency === 'CNY' ? '¥' : '$';
  if (compact && Math.abs(val) >= 10000) {
    return `${symbol}${(val / 1000).toFixed(1)}k`;
  }
  return `${symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: Math.abs(val) < 100 ? 2 : 0,
    maximumFractionDigits: Math.abs(val) < 100 ? 2 : 0,
  })}`;
}

export function formatCompactNumber(num: number): string {
  if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (Math.abs(num) >= 10_000) return `${(num / 1_000).toFixed(1)}k`;
  return Math.round(num).toLocaleString('en-US');
}

export function formatInt(num: number): string {
  return Math.round(num).toLocaleString('en-US');
}

export function formatPct(val: number, decimals = 2): string {
  return `${val.toFixed(decimals)}%`;
}

export function formatDateShort(dateStr: string): string {
  if (!dateStr || dateStr.length < 10) return dateStr;
  return dateStr.slice(5); // MM-DD
}

export function shiftDateStr(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

export function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRangeBounds(
  preset: DateRangePreset,
  anchorDate: string,
  customStart?: string,
  customEnd?: string
): { start: string; end: string; prevStart: string; prevEnd: string } {
  if (preset === 'custom' && customStart && customEnd) {
    const start = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    const diffDays =
      Math.round(
        (Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86_400_000
      ) + 1;
    return {
      start,
      end,
      prevStart: shiftDateStr(start, -diffDays),
      prevEnd: shiftDateStr(start, -1),
    };
  }

  if (preset === 'month') {
    const start = `${anchorDate.slice(0, 7)}-01`;
    const end = anchorDate;
    const diffDays =
      Math.round(
        (Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86_400_000
      ) + 1;
    return {
      start,
      end,
      prevStart: shiftDateStr(start, -diffDays),
      prevEnd: shiftDateStr(start, -1),
    };
  }

  const span = preset === '7d' ? 7 : preset === '14d' ? 14 : 30;
  const end = anchorDate;
  const start = shiftDateStr(end, -(span - 1));
  return {
    start,
    end,
    prevStart: shiftDateStr(start, -span),
    prevEnd: shiftDateStr(start, -1),
  };
}
