import {
  AlertTriangle,
  Award,
  Calculator,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flame,
  FlaskConical,
  Kanban,
  LayoutGrid,
  Loader2,
  Plus,
  Radar as RadarIcon,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import type {
  ApiIntegrationConfig,
  CurrencyCode,
  FulfillmentMode,
  ProductCandidate,
  ProductScores,
  SourcingStatus,
  Store,
} from '../types/temu';
import { formatInt, formatMoney } from '../utils/metrics';
import { copyToClipboard, downloadTextFile } from '../utils/markdown';
import {
  computeProductEconomics,
  computeWeightedScore,
  generateCandidateMarkdown,
  generateSourcingPoolMarkdown,
  getGradeFromScore,
  getGradeMeta,
  SOURCING_STATUS_META,
} from '../utils/sourcing';
import { analyzeProductWithAi } from '../utils/sourcingApi';
import { AnimatedNumber } from './ui/AnimatedNumber';
import { GlassCard } from './ui/GlassCard';
import { NumericInput } from './ui/NumericInput';

interface ProductLabViewProps {
  stores: Store[];
  candidates: ProductCandidate[];
  selectedStoreId: string;
  currency: CurrencyCode;
  rate: number;
  includeFrontmatter: boolean;
  focusMode?: boolean;
  apiConfig: ApiIntegrationConfig;
  onUpdateCandidate: (candidate: ProductCandidate) => void;
  onDeleteCandidate: (id: string) => void;
  onOpenAddModal: (tab: 'manual' | 'ai_extract' | 'api_fetch') => void;
  onOpenApiConfig: () => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

type InspectorTab = 'pricing' | 'radar' | 'ai';

const STATUS_FLOW: SourcingStatus[] = ['research', 'pricing', 'sampling', 'launched'];

export function ProductLabView({
  stores,
  candidates,
  selectedStoreId,
  currency,
  rate,
  includeFrontmatter,
  focusMode = false,
  apiConfig,
  onUpdateCandidate,
  onDeleteCandidate,
  onOpenAddModal,
  onOpenApiConfig,
  onNotify,
}: ProductLabViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<SourcingStatus | 'all'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [selectedId, setSelectedId] = useState<string>(candidates[0]?.id ?? '');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('pricing');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // AI analysis state
  const [extraReviewsText, setExtraReviewsText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const storesById = useMemo(
    () => Object.fromEntries(stores.map((s) => [s.id, s])),
    [stores]
  );

  // Filter candidates
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates
      .filter((c) => {
        if (selectedStoreId !== 'all' && c.targetStoreId !== selectedStoreId) return false;
        if (statusFilter !== 'all' && c.status !== statusFilter) return false;
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => computeWeightedScore(b.scores) - computeWeightedScore(a.scores));
  }, [candidates, selectedStoreId, statusFilter, search]);

  useEffect(() => {
    if (filtered.length > 0 && !filtered.some((c) => c.id === selectedId)) {
      setSelectedId(filtered[0].id);
    }
  }, [filtered, selectedId]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const activeCandidate = useMemo(
    () => candidates.find((c) => c.id === selectedId) ?? filtered[0] ?? null,
    [candidates, selectedId, filtered]
  );

  const activeEconomics = useMemo(
    () =>
      activeCandidate
        ? computeProductEconomics(activeCandidate.costModel, rate)
        : null,
    [activeCandidate, rate]
  );

  // Summary metrics & status counts
  const storePool = useMemo(
    () =>
      selectedStoreId === 'all'
        ? candidates
        : candidates.filter((c) => c.targetStoreId === selectedStoreId),
    [candidates, selectedStoreId]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<SourcingStatus, number> = {
      research: 0,
      pricing: 0,
      sampling: 0,
      launched: 0,
      dropped: 0,
    };
    for (const c of storePool) {
      counts[c.status] += 1;
    }
    return counts;
  }, [storePool]);

  const summaryStats = useMemo(() => {
    const activePool = storePool.filter((c) => c.status !== 'dropped');
    const highPotential = activePool.filter((c) => {
      const g = getGradeFromScore(computeWeightedScore(c.scores));
      return g === 'S' || g === 'A';
    });
    const avgMargin =
      activePool.length > 0
        ? activePool.reduce(
            (sum, c) => sum + computeProductEconomics(c.costModel, rate).marginPct,
            0
          ) / activePool.length
        : 0;
    const progressing = activePool.filter(
      (c) => c.status === 'sampling' || c.status === 'launched'
    ).length;

    return {
      total: storePool.length,
      activeCount: activePool.length,
      highPotential: highPotential.length,
      avgMargin,
      progressing,
    };
  }, [storePool, rate]);

  const hasAnyApi = Boolean(apiConfig.aiApiKey.trim() || apiConfig.dataApiUrl.trim());

  const handlePatchCandidate = (patch: Partial<ProductCandidate>) => {
    if (!activeCandidate) return;
    onUpdateCandidate({
      ...activeCandidate,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handlePatchCost = (patch: Partial<ProductCandidate['costModel']>) => {
    if (!activeCandidate) return;
    handlePatchCandidate({
      costModel: { ...activeCandidate.costModel, ...patch },
    });
  };

  const handlePatchScore = (key: keyof ProductScores, val: number) => {
    if (!activeCandidate) return;
    handlePatchCandidate({
      scores: { ...activeCandidate.scores, [key]: val },
    });
  };

  const handleRunAiAnalysis = async () => {
    if (!activeCandidate || !activeEconomics) return;
    setAnalyzing(true);
    try {
      const { analysis, suggestedScores } = await analyzeProductWithAi({
        config: apiConfig,
        candidate: activeCandidate,
        economics: activeEconomics,
        extraReviewsText,
      });
      onUpdateCandidate({
        ...activeCandidate,
        aiAnalysis: analysis,
        scores: suggestedScores
          ? {
              demand: suggestedScores.demand ?? activeCandidate.scores.demand,
              competition: suggestedScores.competition ?? activeCandidate.scores.competition,
              margin: suggestedScores.margin ?? activeCandidate.scores.margin,
              logistics: suggestedScores.logistics ?? activeCandidate.scores.logistics,
              compliance: suggestedScores.compliance ?? activeCandidate.scores.compliance,
            }
          : activeCandidate.scores,
        updatedAt: new Date().toISOString(),
      });
      onNotify('AI 选品评估完成，已同步更新洞察与五维评分', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI 分析失败', 'warning');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopyCandidateMd = async () => {
    if (!activeCandidate) return;
    const md = generateCandidateMarkdown({
      candidate: activeCandidate,
      stores,
      currency,
      rate,
      includeFrontmatter,
    });
    const ok = await copyToClipboard(md);
    if (ok) {
      setCopiedId(activeCandidate.id);
      onNotify('已复制单品选品报告 Markdown', 'success');
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const handleDownloadCandidateMd = () => {
    if (!activeCandidate) return;
    const md = generateCandidateMarkdown({
      candidate: activeCandidate,
      stores,
      currency,
      rate,
      includeFrontmatter,
    });
    const safeTitle = activeCandidate.title.slice(0, 24).replace(/[\\/:*?"<>|]/g, '_');
    downloadTextFile(`Temu选品_${safeTitle}.md`, md);
    onNotify('单品选品报告 .md 已下载', 'success');
  };

  const handleExportPoolMd = () => {
    const md = generateSourcingPoolMarkdown({
      candidates: filtered,
      stores,
      currency,
      rate,
    });
    downloadTextFile(`Temu选品池汇总_${new Date().toISOString().slice(0, 10)}.md`, md);
    onNotify('选品池汇总报告 .md 已下载', 'success');
  };

  const radarData = activeCandidate
    ? [
        { dim: '需求度', val: activeCandidate.scores.demand, full: 10 },
        { dim: '蓝海度', val: activeCandidate.scores.competition, full: 10 },
        { dim: '利润率', val: activeCandidate.scores.margin, full: 10 },
        { dim: '物流友好', val: activeCandidate.scores.logistics, full: 10 },
        { dim: '合规安全', val: activeCandidate.scores.compliance, full: 10 },
      ]
    : [];

  const activeScore = activeCandidate ? computeWeightedScore(activeCandidate.scores) : 0;
  const activeGrade = getGradeFromScore(activeScore);
  const activeGradeMeta = getGradeMeta(activeGrade);

  const inputCls =
    'mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-2.5 py-1.5 font-mono-num text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none';

  return (
    <div className="space-y-5">
      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GlassCard glow="orange" hoverable className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-orange-500" />
              选品候选池总数
            </span>
            <span className="font-mono-num text-[11px]">在研 {summaryStats.activeCount}</span>
          </div>
          <div className="mt-2.5 text-2xl font-extrabold text-slate-900 dark:text-white">
            <AnimatedNumber value={summaryStats.total} formatter={(v) => `${Math.round(v)} 款`} />
          </div>
        </GlassCard>

        <GlassCard glow="emerald" hoverable className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-500" />
              S / A 级高潜选品
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-500">评分 ≥ 70</span>
          </div>
          <div className="mt-2.5 text-2xl font-extrabold text-slate-900 dark:text-white">
            <AnimatedNumber
              value={summaryStats.highPotential}
              formatter={(v) => `${Math.round(v)} 款`}
            />
          </div>
        </GlassCard>

        <GlassCard glow="cyan" hoverable className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-cyan-500" />
              在研平均预期净利率
            </span>
            <span className="text-[11px] text-cyan-600 dark:text-cyan-500">扣广告/售后</span>
          </div>
          <div className="mt-2.5 text-2xl font-extrabold text-slate-900 dark:text-white">
            <AnimatedNumber
              value={summaryStats.avgMargin}
              formatter={(v) => `${v.toFixed(1)}%`}
            />
          </div>
        </GlassCard>

        <GlassCard glow="violet" hoverable className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-violet-500 dark:text-violet-400" />
              拿样质检 / 已上架
            </span>
            <span className="text-[11px] text-violet-600 dark:text-violet-400">推进中核心款</span>
          </div>
          <div className="mt-2.5 text-2xl font-extrabold text-slate-900 dark:text-white">
            <AnimatedNumber
              value={summaryStats.progressing}
              formatter={(v) => `${Math.round(v)} 款`}
            />
          </div>
        </GlassCard>
      </div>

      {/* Action & Filter Toolbar */}
      <GlassCard className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="sourcing-search-input"
                type="text"
                placeholder="搜索商品名、类目、标签..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-60 rounded-xl border border-slate-200 dark:border-white/10 bg-white/85 dark:bg-white/5 pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  title="清空搜索"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-white/5 px-1.5 py-0.5 font-mono-num text-[10px] text-slate-500 dark:text-slate-400">
                  /
                </kbd>
              )}
            </div>

            <div className="flex items-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                卡片明细
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                  viewMode === 'kanban'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Kanban className="h-3.5 w-3.5" />
                流程看板
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenApiConfig}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-orange-500/40 cursor-pointer"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  hasAnyApi ? 'bg-emerald-400' : 'bg-slate-400'
                }`}
              />
              <Settings2 className="h-3.5 w-3.5 text-cyan-500" />
              <span>API 接口配置</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAddModal('ai_extract')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/35 bg-orange-500/10 px-3 py-1.5 text-xs font-semibold text-orange-600 dark:text-orange-300 hover:bg-orange-500/20 cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>AI / API 录品</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAddModal('manual')}
              className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-orange-500/20 hover:brightness-110 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新建选品</span>
            </button>

            <button
              type="button"
              onClick={handleExportPoolMd}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-cyan-500" />
              <span>导出汇总报告</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/60 dark:border-white/[0.06] pt-2.5 text-xs">
          <span className="mr-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            推进阶段
          </span>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`rounded-lg px-2.5 py-1 font-medium transition-all cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-white text-slate-900 border border-orange-500/40 shadow-xs dark:bg-white/15 dark:text-white dark:border-orange-400/40'
                : 'bg-slate-100/80 text-slate-600 hover:text-slate-900 dark:bg-white/5 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            全部 ({storePool.length})
          </button>
          {(Object.keys(SOURCING_STATUS_META) as SourcingStatus[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-2.5 py-1 font-medium transition-all cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-slate-900 border border-orange-500/40 shadow-xs dark:bg-white/15 dark:text-white dark:border-orange-400/40'
                  : 'bg-slate-100/80 text-slate-600 hover:text-slate-900 dark:bg-white/5 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {SOURCING_STATUS_META[st].label} ({statusCounts[st]})
            </button>
          ))}
        </div>
      </GlassCard>

      {/* Kanban View */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_FLOW.map((stage) => {
            const items = filtered.filter((c) => c.status === stage);
            const meta = SOURCING_STATUS_META[stage];
            return (
              <GlassCard key={stage} className="p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: meta.dotColor }}
                    />
                    <span>{meta.label}</span>
                  </div>
                  <span className="rounded-full bg-slate-200/70 dark:bg-white/10 px-2 py-0.5 font-mono-num text-[11px] font-semibold">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-2.5 min-h-[160px]">
                  {items.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/10 p-5 text-center text-[11px] text-slate-400">
                      暂无该阶段选品
                    </div>
                  ) : (
                    items.map((item) => {
                      const econ = computeProductEconomics(item.costModel, rate);
                      const score = computeWeightedScore(item.scores);
                      const grade = getGradeFromScore(score);
                      const gMeta = getGradeMeta(grade);
                      const nextIdx = STATUS_FLOW.indexOf(item.status) + 1;
                      const nextStatus = nextIdx < STATUS_FLOW.length ? STATUS_FLOW[nextIdx] : null;
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            setSelectedId(item.id);
                            setViewMode('list');
                          }}
                          className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] p-3 hover:border-orange-500/40 transition-all cursor-pointer space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className={`rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${gMeta.cls}`}>
                              {grade} · {score}
                            </span>
                            <span className="text-[10px] text-slate-400">{item.category}</span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                            {item.title}
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono-num">
                            <span className="text-emerald-500 font-bold">
                              净利 {formatMoney(econ.netProfitUsd, currency, rate)} ({econ.marginPct.toFixed(0)}%)
                            </span>
                            <span className="text-slate-400">ROAS {econ.breakEvenRoas.toFixed(1)}x</span>
                          </div>
                          {nextStatus && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateCandidate({
                                  ...item,
                                  status: nextStatus,
                                  updatedAt: new Date().toISOString(),
                                });
                                onNotify(
                                  `已推进至「${SOURCING_STATUS_META[nextStatus].label}」`,
                                  'success'
                                );
                              }}
                              className="w-full rounded-lg border border-slate-200/80 dark:border-white/10 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-orange-500/40 hover:text-orange-500 cursor-pointer"
                            >
                              推进 → {SOURCING_STATUS_META[nextStatus].label}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* List + Right Inspector View */}
      {viewMode === 'list' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Candidate Cards (7 cols) */}
          <div className="space-y-3 lg:col-span-7">
            {filtered.length === 0 ? (
              <GlassCard className="p-10 text-center">
                <FlaskConical className="mx-auto h-10 w-10 text-orange-500/70" />
                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  暂无匹配的候选选品
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  点击「新建选品」或使用「AI / API 智选」快速建立你的 Temu 选品库。
                </p>
              </GlassCard>
            ) : (
              filtered.map((item) => {
                const isSelected = activeCandidate?.id === item.id;
                const econ = computeProductEconomics(item.costModel, rate);
                const score = computeWeightedScore(item.scores);
                const grade = getGradeFromScore(score);
                const gMeta = getGradeMeta(grade);
                const stMeta = SOURCING_STATUS_META[item.status];
                const store = storesById[item.targetStoreId];
                const confirming = confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`glass-panel rounded-2xl p-4 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-orange-500/60 ring-1 ring-orange-500/30 bg-orange-500/[0.04]'
                        : 'hover:border-orange-500/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-lg px-2 py-0.5 font-mono-num text-[11px] font-bold ${gMeta.cls}`}>
                          {gMeta.label} ({score})
                        </span>
                        <span className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${stMeta.badgeCls}`}>
                          {stMeta.label}
                        </span>
                        <span className="rounded-lg bg-slate-200/70 dark:bg-white/10 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          {item.costModel.fulfillmentMode === 'fully_managed' ? '全托管' : '半托管'}
                        </span>
                        {store && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: store.color }}
                            />
                            {store.name}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {item.sourceUrl && (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title="打开参考链接"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-500/15 hover:text-cyan-500"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirming) {
                              onDeleteCandidate(item.id);
                              setConfirmDeleteId(null);
                            } else {
                              setConfirmDeleteId(item.id);
                            }
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                            confirming
                              ? 'bg-rose-500 text-white'
                              : 'text-slate-400 hover:bg-rose-500/15 hover:text-rose-500'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {confirming && <span>确认删除?</span>}
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h4>
                      <span className="text-xs text-slate-500 dark:text-slate-400">{item.category}</span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-xs">
                      <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">售价/结算</div>
                        <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                          {formatMoney(econ.effectiveRevenueUsd, currency, rate)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">单件净毛利</div>
                        <div
                          className={`font-mono-num font-bold ${
                            econ.netProfitUsd > 0 ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {formatMoney(econ.netProfitUsd, currency, rate)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">净毛利率</div>
                        <div
                          className={`font-mono-num font-bold ${
                            econ.marginPct >= 20
                              ? 'text-emerald-500'
                              : econ.marginPct >= 10
                                ? 'text-amber-500'
                                : 'text-rose-500'
                          }`}
                        >
                          {econ.marginPct.toFixed(1)}%
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">保本 ROAS</div>
                        <div className="font-mono-num font-bold text-cyan-500">
                          {econ.breakEvenRoas.toFixed(2)}x
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">月销 / 评论</div>
                        <div className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                          {formatInt(item.estMonthlySales)} / {formatInt(item.reviewCount)}
                        </div>
                      </div>
                    </div>

                    {item.tags.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {item.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-md bg-slate-200/60 dark:bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-300"
                          >
                            #{t}
                          </span>
                        ))}
                        {item.aiAnalysis && (
                          <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-orange-500">
                            <Sparkles className="h-3 w-3" /> 含 AI 报告
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Right Inspector Panel (5 cols) */}
          <div className="lg:col-span-5">
            {activeCandidate && activeEconomics ? (
              <GlassCard
                glow="cyan"
                className={`sticky ${focusMode ? 'top-16' : 'top-28'} p-5 space-y-4`}
              >
                {/* Header */}
                <div className="space-y-2.5 border-b border-slate-200/70 dark:border-white/10 pb-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`rounded-lg px-2 py-0.5 font-mono-num text-[11px] font-bold ${activeGradeMeta.cls}`}>
                          {activeGradeMeta.label} ({activeScore})
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{activeCandidate.category}</span>
                      </div>
                      <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {activeCandidate.title}
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <select
                        value={activeCandidate.status}
                        onChange={(e) =>
                          handlePatchCandidate({ status: e.target.value as SourcingStatus })
                        }
                        className="rounded-lg border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-white"
                      >
                        {(Object.keys(SOURCING_STATUS_META) as SourcingStatus[]).map((st) => (
                          <option key={st} value={st} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                            阶段：{SOURCING_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={activeCandidate.targetStoreId}
                        onChange={(e) =>
                          handlePatchCandidate({ targetStoreId: e.target.value })
                        }
                        className="rounded-lg border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200"
                      >
                        {stores.map((s) => (
                          <option key={s.id} value={s.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyCandidateMd}
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-600 dark:text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
                      >
                        {copiedId === activeCandidate.id ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedId === activeCandidate.id ? '已复制' : '复制报告'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCandidateMd}
                        className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-cyan-600 cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>下载 .md</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inspector Tabs */}
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100/80 dark:bg-white/5 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setInspectorTab('pricing')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition-all cursor-pointer ${
                      inspectorTab === 'pricing'
                        ? 'bg-orange-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    利润核价
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('radar')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition-all cursor-pointer ${
                      inspectorTab === 'radar'
                        ? 'bg-orange-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <RadarIcon className="h-3.5 w-3.5" />
                    五维雷达
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('ai')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition-all cursor-pointer ${
                      inspectorTab === 'ai'
                        ? 'bg-orange-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    AI 评估
                  </button>
                </div>

                {/* Inspector Tab 1: Profit Simulator */}
                {inspectorTab === 'pricing' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Temu 核价模式
                      </span>
                      <div className="flex rounded-lg bg-slate-100 dark:bg-white/5 p-0.5">
                        {(
                          [
                            { id: 'semi_managed', label: '半托管核价' },
                            { id: 'fully_managed', label: '全托管供货' },
                          ] as Array<{ id: FulfillmentMode; label: string }>
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              handlePatchCost({
                                fulfillmentMode: m.id,
                                shippingCostPerKgCny: m.id === 'fully_managed' ? 8 : 22,
                                platformFeePct: m.id === 'fully_managed' ? 0 : 4,
                                lastMileUsd: m.id === 'fully_managed' ? 0 : 4.8,
                              })
                            }
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                              activeCandidate.costModel.fulfillmentMode === m.id
                                ? 'bg-cyan-500 text-white'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div key={activeCandidate.id} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 text-xs">
                      {activeCandidate.costModel.fulfillmentMode === 'fully_managed' ? (
                        <div>
                          <label className="text-[11px] text-slate-500 dark:text-slate-400">供货结算价 (CNY)</label>
                          <NumericInput
                            step="0.5"
                            min={0}
                            value={activeCandidate.costModel.supplyPriceCny}
                            onChangeValue={(val) => handlePatchCost({ supplyPriceCny: val })}
                            className={inputCls}
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="text-[11px] text-slate-500 dark:text-slate-400">前台售价 (USD)</label>
                          <NumericInput
                            step="0.1"
                            min={0}
                            value={activeCandidate.costModel.sellingPriceUsd}
                            onChangeValue={(val) => handlePatchCost({ sellingPriceUsd: val })}
                            className={inputCls}
                          />
                        </div>
                      )}

                      <div>
                        <label className="text-[11px] text-slate-500 dark:text-slate-400">采购成本 (CNY)</label>
                        <NumericInput
                          step="0.5"
                          min={0}
                          value={activeCandidate.costModel.costCny}
                          onChangeValue={(val) => handlePatchCost({ costCny: val })}
                          className={inputCls}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-500 dark:text-slate-400">单件重量 (g)</label>
                        <NumericInput
                          step="10"
                          min={0}
                          value={activeCandidate.costModel.weightGrams}
                          onChangeValue={(val) => handlePatchCost({ weightGrams: val })}
                          className={inputCls}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-500 dark:text-slate-400">头程/集运 (¥/kg)</label>
                        <NumericInput
                          step="1"
                          min={0}
                          value={activeCandidate.costModel.shippingCostPerKgCny}
                          onChangeValue={(val) => handlePatchCost({ shippingCostPerKgCny: val })}
                          className={inputCls}
                        />
                      </div>

                      {activeCandidate.costModel.fulfillmentMode === 'semi_managed' && (
                        <>
                          <div>
                            <label className="text-[11px] text-slate-500 dark:text-slate-400">尾程派送 (USD)</label>
                            <NumericInput
                              step="0.1"
                              min={0}
                              value={activeCandidate.costModel.lastMileUsd}
                              onChangeValue={(val) => handlePatchCost({ lastMileUsd: val })}
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-slate-500 dark:text-slate-400">平台扣点 (%)</label>
                            <NumericInput
                              step="0.5"
                              min={0}
                              value={activeCandidate.costModel.platformFeePct}
                              onChangeValue={(val) => handlePatchCost({ platformFeePct: val })}
                              className={inputCls}
                            />
                          </div>
                        </>
                      )}

                      <div>
                        <label className="text-[11px] text-slate-500 dark:text-slate-400">退货损耗 (%)</label>
                        <NumericInput
                          step="0.5"
                          min={0}
                          value={activeCandidate.costModel.refundRatePct}
                          onChangeValue={(val) => handlePatchCost({ refundRatePct: val })}
                          className={inputCls}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-500 dark:text-slate-400">广告 TACOS (%)</label>
                        <NumericInput
                          step="1"
                          min={0}
                          value={activeCandidate.costModel.targetTacosPct}
                          onChangeValue={(val) => handlePatchCost({ targetTacosPct: val })}
                          className={inputCls}
                        />
                      </div>
                    </div>

                    {/* Live Profit Output Box */}
                    <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.03] p-3.5 space-y-3">
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="text-slate-400">单件预期净毛利</div>
                          <div
                            className={`mt-0.5 font-mono-num text-lg font-extrabold ${
                              activeEconomics.netProfitUsd > 0 ? 'text-emerald-500' : 'text-rose-500'
                            }`}
                          >
                            {formatMoney(activeEconomics.netProfitUsd, currency, rate)}
                            <span className="ml-1.5 text-[11px] font-medium text-slate-400">
                              (¥{activeEconomics.netProfitCny.toFixed(1)})
                            </span>
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">净毛利率 / 资金 ROI</div>
                          <div className="mt-0.5 font-mono-num text-lg font-extrabold text-slate-900 dark:text-white">
                            {activeEconomics.marginPct.toFixed(1)}%{' '}
                            <span className="text-xs font-semibold text-cyan-500">
                              / {activeEconomics.roiPct.toFixed(0)}%
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-200/60 dark:border-white/10 pt-2.5 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          广告保本 ROAS（低于此线亏损）
                        </span>
                        <span className="font-mono-num font-bold text-orange-500">
                          {activeEconomics.breakEvenRoas.toFixed(2)}x
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Inspector Tab 2: 5D Radar */}
                {inspectorTab === 'radar' && (
                  <div className="space-y-3">
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart data={radarData} outerRadius="72%">
                          <PolarGrid stroke="rgba(148,163,184,0.22)" />
                          <PolarAngleAxis
                            dataKey="dim"
                            tick={{ fontSize: 11, fill: '#94a3b8' }}
                          />
                          <PolarRadiusAxis
                            domain={[0, 10]}
                            tick={false}
                            axisLine={false}
                          />
                          <Radar
                            name="选品评分"
                            dataKey="val"
                            stroke="#FF6A00"
                            fill="#FF6A00"
                            fillOpacity={0.32}
                            strokeWidth={2}
                          />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      {(
                        [
                          { key: 'demand', label: '市场需求度 (22%)' },
                          { key: 'competition', label: '蓝海低竞争度 (22%)' },
                          { key: 'margin', label: '利润空间 (26%)' },
                          { key: 'logistics', label: '物流友好度 (15%)' },
                          { key: 'compliance', label: '合规低风险 (15%)' },
                        ] as Array<{ key: keyof ProductScores; label: string }>
                      ).map((item) => (
                        <div key={item.key} className="flex items-center gap-3">
                          <span className="w-32 shrink-0 text-slate-600 dark:text-slate-300">
                            {item.label}
                          </span>
                          <input
                            type="range"
                            min={1}
                            max={10}
                            value={activeCandidate.scores[item.key]}
                            onChange={(e) => handlePatchScore(item.key, Number(e.target.value))}
                            className="flex-1 accent-orange-500 cursor-pointer"
                          />
                          <span className="w-6 text-right font-mono-num font-bold text-orange-500">
                            {activeCandidate.scores[item.key]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Inspector Tab 3: AI Analysis & Notes */}
                {inspectorTab === 'ai' && (
                  <div className="space-y-3.5 text-xs">
                    <div className="space-y-2">
                      <label className="block font-semibold text-slate-600 dark:text-slate-300">
                        可选：粘贴竞品差评或卖点文本辅助 AI 深度分析
                      </label>
                      <textarea
                        rows={2}
                        placeholder="粘贴亚马逊/Temu 竞品 1-3 星差评，AI 将更精准定位微创新方向..."
                        value={extraReviewsText}
                        onChange={(e) => setExtraReviewsText(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-2">
                        {!apiConfig.aiApiKey.trim() ? (
                          <button
                            type="button"
                            onClick={onOpenApiConfig}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-500 hover:underline cursor-pointer"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            尚未配置 AI API Key，点击配置
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            模型：{apiConfig.aiModel}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={handleRunAiAnalysis}
                          disabled={analyzing}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-1.5 font-semibold text-white shadow-md shadow-orange-500/20 hover:brightness-110 disabled:opacity-50 cursor-pointer"
                        >
                          {analyzing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>{analyzing ? 'AI 评估中...' : 'AI 深度评估 & 打分'}</span>
                        </button>
                      </div>
                    </div>

                    {activeCandidate.aiAnalysis ? (
                      <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                        <div className="rounded-xl border border-orange-500/25 bg-orange-500/[0.06] p-3">
                          <div className="font-bold text-orange-500">💡 综合结论</div>
                          <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line">
                            {activeCandidate.aiAnalysis.summary}
                          </p>
                        </div>
                        {activeCandidate.aiAnalysis.painPoints && (
                          <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                            <div className="font-bold text-cyan-500">🩹 竞品差评痛点</div>
                            <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                              {activeCandidate.aiAnalysis.painPoints}
                            </p>
                          </div>
                        )}
                        {activeCandidate.aiAnalysis.risks && (
                          <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                            <div className="font-bold text-amber-500">🛡️ 合规与侵权风险</div>
                            <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                              {activeCandidate.aiAnalysis.risks}
                            </p>
                          </div>
                        )}
                        {activeCandidate.aiAnalysis.differentiation && (
                          <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                            <div className="font-bold text-emerald-500">✨ 差异化切入建议</div>
                            <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                              {activeCandidate.aiAnalysis.differentiation}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/10 p-4 text-center text-slate-400">
                        暂无 AI 评估报告，配置 API 后点击右上角「AI 深度评估 & 打分」自动生成。
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300">
                        人工跟进备注 / 供应商报价记录
                      </label>
                      <textarea
                        rows={3}
                        placeholder="记录 1688 供应商报价、MOQ 起订量、拿样测试反馈..."
                        value={activeCandidate.notes}
                        onChange={(e) => handlePatchCandidate({ notes: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </GlassCard>
            ) : (
              <GlassCard className="p-8 text-center text-xs text-slate-400">
                在左侧选择一款候选商品，即可在此处进行利润核价、五维评分雷达调整与 AI 评估。
              </GlassCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
