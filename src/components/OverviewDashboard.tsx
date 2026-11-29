import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Eye,
  Flame,
  Layers,
  Megaphone,
  MousePointerClick,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CurrencyCode,
  DailyMetricRecord,
  DailyReview,
  Store,
} from '../types/temu';
import {
  aggregateRecords,
  computeDeltaPct,
  convertUsd,
  formatCompactNumber,
  formatDateShort,
  formatInt,
  formatMoney,
  formatPct,
} from '../utils/metrics';
import { MOOD_META } from '../utils/markdown';
import { AnimatedNumber } from './ui/AnimatedNumber';
import { GlassCard } from './ui/GlassCard';

interface OverviewDashboardProps {
  stores: Store[];
  allRecords: DailyMetricRecord[];
  currentRecords: DailyMetricRecord[];
  prevRecords: DailyMetricRecord[];
  reviews: DailyReview[];
  selectedStoreId: string;
  onSelectStore: (storeId: string) => void;
  rangeStart: string;
  rangeEnd: string;
  currency: CurrencyCode;
  rate: number;
  onOpenReview: (date?: string, storeId?: string) => void;
  onOpenAddData: () => void;
}

type ChartPreset = 'traffic_orders' | 'gmv_ads' | 'rates';

function DeltaBadge({
  current,
  previous,
  inverse = false,
  isPp = false,
}: {
  current: number;
  previous: number;
  inverse?: boolean;
  isPp?: boolean;
}) {
  if (!previous && !current) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] font-medium text-slate-400">
        暂无对比
      </span>
    );
  }
  const diff = isPp ? current - previous : computeDeltaPct(current, previous);
  if (diff === null) return null;
  const positive = diff >= 0;
  const good = inverse ? !positive : positive;
  const Icon = positive ? ArrowUpRight : ArrowDownRight;

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono-num text-[11px] font-semibold ${
        good
          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
          : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
      }`}
    >
      <Icon className="h-3 w-3" />
      {positive ? '+' : ''}
      {diff.toFixed(isPp ? 2 : 1)}
      {isPp ? 'pp' : '%'}
    </span>
  );
}

function MiniSparkline({
  values,
  color,
  width = 88,
}: {
  values: number[];
  color: string;
  width?: number;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const w = width;
  const h = 28;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} className="overflow-visible opacity-90 shrink-0">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

export function OverviewDashboard({
  stores,
  allRecords,
  currentRecords,
  prevRecords,
  reviews,
  selectedStoreId,
  onSelectStore,
  rangeStart,
  rangeEnd,
  currency,
  rate,
  onOpenReview,
  onOpenAddData,
}: OverviewDashboardProps) {
  const [chartPreset, setChartPreset] = useState<ChartPreset>('gmv_ads');

  const storesById = useMemo(
    () => Object.fromEntries(stores.map((s) => [s.id, s])),
    [stores]
  );

  const currAgg = useMemo(
    () => aggregateRecords(currentRecords, storesById),
    [currentRecords, storesById]
  );
  const prevAgg = useMemo(
    () => aggregateRecords(prevRecords, storesById),
    [prevRecords, storesById]
  );

  // Daily series for charts & sparklines
  const dailySeries = useMemo(() => {
    const map = new Map<string, DailyMetricRecord[]>();
    for (const r of currentRecords) {
      const arr = map.get(r.date) ?? [];
      arr.push(r);
      map.set(r.date, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => {
        const agg = aggregateRecords(list, storesById);
        return {
          date,
          label: formatDateShort(date),
          impressions: agg.impressions,
          clicks: agg.clicks,
          orders: agg.orders,
          netGmv: Number(convertUsd(agg.netGmvUsd, currency, rate).toFixed(2)),
          adSpend: Number(convertUsd(agg.adSpendUsd, currency, rate).toFixed(2)),
          organicGmv: Number(convertUsd(agg.organicGmvUsd, currency, rate).toFixed(2)),
          ctr: Number(agg.ctr.toFixed(2)),
          cvr: Number(agg.cvr.toFixed(2)),
          roas: Number(agg.roas.toFixed(2)),
        };
      });
  }, [currentRecords, storesById, currency, rate]);

  // Monthly KPI Target Progress (based on end date's month)
  const monthlyProgress = useMemo(() => {
    const monthPrefix = rangeEnd.slice(0, 7);
    const monthRecords = allRecords.filter(
      (r) =>
        r.date.startsWith(monthPrefix) &&
        (selectedStoreId === 'all' || r.storeId === selectedStoreId)
    );
    const monthAgg = aggregateRecords(monthRecords, storesById);
    const relevantStores =
      selectedStoreId === 'all' ? stores : stores.filter((s) => s.id === selectedStoreId);
    const targetGmvUsd = relevantStores.reduce((sum, s) => sum + s.monthlyGmvTargetUsd, 0);
    const weightedTargetRoas =
      relevantStores.length > 0
        ? relevantStores.reduce((sum, s) => sum + s.targetRoas, 0) / relevantStores.length
        : 4.5;

    const pct = targetGmvUsd > 0 ? Math.min(100, (monthAgg.netGmvUsd / targetGmvUsd) * 100) : 0;
    const rawPct = targetGmvUsd > 0 ? (monthAgg.netGmvUsd / targetGmvUsd) * 100 : 0;

    return {
      monthLabel: monthPrefix,
      actualGmvUsd: monthAgg.netGmvUsd,
      targetGmvUsd,
      pct,
      rawPct,
      roas: monthAgg.roas,
      targetRoas: weightedTargetRoas,
      profitUsd: monthAgg.estimatedProfitUsd,
      marginPct: monthAgg.estimatedMarginPct,
    };
  }, [allRecords, rangeEnd, selectedStoreId, stores, storesById]);

  // Store matrix
  const storeBreakdown = useMemo(() => {
    return stores
      .map((store) => {
        const recs = currentRecords.filter((r) => r.storeId === store.id);
        const agg = aggregateRecords(recs, storesById);
        return { store, agg };
      })
      .sort((a, b) => b.agg.netGmvUsd - a.agg.netGmvUsd);
  }, [stores, currentRecords, storesById]);

  const recentReviews = useMemo(() => {
    return [...reviews]
      .filter((rv) => selectedStoreId === 'all' || rv.storeId === selectedStoreId || rv.storeId === 'all')
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 3);
  }, [reviews, selectedStoreId]);

  if (allRecords.length === 0) {
    return (
      <GlassCard glow="orange" className="p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-500">
          <Sparkles className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
          工作台已就绪，开始记录你的第一天 Temu 数据
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
          点击右上角「录入每日数据」或直接导入 Temu 卖家中心导出的 Excel / CSV 表格，所有数据均安全保存在本地浏览器中。
        </p>
        <button
          type="button"
          onClick={onOpenAddData}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
        >
          立即录入首条数据
        </button>
      </GlassCard>
    );
  }

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - monthlyProgress.pct / 100);

  const funnelSteps = [
    {
      label: '商品曝光 (Impressions)',
      value: currAgg.impressions,
      ratioLabel: '基准流量池',
      widthPct: 100,
      gradient: 'from-orange-500 to-amber-400',
    },
    {
      label: '商品点击 (Clicks)',
      value: currAgg.clicks,
      ratioLabel: `CTR ${formatPct(currAgg.ctr)}`,
      widthPct: Math.max(24, Math.min(82, currAgg.ctr * 14)),
      gradient: 'from-amber-500 to-cyan-400',
    },
    {
      label: '加入购物车 (Add to Cart)',
      value: currAgg.addToCart,
      ratioLabel: `加购率 ${formatPct(currAgg.addToCartRate)}`,
      widthPct: Math.max(18, Math.min(64, currAgg.addToCartRate * 2.6)),
      gradient: 'from-cyan-500 to-sky-400',
    },
    {
      label: '支付有效订单 (Orders)',
      value: currAgg.orders,
      ratioLabel: `转化率 CVR ${formatPct(currAgg.cvr)}`,
      widthPct: Math.max(12, Math.min(46, currAgg.cvr * 4.2)),
      gradient: 'from-emerald-500 to-teal-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Range context header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>
            统计周期：<strong className="font-mono-num text-slate-700 dark:text-slate-200">{rangeStart}</strong> 至{' '}
            <strong className="font-mono-num text-slate-700 dark:text-slate-200">{rangeEnd}</strong>（共{' '}
            <strong className="font-mono-num text-slate-700 dark:text-slate-200">{currAgg.daysCount}</strong> 个有数日）
          </span>
        </div>
        <span>所有比率指标均按周期总量加权计算</span>
      </div>

      {/* 4 Hero Bento KPI Cards (1 Primary 2x + 3 Secondary 1x) */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-5">
        {/* Hero Primary Card: Net GMV & Orders */}
        <GlassCard
          glow="emerald"
          hoverable
          className="p-5 sm:p-6 xl:col-span-2 bg-gradient-to-br from-emerald-500/[0.09] via-emerald-500/[0.02] to-transparent dark:from-emerald-500/[0.14] dark:via-emerald-500/[0.03] dark:to-transparent"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shadow-sm shadow-emerald-500/10">
                <ShoppingBag className="h-4 w-4" />
              </span>
              <div>
                <span>净销售额 · Net GMV</span>
                <span className="ml-2 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                  核心营收
                </span>
              </div>
            </div>
            <DeltaBadge current={currAgg.netGmvUsd} previous={prevAgg.netGmvUsd} />
          </div>
          <div className="mt-4 flex items-end justify-between gap-4">
            <div>
              <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                <AnimatedNumber
                  value={currAgg.netGmvUsd}
                  formatter={(v) => formatMoney(v, currency, rate, true)}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatInt(currAgg.orders)} 单
                </span>
                <span>·</span>
                <span>客单 {formatMoney(currAgg.aovUsd, currency, rate)}</span>
                <span>·</span>
                <span>
                  毛利{' '}
                  <strong className="font-mono-num text-slate-700 dark:text-slate-200">
                    {formatMoney(currAgg.estimatedProfitUsd, currency, rate, true)}
                  </strong>
                </span>
              </div>
            </div>
            <MiniSparkline
              values={dailySeries.map((d) => d.netGmv)}
              color="#10B981"
              width={120}
            />
          </div>
        </GlassCard>

        {/* Secondary Card: Exposure & CTR */}
        <GlassCard glow="orange" hoverable className="p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-orange-500/25 bg-orange-500/20 text-orange-500 dark:text-orange-400">
                <Eye className="h-4 w-4" />
              </span>
              <span>总曝光量</span>
            </div>
            <DeltaBadge current={currAgg.impressions} previous={prevAgg.impressions} />
          </div>
          <div className="mt-4 flex items-end justify-between gap-2">
            <div>
              <div className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                <AnimatedNumber
                  value={currAgg.impressions}
                  formatter={formatCompactNumber}
                />
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>点击 {formatCompactNumber(currAgg.clicks)}</span>
                <span>·</span>
                <span className="font-mono-num font-semibold text-orange-500">
                  CTR {formatPct(currAgg.ctr)}
                </span>
              </div>
            </div>
            <MiniSparkline
              values={dailySeries.map((d) => d.impressions)}
              color="#FF6A00"
              width={72}
            />
          </div>
        </GlassCard>

        {/* Secondary Card: Conversion Rate */}
        <GlassCard glow="cyan" hoverable className="p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-500/25 bg-cyan-500/20 text-cyan-600 dark:text-cyan-400">
                <MousePointerClick className="h-4 w-4" />
              </span>
              <span>点击转化率</span>
            </div>
            <DeltaBadge current={currAgg.cvr} previous={prevAgg.cvr} isPp />
          </div>
          <div className="mt-4 flex items-end justify-between gap-2">
            <div>
              <div className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                <AnimatedNumber value={currAgg.cvr} formatter={(v) => formatPct(v)} />
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>加购 {formatCompactNumber(currAgg.addToCart)}</span>
                <span>·</span>
                <span className="font-mono-num font-semibold text-cyan-500">
                  {formatPct(currAgg.addToCartRate)}
                </span>
              </div>
            </div>
            <MiniSparkline
              values={dailySeries.map((d) => d.cvr)}
              color="#06B6D4"
              width={72}
            />
          </div>
        </GlassCard>

        {/* Secondary Card: Ads & ROAS */}
        <GlassCard glow="violet" hoverable className="p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-violet-500/25 bg-violet-500/20 text-violet-600 dark:text-violet-400">
                <Megaphone className="h-4 w-4" />
              </span>
              <span>广告 ROAS</span>
            </div>
            <DeltaBadge current={currAgg.roas} previous={prevAgg.roas} />
          </div>
          <div className="mt-4 flex items-end justify-between gap-2">
            <div>
              <div className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                <AnimatedNumber value={currAgg.roas} formatter={(v) => `${v.toFixed(2)}x`} />
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>花费 {formatMoney(currAgg.adSpendUsd, currency, rate, true)}</span>
                <span>·</span>
                <span className="font-mono-num font-semibold text-violet-500 dark:text-violet-400">
                  {formatPct(currAgg.tacos, 1)}
                </span>
              </div>
            </div>
            <MiniSparkline
              values={dailySeries.map((d) => d.roas)}
              color="#8B5CF6"
              width={72}
            />
          </div>
        </GlassCard>
      </div>

      {/* Main Chart + Monthly KPI Ring */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Composite Trend Chart */}
        <GlassCard className="p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <TrendingUp className="h-4 w-4 text-orange-500" />
                每日核心趋势洞察
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                切换维度查看每日曝光、转化效率、销售额与广告消耗联动走势
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-slate-100/80 dark:bg-white/5 p-1 text-xs">
              {(
                [
                  { id: 'gmv_ads', label: '营收 vs 广告' },
                  { id: 'traffic_orders', label: '曝光 vs 订单' },
                  { id: 'rates', label: 'CTR / CVR / ROAS' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setChartPreset(item.id)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition-all cursor-pointer ${
                    chartPreset === item.id
                      ? 'bg-orange-500 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={chartPreset} data={dailySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradOrange" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF6A00" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#FF6A00" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gradCyan" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) =>
                    chartPreset === 'rates' ? `${v}%` : formatCompactNumber(Number(v))
                  }
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) =>
                    chartPreset === 'rates' ? `${v}x` : formatCompactNumber(Number(v))
                  }
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.92)',
                    borderColor: 'rgba(255, 255, 255, 0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                    backdropFilter: 'blur(12px)',
                  }}
                />
                {/* Avoid Fragment wrappers inside Recharts charts: react-is@18 misses React 19 transitional Fragment */}
                {chartPreset === 'gmv_ads' && (
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="netGmv"
                    name={`净 GMV (${currency})`}
                    stroke="#FF6A00"
                    strokeWidth={2.5}
                    fill="url(#gradOrange)"
                  />
                )}
                {chartPreset === 'gmv_ads' && (
                  <Bar
                    yAxisId="right"
                    dataKey="adSpend"
                    name={`广告花费 (${currency})`}
                    fill="#8B5CF6"
                    radius={[4, 4, 0, 0]}
                    barSize={14}
                  />
                )}
                {chartPreset === 'traffic_orders' && (
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="impressions"
                    name="商品曝光量"
                    stroke="#06B6D4"
                    strokeWidth={2.5}
                    fill="url(#gradCyan)"
                  />
                )}
                {chartPreset === 'traffic_orders' && (
                  <Bar
                    yAxisId="right"
                    dataKey="orders"
                    name="有效订单数"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                    barSize={14}
                  />
                )}
                {chartPreset === 'rates' && (
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="ctr"
                    name="点击率 CTR (%)"
                    stroke="#FF6A00"
                    strokeWidth={2.2}
                    dot={false}
                  />
                )}
                {chartPreset === 'rates' && (
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="cvr"
                    name="转化率 CVR (%)"
                    stroke="#06B6D4"
                    strokeWidth={2.2}
                    dot={false}
                  />
                )}
                {chartPreset === 'rates' && (
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="roas"
                    name="广告 ROAS (x)"
                    stroke="#10B981"
                    strokeWidth={2.4}
                    dot={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* Monthly KPI Target Progress Ring */}
        <GlassCard glow="orange" className="flex flex-col justify-between p-5 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Target className="h-4 w-4 text-orange-500" />
                月度 KPI 目标追踪
              </h3>
              <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 font-mono-num text-[11px] font-semibold text-orange-500">
                {monthlyProgress.monthLabel}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              当前月份累计净 GMV 与广告 ROAS 达标情况
            </p>
          </div>

          <div className="my-4 flex items-center gap-5">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 110 110">
                <circle
                  cx="55"
                  cy="55"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-slate-200 dark:text-white/10"
                />
                <circle
                  cx="55"
                  cy="55"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#ringGrad)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700 ease-out"
                />
                <defs>
                  <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FF6A00" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute text-center">
                <div className="font-mono-num text-xl font-extrabold text-slate-900 dark:text-white">
                  {monthlyProgress.rawPct.toFixed(0)}%
                </div>
                <div className="text-[10px] text-slate-400">月目标达成</div>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              <div>
                <div className="text-slate-400">本月已完成净 GMV</div>
                <div className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                  {formatMoney(monthlyProgress.actualGmvUsd, currency, rate)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">月度 GMV 目标</div>
                <div className="font-mono-num font-semibold text-slate-600 dark:text-slate-300">
                  {formatMoney(monthlyProgress.targetGmvUsd, currency, rate)}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-100/60 dark:bg-white/[0.03] p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">月度综合 ROAS / 目标线</span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                <span
                  className={
                    monthlyProgress.roas >= monthlyProgress.targetRoas
                      ? 'text-emerald-500'
                      : 'text-amber-500'
                  }
                >
                  {monthlyProgress.roas.toFixed(2)}x
                </span>{' '}
                / {monthlyProgress.targetRoas.toFixed(1)}x
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">周期预估毛利 (扣广告)</span>
              <span className="font-mono-num font-bold text-emerald-500">
                {formatMoney(currAgg.estimatedProfitUsd, currency, rate)} (
                {formatPct(currAgg.estimatedMarginPct, 1)})
              </span>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Funnel + Store Matrix */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Conversion Funnel Flow */}
        <GlassCard className="p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Layers className="h-4 w-4 text-cyan-500" />
                全链路转化漏斗
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                曝光 → 点击 → 加购 → 支付订单流量留存
              </p>
            </div>
            <span className="rounded-lg bg-cyan-500/10 px-2.5 py-1 font-mono-num text-xs font-semibold text-cyan-500">
              退货率 {formatPct(currAgg.refundRate)}
            </span>
          </div>

          <div className="space-y-3.5">
            {funnelSteps.map((step) => (
              <div key={step.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {step.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {formatInt(step.value)}
                    </span>
                    <span className="rounded bg-slate-200/70 dark:bg-white/10 px-1.5 py-0.5 font-mono-num text-[11px] text-slate-600 dark:text-slate-300">
                      {step.ratioLabel}
                    </span>
                  </div>
                </div>
                <div className="h-3.5 w-full rounded-full bg-slate-200/70 dark:bg-white/[0.06] p-0.5">
                  <div
                    className={`funnel-shimmer h-full rounded-full bg-gradient-to-r ${step.gradient} transition-all duration-700`}
                    style={{ width: `${step.widthPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-200/60 dark:border-white/10 pt-3.5 text-xs">
            <div className="rounded-xl bg-slate-100/70 dark:bg-white/[0.04] p-2.5">
              <div className="text-slate-400">自然 GMV 占比</div>
              <div className="mt-0.5 font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                {currAgg.gmvUsd > 0
                  ? formatPct((currAgg.organicGmvUsd / currAgg.gmvUsd) * 100, 1)
                  : '0.0%'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-100/70 dark:bg-white/[0.04] p-2.5">
              <div className="text-slate-400">加购→下单转化率</div>
              <div className="mt-0.5 font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                {currAgg.addToCart > 0
                  ? formatPct((currAgg.orders / currAgg.addToCart) * 100, 1)
                  : '0.0%'}
              </div>
            </div>
          </div>
        </GlassCard>

        {/* Multi-store Performance Matrix */}
        <GlassCard className="p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Flame className="h-4 w-4 text-orange-500" />
                多店铺经营对比矩阵
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                点击店铺行可快速下钻切换该店专属视角
              </p>
            </div>
            {selectedStoreId !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectStore('all')}
                className="text-xs font-semibold text-orange-500 hover:underline cursor-pointer"
              >
                返回全部店铺
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-400">
                  <th className="pb-2.5 font-semibold">店铺 / 站点</th>
                  <th className="pb-2.5 text-right font-semibold">曝光量</th>
                  <th className="pb-2.5 text-right font-semibold">CVR</th>
                  <th className="pb-2.5 text-right font-semibold">订单</th>
                  <th className="pb-2.5 text-right font-semibold">净 GMV</th>
                  <th className="pb-2.5 text-right font-semibold">ROAS</th>
                  <th className="pb-2.5 text-right font-semibold">预估毛利</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
                {storeBreakdown.map(({ store, agg }) => {
                  const isActive = selectedStoreId === store.id;
                  const roasOk = agg.roas >= store.targetRoas;
                  return (
                    <tr
                      key={store.id}
                      onClick={() => onSelectStore(isActive ? 'all' : store.id)}
                      className={`transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-orange-500/10'
                          : 'hover:bg-slate-100/70 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <td className="py-3 pr-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: store.color }}
                          />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {store.name}
                            </div>
                            <div className="text-[11px] text-slate-400">{store.region}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {formatCompactNumber(agg.impressions)}
                      </td>
                      <td className="py-3 text-right font-mono-num text-cyan-500 font-semibold">
                        {formatPct(agg.cvr)}
                      </td>
                      <td className="py-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {formatInt(agg.orders)}
                      </td>
                      <td className="py-3 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatMoney(agg.netGmvUsd, currency, rate)}
                      </td>
                      <td className="py-3 text-right">
                        <span
                          className={`inline-flex rounded-md px-1.5 py-0.5 font-mono-num font-bold ${
                            roasOk
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-amber-500/15 text-amber-500'
                          }`}
                        >
                          {agg.roas.toFixed(2)}x
                        </span>
                      </td>
                      <td className="py-3 text-right font-mono-num font-semibold text-emerald-500">
                        {formatMoney(agg.estimatedProfitUsd, currency, rate)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </div>

      {/* Recent Reviews Preview */}
      <GlassCard className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              近期每日复盘速览
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              结合每日经营快照沉淀决策经验，支持一键导出 Notion / Obsidian Markdown
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenReview()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/35 bg-orange-500/10 px-3 py-1.5 text-xs font-semibold text-orange-600 dark:text-orange-300 hover:bg-orange-500/20 transition-colors cursor-pointer"
          >
            <span>进入复盘工作区</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentReviews.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/10 p-6 text-center text-xs text-slate-400">
            当前筛选条件下暂无复盘记录，点击右上角按钮开始撰写第一篇每日复盘。
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {recentReviews.map((rv) => {
              const sName =
                rv.storeId === 'all'
                  ? '全店大盘'
                  : (storesById[rv.storeId]?.name ?? '未知店铺');
              const mood = MOOD_META[rv.mood];
              return (
                <div
                  key={rv.id}
                  onClick={() => onOpenReview(rv.date, rv.storeId)}
                  className="group rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 hover:border-orange-500/40 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                      {rv.date}
                    </span>
                    <span className="rounded-full bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-500">
                      {mood.emoji} {mood.label}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-slate-400">{sName}</div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {rv.summary}
                  </p>
                  {rv.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {rv.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-slate-200/70 dark:bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-300"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
