import type { DailyMetricRecord, DailyReview, ReviewMood, Store, WorkbenchData } from '../types/temu';
import { getTodayStr, shiftDateStr } from '../utils/metrics';
import { createDemoCandidates } from './demoSourcing';

export const DEFAULT_STORES: Store[] = [
  {
    id: 'store-us-home',
    name: '美区家居旗舰店',
    region: 'US · 北美半托管',
    color: '#FF6A00',
    monthlyGmvTargetUsd: 120000,
    targetRoas: 4.5,
    defaultMarginRate: 0.28,
  },
  {
    id: 'store-eu-outdoor',
    name: '欧区户外专营店',
    region: 'EU · 德国/法国站',
    color: '#06B6D4',
    monthlyGmvTargetUsd: 78000,
    targetRoas: 4.0,
    defaultMarginRate: 0.25,
  },
  {
    id: 'store-uk-3c',
    name: '英区3C配件店',
    region: 'UK · 轻小件全托管',
    color: '#8B5CF6',
    monthlyGmvTargetUsd: 54000,
    targetRoas: 4.8,
    defaultMarginRate: 0.23,
  },
];

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function createDemoData(): WorkbenchData {
  const today = getTodayStr();
  const stores = DEFAULT_STORES.map((s) => ({ ...s }));
  const records: DailyMetricRecord[] = [];
  const reviews: DailyReview[] = [];

  const storeProfiles: Record<
    string,
    {
      baseImp: number;
      ctr: number;
      atcRate: number;
      cvr: number;
      aov: number;
      adShare: number;
      roasBase: number;
      refundPct: number;
    }
  > = {
    'store-us-home': {
      baseImp: 148000,
      ctr: 0.036,
      atcRate: 0.165,
      cvr: 0.052,
      aov: 28.5,
      adShare: 0.44,
      roasBase: 4.65,
      refundPct: 0.028,
    },
    'store-eu-outdoor': {
      baseImp: 92000,
      ctr: 0.032,
      atcRate: 0.148,
      cvr: 0.044,
      aov: 34.2,
      adShare: 0.41,
      roasBase: 4.15,
      refundPct: 0.032,
    },
    'store-uk-3c': {
      baseImp: 84000,
      ctr: 0.041,
      atcRate: 0.175,
      cvr: 0.061,
      aov: 18.8,
      adShare: 0.38,
      roasBase: 5.05,
      refundPct: 0.021,
    },
  };

  // Generate 30 days ending today
  for (let offset = -29; offset <= 0; offset++) {
    const date = shiftDateStr(today, offset);
    const dayIndex = offset + 30; // 1..30
    const dt = new Date(date + 'T00:00:00Z');
    const dow = dt.getUTCDay();
    const weekendBoost = dow === 0 || dow === 5 || dow === 6 ? 1.14 : 0.96;
    // Simulate a promo wave around days 22-26 and an upward growth trend
    const promoBoost = dayIndex >= 22 && dayIndex <= 26 ? 1.28 : 1.0;
    const growthTrend = 0.9 + (dayIndex / 30) * 0.22;

    stores.forEach((store, sIdx) => {
      const p = storeProfiles[store.id];
      const n1 = seededNoise(dayIndex * 17 + sIdx * 31);
      const n2 = seededNoise(dayIndex * 23 + sIdx * 47);
      const n3 = seededNoise(dayIndex * 29 + sIdx * 53);

      const impFactor = weekendBoost * promoBoost * growthTrend * (0.88 + n1 * 0.26);
      const impressions = Math.round(p.baseImp * impFactor);
      const ctr = p.ctr * (0.92 + n2 * 0.18);
      const clicks = Math.max(100, Math.round(impressions * ctr));
      const addToCart = Math.max(20, Math.round(clicks * p.atcRate * (0.91 + n3 * 0.2)));
      const cvr = p.cvr * (0.9 + n1 * 0.22) * (promoBoost > 1 ? 1.08 : 1.0);
      const orders = Math.max(5, Math.min(addToCart, Math.round(clicks * cvr)));
      const unitsSold = Math.round(orders * (1.18 + n2 * 0.24));
      const aov = p.aov * (0.94 + n3 * 0.13);
      const gmvUsd = Number((orders * aov).toFixed(2));

      const refundOrders = Math.max(0, Math.round(orders * p.refundPct * (0.6 + n1 * 0.85)));
      const refundAmountUsd = Number((refundOrders * aov * 0.92).toFixed(2));

      const adOrderRatio = Math.min(0.68, p.adShare * (0.9 + n2 * 0.22));
      const adOrders = Math.max(1, Math.round(orders * adOrderRatio));
      const adGmvUsd = Number(Math.min(gmvUsd * 0.72, adOrders * aov * (0.97 + n3 * 0.06)).toFixed(2));
      const roas = p.roasBase * (0.84 + n1 * 0.34) * (promoBoost > 1 ? 1.09 : 1.0);
      const adSpendUsd = Number((adGmvUsd / roas).toFixed(2));
      const adImpressions = Math.round(impressions * (0.34 + n2 * 0.1));
      const adClicks = Math.min(clicks, Math.round(adImpressions * (ctr * 1.18)));

      records.push({
        id: `${date}__${store.id}`,
        date,
        storeId: store.id,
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
        updatedAt: new Date().toISOString(),
      });
    });
  }

  // Create realistic daily reviews for recent notable days
  const sampleReviews: Array<{
    offset: number;
    storeId: string;
    mood: ReviewMood;
    tags: string[];
    summary: string;
    keyActions: string;
    anomalyDiagnosis: string;
    tomorrowPlan: string;
  }> = [
    {
      offset: 0,
      storeId: 'all',
      mood: 'surge',
      tags: ['主图优化', '放量日', '高ROAS'],
      summary:
        '全店今日流量与转化同步走高，美区家居新品主图换图后 CTR 明显抬升，整体广告 ROAS 保持在目标线以上。',
      keyActions:
        '1. 美区家居 Top3 链接替换场景化首图与卖点角标\n2. 将 ROAS > 5.0 的广告组日预算上调 20%\n3. 欧区户外剔除 12 个高点击低转化长尾关键词',
      anomalyDiagnosis:
        '欧区德国站晚间加购率略降（约 -1.2%），核查发现一款便携折叠椅尺码偏小引发部分犹豫，已安排补充细节图。',
      tomorrowPlan:
        '1. 跟进美区家居补货预警 SKU（剩余库存不足 9 天）\n2. 为英区 3C 配件报名平台周末闪促\n3. 复查调整出价后的欧区广告组 CPC 走势',
    },
    {
      offset: -1,
      storeId: 'all',
      mood: 'steady',
      tags: ['控ACOS', '关键词优化', '稳健'],
      summary:
        '大盘稳中有升，自然流量占比回升至 57% 以上，广告费率（TACOS）控制在健康区间。',
      keyActions:
        '1. 关停 2 组连续 3 天 ACOS > 32% 的泛词计划\n2. 优化英区数据线多件组合装定价，客单价小幅提升',
      anomalyDiagnosis:
        '暂无剧烈异常，退款率维持在 2.6% 左右，处于可控范围。',
      tomorrowPlan:
        '1. 测试美区厨房收纳系列新视频素材\n2. 整理本周滞销 SKU 清仓折扣名单',
    },
    {
      offset: -3,
      storeId: 'store-us-home',
      mood: 'promo',
      tags: ['活动报名', '大促冲量', '加预算'],
      summary:
        '美区家居参加平台限时秒杀活动，曝光脉冲式放大，单日订单突破常规均值，但广告竞争加剧导致 CPC 略涨。',
      keyActions:
        '1. 提前 24 小时提额主力款广告预算至 $420/天\n2. 配合满减券承接加购未支付人群',
      anomalyDiagnosis:
        '活动时段流量涌入导致点击率上升但部分低价凑单款拉低了局部客单价，好在整体净毛利总额依然创近期新高。',
      tomorrowPlan:
        '活动结束后逐步回调出价，避免高出价惯性拉高日常 ACOS。',
    },
    {
      offset: -5,
      storeId: 'store-eu-outdoor',
      mood: 'alert',
      tags: ['断货预警', '调价', '异常排查'],
      summary:
        '欧区户外主力露营灯断码，导致点击后转化率下滑约 0.8 个百分点，拖累单店 ROAS 跌破 4.0。',
      keyActions:
        '1. 暂停缺货变体对应的精准广告组，避免浪费预算\n2. 联系海外仓加急调拨在途库存',
      anomalyDiagnosis:
        '核心原因在于主力变体（暖光款）断货，访客进入详情页后流失严重；备用款评价数偏少未能承接转化。',
      tomorrowPlan:
        '将流量引导至同系列套装款，并临时微调折扣券 5% 稳定转化率。',
    },
    {
      offset: -7,
      storeId: 'all',
      mood: 'steady',
      tags: ['周度复盘', '上新'],
      summary:
        '全店上新 8 个秋季家居与车载新品，测试期广告采用低出价广泛匹配跑词，整体大盘保持稳定盈利。',
      keyActions:
        '1. 完成 8 个新品测款基础物料与标题埋词\n2. 统一核对过去 7 天各店铺预估净利率',
      anomalyDiagnosis:
        '新品冷启动阶段拉低了部分广告平均 CTR，属正常测款现象。',
      tomorrowPlan:
        '观察 72 小时测款点击率，保留 CTR > 3.5% 的潜力款重点倾斜预算。',
    },
  ];

  for (const item of sampleReviews) {
    const date = shiftDateStr(today, item.offset);
    reviews.push({
      id: `${date}__${item.storeId}`,
      date,
      storeId: item.storeId,
      mood: item.mood,
      tags: item.tags,
      summary: item.summary,
      keyActions: item.keyActions,
      anomalyDiagnosis: item.anomalyDiagnosis,
      tomorrowPlan: item.tomorrowPlan,
      updatedAt: new Date().toISOString(),
    });
  }

  return {
    version: 1,
    stores,
    records,
    reviews,
    candidates: createDemoCandidates(),
    settings: {
      currency: 'USD',
      usdToCnyRate: 7.22,
      theme: 'dark',
      includeFrontmatterInMd: false,
      isDemoData: true,
    },
  };
}
