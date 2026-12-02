import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  Plus,
  Save,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CurrencyCode,
  DailyMetricRecord,
  DailyReview,
  ReviewMood,
  Store,
} from '../types/temu';
import {
  aggregateRecords,
  computeDeltaPct,
  formatCompactNumber,
  formatInt,
  formatMoney,
  formatPct,
  getTodayStr,
  shiftDateStr,
} from '../utils/metrics';
import {
  copyToClipboard,
  downloadTextFile,
  generateDailyMarkdown,
  generatePeriodMarkdown,
  MOOD_META,
} from '../utils/markdown';
import { GlassCard } from './ui/GlassCard';

interface ReviewExportViewProps {
  stores: Store[];
  records: DailyMetricRecord[];
  reviews: DailyReview[];
  initialDate?: string;
  initialStoreId?: string;
  currency: CurrencyCode;
  rate: number;
  includeFrontmatter: boolean;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onToggleFrontmatter: () => void;
  onSaveReview: (review: DailyReview) => void;
  onDeleteReview: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

const WEEKDAY_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];

function AutoGrowTextarea({
  value,
  onChange,
  minRows = 3,
  placeholder,
  layoutKey,
  className = '',
}: {
  value: string;
  onChange: (val: string) => void;
  minRows?: number;
  placeholder?: string;
  layoutKey?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value, layoutKey]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`resize-none overflow-hidden ${className}`}
    />
  );
}

const PRESET_TAGS = [
  '主图优化',
  '加预算',
  '控ACOS',
  '调价',
  '上新测款',
  '活动报名',
  '断货预警',
  '关键词优化',
];

export function ReviewExportView({
  stores,
  records,
  reviews,
  initialDate,
  initialStoreId,
  currency,
  rate,
  includeFrontmatter,
  focusMode,
  onToggleFocusMode,
  onToggleFrontmatter,
  onSaveReview,
  onDeleteReview,
  onNotify,
}: ReviewExportViewProps) {
  const todayStr = getTodayStr();
  const latestRecordDate = useMemo(() => {
    if (records.length === 0) return todayStr;
    return records.reduce((max, r) => (r.date > max ? r.date : max), records[0].date);
  }, [records, todayStr]);

  const stripAnchorDate = todayStr > latestRecordDate ? todayStr : latestRecordDate;

  const [date, setDate] = useState(initialDate || latestRecordDate);
  const [storeId, setStoreId] = useState(initialStoreId || 'all');

  useEffect(() => {
    if (initialDate) setDate(initialDate);
  }, [initialDate]);

  useEffect(() => {
    if (initialStoreId) setStoreId(initialStoreId);
  }, [initialStoreId]);

  // Editor state
  const existingReview = useMemo(
    () => reviews.find((rv) => rv.date === date && rv.storeId === storeId),
    [reviews, date, storeId]
  );

  const [mood, setMood] = useState<ReviewMood>('steady');
  const [tags, setTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');
  const [summary, setSummary] = useState('');
  const [keyActions, setKeyActions] = useState('');
  const [anomalyDiagnosis, setAnomalyDiagnosis] = useState('');
  const [tomorrowPlan, setTomorrowPlan] = useState('');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [confirmDeleteReview, setConfirmDeleteReview] = useState(false);

  const loadedContextRef = useRef<string>('');
  const loadedHasReviewRef = useRef<boolean>(false);
  const selfSavedAtRef = useRef<string>('');

  useEffect(() => {
    const contextKey = `${date}__${storeId}`;
    const isContextChanged = loadedContextRef.current !== contextKey;
    const isSelfSave =
      Boolean(existingReview) && existingReview?.updatedAt === selfSavedAtRef.current;
    const hasReview = Boolean(existingReview);

    if (!isContextChanged && isSelfSave) {
      loadedHasReviewRef.current = hasReview;
      return;
    }
    if (!isContextChanged && hasReview === loadedHasReviewRef.current) {
      return;
    }

    loadedContextRef.current = contextKey;
    loadedHasReviewRef.current = hasReview;
    setConfirmDeleteReview(false);
    setLastSavedTime(null);
    if (existingReview) {
      setMood(existingReview.mood);
      setTags(existingReview.tags);
      setSummary(existingReview.summary);
      setKeyActions(existingReview.keyActions);
      setAnomalyDiagnosis(existingReview.anomalyDiagnosis);
      setTomorrowPlan(existingReview.tomorrowPlan);
    } else {
      setMood('steady');
      setTags([]);
      setSummary('');
      setKeyActions('');
      setAnomalyDiagnosis('');
      setTomorrowPlan('');
    }
  }, [existingReview, date, storeId]);

  useEffect(() => {
    if (!confirmDeleteReview) return;
    const timer = window.setTimeout(() => setConfirmDeleteReview(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteReview]);

  // Markdown export mode
  const [exportMode, setExportMode] = useState<'daily' | 'period'>('daily');
  const [periodStart, setPeriodStart] = useState(shiftDateStr(latestRecordDate, -6));
  const [periodEnd, setPeriodEnd] = useState(latestRecordDate);
  const [copied, setCopied] = useState(false);

  const storesById = useMemo(
    () => Object.fromEntries(stores.map((s) => [s.id, s])),
    [stores]
  );

  // Day snapshot & DoD comparison
  const snapshot = useMemo(() => {
    const match = (targetDate: string) =>
      records.filter(
        (r) => r.date === targetDate && (storeId === 'all' || r.storeId === storeId)
      );
    const currRecs = match(date);
    const prevDate = shiftDateStr(date, -1);
    const prevRecs = match(prevDate);
    return {
      hasData: currRecs.length > 0,
      hasPrev: prevRecs.length > 0,
      prevDate,
      curr: aggregateRecords(currRecs, storesById),
      prev: aggregateRecords(prevRecs, storesById),
    };
  }, [records, date, storeId, storesById]);

  // Recent 14 days quick calendar strip aligned Mon-Sun
  const { recentStrip, leadingEmptyDays } = useMemo(() => {
    const list: Array<{ d: string; hasData: boolean; hasReview: boolean }> = [];
    for (let i = -13; i <= 0; i++) {
      const d = shiftDateStr(stripAnchorDate, i);
      const hasData = records.some(
        (r) => r.date === d && (storeId === 'all' || r.storeId === storeId)
      );
      const hasReview = reviews.some(
        (rv) => rv.date === d && rv.storeId === storeId
      );
      list.push({ d, hasData, hasReview });
    }
    const firstDow = new Date(list[0].d + 'T00:00:00Z').getUTCDay(); // 0=Sun..6=Sat
    const leading = (firstDow + 6) % 7; // Mon=0..Sun=6
    return { recentStrip: list, leadingEmptyDays: leading };
  }, [stripAnchorDate, records, reviews, storeId]);

  const draftReview: DailyReview = useMemo(
    () => ({
      id: `${date}__${storeId}`,
      date,
      storeId,
      mood,
      tags,
      summary,
      keyActions,
      anomalyDiagnosis,
      tomorrowPlan,
      updatedAt: new Date().toISOString(),
    }),
    [date, storeId, mood, tags, summary, keyActions, anomalyDiagnosis, tomorrowPlan]
  );

  const isDirty = useMemo(() => {
    const currSig = JSON.stringify({
      mood,
      tags,
      summary,
      keyActions,
      anomalyDiagnosis,
      tomorrowPlan,
    });
    const baseSig = existingReview
      ? JSON.stringify({
          mood: existingReview.mood,
          tags: existingReview.tags,
          summary: existingReview.summary,
          keyActions: existingReview.keyActions,
          anomalyDiagnosis: existingReview.anomalyDiagnosis,
          tomorrowPlan: existingReview.tomorrowPlan,
        })
      : JSON.stringify({
          mood: 'steady',
          tags: [],
          summary: '',
          keyActions: '',
          anomalyDiagnosis: '',
          tomorrowPlan: '',
        });
    return currSig !== baseSig;
  }, [mood, tags, summary, keyActions, anomalyDiagnosis, tomorrowPlan, existingReview]);

  const hasContent = useMemo(
    () =>
      Boolean(
        summary.trim() ||
          keyActions.trim() ||
          anomalyDiagnosis.trim() ||
          tomorrowPlan.trim() ||
          tags.length > 0 ||
          mood !== 'steady'
      ),
    [summary, keyActions, anomalyDiagnosis, tomorrowPlan, tags, mood]
  );

  const shouldPersist = isDirty && (hasContent || Boolean(existingReview));

  const saveDraft = useCallback(
    (reviewToSave: DailyReview, silent: boolean) => {
      const stamp = new Date().toISOString();
      const finalized: DailyReview = { ...reviewToSave, updatedAt: stamp };
      selfSavedAtRef.current = stamp;
      onSaveReview(finalized);
      setLastSavedTime(
        new Date().toLocaleTimeString('zh-CN', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      if (!silent) {
        onNotify(`已保存 ${finalized.date} 的每日复盘`, 'success');
      }
    },
    [onSaveReview, onNotify]
  );

  const latestFlushRef = useRef<{ shouldPersist: boolean; draft: DailyReview }>({
    shouldPersist: false,
    draft: draftReview,
  });
  latestFlushRef.current = { shouldPersist, draft: draftReview };

  const flushIfNeeded = useCallback(() => {
    const { shouldPersist: pending, draft } = latestFlushRef.current;
    if (pending) {
      saveDraft(draft, true);
    }
  }, [saveDraft]);

  // Debounced auto-save after 1.2s of inactivity
  useEffect(() => {
    if (!shouldPersist) return;
    const timer = window.setTimeout(() => {
      saveDraft(draftReview, true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [shouldPersist, draftReview, saveDraft]);

  // Flush pending changes when switching tabs (unmount) & guard browser unload
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (latestFlushRef.current.shouldPersist) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      flushIfNeeded();
    };
  }, [flushIfNeeded]);

  const handleSelectDate = useCallback(
    (nextDate: string) => {
      if (!nextDate || nextDate === date) return;
      flushIfNeeded();
      setDate(nextDate);
    },
    [date, flushIfNeeded]
  );

  // Ctrl/Cmd+S to save immediately; [ / ] to step previous/next day
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveDraft(latestFlushRef.current.draft, false);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('.glass-modal')) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;
      if (e.key === '[') {
        e.preventDefault();
        handleSelectDate(shiftDateStr(date, -1));
      } else if (e.key === ']') {
        e.preventDefault();
        handleSelectDate(shiftDateStr(date, 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [date, handleSelectDate, saveDraft]);

  const handleSelectStore = (nextStoreId: string) => {
    if (nextStoreId === storeId) return;
    flushIfNeeded();
    setStoreId(nextStoreId);
  };

  const markdownOutput = useMemo(() => {
    if (exportMode === 'daily') {
      const hasAnyText =
        summary.trim() || keyActions.trim() || anomalyDiagnosis.trim() || tomorrowPlan.trim() || tags.length > 0;
      return generateDailyMarkdown({
        date,
        storeId,
        stores,
        records,
        review: hasAnyText || existingReview ? draftReview : undefined,
        currency,
        rate,
        includeFrontmatter,
      });
    }
    return generatePeriodMarkdown({
      startDate: periodStart,
      endDate: periodEnd,
      storeId,
      stores,
      records,
      reviews,
      currency,
      rate,
      includeFrontmatter,
    });
  }, [
    exportMode,
    date,
    storeId,
    stores,
    records,
    reviews,
    draftReview,
    existingReview,
    summary,
    keyActions,
    anomalyDiagnosis,
    tomorrowPlan,
    tags,
    currency,
    rate,
    includeFrontmatter,
    periodStart,
    periodEnd,
  ]);

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomTag = () => {
    const t = customTag.trim().replace(/^#/, '');
    if (!t) return;
    if (!tags.includes(t)) setTags((prev) => [...prev, t]);
    setCustomTag('');
  };

  const handleSave = () => {
    saveDraft(draftReview, false);
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(markdownOutput);
    if (ok) {
      setCopied(true);
      onNotify('Markdown 已复制到剪贴板', 'success');
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    const storeSlug =
      storeId === 'all' ? '全店汇总' : (storesById[storeId]?.name ?? storeId);
    const filename =
      exportMode === 'daily'
        ? `Temu复盘_${date}_${storeSlug}.md`
        : `Temu周期报告_${periodStart}_至_${periodEnd}_${storeSlug}.md`;
    downloadTextFile(filename, markdownOutput);
    onNotify(`已下载 ${filename}`, 'success');
  };

  const applyPeriodQuick = (days: number | 'month') => {
    if (days === 'month') {
      setPeriodStart(`${latestRecordDate.slice(0, 7)}-01`);
      setPeriodEnd(latestRecordDate);
    } else {
      setPeriodStart(shiftDateStr(latestRecordDate, -(days - 1)));
      setPeriodEnd(latestRecordDate);
    }
  };

  const deltaStr = (curr: number, prev: number) => {
    if (!snapshot.hasPrev) return '-';
    const pct = computeDeltaPct(curr, prev);
    if (pct === null) return '-';
    return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
  };

  return (
    <div className={`grid grid-cols-1 gap-5 ${focusMode ? 'lg:grid-cols-12' : 'xl:grid-cols-12'}`}>
      {/* Left Column: Selector & Snapshot */}
      <div className={`space-y-4 ${focusMode ? 'lg:col-span-4' : 'xl:col-span-3'}`}>
        <GlassCard glow="orange" className="p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Calendar className="h-4 w-4 text-orange-500" />
              <span>复盘日期与店铺</span>
            </div>
            {date !== todayStr && (
              <button
                type="button"
                onClick={() => handleSelectDate(todayStr)}
                className="rounded-md bg-orange-500/12 px-2 py-0.5 text-[11px] font-semibold text-orange-600 dark:text-orange-300 hover:bg-orange-500/20 cursor-pointer"
              >
                回到今天
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                选择日期（快捷键 [ / ]）
              </label>
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectDate(shiftDateStr(date, -1))}
                  title="前一天 (快捷键 [)"
                  className="rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] p-2 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 hover:text-orange-500 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => handleSelectDate(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-2.5 py-2 font-mono-num text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => handleSelectDate(shiftDateStr(date, 1))}
                  title="后一天 (快捷键 ])"
                  className="rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] p-2 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 hover:text-orange-500 transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">复盘范围</label>
              <select
                value={storeId}
                onChange={(e) => handleSelectStore(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="all" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                  全店大盘汇总
                </option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 14-day quick calendar strip aligned Mon-Sun */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>近 14 天复盘脉冲</span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  已写
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full border-[1.5px] border-orange-500" />
                  待补
                </span>
              </span>
            </div>
            <div className="mb-1 grid grid-cols-7 gap-1.5 text-center text-[10px] font-medium text-slate-500 dark:text-slate-400">
              {WEEKDAY_HEADERS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: leadingEmptyDays }).map((_, idx) => (
                <div key={`empty-${idx}`} aria-hidden="true" />
              ))}
              {recentStrip.map((item) => {
                const active = item.d === date;
                const pendingReview = item.hasData && !item.hasReview;
                return (
                  <button
                    key={item.d}
                    type="button"
                    onClick={() => handleSelectDate(item.d)}
                    title={`${item.d}${item.hasReview ? ' · 已完成复盘' : item.hasData ? ' · 已有数据待复盘' : ' · 暂无经营数据'}`}
                    className={`relative flex flex-col items-center justify-center rounded-lg py-1.5 font-mono-num text-[11px] transition-all cursor-pointer ${
                      active
                        ? 'bg-orange-500 text-white font-bold shadow-md shadow-orange-500/25'
                        : item.hasData
                          ? 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-orange-500/15'
                          : 'text-slate-400 dark:text-slate-500 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <span>{item.d.slice(8)}</span>
                    {item.hasReview ? (
                      <span
                        className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                          active ? 'bg-white' : 'bg-emerald-500'
                        }`}
                      />
                    ) : pendingReview ? (
                      <span
                        className={`mt-0.5 h-1.5 w-1.5 rounded-full border-[1.5px] ${
                          active ? 'border-white' : 'border-orange-500'
                        }`}
                      />
                    ) : (
                      <span className="mt-0.5 h-1.5 w-1.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </GlassCard>

        {/* Day Metric Snapshot */}
        <GlassCard className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              当日数据快照
            </span>
            <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">vs {snapshot.prevDate.slice(5)}</span>
          </div>

          {!snapshot.hasData ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/10 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              该日暂无经营数据记录，仍可撰写复盘笔记。
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-2.5">
                <div className="text-slate-500 dark:text-slate-400">曝光 / CTR</div>
                <div className="mt-0.5 font-mono-num font-bold text-slate-900 dark:text-white">
                  {formatCompactNumber(snapshot.curr.impressions)}
                </div>
                <div className="font-mono-num text-[11px] text-orange-500">
                  {formatPct(snapshot.curr.ctr)} ({deltaStr(snapshot.curr.impressions, snapshot.prev.impressions)})
                </div>
              </div>
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-2.5">
                <div className="text-slate-500 dark:text-slate-400">订单 / CVR</div>
                <div className="mt-0.5 font-mono-num font-bold text-slate-900 dark:text-white">
                  {formatInt(snapshot.curr.orders)} 单
                </div>
                <div className="font-mono-num text-[11px] text-cyan-600 dark:text-cyan-400">
                  CVR {formatPct(snapshot.curr.cvr)} ({deltaStr(snapshot.curr.orders, snapshot.prev.orders)})
                </div>
              </div>
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-2.5">
                <div className="text-slate-500 dark:text-slate-400">净 GMV</div>
                <div className="mt-0.5 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                  {formatMoney(snapshot.curr.netGmvUsd, currency, rate)}
                </div>
                <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  环比 {deltaStr(snapshot.curr.netGmvUsd, snapshot.prev.netGmvUsd)}
                </div>
              </div>
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-2.5">
                <div className="text-slate-500 dark:text-slate-400">广告花费 / ROAS</div>
                <div className="mt-0.5 font-mono-num font-bold text-slate-900 dark:text-white">
                  {snapshot.curr.roas.toFixed(2)}x
                </div>
                <div className="font-mono-num text-[11px] text-violet-600 dark:text-violet-400">
                  {formatMoney(snapshot.curr.adSpendUsd, currency, rate)} · TACOS {formatPct(snapshot.curr.tacos, 1)}
                </div>
              </div>
            </div>
          )}
        </GlassCard>
      </div>

      {/* Middle Column: Structured Review Editor (expands in Focus Mode) */}
      <GlassCard className={`flex flex-col p-5 sm:p-6 ${focusMode ? 'lg:col-span-8' : 'xl:col-span-4'}`}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-orange-500" />
              每日运营复盘编辑器
            </h3>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs">
              {shouldPersist ? (
                <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  正在输入，即将自动保存...
                </span>
              ) : lastSavedTime ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  已自动保存 {lastSavedTime}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  {existingReview
                    ? '已加载复盘 · 1.2s 自动保存 (Ctrl+S 立即落盘)'
                    : '新复盘草稿 · 输入内容后自动保存'}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleFocusMode}
              title={focusMode ? '退出专注写作 (快捷键 Z)' : '切换宽幅专注写作模式 (快捷键 Z)'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                focusMode
                  ? 'border-orange-500/40 bg-orange-500/12 text-orange-600 dark:text-orange-300'
                  : 'border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 hover:text-orange-500'
              }`}
            >
              {focusMode ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span>退出专注</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>专注写作</span>
                </>
              )}
            </button>

            {existingReview && (
              <button
                type="button"
                onClick={() => {
                  if (confirmDeleteReview) {
                    setConfirmDeleteReview(false);
                    onDeleteReview(existingReview.id);
                  } else {
                    setConfirmDeleteReview(true);
                  }
                }}
                title={confirmDeleteReview ? '再次点击确认删除此篇复盘' : '删除此篇复盘'}
                className={`rounded-lg transition-all cursor-pointer shrink-0 ${
                  confirmDeleteReview
                    ? 'bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm shadow-rose-500/30 hover:bg-rose-600'
                    : 'p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500'
                }`}
              >
                {confirmDeleteReview ? '确认删除?' : <Trash2 className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-4">
          {/* Mood selector */}
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              今日状态评级
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(Object.keys(MOOD_META) as ReviewMood[]).map((mKey) => {
                const m = MOOD_META[mKey];
                const active = mood === mKey;
                return (
                  <button
                    key={mKey}
                    type="button"
                    onClick={() => setMood(mKey)}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'border-orange-500 bg-orange-500/15 text-orange-600 dark:text-orange-300'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-orange-500/35'
                    }`}
                  >
                    <span>{m.emoji}</span>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <Tag className="h-3.5 w-3.5 text-cyan-500" />
              运营标签
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {PRESET_TAGS.map((t) => {
                const active = tags.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTag(t)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-cyan-500 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-cyan-500/20'
                    }`}
                  >
                    #{t}
                  </button>
                );
              })}
              {tags
                .filter((t) => !PRESET_TAGS.includes(t))
                .map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTag(t)}
                    className="rounded-lg bg-cyan-500 px-2 py-1 text-[11px] font-medium text-white cursor-pointer"
                  >
                    #{t} ×
                  </button>
                ))}
            </div>
            <div className="mt-2 flex gap-1.5">
              <input
                type="text"
                placeholder="输入自定义标签后回车..."
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomTag();
                  }
                }}
                className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={addCustomTag}
                className="rounded-xl border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:border-orange-500/40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Auto-growing Textareas */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              💡 今日核心总结
            </label>
            <AutoGrowTextarea
              minRows={focusMode ? 3 : 2}
              layoutKey={focusMode}
              placeholder="概括今日曝光、转化、广告与盈利整体走势..."
              value={summary}
              onChange={setSummary}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/85 dark:bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              ⚡ 关键运营动作
            </label>
            <AutoGrowTextarea
              minRows={focusMode ? 4 : 3}
              layoutKey={focusMode}
              placeholder="例如：替换 Top3 链接主图、关停高 ACOS 词组、提报周末闪促..."
              value={keyActions}
              onChange={setKeyActions}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/85 dark:bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              🔍 流量 / 广告异常诊断
            </label>
            <AutoGrowTextarea
              minRows={focusMode ? 3 : 2}
              layoutKey={focusMode}
              placeholder="记录转化下跌、断码、差评或 CPC 飙升的定位原因..."
              value={anomalyDiagnosis}
              onChange={setAnomalyDiagnosis}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/85 dark:bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              🎯 明日优化计划
            </label>
            <AutoGrowTextarea
              minRows={focusMode ? 3 : 2}
              layoutKey={focusMode}
              placeholder="列出明日需跟进的补货、出价调整或测款事项..."
              value={tomorrowPlan}
              onChange={setTomorrowPlan}
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/85 dark:bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/70 dark:border-white/10 pt-4">
          <button
            type="button"
            onClick={handleSave}
            title="立即保存复盘 (快捷键 Ctrl/Cmd + S)"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              shouldPersist
                ? 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                : 'border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:border-orange-500/40'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{shouldPersist ? '立即保存 (Ctrl+S)' : '已同步本地'}</span>
          </button>

          <div className="flex items-center gap-2">
            {focusMode && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-600 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>下载 .md</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/25 hover:brightness-110 transition-all cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? '已复制日报 .md' : '一键复制日报 .md'}</span>
            </button>
          </div>
        </div>
      </GlassCard>

      {/* Right Column: Dual-Mode Markdown Preview & Export (5 cols, hidden in Focus Mode) */}
      {!focusMode && (
        <GlassCard glow="cyan" className="flex flex-col p-5 xl:col-span-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-cyan-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Markdown 实时预览与导出
            </h3>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1 text-xs">
            <button
              type="button"
              onClick={() => setExportMode('daily')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition-all cursor-pointer ${
                exportMode === 'daily'
                  ? 'bg-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              单日复盘 .md
            </button>
            <button
              type="button"
              onClick={() => setExportMode('period')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition-all cursor-pointer ${
                exportMode === 'period'
                  ? 'bg-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              周期周报/月报 .md
            </button>
          </div>
        </div>

        {exportMode === 'period' && (
          <div className="mb-3 space-y-2 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.03] p-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400">快捷周期：</span>
              <button
                type="button"
                onClick={() => applyPeriodQuick(7)}
                className="rounded-md bg-white dark:bg-white/10 px-2 py-0.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                近 7 天
              </button>
              <button
                type="button"
                onClick={() => applyPeriodQuick(14)}
                className="rounded-md bg-white dark:bg-white/10 px-2 py-0.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                近 14 天
              </button>
              <button
                type="button"
                onClick={() => applyPeriodQuick(30)}
                className="rounded-md bg-white dark:bg-white/10 px-2 py-0.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                近 30 天
              </button>
              <button
                type="button"
                onClick={() => applyPeriodQuick('month')}
                className="rounded-md bg-white dark:bg-white/10 px-2 py-0.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                本月
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2 py-1 font-mono-num text-xs"
              />
              <span className="text-slate-400">至</span>
              <input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2 py-1 font-mono-num text-xs"
              />
            </div>
          </div>
        )}

        <div className="mb-3 flex items-center justify-between text-xs">
          <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeFrontmatter}
              onChange={onToggleFrontmatter}
              className="accent-cyan-500"
            />
            <span>附加 Obsidian YAML Frontmatter</span>
          </label>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">兼容 Notion / Obsidian / 飞书 / GitHub</span>
        </div>

        <pre className="flex-1 min-h-[360px] max-h-[520px] overflow-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-100/90 dark:bg-slate-950/85 p-4 font-mono-num text-[11.5px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
          {markdownOutput}
        </pre>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2.5 text-xs font-bold text-cyan-600 dark:text-cyan-300 hover:bg-cyan-500/25 transition-colors cursor-pointer"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? '已复制 Markdown' : '一键复制 Markdown'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-cyan-500/25 hover:brightness-110 transition-all cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>下载 .md 文件</span>
          </button>
        </div>
      </GlassCard>
      )}
    </div>
  );
}
