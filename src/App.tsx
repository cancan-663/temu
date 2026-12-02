import { Keyboard } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdsCenter } from './components/AdsCenter';
import { ApiConfigModal } from './components/ApiConfigModal';
import { CandidateModal } from './components/CandidateModal';
import { DailyDataModal } from './components/DailyDataModal';
import { DataLedger } from './components/DataLedger';
import { HeaderBar } from './components/HeaderBar';
import { ImportModal } from './components/ImportModal';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ProductLabView } from './components/ProductLabView';
import { ReviewExportView } from './components/ReviewExportView';
import { SettingsModal } from './components/SettingsModal';
import { Modal } from './components/ui/Modal';
import { ToastContainer, type ToastAction, type ToastItem } from './components/ui/Toast';
import { createDemoData } from './data/demoData';
import type {
  ActiveTab,
  ApiIntegrationConfig,
  AppSettings,
  DailyMetricRecord,
  DailyReview,
  DateRangePreset,
  ProductCandidate,
  Store,
  WorkbenchData,
} from './types/temu';
import { getRangeBounds, getTodayStr, shiftDateStr } from './utils/metrics';
import { loadApiConfig, saveApiConfig } from './utils/sourcingApi';
import { loadWorkbenchData, saveWorkbenchData } from './utils/storage';

export function App() {
  const [data, setData] = useState<WorkbenchData>(() => loadWorkbenchData());
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedStoreId, setSelectedStoreId] = useState<string>('all');
  const [rangePreset, setRangePreset] = useState<DateRangePreset>('14d');
  const [focusMode, setFocusMode] = useState<boolean>(false);

  const anchorDate = useMemo(() => {
    if (data.records.length === 0) return getTodayStr();
    return data.records.reduce(
      (max, r) => (r.date > max ? r.date : max),
      data.records[0].date
    );
  }, [data.records]);

  const [customStart, setCustomStart] = useState(() => shiftDateStr(anchorDate, -13));
  const [customEnd, setCustomEnd] = useState(() => anchorDate);

  // Modals
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DailyMetricRecord | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [apiConfigModalOpen, setApiConfigModalOpen] = useState(false);
  const [candidateModal, setCandidateModal] = useState<{
    open: boolean;
    tab: 'manual' | 'ai_extract' | 'api_fetch';
  }>({ open: false, tab: 'manual' });
  const [apiConfig, setApiConfig] = useState<ApiIntegrationConfig>(() => loadApiConfig());

  // Deep-link to Review tab
  const [reviewTarget, setReviewTarget] = useState<{ date?: string; storeId?: string }>({});

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const t = toastTimersRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (
      message: string,
      type: ToastItem['type'] = 'success',
      options?: { duration?: number; action?: ToastAction }
    ) => {
      const id = Date.now() + Math.random();
      const duration = options?.duration ?? (options?.action ? 5000 : 3200);
      setToasts((prev) => [...prev, { id, message, type, action: options?.action }]);
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  // Persist to localStorage & sync dark/light class
  useEffect(() => {
    saveWorkbenchData(data);
    const root = document.documentElement;
    if (data.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [data]);

  // Global keyboard shortcuts
  useEffect(() => {
    const anyModalOpen =
      dataModalOpen ||
      importModalOpen ||
      settingsModalOpen ||
      shortcutsModalOpen ||
      apiConfigModalOpen ||
      candidateModal.open;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTyping) {
        if (e.key === 'Escape' && !anyModalOpen) {
          target.blur();
        }
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsModalOpen((v) => !v);
        return;
      }

      if (anyModalOpen) return;

      const key = e.key.toLowerCase();
      if (e.key === '1') {
        setActiveTab('overview');
      } else if (e.key === '2') {
        setActiveTab('ads');
      } else if (e.key === '3') {
        setActiveTab('ledger');
      } else if (e.key === '4') {
        setActiveTab('review');
      } else if (e.key === '5') {
        setActiveTab('sourcing');
      } else if (key === 'n') {
        e.preventDefault();
        if (activeTab === 'sourcing') {
          setCandidateModal({ open: true, tab: 'manual' });
        } else {
          setEditingRecord(null);
          setDataModalOpen(true);
        }
      } else if (key === 'i') {
        e.preventDefault();
        setImportModalOpen(true);
      } else if (key === 'c') {
        e.preventDefault();
        setData((prev) => {
          const nextCurrency = prev.settings.currency === 'USD' ? 'CNY' : 'USD';
          notify(
            `显示币种已切换为 ${nextCurrency === 'CNY' ? '人民币 (¥ CNY)' : '美元 ($ USD)'}`,
            'info',
            { duration: 1800 }
          );
          return { ...prev, settings: { ...prev.settings, currency: nextCurrency } };
        });
      } else if (key === 'd') {
        e.preventDefault();
        setData((prev) => {
          const nextTheme = prev.settings.theme === 'dark' ? 'light' : 'dark';
          return { ...prev, settings: { ...prev.settings, theme: nextTheme } };
        });
      } else if (key === 'z') {
        e.preventDefault();
        setFocusMode((v) => !v);
      } else if (e.key === 'Escape' && focusMode) {
        e.preventDefault();
        setFocusMode(false);
      } else if (e.key === '/') {
        e.preventDefault();
        const focusById = (id: string) => {
          window.setTimeout(() => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            el?.focus();
            el?.select();
          }, 0);
        };
        if (activeTab === 'sourcing') {
          focusById('sourcing-search-input');
        } else {
          setActiveTab('ledger');
          focusById('ledger-search-input');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    focusMode,
    notify,
    dataModalOpen,
    importModalOpen,
    settingsModalOpen,
    shortcutsModalOpen,
    apiConfigModalOpen,
    candidateModal.open,
  ]);

  const { start, end, prevStart, prevEnd } = useMemo(
    () => getRangeBounds(rangePreset, anchorDate, customStart, customEnd),
    [rangePreset, anchorDate, customStart, customEnd]
  );

  const filterRecords = (s: string, e: string) =>
    data.records.filter(
      (r) =>
        r.date >= s &&
        r.date <= e &&
        (selectedStoreId === 'all' || r.storeId === selectedStoreId)
    );

  const currentRecords = useMemo(
    () => filterRecords(start, end),
    [data.records, start, end, selectedStoreId]
  );
  const prevRecords = useMemo(
    () => filterRecords(prevStart, prevEnd),
    [data.records, prevStart, prevEnd, selectedStoreId]
  );

  const updateSettings = (patch: Partial<AppSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleSaveRecord = (record: DailyMetricRecord) => {
    setData((prev) => {
      const idx = prev.records.findIndex(
        (r) => r.date === record.date && r.storeId === record.storeId
      );
      const nextRecords = [...prev.records];
      if (idx >= 0) nextRecords[idx] = record;
      else nextRecords.push(record);
      return {
        ...prev,
        records: nextRecords,
        settings: { ...prev.settings, isDemoData: false },
      };
    });
    notify(`已保存 ${record.date} 经营数据`, 'success');
  };

  const handleDeleteRecord = (id: string) => {
    const deleted = data.records.find((r) => r.id === id);
    if (!deleted) return;
    setData((prev) => ({
      ...prev,
      records: prev.records.filter((r) => r.id !== id),
    }));
    notify(`已删除 ${deleted.date} 数据记录`, 'info', {
      duration: 5000,
      action: {
        label: '撤销',
        onClick: () => {
          setData((prev) => {
            if (prev.records.some((r) => r.id === deleted.id)) return prev;
            return { ...prev, records: [...prev.records, deleted] };
          });
          notify(`已恢复 ${deleted.date} 数据记录`, 'success');
        },
      },
    });
  };

  const handleImportRecords = (incoming: DailyMetricRecord[], overwriteExisting: boolean) => {
    let added = 0;
    let updated = 0;
    setData((prev) => {
      const map = new Map(prev.records.map((r) => [`${r.date}__${r.storeId}`, r]));
      for (const rec of incoming) {
        const key = `${rec.date}__${rec.storeId}`;
        if (map.has(key)) {
          if (overwriteExisting) {
            map.set(key, rec);
            updated++;
          }
        } else {
          map.set(key, rec);
          added++;
        }
      }
      return {
        ...prev,
        records: Array.from(map.values()),
        settings: { ...prev.settings, isDemoData: false },
      };
    });
    notify(`表格导入完成：新增 ${added} 条，更新 ${updated} 条`, 'success');
  };

  const handleSaveReview = useCallback((review: DailyReview) => {
    setData((prev) => {
      const idx = prev.reviews.findIndex(
        (rv) => rv.date === review.date && rv.storeId === review.storeId
      );
      const nextReviews = [...prev.reviews];
      if (idx >= 0) nextReviews[idx] = review;
      else nextReviews.push(review);
      return {
        ...prev,
        reviews: nextReviews,
        settings: { ...prev.settings, isDemoData: false },
      };
    });
  }, []);

  const handleDeleteReview = (id: string) => {
    const deleted = data.reviews.find((rv) => rv.id === id);
    if (!deleted) return;
    setData((prev) => ({
      ...prev,
      reviews: prev.reviews.filter((rv) => rv.id !== id),
    }));
    notify(`已删除 ${deleted.date} 复盘记录`, 'info', {
      duration: 5000,
      action: {
        label: '撤销',
        onClick: () => {
          setData((prev) => {
            if (prev.reviews.some((rv) => rv.id === deleted.id)) return prev;
            return { ...prev, reviews: [...prev.reviews, deleted] };
          });
          notify(`已恢复 ${deleted.date} 复盘记录`, 'success');
        },
      },
    });
  };

  const handleClearDemo = () => {
    const snapshot = data;
    setData((prev) => ({
      ...prev,
      records: [],
      reviews: [],
      candidates: [],
      settings: { ...prev.settings, isDemoData: false },
    }));
    notify('已清空历史数据，现在是纯净工作台', 'info', {
      duration: 6000,
      action: {
        label: '撤销',
        onClick: () => {
          setData(snapshot);
          notify('已恢复清空前的工作台数据', 'success');
        },
      },
    });
  };

  const handleSaveApiConfig = (next: ApiIntegrationConfig) => {
    setApiConfig(next);
    saveApiConfig(next);
  };

  const handleAddCandidates = (items: ProductCandidate[]) => {
    setData((prev) => ({
      ...prev,
      candidates: [...items, ...prev.candidates],
      settings: { ...prev.settings, isDemoData: false },
    }));
  };

  const handleUpdateCandidate = (candidate: ProductCandidate) => {
    setData((prev) => ({
      ...prev,
      candidates: prev.candidates.map((c) => (c.id === candidate.id ? candidate : c)),
    }));
  };

  const handleDeleteCandidate = (id: string) => {
    const deleted = data.candidates.find((c) => c.id === id);
    if (!deleted) return;
    setData((prev) => ({
      ...prev,
      candidates: prev.candidates.filter((c) => c.id !== id),
    }));
    notify(`已移除选品「${deleted.title.slice(0, 14)}」`, 'info', {
      duration: 5000,
      action: {
        label: '撤销',
        onClick: () => {
          setData((prev) => {
            if (prev.candidates.some((c) => c.id === deleted.id)) return prev;
            return { ...prev, candidates: [deleted, ...prev.candidates] };
          });
          notify('已恢复该选品记录', 'success');
        },
      },
    });
  };

  const handleRestoreDemo = () => {
    const snapshot = data;
    const demo = createDemoData();
    setData((prev) => ({
      ...demo,
      settings: {
        ...demo.settings,
        theme: prev.settings.theme,
        currency: prev.settings.currency,
        usdToCnyRate: prev.settings.usdToCnyRate,
      },
    }));
    setSelectedStoreId('all');
    notify('已恢复 30 天多店铺演示数据', 'info', {
      duration: 6000,
      action: {
        label: '撤销',
        onClick: () => {
          setData(snapshot);
          notify('已撤销演示覆盖，恢复原有数据', 'success');
        },
      },
    });
  };

  const handleUpdateStores = (stores: Store[]) => {
    setData((prev) => ({ ...prev, stores }));
    if (selectedStoreId !== 'all' && !stores.some((s) => s.id === selectedStoreId)) {
      setSelectedStoreId('all');
    }
  };

  const openReviewTab = (date?: string, storeId?: string) => {
    setReviewTarget({ date, storeId });
    setActiveTab('review');
  };

  return (
    <div className="cockpit-bg min-h-screen flex flex-col">
      <HeaderBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        stores={data.stores}
        selectedStoreId={selectedStoreId}
        onStoreChange={setSelectedStoreId}
        rangePreset={rangePreset}
        onRangePresetChange={setRangePreset}
        customStart={customStart}
        customEnd={customEnd}
        onCustomRangeChange={(s, e) => {
          setCustomStart(s);
          setCustomEnd(e);
        }}
        currency={data.settings.currency}
        onToggleCurrency={() =>
          updateSettings({
            currency: data.settings.currency === 'USD' ? 'CNY' : 'USD',
          })
        }
        theme={data.settings.theme}
        onToggleTheme={() =>
          updateSettings({
            theme: data.settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((v) => !v)}
        isDemoData={data.settings.isDemoData}
        onClearDemo={handleClearDemo}
        onOpenAddData={() => {
          setEditingRecord(null);
          setDataModalOpen(true);
        }}
        onOpenImport={() => setImportModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      <main className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        {activeTab === 'overview' && (
          <OverviewDashboard
            stores={data.stores}
            allRecords={data.records}
            currentRecords={currentRecords}
            prevRecords={prevRecords}
            reviews={data.reviews}
            selectedStoreId={selectedStoreId}
            onSelectStore={setSelectedStoreId}
            rangeStart={start}
            rangeEnd={end}
            currency={data.settings.currency}
            rate={data.settings.usdToCnyRate}
            onOpenReview={openReviewTab}
            onOpenAddData={() => {
              setEditingRecord(null);
              setDataModalOpen(true);
            }}
          />
        )}

        {activeTab === 'ads' && (
          <AdsCenter
            stores={data.stores}
            currentRecords={currentRecords}
            selectedStoreId={selectedStoreId}
            currency={data.settings.currency}
            rate={data.settings.usdToCnyRate}
          />
        )}

        {activeTab === 'ledger' && (
          <DataLedger
            stores={data.stores}
            records={
              selectedStoreId === 'all'
                ? data.records
                : data.records.filter((r) => r.storeId === selectedStoreId)
            }
            currency={data.settings.currency}
            rate={data.settings.usdToCnyRate}
            onAdd={() => {
              setEditingRecord(null);
              setDataModalOpen(true);
            }}
            onEdit={(rec) => {
              setEditingRecord(rec);
              setDataModalOpen(true);
            }}
            onDelete={handleDeleteRecord}
            onOpenImport={() => setImportModalOpen(true)}
            onOpenReview={openReviewTab}
          />
        )}

        {activeTab === 'review' && (
          <ReviewExportView
            stores={data.stores}
            records={data.records}
            reviews={data.reviews}
            initialDate={reviewTarget.date}
            initialStoreId={reviewTarget.storeId}
            currency={data.settings.currency}
            rate={data.settings.usdToCnyRate}
            includeFrontmatter={data.settings.includeFrontmatterInMd}
            focusMode={focusMode}
            onToggleFocusMode={() => setFocusMode((v) => !v)}
            onToggleFrontmatter={() =>
              updateSettings({
                includeFrontmatterInMd: !data.settings.includeFrontmatterInMd,
              })
            }
            onSaveReview={handleSaveReview}
            onDeleteReview={handleDeleteReview}
            onNotify={notify}
          />
        )}

        {activeTab === 'sourcing' && (
          <ProductLabView
            stores={data.stores}
            candidates={data.candidates}
            selectedStoreId={selectedStoreId}
            currency={data.settings.currency}
            rate={data.settings.usdToCnyRate}
            includeFrontmatter={data.settings.includeFrontmatterInMd}
            focusMode={focusMode}
            apiConfig={apiConfig}
            onUpdateCandidate={handleUpdateCandidate}
            onDeleteCandidate={handleDeleteCandidate}
            onOpenAddModal={(tab) => setCandidateModal({ open: true, tab })}
            onOpenApiConfig={() => setApiConfigModalOpen(true)}
            onNotify={notify}
          />
        )}
      </main>

      {!focusMode && (
        <footer className="relative z-10 border-t border-slate-200/60 dark:border-white/[0.06] py-4 px-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
            <span>
              Temu Pulse Workbench · 纯静态零后端架构 · 数据全量隔离保存于本地浏览器
            </span>
            <button
              type="button"
              onClick={() => setShortcutsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:border-orange-500/40 hover:text-orange-500 transition-colors cursor-pointer"
            >
              <Keyboard className="h-3 w-3" />
              <span>键盘快捷键</span>
              <kbd className="rounded bg-slate-200/70 dark:bg-white/10 px-1 font-mono-num text-[10px]">
                ?
              </kbd>
            </button>
          </div>
        </footer>
      )}

      <DailyDataModal
        open={dataModalOpen}
        onClose={() => setDataModalOpen(false)}
        stores={data.stores}
        existingRecords={data.records}
        editingRecord={editingRecord}
        defaultStoreId={selectedStoreId}
        currency={data.settings.currency}
        rate={data.settings.usdToCnyRate}
        onSave={handleSaveRecord}
      />

      <ImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        stores={data.stores}
        onImportRecords={handleImportRecords}
      />

      <SettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        data={data}
        onUpdateStores={handleUpdateStores}
        onUpdateSettings={updateSettings}
        onClearDemoData={handleClearDemo}
        onRestoreDemoData={handleRestoreDemo}
        onRestoreJson={(imported) => setData(imported)}
        onNotify={notify}
      />

      <ApiConfigModal
        open={apiConfigModalOpen}
        onClose={() => setApiConfigModalOpen(false)}
        config={apiConfig}
        onSave={handleSaveApiConfig}
        onNotify={notify}
      />

      <CandidateModal
        open={candidateModal.open}
        initialTab={candidateModal.tab}
        onClose={() => setCandidateModal((prev) => ({ ...prev, open: false }))}
        stores={data.stores}
        defaultStoreId={selectedStoreId}
        apiConfig={apiConfig}
        onAddCandidates={handleAddCandidates}
        onOpenApiConfig={() => {
          setCandidateModal((prev) => ({ ...prev, open: false }));
          setApiConfigModalOpen(true);
        }}
        onNotify={notify}
      />

      <Modal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
        title="键盘快捷键速查"
        subtitle="在非输入框聚焦状态下可直接按下对应按键，提升日常巡店效率"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-2 text-xs">
          {[
            { keys: ['1', '2', '3', '4', '5'], desc: '切换 总览 / 广告 / 台账 / 复盘 / 选品实验室' },
            { keys: ['N'], desc: '录入日报（选品页内快速新建选品）' },
            { keys: ['I'], desc: '打开 CSV / Excel 批量导入' },
            { keys: ['/'], desc: '聚焦当前页搜索框（或直达数据台账搜索）' },
            { keys: ['C'], desc: '一键切换显示币种 ($ USD / ¥ CNY)' },
            { keys: ['Z'], desc: '开关专注沉浸模式（复盘页自动展开宽幅写作）' },
            { keys: ['D'], desc: '切换深色 / 明亮外观主题' },
            { keys: ['[', ']'], desc: '复盘页内切换前一天 / 后一天' },
            { keys: ['Ctrl+S'], desc: '复盘页内立即保存当前复盘' },
            { keys: ['Esc'], desc: '关闭弹窗 / 退出输入框聚焦 / 退出专注模式' },
            { keys: ['?'], desc: '打开 / 关闭本快捷键指南' },
          ].map((item) => (
            <div
              key={item.desc}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-2.5"
            >
              <span className="text-slate-600 dark:text-slate-300">{item.desc}</span>
              <div className="flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="min-w-[24px] rounded-md border border-slate-300/80 dark:border-white/15 bg-white dark:bg-white/10 px-1.5 py-0.5 text-center font-mono-num text-[11px] font-bold text-slate-800 dark:text-slate-100 shadow-xs"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
