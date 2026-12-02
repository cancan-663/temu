export type CurrencyCode = 'USD' | 'CNY';

export type ReviewMood = 'surge' | 'steady' | 'flat' | 'alert' | 'promo';

export type DateRangePreset = '7d' | '14d' | '30d' | 'month' | 'custom';

export type ActiveTab = 'overview' | 'ads' | 'ledger' | 'review' | 'sourcing';

export type SourcingStatus = 'research' | 'pricing' | 'sampling' | 'launched' | 'dropped';

export type FulfillmentMode = 'fully_managed' | 'semi_managed';

export type ProductGrade = 'S' | 'A' | 'B' | 'C';

export type AiProviderPreset = 'deepseek' | 'openai' | 'gemini' | 'siliconflow' | 'custom';

export interface ProductScores {
  demand: number; // 1-10
  competition: number; // 1-10 (10 = low competition blue ocean)
  margin: number; // 1-10
  logistics: number; // 1-10
  compliance: number; // 1-10
}

export interface ProductCostModel {
  fulfillmentMode: FulfillmentMode;
  sellingPriceUsd: number;
  supplyPriceCny: number; // 全托管供货结算价 (CNY)
  costCny: number; // 采购成本 (CNY)
  weightGrams: number; // 单件重量 (g)
  shippingCostPerKgCny: number; // 头程/集运单价 (CNY/kg)
  lastMileUsd: number; // 半托管尾程派送费 (USD)
  platformFeePct: number; // 平台扣点 (%)
  refundRatePct: number; // 预估退货损耗 (%)
  targetTacosPct: number; // 预估广告占比 (%)
}

export interface ProductAiAnalysis {
  summary: string;
  painPoints: string;
  risks: string;
  differentiation: string;
  generatedAt: string;
}

export interface ProductCandidate {
  id: string;
  title: string;
  category: string;
  targetStoreId: string;
  status: SourcingStatus;
  sourceUrl?: string;
  competitorPriceUsd: number;
  estMonthlySales: number;
  reviewCount: number;
  rating: number;
  tags: string[];
  costModel: ProductCostModel;
  scores: ProductScores;
  aiAnalysis?: ProductAiAnalysis;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiIntegrationConfig {
  aiProvider: AiProviderPreset;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  dataApiUrl: string;
  dataApiMethod: 'GET' | 'POST';
  dataApiHeaderName: string;
  dataApiHeaderValue: string;
  dataApiQueryParam: string;
}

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
  candidates: ProductCandidate[];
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
