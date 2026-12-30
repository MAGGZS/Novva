import type {
  AudioSession,
  BarPosition,
  CalendarEventItem,
  CaptureSource,
  CodingCliEvent,
  CodingCliId,
  CodingCliStatus,
  DeepOptimizeResult,
  DesktopOrganizePreview,
  EmailSummaryItem,
  GameModeProResult,
  ImapConfig,
  NovvaPersistedState,
  NowPlayingSnapshot,
  PiperStatus,
  PowerPlanId,
  QuickContextPayload,
  TelemetrySnapshot,
  UpdateState,
  WhatsAppBridgeStatus,
  WhatsAppContact,
  WindowsTweakId,
  WindowsTweaksState,
} from '@/types/novva';

interface DesktopApi {
  isDesktop: true;
  setInteractive: (interactive: boolean) => void;
  focusWindow: () => void;
  setOverlayMode: (mode: 'bar' | 'fullscreen') => void;
  setBarPosition: (position: BarPosition) => void;
  setAutoHideFullscreen: (enabled: boolean) => void;
  setAutoHideBrowser: (enabled: boolean) => void;
  setWindowHidden: (hidden: boolean) => void;
  openAppWindow: (initialTab?: string) => void;
  openOnboarding: () => void;
  completeOnboarding: (openFullWindow?: boolean) => void;
  windowControl: (action: 'minimize' | 'maximize' | 'close' | 'to-island') => void;
  onStateSynced: (cb: (state: NovvaPersistedState) => void) => () => void;
  onNavigateTab: (cb: (tab: string) => void) => () => void;
  getTelemetry: (opts?: { light?: boolean; includeGpu?: boolean }) => Promise<TelemetrySnapshot>;
  killProcess: (pid: number) => Promise<{ ok: boolean; message: string }>;
  scanTemp: () => Promise<{ ok: boolean; mb: number; filesCount: number; filesRemoved: number }>;
  cleanTemp: () => Promise<{ ok: boolean; mb: number; filesCount: number; filesRemoved: number }>;
  openTarget: (target: string) => Promise<{ ok: boolean; message: string }>;
  mediaControl: (
    action: 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown'
  ) => Promise<{ ok: boolean; message?: string }>;
  getNowPlaying: () => Promise<NowPlayingSnapshot | null>;
  duckAudio: (ducking: boolean) => Promise<{ ok: boolean; duckedApp?: string }>;
  captureActiveContext: () => Promise<QuickContextPayload>;
  fetchCalendar: (url: string) => Promise<{ ok: boolean; events: CalendarEventItem[]; message: string }>;
  fetchEmails: (
    cfg: ImapConfig & { limit?: number }
  ) => Promise<{ ok: boolean; emails: EmailSummaryItem[]; unreadCount?: number; message: string }>;
  getPiperStatus: () => Promise<PiperStatus>;
  speakWithPiper: (
    text: string,
    modelPath?: string
  ) => Promise<{ ok: boolean; dataUrl: string | null; message?: string }>;
  speakWithEdge: (
    text: string,
    voice?: string,
    rate?: number
  ) => Promise<{ ok: boolean; dataUrl: string | null; message?: string }>;
  waGetStatus: () => Promise<WhatsAppBridgeStatus>;
  waConnect: () => Promise<WhatsAppBridgeStatus>;
  waDisconnect: (clearAuth?: boolean) => Promise<WhatsAppBridgeStatus>;
  waGetContacts: () => Promise<WhatsAppContact[]>;
  waSend: (
    phoneOrName: string,
    message: string
  ) => Promise<{ ok: boolean; notConnected?: boolean; recipient?: string; message: string }>;
  onWaStatus: (cb: (status: WhatsAppBridgeStatus) => void) => () => void;
  lockScreen: () => Promise<{ ok: boolean; message: string }>;
  setWindowsDnd: (enabled: boolean) => Promise<{ ok: boolean; message: string }>;
  toggleWidgetWindow: (show?: boolean) => Promise<boolean>;
  getWidgetStatus: () => Promise<boolean>;
  openFilePath: (filePath: string) => Promise<{ ok: boolean; message: string }>;
  onQuickContext: (cb: (ctx: QuickContextPayload) => void) => () => void;
  getAudioSessions: () => Promise<AudioSession[]>;
  setAppVolume: (
    appName: string,
    volumePercent?: number,
    muted?: boolean
  ) => Promise<{ ok: boolean; message: string }>;
  getPowerPlan: () => Promise<{ active: PowerPlanId; raw: string }>;
  setPowerPlan: (plan: PowerPlanId) => Promise<{ ok: boolean; message: string }>;
  getWindowsTweaks: () => Promise<WindowsTweaksState>;
  setWindowsTweak: (
    id: WindowsTweakId,
    enabled: boolean
  ) => Promise<{ ok: boolean; message: string }>;
  sendHotkey: (combo: string) => Promise<{ ok: boolean; message: string }>;
  getCaptureSources: () => Promise<CaptureSource[]>;
  saveRecording: (
    buffer: ArrayBuffer
  ) => Promise<{ ok: boolean; filePath?: string; folder?: string; message?: string }>;
  scanDesktop: () => Promise<DesktopOrganizePreview>;
  organizeDesktop: () => Promise<{ ok: boolean; movedCount: number; message: string }>;
  undoOrganizeDesktop: () => Promise<{ ok: boolean; restoredCount: number; message: string }>;
  downloadMedia: (
    url: string,
    mode: 'video' | 'audio'
  ) => Promise<{ ok: boolean; folder?: string; message: string }>;
  triggerWebhook: (cfg: {
    url: string;
    method?: 'POST' | 'GET';
    authHeader?: string;
    payloadJson?: string;
  }) => Promise<{ ok: boolean; status?: number; message: string }>;
  runDeepOptimize: () => Promise<DeepOptimizeResult>;
  toggleGameModePro: (active: boolean) => Promise<GameModeProResult>;
  detectCodingClis: () => Promise<CodingCliStatus[]>;
  runCodingCli: (payload: {
    cli: CodingCliId;
    prompt: string;
    cwd?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  cancelCodingCli: () => Promise<{ ok: boolean; message: string }>;
  onCodingCliEvent: (cb: (ev: CodingCliEvent) => void) => () => void;
  pickFolder: () => Promise<string | null>;
  pickFile: () => Promise<string | null>;
  getSttStatus: () => Promise<{ ready: boolean; model: string | null; error: string | null }>;
  transcribeAudio: (
    buffer: ArrayBuffer,
    opts?: { lang?: string; interim?: boolean; apiKey?: string; baseUrl?: string }
  ) => Promise<{ ok: boolean; text: string; engine?: string; message?: string }>;
  llmPostJson: (
    url: string,
    headers: Record<string, string>,
    body: unknown
  ) => Promise<{ ok: boolean; status: number; text: string }>;
  getUpdateState: () => Promise<UpdateState | null>;
  checkForUpdates: (source?: string) => Promise<UpdateState>;
  pickLocalUpdate: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<UpdateState>;
  installUpdate: () => Promise<boolean>;
  onUpdateStatus: (cb: (status: UpdateState) => void) => () => void;
  getClipboard: () => Promise<string>;
  setClipboard: (text: string) => Promise<boolean>;
  notify: (title: string, body: string) => Promise<boolean>;
  readStore: () => Promise<NovvaPersistedState | null>;
  writeStore: (payload: NovvaPersistedState) => Promise<boolean>;
  onShortcut: (cb: (action: string) => void) => () => void;
}

declare global {
  interface Window {
    novvaDesktop?: DesktopApi;
  }
}

const STORAGE_KEY = 'novva:state:v2';

// Realistic interactive desktop simulation when opened in browser preview
let simCpu = 24;
let simRam = 46;
let simProcesses = [
  { pid: 4120, name: 'chrome', memMB: 1480.4 },
  { pid: 8824, name: 'Code', memMB: 912.8 },
  { pid: 2290, name: 'Spotify', memMB: 342.1 },
  { pid: 6310, name: 'Discord', memMB: 298.5 },
  { pid: 1940, name: 'WhatsApp', memMB: 214.0 },
  { pid: 5502, name: 'WindowsTerminal', memMB: 118.2 },
];
let simAudioSessions: AudioSession[] = [
  { pid: 2290, name: 'Spotify', volume: 72, muted: false },
  { pid: 4120, name: 'chrome', volume: 85, muted: false },
  { pid: 6310, name: 'Discord', volume: 65, muted: false },
];
let simPowerPlan: PowerPlanId = 'balanced';
let simTweaks: WindowsTweaksState = {
  'game-mode': true,
  'mouse-raw': false,
  'no-start-ads': true,
  'no-transparency': false,
};
let simTempMb = 284.6;
const simStart = Date.now();

export const isDesktopRuntime = (): boolean => Boolean(window.novvaDesktop?.isDesktop);

export const desktopBridge = {
  setInteractive(interactive: boolean) {
    window.novvaDesktop?.setInteractive(interactive);
  },

  focusWindow() {
    window.novvaDesktop?.focusWindow();
  },

  setOverlayMode(mode: 'bar' | 'fullscreen') {
    window.novvaDesktop?.setOverlayMode(mode);
  },

  setBarPosition(position: BarPosition) {
    window.novvaDesktop?.setBarPosition(position);
  },

  setAutoHideFullscreen(enabled: boolean) {
    window.novvaDesktop?.setAutoHideFullscreen(enabled);
  },

  setAutoHideBrowser(enabled: boolean) {
    window.novvaDesktop?.setAutoHideBrowser(enabled);
  },

  setWindowHidden(hidden: boolean) {
    window.novvaDesktop?.setWindowHidden(hidden);
  },

  openAppWindow(initialTab?: string) {
    window.novvaDesktop?.openAppWindow(initialTab);
  },

  openOnboarding() {
    window.novvaDesktop?.openOnboarding();
  },

  completeOnboarding(openFullWindow?: boolean) {
    window.novvaDesktop?.completeOnboarding(openFullWindow);
  },

  windowControl(action: 'minimize' | 'maximize' | 'close' | 'to-island') {
    window.novvaDesktop?.windowControl(action);
  },

  onStateSynced(cb: (state: NovvaPersistedState) => void): () => void {
    if (window.novvaDesktop) return window.novvaDesktop.onStateSynced(cb);
    return () => {};
  },

  onNavigateTab(cb: (tab: string) => void): () => void {
    if (window.novvaDesktop) return window.novvaDesktop.onNavigateTab(cb);
    return () => {};
  },

  async getTelemetry(opts?: { light?: boolean; includeGpu?: boolean }): Promise<TelemetrySnapshot> {
    if (window.novvaDesktop) {
      return window.novvaDesktop.getTelemetry(opts);
    }
    simCpu = Math.max(6, Math.min(88, Math.round(simCpu + (Math.random() - 0.48) * 10)));
    simRam = Math.max(32, Math.min(82, Math.round(simRam + (Math.random() - 0.5) * 3)));
    const ramTotalGB = 32;
    const ramUsedGB = Number(((ramTotalGB * simRam) / 100).toFixed(1));
    const score = Math.max(
      24,
      Math.min(100, Math.round(100 - simCpu * 0.35 - Math.max(0, simRam - 45) * 0.65))
    );
    return {
      cpu: simCpu,
      ramPercent: simRam,
      ramUsedGB,
      ramTotalGB,
      score,
      uptimeSeconds: Math.floor((Date.now() - simStart) / 1000) + 14820,
      hostname: 'Estação local',
      cpuModel: 'Modo local',
      platform: 'win32',
      gpu: {
        name: 'GPU local',
        usage: Math.max(5, Math.min(95, Math.round(simCpu * 0.7))),
        tempC: Math.round(48 + simCpu * 0.25),
      },
      processes: simProcesses.map((p) => ({
        ...p,
        memMB: Number(Math.max(40, p.memMB + (Math.random() - 0.5) * 14).toFixed(1)),
      })),
    };
  },

  async killProcess(pid: number): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) {
      return window.novvaDesktop.killProcess(pid);
    }
    const target = simProcesses.find((p) => p.pid === pid);
    if (!target) return { ok: false, message: 'Processo não encontrado.' };
    simProcesses = simProcesses.filter((p) => p.pid !== pid);
    simRam = Math.max(26, simRam - 4);
    return { ok: true, message: `${target.name} (PID ${pid}) encerrado.` };
  },

  async scanTemp() {
    if (window.novvaDesktop) return window.novvaDesktop.scanTemp();
    return { ok: true, mb: simTempMb, filesCount: simTempMb > 0 ? 47 : 0, filesRemoved: 0 };
  },

  async cleanTemp() {
    if (window.novvaDesktop) return window.novvaDesktop.cleanTemp();
    const freed = simTempMb;
    simTempMb = 0;
    return { ok: true, mb: freed, filesCount: 47, filesRemoved: 47 };
  },

  async openTarget(target: string): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.openTarget(target);
    if (/^https?:/i.test(target)) {
      window.open(target, '_blank', 'noopener,noreferrer');
      return { ok: true, message: `Aberto em nova aba: ${target}` };
    }
    const webFallbacks: Record<string, string> = {
      whatsapp: 'https://web.whatsapp.com',
      spotify: 'https://open.spotify.com',
      discord: 'https://discord.com/app',
    };
    const fallback = webFallbacks[target.toLowerCase()];
    if (fallback) {
      window.open(fallback, '_blank', 'noopener,noreferrer');
      return { ok: true, message: `Abrindo ${target} no navegador.` };
    }
    return {
      ok: true,
      message: `Disponível no modo desktop (pnpm electron:dev): ${target}.`,
    };
  },

  async mediaControl(action: 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown') {
    if (window.novvaDesktop) return window.novvaDesktop.mediaControl(action);
    return { ok: true, message: `Mídia: ${action}` };
  },

  async getNowPlaying(): Promise<NowPlayingSnapshot | null> {
    if (window.novvaDesktop) return window.novvaDesktop.getNowPlaying();
    return null;
  },

  async duckAudio(ducking: boolean): Promise<{ ok: boolean; duckedApp?: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.duckAudio(ducking);
    return { ok: true };
  },

  async captureActiveContext(): Promise<QuickContextPayload> {
    if (window.novvaDesktop) return window.novvaDesktop.captureActiveContext();
    let clip = '';
    try {
      clip = await navigator.clipboard.readText();
    } catch {
      clip = '';
    }
    return { selectedText: clip, screenshotDataUrl: null, capturedAt: Date.now() };
  },

  async fetchCalendar(
    url: string
  ): Promise<{ ok: boolean; events: CalendarEventItem[]; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.fetchCalendar(url);
    return { ok: false, events: [], message: 'Calendário .ics disponível no app desktop.' };
  },

  async fetchEmails(
    cfg: ImapConfig & { limit?: number }
  ): Promise<{ ok: boolean; emails: EmailSummaryItem[]; unreadCount?: number; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.fetchEmails(cfg);
    return { ok: false, emails: [], message: 'Leitura de e-mail IMAP disponível no app desktop.' };
  },

  async getPiperStatus(): Promise<PiperStatus> {
    if (window.novvaDesktop) return window.novvaDesktop.getPiperStatus();
    return { available: false, binaryPath: null, models: [] };
  },

  async speakWithPiper(
    text: string,
    modelPath?: string
  ): Promise<{ ok: boolean; dataUrl: string | null; message?: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.speakWithPiper(text, modelPath);
    return { ok: false, dataUrl: null, message: 'Piper disponível apenas no desktop.' };
  },

  async speakWithEdge(
    text: string,
    voice?: string,
    rate?: number
  ): Promise<{ ok: boolean; dataUrl: string | null; message?: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.speakWithEdge(text, voice, rate);
    return { ok: false, dataUrl: null, message: 'Edge Neural TTS disponível no app desktop.' };
  },

  async waGetStatus(): Promise<WhatsAppBridgeStatus> {
    if (window.novvaDesktop) return window.novvaDesktop.waGetStatus();
    return {
      state: 'disconnected',
      qrDataUrl: null,
      meName: null,
      mePhone: null,
      contactsCount: 0,
      message: 'Conexão por QR Code funciona no app desktop.',
    };
  },

  async waConnect(): Promise<WhatsAppBridgeStatus> {
    if (window.novvaDesktop) return window.novvaDesktop.waConnect();
    return {
      state: 'disconnected',
      qrDataUrl: null,
      meName: null,
      mePhone: null,
      contactsCount: 0,
      message: 'Disponível no app desktop.',
    };
  },

  async waDisconnect(clearAuth = false): Promise<WhatsAppBridgeStatus> {
    if (window.novvaDesktop) return window.novvaDesktop.waDisconnect(clearAuth);
    return {
      state: 'disconnected',
      qrDataUrl: null,
      meName: null,
      mePhone: null,
      contactsCount: 0,
      message: 'Desconectado.',
    };
  },

  async waGetContacts(): Promise<WhatsAppContact[]> {
    if (window.novvaDesktop) return window.novvaDesktop.waGetContacts();
    return [];
  },

  async waSend(
    phoneOrName: string,
    message: string
  ): Promise<{ ok: boolean; notConnected?: boolean; recipient?: string; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.waSend(phoneOrName, message);
    return {
      ok: false,
      notConnected: true,
      message: 'Envio direto WhatsApp disponível no app desktop.',
    };
  },

  onWaStatus(cb: (status: WhatsAppBridgeStatus) => void): () => void {
    if (window.novvaDesktop) return window.novvaDesktop.onWaStatus(cb);
    return () => {};
  },

  async lockScreen(): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.lockScreen();
    return { ok: false, message: 'Bloqueio disponível no app desktop.' };
  },

  async setWindowsDnd(enabled: boolean): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.setWindowsDnd(enabled);
    return { ok: true, message: enabled ? 'Não Perturbe ativado.' : 'Notificações restauradas.' };
  },

  async toggleWidgetWindow(show?: boolean): Promise<boolean> {
    if (window.novvaDesktop) return window.novvaDesktop.toggleWidgetWindow(show);
    return false;
  },

  async getWidgetStatus(): Promise<boolean> {
    if (window.novvaDesktop) return window.novvaDesktop.getWidgetStatus();
    return false;
  },

  async openFilePath(filePath: string): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.openFilePath(filePath);
    return { ok: false, message: 'Abertura direta disponível no modo desktop.' };
  },

  onQuickContext(cb: (ctx: QuickContextPayload) => void): () => void {
    if (window.novvaDesktop) return window.novvaDesktop.onQuickContext(cb);
    const handler = (e: KeyboardEvent) => {
      if (e.altKey && e.code === 'KeyA') {
        e.preventDefault();
        void desktopBridge.captureActiveContext().then(cb);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  },

  async getAudioSessions(): Promise<AudioSession[]> {
    if (window.novvaDesktop) return window.novvaDesktop.getAudioSessions();
    return simAudioSessions.map((s) => ({ ...s }));
  },

  async setAppVolume(
    appName: string,
    volumePercent?: number,
    muted?: boolean
  ): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) {
      return window.novvaDesktop.setAppVolume(appName, volumePercent, muted);
    }
    const q = appName.toLowerCase();
    let found = false;
    simAudioSessions = simAudioSessions.map((s) => {
      if (s.name.toLowerCase().includes(q)) {
        found = true;
        return {
          ...s,
          volume: typeof volumePercent === 'number' ? Math.max(0, Math.min(100, Math.round(volumePercent))) : s.volume,
          muted: typeof muted === 'boolean' ? muted : s.muted,
        };
      }
      return s;
    });
    if (!found) return { ok: false, message: `Nenhuma sessão de áudio ativa para "${appName}".` };
    return {
      ok: true,
      message:
        typeof volumePercent === 'number'
          ? `Volume de ${appName} em ${Math.round(volumePercent)}%.`
          : `${appName} ${muted ? 'silenciado' : 'reativado'}.`,
    };
  },

  async getPowerPlan(): Promise<{ active: PowerPlanId; raw: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.getPowerPlan();
    const names: Record<PowerPlanId, string> = {
      balanced: 'Equilibrado',
      'high-performance': 'Alto desempenho',
      'power-saver': 'Economia de energia',
    };
    return { active: simPowerPlan, raw: names[simPowerPlan] };
  },

  async setPowerPlan(plan: PowerPlanId): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.setPowerPlan(plan);
    simPowerPlan = plan;
    const names: Record<PowerPlanId, string> = {
      balanced: 'Equilibrado',
      'high-performance': 'Alto desempenho',
      'power-saver': 'Economia de energia',
    };
    return { ok: true, message: `Plano de energia: ${names[plan]}.` };
  },

  async getWindowsTweaks(): Promise<WindowsTweaksState> {
    if (window.novvaDesktop) return window.novvaDesktop.getWindowsTweaks();
    return { ...simTweaks };
  },

  async setWindowsTweak(
    id: WindowsTweakId,
    enabled: boolean
  ): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.setWindowsTweak(id, enabled);
    simTweaks = { ...simTweaks, [id]: enabled };
    return { ok: true, message: `Ajuste ${enabled ? 'aplicado' : 'revertido'}.` };
  },

  async sendHotkey(combo: string): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.sendHotkey(combo);
    return { ok: true, message: `Atalho ${combo} pronto (modo desktop envia ao app ativo).` };
  },

  async getCaptureSources(): Promise<CaptureSource[]> {
    if (window.novvaDesktop) return window.novvaDesktop.getCaptureSources();
    return [];
  },

  async saveRecording(
    buffer: ArrayBuffer
  ): Promise<{ ok: boolean; filePath?: string; folder?: string; message?: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.saveRecording(buffer);
    const blob = new Blob([buffer], { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `novva-${Date.now()}.webm`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { ok: true, filePath: a.download };
  },

  async scanDesktop(): Promise<DesktopOrganizePreview> {
    if (window.novvaDesktop) return window.novvaDesktop.scanDesktop();
    return { totalFiles: 0, groups: {}, hasUndo: false };
  },

  async organizeDesktop() {
    if (window.novvaDesktop) return window.novvaDesktop.organizeDesktop();
    return {
      ok: false,
      movedCount: 0,
      message: 'Organizador da Área de Trabalho funciona no modo desktop (.exe / .bat).',
    };
  },

  async undoOrganizeDesktop() {
    if (window.novvaDesktop) return window.novvaDesktop.undoOrganizeDesktop();
    return { ok: false, restoredCount: 0, message: 'Disponível no modo desktop.' };
  },

  async downloadMedia(url: string, mode: 'video' | 'audio') {
    if (window.novvaDesktop) return window.novvaDesktop.downloadMedia(url, mode);
    return {
      ok: false,
      message: 'Download direto via yt-dlp funciona no modo desktop (.exe / .bat).',
    };
  },

  async triggerWebhook(cfg: {
    url: string;
    method?: 'POST' | 'GET';
    authHeader?: string;
    payloadJson?: string;
  }) {
    if (window.novvaDesktop) return window.novvaDesktop.triggerWebhook(cfg);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cfg.authHeader?.trim()) headers.Authorization = cfg.authHeader.trim();
      const res = await fetch(cfg.url, {
        method: cfg.method === 'GET' ? 'GET' : 'POST',
        headers,
        body: cfg.method === 'GET' ? undefined : cfg.payloadJson || undefined,
      });
      return {
        ok: res.ok,
        status: res.status,
        message: res.ok ? `Webhook disparado (HTTP ${res.status}).` : `HTTP ${res.status}.`,
      };
    } catch {
      return { ok: false, message: 'Erro de rede/CORS (no modo desktop não há bloqueio CORS).' };
    }
  },

  async runDeepOptimize(): Promise<DeepOptimizeResult> {
    if (window.novvaDesktop) return window.novvaDesktop.runDeepOptimize();
    const freed = simTempMb;
    const beforeRam = simRam;
    simTempMb = 0;
    simRam = Math.max(28, simRam - 4);
    return {
      ok: true,
      restorePointCreated: true,
      restorePointNote: 'Simulação: no desktop cria Ponto de Restauração do Windows.',
      tempFreedMB: freed,
      tweaksApplied: ['Sugestões do Iniciar desativadas', 'Dicas em segundo plano reduzidas'],
      beforeRamPercent: beforeRam,
      afterRamPercent: simRam,
      message: `Otimização profunda concluída (${freed} MB limpos).`,
    };
  },

  async toggleGameModePro(active: boolean): Promise<GameModeProResult> {
    if (window.novvaDesktop) return window.novvaDesktop.toggleGameModePro(active);
    const before = {
      cpu: simCpu,
      ramPercent: simRam,
      ramUsedGB: Number(((32 * simRam) / 100).toFixed(1)),
      powerPlan: simPowerPlan,
    };
    simPowerPlan = active ? 'high-performance' : 'balanced';
    simRam = active ? Math.max(28, simRam - 3) : Math.min(70, simRam + 2);
    const after = {
      cpu: Math.max(8, active ? simCpu - 4 : simCpu + 2),
      ramPercent: simRam,
      ramUsedGB: Number(((32 * simRam) / 100).toFixed(1)),
      powerPlan: simPowerPlan,
    };
    return {
      ok: true,
      active,
      before,
      after,
      canUndo: active,
      message: active
        ? 'Pro Max ativado: Alto Desempenho e Modo Jogo ligados.'
        : 'Configuração anterior restaurada.',
    };
  },

  async detectCodingClis(): Promise<CodingCliStatus[]> {
    if (window.novvaDesktop) return window.novvaDesktop.detectCodingClis();
    return [
      { id: 'claude', label: 'Claude Code', command: 'claude', installed: false },
      { id: 'codex', label: 'Codex CLI', command: 'codex', installed: false },
      { id: 'gemini', label: 'Gemini CLI', command: 'gemini', installed: false },
    ];
  },

  async runCodingCli(payload: {
    cli: CodingCliId;
    prompt: string;
    cwd?: string;
  }): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.runCodingCli(payload);
    return {
      ok: false,
      message: 'Execução de CLIs locais (Claude Code, Codex, Gemini) funciona no app desktop.',
    };
  },

  async cancelCodingCli(): Promise<{ ok: boolean; message: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.cancelCodingCli();
    return { ok: false, message: 'Nenhuma CLI ativa.' };
  },

  onCodingCliEvent(cb: (ev: CodingCliEvent) => void): () => void {
    if (window.novvaDesktop) return window.novvaDesktop.onCodingCliEvent(cb);
    return () => {};
  },

  async pickFolder(): Promise<string | null> {
    if (window.novvaDesktop) return window.novvaDesktop.pickFolder();
    return null;
  },

  async pickFile(): Promise<string | null> {
    if (window.novvaDesktop) return window.novvaDesktop.pickFile();
    return null;
  },

  async getSttStatus(): Promise<{ ready: boolean; model: string | null; error: string | null }> {
    if (window.novvaDesktop) return window.novvaDesktop.getSttStatus();
    return { ready: false, model: null, error: null };
  },

  async transcribeAudio(
    buffer: ArrayBuffer,
    opts?: { lang?: string; interim?: boolean; apiKey?: string; baseUrl?: string }
  ): Promise<{ ok: boolean; text: string; engine?: string; message?: string }> {
    if (window.novvaDesktop) return window.novvaDesktop.transcribeAudio(buffer, opts);
    return { ok: false, text: '', message: 'Transcrição nativa disponível no app desktop.' };
  },

  async llmPostJson(
    url: string,
    headers: Record<string, string>,
    body: unknown
  ): Promise<{ ok: boolean; status: number; text: string }> {
    if (window.novvaDesktop) {
      return window.novvaDesktop.llmPostJson(url, headers, body);
    }
    // In Vite dev preview, route NVIDIA NIM through local Vite proxy to avoid browser CORS errors
    const resolvedUrl = url.startsWith('https://integrate.api.nvidia.com')
      ? url.replace('https://integrate.api.nvidia.com', '/nvidia-api')
      : url;
    const res = await fetch(resolvedUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    return { ok: res.ok, status: res.status, text: await res.text() };
  },

  async getUpdateState(): Promise<UpdateState> {
    if (window.novvaDesktop) {
      const state = await window.novvaDesktop.getUpdateState();
      if (state) return state;
    }
    return {
      status: 'idle',
      currentVersion: '1.0.0',
      isPackaged: false,
    };
  },

  async checkForUpdates(source?: string): Promise<UpdateState> {
    if (window.novvaDesktop) {
      return window.novvaDesktop.checkForUpdates(source);
    }
    return {
      status: 'up-to-date',
      currentVersion: '1.0.0',
      isPackaged: false,
      message: 'Versão v1.0.0. Atualização automática funciona no aplicativo .exe.',
    };
  },

  async pickLocalUpdate(): Promise<UpdateState> {
    if (window.novvaDesktop) {
      return window.novvaDesktop.pickLocalUpdate();
    }
    return {
      status: 'error',
      currentVersion: '1.0.0',
      isPackaged: false,
      message: 'Seleção de arquivo .exe local disponível no app desktop.',
    };
  },

  async downloadUpdate(): Promise<UpdateState> {
    if (window.novvaDesktop) {
      return window.novvaDesktop.downloadUpdate();
    }
    return {
      status: 'error',
      currentVersion: '1.0.0',
      isPackaged: false,
      message: 'Disponível apenas no aplicativo instalado (.exe).',
    };
  },

  async installUpdate(): Promise<boolean> {
    if (window.novvaDesktop) {
      return window.novvaDesktop.installUpdate();
    }
    return false;
  },

  onUpdateStatus(cb: (status: UpdateState) => void): () => void {
    if (window.novvaDesktop) {
      return window.novvaDesktop.onUpdateStatus(cb);
    }
    return () => {};
  },

  async getClipboard(): Promise<string> {
    if (window.novvaDesktop) return window.novvaDesktop.getClipboard();
    try {
      return await navigator.clipboard.readText();
    } catch {
      return '';
    }
  },

  async setClipboard(text: string): Promise<boolean> {
    if (window.novvaDesktop) return window.novvaDesktop.setClipboard(text);
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  },

  async notify(title: string, body: string): Promise<boolean> {
    if (window.novvaDesktop) return window.novvaDesktop.notify(title, body);
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
      return true;
    }
    return false;
  },

  async readStore(): Promise<NovvaPersistedState | null> {
    if (window.novvaDesktop) return window.novvaDesktop.readStore();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as NovvaPersistedState) : null;
    } catch {
      return null;
    }
  },

  async writeStore(payload: NovvaPersistedState): Promise<boolean> {
    if (window.novvaDesktop) return window.novvaDesktop.writeStore(payload);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  },

  onShortcut(cb: (action: string) => void): () => void {
    if (window.novvaDesktop) return window.novvaDesktop.onShortcut(cb);
    const handler = (e: KeyboardEvent) => {
      if (e.altKey && e.code === 'Space') {
        e.preventDefault();
        cb('toggle-bar');
      } else if (e.altKey && e.shiftKey && e.code === 'KeyB') {
        e.preventDefault();
        cb('toggle-privacy');
      } else if (e.altKey && e.code === 'KeyQ') {
        e.preventDefault();
        cb('toggle-radial');
      } else if (e.altKey && e.code === 'KeyT') {
        e.preventDefault();
        cb('open-translate');
      } else if (e.altKey && e.code === 'KeyJ') {
        e.preventDefault();
        cb('toggle-hud');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  },
};
