import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Crosshair,
  Flame,
  Megaphone,
  TrendingUp,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CurrencyCode, DailyMetricRecord, Store } from '../types/temu';
import {
  aggregateRecords,
  convertUsd,
  formatCompactNumber,
  formatDateShort,
  formatInt,
  formatMoney,
  formatPct,
} from '../utils/metrics';
import { AnimatedNumber } from './ui/AnimatedNumber';
import { ChartTooltip } from './ui/ChartTooltip';
import { GlassCard } from './ui/GlassCard';

interface AdsCenterProps {
  stores: Store[];
  currentRecords: DailyMetricRecord[];
  selectedStoreId: string;
  currency: CurrencyCode;
  rate: number;
}

export function AdsCenter({
  stores,
  currentRecords,
  selectedStoreId,
  currency,
  rate,
}: AdsCenterProps) {
  const storesById = useMemo(
    () => Object.fromEntries(stores.map((s) => [s.id, s])),
    [stores]
  );

  const agg = useMemo(
    () => aggregateRecords(currentRecords, storesById),
    [currentRecords, storesById]
  );

  const targetRoas = useMemo(() => {
    const relevant =
      selectedStoreId === 'all' ? stores : stores.filter((s) => s.id === selectedStoreId);
    if (relevant.length === 0) return 4.5;
    return relevant.reduce((sum, s) => sum + s.targetRoas, 0) / relevant.length;
  }, [stores, selectedStoreId]);

  const dailySeries = useMemo(() => {
    const byDate = new Map<string, DailyMetricRecord[]>();
    for (const r of currentRecords) {
      const list = byDate.get(r.date) ?? [];
      list.push(r);
      byDate.set(r.date, list);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => {
        const m = aggregateRecords(list, storesById);
        return {
          date,
          label: formatDateShort(date),
          adSpend: Number(convertUsd(m.adSpendUsd, currency, rate).toFixed(2)),
          adGmv: Number(convertUsd(m.adGmvUsd, currency, rate).toFixed(2)),
          organicGmv: Number(convertUsd(m.organicGmvUsd, currency, rate).toFixed(2)),
          roas: Number(m.roas.toFixed(2)),
          acos: Number(m.acos.toFixed(1)),
          tacos: Number(m.tacos.toFixed(1)),
          cpc: Number(convertUsd(m.cpcUsd, currency, rate).toFixed(2)),
          adCtr: Number(m.adCtr.toFixed(2)),
          adCvr: Number(m.adCvr.toFixed(2)),
          adOrders: m.adOrders,
          adImpressions: m.adImpressions,
          raw: m,
        };
      });
  }, [currentRecords, storesById, currency, rate]);

  const paidGmvShare = agg.gmvUsd > 0 ? (agg.adGmvUsd / agg.gmvUsd) * 100 : 0;
  const adOrderShare = agg.orders > 0 ? (agg.adOrders / agg.orders) * 100 : 0;
  const alertDaysCount = dailySeries.filter((d) => d.roas > 0 && d.roas < targetRoas).length;

  return (
    <div className="space-y-6">
      {/* 4 Ad KPI Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <GlassCard glow="violet" hoverable className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-violet-500 dark:text-violet-400" />
              广告总花费 · Ad Spend
            </span>
            <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
              CPC {formatMoney(agg.cpcUsd, currency, rate)}
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            <AnimatedNumber
              value={agg.adSpendUsd}
              formatter={(v) => formatMoney(v, currency, rate, true)}
            />
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            广告曝光 {formatCompactNumber(agg.adImpressions)} · 广告 CTR{' '}
            <span className="font-mono-num font-semibold text-violet-600 dark:text-violet-400">
              {formatPct(agg.adCtr)}
            </span>
          </div>
        </GlassCard>

        <GlassCard glow="orange" hoverable className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-orange-500" />
              广告销售额 · Ad GMV
            </span>
            <span className="font-mono-num text-[11px] text-orange-600 dark:text-orange-400">
              占总 GMV {formatPct(paidGmvShare, 1)}
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            <AnimatedNumber
              value={agg.adGmvUsd}
              formatter={(v) => formatMoney(v, currency, rate, true)}
            />
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            广告订单 {formatInt(agg.adOrders)} 单（占总单 {formatPct(adOrderShare, 1)}）
          </div>
        </GlassCard>

        <GlassCard glow="emerald" hoverable className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
              广告投产比 · ROAS
            </span>
            <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
              目标 {targetRoas.toFixed(1)}x
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              <AnimatedNumber value={agg.roas} formatter={(v) => `${v.toFixed(2)}x`} />
            </span>
            {agg.roas >= targetRoas ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3 w-3" /> 达标
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-3 w-3" /> 低于目标
              </span>
            )}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            广告点击转化率 CVR{' '}
            <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
              {formatPct(agg.adCvr)}
            </span>
          </div>
        </GlassCard>

        <GlassCard glow="cyan" hoverable className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <Crosshair className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              ACOS / 全店 TACOS
            </span>
            <span className="font-mono-num text-[11px] text-amber-600 dark:text-amber-400">
              预警天数 {alertDaysCount} 天
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono-num">
            {formatPct(agg.acos, 1)}{' '}
            <span className="text-base font-semibold text-slate-500 dark:text-slate-400">
              / {formatPct(agg.tacos, 1)}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            自然流 GMV {formatMoney(agg.organicGmvUsd, currency, rate, true)}
          </div>
        </GlassCard>
      </div>

      {/* Dual Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <GlassCard className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Flame className="h-4 w-4 text-orange-500" />
                每日广告花费 vs ROAS 走势
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                虚线为店铺目标 ROAS ({targetRoas.toFixed(1)}x)，直观识别放量与低效日
              </p>
            </div>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dailySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactNumber(Number(v))}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}x`}
                />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <ReferenceLine
                  yAxisId="right"
                  y={targetRoas}
                  stroke="#10B981"
                  strokeDasharray="4 4"
                />
                <Bar
                  yAxisId="left"
                  dataKey="adSpend"
                  name={`广告花费 (${currency})`}
                  fill="#8B5CF6"
                  radius={[4, 4, 0, 0]}
                  barSize={14}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="roas"
                  name="ROAS (x)"
                  stroke="#FF6A00"
                  strokeWidth={2.5}
                  dot={{ r: 2.5, fill: '#FF6A00' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              自然流量 GMV vs 广告带动 GMV 结构
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              观察广告撬动自然搜索流量的健康比例
            </p>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradOrg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="gradPaid" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF6A00" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#FF6A00" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactNumber(Number(v))}
                />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <Area
                  type="monotone"
                  dataKey="organicGmv"
                  stackId="1"
                  name={`自然 GMV (${currency})`}
                  stroke="#06B6D4"
                  strokeWidth={2}
                  fill="url(#gradOrg)"
                />
                <Area
                  type="monotone"
                  dataKey="adGmv"
                  stackId="1"
                  name={`广告 GMV (${currency})`}
                  stroke="#FF6A00"
                  strokeWidth={2}
                  fill="url(#gradPaid)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>

      {/* Daily Ads Diagnostic Table */}
      <GlassCard className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              每日广告明细与健康度诊断
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              自动标记 ROAS 低于目标线 ({targetRoas.toFixed(1)}x) 的波动日期
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
                <th className="pb-2.5 font-semibold">日期</th>
                <th className="pb-2.5 text-right font-semibold">广告花费</th>
                <th className="pb-2.5 text-right font-semibold">广告曝光</th>
                <th className="pb-2.5 text-right font-semibold">广告 CTR</th>
                <th className="pb-2.5 text-right font-semibold">CPC</th>
                <th className="pb-2.5 text-right font-semibold">广告订单</th>
                <th className="pb-2.5 text-right font-semibold">广告 GMV</th>
                <th className="pb-2.5 text-right font-semibold">ROAS</th>
                <th className="pb-2.5 text-right font-semibold">ACOS / TACOS</th>
                <th className="pb-2.5 text-right font-semibold">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
              {[...dailySeries].reverse().map((row) => {
                const healthy = row.roas >= targetRoas;
                return (
                  <tr
                    key={row.date}
                    className="hover:bg-slate-100/70 dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-2.5 font-mono-num font-semibold text-slate-900 dark:text-white">
                      {row.date}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {formatMoney(row.raw.adSpendUsd, currency, rate)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-slate-500 dark:text-slate-400">
                      {formatCompactNumber(row.adImpressions)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {formatPct(row.adCtr)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {formatMoney(row.raw.cpcUsd, currency, rate)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {formatInt(row.adOrders)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                      {formatMoney(row.raw.adGmvUsd, currency, rate)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num font-bold">
                      <span className={healthy ? 'text-emerald-500' : 'text-amber-500'}>
                        {row.roas.toFixed(2)}x
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-slate-500 dark:text-slate-400">
                      {row.acos.toFixed(1)}% / {row.tacos.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          healthy
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {healthy ? '健康放量' : '需调优'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
}
