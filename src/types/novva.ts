export type TabId =
  | 'now'
  | 'chat'
  | 'memory'
  | 'tasks'
  | 'reminders'
  | 'habits'
  | 'timers'
  | 'music'
  | 'clipboard'
  | 'routines'
  | 'system'
  | 'studio'
  | 'workspace';

export type WindowSectionId =
  | 'home'
  | 'chat'
  | 'memory'
  | 'tasks'
  | 'personalize'
  | 'brain'
  | 'functions'
  | 'voice'
  | 'notch'
  | 'routines'
  | 'system'
  | 'studio'
  | 'connections';

export type HoverWidgetId =
  | 'spotify'
  | 'weather'
  | 'memory'
  | 'clock'
  | 'tasks'
  | 'quotes'
  | 'quickActions';

export type HoverWidgetSize = 'compact' | 'wide';

export interface HoverWidgetConfig {
  id: HoverWidgetId;
  enabled: boolean;
  size: HoverWidgetSize;
}

export interface CustomShortcutItem {
  id: string;
  name: string;
  target: string;
  createdAt: number;
}

export type BarShape = 'notch' | 'island' | 'capsule';

export type BarPosition = 'top-center' | 'top-left' | 'top-right';

export type CallSoundId = 'none' | 'bell' | 'crystal' | 'pulse' | 'soft';

export type BarLayoutMode = 'classic' | 'columns';

export type SurfaceTheme = 'obsidian' | 'graphite' | 'glass' | 'midnight' | 'light';

export type AccentPreset = 'lime' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'custom';

export type AssistantMood =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'happy'
  | 'laugh'
  | 'love'
  | 'cool'
  | 'surprised'
  | 'angry'
  | 'cry'
  | 'sleep'
  | 'done'
  | 'alert';

export type MascotEyeStyle = 'pill' | 'round' | 'oval' | 'pixel' | 'big' | 'line';

export type MascotAccessory =
  | 'none'
  | 'headphones'
  | 'glasses'
  | 'crown'
  | 'halo'
  | 'beanie'
  | 'cap'
  | 'party'
  | 'bow'
  | 'horns'
  | 'flower';

export interface MascotConfig {
  bodyColor: string;
  eyeColor: string;
  visorColor?: string;
  eyeStyle: MascotEyeStyle;
  accessory: MascotAccessory;
  blinkEnabled: boolean;
  eyeTracking: boolean;
  blushEnabled: boolean;
  scale: number; // 0.85 to 1.25
  notchSize?: 'sm' | 'md' | 'lg';
}

export type PillWidgetId =
  | 'mascot'
  | 'brand'
  | 'media'
  | 'mediaControls'
  | 'cpu'
  | 'ram'
  | 'gpu'
  | 'tasks'
  | 'weather'
  | 'usd'
  | 'date'
  | 'clock'
  | 'mic';

export type PillMediaStyle = 'cover-only' | 'compact' | 'full';
export type PillDividerStyle = 'none' | 'dot' | 'line';

export interface BarCustomization {
  layout: BarLayoutMode;
  shape: BarShape;
  position: BarPosition;
  surface: SurfaceTheme;
  customAccentHex: string;
  collapsedWidth: number; // 200..640
  expandedWidth: number; // 660..980
  collapsedHeight: number; // 34..50
  borderRadius: number; // 10..28
  opacity: number; // 70..100
  topOffset: number; // 0..24
  showMascot: boolean;
  showBrand: boolean;
  showCpu: boolean;
  showRam: boolean;
  showClock: boolean;
  showWeather: boolean;
  showMic: boolean;
  pillWidgets: PillWidgetId[];
  pillMediaStyle: PillMediaStyle;
  pillClockSeconds: boolean;
  pillGlowIntensity: number; // 0..100
  pillCustomText: string;
  pillDivider: PillDividerStyle;
  pillAutoWidth: boolean;
  hoverPreviewEnabled: boolean;
  hoverPreviewLayout: 'row' | 'grid';
  hoverPreviewColumns: 2 | 3;
  hoverPreviewWidth: number; // 460..920
  hoverWidgets: HoverWidgetConfig[];
}

export type AiProviderType =
  | 'auto-free'
  | 'local-rules'
  | 'ollama'
  | 'nvidia'
  | 'openai'
  | 'gemini'
  | 'claude';

export type TtsEngine = 'edge' | 'piper' | 'browser';

export interface WhatsAppContact {
  jid: string;
  name: string;
  phone: string;
}

export interface WhatsAppBridgeStatus {
  state: 'disconnected' | 'connecting' | 'qr' | 'connected';
  qrDataUrl: string | null;
  meName: string | null;
  mePhone: string | null;
  contactsCount: number;
  message?: string;
}

export type PowerPlanId = 'balanced' | 'high-performance' | 'power-saver';

export type WindowsTweakId = 'game-mode' | 'mouse-raw' | 'no-start-ads' | 'no-transparency';

export type WindowsTweaksState = Record<WindowsTweakId, boolean>;

export interface ProcessInfo {
  pid: number;
  name: string;
  memMB: number;
}

export interface GpuInfo {
  name: string;
  usage: number | null;
  tempC: number | null;
}

export interface AudioSession {
  pid: number;
  name: string;
  volume: number;
  muted: boolean;
}

export interface NowPlayingSnapshot {
  source: 'spotify' | 'other';
  appName: string;
  title: string;
  artist: string;
  album: string;
  isPlaying: boolean;
  positionSec?: number;
  durationSec?: number;
  coverDataUrl: string | null;
  updatedAt: number;
}

export interface ClipboardEntry {
  id: string;
  text: string;
  kind: 'text' | 'url' | 'color' | 'code';
  pinned?: boolean;
  createdAt: number;
}

export interface TrayFileItem {
  id: string;
  name: string;
  path?: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  textContent?: string;
  addedAt: number;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  startAt: number;
  endAt: number;
  location?: string;
  meetingUrl?: string;
}

export interface EmailSummaryItem {
  id: string;
  from: string;
  subject: string;
  date: string;
  unread: boolean;
}

export interface QuickContextPayload {
  selectedText: string;
  screenshotDataUrl: string | null;
  capturedAt: number;
}

export interface PiperStatus {
  available: boolean;
  binaryPath: string | null;
  models: Array<{ name: string; path: string }>;
}

export interface CliRunStatus {
  running: boolean;
  cli: CodingCliId;
  prompt: string;
  startedAt: number;
}

export interface ImapConfig {
  host: string;
  port: number;
  user: string;
  password: string;
}

export interface CaptureSource {
  id: string;
  name: string;
  thumbnail: string;
}

export interface TelemetrySnapshot {
  cpu: number;
  ramPercent: number;
  ramUsedGB: number;
  ramTotalGB: number;
  diskFreeGB?: number;
  diskTotalGB?: number;
  score: number;
  uptimeSeconds: number;
  hostname: string;
  cpuModel: string;
  platform: string;
  gpu?: GpuInfo;
  processes: ProcessInfo[];
}

export type TaskPriority = 'normal' | 'medium' | 'high';

export interface TaskItem {
  id: string;
  title: string;
  time?: string;
  priority?: TaskPriority;
  done: boolean;
  createdAt: number;
  todoistId?: string;
}

export interface NoteItem {
  id: string;
  text: string;
  createdAt: number;
}

export interface HabitItem {
  id: string;
  label: string;
  current: number;
  target: number;
  unit: string;
}

export type MemoryCategory = 'pessoas' | 'trabalho' | 'rotina' | 'datas' | 'gostos' | 'outras';

export interface MemoryFact {
  id: string;
  text: string;
  category?: MemoryCategory;
  links?: string[];
  createdAt: number;
}

export interface VoiceMacro {
  id: string;
  phrase: string;
  hotkey: string;
  label: string;
}

export interface CustomPhrase {
  id: string;
  trigger: string;
  reply: string;
  audioDataUrl?: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  triggerAt: number;
  urgent: boolean;
  fullscreen: boolean;
  done: boolean;
}

export interface DeepOptimizeResult {
  ok: boolean;
  restorePointCreated: boolean;
  restorePointNote: string;
  tempFreedMB: number;
  tweaksApplied: string[];
  beforeRamPercent: number;
  afterRamPercent: number;
  message: string;
}

export interface GameModeProResult {
  ok: boolean;
  active: boolean;
  before: { cpu: number; ramPercent: number; ramUsedGB: number; powerPlan: PowerPlanId };
  after: { cpu: number; ramPercent: number; ramUsedGB: number; powerPlan: PowerPlanId };
  canUndo: boolean;
  message: string;
}

export type CodingCliId = 'claude' | 'codex' | 'gemini';

export interface CodingCliStatus {
  id: CodingCliId;
  label: string;
  command: string;
  installed: boolean;
  path?: string;
}

export interface CodingCliEvent {
  type: 'stdout' | 'stderr' | 'done' | 'error';
  cli: CodingCliId;
  text: string;
  code?: number | null;
}

export interface RoutineStep {
  id: string;
  type: 'command' | 'open' | 'spotify' | 'timer' | 'webhook';
  value: string;
}

export interface CustomRoutine {
  id: string;
  name: string;
  triggerPhrase: string;
  steps: RoutineStep[];
}

export interface WebhookIntegration {
  id: string;
  name: string;
  triggerPhrase: string;
  url: string;
  method: 'POST' | 'GET';
  authHeader?: string;
  payloadJson?: string;
}

export type WhatsAppTagKind = 'PAGAR' | 'RECEBER' | 'BOLETO' | 'URGENTE';

export interface WhatsAppPinnedItem {
  id: string;
  contact: string;
  summary: string;
  tag: WhatsAppTagKind;
  phone?: string;
}

export interface WhatsAppDraft {
  id: string;
  recipient: string;
  phone?: string;
  message: string;
  sent?: boolean;
}

export interface ChatAttachment {
  id: string;
  kind: 'image' | 'file' | 'quote';
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  dataUrl?: string;
  textContent?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  actionTag?: string;
  toolCalls?: string[];
  whatsappDraft?: WhatsAppDraft;
  attachments?: ChatAttachment[];
}

export interface AiProviderConfig {
  provider: AiProviderType;
  ollamaUrl: string;
  ollamaModel: string;
  nvidiaBaseUrl: string;
  nvidiaModel: string;
  nvidiaApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
  openaiApiKey: string;
  groqApiKey: string;
  groqModel: string;
  geminiModel: string;
  geminiApiKey: string;
  claudeApiKey?: string;
  claudeModel?: string;
  sttMode?: 'best' | 'local';
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion?: string;
  percent?: number;
  message?: string;
  isPackaged: boolean;
}

export interface QuotesSnapshot {
  usdBrl: number;
  eurBrl: number;
  btcBrl: number;
  updatedAt: number;
}

export interface DesktopOrganizePreview {
  totalFiles: number;
  groups: Record<string, string[]>;
  hasUndo: boolean;
}

export interface NovvaSettings {
  onboardingDone: boolean;
  cameraEnabled: boolean;
  userName: string;
  assistantName: string;
  barShape: BarShape;
  accent: AccentPreset;
  bar: BarCustomization;
  mascot: MascotConfig;
  privacyBlur: boolean;
  voiceReply: boolean;
  voiceRate: number;
  voiceName: string;
  ttsEngine?: TtsEngine;
  edgeVoice?: string;
  piperEnabled: boolean;
  piperModelPath: string;
  audioDucking: boolean;
  focusMuteNotifications?: boolean;
  micDeviceId: string;
  callSound: CallSoundId;
  clipboardMediaWatch: boolean;
  wakeWordEnabled: boolean;
  hoverToOpen: boolean;
  autoHideFullscreen: boolean;
  autoHideBrowser: boolean;
  desktopWidgetsEnabled: boolean;
  gameModeActive: boolean;
  city: string;
  updateSource: string;
  todoistToken: string;
  calendarIcsUrl: string;
  imap: ImapConfig;
  ai: AiProviderConfig;
}

export interface NovvaPersistedState {
  settings: NovvaSettings;
  xp: number;
  snakeBest: number;
  reflexBestMs: number | null;
  tasks: TaskItem[];
  notes: NoteItem[];
  habits: HabitItem[];
  memories: MemoryFact[];
  macros: VoiceMacro[];
  phrases: CustomPhrase[];
  reminders: ReminderItem[];
  routines: CustomRoutine[];
  customShortcuts: CustomShortcutItem[];
  webhooks: WebhookIntegration[];
  whatsappPins: WhatsAppPinnedItem[];
  clipboardHistory: ClipboardEntry[];
  fileTray: TrayFileItem[];
  messages: ChatMessage[];
}

export interface ActiveTimer {
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
}

export interface WeatherSnapshot {
  tempC: number;
  condition: string;
  city: string;
  updatedAt: number;
}
