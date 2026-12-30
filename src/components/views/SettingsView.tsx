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
import {
  EDGE_NEURAL_VOICES,
  listMicrophones,
  listPortugueseVoices,
  speakText,
} from '@/lib/voice';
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
  PiperStatus,
  TtsEngine,
  UpdateState,
  WebhookIntegration,
  WhatsAppBridgeStatus,
} from '@/types/novva';

interface SettingsViewProps {
  accent: AccentTokens;
  settings: NovvaSettings;
  webhooks: WebhookIntegration[];
  updateState: UpdateState;
  lockedTab?: 'general' | 'integrations';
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
  lockedTab,
  onAddWebhook,
  onDeleteWebhook,
  onCheckUpdates,
  onPickLocalUpdate,
  onDownloadUpdate,
  onInstallUpdate,
  onUpdate,
  onStatusFeedback,
}: SettingsViewProps) {
  const [tab, setTab] = useState<'general' | 'ai' | 'integrations'>(lockedTab || 'general');
  const activeTab = lockedTab || tab;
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
  const [piperStatus, setPiperStatus] = useState<PiperStatus>({
    available: false,
    binaryPath: null,
    models: [],
  });
  const [waStatus, setWaStatus] = useState<WhatsAppBridgeStatus>({
    state: 'disconnected',
    qrDataUrl: null,
    meName: null,
    mePhone: null,
    contactsCount: 0,
  });
  const [waTestTarget, setWaTestTarget] = useState('');
  const [waTestText, setWaTestText] = useState('');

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
    void desktopBridge.getPiperStatus().then(setPiperStatus);
    void desktopBridge.waGetStatus().then(setWaStatus);
    return desktopBridge.onWaStatus(setWaStatus);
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
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {!lockedTab && (
        <div className="bento-card flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-hairline px-3 py-2">
          <SegmentedControl<'general' | 'ai' | 'integrations'>
            layoutGroupId="settings-sections"
            size="xs"
            value={activeTab}
            onChange={setTab}
            options={[
              { id: 'general', label: 'Comportamento e Voz' },
              { id: 'ai', label: 'Motor de IA' },
              { id: 'integrations', label: 'Integrações e Update' },
            ]}
          />
          <span className="rounded-full border border-hairline surface-inset px-2 py-0.5 font-mono text-[10px] font-semibold ink-3 tabular-nums">
            v{updateState.currentVersion}
          </span>
        </div>
      )}

      {/* 1. GENERAL & VOICE */}
      {activeTab === 'general' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
          <section
            aria-label="Perfil e comportamento"
            className="bento-card min-h-0 space-y-2.5 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-6"
          >
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] font-medium ink-3">Seu nome</span>
                <input
                  type="text"
                  value={settings.userName}
                  onChange={(e) => patch({ userName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium ink-3">Cidade (clima)</span>
                <input
                  type="text"
                  value={settings.city}
                  onChange={(e) => patch({ city: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
            </div>

            <div className="divide-y divide-hairline rounded-xl border border-hairline surface-inset px-2.5 py-0.5">
              <ToggleSwitch
                label="Preview de widgets ao passar o mouse"
                detail="Passar o mouse na ilha abre o preview com Spotify, Clima e Memória"
                checked={settings.bar.hoverPreviewEnabled ?? true}
                accent={accent}
                onCheckedChange={(v) =>
                  onUpdate({
                    ...settings,
                    hoverToOpen: v,
                    bar: { ...settings.bar, hoverPreviewEnabled: v },
                  })
                }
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
              <ToggleSwitch
                label="Audio Ducking (abaixar música ao falar/ouvir)"
                checked={settings.audioDucking ?? true}
                accent={accent}
                onCheckedChange={(v) => patch({ audioDucking: v })}
              />
              <ToggleSwitch
                label="Não Perturbe do Windows no Modo Foco"
                detail="Silencia notificações do Windows automaticamente enquanto o Modo Foco estiver aberto"
                checked={settings.focusMuteNotifications ?? true}
                accent={accent}
                onCheckedChange={(v) => patch({ focusMuteNotifications: v })}
              />
              <ToggleSwitch
                label="Widgets flutuantes na Área de Trabalho"
                detail="Relógio, Spotify, água e próxima tarefa soltos no desktop"
                checked={Boolean(settings.desktopWidgetsEnabled)}
                accent={accent}
                onCheckedChange={(v) => {
                  patch({ desktopWidgetsEnabled: v });
                  void desktopBridge.toggleWidgetWindow(v);
                }}
              />
            </div>

            <div>
              <button
                type="button"
                onClick={() => desktopBridge.openOnboarding()}
                className="novva-press focus-ring w-full rounded-xl border border-hairline surface-inset px-3 py-2 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
              >
                Abrir janela de permissões (Mic / Câmera)
              </button>
            </div>
          </section>

          <section
            aria-label="Voz e microfone"
            className="bento-card min-h-0 space-y-2.5 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-6"
          >
            <div className="flex items-center justify-between">
              <SectionLabel>Voz Neural (TTS)</SectionLabel>
              <button
                type="button"
                onClick={() =>
                  speakText(
                    `Olá ${settings.userName || ''}, ${settings.assistantName || 'Novva'} pronto para conversar com voz natural.`,
                    {
                      rate: settings.voiceRate,
                      voiceName: settings.voiceName,
                      ttsEngine: settings.ttsEngine || 'edge',
                      edgeVoice: settings.edgeVoice || 'pt-BR-FranciscaNeural',
                      piperEnabled: settings.ttsEngine === 'piper' || settings.piperEnabled,
                      piperModelPath: settings.piperModelPath,
                      onError: (msg) => onStatusFeedback(msg),
                    }
                  )
                }
                className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-panel px-2.5 py-1 text-[11px] font-medium ink-1 hover:border-hairline-strong"
              >
                <Volume2 className="size-3" />
                Ouvir teste
              </button>
            </div>

            <ToggleSwitch
              label="Responder falando"
              checked={settings.voiceReply}
              accent={accent}
              onCheckedChange={(v) => patch({ voiceReply: v })}
            />

            <div>
              <SectionLabel className="mb-1.5">Motor de voz</SectionLabel>
              <SegmentedControl<TtsEngine>
                layoutGroupId="tts-engine-selector"
                size="xs"
                value={settings.ttsEngine || (settings.piperEnabled ? 'piper' : 'edge')}
                onChange={(ttsEngine) =>
                  patch({ ttsEngine, piperEnabled: ttsEngine === 'piper' })
                }
                options={[
                  { id: 'edge', label: 'Voz Neural (Grátis)' },
                  { id: 'piper', label: 'Piper Local' },
                  { id: 'browser', label: 'Windows' },
                ]}
              />
            </div>

            {(settings.ttsEngine || 'edge') === 'edge' && (
              <div className="space-y-2 rounded-xl border border-hairline surface-inset p-2.5">
                <div className="text-xs font-medium ink-1">
                  Vozes neurais PT-BR (grátis, sem chave de API)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EDGE_NEURAL_VOICES.map((v) => {
                    const active = (settings.edgeVoice || 'pt-BR-FranciscaNeural') === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => patch({ edgeVoice: v.id, ttsEngine: 'edge' })}
                        className={cn(
                          'novva-press rounded-lg border px-2 py-1.5 text-left',
                          active
                            ? cn(accent.border, accent.bgSoft, 'ink-1')
                            : 'border-hairline surface-panel ink-3 hover-ink-1'
                        )}
                      >
                        <div className={cn('text-[11px] font-semibold', active && accent.text)}>
                          {v.label}
                        </div>
                        <div className="text-[10px] ink-4">{v.style}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {settings.ttsEngine === 'piper' && (
              <div className="rounded-xl border border-hairline surface-inset p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium ink-1">Voz neural offline (Piper TTS)</div>
                    <div className="text-[11px] ink-3">
                      {piperStatus.available
                        ? `${piperStatus.models.length} voz(es) .onnx detectada(s)`
                        : 'Instale piper.exe + modelo PT-BR (.onnx) em ~/piper'}
                    </div>
                  </div>
                  {!piperStatus.available && (
                    <button
                      type="button"
                      onClick={() =>
                        void desktopBridge.openTarget('https://github.com/rhasspy/piper/releases')
                      }
                      className="novva-press rounded-lg border border-hairline surface-panel px-2 py-1 text-[11px] font-medium ink-2 hover-ink-1"
                    >
                      Baixar Piper
                    </button>
                  )}
                </div>
                {piperStatus.models.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {piperStatus.models.map((m) => (
                      <button
                        key={m.path}
                        type="button"
                        onClick={() => patch({ piperModelPath: m.path, piperEnabled: true, ttsEngine: 'piper' })}
                        className={cn(
                          'novva-press rounded-md border px-2 py-0.5 font-mono text-[10px]',
                          settings.piperModelPath === m.path
                            ? cn(accent.border, accent.bgSoft, accent.text)
                            : 'border-hairline surface-panel ink-3 hover-ink-1'
                        )}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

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
          </section>
        </div>
      )}

      {/* 2. AI ENGINE */}
      {activeTab === 'ai' && (
        <section
          aria-label="Configuração do motor de IA"
          className="bento-card flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-2xl border border-hairline p-3.5"
        >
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
            <div className="rounded-xl border border-dashed border-hairline bg-white/[0.015] p-3.5 text-xs leading-relaxed ink-3 text-pretty">
              Comandos de PC, volume por app, modo game, clima, cotações, agenda, rotinas, webhooks, WhatsApp, tradutor e macros funcionam offline. Escolha Ollama, NVIDIA, OpenAI/Groq ou Gemini para conversa aberta com execução automática de ferramentas.
            </div>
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
        </section>
      )}

      {/* 3. INTEGRATIONS (WEBHOOKS + TODOIST) & UPDATER */}
      {activeTab === 'integrations' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
          {/* Left Column: WhatsApp Real (QR Code) + Webhooks Bento Stack */}
          <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5 sm:col-span-6">
            <section
              aria-label="WhatsApp Real por QR Code"
              className="bento-card space-y-2.5 rounded-2xl border border-hairline p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <SectionLabel>WhatsApp Real (QR Code)</SectionLabel>
                  <p className="mt-0.5 text-[11px] ink-3">
                    {waStatus.state === 'connected'
                      ? `${waStatus.meName || 'Conectado'}${waStatus.mePhone ? ` · +${waStatus.mePhone}` : ''} · ${waStatus.contactsCount} contato(s)`
                      : waStatus.message || 'Envie mensagens direto para seus contatos reais'}
                  </p>
                </div>
                {waStatus.state === 'connected' ? (
                  <button
                    type="button"
                    onClick={() => void desktopBridge.waDisconnect(true).then(setWaStatus)}
                    className="novva-press rounded-lg border border-hairline surface-inset px-2.5 py-1 text-[11px] font-semibold text-rose-400 hover:border-rose-400/50"
                  >
                    Desconectar
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={waStatus.state === 'connecting'}
                    onClick={() => void desktopBridge.waConnect().then(setWaStatus)}
                    className={cn(
                      'novva-press rounded-lg px-3 py-1 text-[11px] font-bold disabled:opacity-50',
                      accent.bgSolid
                    )}
                  >
                    {waStatus.state === 'connecting' ? 'Conectando...' : 'Conectar QR'}
                  </button>
                )}
              </div>

              {waStatus.state === 'qr' && waStatus.qrDataUrl && (
                <div className="flex items-center gap-3 rounded-xl border border-hairline surface-inset p-2.5">
                  <img
                    src={waStatus.qrDataUrl}
                    alt="QR Code do WhatsApp"
                    className="size-32 shrink-0 rounded-lg bg-white p-1"
                  />
                  <div className="text-[11px] leading-relaxed ink-2">
                    <div className="font-semibold ink-1">Escaneie no celular</div>
                    <p className="mt-1 ink-3">
                      Abra o WhatsApp → <strong>Aparelhos conectados</strong> →{' '}
                      <strong>Conectar aparelho</strong> e aponte para o QR Code.
                    </p>
                  </div>
                </div>
              )}

              {waStatus.state === 'connected' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!waTestTarget.trim() || !waTestText.trim()) return;
                    const res = await desktopBridge.waSend(waTestTarget.trim(), waTestText.trim());
                    onStatusFeedback(res.message);
                    if (res.ok) setWaTestText('');
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={waTestTarget}
                    onChange={(e) => setWaTestTarget(e.target.value)}
                    placeholder="Nome ou DDD+número"
                    className="w-36 rounded-xl border border-hairline surface-inset px-2.5 py-1 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={waTestText}
                    onChange={(e) => setWaTestText(e.target.value)}
                    placeholder="Mensagem rápida..."
                    className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-2.5 py-1 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!waTestTarget.trim() || !waTestText.trim()}
                    className={cn(
                      'novva-press rounded-xl px-2.5 py-1 text-[11px] font-bold disabled:opacity-40',
                      accent.bgSolid
                    )}
                  >
                    Enviar
                  </button>
                </form>
              )}
            </section>

            {/* Webhooks Bento Card */}
            <section
              aria-label="Webhooks e casa inteligente"
              className="bento-card flex min-h-0 flex-1 flex-col gap-2.5 rounded-2xl border border-hairline p-3"
            >
            <div className="flex shrink-0 items-center justify-between gap-2">
              <SectionLabel>Webhooks / Casa Inteligente</SectionLabel>
              <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold ink-2 tabular-nums">
                {webhooks.length}
              </span>
            </div>
            <form onSubmit={handleAddWebhook} className="shrink-0 space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="Frase (ex: acender luz)"
                  className="w-36 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
                />
                <input
                  type="url"
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  placeholder="https://n8n... ou Home Assistant"
                  className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 font-mono text-[11px] ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Adicionar webhook"
                  className={cn(
                    'novva-press flex size-8 shrink-0 items-center justify-center rounded-xl',
                    accent.bgSolid
                  )}
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
            </form>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {webhooks.length === 0 ? (
                <div className="flex h-full min-h-[100px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                  <p className="text-xs font-medium ink-2">Nenhum webhook conectado</p>
                  <p className="mt-0.5 text-[11px] ink-4 text-pretty">
                    Conecte n8n, Make, Zapier, IFTTT ou Home Assistant para disparar por voz.
                  </p>
                </div>
              ) : (
                webhooks.map((w) => (
                  <div
                    key={w.id}
                    className="group flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs hover:border-hairline-strong"
                  >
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
                        className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-panel ink-2 hover-ink-1"
                      >
                        <Play className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWebhook(w.id)}
                        aria-label={`Remover ${w.name}`}
                        className="flex size-6 items-center justify-center rounded-lg ink-4 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
          </div>

          {/* Todoist + Calendar ICS + IMAP Email + Auto-Updater Bento Stack */}
          <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5 sm:col-span-6">
            <section
              aria-label="Calendário e E-mail IMAP"
              className="bento-card space-y-2 rounded-2xl border border-hairline p-3"
            >
              <label className="block">
                <SectionLabel>Calendário de Reuniões (.ics)</SectionLabel>
                <input
                  type="url"
                  value={settings.calendarIcsUrl || ''}
                  onChange={(e) => patch({ calendarIcsUrl: e.target.value })}
                  placeholder="URL secreta iCal do Google Calendar / Outlook (.ics)"
                  className="mt-1.5 w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 font-mono text-[11px] ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
                />
              </label>

              <div className="border-t border-hairline pt-2">
                <SectionLabel className="mb-1.5">E-mail IMAP (Gmail / Outlook / iCloud)</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={settings.imap?.host || 'imap.gmail.com'}
                    onChange={(e) =>
                      patch({ imap: { ...(settings.imap || { port: 993, user: '', password: '' }), host: e.target.value } })
                    }
                    placeholder="imap.gmail.com"
                    className="rounded-xl border border-hairline surface-inset px-2 py-1 font-mono text-[11px] ink-1 placeholder:opacity-45 focus:outline-none"
                  />
                  <input
                    type="email"
                    value={settings.imap?.user || ''}
                    onChange={(e) =>
                      patch({ imap: { ...(settings.imap || { host: 'imap.gmail.com', port: 993, password: '' }), user: e.target.value } })
                    }
                    placeholder="seu@email.com"
                    className="rounded-xl border border-hairline surface-inset px-2 py-1 text-[11px] ink-1 placeholder:opacity-45 focus:outline-none"
                  />
                  <input
                    type="password"
                    value={settings.imap?.password || ''}
                    onChange={(e) =>
                      patch({ imap: { ...(settings.imap || { host: 'imap.gmail.com', port: 993, user: '' }), password: e.target.value } })
                    }
                    placeholder="Senha de app (16 letras)"
                    className="col-span-2 rounded-xl border border-hairline surface-inset px-2.5 py-1 font-mono text-[11px] ink-1 placeholder:opacity-45 focus:outline-none"
                  />
                </div>
              </div>

              <label className="block border-t border-hairline pt-2">
                <SectionLabel>Token Todoist (opcional)</SectionLabel>
                <input
                  type="password"
                  value={settings.todoistToken}
                  onChange={(e) => patch({ todoistToken: e.target.value })}
                  placeholder="Sincroniza tarefas na aba Espaço"
                  className="mt-1.5 w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
                />
              </label>
            </section>

            <section
              aria-label="Atualizações do Novva"
              className="bento-card flex flex-col justify-between gap-2.5 rounded-2xl border border-hairline p-3"
            >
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
                className="w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 font-mono text-[11px] ink-2 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
              />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
