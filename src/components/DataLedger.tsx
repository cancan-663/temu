import {
  ArrowUpDown,
  BookOpen,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import type { CurrencyCode, DailyMetricRecord, Store } from '../types/temu';
import {
  computeRecordDerived,
  convertUsd,
  formatCompactNumber,
  formatInt,
  formatMoney,
  formatPct,
} from '../utils/metrics';
import { GlassCard } from './ui/GlassCard';

interface DataLedgerProps {
  stores: Store[];
  records: DailyMetricRecord[];
  currency: CurrencyCode;
  rate: number;
  onAdd: () => void;
  onEdit: (record: DailyMetricRecord) => void;
  onDelete: (id: string) => void;
  onOpenImport: () => void;
  onOpenReview: (date: string, storeId: string) => void;
}

type SortKey = 'date' | 'impressions' | 'cvr' | 'orders' | 'netGmv' | 'adSpend' | 'roas';

export function DataLedger({
  stores,
  records,
  currency,
  rate,
  onAdd,
  onEdit,
  onDelete,
  onOpenImport,
  onOpenReview,
}: DataLedgerProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDesc, setSortDesc] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  const storesById = useMemo(
    () => Object.fromEntries(stores.map((s) => [s.id, s])),
    [stores]
  );

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .map((r) => {
        const store = storesById[r.storeId];
        const derived = computeRecordDerived(r, store?.defaultMarginRate ?? 0.24);
        return { record: r, store, derived };
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.record.date.includes(q) ||
          (item.store?.name ?? '').toLowerCase().includes(q) ||
          (item.store?.region ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortKey === 'date') cmp = a.record.date.localeCompare(b.record.date);
        else if (sortKey === 'impressions') cmp = a.record.impressions - b.record.impressions;
        else if (sortKey === 'cvr') cmp = a.derived.cvr - b.derived.cvr;
        else if (sortKey === 'orders') cmp = a.record.orders - b.record.orders;
        else if (sortKey === 'netGmv') cmp = a.derived.netGmvUsd - b.derived.netGmvUsd;
        else if (sortKey === 'adSpend') cmp = a.record.adSpendUsd - b.record.adSpendUsd;
        else if (sortKey === 'roas') cmp = a.derived.roas - b.derived.roas;
        return sortDesc ? -cmp : cmp;
      });
  }, [records, storesById, search, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  const handleExportExcel = () => {
    const rows = enriched.map(({ record, store, derived }) => ({
      '日期': record.date,
      '店铺': store?.name ?? record.storeId,
      '曝光量': record.impressions,
      '点击量': record.clicks,
      'CTR(%)': Number(derived.ctr.toFixed(2)),
      '加购数': record.addToCart,
      '有效订单': record.orders,
      'CVR(%)': Number(derived.cvr.toFixed(2)),
      [`净GMV(${currency})`]: Number(convertUsd(derived.netGmvUsd, currency, rate).toFixed(2)),
      [`广告花费(${currency})`]: Number(convertUsd(record.adSpendUsd, currency, rate).toFixed(2)),
      'ROAS': Number(derived.roas.toFixed(2)),
      'TACOS(%)': Number(derived.tacos.toFixed(2)),
      [`预估毛利(${currency})`]: Number(
        convertUsd(derived.estimatedProfitUsd, currency, rate).toFixed(2)
      ),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Temu数据台账');
    XLSX.writeFile(wb, `Temu_经营数据台账_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const SortHeader = ({ label, k }: { label: string; k: SortKey }) => (
    <th className="pb-3 text-right font-semibold">
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className="inline-flex items-center gap-1 hover:text-orange-500 transition-colors cursor-pointer"
      >
        <span>{label}</span>
        <ArrowUpDown className="h-3 w-3 opacity-60" />
      </button>
    </th>
  );

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            每日经营数据台账 ({enriched.length} 条)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            支持按日期/店铺检索、行内快速编辑、跳转当日复盘及 Excel 导出
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="ledger-search-input"
              type="text"
              placeholder="搜索日期或店铺..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none"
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
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-white/5 px-1.5 py-0.5 font-mono-num text-[10px] text-slate-400">
                /
              </kbd>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-orange-500/40 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-500" />
            导入表格
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-orange-500/40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-500" />
            导出 Excel
          </button>

          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1 rounded-xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            录入日报
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
              <th className="pb-3 font-semibold">
                <button
                  type="button"
                  onClick={() => toggleSort('date')}
                  className="inline-flex items-center gap-1 hover:text-orange-500 cursor-pointer"
                >
                  <span>日期</span>
                  <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
              <th className="pb-3 font-semibold">店铺</th>
              <SortHeader label="曝光" k="impressions" />
              <th className="pb-3 text-right font-semibold">CTR</th>
              <SortHeader label="CVR" k="cvr" />
              <SortHeader label="订单" k="orders" />
              <SortHeader label="净 GMV" k="netGmv" />
              <SortHeader label="广告花费" k="adSpend" />
              <SortHeader label="ROAS" k="roas" />
              <th className="pb-3 text-right font-semibold">预估毛利</th>
              <th className="pb-3 text-right font-semibold">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
            {enriched.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-10 text-center text-slate-500 dark:text-slate-400">
                  暂无匹配的数据记录
                </td>
              </tr>
            ) : (
              enriched.map(({ record, store, derived }) => (
                <tr
                  key={record.id}
                  className="hover:bg-slate-100/70 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <td className="py-2.5 font-mono-num font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {record.date}
                  </td>
                  <td className="py-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: store?.color ?? '#94a3b8' }}
                      />
                      {store?.name ?? record.storeId}
                    </span>
                  </td>
                  <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                    {formatCompactNumber(record.impressions)}
                  </td>
                  <td className="py-2.5 text-right font-mono-num text-slate-500 dark:text-slate-400">
                    {formatPct(derived.ctr)}
                  </td>
                  <td className="py-2.5 text-right font-mono-num font-semibold text-cyan-500">
                    {formatPct(derived.cvr)}
                  </td>
                  <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                    {formatInt(record.orders)}
                  </td>
                  <td className="py-2.5 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatMoney(derived.netGmvUsd, currency, rate)}
                  </td>
                  <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                    {formatMoney(record.adSpendUsd, currency, rate)}
                  </td>
                  <td className="py-2.5 text-right font-mono-num font-bold">
                    <span
                      className={
                        derived.roas >= (store?.targetRoas ?? 4.5)
                          ? 'text-emerald-500'
                          : 'text-amber-500'
                      }
                    >
                      {derived.roas.toFixed(2)}x
                    </span>
                  </td>
                  <td className="py-2.5 text-right font-mono-num font-semibold text-emerald-500">
                    {formatMoney(derived.estimatedProfitUsd, currency, rate)}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenReview(record.date, record.storeId)}
                        title="撰写当日复盘"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-orange-500/15 hover:text-orange-500 transition-colors cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(record)}
                        title="编辑"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-cyan-500/15 hover:text-cyan-500 transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmDeleteId === record.id) {
                            setConfirmDeleteId(null);
                            onDelete(record.id);
                          } else {
                            setConfirmDeleteId(record.id);
                          }
                        }}
                        title={confirmDeleteId === record.id ? '再次点击确认删除' : '删除'}
                        className={`rounded-lg transition-all cursor-pointer ${
                          confirmDeleteId === record.id
                            ? 'bg-rose-500 px-2 py-1 text-[11px] font-semibold text-white shadow-sm shadow-rose-500/30 hover:bg-rose-600'
                            : 'p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500'
                        }`}
                      >
                        {confirmDeleteId === record.id ? (
                          '确认删除?'
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </GlassCard>
  );
}
