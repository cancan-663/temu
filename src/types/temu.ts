export type CurrencyCode = 'USD' | 'CNY';

export type ReviewMood = 'surge' | 'steady' | 'flat' | 'alert' | 'promo';

export type DateRangePreset = '7d' | '14d' | '30d' | 'month' | 'custom';

export type ActiveTab = 'overview' | 'ads' | 'ledger' | 'review';

export interface Store {
  id: string;
  name: string;
  region: string;
  color: string;
  monthlyGmvTargetUsd: number;
  targetRoas: number;
  defaultMarginRate: number; // e.g. 0.24 for 24%
}

export interface DailyMetricRecord {
  id: string; // `${date}__${storeId}`
  date: string; // YYYY-MM-DD
  storeId: string;
  // Traffic & Funnel
  impressions: number;
  clicks: number;
  addToCart: number;
  // Orders & Revenue (stored internally in USD)
  orders: number;
  unitsSold: number;
  gmvUsd: number;
  refundOrders: number;
  refundAmountUsd: number;
  // Advertising (stored internally in USD)
  adSpendUsd: number;
  adImpressions: number;
  adClicks: number;
  adOrders: number;
  adGmvUsd: number;
  // Optional overrides
  estimatedProfitUsd?: number;
  updatedAt: string;
}

export interface DerivedMetrics {
  ctr: number; // %
  addToCartRate: number; // % (addToCart / clicks)
  cvr: number; // % (orders / clicks)
  aovUsd: number; // gmvUsd / orders
  netGmvUsd: number; // gmvUsd - refundAmountUsd
  refundRate: number; // % (refundOrders / orders)
  organicGmvUsd: number; // max(0, gmvUsd - adGmvUsd)
  adCtr: number; // %
  adCvr: number; // %
  cpcUsd: number; // adSpendUsd / adClicks
  roas: number; // adGmvUsd / adSpendUsd
  acos: number; // % (adSpendUsd / adGmvUsd)
  tacos: number; // % (adSpendUsd / gmvUsd)
  estimatedProfitUsd: number;
  estimatedMarginPct: number;
}

export interface DailyReview {
  id: string; // `${date}__${storeId}` (storeId can be 'all' or specific store id)
  date: string;
  storeId: string;
  mood: ReviewMood;
  tags: string[];
  summary: string;
  keyActions: string;
  anomalyDiagnosis: string;
  tomorrowPlan: string;
  updatedAt: string;
}

export interface AppSettings {
  currency: CurrencyCode;
  usdToCnyRate: number;
  theme: 'dark' | 'light';
  includeFrontmatterInMd: boolean;
  isDemoData: boolean;
}

export interface WorkbenchData {
  version: number;
  stores: Store[];
  records: DailyMetricRecord[];
  reviews: DailyReview[];
  settings: AppSettings;
}

export interface AggregatedMetrics extends DerivedMetrics {
  impressions: number;
  clicks: number;
  addToCart: number;
  orders: number;
  unitsSold: number;
  gmvUsd: number;
  refundOrders: number;
  refundAmountUsd: number;
  adSpendUsd: number;
  adImpressions: number;
  adClicks: number;
  adOrders: number;
  adGmvUsd: number;
  daysCount: number;
}
