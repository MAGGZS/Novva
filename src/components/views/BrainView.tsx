import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Play,
  RefreshCw,
  Sparkles,
  Zap,
  Target,
  Monitor,
  Mic,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { detectOllamaModels, testAiBrain } from '@/lib/agentEngine';
import { desktopBridge } from '@/lib/desktopBridge';
import type { AiProviderType, NovvaSettings } from '@/types/novva';

interface BrainViewProps {
  accent: AccentTokens;
  settings: NovvaSettings;
  onUpdate: (next: NovvaSettings) => void;
  onStatusFeedback: (msg: string) => void;
}

type ThinkMode = 'auto-free' | 'manual' | 'local';
type ManualProviderId = 'groq' | 'gemini' | 'claude' | 'openai' | 'nvidia' | 'openrouter';

const CLAUDE_MODELS = [
  { id: 'claude-3-5-sonnet-latest', label: 'Claude 3.5 Sonnet — equilibrado' },
  { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet — avançado' },
  { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku — ultra rápido' },
];

const GROQ_MODELS = [
  { id: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b — rápido e grátis' },
  { id: 'llama-3.1-8b-instant', label: 'llama-3.1-8b — instantâneo' },
  { id: 'openai/gpt-oss-120b', label: 'gpt-oss-120b — avançado' },
];

const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash — rápido e grátis' },
  { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro — mais inteligente' },
  { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash — estável' },
];

const OPENAI_MODELS = [
  { id: 'gpt-4o-mini', label: 'gpt-4o-mini — rápido e barato' },
  { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini — equilibrado' },
  { id: 'gpt-4o', label: 'gpt-4o — completo' },
];

const NVIDIA_MODELS = [
  { id: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B Instruct' },
  { id: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'Nemotron 70B' },
  { id: 'qwen/qwen2.5-72b-instruct', label: 'Qwen 2.5 72B' },
  { id: 'deepseek-ai/deepseek-r1-distill-llama-70b', label: 'DeepSeek R1 70B' },
];

export function BrainView({
  accent,
  settings,
  onUpdate,
  onStatusFeedback,
}: BrainViewProps) {
  const ai = settings.ai;
  const assistantName = settings.assistantName?.trim() || 'Novva';

  const currentMode: ThinkMode =
    ai.provider === 'auto-free'
      ? 'auto-free'
      : ai.provider === 'ollama' || ai.provider === 'local-rules'
        ? 'local'
        : 'manual';

  const [selectedManual, setSelectedManual] = useState<ManualProviderId>(() => {
    if (ai.provider === 'gemini') return 'gemini';
    if (ai.provider === 'claude') return 'claude';
    if (ai.provider === 'nvidia') return 'nvidia';
    if (ai.provider === 'openai' && ai.openaiBaseUrl.includes('groq')) return 'groq';
    if (ai.provider === 'openai' && ai.openaiBaseUrl.includes('openrouter')) return 'openrouter';
    if (ai.provider === 'openai') return 'openai';
    return 'groq';
  });

  const [editingAutoProvider, setEditingAutoProvider] = useState<'groq' | 'gemini' | 'nvidia' | null>(null);
  const [testPrompt, setTestPrompt] = useState('Oi! Me conta uma curiosidade rápida.');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    provider: string;
    latencyMs: number;
    reply: string;
  } | null>(null);

  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [scanningOllama, setScanningOllama] = useState(false);
  const [sttStatus, setSttStatus] = useState<{ ready: boolean; model: string | null; error: string | null }>({
    ready: false,
    model: null,
    error: null,
  });

  useEffect(() => {
    void desktopBridge.getSttStatus().then(setSttStatus);
  }, []);

  const patchAi = (partial: Partial<NovvaSettings['ai']>) =>
    onUpdate({ ...settings, ai: { ...settings.ai, ...partial } });

  const selectThinkMode = (mode: ThinkMode) => {
    if (mode === 'auto-free') {
      patchAi({ provider: 'auto-free' });
    } else if (mode === 'local') {
      patchAi({ provider: 'ollama' });
    } else {
      selectManualProvider(selectedManual);
    }
  };

  const selectManualProvider = (id: ManualProviderId) => {
    setSelectedManual(id);
    if (id === 'groq') {
      patchAi({
        provider: 'openai',
        openaiBaseUrl: 'https://api.groq.com/openai/v1',
        openaiModel: ai.groqModel || 'llama-3.3-70b-versatile',
      });
    } else if (id === 'gemini') {
      patchAi({ provider: 'gemini' });
    } else if (id === 'claude') {
      patchAi({ provider: 'claude', claudeModel: ai.claudeModel || 'claude-3-5-sonnet-latest' });
    } else if (id === 'nvidia') {
      patchAi({ provider: 'nvidia' });
    } else if (id === 'openrouter') {
      patchAi({
        provider: 'openai',
        openaiBaseUrl: 'https://openrouter.ai/api/v1',
        openaiModel: 'google/gemini-2.0-flash-001',
      });
    } else {
      patchAi({
        provider: 'openai',
        openaiBaseUrl: 'https://api.openai.com/v1',
        openaiModel: ai.openaiModel || 'gpt-4o-mini',
      });
    }
  };

  const handleDetectOllama = async () => {
    setScanningOllama(true);
    const list = await detectOllamaModels(ai.ollamaUrl);
    setScanningOllama(false);
    setOllamaModels(list);
    if (list.length > 0) {
      patchAi({ ollamaModel: list[0], provider: 'ollama' });
      onStatusFeedback(`${list.length} modelo(s) Ollama encontrados.`);
    } else {
      onStatusFeedback(`Ollama não respondeu em ${ai.ollamaUrl}.`);
    }
  };

  const handleRunTest = async () => {
    if (!testPrompt.trim()) return;
    setTesting(true);
    setTestResult(null);
    const res = await testAiBrain(settings, testPrompt.trim());
    setTesting(false);
    setTestResult(res);
  };

  const hasGroq = Boolean(
    ai.groqApiKey?.trim() || (ai.openaiBaseUrl.includes('groq') && ai.openaiApiKey?.trim())
  );
  const hasGemini = Boolean(ai.geminiApiKey?.trim());
  const hasNvidia = Boolean(ai.nvidiaApiKey?.trim());
  const hasOpenAi = Boolean(ai.openaiApiKey?.trim() && !ai.openaiBaseUrl.includes('groq'));

  const statusHeadline = (() => {
    if (ai.provider === 'auto-free') {
      const names = [
        hasGroq ? 'Groq' : null,
        hasGemini ? 'Gemini' : null,
        hasNvidia ? 'NVIDIA' : null,
      ].filter(Boolean);
      return {
        title: 'Funcionando no automático grátis',
        detail:
          names.length > 0
            ? `${names.join(' + ')} — se uma bater no limite, ele troca sozinho.`
            : 'Conecte Groq, Gemini ou NVIDIA grátis abaixo para ativar a troca automática.',
        active: names.length > 0,
      };
    }
    if (ai.provider === 'ollama') {
      return {
        title: 'Funcionando no seu PC (Ollama)',
        detail: `Modelo: ${ai.ollamaModel || 'llama3.2'} · sem internet`,
        active: true,
      };
    }
    if (ai.provider === 'local-rules') {
      return {
        title: 'Modo local offline',
        detail: 'Comandos de PC, música, volume, timers e atalhos funcionam sem IA na nuvem.',
        active: true,
      };
    }
    const labelMap: Record<AiProviderType, string> = {
      'auto-free': 'Automático grátis',
      'local-rules': 'Offline',
      ollama: 'Ollama',
      nvidia: 'NVIDIA NIM',
      gemini: 'Gemini',
      claude: 'Claude (Anthropic)',
      openai: ai.openaiBaseUrl.includes('groq')
        ? 'Groq'
        : ai.openaiBaseUrl.includes('openrouter')
          ? 'OpenRouter'
          : 'ChatGPT / OpenAI',
    };
    const model =
      ai.provider === 'gemini'
        ? ai.geminiModel
        : ai.provider === 'claude'
          ? ai.claudeModel || 'claude-3-5-sonnet-latest'
          : ai.provider === 'nvidia'
            ? ai.nvidiaModel
            : ai.openaiModel;
    return {
      title: `Funcionando com ${labelMap[ai.provider]}`,
      detail: `Modelo: ${model}`,
      active:
        (ai.provider === 'gemini' && hasGemini) ||
        (ai.provider === 'claude' && Boolean(ai.claudeApiKey?.trim())) ||
        (ai.provider === 'nvidia' && hasNvidia) ||
        (ai.provider === 'openai' && (hasOpenAi || hasGroq)),
    };
  })();

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto pr-1">
      {/* Top Green Status Banner exactly like reference video */}
      <div
        className={cn(
          'flex items-center gap-3 rounded-2xl border px-4 py-3',
          statusHeadline.active
            ? cn(accent.border, accent.bgSoft)
            : 'border-hairline surface-panel'
        )}
      >
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full',
            statusHeadline.active ? accent.bgSolid : 'surface-inset ink-3'
          )}
        >
          <CheckCircle2 className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold ink-1">{statusHeadline.title}</div>
          <div className="text-xs ink-3">{statusHeadline.detail}</div>
        </div>
        <button
          type="button"
          onClick={() => patchAi({ provider: 'local-rules' })}
          className={cn(
            'novva-press shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium',
            ai.provider === 'local-rules'
              ? cn(accent.border, accent.bgSoft, accent.text)
              : 'border-hairline surface-inset ink-3 hover-ink-1'
          )}
        >
          Só offline
        </button>
      </div>

      {/* SECTION 1: COMO O NOVVA PENSA */}
      <section className="space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-widest ink-4">
          1 · Como o {assistantName} pensa
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          <button
            type="button"
            onClick={() => selectThinkMode('auto-free')}
            className={cn(
              'bento-card novva-press focus-ring flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left',
              currentMode === 'auto-free'
                ? cn(accent.border, accent.bgSoft)
                : 'border-hairline hover:border-hairline-strong'
            )}
          >
            <div className="flex items-center gap-2">
              <Zap className="size-4 text-amber-400" />
              <span className="font-display text-sm font-bold ink-1">Automático grátis</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase',
                  accent.bgSolid
                )}
              >
                Recomendado
              </span>
            </div>
            <p className="text-[11px] leading-relaxed ink-3">
              Usa Groq, Gemini e NVIDIA de graça e troca sozinho quando uma chega no limite.
            </p>
          </button>

          <button
            type="button"
            onClick={() => selectThinkMode('manual')}
            className={cn(
              'bento-card novva-press focus-ring flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left',
              currentMode === 'manual'
                ? cn(accent.border, accent.bgSoft)
                : 'border-hairline hover:border-hairline-strong'
            )}
          >
            <div className="flex items-center gap-2">
              <Target className="size-4 text-rose-400" />
              <span className="font-display text-sm font-bold ink-1">Eu escolho a IA</span>
            </div>
            <p className="text-[11px] leading-relaxed ink-3">
              ChatGPT/OpenAI, Groq, Gemini, NVIDIA ou OpenRouter no modelo que você quiser.
            </p>
          </button>

          <button
            type="button"
            onClick={() => selectThinkMode('local')}
            className={cn(
              'bento-card novva-press focus-ring flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left',
              currentMode === 'local'
                ? cn(accent.border, accent.bgSoft)
                : 'border-hairline hover:border-hairline-strong'
            )}
          >
            <div className="flex items-center gap-2">
              <Monitor className="size-4 text-fuchsia-400" />
              <span className="font-display text-sm font-bold ink-1">No meu PC</span>
            </div>
            <p className="text-[11px] leading-relaxed ink-3">
              Ollama 100% local sem internet ou modo offline instantâneo para comandos do PC.
            </p>
          </button>
        </div>
      </section>

      {/* SECTION 2: CONECTAR AS IAS */}
      {currentMode === 'auto-free' && (
        <section className="space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-widest ink-4">
            2 · Conectar as IAs grátis (rotação automática)
          </div>
          <div className="space-y-2">
            {(
              [
                {
                  id: 'groq' as const,
                  name: 'Groq',
                  connected: hasGroq,
                  desc: 'Principal: ultra rápido e gratuito. Também pode melhorar a transcrição de voz.',
                  placeholder: 'gsk_...',
                  value: ai.groqApiKey || '',
                  onChange: (v: string) => patchAi({ groqApiKey: v }),
                  url: 'https://console.groq.com/keys',
                },
                {
                  id: 'gemini' as const,
                  name: 'Google Gemini',
                  connected: hasGemini,
                  desc: 'Reserva inteligente: entra automaticamente quando o Groq atinge o limite do dia.',
                  placeholder: 'AIza...',
                  value: ai.geminiApiKey || '',
                  onChange: (v: string) => patchAi({ geminiApiKey: v }),
                  url: 'https://aistudio.google.com/apikey',
                },
                {
                  id: 'nvidia' as const,
                  name: 'NVIDIA NIM',
                  connected: hasNvidia,
                  desc: 'Segunda reserva: Llama 3.3 70B e DeepSeek gratuitos via build.nvidia.com.',
                  placeholder: 'nvapi-...',
                  value: ai.nvidiaApiKey || '',
                  onChange: (v: string) => patchAi({ nvidiaApiKey: v }),
                  url: 'https://build.nvidia.com',
                },
              ]
            ).map((item) => {
              const isEditing = editingAutoProvider === item.id || !item.connected;
              return (
                <div
                  key={item.id}
                  className={cn(
                    'rounded-2xl border p-3.5 transition-colors',
                    item.connected
                      ? cn(accent.border, 'bg-[#9bf35a]/[0.06]')
                      : 'border-hairline surface-panel'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'flex size-6 shrink-0 items-center justify-center rounded-full',
                          item.connected ? accent.bgSolid : 'border border-hairline surface-inset ink-4'
                        )}
                      >
                        <CheckCircle2 className="size-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold ink-1">
                          {item.name} {item.connected ? 'conectada' : 'não conectada'}
                        </div>
                        <div className="text-[11px] ink-3">{item.desc}</div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void desktopBridge.openTarget(item.url)}
                        className="novva-press rounded-lg border border-hairline surface-inset px-2.5 py-1 text-[10px] font-medium ink-2 hover-ink-1"
                      >
                        Pegar chave
                      </button>
                      {item.connected && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAutoProvider(editingAutoProvider === item.id ? null : item.id)
                          }
                          className="novva-press rounded-lg border border-hairline surface-panel px-2.5 py-1 text-[10px] font-semibold ink-1 hover:border-hairline-strong"
                        >
                          {editingAutoProvider === item.id ? 'Ocultar' : 'Trocar'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <input
                        type="password"
                        value={item.value}
                        onChange={(e) => item.onChange(e.target.value)}
                        placeholder={`Cole sua chave ${item.name} (${item.placeholder})`}
                        className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {currentMode === 'manual' && (
        <section className="space-y-2.5">
          <div className="text-[10px] font-bold uppercase tracking-widest ink-4">2 · Qual IA</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
            {(
              [
                { id: 'groq' as const, label: 'Groq', sub: 'Rápido · grátis', ok: hasGroq },
                { id: 'gemini' as const, label: 'Gemini', sub: 'Google · grátis', ok: hasGemini },
                { id: 'claude' as const, label: 'Claude', sub: 'Anthropic', ok: Boolean(ai.claudeApiKey?.trim()) },
                { id: 'openai' as const, label: 'ChatGPT', sub: 'OpenAI', ok: hasOpenAi && !ai.openaiBaseUrl.includes('openrouter') },
                { id: 'nvidia' as const, label: 'NVIDIA', sub: 'NIM · grátis', ok: hasNvidia },
                { id: 'openrouter' as const, label: 'OpenRouter', sub: 'Multi-modelos', ok: hasOpenAi && ai.openaiBaseUrl.includes('openrouter') },
              ]
            ).map((p) => {
              const active = selectedManual === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectManualProvider(p.id)}
                  className={cn(
                    'bento-card novva-press focus-ring relative flex flex-col items-center gap-1 rounded-2xl border p-3 text-center',
                    active
                      ? cn(accent.border, accent.bgSoft)
                      : 'border-hairline hover:border-hairline-strong'
                  )}
                >
                  {p.ok && (
                    <span className={cn('absolute right-2 top-2 size-2 rounded-full', accent.dot)} />
                  )}
                  <Sparkles className={cn('size-4', active ? accent.text : 'ink-3')} />
                  <span className="text-xs font-bold ink-1">{p.label}</span>
                  <span className="text-[10px] ink-3">{p.sub}</span>
                </button>
              );
            })}
          </div>

          <div className="bento-card grid grid-cols-1 gap-3 rounded-2xl border border-hairline p-3.5 sm:grid-cols-2">
            {selectedManual === 'groq' && (
              <>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Chave API Groq</span>
                  <input
                    type="password"
                    value={ai.groqApiKey || ''}
                    onChange={(e) => patchAi({ groqApiKey: e.target.value })}
                    placeholder="gsk_..."
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Modelo</span>
                  <select
                    value={ai.groqModel || 'llama-3.3-70b-versatile'}
                    onChange={(e) =>
                      patchAi({ groqModel: e.target.value, openaiModel: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  >
                    {GROQ_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#111219]">
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {selectedManual === 'gemini' && (
              <>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Chave API Gemini</span>
                  <input
                    type="password"
                    value={ai.geminiApiKey}
                    onChange={(e) => patchAi({ geminiApiKey: e.target.value })}
                    placeholder="AIza..."
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Modelo</span>
                  <select
                    value={ai.geminiModel || 'gemini-2.5-flash'}
                    onChange={(e) => patchAi({ geminiModel: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  >
                    {GEMINI_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#111219]">
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {(selectedManual === 'openai' || selectedManual === 'openrouter') && (
              <>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">
                    Chave API {selectedManual === 'openrouter' ? 'OpenRouter' : 'OpenAI'}
                  </span>
                  <input
                    type="password"
                    value={ai.openaiApiKey}
                    onChange={(e) => patchAi({ openaiApiKey: e.target.value })}
                    placeholder="sk-..."
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Modelo</span>
                  {selectedManual === 'openai' ? (
                    <select
                      value={ai.openaiModel || 'gpt-4o-mini'}
                      onChange={(e) => patchAi({ openaiModel: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                    >
                      {OPENAI_MODELS.map((m) => (
                        <option key={m.id} value={m.id} className="bg-[#111219]">
                          {m.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={ai.openaiModel}
                      onChange={(e) => patchAi({ openaiModel: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                    />
                  )}
                </label>
              </>
            )}

            {selectedManual === 'claude' && (
              <>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Chave API Anthropic (Claude)</span>
                  <input
                    type="password"
                    value={ai.claudeApiKey || ''}
                    onChange={(e) => patchAi({ claudeApiKey: e.target.value })}
                    placeholder="sk-ant-..."
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Modelo</span>
                  <select
                    value={ai.claudeModel || 'claude-3-5-sonnet-latest'}
                    onChange={(e) => patchAi({ claudeModel: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  >
                    {CLAUDE_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="surface-panel">
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {selectedManual === 'nvidia' && (
              <>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Chave NVIDIA NIM</span>
                  <input
                    type="password"
                    value={ai.nvidiaApiKey}
                    onChange={(e) => patchAi({ nvidiaApiKey: e.target.value })}
                    placeholder="nvapi-..."
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium ink-3">Modelo</span>
                  <select
                    value={ai.nvidiaModel || 'meta/llama-3.3-70b-instruct'}
                    onChange={(e) => patchAi({ nvidiaModel: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  >
                    {NVIDIA_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#111219]">
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
        </section>
      )}

      {currentMode === 'local' && (
        <section className="bento-card space-y-3 rounded-2xl border border-hairline p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className={cn('size-4', accent.text)} />
              <span className="text-xs font-bold ink-1">Ollama Local</span>
            </div>
            <button
              type="button"
              onClick={() => void handleDetectOllama()}
              className="novva-press inline-flex items-center gap-1.5 rounded-lg border border-hairline surface-inset px-2.5 py-1 text-xs ink-1 hover:border-hairline-strong"
            >
              <RefreshCw className={cn('size-3', scanningOllama && 'animate-spin')} />
              Detectar modelos
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] ink-3">Endpoint Ollama</span>
              <input
                type="text"
                value={ai.ollamaUrl}
                onChange={(e) => patchAi({ ollamaUrl: e.target.value })}
                className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] ink-3">Modelo</span>
              <input
                type="text"
                value={ai.ollamaModel}
                onChange={(e) => patchAi({ ollamaModel: e.target.value })}
                placeholder="llama3.2"
                className="mt-1 w-full rounded-xl border border-hairline surface-inset px-3 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
              />
            </label>
          </div>
          {ollamaModels.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {ollamaModels.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => patchAi({ ollamaModel: m, provider: 'ollama' })}
                  className={cn(
                    'novva-press rounded-lg border px-2 py-0.5 font-mono text-[11px]',
                    ai.ollamaModel === m
                      ? cn(accent.border, accent.bgSoft, accent.text)
                      : 'border-hairline surface-inset ink-3 hover-ink-1'
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TESTAR ESTA IA — identical to reference video */}
      <section className="bento-card space-y-2.5 rounded-2xl border border-hairline p-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest ink-4">Testar</div>
          <div className="mt-0.5 text-xs font-semibold ink-1">Testar esta IA</div>
          <div className="text-[11px] ink-3">
            Mande uma mensagem e veja a resposta e o tempo. Troque de IA ou modelo e compare.
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={testPrompt}
            onChange={(e) => setTestPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleRunTest();
            }}
            className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-3 py-2 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
          />
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleRunTest()}
            className={cn(
              'novva-press focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-xs disabled:opacity-50',
              accent.bgSolid
            )}
          >
            <Play className="size-3.5 fill-current" />
            {testing ? 'Testando...' : 'Testar'}
          </button>
        </div>

        {testResult && (
          <div
            className={cn(
              'rounded-xl border px-3 py-2 text-xs',
              testResult.ok
                ? cn(accent.border, 'bg-[#9bf35a]/[0.06] ink-1')
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            )}
          >
            <div className="mb-1 flex items-center justify-between font-mono text-[10px] ink-3">
              <span>{testResult.provider}</span>
              <span>{testResult.latencyMs} ms</span>
            </div>
            <p className="whitespace-pre-wrap leading-relaxed">{testResult.reply}</p>
          </div>
        )}
      </section>

      {/* SECTION 3: ENTENDER A SUA VOZ */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline p-4">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
            <Mic className="size-4" />
          </span>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest ink-4">
              3 · Entender a sua voz
            </div>
            <div className="text-xs font-semibold ink-1">Como ele entende o que você fala</div>
            <div className="text-[11px] ink-3">
              {sttStatus.ready
                ? `Whisper ${sttStatus.model || 'local'} pronto no PC`
                : 'Usa Whisper (nuvem/local) para entender português natural'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-hairline surface-inset p-1">
          <button
            type="button"
            onClick={() => patchAi({ sttMode: 'best' })}
            className={cn(
              'novva-press rounded-lg px-3 py-1 text-[11px] font-semibold',
              (ai.sttMode || 'best') === 'best'
                ? cn(accent.bgSolid)
                : 'ink-3 hover-ink-1'
            )}
          >
            Melhor qualidade
          </button>
          <button
            type="button"
            onClick={() => patchAi({ sttMode: 'local' })}
            className={cn(
              'novva-press rounded-lg px-3 py-1 text-[11px] font-semibold',
              ai.sttMode === 'local' ? cn(accent.bgSolid) : 'ink-3 hover-ink-1'
            )}
          >
            Só no PC
          </button>
        </div>
      </section>
    </div>
  );
}
