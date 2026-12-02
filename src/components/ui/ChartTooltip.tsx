import type { CurrencyCode } from '../../types/temu';

interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  payload?: { date?: string };
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  currency: CurrencyCode;
}

function formatSeriesValue(value: number, name: string, dataKey: string, currency: CurrencyCode): string {
  if (!Number.isFinite(value)) return '-';
  const k = dataKey.toLowerCase();
  if (k === 'roas' || name.includes('ROAS') || name.includes('(x)')) {
    return `${value.toFixed(2)}x`;
  }
  if (
    k === 'ctr' ||
    k === 'cvr' ||
    k === 'adctr' ||
    k === 'adcvr' ||
    k === 'acos' ||
    k === 'tacos' ||
    name.includes('%')
  ) {
    return `${value.toFixed(2)}%`;
  }
  if (
    k.includes('gmv') ||
    k.includes('spend') ||
    k === 'cpc' ||
    name.includes('USD') ||
    name.includes('CNY')
  ) {
    const sym = currency === 'CNY' ? '¥' : '$';
    return `${sym}${value.toLocaleString('en-US', {
      minimumFractionDigits: Math.abs(value) < 100 ? 2 : 0,
      maximumFractionDigits: Math.abs(value) < 100 ? 2 : 0,
    })}`;
  }
  return Math.round(value).toLocaleString('en-US');
}

export function ChartTooltip({ active, payload, label, currency }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const fullDate = payload[0]?.payload?.date;
  const displayLabel = fullDate && label !== fullDate ? `${fullDate}` : label;

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-slate-900/95 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 shadow-xl backdrop-blur-md">
      <div className="mb-1.5 font-mono-num text-[11px] font-bold text-slate-500 dark:text-slate-400">
        {displayLabel}
      </div>
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const name = String(entry.name ?? entry.dataKey ?? '');
          const dataKey = String(entry.dataKey ?? '');
          const num = Number(entry.value ?? 0);
          return (
            <div key={`${dataKey}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || '#FF6A00' }}
                />
                <span>{name}</span>
              </span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                {formatSeriesValue(num, name, dataKey, currency)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
