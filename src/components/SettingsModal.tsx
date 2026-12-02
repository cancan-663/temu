import { Download, Plus, RotateCcw, Store as StoreIcon, Trash2, Upload } from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import type { AppSettings, Store, WorkbenchData } from '../types/temu';
import { downloadTextFile } from '../utils/markdown';
import { validateImportedJson } from '../utils/storage';
import { Modal } from './ui/Modal';
import { NumericInput } from './ui/NumericInput';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  data: WorkbenchData;
  onUpdateStores: (stores: Store[]) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onClearDemoData: () => void;
  onRestoreDemoData: () => void;
  onRestoreJson: (imported: WorkbenchData) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

const STORE_COLORS = ['#FF6A00', '#06B6D4', '#8B5CF6', '#10B981', '#F43F5E', '#EAB308'];

export function SettingsModal({
  open,
  onClose,
  data,
  onUpdateStores,
  onUpdateSettings,
  onClearDemoData,
  onRestoreDemoData,
  onRestoreJson,
  onNotify,
}: SettingsModalProps) {
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreRegion, setNewStoreRegion] = useState('US · 北美半托管');
  const [newStoreTarget, setNewStoreTarget] = useState('50000');
  const [newStoreRoas, setNewStoreRoas] = useState('4.5');
  const [confirmAction, setConfirmAction] = useState<'restore_demo' | 'clear_all' | null>(null);
  const [confirmDeleteStoreId, setConfirmDeleteStoreId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmAction && !confirmDeleteStoreId) return;
    const t = window.setTimeout(() => {
      setConfirmAction(null);
      setConfirmDeleteStoreId(null);
    }, 3500);
    return () => window.clearTimeout(t);
  }, [confirmAction, confirmDeleteStoreId]);

  useEffect(() => {
    if (!open) {
      setConfirmAction(null);
      setConfirmDeleteStoreId(null);
    }
  }, [open]);

  const handleAddStore = () => {
    const name = newStoreName.trim();
    if (!name) return;
    const newStore: Store = {
      id: `store-${Date.now()}`,
      name,
      region: newStoreRegion.trim() || 'Temu 站点',
      color: STORE_COLORS[data.stores.length % STORE_COLORS.length],
      monthlyGmvTargetUsd: Math.max(1000, Number(newStoreTarget) || 50000),
      targetRoas: Math.max(1, Number(newStoreRoas) || 4.5),
      defaultMarginRate: 0.25,
    };
    onUpdateStores([...data.stores, newStore]);
    setNewStoreName('');
    onNotify(`已添加店铺「${name}」`, 'success');
  };

  const handleStoreChange = (id: string, patch: Partial<Store>) => {
    onUpdateStores(
      data.stores.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const handleDeleteStore = (id: string) => {
    if (data.stores.length <= 1) {
      onNotify('至少需保留一个店铺', 'warning');
      return;
    }
    onUpdateStores(data.stores.filter((s) => s.id !== id));
    onNotify('已移除该店铺配置', 'info');
  };

  const handleExportJson = () => {
    const json = JSON.stringify(data, null, 2);
    const filename = `TemuPulse_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    downloadTextFile(filename, json, 'application/json;charset=utf-8');
    onNotify('全量 JSON 备份已下载', 'success');
  };

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = validateImportedJson(text);
      onRestoreJson(imported);
      onNotify('JSON 备份恢复成功！', 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'JSON 解析失败', 'warning');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="工作台设置 · 店铺管理与本地备份"
      subtitle="所有配置与经营数据 100% 存储于浏览器 localStorage，支持随时导出迁移"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-6">
        {/* Currency & Rate */}
        <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-orange-500">
            汇率与显示口径
          </h4>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                USD → CNY 换算汇率
              </label>
              <NumericInput
                step="0.01"
                min={1}
                fallback={7.22}
                value={data.settings.usdToCnyRate}
                onChangeValue={(val) => onUpdateSettings({ usdToCnyRate: val })}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 font-mono-num text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div className="flex items-end">
              <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                当前默认以 USD 存储原始数据，点击顶部 <strong className="text-slate-800 dark:text-slate-200">$ USD / ¥ CNY</strong> 可一键实时切换全站显示币种。
              </div>
            </div>
          </div>
        </div>

        {/* Store Management */}
        <div>
          <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-500">
            <StoreIcon className="h-3.5 w-3.5" />
            店铺列表与 KPI 目标设置
          </h4>
          <div className="space-y-2">
            {data.stores.map((s) => (
              <div
                key={s.id}
                className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] p-3 sm:grid-cols-12 sm:items-center"
              >
                <div className="flex items-center gap-2 sm:col-span-4">
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <input
                    type="text"
                    value={s.name}
                    onChange={(e) => handleStoreChange(s.id, { name: e.target.value })}
                    className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    value={s.region}
                    onChange={(e) => handleStoreChange(s.id, { region: e.target.value })}
                    className="w-full rounded-lg border border-slate-200/70 dark:border-white/10 bg-transparent px-2 py-1 text-[11px] text-slate-500 dark:text-slate-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400">月目标($)</label>
                  <NumericInput
                    min={0}
                    fallback={50000}
                    value={s.monthlyGmvTargetUsd}
                    onChangeValue={(val) =>
                      handleStoreChange(s.id, { monthlyGmvTargetUsd: val })
                    }
                    className="w-full rounded-lg border border-slate-200/70 dark:border-white/10 bg-transparent px-2 py-1 font-mono-num text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400">目标ROAS</label>
                  <NumericInput
                    min={0.5}
                    step="0.1"
                    fallback={4.5}
                    value={s.targetRoas}
                    onChangeValue={(val) => handleStoreChange(s.id, { targetRoas: val })}
                    className="w-full rounded-lg border border-slate-200/70 dark:border-white/10 bg-transparent px-2 py-1 font-mono-num text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (data.stores.length <= 1) {
                        handleDeleteStore(s.id);
                        return;
                      }
                      if (confirmDeleteStoreId === s.id) {
                        setConfirmDeleteStoreId(null);
                        handleDeleteStore(s.id);
                      } else {
                        setConfirmDeleteStoreId(s.id);
                      }
                    }}
                    title={confirmDeleteStoreId === s.id ? '再次点击确认移除店铺' : '移除店铺'}
                    className={`rounded-lg transition-all cursor-pointer ${
                      confirmDeleteStoreId === s.id
                        ? 'bg-rose-500 px-2 py-1 text-[10px] font-semibold text-white'
                        : 'p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500'
                    }`}
                  >
                    {confirmDeleteStoreId === s.id ? '确认?' : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Add Store */}
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-3">
            <input
              type="text"
              placeholder="新店铺名称（如：美区运动二店）"
              value={newStoreName}
              onChange={(e) => setNewStoreName(e.target.value)}
              className="flex-1 min-w-[160px] rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="站点说明"
              value={newStoreRegion}
              onChange={(e) => setNewStoreRegion(e.target.value)}
              className="w-36 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              placeholder="月GMV目标$"
              value={newStoreTarget}
              onChange={(e) => setNewStoreTarget(e.target.value)}
              className="w-28 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-2.5 py-1.5 font-mono-num text-xs"
            />
            <input
              type="number"
              step="0.1"
              placeholder="ROAS"
              value={newStoreRoas}
              onChange={(e) => setNewStoreRoas(e.target.value)}
              className="w-20 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-2.5 py-1.5 font-mono-num text-xs"
            />
            <button
              type="button"
              onClick={handleAddStore}
              className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-600 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              添加店铺
            </button>
          </div>
        </div>

        {/* Backup & Demo Controls */}
        <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-violet-400">
            JSON 全量备份 / 恢复 与 演示数据管理
          </h4>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-orange-500/40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-emerald-500" />
              导出全量 JSON 备份
            </button>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-orange-500/40 cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-cyan-500" />
              <span>从 JSON 备份恢复</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportJson}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                if (confirmAction === 'restore_demo') {
                  setConfirmAction(null);
                  onRestoreDemoData();
                } else {
                  setConfirmAction('restore_demo');
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                confirmAction === 'restore_demo'
                  ? 'border-amber-500 bg-amber-500 text-white hover:bg-amber-600'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {confirmAction === 'restore_demo' ? '确认覆盖并恢复演示?' : '恢复演示数据'}
            </button>

            <button
              type="button"
              onClick={() => {
                if (confirmAction === 'clear_all') {
                  setConfirmAction(null);
                  onClearDemoData();
                } else {
                  setConfirmAction('clear_all');
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                confirmAction === 'clear_all'
                  ? 'border-rose-500 bg-rose-500 text-white hover:bg-rose-600'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmAction === 'clear_all' ? '再次点击确认清空全部!' : '清空所有经营记录'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
