import { AlertTriangle, Calculator, CopyCheck, Save } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { CurrencyCode, DailyMetricRecord, Store } from '../types/temu';
import { computeRecordDerived, formatMoney, formatPct, getTodayStr } from '../utils/metrics';
import { Modal } from './ui/Modal';

interface DailyDataModalProps {
  open: boolean;
  onClose: () => void;
  stores: Store[];
  existingRecords: DailyMetricRecord[];
  editingRecord: DailyMetricRecord | null;
  defaultStoreId: string;
  currency: CurrencyCode;
  rate: number;
  onSave: (record: DailyMetricRecord) => void;
}

interface FormState {
  date: string;
  storeId: string;
  impressions: string;
  clicks: string;
  addToCart: string;
  orders: string;
  unitsSold: string;
  gmv: string;
  refundOrders: string;
  refundAmount: string;
  adSpend: string;
  adImpressions: string;
  adClicks: string;
  adOrders: string;
  adGmv: string;
}

function toDisplayMoney(usd: number, currency: CurrencyCode, rate: number): string {
  const val = currency === 'CNY' ? usd * rate : usd;
  return val ? val.toFixed(2) : '';
}

function toUsd(valStr: string, currency: CurrencyCode, rate: number): number {
  const n = Math.max(0, Number(valStr) || 0);
  return currency === 'CNY' ? Number((n / rate).toFixed(2)) : Number(n.toFixed(2));
}

function toInt(valStr: string): number {
  return Math.max(0, Math.round(Number(valStr) || 0));
}

export function DailyDataModal({
  open,
  onClose,
  stores,
  existingRecords,
  editingRecord,
  defaultStoreId,
  currency,
  rate,
  onSave,
}: DailyDataModalProps) {
  const [form, setForm] = useState<FormState>({
    date: getTodayStr(),
    storeId: stores[0]?.id ?? '',
    impressions: '0',
    clicks: '0',
    addToCart: '0',
    orders: '0',
    unitsSold: '0',
    gmv: '0',
    refundOrders: '0',
    refundAmount: '0',
    adSpend: '0',
    adImpressions: '0',
    adClicks: '0',
    adOrders: '0',
    adGmv: '0',
  });

  const [initialSignature, setInitialSignature] = useState('');

  useEffect(() => {
    if (!open) return;
    let nextForm: FormState;
    if (editingRecord) {
      nextForm = {
        date: editingRecord.date,
        storeId: editingRecord.storeId,
        impressions: String(editingRecord.impressions),
        clicks: String(editingRecord.clicks),
        addToCart: String(editingRecord.addToCart),
        orders: String(editingRecord.orders),
        unitsSold: String(editingRecord.unitsSold),
        gmv: toDisplayMoney(editingRecord.gmvUsd, currency, rate),
        refundOrders: editingRecord.refundOrders ? String(editingRecord.refundOrders) : '',
        refundAmount: toDisplayMoney(editingRecord.refundAmountUsd, currency, rate),
        adSpend: toDisplayMoney(editingRecord.adSpendUsd, currency, rate),
        adImpressions: editingRecord.adImpressions ? String(editingRecord.adImpressions) : '',
        adClicks: editingRecord.adClicks ? String(editingRecord.adClicks) : '',
        adOrders: editingRecord.adOrders ? String(editingRecord.adOrders) : '',
        adGmv: toDisplayMoney(editingRecord.adGmvUsd, currency, rate),
      };
    } else {
      const targetStore =
        defaultStoreId !== 'all' && stores.some((s) => s.id === defaultStoreId)
          ? defaultStoreId
          : (stores[0]?.id ?? '');
      nextForm = {
        date: getTodayStr(),
        storeId: targetStore,
        impressions: '',
        clicks: '',
        addToCart: '',
        orders: '',
        unitsSold: '',
        gmv: '',
        refundOrders: '',
        refundAmount: '',
        adSpend: '',
        adImpressions: '',
        adClicks: '',
        adOrders: '',
        adGmv: '',
      };
    }
    setForm(nextForm);
    setInitialSignature(JSON.stringify(nextForm));
  }, [open, editingRecord, defaultStoreId, stores, currency, rate]);

  const isDirty = useMemo(
    () => Boolean(initialSignature) && JSON.stringify(form) !== initialSignature,
    [form, initialSignature]
  );

  const latestStoreRecord = useMemo(() => {
    const matches = existingRecords
      .filter((r) => r.storeId === form.storeId)
      .sort((a, b) => b.date.localeCompare(a.date));
    return matches[0] ?? null;
  }, [existingRecords, form.storeId]);

  const handleApplyPreviousRecord = () => {
    if (!latestStoreRecord) return;
    setForm((prev) => ({
      ...prev,
      impressions: String(latestStoreRecord.impressions),
      clicks: String(latestStoreRecord.clicks),
      addToCart: String(latestStoreRecord.addToCart),
      orders: String(latestStoreRecord.orders),
      unitsSold: String(latestStoreRecord.unitsSold),
      gmv: toDisplayMoney(latestStoreRecord.gmvUsd, currency, rate),
      refundOrders: latestStoreRecord.refundOrders ? String(latestStoreRecord.refundOrders) : '',
      refundAmount: toDisplayMoney(latestStoreRecord.refundAmountUsd, currency, rate),
      adSpend: toDisplayMoney(latestStoreRecord.adSpendUsd, currency, rate),
      adImpressions: latestStoreRecord.adImpressions ? String(latestStoreRecord.adImpressions) : '',
      adClicks: latestStoreRecord.adClicks ? String(latestStoreRecord.adClicks) : '',
      adOrders: latestStoreRecord.adOrders ? String(latestStoreRecord.adOrders) : '',
      adGmv: toDisplayMoney(latestStoreRecord.adGmvUsd, currency, rate),
    }));
  };

  const logicWarnings = useMemo(() => {
    const list: string[] = [];
    const imp = toInt(form.impressions);
    const clk = toInt(form.clicks);
    const ord = toInt(form.orders);
    const gmv = toUsd(form.gmv, currency, rate);
    const adGmv = toUsd(form.adGmv, currency, rate);
    if (imp > 0 && clk > imp) list.push('点击量大于曝光量');
    if (clk > 0 && ord > clk) list.push('有效订单数大于点击量');
    if (gmv > 0 && adGmv > gmv) list.push('广告销售额大于总 GMV');
    return list;
  }, [form.impressions, form.clicks, form.orders, form.gmv, form.adGmv, currency, rate]);

  const conflictExists = useMemo(() => {
    if (editingRecord) return false;
    return existingRecords.some(
      (r) => r.date === form.date && r.storeId === form.storeId
    );
  }, [editingRecord, existingRecords, form.date, form.storeId]);

  const previewDerived = useMemo(() => {
    const store = stores.find((s) => s.id === form.storeId);
    return computeRecordDerived(
      {
        impressions: toInt(form.impressions),
        clicks: toInt(form.clicks),
        addToCart: toInt(form.addToCart),
        orders: toInt(form.orders),
        gmvUsd: toUsd(form.gmv, currency, rate),
        refundOrders: toInt(form.refundOrders),
        refundAmountUsd: toUsd(form.refundAmount, currency, rate),
        adSpendUsd: toUsd(form.adSpend, currency, rate),
        adImpressions: toInt(form.adImpressions),
        adClicks: toInt(form.adClicks),
        adOrders: toInt(form.adOrders),
        adGmvUsd: toUsd(form.adGmv, currency, rate),
      },
      store?.defaultMarginRate ?? 0.24
    );
  }, [form, stores, currency, rate]);

  const updateField = (key: keyof FormState, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.date || !form.storeId) return;
    const orders = toInt(form.orders);
    const record: DailyMetricRecord = {
      id: `${form.date}__${form.storeId}`,
      date: form.date,
      storeId: form.storeId,
      impressions: toInt(form.impressions),
      clicks: toInt(form.clicks),
      addToCart: toInt(form.addToCart),
      orders,
      unitsSold: toInt(form.unitsSold) || orders,
      gmvUsd: toUsd(form.gmv, currency, rate),
      refundOrders: toInt(form.refundOrders),
      refundAmountUsd: toUsd(form.refundAmount, currency, rate),
      adSpendUsd: toUsd(form.adSpend, currency, rate),
      adImpressions: toInt(form.adImpressions),
      adClicks: toInt(form.adClicks),
      adOrders: toInt(form.adOrders),
      adGmvUsd: toUsd(form.adGmv, currency, rate),
      updatedAt: new Date().toISOString(),
    };
    onSave(record);
    onClose();
  };

  const moneyUnit = currency === 'CNY' ? 'CNY ¥' : 'USD $';
  const inputCls =
    'mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-3 py-2 font-mono-num text-sm text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none';
  const labelCls = 'block text-xs font-medium text-slate-600 dark:text-slate-300';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingRecord ? '编辑每日经营数据' : '录入每日经营日报'}
      subtitle={`金额字段当前按 ${moneyUnit} 录入（内部自动按汇率换算存储，随时切换显示币种）`}
      maxWidthClass="max-w-3xl"
      isDirty={isDirty}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {!editingRecord && latestStoreRecord && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/[0.07] px-3.5 py-2 text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              想省去重复输入？可沿用最近一条（<span className="font-mono-num font-semibold">{latestStoreRecord.date}</span>）同店数据再微调。
            </span>
            <button
              type="button"
              onClick={handleApplyPreviousRecord}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-white/80 dark:bg-white/10 px-2.5 py-1 font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/15 transition-colors cursor-pointer shrink-0"
            >
              <CopyCheck className="h-3.5 w-3.5" />
              沿用最近数值
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>统计日期</label>
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => updateField('date', e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>所属店铺</label>
            <select
              value={form.storeId}
              onChange={(e) => updateField('storeId', e.target.value)}
              className={inputCls}
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                  {s.name} ({s.region})
                </option>
              ))}
            </select>
          </div>
        </div>

        {conflictExists && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300">
            提示：该日期与店铺已存在一条数据，提交保存将会覆盖更新原有记录。
          </div>
        )}

        {logicWarnings.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>请核对逻辑关系：{logicWarnings.join('、')}（不影响保存，可确认无误后提交）</span>
          </div>
        )}

        {/* Section 1: Traffic & Orders */}
        <div>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-orange-500">
            1. 曝光、转化与订单情况
          </h4>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className={labelCls}>商品曝光量</label>
              <input
                type="number"
                min="0"
                required
                placeholder="145000"
                value={form.impressions}
                onChange={(e) => updateField('impressions', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>点击量 / 访客</label>
              <input
                type="number"
                min="0"
                required
                placeholder="5200"
                value={form.clicks}
                onChange={(e) => updateField('clicks', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>加购数</label>
              <input
                type="number"
                min="0"
                placeholder="860"
                value={form.addToCart}
                onChange={(e) => updateField('addToCart', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>有效订单数</label>
              <input
                type="number"
                min="0"
                required
                placeholder="260"
                value={form.orders}
                onChange={(e) => updateField('orders', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>销售件数</label>
              <input
                type="number"
                min="0"
                placeholder="自动=订单数"
                value={form.unitsSold}
                onChange={(e) => updateField('unitsSold', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>销售额 GMV ({moneyUnit})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                placeholder="7450.00"
                value={form.gmv}
                onChange={(e) => updateField('gmv', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>退款订单数</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.refundOrders}
                onChange={(e) => updateField('refundOrders', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>退款金额 ({moneyUnit})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={form.refundAmount}
                onChange={(e) => updateField('refundAmount', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Ads */}
        <div>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-violet-400">
            2. 每日广告投放情况
          </h4>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div>
              <label className={labelCls}>广告花费 ({moneyUnit})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="680.00"
                value={form.adSpend}
                onChange={(e) => updateField('adSpend', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>广告销售额 ({moneyUnit})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="3200.00"
                value={form.adGmv}
                onChange={(e) => updateField('adGmv', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>广告订单数</label>
              <input
                type="number"
                min="0"
                placeholder="112"
                value={form.adOrders}
                onChange={(e) => updateField('adOrders', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>广告曝光量</label>
              <input
                type="number"
                min="0"
                placeholder="48000"
                value={form.adImpressions}
                onChange={(e) => updateField('adImpressions', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>广告点击量</label>
              <input
                type="number"
                min="0"
                placeholder="1900"
                value={form.adClicks}
                onChange={(e) => updateField('adClicks', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        {/* Live Calculation Preview */}
        <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.03] p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Calculator className="h-3.5 w-3.5 text-cyan-500" />
            <span>实时指标试算预览</span>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 text-xs">
            <div>
              <div className="text-slate-400">CTR</div>
              <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                {formatPct(previewDerived.ctr)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">CVR</div>
              <div className="font-mono-num font-bold text-cyan-500">
                {formatPct(previewDerived.cvr)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">客单 AOV</div>
              <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                {formatMoney(previewDerived.aovUsd, currency, rate)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">ROAS</div>
              <div className="font-mono-num font-bold text-orange-500">
                {previewDerived.roas.toFixed(2)}x
              </div>
            </div>
            <div>
              <div className="text-slate-400">TACOS</div>
              <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                {formatPct(previewDerived.tacos, 1)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">预估毛利</div>
              <div className="font-mono-num font-bold text-emerald-500">
                {formatMoney(previewDerived.estimatedProfitUsd, currency, rate)}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-500/25 hover:brightness-110 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            保存记录
          </button>
        </div>
      </form>
    </Modal>
  );
}
