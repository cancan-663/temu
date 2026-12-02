import type {
  AiProviderPreset,
  ApiIntegrationConfig,
  ProductAiAnalysis,
  ProductCandidate,
  ProductScores,
} from '../types/temu';
import type { ProductEconomics } from './sourcing';

const API_CONFIG_STORAGE_KEY = 'temu_pulse_api_config_v1';

export const AI_PROVIDER_PRESETS: Record<
  AiProviderPreset,
  { label: string; baseUrl: string; defaultModel: string; hint: string }
> = {
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    hint: '性价比极高，支持浏览器直接跨域调用',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    hint: '官方 Chat Completions 接口',
  },
  gemini: {
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    hint: 'Gemini OpenAI 兼容端点',
  },
  siliconflow: {
    label: '硅基流动 SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    hint: '国内直连稳定，支持 Qwen / DeepSeek 等开源模型',
  },
  custom: {
    label: '自定义兼容接口',
    baseUrl: '',
    defaultModel: '',
    hint: '填写任意支持 /chat/completions 的中转或本地接口',
  },
};

export function loadApiConfig(): ApiIntegrationConfig {
  try {
    const raw = localStorage.getItem(API_CONFIG_STORAGE_KEY);
    if (!raw) {
      return {
        aiProvider: 'deepseek',
        aiBaseUrl: AI_PROVIDER_PRESETS.deepseek.baseUrl,
        aiApiKey: '',
        aiModel: AI_PROVIDER_PRESETS.deepseek.defaultModel,
        dataApiUrl: '',
        dataApiMethod: 'GET',
        dataApiHeaderName: 'Authorization',
        dataApiHeaderValue: '',
        dataApiQueryParam: 'keyword',
      };
    }
    const parsed = JSON.parse(raw) as Partial<ApiIntegrationConfig>;
    return {
      aiProvider: parsed.aiProvider ?? 'deepseek',
      aiBaseUrl: parsed.aiBaseUrl ?? AI_PROVIDER_PRESETS.deepseek.baseUrl,
      aiApiKey: parsed.aiApiKey ?? '',
      aiModel: parsed.aiModel ?? AI_PROVIDER_PRESETS.deepseek.defaultModel,
      dataApiUrl: parsed.dataApiUrl ?? '',
      dataApiMethod: parsed.dataApiMethod ?? 'GET',
      dataApiHeaderName: parsed.dataApiHeaderName ?? 'Authorization',
      dataApiHeaderValue: parsed.dataApiHeaderValue ?? '',
      dataApiQueryParam: parsed.dataApiQueryParam ?? 'keyword',
    };
  } catch {
    return {
      aiProvider: 'deepseek',
      aiBaseUrl: AI_PROVIDER_PRESETS.deepseek.baseUrl,
      aiApiKey: '',
      aiModel: AI_PROVIDER_PRESETS.deepseek.defaultModel,
      dataApiUrl: '',
      dataApiMethod: 'GET',
      dataApiHeaderName: 'Authorization',
      dataApiHeaderValue: '',
      dataApiQueryParam: 'keyword',
    };
  }
}

export function saveApiConfig(config: ApiIntegrationConfig): void {
  try {
    localStorage.setItem(API_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch (err) {
    console.error('Failed to save API config:', err);
  }
}

function normalizeEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  return `${trimmed}/chat/completions`;
}

async function callOpenAiCompatibleChat(
  config: ApiIntegrationConfig,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
  maxTokens = 1000
): Promise<string> {
  if (!config.aiBaseUrl.trim() || !config.aiApiKey.trim()) {
    throw new Error('请先在「API 接口配置」中填写 AI 接口 Base URL 与 API Key。');
  }
  const url = normalizeEndpoint(config.aiBaseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.aiApiKey.trim()}`,
    },
    body: JSON.stringify({
      model: config.aiModel.trim() || 'deepseek-chat',
      messages,
      temperature: 0.4,
      max_tokens: maxTokens,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`AI 接口返回 HTTP ${res.status}: ${errText.slice(0, 180) || res.statusText}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('AI 接口未返回有效文本内容。');
  }
  return content;
}

function extractJsonBlock<T>(raw: string): T | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function testAiConnection(config: ApiIntegrationConfig): Promise<number> {
  const t0 = performance.now();
  await callOpenAiCompatibleChat(
    config,
    [{ role: 'user', content: 'Reply with OK only.' }],
    16
  );
  return Math.round(performance.now() - t0);
}

export async function analyzeProductWithAi(params: {
  config: ApiIntegrationConfig;
  candidate: ProductCandidate;
  economics: ProductEconomics;
  extraReviewsText?: string;
}): Promise<{ analysis: ProductAiAnalysis; suggestedScores?: Partial<ProductScores> }> {
  const { config, candidate, economics, extraReviewsText } = params;
  const systemPrompt =
    '你是一位资深 Temu 跨境电商选品总监，擅长北美/欧洲全托管与半托管选品评估、差评痛点挖掘、合规侵权排查和差异化微创新。请严格输出合法 JSON，不要附加任何多余解释。';

  const userPrompt = `请针对以下 Temu 候选产品做深度选品评估，返回如下结构的 JSON：
{
  "summary": "2-3句核心结论（是否建议做、适合全托管还是半托管）",
  "painPoints": "分点列出竞品常见差评/用户痛点（换行分隔）",
  "risks": "侵权/专利/认证/物流破损等合规与运营风险提示",
  "differentiation": "可落地的低成本微创新与卖点差异化建议",
  "scores": {
    "demand": 1到10整数,
    "competition": 1到10整数(10表示蓝海竞争极低),
    "margin": 1到10整数,
    "logistics": 1到10整数,
    "compliance": 1到10整数
  }
}

商品信息：
- 标题：${candidate.title}
- 类目：${candidate.category}
- 模式：${candidate.costModel.fulfillmentMode === 'fully_managed' ? '全托管' : '半托管'}
- 竞品参考价：$${candidate.competitorPriceUsd}，预估月销：${candidate.estMonthlySales}，评论数：${candidate.reviewCount}，评分：${candidate.rating}
- 核算结果：单件净毛利 $${economics.netProfitUsd.toFixed(2)}（净利率 ${economics.marginPct.toFixed(1)}%），保本 ROAS ${economics.breakEvenRoas.toFixed(2)}x，重量 ${candidate.costModel.weightGrams}g
${extraReviewsText?.trim() ? `- 补充竞品文案/差评参考：\n${extraReviewsText.trim()}` : ''}`;

  const raw = await callOpenAiCompatibleChat(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    1100
  );

  const parsed = extractJsonBlock<{
    summary?: string;
    painPoints?: string;
    risks?: string;
    differentiation?: string;
    scores?: Partial<ProductScores>;
  }>(raw);

  const now = new Date().toISOString();
  if (!parsed) {
    return {
      analysis: {
        summary: raw.slice(0, 600),
        painPoints: '',
        risks: '',
        differentiation: '',
        generatedAt: now,
      },
    };
  }

  const clampScore = (v: unknown) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(10, Math.max(1, n)) : undefined;
  };

  const suggestedScores: Partial<ProductScores> | undefined = parsed.scores
    ? {
        demand: clampScore(parsed.scores.demand),
        competition: clampScore(parsed.scores.competition),
        margin: clampScore(parsed.scores.margin),
        logistics: clampScore(parsed.scores.logistics),
        compliance: clampScore(parsed.scores.compliance),
      }
    : undefined;

  return {
    analysis: {
      summary: String(parsed.summary ?? '').trim(),
      painPoints: String(parsed.painPoints ?? '').trim(),
      risks: String(parsed.risks ?? '').trim(),
      differentiation: String(parsed.differentiation ?? '').trim(),
      generatedAt: now,
    },
    suggestedScores,
  };
}

export async function extractCandidateFromTextWithAi(params: {
  config: ApiIntegrationConfig;
  rawText: string;
  defaultStoreId: string;
}): Promise<ProductCandidate> {
  const { config, rawText, defaultStoreId } = params;
  const systemPrompt =
    '你是 Temu 选品数据提取助手。请从用户粘贴的商品详情页文案、竞品信息或表格文本中，提取结构化选品 JSON。未知数字请做合理保守估算。仅输出 JSON。';

  const userPrompt = `请从以下文本中提取一个候选商品 JSON，格式如下：
{
  "title": "精炼中文商品名称",
  "category": "类目名称",
  "competitorPriceUsd": 19.99,
  "estMonthlySales": 1500,
  "reviewCount": 120,
  "rating": 4.6,
  "weightGrams": 400,
  "costCny": 25,
  "tags": ["标签1", "标签2"],
  "summary": "AI 一句话切入建议",
  "painPoints": "从文本看出的痛点或卖点",
  "risks": "潜在合规或侵权提醒",
  "differentiation": "差异化建议"
}

原始文本：
${rawText.slice(0, 4000)}`;

  const raw = await callOpenAiCompatibleChat(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    900
  );

  const parsed = extractJsonBlock<Record<string, unknown>>(raw);
  if (!parsed) {
    throw new Error('AI 未能返回有效的 JSON 结构，请补充更清晰的商品描述后重试。');
  }

  const now = new Date().toISOString();
  const price = Math.max(1, Number(parsed.competitorPriceUsd) || 19.99);

  return {
    id: `cand-${Date.now()}`,
    title: String(parsed.title || 'AI 提取候选商品'),
    category: String(parsed.category || '未分类'),
    targetStoreId: defaultStoreId,
    status: 'research',
    competitorPriceUsd: price,
    estMonthlySales: Math.max(0, Math.round(Number(parsed.estMonthlySales) || 0)),
    reviewCount: Math.max(0, Math.round(Number(parsed.reviewCount) || 0)),
    rating: Math.min(5, Math.max(1, Number(parsed.rating) || 4.5)),
    tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).slice(0, 5) : ['AI提取'],
    costModel: {
      fulfillmentMode: 'semi_managed',
      sellingPriceUsd: price,
      supplyPriceCny: 0,
      costCny: Math.max(1, Number(parsed.costCny) || 25),
      weightGrams: Math.max(50, Math.round(Number(parsed.weightGrams) || 350)),
      shippingCostPerKgCny: 20,
      lastMileUsd: 4.5,
      platformFeePct: 4,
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
    aiAnalysis: {
      summary: String(parsed.summary || ''),
      painPoints: String(parsed.painPoints || ''),
      risks: String(parsed.risks || ''),
      differentiation: String(parsed.differentiation || ''),
      generatedAt: now,
    },
    notes: '由 AI 从文本自动提取入池，请核对采购成本与重量后进入核价阶段。',
    createdAt: now,
    updatedAt: now,
  };
}

export async function fetchProductsFromDataApi(params: {
  config: ApiIntegrationConfig;
  query: string;
  defaultStoreId: string;
}): Promise<ProductCandidate[]> {
  const { config, query, defaultStoreId } = params;
  const endpoint = config.dataApiUrl.trim();
  if (!endpoint) {
    throw new Error('请先在「API 接口配置」中填写自定义选品数据 API 地址。');
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (config.dataApiHeaderName.trim() && config.dataApiHeaderValue.trim()) {
    headers[config.dataApiHeaderName.trim()] = config.dataApiHeaderValue.trim();
  }

  let fetchUrl = endpoint;
  const init: RequestInit = {
    method: config.dataApiMethod,
    headers,
  };

  if (config.dataApiMethod === 'GET') {
    const urlObj = new URL(endpoint);
    if (query.trim()) {
      urlObj.searchParams.set(config.dataApiQueryParam.trim() || 'keyword', query.trim());
    }
    fetchUrl = urlObj.toString();
  } else {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify({
      query: query.trim(),
      keyword: query.trim(),
    });
  }

  const res = await fetch(fetchUrl, init);
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`数据 API 返回 HTTP ${res.status}: ${errText.slice(0, 180) || res.statusText}`);
  }

  const payload = (await res.json()) as unknown;
  const rawList: Array<Record<string, unknown>> = Array.isArray(payload)
    ? (payload as Array<Record<string, unknown>>)
    : Array.isArray((payload as Record<string, unknown>)?.items)
      ? ((payload as Record<string, unknown>).items as Array<Record<string, unknown>>)
      : Array.isArray((payload as Record<string, unknown>)?.results)
        ? ((payload as Record<string, unknown>).results as Array<Record<string, unknown>>)
        : Array.isArray((payload as Record<string, unknown>)?.products)
          ? ((payload as Record<string, unknown>).products as Array<Record<string, unknown>>)
          : Array.isArray((payload as Record<string, unknown>)?.data)
            ? ((payload as Record<string, unknown>).data as Array<Record<string, unknown>>)
            : [];

  if (rawList.length === 0) {
    throw new Error(
      '接口调用成功，但未在返回体（数组 / items / results / products / data）中找到商品列表。'
    );
  }

  const now = new Date().toISOString();
  return rawList.slice(0, 20).map((item, idx) => {
    const price =
      Number(item.sellingPriceUsd ?? item.competitorPriceUsd ?? item.price ?? item.priceUsd) ||
      18.9;
    const sales = Math.round(
      Number(item.estMonthlySales ?? item.monthlySales ?? item.sales ?? item.sold) || 0
    );
    const reviews = Math.round(Number(item.reviewCount ?? item.reviews ?? item.commentCount) || 0);
    const rating = Math.min(5, Math.max(1, Number(item.rating ?? item.score) || 4.5));

    return {
      id: `cand-api-${Date.now()}-${idx}`,
      title: String(item.title ?? item.name ?? item.productTitle ?? `API 导入商品 #${idx + 1}`),
      category: String(item.category ?? item.catName ?? 'API 检索'),
      targetStoreId: defaultStoreId,
      status: 'research',
      sourceUrl: item.url || item.link || item.sourceUrl ? String(item.url ?? item.link ?? item.sourceUrl) : undefined,
      competitorPriceUsd: price,
      estMonthlySales: sales,
      reviewCount: reviews,
      rating,
      tags: ['API拉取'],
      costModel: {
        fulfillmentMode: 'semi_managed',
        sellingPriceUsd: price,
        supplyPriceCny: 0,
        costCny: Math.max(5, Math.round(price * 1.4)),
        weightGrams: Number(item.weightGrams) || 350,
        shippingCostPerKgCny: 20,
        lastMileUsd: 4.5,
        platformFeePct: 4,
        refundRatePct: 3.5,
        targetTacosPct: 14,
      },
      scores: {
        demand: sales >= 2000 ? 8 : 6,
        competition: reviews < 300 ? 8 : 5,
        margin: 7,
        logistics: 7,
        compliance: 7,
      },
      notes: `通过自定义数据 API 检索「${query.trim() || '全部'}」导入。`,
      createdAt: now,
      updatedAt: now,
    };
  });
}
