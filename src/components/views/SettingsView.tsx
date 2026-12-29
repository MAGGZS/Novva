import { useEffect, useState } from 'react';
import {
  Download,
  FolderOpen,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Trash2,
  Volume2,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { detectOllamaModels, testNvidiaConnection } from '@/lib/agentEngine';
import { listMicrophones, listPortugueseVoices, speakText } from '@/lib/voice';
import { desktopBridge } from '@/lib/desktopBridge';
import {
  PrecisionSlider,
  SectionLabel,
  SegmentedControl,
  ToggleSwitch,
} from '@/components/ui/Primitives';
import { CALL_SOUND_OPTIONS, playCallSound } from '@/lib/sounds';
import type {
  AiProviderType,
  CodingCliStatus,
  NovvaSettings,
  UpdateState,
  WebhookIntegration,
} from '@/types/novva';

interface SettingsViewProps {
  accent: AccentTokens;
  settings: NovvaSettings;
  webhooks: WebhookIntegration[];
  updateState: UpdateState;
  onAddWebhook: (item: Omit<WebhookIntegration, 'id'>) => void;
  onDeleteWebhook: (id: string) => void;
  onCheckUpdates: () => void;
  onPickLocalUpdate: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onUpdate: (next: NovvaSettings) => void;
  onStatusFeedback: (msg: string) => void;
}

const PROVIDERS: Array<{ id: AiProviderType; label: string }> = [
  { id: 'local-rules', label: 'Offline' },
  { id: 'ollama', label: 'Ollama' },
  { id: 'nvidia', label: 'NVIDIA' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'gemini', label: 'Gemini' },
];

const NVIDIA_MODELS: Array<{ label: string; id: string }> = [
  { label: 'Llama 3.3 70B', id: 'meta/llama-3.3-70b-instruct' },
  { label: 'Nemotron 70B', id: 'nvidia/llama-3.1-nemotron-70b-instruct' },
  { label: 'Qwen 2.5 72B', id: 'qwen/qwen2.5-72b-instruct' },
  { label: 'DeepSeek R1', id: 'deepseek-ai/deepseek-r1-distill-llama-70b' },
];

export function SettingsView({
  accent,
  settings,
  webhooks,
  updateState,
  onAddWebhook,
  onDeleteWebhook,
  onCheckUpdates,
  onPickLocalUpdate,
  onDownloadUpdate,
  onInstallUpdate,
  onUpdate,
  onStatusFeedback,
}: SettingsViewProps) {
  const [tab, setTab] = useState<'general' | 'ai' | 'integrations'>('general');
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [scanningOllama, setScanningOllama] = useState(false);
  const [testingNvidia, setTestingNvidia] = useState(false);
  const [voices, setVoices] = useState<Array<{ name: string; lang: string }>>([]);
  const [mics, setMics] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [sttStatus, setSttStatus] = useState<{ ready: boolean; model: string | null; error: string | null }>({
    ready: false,
    model: null,
    error: null,
  });
  const [detectedClis, setDetectedClis] = useState<CodingCliStatus[]>([]);

  // New webhook form
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');

  useEffect(() => {
    const load = () => setVoices(listPortugueseVoices());
    load();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = load;
    }
    void listMicrophones().then(setMics);
    void desktopBridge.getSttStatus().then(setSttStatus);
    void desktopBridge.detectCodingClis().then(setDetectedClis);
  }, []);

  const patch = (partial: Partial<NovvaSettings>) => onUpdate({ ...settings, ...partial });
  const patchAi = (partial: Partial<NovvaSettings['ai']>) =>
    onUpdate({ ...settings, ai: { ...settings.ai, ...partial } });

  const handleDetectOllama = async () => {
    setScanningOllama(true);
    const list = await detectOllamaModels(settings.ai.ollamaUrl);
    setScanningOllama(false);
    setOllamaModels(list);
    if (list.length > 0) {
      patchAi({ ollamaModel: list[0] });
      onStatusFeedback(`${list.length} modelo(s) encontrados.`);
    } else {
      onStatusFeedback(`Ollama não respondeu em ${settings.ai.ollamaUrl}.`);
    }
  };

  const handleTestNvidia = async () => {
    setTestingNvidia(true);
    const res = await testNvidiaConnection(
      settings.ai.nvidiaBaseUrl,
      settings.ai.nvidiaModel,
      settings.ai.nvidiaApiKey
    );
    setTestingNvidia(false);
    onStatusFeedback(res.message);
  };

  const handleAddWebhook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!whName.trim() || !whUrl.trim()) return;
    onAddWebhook({
      name: whName.trim(),
      triggerPhrase: whName.trim().toLowerCase(),
      url: whUrl.trim(),
      method: 'POST',
    });
    setWhName('');
    setWhUrl('');
    onStatusFeedback('Automação salva.');
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <SegmentedControl<'general' | 'ai' | 'integrations'>
          layoutGroupId="settings-sections"
          size="xs"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'general', label: 'Comportamento e Voz' },
            { id: 'ai', label: 'Motor de IA' },
            { id: 'integrations', label: 'Integrações e Update' },
          ]}
        />
        <span className="font-mono text-[11px] ink-4 tabular-nums">
          v{updateState.currentVersion}
        </span>
      </div>

      {/* 1. GENERAL & VOICE */}
      {tab === 'general' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-hairline overflow-y-auto sm:grid-cols-12 sm:divide-x sm:divide-y-0 sm:overflow-hidden">
          <div className="space-y-2.5 overflow-y-auto pb-3 pr-1 sm:col-span-6 sm:pb-0 sm:pr-4">
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] ink-3">Seu nome</span>
                <input
                  type="text"
                  value={settings.userName}
                  onChange={(e) => patch({ userName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] ink-3">Cidade (clima)</span>
                <input
                  type="text"
                  value={settings.city}
                  onChange={(e) => patch({ city: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
            </div>

            <div className="divide-y divide-hairline border-t border-hairline pt-1">
              <ToggleSwitch
                label="Abrir ao passar o mouse"
                checked={settings.hoverToOpen}
                accent={accent}
                onCheckedChange={(v) => patch({ hoverToOpen: v })}
              />
              <ToggleSwitch
                label="Ocultar ao abrir navegador"
                checked={settings.autoHideBrowser}
                accent={accent}
                onCheckedChange={(v) => patch({ autoHideBrowser: v })}
              />
              <ToggleSwitch
                label="Ocultar em tela cheia / jogos"
                checked={settings.autoHideFullscreen}
                accent={accent}
                onCheckedChange={(v) => patch({ autoHideFullscreen: v })}
              />
              <ToggleSwitch
                label='Escuta contínua ("Ei, Novva")'
                checked={settings.wakeWordEnabled}
                accent={accent}
                onCheckedChange={(v) => patch({ wakeWordEnabled: v })}
              />
              <ToggleSwitch
                label="Detectar links copiados (YouTube / Instagram)"
                checked={settings.clipboardMediaWatch}
                accent={accent}
                onCheckedChange={(v) => patch({ clipboardMediaWatch: v })}
              />
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => desktopBridge.openOnboarding()}
                className="novva-press rounded-lg border border-hairline surface-panel px-2.5 py-1.5 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
              >
                Abrir janela de permissões (Mic / Câmera)
              </button>
            </div>
          </div>

          <div className="space-y-2.5 overflow-y-auto pt-3 pr-1 sm:col-span-6 sm:pl-4 sm:pt-0">
            <div className="flex items-center justify-between">
              <SectionLabel>Voz (TTS)</SectionLabel>
              <button
                type="button"
                onClick={() =>
                  speakText(`Olá ${settings.userName || ''}, ${settings.assistantName || 'Novva'} pronto.`, {
                    rate: settings.voiceRate,
                    voiceName: settings.voiceName,
                  })
                }
                className="novva-press inline-flex items-center gap-1 rounded-md border border-hairline surface-panel px-2 py-0.5 text-[11px] ink-2 hover-ink-1"
              >
                <Volume2 className="size-3" />
                Ouvir
              </button>
            </div>

            <ToggleSwitch
              label="Responder falando"
              checked={settings.voiceReply}
              accent={accent}
              onCheckedChange={(v) => patch({ voiceReply: v })}
            />

            <div className="flex items-center gap-3">
              <span className="text-[11px] ink-3">Velocidade</span>
              <PrecisionSlider
                value={Math.round(settings.voiceRate * 100)}
                min={80}
                max={140}
                accent={accent}
                ariaLabel="Velocidade da voz"
                onChange={(v) => patch({ voiceRate: Number((v / 100).toFixed(2)) })}
              />
              <span className="w-10 text-right font-mono text-[11px] ink-2 tabular-nums">
                {settings.voiceRate.toFixed(2)}x
              </span>
            </div>

            <div>
              <SectionLabel className="mb-1.5">Som de chamado</SectionLabel>
              <div className="flex flex-wrap gap-1">
                {CALL_SOUND_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      patch({ callSound: opt.id });
                      playCallSound(opt.id);
                    }}
                    className={cn(
                      'novva-press rounded-md border px-2 py-0.5 text-[10px]',
                      settings.callSound === opt.id
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <SectionLabel>Microfone</SectionLabel>
                <span className="font-mono text-[10px] ink-3">
                  {sttStatus.ready
                    ? `Whisper ${sttStatus.model || 'local'} pronto`
                    : sttStatus.error
                      ? 'Offline/erro STT'
                      : 'Motor local pronto ao usar'}
                </span>
              </div>
              {mics.length > 0 ? (
                <div className="flex max-h-16 flex-wrap gap-1 overflow-y-auto">
                  {mics.slice(0, 6).map((m) => (
                    <button
                      key={m.deviceId}
                      type="button"
                      onClick={() => patch({ micDeviceId: m.deviceId })}
                      className={cn(
                        'novva-press max-w-44 truncate rounded-md border px-2 py-0.5 text-[10px]',
                        settings.micDeviceId === m.deviceId
                          ? cn(accent.border, accent.bgSoft, accent.text)
                          : 'border-hairline surface-inset ink-3 hover-ink-1'
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] ink-4">Usa o microfone padrão do Windows.</p>
              )}
            </div>

            {voices.length > 0 && (
              <div>
                <SectionLabel className="mb-1.5">Vozes instaladas</SectionLabel>
                <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                  {voices.slice(0, 8).map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => patch({ voiceName: v.name })}
                      className={cn(
                        'novva-press max-w-44 truncate rounded-md border px-2 py-0.5 text-[10px]',
                        settings.voiceName === v.name
                          ? cn(accent.border, accent.bgSoft, accent.text)
                          : 'border-hairline surface-inset ink-3 hover-ink-1'
                      )}
                    >
                      {v.name.replace(/Microsoft |Google /g, '')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. AI ENGINE */}
      {tab === 'ai' && (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
          <div className="flex items-center justify-between gap-2">
            <SegmentedControl<AiProviderType>
              layoutGroupId="settings-ai-provider"
              size="xs"
              value={settings.ai.provider}
              onChange={(provider) => patchAi({ provider })}
              options={PROVIDERS}
            />
            <span className="hidden text-[11px] ink-4 sm:inline">Chaves salvas só neste PC</span>
          </div>

          {detectedClis.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline surface-inset px-2.5 py-1.5">
              <span className="text-[11px] ink-3">IAs de código no PC</span>
              <div className="flex flex-wrap gap-1.5">
                {detectedClis.map((cli) => (
                  <span
                    key={cli.id}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px]',
                      cli.installed
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline ink-4'
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        cli.installed ? accent.dot : 'bg-white/20'
                      )}
                    />
                    {cli.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {settings.ai.provider === 'local-rules' && (
            <p className="text-xs leading-relaxed ink-3 text-pretty">
              Comandos de PC, volume por app, modo game, clima, cotações, agenda, rotinas, webhooks, WhatsApp, tradutor e macros funcionam offline. Escolha Ollama, NVIDIA, OpenAI/Groq ou Gemini para conversa aberta com execução automática de ferramentas.
            </p>
          )}

          {settings.ai.provider === 'ollama' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-end gap-1.5">
                <label className="min-w-0 flex-1">
                  <span className="text-[11px] ink-3">Endpoint Ollama</span>
                  <input
                    type="text"
                    value={settings.ai.ollamaUrl}
                    onChange={(e) => patchAi({ ollamaUrl: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void handleDetectOllama()}
                  className="novva-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-hairline surface-panel px-2.5 text-xs ink-1 hover:border-hairline-strong"
                >
                  <RefreshCw className={cn('size-3', scanningOllama && 'animate-spin')} />
                  Detectar
                </button>
              </div>
              <label className="block">
                <span className="text-[11px] ink-3">Modelo local</span>
                <input
                  type="text"
                  value={settings.ai.ollamaModel}
                  onChange={(e) => patchAi({ ollamaModel: e.target.value })}
                  placeholder="llama3.2"
                  className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
              {ollamaModels.length > 0 && (
                <div className="flex flex-wrap gap-1 sm:col-span-2">
                  {ollamaModels.slice(0, 8).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => patchAi({ ollamaModel: m })}
                      className={cn(
                        'novva-press rounded-md border px-2 py-0.5 font-mono text-[11px]',
                        settings.ai.ollamaModel === m
                          ? cn(accent.border, accent.bgSoft, accent.text)
                          : 'border-hairline surface-inset ink-3 hover-ink-1'
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {settings.ai.provider === 'nvidia' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1">
                {NVIDIA_MODELS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => patchAi({ nvidiaModel: m.id })}
                    className={cn(
                      'novva-press rounded-md border px-2 py-0.5 text-[11px]',
                      settings.ai.nvidiaModel === m.id
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] ink-3">Modelo NIM</span>
                  <input
                    type="text"
                    value={settings.ai.nvidiaModel}
                    onChange={(e) => patchAi({ nvidiaModel: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <div className="flex items-end gap-1.5">
                  <label className="min-w-0 flex-1">
                    <span className="text-[11px] ink-3">Chave NVIDIA (build.nvidia.com)</span>
                    <input
                      type="password"
                      value={settings.ai.nvidiaApiKey}
                      onChange={(e) => patchAi({ nvidiaApiKey: e.target.value })}
                      placeholder="nvapi-..."
                      className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={testingNvidia || !settings.ai.nvidiaApiKey.trim()}
                    onClick={() => void handleTestNvidia()}
                    className="novva-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-hairline surface-panel px-2.5 text-xs ink-1 hover:border-hairline-strong disabled:opacity-40"
                  >
                    <RefreshCw className={cn('size-3', testingNvidia && 'animate-spin')} />
                    Testar
                  </button>
                </div>
              </div>
            </div>
          )}

          {settings.ai.provider === 'openai' && (
            <div className="space-y-2.5">
              <div className="flex gap-1.5">
                {[
                  { label: 'Groq', url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
                  { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.0-flash-001' },
                  { label: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => patchAi({ openaiBaseUrl: preset.url, openaiModel: preset.model })}
                    className="novva-press rounded-md border border-hairline surface-inset px-2 py-1 text-[11px] ink-2 hover:border-hairline-strong hover-ink-1"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[11px] ink-3">URL base</span>
                  <input
                    type="text"
                    value={settings.ai.openaiBaseUrl}
                    onChange={(e) => patchAi({ openaiBaseUrl: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] ink-3">Modelo</span>
                  <input
                    type="text"
                    value={settings.ai.openaiModel}
                    onChange={(e) => patchAi({ openaiModel: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] ink-3">Chave API</span>
                  <input
                    type="password"
                    value={settings.ai.openaiApiKey}
                    onChange={(e) => patchAi({ openaiApiKey: e.target.value })}
                    placeholder="sk-..."
                    className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {settings.ai.provider === 'gemini' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] ink-3">Modelo</span>
                <input
                  type="text"
                  value={settings.ai.geminiModel}
                  onChange={(e) => patchAi({ geminiModel: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] ink-3">Chave API Gemini</span>
                <input
                  type="password"
                  value={settings.ai.geminiApiKey}
                  onChange={(e) => patchAi({ geminiApiKey: e.target.value })}
                  placeholder="AIza..."
                  className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* 3. INTEGRATIONS (WEBHOOKS + TODOIST) & UPDATER */}
      {tab === 'integrations' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-hairline overflow-y-auto sm:grid-cols-12 sm:divide-x sm:divide-y-0 sm:overflow-hidden">
          {/* Webhooks / Home Assistant / n8n / Make / Zapier */}
          <div className="flex min-h-0 flex-col gap-2 pb-3 sm:col-span-6 sm:pb-0 sm:pr-4">
            <SectionLabel meta={webhooks.length}>Webhooks / Casa Inteligente</SectionLabel>
            <form onSubmit={handleAddWebhook} className="space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="Frase (ex: acender luz)"
                  className="w-36 rounded-lg border border-hairline surface-inset px-2 py-1 text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                />
                <input
                  type="url"
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  placeholder="https://n8n... ou Home Assistant"
                  className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2 py-1 font-mono text-[11px] ink-1 placeholder:opacity-50 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Adicionar webhook"
                  className={cn(
                    'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg',
                    accent.bgSolid
                  )}
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
            </form>

            <div className="flex-1 divide-y divide-hairline overflow-y-auto pr-0.5">
              {webhooks.length === 0 ? (
                <p className="py-4 text-xs ink-3 text-pretty">
                  Conecte n8n, Make, Zapier, IFTTT ou Home Assistant para disparar por voz.
                </p>
              ) : (
                webhooks.map((w) => (
                  <div key={w.id} className="group flex items-center justify-between gap-2 py-1.5 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-medium ink-1">{w.name}</div>
                      <div className="truncate font-mono text-[10px] ink-4">{w.url}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await desktopBridge.triggerWebhook(w);
                          onStatusFeedback(res.message);
                        }}
                        aria-label={`Disparar ${w.name}`}
                        className="novva-press flex size-6 items-center justify-center rounded border border-hairline surface-panel ink-2 hover-ink-1"
                      >
                        <Play className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWebhook(w.id)}
                        aria-label={`Remover ${w.name}`}
                        className="flex size-6 items-center justify-center ink-4 hover:text-rose-400"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Todoist + Local/Remote Auto-Updater */}
          <div className="flex flex-col justify-between gap-3 pt-3 sm:col-span-6 sm:pl-4 sm:pt-0">
            <label className="block">
              <span className="text-[11px] uppercase ink-3">Token Todoist (opcional)</span>
              <input
                type="password"
                value={settings.todoistToken}
                onChange={(e) => patch({ todoistToken: e.target.value })}
                placeholder="Sincroniza tarefas na aba Espaço"
                className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
              />
            </label>

            <div className="space-y-2 border-t border-hairline pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <SectionLabel meta={`v${updateState.currentVersion}`}>Atualizações</SectionLabel>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onPickLocalUpdate}
                    className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
                  >
                    <FolderOpen className="size-3" />
                    Arquivo local
                  </button>

                  {updateState.status === 'downloaded' ? (
                    <button
                      type="button"
                      onClick={onInstallUpdate}
                      className={cn(
                        'novva-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium',
                        accent.bgSolid
                      )}
                    >
                      <RotateCw className="size-3" />
                      Reiniciar e instalar
                    </button>
                  ) : updateState.status === 'available' && updateState.isPackaged ? (
                    <button
                      type="button"
                      onClick={onDownloadUpdate}
                      className={cn(
                        'novva-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium',
                        accent.bgSolid
                      )}
                    >
                      <Download className="size-3" />
                      Baixar
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                      onClick={onCheckUpdates}
                      className="novva-press inline-flex items-center gap-1.5 rounded-lg border border-hairline surface-panel px-2.5 py-1 text-[11px] font-medium ink-1 hover:border-hairline-strong disabled:opacity-45"
                    >
                      <RefreshCw
                        className={cn(
                          'size-3',
                          (updateState.status === 'checking' || updateState.status === 'downloading') &&
                            'animate-spin'
                        )}
                      />
                      {updateState.status === 'checking'
                        ? 'Verificando...'
                        : updateState.status === 'downloading'
                          ? `${updateState.percent ?? 0}%`
                          : 'Verificar'}
                    </button>
                  )}
                </div>
              </div>

              {updateState.status === 'downloading' && (
                <div className="h-1 w-full overflow-hidden rounded-full bg-track">
                  <div
                    className={cn('h-full rounded-full transition-[width] duration-200', accent.dot)}
                    style={{ width: `${updateState.percent ?? 0}%` }}
                  />
                </div>
              )}

              {updateState.message && (
                <p className="text-[11px] ink-3 text-pretty">{updateState.message}</p>
              )}

              <input
                type="text"
                value={settings.updateSource}
                onChange={(e) => patch({ updateSource: e.target.value })}
                placeholder="usuario/repo, URL ou pasta local"
                aria-label="Origem das atualizações"
                className="w-full rounded-lg border border-hairline surface-inset px-2.5 py-1 font-mono text-[11px] ink-2 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
