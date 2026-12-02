import { Download, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import type { DailyMetricRecord, Store } from '../types/temu';
import {
  buildRecordsFromMapping,
  downloadImportTemplate,
  IMPORT_FIELDS,
  parseSpreadsheetFile,
  type ParsedSheet,
  type RawImportRow,
} from '../utils/csvImport';
import { Modal } from './ui/Modal';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  stores: Store[];
  onImportRecords: (records: DailyMetricRecord[], overwriteExisting: boolean) => void;
}

export function ImportModal({
  open,
  onClose,
  stores,
  onImportRecords,
}: ImportModalProps) {
  const [parsed, setParsed] = useState<ParsedSheet | null>(null);
  const [mapping, setMapping] = useState<Partial<Record<keyof RawImportRow, string>>>({});
  const [fallbackStoreId, setFallbackStoreId] = useState<string>(stores[0]?.id ?? '');
  const [overwrite, setOverwrite] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const sheet = await parseSpreadsheetFile(file);
      setParsed(sheet);
      setMapping(sheet.suggestedMapping);
    } catch (err) {
      setError(err instanceof Error ? err.message : '解析文件失败，请检查文件格式。');
    }
  };

  const handleConfirm = () => {
    if (!parsed) return;
    if (!mapping.date) {
      setError('请至少映射「日期」列。');
      return;
    }
    const { records, skippedCount } = buildRecordsFromMapping({
      rows: parsed.rows,
      mapping,
      fallbackStoreId: fallbackStoreId || stores[0]?.id || '',
      stores,
    });
    if (records.length === 0) {
      setError(`未能解析出有效数据行（跳过 ${skippedCount} 行），请检查日期格式是否为 YYYY-MM-DD。`);
      return;
    }
    onImportRecords(records, overwrite);
    setParsed(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="批量导入 CSV / Excel 数据"
      subtitle="支持 Temu 卖家中心导出表格或自定义表格，自动智能匹配列名"
      maxWidthClass="max-w-3xl"
      isDirty={Boolean(parsed)}
    >
      <div className="space-y-5">
        {/* Upload & Template Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-orange-500/40 bg-orange-500/[0.06] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-500">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                选择 .xlsx / .xls / .csv 文件
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                全部解析均在本地浏览器完成，数据不会上传至任何服务器
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadImportTemplate(stores)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-orange-500/40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-cyan-500" />
              下载标准模板
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer hover:brightness-110">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>选择表格文件</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFile}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500">
            {error}
          </div>
        )}

        {parsed && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  默认归属店铺（当表格无店铺列或未匹配时）
                </label>
                <select
                  value={fallbackStoreId}
                  onChange={(e) => setFallbackStoreId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer w-full">
                  <input
                    type="checkbox"
                    checked={overwrite}
                    onChange={(e) => setOverwrite(e.target.checked)}
                    className="accent-orange-500"
                  />
                  <span>同日期同店铺冲突时覆盖旧数据</span>
                </label>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  字段列映射（已识别 {parsed.rows.length} 行数据）
                </span>
                <span className="text-slate-400">带 * 为推荐核心字段</span>
              </div>
              <div className="grid max-h-[260px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {IMPORT_FIELDS.map((field) => (
                  <div
                    key={field.key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] px-3 py-2"
                  >
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {field.label}
                      {field.required && <span className="ml-0.5 text-orange-500">*</span>}
                    </span>
                    <select
                      value={mapping[field.key] ?? ''}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: e.target.value || undefined,
                        }))
                      }
                      className="max-w-[160px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="">-- 不导入 --</option>
                      {parsed.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-500/25 hover:brightness-110 cursor-pointer"
              >
                确认导入 {parsed.rows.length} 行数据
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
