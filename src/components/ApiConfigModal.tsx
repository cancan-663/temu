import { CheckCircle2, Eye, EyeOff, Globe, KeyRound, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AiProviderPreset, ApiIntegrationConfig } from '../types/temu';
import { AI_PROVIDER_PRESETS, testAiConnection } from '../utils/sourcingApi';
import { Modal } from './ui/Modal';

interface ApiConfigModalProps {
  open: boolean;
  onClose: () => void;
  config: ApiIntegrationConfig;
  onSave: (next: ApiIntegrationConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

export function ApiConfigModal({
  open,
  onClose,
  config,
  onSave,
  onNotify,
}: ApiConfigModalProps) {
  const [draft, setDraft] = useState<ApiIntegrationConfig>(config);
  const [showAiKey, setShowAiKey] = useState(false);
  const [showDataToken, setShowDataToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setTestResult(null);
    }
  }, [open, config]);

  const applyPreset = (preset: AiProviderPreset) => {
    const meta = AI_PROVIDER_PRESETS[preset];
    setDraft((prev) => ({
      ...prev,
      aiProvider: preset,
      aiBaseUrl: preset === 'custom' ? prev.aiBaseUrl : meta.baseUrl,
      aiModel: preset === 'custom' ? prev.aiModel : meta.defaultModel,
    }));
    setTestResult(null);
  };

  const handleTestAi = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const ms = await testAiConnection(draft);
      setTestResult({ ok: true, msg: `连接成功！模型响应耗时 ${ms} ms` });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : '连接测试失败',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSave(draft);
    onNotify('API 接口配置已保存至本地浏览器', 'success');
    onClose();
  };

  const inputCls =
    'mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-orange-500 focus:outline-none';

  const isDirty = JSON.stringify(draft) !== JSON.stringify(config);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="选品 API 接入配置"
      subtitle="支持 OpenAI 兼容大模型分析 + 自定义选品数据 REST 接口（BYOK 本地直连模式）"
      maxWidthClass="max-w-3xl"
      isDirty={isDirty}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <span>
            <strong>隐私安全说明：</strong>所有 API Key 仅存储在您当前浏览器的独立本地空间，不会上传至任何第三方中转服务器；且导出全量 JSON 备份时默认脱敏不包含密钥。
          </span>
        </div>

        {/* Channel 1: AI LLM API */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-500">
              <Sparkles className="h-4 w-4" />
              通道一：AI 选品分析大模型 API（OpenAI 兼容协议）
            </h4>
            <button
              type="button"
              onClick={handleTestAi}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1 text-[11px] font-semibold text-orange-600 dark:text-orange-300 hover:bg-orange-500/20 disabled:opacity-50 cursor-pointer"
            >
              {testing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3 w-3" />
              )}
              <span>测试 AI 连通性</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(AI_PROVIDER_PRESETS) as AiProviderPreset[]).map((key) => {
              const active = draft.aiProvider === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-orange-500 text-white shadow-sm'
                      : 'bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:border-orange-500/40'
                  }`}
                >
                  {AI_PROVIDER_PRESETS[key].label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400">
            {AI_PROVIDER_PRESETS[draft.aiProvider].hint}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                API Base URL
              </label>
              <input
                type="url"
                placeholder="https://api.deepseek.com/v1"
                value={draft.aiBaseUrl}
                onChange={(e) => setDraft({ ...draft, aiBaseUrl: e.target.value })}
                className={`${inputCls} font-mono-num`}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                模型名称 (Model)
              </label>
              <input
                type="text"
                placeholder="deepseek-chat"
                value={draft.aiModel}
                onChange={(e) => setDraft({ ...draft, aiModel: e.target.value })}
                className={`${inputCls} font-mono-num`}
              />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-orange-500" />
              API Key
            </label>
            <div className="relative">
              <input
                type={showAiKey ? 'text' : 'password'}
                placeholder="sk-..."
                value={draft.aiApiKey}
                onChange={(e) => setDraft({ ...draft, aiApiKey: e.target.value })}
                className={`${inputCls} pr-10 font-mono-num`}
              />
              <button
                type="button"
                onClick={() => setShowAiKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 mt-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                {showAiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {testResult && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-medium ${
                testResult.ok
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : 'bg-rose-500/15 text-rose-500'
              }`}
            >
              {testResult.msg}
            </div>
          )}
        </div>

        {/* Channel 2: Custom Product Data REST API */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-4 space-y-3.5">
          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-500">
            <Globe className="h-4 w-4" />
            通道二：自定义选品数据 API（可选 · 支持第三方选品接口 / Cloudflare Worker）
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            支持返回 JSON 数组或包含 <code className="text-cyan-400">items / results / products / data</code> 字段的对象（自动兼容 <code className="text-cyan-400">title, price, sales, reviews, rating, url, category</code>）。
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                请求方式
              </label>
              <select
                value={draft.dataApiMethod}
                onChange={(e) =>
                  setDraft({ ...draft, dataApiMethod: e.target.value as 'GET' | 'POST' })
                }
                className={inputCls}
              >
                <option value="GET" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">GET</option>
                <option value="POST" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">POST (JSON)</option>
              </select>
            </div>
            <div className="sm:col-span-6">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                数据接口 Endpoint URL
              </label>
              <input
                type="url"
                placeholder="https://your-worker.workers.dev/search"
                value={draft.dataApiUrl}
                onChange={(e) => setDraft({ ...draft, dataApiUrl: e.target.value })}
                className={`${inputCls} font-mono-num`}
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                GET 查询参数名
              </label>
              <input
                type="text"
                placeholder="keyword"
                value={draft.dataApiQueryParam}
                onChange={(e) => setDraft({ ...draft, dataApiQueryParam: e.target.value })}
                className={`${inputCls} font-mono-num`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                鉴权 Header 名（可选）
              </label>
              <input
                type="text"
                placeholder="Authorization 或 x-api-key"
                value={draft.dataApiHeaderName}
                onChange={(e) => setDraft({ ...draft, dataApiHeaderName: e.target.value })}
                className={`${inputCls} font-mono-num`}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                鉴权 Header 值（可选）
              </label>
              <div className="relative">
                <input
                  type={showDataToken ? 'text' : 'password'}
                  placeholder="Bearer xxx..."
                  value={draft.dataApiHeaderValue}
                  onChange={(e) => setDraft({ ...draft, dataApiHeaderValue: e.target.value })}
                  className={`${inputCls} pr-10 font-mono-num`}
                />
                <button
                  type="button"
                  onClick={() => setShowDataToken((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 mt-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showDataToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-500/25 hover:brightness-110 cursor-pointer"
          >
            保存接口配置
          </button>
        </div>
      </div>
    </Modal>
  );
}
