import { Globe, Loader2, Plus, Sparkles, Wand2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  ApiIntegrationConfig,
  FulfillmentMode,
  ProductCandidate,
  SourcingStatus,
  Store,
} from '../types/temu';
import {
  extractCandidateFromTextWithAi,
  fetchProductsFromDataApi,
} from '../utils/sourcingApi';
import { SOURCING_STATUS_META } from '../utils/sourcing';
import { Modal } from './ui/Modal';

interface CandidateModalProps {
  open: boolean;
  initialTab?: 'manual' | 'ai_extract' | 'api_fetch';
  onClose: () => void;
  stores: Store[];
  defaultStoreId: string;
  apiConfig: ApiIntegrationConfig;
  onAddCandidates: (items: ProductCandidate[]) => void;
  onOpenApiConfig: () => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

export function CandidateModal({
  open,
  initialTab = 'manual',
  onClose,
  stores,
  defaultStoreId,
  apiConfig,
  onAddCandidates,
  onOpenApiConfig,
  onNotify,
}: CandidateModalProps) {
  const [tab, setTab] = useState<'manual' | 'ai_extract' | 'api_fetch'>(initialTab);

  // Manual form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('家居收纳');
  const [storeId, setStoreId] = useState(
    defaultStoreId !== 'all' ? defaultStoreId : (stores[0]?.id ?? '')
  );
  const [status, setStatus] = useState<SourcingStatus>('research');
  const [mode, setMode] = useState<FulfillmentMode>('semi_managed');
  const [priceUsd, setPriceUsd] = useState('19.99');
  const [supplyCny, setSupplyCny] = useState('55');
  const [costCny, setCostCny] = useState('26');
  const [weightGrams, setWeightGrams] = useState('380');
  const [estSales, setEstSales] = useState('1800');
  const [reviewCount, setReviewCount] = useState('160');
  const [sourceUrl, setSourceUrl] = useState('');
  const [tagsText, setTagsText] = useState('蓝海测款, 轻小件');

  // AI Extract
  const [rawText, setRawText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Data API Fetch
  const [query, setQuery] = useState('');
  const [apiLoading, setApiLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [fetchedList, setFetchedList] = useState<ProductCandidate[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setAiError(null);
    setApiError(null);
    setStoreId(defaultStoreId !== 'all' ? defaultStoreId : (stores[0]?.id ?? ''));
  }, [open, initialTab, defaultStoreId, stores]);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const pUsd = Math.max(0.5, Number(priceUsd) || 19.99);
    const candidate: ProductCandidate = {
      id: `cand-${Date.now()}`,
      title: title.trim(),
      category: category.trim() || '未分类',
      targetStoreId: storeId || stores[0]?.id || '',
      status,
      sourceUrl: sourceUrl.trim() || undefined,
      competitorPriceUsd: pUsd,
      estMonthlySales: Math.max(0, Math.round(Number(estSales) || 0)),
      reviewCount: Math.max(0, Math.round(Number(reviewCount) || 0)),
      rating: 4.5,
      tags: tagsText
        .split(/[,，\s]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 5),
      costModel: {
        fulfillmentMode: mode,
        sellingPriceUsd: pUsd,
        supplyPriceCny: mode === 'fully_managed' ? Math.max(1, Number(supplyCny) || 50) : 0,
        costCny: Math.max(0.5, Number(costCny) || 20),
        weightGrams: Math.max(20, Math.round(Number(weightGrams) || 350)),
        shippingCostPerKgCny: mode === 'fully_managed' ? 8 : 22,
        lastMileUsd: mode === 'fully_managed' ? 0 : 4.8,
        platformFeePct: mode === 'fully_managed' ? 0 : 4,
        refundRatePct: 3.5,
        targetTacosPct: 14,
      },
      scores: {
        demand: 7,
        competition: 7,
        margin: 7,
        logistics: 7,
        compliance: 7,
      },
      notes: '',
      createdAt: now,
      updatedAt: now,
    };
    onAddCandidates([candidate]);
    setTitle('');
    setSourceUrl('');
    onNotify(`已添加候选选品「${candidate.title}」`, 'success');
    onClose();
  };

  const handleAiExtract = async () => {
    if (!rawText.trim()) {
      setAiError('请先粘贴商品详情文案、竞品信息或评论片段。');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const candidate = await extractCandidateFromTextWithAi({
        config: apiConfig,
        rawText,
        defaultStoreId: storeId || stores[0]?.id || '',
      });
      onAddCandidates([candidate]);
      setRawText('');
      onNotify(`AI 已提取并入池「${candidate.title}」`, 'success');
      onClose();
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 提取失败');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDataFetch = async () => {
    setApiLoading(true);
    setApiError(null);
    setFetchedList([]);
    try {
      const items = await fetchProductsFromDataApi({
        config: apiConfig,
        query,
        defaultStoreId: storeId || stores[0]?.id || '',
      });
      setFetchedList(items);
      setSelectedIds(new Set(items.map((i) => i.id)));
    } catch (err) {
      setApiError(err instanceof Error ? err.message : '数据接口请求失败');
    } finally {
      setApiLoading(false);
    }
  };

  const handleImportFetched = () => {
    const picked = fetchedList.filter((i) => selectedIds.has(i.id));
    if (picked.length === 0) return;
    onAddCandidates(picked);
    onNotify(`已从数据 API 批量导入 ${picked.length} 款候选商品`, 'success');
    setFetchedList([]);
    onClose();
  };

  const inputCls =
    'mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none';

  const isDirty = Boolean(title.trim() || sourceUrl.trim() || rawText.trim() || fetchedList.length > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="添加选品到实验室"
      subtitle="支持手动建品、AI 从竞品文案智能提取，或调用自定义数据 API 批量拉取"
      maxWidthClass="max-w-3xl"
      isDirty={isDirty}
    >
      <div className="space-y-4">
        {/* Mode tabs */}
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100/80 dark:bg-white/5 p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-all cursor-pointer ${
              tab === 'manual'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            手动新建选品
          </button>
          <button
            type="button"
            onClick={() => setTab('ai_extract')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-all cursor-pointer ${
              tab === 'ai_extract'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            AI 文案智能建品
          </button>
          <button
            type="button"
            onClick={() => setTab('api_fetch')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-all cursor-pointer ${
              tab === 'api_fetch'
                ? 'bg-cyan-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            数据 API 检索导入
          </button>
        </div>

        {/* Tab 1: Manual */}
        {tab === 'manual' && (
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  候选商品标题 *
                </label>
                <input
                  type="text"
                  required
                  placeholder="例如：不锈钢免打孔磁吸刀架（加厚磨砂款）"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  所属类目
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  目标店铺
                </label>
                <select
                  value={storeId}
                  onChange={(e) => setStoreId(e.target.value)}
                  className={inputCls}
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  履约模式
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as FulfillmentMode)}
                  className={inputCls}
                >
                  <option value="semi_managed" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">半托管</option>
                  <option value="fully_managed" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">全托管</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  当前阶段
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SourcingStatus)}
                  className={inputCls}
                >
                  {(Object.keys(SOURCING_STATUS_META) as SourcingStatus[]).map((k) => (
                    <option key={k} value={k} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {SOURCING_STATUS_META[k].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  竞品参考价 (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={priceUsd}
                  onChange={(e) => setPriceUsd(e.target.value)}
                  className={`${inputCls} font-mono-num`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {mode === 'fully_managed' && (
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    全托管供货价 (CNY)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={supplyCny}
                    onChange={(e) => setSupplyCny(e.target.value)}
                    className={`${inputCls} font-mono-num`}
                  />
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  采购成本 (CNY)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={costCny}
                  onChange={(e) => setCostCny(e.target.value)}
                  className={`${inputCls} font-mono-num`}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  预估重量 (g)
                </label>
                <input
                  type="number"
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(e.target.value)}
                  className={`${inputCls} font-mono-num`}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  竞品月销量
                </label>
                <input
                  type="number"
                  value={estSales}
                  onChange={(e) => setEstSales(e.target.value)}
                  className={`${inputCls} font-mono-num`}
                />
              </div>
              {mode === 'semi_managed' && (
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    竞品评论数
                  </label>
                  <input
                    type="number"
                    value={reviewCount}
                    onChange={(e) => setReviewCount(e.target.value)}
                    className={`${inputCls} font-mono-num`}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  参考链接（Temu / Amazon / 1688，可选）
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  标签（逗号分隔）
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  className={inputCls}
                />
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
                type="submit"
                className="rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-500/25 hover:brightness-110 cursor-pointer"
              >
                加入选品池
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: AI Text Extraction */}
        {tab === 'ai_extract' && (
          <div className="space-y-3.5">
            {!apiConfig.aiApiKey.trim() && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-600 dark:text-amber-300">
                <span>尚未配置 AI API Key，请先填写 DeepSeek / OpenAI / Gemini 接口密钥。</span>
                <button
                  type="button"
                  onClick={onOpenApiConfig}
                  className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-1 font-semibold text-white cursor-pointer"
                >
                  去配置 API
                </button>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                粘贴任意 Temu / Amazon / 1688 商品标题、价格、卖点或差评片段
              </label>
              <textarea
                rows={7}
                placeholder="例如：Portable Mini Blender $18.99, 4500+ sold, 320 reviews, 4.4 stars. 买家差评抱怨刀片清洗不方便、电池不耐用..."
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                className={`${inputCls} leading-relaxed`}
              />
            </div>

            {aiError && (
              <div className="rounded-xl bg-rose-500/15 px-3.5 py-2 text-xs text-rose-500">
                {aiError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] text-slate-400">
                当前模型：<span className="font-mono-num">{apiConfig.aiModel || '未配置'}</span>
              </div>
              <button
                type="button"
                onClick={handleAiExtract}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-500/25 hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {aiLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{aiLoading ? 'AI 解析入池中...' : 'AI 自动提取并入池'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Custom Data API Fetch */}
        {tab === 'api_fetch' && (
          <div className="space-y-3.5">
            {!apiConfig.dataApiUrl.trim() && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-600 dark:text-cyan-300">
                <span>尚未配置自定义选品数据 API Endpoint，请先在接口配置中填写接口地址。</span>
                <button
                  type="button"
                  onClick={onOpenApiConfig}
                  className="shrink-0 rounded-lg bg-cyan-500 px-2.5 py-1 font-semibold text-white cursor-pointer"
                >
                  配置数据接口
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="输入检索关键词（如：kitchen organizer / camping light）..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleDataFetch();
                  }
                }}
                className={`${inputCls} mt-0 flex-1`}
              />
              <button
                type="button"
                onClick={handleDataFetch}
                disabled={apiLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-600 disabled:opacity-50 cursor-pointer"
              >
                {apiLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Globe className="h-3.5 w-3.5" />
                )}
                <span>拉取选品</span>
              </button>
            </div>

            {apiError && (
              <div className="rounded-xl bg-rose-500/15 px-3.5 py-2 text-xs text-rose-500">
                {apiError}
              </div>
            )}

            {fetchedList.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  已返回 {fetchedList.length} 条商品，勾选要导入的候选品：
                </div>
                <div className="max-h-[240px] space-y-2 overflow-y-auto pr-1">
                  {fetchedList.map((item) => {
                    const checked = selectedIds.has(item.id);
                    return (
                      <label
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3 py-2 text-xs cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = new Set(selectedIds);
                              if (checked) next.delete(item.id);
                              else next.add(item.id);
                              setSelectedIds(next);
                            }}
                            className="accent-cyan-500"
                          />
                          <div className="truncate font-medium text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                        </div>
                        <div className="shrink-0 font-mono-num text-[11px] text-slate-400">
                          ${item.competitorPriceUsd.toFixed(2)} · 月销 {item.estMonthlySales}
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleImportFetched}
                    className="rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    导入选中的 {selectedIds.size} 款商品
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
