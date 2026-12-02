import { createDemoData } from '../data/demoData';
import { createDemoCandidates } from '../data/demoSourcing';
import type { WorkbenchData } from '../types/temu';

const STORAGE_KEY = 'temu_pulse_workbench_v1';

export function loadWorkbenchData(): WorkbenchData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const demo = createDemoData();
      saveWorkbenchData(demo);
      return demo;
    }
    const parsed = JSON.parse(raw) as Partial<WorkbenchData>;
    if (!parsed || !Array.isArray(parsed.stores) || !Array.isArray(parsed.records)) {
      const demo = createDemoData();
      saveWorkbenchData(demo);
      return demo;
    }
    const isDemo = parsed.settings?.isDemoData ?? false;
    return {
      version: parsed.version ?? 1,
      stores: parsed.stores,
      records: parsed.records,
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      candidates: Array.isArray(parsed.candidates)
        ? parsed.candidates
        : isDemo
          ? createDemoCandidates()
          : [],
      settings: {
        currency: parsed.settings?.currency ?? 'USD',
        usdToCnyRate: parsed.settings?.usdToCnyRate ?? 7.22,
        theme: parsed.settings?.theme ?? 'dark',
        includeFrontmatterInMd: parsed.settings?.includeFrontmatterInMd ?? false,
        isDemoData: isDemo,
      },
    };
  } catch {
    return createDemoData();
  }
}

export function saveWorkbenchData(data: WorkbenchData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Failed to persist workbench data:', err);
  }
}

export function validateImportedJson(rawText: string): WorkbenchData {
  const parsed = JSON.parse(rawText) as Partial<WorkbenchData>;
  if (!parsed || !Array.isArray(parsed.stores) || !Array.isArray(parsed.records)) {
    throw new Error('JSON 格式无效：缺少 stores 或 records 数组。');
  }
  return {
    version: parsed.version ?? 1,
    stores: parsed.stores,
    records: parsed.records,
    reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
    candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [],
    settings: {
      currency: parsed.settings?.currency ?? 'USD',
      usdToCnyRate: parsed.settings?.usdToCnyRate ?? 7.22,
      theme: parsed.settings?.theme ?? 'dark',
      includeFrontmatterInMd: parsed.settings?.includeFrontmatterInMd ?? false,
      isDemoData: false,
    },
  };
}
