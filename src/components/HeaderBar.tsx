import {
  BarChart3,
  BookOpenCheck,
  Database,
  FileSpreadsheet,
  Flame,
  FlaskConical,
  Maximize2,
  Megaphone,
  Minimize2,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ActiveTab, CurrencyCode, DateRangePreset, Store } from '../types/temu';

interface HeaderBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  stores: Store[];
  selectedStoreId: string;
  onStoreChange: (storeId: string) => void;
  rangePreset: DateRangePreset;
  onRangePresetChange: (preset: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomRangeChange: (start: string, end: string) => void;
  currency: CurrencyCode;
  onToggleCurrency: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  isDemoData: boolean;
  onClearDemo: () => void;
  onOpenAddData: () => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
}

const TABS: Array<{ id: ActiveTab; label: string; shortcut: string; icon: typeof BarChart3 }> = [
  { id: 'overview', label: '总览指挥舱', shortcut: '1', icon: BarChart3 },
  { id: 'ads', label: '每日广告', shortcut: '2', icon: Megaphone },
  { id: 'ledger', label: '数据台账', shortcut: '3', icon: Database },
  { id: 'review', label: '复盘 & Markdown', shortcut: '4', icon: BookOpenCheck },
  { id: 'sourcing', label: '选品实验室', shortcut: '5', icon: FlaskConical },
];

const RANGE_OPTIONS: Array<{ id: DateRangePreset; label: string }> = [
  { id: '7d', label: '近 7 天' },
  { id: '14d', label: '近 14 天' },
  { id: '30d', label: '近 30 天' },
  { id: 'month', label: '本月' },
  { id: 'custom', label: '自定义' },
];

export function HeaderBar({
  activeTab,
  onTabChange,
  stores,
  selectedStoreId,
  onStoreChange,
  rangePreset,
  onRangePresetChange,
  customStart,
  customEnd,
  onCustomRangeChange,
  currency,
  onToggleCurrency,
  theme,
  onToggleTheme,
  focusMode,
  onToggleFocusMode,
  isDemoData,
  onClearDemo,
  onOpenAddData,
  onOpenImport,
  onOpenSettings,
}: HeaderBarProps) {
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);

  useEffect(() => {
    if (!confirmClearDemo) return;
    const t = window.setTimeout(() => setConfirmClearDemo(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmClearDemo]);

  const activeTabMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  if (focusMode) {
    return (
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#090C14]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-500/20 shrink-0">
              <Flame className="h-3.5 w-3.5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {activeTabMeta.label}
            </span>
            <span className="rounded-full border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-[10px] font-semibold text-orange-600 dark:text-orange-300">
              专注沉浸模式
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleCurrency}
              title="切换显示币种 (快捷键 C)"
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 px-2.5 py-1 font-mono-num text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-orange-500/40 transition-colors cursor-pointer"
            >
              {currency === 'USD' ? '$ USD' : '¥ CNY'}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? '切换明亮模式 (快捷键 D)' : '切换深色模式 (快捷键 D)'}
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 p-1.5 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 transition-colors cursor-pointer"
              aria-label="切换主题"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-700" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleFocusMode}
              title="退出专注模式 (快捷键 Z 或 Esc)"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-2.5 py-1 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>退出专注</span>
              <kbd className="rounded bg-white/15 dark:bg-slate-900/15 px-1 font-mono-num text-[10px]">
                Z
              </kbd>
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <>
      {isDemoData && (
        <div className="relative z-30 border-b border-orange-500/20 bg-gradient-to-r from-orange-500/12 via-amber-500/8 to-cyan-500/12 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-orange-100">
              <Sparkles className="h-3.5 w-3.5 text-orange-500 shrink-0" />
              <span>
                当前为 <strong>演示模式</strong>（内置 30 天多店铺与选品样例数据，全量存于本地浏览器，可随时导入自有表格或清空初始化）。
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenImport}
                className="rounded-lg border border-orange-500/30 bg-white/75 dark:bg-white/5 px-2.5 py-1 font-medium text-orange-700 dark:text-orange-200 hover:bg-orange-500/15 transition-colors cursor-pointer"
              >
                导入表格替换
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmClearDemo) {
                    setConfirmClearDemo(false);
                    onClearDemo();
                  } else {
                    setConfirmClearDemo(true);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold text-white transition-colors cursor-pointer ${
                  confirmClearDemo
                    ? 'bg-rose-500 hover:bg-rose-600'
                    : 'bg-orange-500 hover:bg-orange-600'
                }`}
              >
                <Trash2 className="h-3 w-3" />
                {confirmClearDemo ? '再次点击确认清空' : '清空演示进入正式使用'}
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-white/10 bg-white/82 dark:bg-[#090C14]/82 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20">
              <Flame className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                  Temu Pulse
                </span>
                <span className="hidden 2xl:inline-block rounded-full border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-300">
                  Workbench
                </span>
              </div>
              <p className="hidden 2xl:block text-[11px] text-slate-500 dark:text-slate-400">
                跨境运营数据 · 广告诊断 · 每日复盘指挥台
              </p>
            </div>
          </div>

          {/* Nav Tabs — calm elevated surface so primary CTA stands out */}
          <nav className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.04] p-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  title={`${tab.label} (快捷键 ${tab.shortcut})`}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-900/5 dark:bg-white/12 dark:text-white dark:ring-white/15'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-orange-500' : ''}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenAddData}
              title="录入日报 (快捷键 N)"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-orange-500/25 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>录入日报</span>
            </button>

            <button
              type="button"
              onClick={onOpenImport}
              title="导入 CSV / Excel (快捷键 I)"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-orange-500/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-500" />
              <span className="hidden xl:inline">导入表格</span>
            </button>

            <button
              type="button"
              onClick={onToggleCurrency}
              title="切换显示币种 USD / CNY (快捷键 C)"
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 px-2.5 py-1.5 font-mono-num text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-orange-500/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              {currency === 'USD' ? '$ USD' : '¥ CNY'}
            </button>

            <button
              type="button"
              onClick={onToggleFocusMode}
              title="进入专注沉浸模式 (快捷键 Z)"
              className="hidden md:inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 p-1.5 sm:p-2 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 hover:text-orange-500 transition-colors cursor-pointer"
              aria-label="专注模式"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? '切换明亮模式 (快捷键 D)' : '切换深色模式 (快捷键 D)'}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 p-1.5 sm:p-2 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 transition-colors cursor-pointer"
              aria-label="切换主题"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              title="店铺管理与数据备份"
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 p-1.5 sm:p-2 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 transition-colors cursor-pointer"
              aria-label="系统设置"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-filter bar */}
        {activeTab !== 'review' && (
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/70 dark:border-white/[0.06] px-4 py-2 sm:px-6">
            {/* Store Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                店铺视图
              </span>
              <button
                type="button"
                onClick={() => onStoreChange('all')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                  selectedStoreId === 'all'
                    ? 'bg-white text-slate-900 border border-orange-500/45 shadow-xs dark:bg-white/12 dark:text-white dark:border-orange-400/45'
                    : 'border border-transparent bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                }`}
              >
                全部店铺 ({stores.length})
              </button>
              {stores.map((s) => {
                const active = selectedStoreId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onStoreChange(s.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 border border-orange-500/45 shadow-xs dark:bg-white/12 dark:text-white dark:border-orange-400/45'
                        : 'border border-transparent bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span>{s.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Date Range Pills */}
            {activeTab !== 'sourcing' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg bg-slate-100/90 dark:bg-white/5 p-0.5">
                  {RANGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onRangePresetChange(opt.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                        rangePreset === opt.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {rangePreset === 'custom' && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => onCustomRangeChange(e.target.value, customEnd)}
                      className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-white/5 px-2 py-1 font-mono-num text-xs text-slate-800 dark:text-slate-100"
                    />
                    <span className="text-slate-500 dark:text-slate-400">~</span>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => onCustomRangeChange(customStart, e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-white/5 px-2 py-1 font-mono-num text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </header>
    </>
  );
}
