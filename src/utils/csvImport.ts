import * as XLSX from 'xlsx';
import type { DailyMetricRecord, Store } from '../types/temu';

export interface FieldDef {
  key: keyof RawImportRow;
  label: string;
  required?: boolean;
  aliases: string[];
}

export interface RawImportRow {
  date: string;
  storeName: string;
  impressions: number;
  clicks: number;
  addToCart: number;
  orders: number;
  unitsSold: number;
  gmvUsd: number;
  refundOrders: number;
  refundAmountUsd: number;
  adSpendUsd: number;
  adImpressions: number;
  adClicks: number;
  adOrders: number;
  adGmvUsd: number;
}

export const IMPORT_FIELDS: FieldDef[] = [
  { key: 'date', label: '日期 (YYYY-MM-DD)', required: true, aliases: ['date', '日期', '统计日期', '时间', 'day'] },
  { key: 'storeName', label: '店铺名称', aliases: ['store', 'storename', '店铺', '店铺名称', '站点', 'shop'] },
  { key: 'impressions', label: '商品曝光量', required: true, aliases: ['impressions', 'imp', '曝光', '曝光量', '商品曝光', '浏览曝光'] },
  { key: 'clicks', label: '商品点击量/访客', required: true, aliases: ['clicks', 'uv', 'visitors', '点击', '点击量', '访客', '访客数'] },
  { key: 'addToCart', label: '加购人数/次数', aliases: ['addtocart', 'atc', '加购', '加购数', '加入购物车'] },
  { key: 'orders', label: '有效订单数', required: true, aliases: ['orders', '订单', '订单数', '有效订单', '支付订单'] },
  { key: 'unitsSold', label: '销售件数', aliases: ['units', 'unitssold', '销量', '件数', '销售件数', 'qty'] },
  { key: 'gmvUsd', label: '销售额 GMV (USD)', required: true, aliases: ['gmv', 'gmvusd', 'revenue', 'sales', '销售额', '成交额', '营业额'] },
  { key: 'refundOrders', label: '退款订单数', aliases: ['refundorders', '退款单数', '退款订单', '售后单数'] },
  { key: 'refundAmountUsd', label: '退款金额 (USD)', aliases: ['refundamount', 'refundusd', '退款金额', '退款额', '售后金额'] },
  { key: 'adSpendUsd', label: '广告花费 (USD)', aliases: ['adspend', 'spend', '广告花费', '广告消耗', '推广花费'] },
  { key: 'adImpressions', label: '广告曝光量', aliases: ['adimpressions', 'adimp', '广告曝光', '推广曝光'] },
  { key: 'adClicks', label: '广告点击量', aliases: ['adclicks', '广告点击', '推广点击'] },
  { key: 'adOrders', label: '广告订单数', aliases: ['adorders', '广告订单', '广告成交单'] },
  { key: 'adGmvUsd', label: '广告销售额 (USD)', aliases: ['adgmv', 'adsales', '广告销售额', '广告gmv', '广告成交额'] },
];

export interface ParsedSheet {
  headers: string[];
  rows: Record<string, unknown>[];
  suggestedMapping: Partial<Record<keyof RawImportRow, string>>;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[\s_()（）\-/]+/g, '');
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedSheet> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  if (!firstSheet) throw new Error('未能读取到有效工作表。');

  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
  if (jsonRows.length === 0) throw new Error('表格为空，请先填入数据行。');

  const headers = Object.keys(jsonRows[0]);
  const suggestedMapping: Partial<Record<keyof RawImportRow, string>> = {};

  for (const field of IMPORT_FIELDS) {
    const matched = headers.find((h) => {
      const nh = normalizeHeader(h);
      return field.aliases.some((alias) => nh === normalizeHeader(alias) || nh.includes(normalizeHeader(alias)));
    });
    if (matched) {
      suggestedMapping[field.key] = matched;
    }
  }

  return { headers, rows: jsonRows, suggestedMapping };
}

function parseDateValue(val: unknown): string | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(val ?? '').trim();
  if (!str) return null;
  // Handle Excel serial date numbers
  if (/^\d{5}$/.test(str)) {
    const serial = Number(str);
    const utcDays = serial - 25569;
    const dt = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const normalized = str.replace(/[./年]/g, '-').replace(/[月日]/g, '').replace(/\s.*$/, '');
  const parts = normalized.split('-').filter(Boolean);
  if (parts.length === 3) {
    const [y, m, d] = parts;
    if (y.length === 4) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  return null;
}

function parseNum(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val ?? '').replace(/[$¥€£,\s%]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export function buildRecordsFromMapping(params: {
  rows: Record<string, unknown>[];
  mapping: Partial<Record<keyof RawImportRow, string>>;
  fallbackStoreId: string;
  stores: Store[];
}): { records: DailyMetricRecord[]; skippedCount: number } {
  const { rows, mapping, fallbackStoreId, stores } = params;
  const records: DailyMetricRecord[] = [];
  let skippedCount = 0;

  for (const row of rows) {
    const dateHeader = mapping.date;
    const dateStr = dateHeader ? parseDateValue(row[dateHeader]) : null;
    if (!dateStr) {
      skippedCount++;
      continue;
    }

    let storeId = fallbackStoreId;
    if (mapping.storeName) {
      const rawStoreName = String(row[mapping.storeName] ?? '').trim();
      if (rawStoreName) {
        const matchedStore = stores.find(
          (s) => s.name === rawStoreName || s.name.includes(rawStoreName) || rawStoreName.includes(s.name)
        );
        if (matchedStore) storeId = matchedStore.id;
      }
    }

    const num = (k: keyof RawImportRow) => {
      const col = mapping[k];
      return col ? parseNum(row[col]) : 0;
    };

    const orders = Math.round(num('orders'));
    const unitsSold = Math.round(num('unitsSold')) || orders;

    records.push({
      id: `${dateStr}__${storeId}`,
      date: dateStr,
      storeId,
      impressions: Math.round(num('impressions')),
      clicks: Math.round(num('clicks')),
      addToCart: Math.round(num('addToCart')),
      orders,
      unitsSold,
      gmvUsd: Number(num('gmvUsd').toFixed(2)),
      refundOrders: Math.round(num('refundOrders')),
      refundAmountUsd: Number(num('refundAmountUsd').toFixed(2)),
      adSpendUsd: Number(num('adSpendUsd').toFixed(2)),
      adImpressions: Math.round(num('adImpressions')),
      adClicks: Math.round(num('adClicks')),
      adOrders: Math.round(num('adOrders')),
      adGmvUsd: Number(num('adGmvUsd').toFixed(2)),
      updatedAt: new Date().toISOString(),
    });
  }

  return { records, skippedCount };
}

export function downloadImportTemplate(stores: Store[]): void {
  const sampleStore = stores[0]?.name ?? '美区家居旗舰店';
  const today = new Date().toISOString().slice(0, 10);
  const sampleRows = [
    {
      '日期': today,
      '店铺名称': sampleStore,
      '曝光量': 152000,
      '点击量': 5480,
      '加购数': 910,
      '有效订单数': 285,
      '销售件数': 342,
      '销售额GMV(USD)': 8120.5,
      '退款订单数': 7,
      '退款金额(USD)': 182.0,
      '广告花费(USD)': 760.0,
      '广告曝光量': 54000,
      '广告点击量': 2180,
      '广告订单数': 124,
      '广告销售额(USD)': 3580.0,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Temu每日数据模板');
  XLSX.writeFile(wb, 'Temu_每日运营数据导入模板.xlsx');
}
