import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  AppWindow,
  ArrowUp,
  Bell,
  Brain,
  CalendarCheck2,
  ChevronUp,
  Clipboard,
  Compass,
  Cpu,
  Droplets,
  Eye,
  EyeOff,
  Home,
  LayoutGrid,
  Link2,
  ListChecks,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minus,
  Monitor,
  Music,
  Network,
  Palette,
  Pause,
  Play,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Timer,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { getSurfaceCssVars, resolveAccentTokens } from '@/lib/accent';
import {
  DEFAULT_BAR_CONFIG,
  DEFAULT_HOVER_WIDGETS,
  DEFAULT_MASCOT_CONFIG,
  DEFAULT_STATE,
} from '@/lib/defaults';
import { desktopBridge, isDesktopRuntime } from '@/lib/desktopBridge';
import {
  createTodoistTask,
  fetchQuotes,
  fetchTodoistTasks,
  fetchWeatherForCity,
  runAgentCommand,
} from '@/lib/agentEngine';
import { isVoiceSupported, speakText, startVoiceCapture, stopSpeaking } from '@/lib/voice';
import { playAudioDataUrl, playCallSound, stopReminderAlarm } from '@/lib/sounds';
import { MASCOT_MOOD_LABELS, NovvaMascot } from '@/components/NovvaMascot';
import { CollapsedPillContent } from '@/components/CollapsedPillContent';
import { HoverWidgetsPreview } from '@/components/HoverWidgetsPreview';
import { NovvaSplashLoader } from '@/components/NovvaLoader';
import type { RadialActionId } from '@/components/RadialMenu';
import { ReminderAlert } from '@/components/ReminderAlert';
import { IconAction } from '@/components/ui/Primitives';
import { NowView } from '@/components/views/NowView';
import { ColumnsView } from '@/components/views/ColumnsView';

// Code-split secondary views & overlays so initial Dynamic Island boot stays ultra-lightweight
const OnboardingWindow = lazy(() =>
  import('@/components/OnboardingWindow').then((m) => ({ default: m.OnboardingWindow }))
);
const RadialMenu = lazy(() =>
  import('@/components/RadialMenu').then((m) => ({ default: m.RadialMenu }))
);
const FocusHud = lazy(() =>
  import('@/components/FocusHud').then((m) => ({ default: m.FocusHud }))
);
const DesktopWidget = lazy(() =>
  import('@/components/DesktopWidget').then((m) => ({ default: m.DesktopWidget }))
);
const QuickContextBar = lazy(() =>
  import('@/components/QuickContextBar').then((m) => ({ default: m.QuickContextBar }))
);
const ChatView = lazy(() =>
  import('@/components/views/ChatView').then((m) => ({ default: m.ChatView }))
);
const SystemView = lazy(() =>
  import('@/components/views/SystemView').then((m) => ({ default: m.SystemView }))
);
const WorkspaceView = lazy(() =>
  import('@/components/views/WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);
const StudioView = lazy(() =>
  import('@/components/views/StudioView').then((m) => ({ default: m.StudioView }))
);
const SettingsView = lazy(() =>
  import('@/components/views/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const CustomizeView = lazy(() =>
  import('@/components/views/CustomizeView').then((m) => ({ default: m.CustomizeView }))
);
const WindowHomeView = lazy(() =>
  import('@/components/views/WindowHomeView').then((m) => ({ default: m.WindowHomeView }))
);
const BrainView = lazy(() =>
  import('@/components/views/BrainView').then((m) => ({ default: m.BrainView }))
);
const FunctionsView = lazy(() =>
  import('@/components/views/FunctionsView').then((m) => ({ default: m.FunctionsView }))
);
const MemoryView = lazy(() =>
  import('@/components/views/MemoryView').then((m) => ({ default: m.MemoryView }))
);
const TasksView = lazy(() =>
  import('@/components/views/TasksView').then((m) => ({ default: m.TasksView }))
);
import {
  ClipboardSection,
  HabitsSection,
  MusicSection,
  RemindersSection,
  RoutinesSection,
  TimersSection,
} from '@/components/views/PanelSectionsView';

import type {
  ActiveTimer,
  AssistantMood,
  CalendarEventItem,
  ChatAttachment,
  ChatMessage,
  CliRunStatus,
  ClipboardEntry,
  CodingCliId,
  CustomRoutine,
  MemoryCategory,
  MemoryFact,
  NovvaPersistedState,
  NowPlayingSnapshot,
  PillWidgetId,
  QuickContextPayload,
  QuotesSnapshot,
  ReminderItem,
  TabId,
  TaskPriority,
  TelemetrySnapshot,
  TrayFileItem,
  UpdateState,
  WeatherSnapshot,
  WhatsAppDraft,
  WindowSectionId,
} from '@/types/novva';

type SectionId = TabId | 'customize' | 'settings';

const BAR_SIDEBAR_ITEMS: Array<{
  id: TabId;
  label: string;
  subtitle: string;
  icon: typeof Home;
}> = [
  { id: 'now', label: 'Início', subtitle: 'Resumo do dia, conversa e música', icon: Home },
  { id: 'chat', label: 'Conversa', subtitle: 'Chat direto com o assistente', icon: MessageSquare },
  { id: 'memory', label: 'Memória', subtitle: 'Grafo estilo Obsidian das suas lembranças', icon: Network },
  { id: 'tasks', label: 'Tarefas', subtitle: 'Toque no círculo para concluir', icon: ListChecks },
  { id: 'reminders', label: 'Lembretes', subtitle: 'Avisos e alarmes com horário', icon: Bell },
  { id: 'habits', label: 'Hábitos', subtitle: 'Metas e progresso diário', icon: Droplets },
  { id: 'timers', label: 'Timers', subtitle: 'Cronômetros e foco Pomodoro', icon: Timer },
  { id: 'music', label: 'Música', subtitle: 'Spotify e controles de mídia', icon: Music },
  { id: 'clipboard', label: 'Copiados', subtitle: 'Histórico de área de transferência e notas', icon: Clipboard },
  { id: 'routines', label: 'Rotinas', subtitle: 'Automações de vários passos', icon: Zap },
  { id: 'system', label: 'Meu PC', subtitle: 'Verificar PC, atalhos e desempenho', icon: Monitor },
  { id: 'studio', label: 'Estúdio', subtitle: 'Agentes CLI, tradutor, gravador e pausa', icon: Wrench },
];

interface WindowNavItem {
  id: WindowSectionId;
  group: 'main' | 'assistant' | 'system';
  label: string;
  subtitle: string;
  icon: typeof Home;
  badgeColor: string;
  keywords: string;
}

const WINDOW_NAV_ITEMS: WindowNavItem[] = [
  {
    id: 'home',
    group: 'main',
    label: 'Início',
    subtitle: 'Central de controle, atalhos e status do assistente',
    icon: Home,
    badgeColor: 'bg-[#9bf35a]/20 text-[#9bf35a]',
    keywords: 'inicio home painel resumo dashboard',
  },
  {
    id: 'chat',
    group: 'main',
    label: 'Conversar',
    subtitle: 'Converse por texto ou voz com o assistente',
    icon: MessageSquare,
    badgeColor: 'bg-sky-500/20 text-sky-300',
    keywords: 'conversa chat mensagens',
  },
  {
    id: 'memory',
    group: 'main',
    label: 'Memória',
    subtitle: 'Grafo estilo Obsidian com tudo que o assistente aprendeu sobre você',
    icon: Network,
    badgeColor: 'bg-pink-500/20 text-pink-300',
    keywords: 'memoria grafo obsidian lembrancas fatos aprender',
  },
  {
    id: 'tasks',
    group: 'main',
    label: 'Tarefas',
    subtitle: 'Lista organizada por prioridade — toque no círculo para concluir',
    icon: ListChecks,
    badgeColor: 'bg-emerald-500/20 text-emerald-300',
    keywords: 'tarefas todo lista prioridades pendencias todoist',
  },
  {
    id: 'personalize',
    group: 'main',
    label: 'Personalizar',
    subtitle: 'Deixe o assistente do seu jeito — as mudanças aparecem na hora no topo da tela',
    icon: Palette,
    badgeColor: 'bg-fuchsia-500/20 text-fuchsia-300',
    keywords: 'personalizar mascote cor olhos acessorios nome visual',
  },
  {
    id: 'brain',
    group: 'assistant',
    label: 'Cérebro (IA)',
    subtitle: 'Automático grátis com troca entre IAs ou escolha seu provedor e modelo',
    icon: Brain,
    badgeColor: 'bg-violet-500/20 text-violet-300',
    keywords: 'cerebro ia groq gemini openai chatgpt nvidia ollama modelo chave api gratis',
  },
  {
    id: 'functions',
    group: 'assistant',
    label: 'Funções',
    subtitle: 'Ensine coisas novas para abrir e veja tudo que o assistente sabe fazer',
    icon: Sparkles,
    badgeColor: 'bg-rose-500/20 text-rose-300',
    keywords: 'funcoes ensinar abrir programas atalhos comandos youtube',
  },
  {
    id: 'voice',
    group: 'assistant',
    label: 'Voz',
    subtitle: 'Microfone, escuta contínua ("Ei, Novva"), voz neural e comportamento',
    icon: Mic,
    badgeColor: 'bg-pink-500/20 text-pink-300',
    keywords: 'voz microfone tts piper whisper audio ducking escuta continua',
  },
  {
    id: 'notch',
    group: 'assistant',
    label: 'Entalho & Widgets',
    subtitle: 'Configure o preview ao passar o mouse (Spotify, Clima, Memória) e o painel',
    icon: LayoutGrid,
    badgeColor: 'bg-blue-500/20 text-blue-300',
    keywords: 'entalho ilha hover preview widgets spotify clima memoria barra layout tema',
  },
  {
    id: 'routines',
    group: 'assistant',
    label: 'Rotinas & Espaço',
    subtitle: 'Lembretes, rotinas automáticas, macros, WhatsApp, bandeja e copiados',
    icon: CalendarCheck2,
    badgeColor: 'bg-amber-500/20 text-amber-300',
    keywords: 'rotinas lembretes macros whatsapp bandeja copiados clipboard',
  },
  {
    id: 'system',
    group: 'system',
    label: 'Meu PC',
    subtitle: 'Verificação completa do PC, processos, mixer de áudio por app e modo game',
    icon: Cpu,
    badgeColor: 'bg-emerald-500/20 text-emerald-300',
    keywords: 'meu pc sistema verificar cpu ram memoria gpu audio volume game',
  },
  {
    id: 'studio',
    group: 'system',
    label: 'Estúdio',
    subtitle: 'Agentes CLI, tradutor instantâneo, gravador de tela e ferramentas locais',
    icon: Wrench,
    badgeColor: 'bg-indigo-500/20 text-indigo-300',
    keywords: 'estudio gravador tradutor pdf imagem download cli claude codex',
  },
  {
    id: 'connections',
    group: 'system',
    label: 'Conexões & Mais',
    subtitle: 'Webhooks, Google Calendar (.ics), E-mail IMAP, Todoist e atualizações',
    icon: Link2,
    badgeColor: 'bg-teal-500/20 text-teal-300',
    keywords: 'conexoes webhooks calendario email imap todoist update atualizacao',
  },
];

const SIDEBAR_ITEMS = BAR_SIDEBAR_ITEMS;

function mapToWindowSection(raw: string | null | undefined): WindowSectionId {
  if (!raw) return 'home';
  const valid = WINDOW_NAV_ITEMS.find((i) => i.id === raw);
  if (valid) return valid.id;
  if (raw === 'now') return 'home';
  if (raw === 'customize') return 'notch';
  if (raw === 'settings') return 'brain';
  if (raw === 'workspace') return 'routines';
  if (raw === 'reminders' || raw === 'habits' || raw === 'timers' || raw === 'clipboard') return 'routines';
  return 'home';
}

const SHELL_SPRING = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 35,
  mass: 0.72,
};

const PANEL_REVEAL_TRANSITION = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1] as const,
};

function getInitialViewMode(): 'bar' | 'window' | 'onboarding' | 'widget' {
  const params = new URLSearchParams(window.location.search);
  const v = params.get('view');
  if (v === 'onboarding' || v === 'window' || v === 'bar' || v === 'widget') return v;
  return 'bar';
}

function getInitialSection(): SectionId {
  const params = new URLSearchParams(window.location.search);
  const t = params.get('tab');
  if (t === 'now' || t === 'chat' || t === 'workspace' || t === 'system' || t === 'studio') {
    return t;
  }
  return 'now';
}

function getInitialWindowSection(): WindowSectionId {
  const params = new URLSearchParams(window.location.search);
  return mapToWindowSection(params.get('tab'));
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatClockSeconds(date: Date): string {
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function mergeHydratedState(saved: NovvaPersistedState): NovvaPersistedState {
  const SEED_TASK_IDS = new Set(['task-1', 'task-2', 'task-3']);
  const SEED_NOTE_IDS = new Set(['note-1']);
  const SEED_MEM_IDS = new Set(['mem-1']);
  const SEED_MACRO_IDS = new Set(['mac-1', 'mac-2']);
  const SEED_PIN_IDS = new Set(['wp-1', 'wp-2']);
  const SEED_MSG_IDS = new Set(['msg-welcome']);

  const savedBar = saved.settings?.bar;
  let pillWidgets: PillWidgetId[] = DEFAULT_BAR_CONFIG.pillWidgets;
  if (Array.isArray(savedBar?.pillWidgets)) {
    pillWidgets = savedBar.pillWidgets;
  } else if (savedBar) {
    const derived: PillWidgetId[] = [];
    if (savedBar.showMascot ?? true) derived.push('mascot');
    if (savedBar.showBrand ?? true) derived.push('brand');
    derived.push('media');
    if (savedBar.showCpu ?? true) derived.push('cpu');
    if (savedBar.showRam ?? true) derived.push('ram');
    if (savedBar.showWeather ?? false) derived.push('weather');
    if (savedBar.showClock ?? true) derived.push('clock');
    if (savedBar.showMic ?? true) derived.push('mic');
    pillWidgets = derived;
  }

  const mergedHoverWidgets =
    Array.isArray(savedBar?.hoverWidgets) && savedBar.hoverWidgets.length > 0
      ? savedBar.hoverWidgets
      : DEFAULT_HOVER_WIDGETS.map((w) => ({ ...w }));

  const mergedBar = {
    ...DEFAULT_BAR_CONFIG,
    ...(savedBar || {}),
    shape: savedBar?.shape ?? saved.settings?.barShape ?? DEFAULT_BAR_CONFIG.shape,
    pillWidgets,
    hoverPreviewEnabled: savedBar?.hoverPreviewEnabled ?? true,
    hoverPreviewLayout: savedBar?.hoverPreviewLayout === 'grid' ? ('grid' as const) : ('row' as const),
    hoverPreviewColumns: savedBar?.hoverPreviewColumns === 2 ? (2 as const) : (3 as const),
    hoverPreviewWidth: savedBar?.hoverPreviewWidth ?? DEFAULT_BAR_CONFIG.hoverPreviewWidth,
    hoverWidgets: mergedHoverWidgets,
  };
  const mergedMascot = {
    ...DEFAULT_MASCOT_CONFIG,
    ...(saved.settings?.mascot || {}),
  };

  return {
    ...DEFAULT_STATE,
    ...saved,
    settings: {
      ...DEFAULT_STATE.settings,
      ...(saved.settings || {}),
      barShape: mergedBar.shape,
      bar: mergedBar,
      mascot: mergedMascot,
      imap: { ...DEFAULT_STATE.settings.imap, ...(saved.settings?.imap || {}) },
      ai: { ...DEFAULT_STATE.settings.ai, ...(saved.settings?.ai || {}) },
    },
    tasks: (saved.tasks || []).filter((t) => !SEED_TASK_IDS.has(t.id)),
    notes: (saved.notes || []).filter((n) => !SEED_NOTE_IDS.has(n.id)),
    memories: (saved.memories || []).filter((m) => !SEED_MEM_IDS.has(m.id)),
    macros: (saved.macros || []).filter((m) => !SEED_MACRO_IDS.has(m.id)),
    phrases: saved.phrases || [],
    reminders: saved.reminders || [],
    routines: saved.routines || [],
    customShortcuts: Array.isArray(saved.customShortcuts) ? saved.customShortcuts : [],
    webhooks: saved.webhooks || [],
    whatsappPins: (saved.whatsappPins || []).filter((p) => !SEED_PIN_IDS.has(p.id)),
    clipboardHistory: Array.isArray(saved.clipboardHistory) ? saved.clipboardHistory.slice(0, 50) : [],
    fileTray: Array.isArray(saved.fileTray) ? saved.fileTray.slice(0, 12) : [],
    messages: (saved.messages || []).filter((m) => !SEED_MSG_IDS.has(m.id)),
    xp: typeof saved.xp === 'number' ? saved.xp : 0,
    snakeBest: typeof saved.snakeBest === 'number' ? saved.snakeBest : 0,
    reflexBestMs: typeof saved.reflexBestMs === 'number' ? saved.reflexBestMs : null,
  };
}

export function App() {
  const isDesktop = isDesktopRuntime();
  const [viewMode, setViewMode] = useState<'bar' | 'window' | 'onboarding' | 'widget'>(getInitialViewMode);
  const [windowSplash, setWindowSplash] = useState(() => getInitialViewMode() === 'window');

  const [state, setState] = useState<NovvaPersistedState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  const [expanded, setExpanded] = useState(false);
  const [hoverPreviewOpen, setHoverPreviewOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>(getInitialSection);
  const [windowSection, setWindowSection] = useState<WindowSectionId>(getInitialWindowSection);
  const [settingsSearch, setSettingsSearch] = useState('');
  const [radialOpen, setRadialOpen] = useState(false);
  const [hudOpen, setHudOpen] = useState(false);

  const [mood, setMood] = useState<AssistantMood>('idle');
  const [prompt, setPrompt] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [streamingReply, setStreamingReply] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [inlineBanner, setInlineBanner] = useState<{
    text: string;
    tag?: string;
    canOpenChat?: boolean;
    downloadUrl?: string;
  } | null>(null);
  const [translateSeed, setTranslateSeed] = useState('');
  const [downloadSeed, setDownloadSeed] = useState('');
  const [cliSeed, setCliSeed] = useState<{ cli: CodingCliId; prompt: string; nonce: number } | null>(null);
  const [pendingCliApproval, setPendingCliApproval] = useState<{
    cli: CodingCliId;
    prompt: string;
    cwd: string;
    targetFile: string;
    sessionNote: string;
  } | null>(null);
  const [firingReminder, setFiringReminder] = useState<ReminderItem | null>(null);
  const lastClipUrlRef = useRef<string>('');
  const skipNextWriteRef = useRef(false);

  // Screen recording state
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const activeStreamsRef = useRef<MediaStream[]>([]);

  const [now, setNow] = useState(() => new Date());
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [measuredPillWidth, setMeasuredPillWidth] = useState<number | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>(() => Array(28).fill(22));
  const [ramHistory, setRamHistory] = useState<number[]>(() => Array(28).fill(46));
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [quotes, setQuotes] = useState<QuotesSnapshot | null>(null);
  const [nowPlaying, setNowPlaying] = useState<NowPlayingSnapshot | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [quickContext, setQuickContext] = useState<QuickContextPayload | null>(null);
  const [cliStatus, setCliStatus] = useState<CliRunStatus | null>(null);
  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    currentVersion: '1.0.0',
    isPackaged: false,
  });

  const stopVoiceRef = useRef<(() => void) | null>(null);
  const promptInputRef = useRef<HTMLInputElement | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const bar = state.settings.bar || DEFAULT_BAR_CONFIG;
  const mascot = state.settings.mascot || DEFAULT_MASCOT_CONFIG;
  const assistantName = state.settings.assistantName?.trim() || 'Novva';

  const accent = useMemo(
    () => resolveAccentTokens(state.settings.accent, bar.customAccentHex),
    [state.settings.accent, bar.customAccentHex]
  );

  const surfaceVars = useMemo(
    () => getSurfaceCssVars(bar.surface, bar.customAccentHex),
    [bar.surface, bar.customAccentHex]
  );

  const xp = state.xp || 0;
  const level = Math.floor(xp / 50) + 1;
  const levelPct = (xp % 50) * 2;
  const openTasksCount = state.tasks.filter((t) => !t.done).length;
  const activeRemindersCount = state.reminders.filter((r) => !r.done).length;

  // Branded window splash dismiss (~650ms)
  useEffect(() => {
    if (!windowSplash) return;
    const id = window.setTimeout(() => setWindowSplash(false), 650);
    return () => window.clearTimeout(id);
  }, [windowSplash]);

  // Sync active surface CSS vars to :root so Portals (Tooltips, Dialogs) match all themes
  useEffect(() => {
    const root = document.documentElement;
    for (const [key, val] of Object.entries(surfaceVars)) {
      root.style.setProperty(key, String(val));
    }
  }, [surfaceVars]);

  const showFeedback = useCallback(
    (
      text: string,
      opts?: { tag?: string; canOpenChat?: boolean; downloadUrl?: string; durationMs?: number }
    ) => {
      setInlineBanner({
        text,
        tag: opts?.tag,
        canOpenChat: opts?.canOpenChat,
        downloadUrl: opts?.downloadUrl,
      });
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(
        () => setInlineBanner(null),
        opts?.durationMs ?? 4500
      );
    },
    []
  );

  const flashMood = useCallback((nextMood: AssistantMood, durationMs = 2200) => {
    setMood(nextMood);
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    moodTimerRef.current = window.setTimeout(() => {
      setMood((curr) => (curr === nextMood ? 'idle' : curr));
    }, durationMs);
  }, []);

  const awardXp = useCallback(
    (amount: number) => {
      if (amount <= 0) return;
      setState((prev) => {
        const prevXp = prev.xp || 0;
        const nextXp = prevXp + amount;
        const prevLevel = Math.floor(prevXp / 50) + 1;
        const nextLevel = Math.floor(nextXp / 50) + 1;
        if (nextLevel > prevLevel) {
          window.setTimeout(() => {
            showFeedback(`Nível ${nextLevel} alcançado.`, { tag: 'XP', durationMs: 4200 });
            flashMood('happy', 2600);
          }, 0);
        }
        return { ...prev, xp: nextXp };
      });
    },
    [flashMood, showFeedback]
  );

  // Hydrate persisted state
  useEffect(() => {
    void desktopBridge.readStore().then((saved) => {
      if (saved && saved.settings) {
        setState(mergeHydratedState(saved));
      }
      setHydrated(true);
    });
  }, []);

  // Listen for live state sync from sibling Electron windows (Island <-> App Window <-> Onboarding)
  useEffect(() => {
    return desktopBridge.onStateSynced((synced) => {
      if (synced && synced.settings) {
        skipNextWriteRef.current = true;
        setState(mergeHydratedState(synced));
      }
    });
  }, []);

  // Listen for cross-window tab navigation
  useEffect(() => {
    return desktopBridge.onNavigateTab((tab) => {
      if (viewMode === 'window') {
        setWindowSection(mapToWindowSection(tab));
        return;
      }
      if (
        tab === 'now' ||
        tab === 'chat' ||
        tab === 'workspace' ||
        tab === 'system' ||
        tab === 'studio'
      ) {
        setActiveSection(tab);
      }
    });
  }, [viewMode]);

  // Persist state locally (debounced 180ms so rapid slider/drag changes never cause IPC/disk stalls)
  useEffect(() => {
    if (!hydrated) return;
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    const id = window.setTimeout(() => {
      void desktopBridge.writeStore(state);
    }, 180);
    return () => window.clearTimeout(id);
  }, [state, hydrated]);

  // Subscribe to Electron auto-updater events
  useEffect(() => {
    void desktopBridge.getUpdateState().then((st) => setUpdateState(st));
    return desktopBridge.onUpdateStatus((next) => {
      setUpdateState(next);
      if (
        next.status === 'available' ||
        next.status === 'downloaded' ||
        next.status === 'up-to-date'
      ) {
        if (next.message) showFeedback(next.message, { tag: 'Update', durationMs: 5500 });
      }
    });
  }, [showFeedback]);

  // Bar-specific Electron hooks (never run in onboarding/full window)
  useEffect(() => {
    if (viewMode !== 'bar') return;
    desktopBridge.setAutoHideFullscreen(state.settings.autoHideFullscreen);
    desktopBridge.setAutoHideBrowser(state.settings.autoHideBrowser);
  }, [viewMode, state.settings.autoHideFullscreen, state.settings.autoHideBrowser]);

  useEffect(() => {
    if (viewMode !== 'bar') return;
    desktopBridge.setBarPosition(bar.position || 'top-center');
  }, [viewMode, bar.position]);

  useEffect(() => {
    if (!isDesktop || viewMode !== 'bar') return;
    if (expanded || hoverPreviewOpen || firingReminder || quickContext || pendingCliApproval) {
      desktopBridge.setInteractive(true);
      if (expanded || firingReminder || quickContext || pendingCliApproval) {
        desktopBridge.focusWindow();
      }
    } else if (!radialOpen && !hudOpen) {
      desktopBridge.setInteractive(false);
    }
  }, [isDesktop, viewMode, expanded, hoverPreviewOpen, firingReminder, quickContext, pendingCliApproval, radialOpen, hudOpen]);

  useEffect(() => {
    if (!isDesktop || viewMode !== 'bar') return;
    const fullscreenNeeded = radialOpen || hudOpen || Boolean(firingReminder?.fullscreen);
    desktopBridge.setOverlayMode(fullscreenNeeded ? 'fullscreen' : 'bar');
    if (fullscreenNeeded) desktopBridge.setInteractive(true);
  }, [isDesktop, viewMode, radialOpen, hudOpen, firingReminder]);

  // Automatically toggle Windows Do Not Disturb (Não Perturbe) while Focus Mode HUD is open
  useEffect(() => {
    if (!isDesktop || !(state.settings.focusMuteNotifications ?? true)) return;
    if (hudOpen) {
      void desktopBridge.setWindowsDnd(true);
      return () => {
        void desktopBridge.setWindowsDnd(false);
      };
    }
  }, [isDesktop, hudOpen, state.settings.focusMuteNotifications]);

  // Reminder alarm watcher (runs in bar mode or standalone web)
  useEffect(() => {
    if (viewMode === 'onboarding') return;
    const id = window.setInterval(() => {
      if (firingReminder) return;
      const nowMs = Date.now();
      const due = state.reminders.find((r) => !r.done && r.triggerAt <= nowMs);
      if (due) {
        setFiringReminder(due);
        void desktopBridge.notify(
          `${assistantName} · ${due.urgent ? 'Alarme Urgente' : 'Lembrete'}`,
          due.title
        );
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [assistantName, firingReminder, state.reminders, viewMode]);

  // Unified Clipboard History (50 items) + YouTube / Instagram link detector (bar mode on Desktop)
  useEffect(() => {
    if (!isDesktop || viewMode !== 'bar') return;
    const mediaRe =
      /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/|instagram\.com\/(?:reel|p)\/)[^\s]+/i;
    const hexColorRe = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
    const urlRe = /^https?:\/\/[^\s]+$/i;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      void desktopBridge.getClipboard().then((clip) => {
        const clean = clip.trim();
        if (!clean || clean === lastClipUrlRef.current || clean.startsWith('__NOVVA_CTX_')) return;
        lastClipUrlRef.current = clean;

        if (clean.length <= 4000) {
          const kind: ClipboardEntry['kind'] = hexColorRe.test(clean)
            ? 'color'
            : urlRe.test(clean)
              ? 'url'
              : /[{};=>]|function |const |import /.test(clean)
                ? 'code'
                : 'text';
          setState((prev) => {
            const existing = prev.clipboardHistory || [];
            if (existing[0]?.text === clean) return prev;
            const filtered = existing.filter((e) => e.text !== clean);
            const nextEntry: ClipboardEntry = {
              id: `clip-${Date.now()}`,
              text: clean,
              kind,
              createdAt: Date.now(),
            };
            const pinned = filtered.filter((e) => e.pinned);
            const regular = filtered.filter((e) => !e.pinned);
            return {
              ...prev,
              clipboardHistory: [nextEntry, ...pinned, ...regular].slice(0, 50),
            };
          });
        }

        if (state.settings.clipboardMediaWatch && mediaRe.test(clean)) {
          const isIg = clean.toLowerCase().includes('instagram');
          showFeedback(isIg ? 'Link do Instagram copiado.' : 'Link do YouTube copiado.', {
            tag: 'Mídia',
            downloadUrl: clean,
            durationMs: 7500,
          });
        }
      });
    }, 3500);
    return () => window.clearInterval(id);
  }, [isDesktop, viewMode, showFeedback, state.settings.clipboardMediaWatch]);

  // Quick AI Context listener (Alt+A)
  useEffect(() => {
    if (viewMode !== 'bar') return;
    return desktopBridge.onQuickContext((ctx) => {
      setQuickContext(ctx);
      desktopBridge.setInteractive(true);
    });
  }, [viewMode]);

  // Clock tick & viewport resize
  useEffect(() => {
    const intervalMs = bar.pillClockSeconds ? 1000 : 10_000;
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', onResize);
    };
  }, [bar.pillClockSeconds]);

  // Calendar ICS polling
  const refreshCalendar = useCallback(async () => {
    const url = state.settings.calendarIcsUrl?.trim();
    if (!url) {
      setCalendarEvents([]);
      return;
    }
    const res = await desktopBridge.fetchCalendar(url);
    if (res.ok) setCalendarEvents(res.events);
  }, [state.settings.calendarIcsUrl]);

  useEffect(() => {
    if (viewMode === 'onboarding' || viewMode === 'widget') return;
    void refreshCalendar();
    const id = window.setInterval(() => void refreshCalendar(), 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [refreshCalendar, viewMode]);

  // Smart Telemetry polling (zero PowerShell cost when collapsed!)
  const refreshTelemetry = useCallback(async () => {
    const isLight = viewMode === 'bar' && !expanded && !hoverPreviewOpen && !hudOpen;
    const includeGpu = Boolean(
      bar.pillWidgets?.includes('gpu') ||
        (hoverPreviewOpen && bar.hoverWidgets?.some((w) => w.id === 'memory' && w.enabled))
    );
    const snap = await desktopBridge.getTelemetry({ light: isLight, includeGpu });
    setTelemetry(snap);
    setCpuHistory((prev) => [...prev.slice(1), snap.cpu]);
    setRamHistory((prev) => [...prev.slice(1), snap.ramPercent]);
  }, [bar.hoverWidgets, bar.pillWidgets, expanded, hoverPreviewOpen, hudOpen, viewMode]);

  useEffect(() => {
    if (viewMode === 'onboarding' || viewMode === 'widget') return;
    // Defer initial refresh by 280ms on expand/hover transition so heavy Windows IPC never stalls mid-spring
    const bootDelay = window.setTimeout(() => void refreshTelemetry(), 280);
    const id = window.setInterval(() => {
      if (!document.hidden) void refreshTelemetry();
    }, 3000);
    return () => {
      window.clearTimeout(bootDelay);
      window.clearInterval(id);
    };
  }, [refreshTelemetry, viewMode]);

  // Smart Now Playing (Spotify / Windows SMTC) polling with equality guard to avoid wasted re-renders
  const needsMediaPoll =
    viewMode === 'window' ||
    viewMode === 'widget' ||
    expanded ||
    hoverPreviewOpen ||
    Boolean(bar.hoverPreviewEnabled) ||
    Boolean(bar.pillWidgets?.includes('media')) ||
    Boolean(bar.pillWidgets?.includes('mediaControls'));

  const refreshNowPlaying = useCallback(async () => {
    const snap = await desktopBridge.getNowPlaying();
    setNowPlaying((prev) => {
      if (!prev && !snap) return prev;
      if (
        prev &&
        snap &&
        prev.title === snap.title &&
        prev.artist === snap.artist &&
        prev.isPlaying === snap.isPlaying &&
        prev.positionSec === snap.positionSec &&
        prev.durationSec === snap.durationSec &&
        prev.coverDataUrl === snap.coverDataUrl
      ) {
        return prev;
      }
      return snap;
    });
  }, []);

  useEffect(() => {
    if (viewMode === 'onboarding' || !needsMediaPoll) return;
    void refreshNowPlaying();
    const id = window.setInterval(() => {
      if (!document.hidden) void refreshNowPlaying();
    }, 2600);
    return () => window.clearInterval(id);
  }, [needsMediaPoll, refreshNowPlaying, viewMode]);

  const handleMediaAction = useCallback(
    (action: 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown') => {
      void desktopBridge.mediaControl(action);
      if (action === 'playpause' || action === 'next' || action === 'prev') {
        window.setTimeout(() => void refreshNowPlaying(), 450);
      }
      showFeedback('Comando de mídia enviado.', { tag: 'Mídia' });
    },
    [refreshNowPlaying, showFeedback]
  );

  // Weather & Market Quotes
  useEffect(() => {
    if (viewMode === 'onboarding') return;
    let cancelled = false;
    void fetchWeatherForCity(state.settings.city).then((res) => {
      if (!cancelled && res) setWeather(res);
    });
    return () => {
      cancelled = true;
    };
  }, [state.settings.city, viewMode]);

  useEffect(() => {
    if (viewMode === 'onboarding') return;
    let cancelled = false;
    const load = () => {
      void fetchQuotes().then((res) => {
        if (!cancelled && res) setQuotes(res);
      });
    };
    load();
    const id = window.setInterval(load, 10 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [viewMode]);

  // Active countdown timer
  useEffect(() => {
    if (!activeTimer || !activeTimer.running) return;
    const id = window.setInterval(() => {
      setActiveTimer((curr) => {
        if (!curr || !curr.running) return curr;
        if (curr.remainingSeconds <= 1) {
          void desktopBridge.notify(`${assistantName} · Timer concluído`, `${curr.label} terminou.`);
          showFeedback(`${curr.label} concluído.`, { tag: 'Timer' });
          awardXp(15);
          flashMood('done', 2400);
          return null;
        }
        return { ...curr, remainingSeconds: curr.remainingSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeTimer?.running, assistantName, awardXp, flashMood, showFeedback]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // Game Mode toggle
  const handleToggleGameMode = useCallback(
    async (active: boolean) => {
      const plan = active ? 'high-performance' : 'balanced';
      const res = await desktopBridge.setPowerPlan(plan);
      await desktopBridge.setWindowsTweak('game-mode', active);
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, gameModeActive: active },
      }));
      flashMood(active ? 'cool' : 'idle', 2000);
      showFeedback(
        active ? `Modo Game ligado · ${res.message}` : `Modo Game desligado · ${res.message}`,
        { tag: 'Game' }
      );
    },
    [flashMood, showFeedback]
  );

  // Tasks, Memories, Habits & Todoist
  const handleAddTask = useCallback(
    (title: string, time?: string, priority: TaskPriority = 'normal') => {
      const clean = title.trim();
      if (!clean) return;
      setState((prev) => ({
        ...prev,
        tasks: [
          {
            id: `task-${Date.now()}`,
            title: clean,
            time,
            priority,
            done: false,
            createdAt: Date.now(),
          },
          ...prev.tasks,
        ],
      }));
      if (state.settings.todoistToken.trim()) {
        void createTodoistTask(state.settings.todoistToken, clean);
      }
      awardXp(4);
    },
    [awardXp, state.settings.todoistToken]
  );

  const handleCycleTaskPriority = useCallback((id: string) => {
    const order: TaskPriority[] = ['normal', 'medium', 'high'];
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const curr = t.priority || 'normal';
        const next = order[(order.indexOf(curr) + 1) % order.length];
        return { ...t, priority: next };
      }),
    }));
  }, []);

  const handleAddMemory = useCallback(
    (text: string, category?: MemoryCategory) => {
      const clean = text.trim();
      if (!clean) return;
      setState((prev) => ({
        ...prev,
        memories: [
          {
            id: `mem-${Date.now()}`,
            text: clean,
            category,
            links: [],
            createdAt: Date.now(),
          },
          ...prev.memories,
        ],
      }));
      awardXp(5);
      showFeedback('Salvo no canvas de memória.', { tag: 'Memória' });
    },
    [awardXp, showFeedback]
  );

  const handleUpdateMemory = useCallback(
    (id: string, patch: Partial<Pick<MemoryFact, 'text' | 'category' | 'links'>>) => {
      setState((prev) => ({
        ...prev,
        memories: prev.memories.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
    },
    []
  );

  const handleAddHabit = useCallback((label: string, target: number, unit: string) => {
    const clean = label.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      habits: [
        ...prev.habits,
        { id: `hab-${Date.now()}`, label: clean, current: 0, target, unit },
      ],
    }));
  }, []);

  const handleDeleteHabit = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
  }, []);

  const handleToggleTask = useCallback(
    (id: string) => {
      let gained = false;
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== id) return t;
          if (!t.done) gained = true;
          return { ...t, done: !t.done };
        }),
      }));
      if (gained) {
        awardXp(10);
        flashMood('done', 1600);
      }
    },
    [awardXp, flashMood]
  );

  const handleSyncTodoist = useCallback(async () => {
    const token = state.settings.todoistToken.trim();
    if (!token) {
      showFeedback('Configure o token do Todoist em Ajustes > Integrações.', { tag: 'Todoist' });
      return;
    }
    try {
      const remote = await fetchTodoistTasks(token);
      setState((prev) => {
        const existingIds = new Set(
          prev.tasks.map((t) => t.todoistId).filter(Boolean) as string[]
        );
        const fresh = remote.filter((r) => !r.todoistId || !existingIds.has(r.todoistId));
        return { ...prev, tasks: [...fresh, ...prev.tasks] };
      });
      showFeedback(`${remote.length} tarefa(s) sincronizada(s) do Todoist.`, { tag: 'Todoist' });
      flashMood('done', 1800);
    } catch (err) {
      showFeedback(`Erro Todoist: ${err instanceof Error ? err.message : 'falha na rede'}`, {
        tag: 'Todoist',
      });
      flashMood('alert', 2000);
    }
  }, [flashMood, showFeedback, state.settings.todoistToken]);

  // Execute agent command
  const executePrompt = useCallback(
    async (rawText: string, attachments?: ChatAttachment[]) => {
      const trimmed = rawText.trim();
      const attached = attachments && attachments.length > 0 ? attachments : undefined;
      if (!trimmed && !attached) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
        attachments: attached,
      };

      const historySnapshot = state.messages;
      setState((prev) => ({
        ...prev,
        messages: [...prev.messages.slice(-30), userMsg],
      }));
      setMood('thinking');
      if (state.settings.ai.provider !== 'local-rules') {
        setStreamingReply('');
      }

      const result = await runAgentCommand(trimmed, {
        settings: state.settings,
        telemetry,
        tasks: state.tasks,
        memories: state.memories,
        macros: state.macros,
        phrases: state.phrases,
        routines: state.routines,
        customShortcuts: state.customShortcuts || [],
        webhooks: state.webhooks,
        history: historySnapshot,
        weather,
        quotes,
        attachments: attached,
        onStreamToken: (partial) => setStreamingReply(partial),
      });

      setStreamingReply(null);

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: result.reply,
        timestamp: Date.now(),
        actionTag: result.actionTag,
        toolCalls: result.toolCalls,
        whatsappDraft: result.whatsappDraft,
      };

      setState((prev) => {
        const addedTasks = (result.effects?.addTasks || []).map((t, idx) => ({
          id: `task-${Date.now()}-${idx}`,
          title: t.title,
          time: t.time,
          done: false,
          createdAt: Date.now(),
        }));
        const addedReminders = (result.effects?.addReminders || []).map((r, idx) => ({
          id: `rem-${Date.now()}-${idx}`,
          title: r.title,
          triggerAt: r.triggerAt,
          urgent: r.urgent,
          fullscreen: r.fullscreen,
          done: false,
        }));
        const addedNotes = (result.effects?.addNotes || []).map((text, idx) => ({
          id: `note-${Date.now()}-${idx}`,
          text,
          createdAt: Date.now(),
        }));
        const addedMems = (result.effects?.addMemories || []).map((text, idx) => ({
          id: `mem-${Date.now()}-${idx}`,
          text,
          createdAt: Date.now(),
        }));
        const nextPrivacy = result.effects?.togglePrivacy
          ? !prev.settings.privacyBlur
          : prev.settings.privacyBlur;

        return {
          ...prev,
          settings: { ...prev.settings, privacyBlur: nextPrivacy },
          tasks: [...addedTasks, ...prev.tasks],
          reminders: [...addedReminders, ...prev.reminders],
          notes: [...addedNotes, ...prev.notes],
          memories: [...addedMems, ...prev.memories],
          messages: [...prev.messages.slice(-30), assistantMsg],
        };
      });

      if (result.xpGain) awardXp(result.xpGain);

      if (result.effects?.startTimer) {
        setActiveTimer({
          label: result.effects.startTimer.label,
          totalSeconds: result.effects.startTimer.seconds,
          remainingSeconds: result.effects.startTimer.seconds,
          running: true,
        });
      }

      if (result.effects?.toggleGameMode) {
        void handleToggleGameMode(!state.settings.gameModeActive);
      }

      if (result.effects?.translatePayload) {
        setTranslateSeed(result.effects.translatePayload.source);
      }

      if (result.effects?.runCli) {
        setPendingCliApproval({
          cli: result.effects.runCli.cli,
          prompt: result.effects.runCli.prompt,
          cwd: '',
          targetFile: '',
          sessionNote: '',
        });
        if (viewMode === 'bar') {
          setExpanded(false);
          setHoverPreviewOpen(false);
        }
      }

      if (result.playAudioDataUrl) {
        playAudioDataUrl(result.playAudioDataUrl);
      }

      if (result.effects?.openHud) {
        setHudOpen(true);
      } else if (result.effects?.openSettings) {
        if (viewMode === 'bar') {
          setExpanded(false);
          setHoverPreviewOpen(false);
          if (isDesktop) {
            desktopBridge.openAppWindow('brain');
          } else {
            setWindowSection('brain');
            setViewMode('window');
          }
        } else {
          setWindowSection('brain');
        }
      } else if (result.effects?.openTab) {
        if (viewMode === 'window') {
          setWindowSection(mapToWindowSection(result.effects.openTab));
        } else {
          setActiveSection(result.effects.openTab);
        }
      } else if (result.whatsappDraft) {
        if (viewMode === 'window') setWindowSection('chat');
        else setActiveSection('chat');
      } else if (
        (viewMode === 'window' ? windowSection !== 'chat' : activeSection !== 'chat') &&
        !hudOpen
      ) {
        const isLongReply = result.reply.length > 130;
        showFeedback(result.reply, {
          tag: result.actionTag,
          canOpenChat: isLongReply,
          durationMs: isLongReply ? 7000 : 4500,
        });
      }

      const targetMood = result.mood || 'done';
      if (state.settings.voiceReply) {
        setMood('speaking');
        speakText(result.reply, {
          rate: state.settings.voiceRate,
          voiceName: state.settings.voiceName,
          ttsEngine: state.settings.ttsEngine || (state.settings.piperEnabled ? 'piper' : 'edge'),
          edgeVoice: state.settings.edgeVoice || 'pt-BR-FranciscaNeural',
          piperEnabled: state.settings.ttsEngine === 'piper' || state.settings.piperEnabled,
          piperModelPath: state.settings.piperModelPath,
          duckAudio: state.settings.audioDucking ?? true,
          onEnd: () => flashMood(targetMood, 1400),
        });
      } else {
        flashMood(targetMood, 2200);
      }
    },
    [
      activeSection,
      awardXp,
      flashMood,
      handleToggleGameMode,
      hudOpen,
      quotes,
      showFeedback,
      state.macros,
      state.memories,
      state.messages,
      state.phrases,
      state.routines,
      state.customShortcuts,
      state.settings,
      state.tasks,
      state.webhooks,
      telemetry,
      viewMode,
      weather,
      windowSection,
      isDesktop,
    ]
  );

  const handleRunRoutine = useCallback(
    (routine: CustomRoutine) => {
      void executePrompt(routine.triggerPhrase);
    },
    [executePrompt]
  );

  // File Tray helper (used by drag-and-drop on Dynamic Island pill AND Espaço → Bandeja)
  const handleAddTrayFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).slice(0, 6);
      if (files.length === 0) return;
      const items: TrayFileItem[] = [];
      for (const file of files) {
        const isImg = file.type.startsWith('image/');
        let dataUrl: string | undefined;
        let textContent: string | undefined;
        if (isImg && file.size <= 3 * 1024 * 1024) {
          dataUrl = await new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || ''));
            r.onerror = () => resolve('');
            r.readAsDataURL(file);
          });
        } else if (
          (file.type.startsWith('text/') || /\.(txt|md|json|csv|ts|tsx|js|py|html|css|log)$/i.test(file.name)) &&
          file.size <= 512 * 1024
        ) {
          try {
            textContent = (await file.text()).slice(0, 18000);
          } catch {
            textContent = undefined;
          }
        }
        const nativePath = (file as unknown as { path?: string }).path;
        items.push({
          id: `tray-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          path: nativePath || undefined,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          dataUrl: dataUrl || undefined,
          textContent,
          addedAt: Date.now(),
        });
      }
      setState((prev) => ({
        ...prev,
        fileTray: [...items, ...(prev.fileTray || [])].slice(0, 12),
      }));
      showFeedback(
        `${items.length} ${items.length === 1 ? 'arquivo guardado' : 'arquivos guardados'} na Bandeja.`,
        { tag: 'Bandeja' }
      );
    },
    [showFeedback]
  );

  // Voice capture toggle (with automatic Audio Ducking)
  const toggleVoice = useCallback(() => {
    if (listening) {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      if (state.settings.audioDucking ?? true) void desktopBridge.duckAudio(false);
      setListening(false);
      setMicLevel(0);
      setMood('idle');
      return;
    }

    if (!isVoiceSupported()) {
      showFeedback('Microfone indisponível neste ambiente.');
      return;
    }

    stopSpeaking();
    if (state.settings.audioDucking ?? true) void desktopBridge.duckAudio(true);
    playCallSound(state.settings.callSound || 'crystal');
    setListening(true);
    setMicLevel(0);
    setMood('listening');
    showFeedback('Ouvindo... fale agora.', { tag: 'Voz', durationMs: 14000 });

    const releaseDuck = () => {
      if (state.settings.audioDucking ?? true) void desktopBridge.duckAudio(false);
    };

    stopVoiceRef.current = startVoiceCapture({
      deviceId: state.settings.micDeviceId || undefined,
      sttApiKey: state.settings.ai.openaiApiKey || undefined,
      sttBaseUrl: state.settings.ai.openaiBaseUrl || undefined,
      onLevel: (lvl) => setMicLevel(lvl),
      onInterim: (interim) => {
        setPrompt(interim);
        showFeedback(interim, { tag: 'Ouvindo', durationMs: 6000 });
      },
      onTranscribing: () => {
        releaseDuck();
        setListening(false);
        setMicLevel(0);
        setMood('thinking');
        showFeedback('Transcrevendo...', { tag: 'Voz', durationMs: 10000 });
      },
      onFinal: (finalText) => {
        releaseDuck();
        setListening(false);
        setMicLevel(0);
        stopVoiceRef.current = null;
        setPrompt('');
        void executePrompt(finalText);
      },
      onError: (err) => {
        releaseDuck();
        setListening(false);
        setMicLevel(0);
        stopVoiceRef.current = null;
        setMood('idle');
        if (err === 'aborted') return;
        if (err === 'no-speech') {
          showFeedback('Não ouvi nenhuma fala.', { tag: 'Voz' });
        } else if (err === 'not-allowed') {
          showFeedback('Microfone bloqueado no Windows.', { tag: 'Voz' });
        } else if (err === 'no-mic-device') {
          showFeedback('Nenhum microfone conectado.', { tag: 'Voz' });
        } else {
          showFeedback(err || 'Falha ao capturar microfone.', { tag: 'Voz' });
        }
      },
      onEnd: () => {
        releaseDuck();
        setListening(false);
        setMicLevel(0);
        stopVoiceRef.current = null;
        setMood((m) => (m === 'listening' ? 'idle' : m));
      },
    });
  }, [
    executePrompt,
    listening,
    showFeedback,
    state.settings.ai.openaiApiKey,
    state.settings.ai.openaiBaseUrl,
    state.settings.audioDucking,
    state.settings.callSound,
    state.settings.micDeviceId,
  ]);

  // Continuous phonetic PT-BR wake word (only in bar mode to avoid duplicate listeners)
  useEffect(() => {
    if (viewMode !== 'bar' || !state.settings.wakeWordEnabled || listening || !isVoiceSupported()) {
      return;
    }
    let cancelled = false;
    let stopFn: (() => void) | null = null;
    let restartTimer: number | null = null;

    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/(.)\1+/g, '$1');

    const baseName = normalize(assistantName || 'novva').replace(/[^a-z0-9]/g, '') || 'nova';
    const aliases = Array.from(
      new Set([baseName, ...(baseName === 'nova' ? ['novva', 'nova', 'noba', 'novo'] : [])])
    ).map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    const wakeRe = new RegExp(
      `(?:^|\\b)(?:(?:ei|hey|oi|ola|fala|e\\s*ai)[,\\s]+)?(?:${aliases.join('|')})\\b[,.!?\\s]*(.*)$`,
      'i'
    );

    const boot = () => {
      if (cancelled) return;
      stopFn = startVoiceCapture({
        continuous: true,
        deviceId: state.settings.micDeviceId || undefined,
        sttApiKey: state.settings.ai.openaiApiKey || undefined,
        sttBaseUrl: state.settings.ai.openaiBaseUrl || undefined,
        onFinal: (transcript) => {
          const norm = normalize(transcript);
          if (!norm.match(wakeRe)) return;

          const rawTail = transcript
            .replace(
              new RegExp(
                `^.*?(?:(?:ei|hey|oi|ol[aá]|fala|e\\s*a[ií])[,\\s]+)?(?:${assistantName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|nova|novva)[,.!?\\s]*`,
                'i'
              ),
              ''
            )
            .replace(/^[,.\-!?\s]+/, '')
            .trim();

          playCallSound(state.settings.callSound || 'crystal');
          desktopBridge.setWindowHidden(false);
          desktopBridge.focusWindow();
          setExpanded(true);
          flashMood('listening', 2400);

          if (rawTail.length >= 2) {
            showFeedback(rawTail, { tag: assistantName, durationMs: 3500 });
            void executePrompt(rawTail);
          } else {
            window.setTimeout(() => toggleVoice(), 140);
          }
        },
        onEnd: () => {
          if (!cancelled) restartTimer = window.setTimeout(boot, 1200);
        },
      });
    };

    boot();
    return () => {
      cancelled = true;
      if (restartTimer) window.clearTimeout(restartTimer);
      stopFn?.();
    };
  }, [
    viewMode,
    assistantName,
    flashMood,
    state.settings.ai.openaiApiKey,
    state.settings.ai.openaiBaseUrl,
    state.settings.callSound,
    state.settings.micDeviceId,
    state.settings.wakeWordEnabled,
    listening,
    executePrompt,
    showFeedback,
    toggleVoice,
  ]);

  // Screen recording handlers
  const handleStopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }, []);

  const handleStartRecording = useCallback(
    async (opts: { sourceId?: string; fps: 30 | 60; includeMic: boolean; hideBar: boolean }) => {
      try {
        let videoStream: MediaStream;
        if (isDesktop && opts.sourceId) {
          videoStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              mandatory: {
                chromeMediaSource: 'desktop',
                chromeMediaSourceId: opts.sourceId,
                maxFrameRate: opts.fps,
              },
            } as unknown as MediaTrackConstraints,
          });
        } else {
          videoStream = await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: opts.fps },
            audio: true,
          });
        }

        const streams: MediaStream[] = [videoStream];
        const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
        if (videoStream.getAudioTracks().length > 0) {
          tracks.push(...videoStream.getAudioTracks());
        }

        if (opts.includeMic) {
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streams.push(micStream);
            tracks.push(...micStream.getAudioTracks());
          } catch {
            // proceed without mic
          }
        }

        activeStreamsRef.current = streams;
        const combined = new MediaStream(tracks);
        recordedChunksRef.current = [];

        const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const recorder = new MediaRecorder(combined, { mimeType: mime });
        recorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          setRecording(false);
          setRecordingSeconds(0);
          for (const s of activeStreamsRef.current) {
            s.getTracks().forEach((t) => t.stop());
          }
          activeStreamsRef.current = [];
          const blob = new Blob(recordedChunksRef.current, { type: mime });
          const buffer = await blob.arrayBuffer();
          const saved = await desktopBridge.saveRecording(buffer);
          if (saved.ok) {
            showFeedback(saved.folder ? 'Vídeo salvo em Vídeos/Novva.' : 'Gravação baixada.', {
              tag: 'Gravação',
            });
            void desktopBridge.notify(`${assistantName} · Gravação salva`, saved.filePath || 'Concluído');
          } else {
            showFeedback(saved.message || 'Erro ao salvar gravação.');
          }
        };

        videoStream.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (recorder.state !== 'inactive') recorder.stop();
        });

        recorder.start(500);
        setRecording(true);
        setRecordingSeconds(0);
        if (opts.hideBar && viewMode === 'bar') setExpanded(false);
        showFeedback('Gravando tela...', { tag: 'REC' });
      } catch {
        showFeedback('Gravação cancelada.');
      }
    },
    [assistantName, isDesktop, showFeedback, viewMode]
  );

  // Global shortcuts
  useEffect(() => {
    if (viewMode === 'onboarding') return;
    const unsubscribe = desktopBridge.onShortcut((action) => {
      if (action === 'toggle-bar' && viewMode === 'bar') {
        setHudOpen(false);
        setRadialOpen(false);
        setHoverPreviewOpen(false);
        setExpanded((v) => {
          const next = !v;
          if (next) window.setTimeout(() => promptInputRef.current?.focus(), 40);
          return next;
        });
      } else if (action === 'toggle-privacy') {
        setState((prev) => ({
          ...prev,
          settings: { ...prev.settings, privacyBlur: !prev.settings.privacyBlur },
        }));
        showFeedback('Borrão alternado.', { tag: 'Privacidade' });
      } else if (action === 'toggle-radial') {
        setHudOpen(false);
        setRadialOpen((v) => !v);
      } else if (action === 'toggle-hud') {
        setRadialOpen(false);
        setHudOpen((v) => !v);
      } else if (action === 'open-settings') {
        setHudOpen(false);
        setRadialOpen(false);
        setHoverPreviewOpen(false);
        setExpanded(false);
        if (isDesktop) {
          desktopBridge.openAppWindow('home');
        } else {
          setWindowSection('home');
          setViewMode('window');
        }
      } else if (action === 'window-blur' && viewMode === 'bar') {
        if (!hudOpen && !radialOpen && !document.querySelector('[role="alertdialog"]')) {
          setExpanded(false);
          setHoverPreviewOpen(false);
          desktopBridge.setInteractive(false);
        }
      } else if (action === 'open-translate') {
        setHoverPreviewOpen(false);
        setExpanded(true);
        setActiveSection('studio');
        void desktopBridge.getClipboard().then((clip) => {
          if (clip.trim()) setTranslateSeed(clip.trim());
        });
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && viewMode === 'bar' && (expanded || hoverPreviewOpen) && !hudOpen && !radialOpen) {
        setExpanded(false);
        setHoverPreviewOpen(false);
      }
      if (e.altKey && (viewMode === 'window' || expanded) && !hudOpen && !radialOpen) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < SIDEBAR_ITEMS.length) {
          e.preventDefault();
          setActiveSection(SIDEBAR_ITEMS[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unsubscribe();
      window.removeEventListener('keydown', onKey);
    };
  }, [expanded, hudOpen, radialOpen, showFeedback, viewMode]);

  const handleRadialAction = useCallback(
    async (action: RadialActionId) => {
      if (action === 'terminal') {
        const res = await desktopBridge.openTarget('terminal');
        showFeedback(res.message);
      } else if (action === 'translate') {
        setExpanded(true);
        setActiveSection('studio');
        const clip = await desktopBridge.getClipboard();
        if (clip.trim()) setTranslateSeed(clip.trim());
      } else if (action === 'pomodoro') {
        setActiveTimer({
          label: 'Foco 25m',
          totalSeconds: 1500,
          remainingSeconds: 1500,
          running: true,
        });
        showFeedback('Foco 25m iniciado.', { tag: 'Timer' });
      } else if (action === 'privacy') {
        setState((prev) => ({
          ...prev,
          settings: { ...prev.settings, privacyBlur: !prev.settings.privacyBlur },
        }));
        showFeedback('Privacidade alternada.');
      } else if (action === 'hud') {
        setHudOpen(true);
      } else if (action === 'clean-temp') {
        setExpanded(true);
        setActiveSection('system');
      }
    },
    [showFeedback]
  );

  const handleConfirmWhatsApp = useCallback(
    async (messageId: string, draft: WhatsAppDraft) => {
      const target = (draft.phone || draft.recipient || '').trim();
      const direct = await desktopBridge.waSend(target, draft.message);

      if (direct.ok) {
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === messageId && m.whatsappDraft
              ? { ...m, whatsappDraft: { ...m.whatsappDraft, sent: true } }
              : m
          ),
        }));
        showFeedback(direct.message, { tag: 'WhatsApp' });
        flashMood('done', 1800);
        return;
      }

      // Fallback to WhatsApp Desktop/Web if QR Code bridge is not connected yet
      if (direct.notConnected) {
        const cleanDigits = (draft.phone || '').replace(/\D/g, '');
        const url = cleanDigits
          ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(draft.message)}`
          : `https://wa.me/?text=${encodeURIComponent(draft.message)}`;
        await desktopBridge.openTarget(url);
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === messageId && m.whatsappDraft
              ? { ...m, whatsappDraft: { ...m.whatsappDraft, sent: true } }
              : m
          ),
        }));
        showFeedback(
          `WhatsApp aberto para ${draft.recipient}. Conecte o QR Code em Conexões para envio direto.`,
          { tag: 'WhatsApp', durationMs: 5500 }
        );
      } else {
        showFeedback(direct.message, { tag: 'WhatsApp', durationMs: 5500 });
        flashMood('alert', 2000);
      }
    },
    [flashMood, showFeedback]
  );

  const handleOpenFullWindow = (section?: WindowSectionId) => {
    const target: WindowSectionId = section || mapToWindowSection(activeSection);
    setHoverPreviewOpen(false);
    if (isDesktop) {
      setExpanded(false);
      desktopBridge.openAppWindow(target);
    } else {
      setWindowSection(target);
      setWindowSplash(true);
      setViewMode('window');
    }
  };

  const handleReturnToIsland = () => {
    if (isDesktop) {
      desktopBridge.windowControl('to-island');
    } else {
      setViewMode('bar');
      setExpanded(false);
      setHoverPreviewOpen(false);
    }
  };

  // Hover opens ONLY the customizable Widgets Preview (never the full expanded panel!)
  const handleShellMouseEnter = () => {
    desktopBridge.setInteractive(true);
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    const previewAllowed = bar.hoverPreviewEnabled ?? true;
    if (previewAllowed && !expanded && !hoverPreviewOpen && !listening) {
      hoverOpenTimerRef.current = window.setTimeout(() => {
        setHoverPreviewOpen(true);
      }, 140);
    }
  };

  const handleApproveCliDispatch = useCallback(async () => {
    if (!pendingCliApproval) return;
    const req = pendingCliApproval;
    const cleanPrompt = req.prompt.trim();
    if (!cleanPrompt) return;

    const contextParts: string[] = [];
    if (req.sessionNote.trim()) contextParts.push(`Sessão: ${req.sessionNote.trim()}`);
    if (req.targetFile.trim()) contextParts.push(`Arquivo em foco: ${req.targetFile.trim()}`);
    const composedPrompt =
      contextParts.length > 0 ? `${contextParts.join(' | ')}\n\nTarefa: ${cleanPrompt}` : cleanPrompt;

    const cliLabel =
      req.cli === 'claude' ? 'Claude Code' : req.cli === 'codex' ? 'Codex' : 'Gemini CLI';

    setPendingCliApproval(null);
    setCliSeed({ cli: req.cli, prompt: composedPrompt, nonce: Date.now() });
    setCliStatus({
      running: true,
      cli: req.cli,
      prompt: cleanPrompt,
      startedAt: Date.now(),
    });
    showFeedback(`Tarefa aprovada e enviada para ${cliLabel}.`, { tag: 'CLI', durationMs: 4500 });
    flashMood('thinking', 2400);

    try {
      const res = await desktopBridge.runCodingCli({
        cli: req.cli,
        prompt: composedPrompt,
        cwd: req.cwd.trim() || undefined,
      });
      setCliStatus(null);
      if (res.ok) {
        showFeedback(`${cliLabel} concluiu a tarefa.`, { tag: 'CLI', durationMs: 5000 });
        flashMood('done', 2200);
      } else {
        showFeedback(res.message || `Falha ao executar ${cliLabel}.`, { tag: 'CLI', durationMs: 5500 });
        flashMood('alert', 2200);
      }
    } catch {
      setCliStatus(null);
      showFeedback(`Erro ao acionar ${cliLabel}.`, { tag: 'CLI' });
    }
  }, [flashMood, pendingCliApproval, showFeedback]);

  const handleShellMouseLeave = () => {
    if (hoverOpenTimerRef.current) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    const hasModal = Boolean(document.querySelector('[role="alertdialog"]'));
    if (hoverPreviewOpen && !expanded && !radialOpen && !hudOpen && !hasModal && !pendingCliApproval) {
      hoverCloseTimerRef.current = window.setTimeout(() => {
        setHoverPreviewOpen(false);
        desktopBridge.setInteractive(false);
      }, 320);
      return;
    }
    if (!expanded && !radialOpen && !hudOpen && !hasModal && !pendingCliApproval) {
      desktopBridge.setInteractive(false);
    }
  };

  const clockText = useMemo(() => formatClock(now), [now]);
  const clockWithSecondsText = useMemo(() => formatClockSeconds(now), [now]);
  const dateText = useMemo(() => formatDate(now), [now]);
  const lastAssistantReply = useMemo(() => {
    const found = [...state.messages].reverse().find((m) => m.role === 'assistant');
    return found?.content || null;
  }, [state.messages]);

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = prompt.trim();
    const attached = pendingAttachments.length > 0 ? pendingAttachments : undefined;
    if (!val && !attached) return;
    setPrompt('');
    if (attached) setPendingAttachments([]);
    void executePrompt(val, attached);
  };

  // Shared active stage renderer (used identically in both Dynamic Island AND Full App Window)
  const renderActiveStage = () => {
    if (activeSection === 'customize') {
      return (
        <CustomizeView
          accent={accent}
          settings={state.settings}
          xp={state.xp}
          clockText={clockText}
          clockWithSecondsText={clockWithSecondsText}
          dateShortText={dateText}
          telemetry={telemetry}
          weather={weather}
          quotes={quotes}
          nowPlaying={nowPlaying}
          openTasksCount={openTasksCount}
          tasks={state.tasks}
          activeTimer={activeTimer}
          onUpdate={(next) => setState((prev) => ({ ...prev, settings: next }))}
          onStatusFeedback={(m) => showFeedback(m, { tag: 'Estilo' })}
        />
      );
    }
    if (activeSection === 'settings') {
      return (
        <SettingsView
          accent={accent}
          settings={state.settings}
          webhooks={state.webhooks}
          updateState={updateState}
          onAddWebhook={(item) =>
            setState((prev) => ({
              ...prev,
              webhooks: [{ ...item, id: `wh-${Date.now()}` }, ...prev.webhooks],
            }))
          }
          onDeleteWebhook={(id) =>
            setState((prev) => ({
              ...prev,
              webhooks: prev.webhooks.filter((w) => w.id !== id),
            }))
          }
          onCheckUpdates={async () => {
            const res = await desktopBridge.checkForUpdates(state.settings.updateSource);
            setUpdateState(res);
            if (res.message) showFeedback(res.message, { tag: 'Update' });
          }}
          onPickLocalUpdate={async () => {
            const res = await desktopBridge.pickLocalUpdate();
            setUpdateState(res);
            if (res.message) showFeedback(res.message, { tag: 'Update' });
          }}
          onDownloadUpdate={async () => {
            const res = await desktopBridge.downloadUpdate();
            setUpdateState(res);
          }}
          onInstallUpdate={() => {
            void desktopBridge.installUpdate();
          }}
          onUpdate={(next) => setState((prev) => ({ ...prev, settings: next }))}
          onStatusFeedback={(m) => showFeedback(m, { tag: 'Ajustes' })}
        />
      );
    }
    if (activeSection === 'now' && bar.layout === 'columns') {
      return (
        <ColumnsView
          accent={accent}
          clockText={clockText}
          telemetry={telemetry}
          weather={weather}
          quotes={quotes}
          nowPlaying={nowPlaying}
          tasks={state.tasks}
          routines={state.routines}
          whatsappPins={state.whatsappPins}
          privacyBlur={state.settings.privacyBlur}
          onAddTask={(title) => handleAddTask(title)}
          onToggleTask={handleToggleTask}
          onMediaAction={handleMediaAction}
          onRunMorning={() => void executePrompt('bom dia')}
          onRunRoutine={handleRunRoutine}
          onSwitchClassic={() =>
            setState((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                bar: { ...prev.settings.bar, layout: 'classic' },
              },
            }))
          }
        />
      );
    }
    if (activeSection === 'now') {
      return (
        <NowView
          accent={accent}
          userName={state.settings.userName || 'Você'}
          assistantName={assistantName}
          clockText={clockText}
          dateText={dateText}
          telemetry={telemetry}
          weather={weather}
          quotes={quotes}
          nowPlaying={nowPlaying}
          messages={state.messages}
          tasks={state.tasks}
          remindersCount={activeRemindersCount}
          habits={state.habits}
          activeTimer={activeTimer}
          prompt={prompt}
          listening={listening}
          privacyBlur={state.settings.privacyBlur}
          onPromptChange={setPrompt}
          onSubmitPrompt={handlePromptSubmit}
          onToggleVoice={toggleVoice}
          onRunRoutine={() => void executePrompt('bom dia')}
          onIncrementHabit={(id) => {
            setState((prev) => ({
              ...prev,
              habits: prev.habits.map((h) =>
                h.id === id ? { ...h, current: h.current >= h.target ? 0 : h.current + 1 } : h
              ),
            }));
            awardXp(5);
          }}
          onAddTask={(title) => handleAddTask(title)}
          onToggleTask={handleToggleTask}
          onStartPomodoro={() => {
            setActiveTimer({
              label: 'Foco 25m',
              totalSeconds: 1500,
              remainingSeconds: 1500,
              running: true,
            });
            showFeedback('Foco 25m iniciado.', { tag: 'Timer' });
          }}
          onMediaAction={handleMediaAction}
          onLaunchApp={async (appId) => {
            const res = await desktopBridge.openTarget(appId);
            showFeedback(res.message);
          }}
          onNavigate={(tab) => setActiveSection(tab)}
        />
      );
    }
    if (activeSection === 'chat') {
      return (
        <ChatView
          accent={accent}
          assistantName={assistantName}
          mascot={mascot}
          mood={mood}
          messages={state.messages}
          streamingReply={streamingReply}
          memories={state.memories}
          privacyBlur={state.settings.privacyBlur}
          prompt={prompt}
          attachments={pendingAttachments}
          listening={listening}
          micLevel={micLevel}
          inputRef={promptInputRef}
          onPromptChange={setPrompt}
          onAddAttachments={(items) =>
            setPendingAttachments((prev) => [...prev, ...items].slice(0, 4))
          }
          onRemoveAttachment={(id) =>
            setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          onSubmitPrompt={handlePromptSubmit}
          onToggleVoice={toggleVoice}
          onQuickPrompt={(p) => void executePrompt(p)}
          onConfirmWhatsApp={(id, draft) => void handleConfirmWhatsApp(id, draft)}
          onClearChat={() => setState((prev) => ({ ...prev, messages: [] }))}
        />
      );
    }
    if (activeSection === 'memory') {
      return (
        <MemoryView
          accent={accent}
          userName={state.settings.userName || 'Você'}
          memories={state.memories}
          privacyBlur={state.settings.privacyBlur}
          onAddMemory={handleAddMemory}
          onUpdateMemory={handleUpdateMemory}
          onDeleteMemory={(id) =>
            setState((prev) => ({
              ...prev,
              memories: prev.memories.filter((m) => m.id !== id),
            }))
          }
        />
      );
    }
    if (activeSection === 'tasks') {
      return (
        <TasksView
          accent={accent}
          tasks={state.tasks}
          todoistConfigured={Boolean(state.settings.todoistToken.trim())}
          privacyBlur={state.settings.privacyBlur}
          onAddTask={handleAddTask}
          onToggleTask={handleToggleTask}
          onCyclePriority={handleCycleTaskPriority}
          onDeleteTask={(id) =>
            setState((prev) => ({
              ...prev,
              tasks: prev.tasks.filter((t) => t.id !== id),
            }))
          }
          onSyncTodoist={() => void handleSyncTodoist()}
        />
      );
    }
    if (activeSection === 'reminders') {
      return (
        <RemindersSection
          accent={accent}
          reminders={state.reminders}
          calendarEvents={calendarEvents}
          privacyBlur={state.settings.privacyBlur}
          onAddReminder={(item) =>
            setState((prev) => ({
              ...prev,
              reminders: [{ ...item, id: `rem-${Date.now()}`, done: false }, ...prev.reminders],
            }))
          }
          onToggleReminderDone={(id) =>
            setState((prev) => ({
              ...prev,
              reminders: prev.reminders.map((r) => (r.id === id ? { ...r, done: !r.done } : r)),
            }))
          }
          onSnoozeReminder={(id, mins) => {
            setState((prev) => ({
              ...prev,
              reminders: prev.reminders.map((r) =>
                r.id === id ? { ...r, triggerAt: Date.now() + mins * 60_000, done: false } : r
              ),
            }));
            showFeedback(`Adiado +${mins} min.`, { tag: 'Lembrete' });
          }}
          onDeleteReminder={(id) =>
            setState((prev) => ({
              ...prev,
              reminders: prev.reminders.filter((r) => r.id !== id),
            }))
          }
          onRefreshCalendar={() => void refreshCalendar()}
          onStatusFeedback={(m) => showFeedback(m, { tag: 'Lembrete' })}
        />
      );
    }
    if (activeSection === 'habits') {
      return (
        <HabitsSection
          accent={accent}
          habits={state.habits}
          onIncrementHabit={(id) => {
            setState((prev) => ({
              ...prev,
              habits: prev.habits.map((h) =>
                h.id === id ? { ...h, current: h.current >= h.target ? 0 : h.current + 1 } : h
              ),
            }));
            awardXp(5);
          }}
          onDecrementHabit={(id) =>
            setState((prev) => ({
              ...prev,
              habits: prev.habits.map((h) =>
                h.id === id ? { ...h, current: Math.max(0, h.current - 1) } : h
              ),
            }))
          }
          onResetHabits={() => {
            setState((prev) => ({
              ...prev,
              habits: prev.habits.map((h) => ({ ...h, current: 0 })),
            }));
            showFeedback('Hábitos do dia zerados.', { tag: 'Hábitos' });
          }}
          onAddHabit={handleAddHabit}
          onDeleteHabit={handleDeleteHabit}
        />
      );
    }
    if (activeSection === 'timers') {
      return (
        <TimersSection
          accent={accent}
          activeTimer={activeTimer}
          onStartTimer={(label, seconds) => {
            setActiveTimer({
              label,
              totalSeconds: seconds,
              remainingSeconds: seconds,
              running: true,
            });
            showFeedback(`${label} iniciado.`, { tag: 'Timer' });
          }}
          onAdjustTimer={(delta) =>
            setActiveTimer((curr) => {
              if (!curr) return null;
              const nextRem = Math.max(10, curr.remainingSeconds + delta);
              return {
                ...curr,
                remainingSeconds: nextRem,
                totalSeconds: Math.max(curr.totalSeconds, nextRem),
              };
            })
          }
          onToggleTimerRunning={() =>
            setActiveTimer((curr) => (curr ? { ...curr, running: !curr.running } : null))
          }
          onClearTimer={() => setActiveTimer(null)}
          onOpenFocusHud={() => setHudOpen(true)}
        />
      );
    }
    if (activeSection === 'music') {
      return (
        <MusicSection
          accent={accent}
          nowPlaying={nowPlaying}
          onMediaAction={handleMediaAction}
          onLaunchTarget={async (target) => {
            const res = await desktopBridge.openTarget(target);
            showFeedback(res.message, { tag: 'Música' });
          }}
          onStatusFeedback={(m) => showFeedback(m, { tag: 'Áudio' })}
        />
      );
    }
    if (activeSection === 'clipboard') {
      return (
        <ClipboardSection
          accent={accent}
          clipboardHistory={state.clipboardHistory || []}
          notes={state.notes}
          fileTray={state.fileTray || []}
          privacyBlur={state.settings.privacyBlur}
          onPinClipboard={(id) =>
            setState((prev) => ({
              ...prev,
              clipboardHistory: (prev.clipboardHistory || []).map((c) =>
                c.id === id ? { ...c, pinned: !c.pinned } : c
              ),
            }))
          }
          onDeleteClipboard={(id) =>
            setState((prev) => ({
              ...prev,
              clipboardHistory: (prev.clipboardHistory || []).filter((c) => c.id !== id),
            }))
          }
          onClearClipboard={() =>
            setState((prev) => ({
              ...prev,
              clipboardHistory: (prev.clipboardHistory || []).filter((c) => c.pinned),
            }))
          }
          onAddNote={(text) =>
            setState((prev) => ({
              ...prev,
              notes: [{ id: `note-${Date.now()}`, text, createdAt: Date.now() }, ...prev.notes],
            }))
          }
          onDeleteNote={(id) =>
            setState((prev) => ({
              ...prev,
              notes: prev.notes.filter((n) => n.id !== id),
            }))
          }
          onAddTrayFiles={(files) => void handleAddTrayFiles(files)}
          onRemoveTrayFile={(id) =>
            setState((prev) => ({
              ...prev,
              fileTray: (prev.fileTray || []).filter((f) => f.id !== id),
            }))
          }
          onSendToChat={(p, atts) => {
            setActiveSection('chat');
            void executePrompt(p, atts);
          }}
          onStatusFeedback={(m) => showFeedback(m, { tag: 'Copiados' })}
        />
      );
    }
    if (activeSection === 'routines') {
      return (
        <RoutinesSection
          accent={accent}
          routines={state.routines}
          macros={state.macros}
          phrases={state.phrases}
          whatsappPins={state.whatsappPins}
          onAddRoutine={(routine) =>
            setState((prev) => ({
              ...prev,
              routines: [{ ...routine, id: `rt-${Date.now()}` }, ...prev.routines],
            }))
          }
          onDeleteRoutine={(id) =>
            setState((prev) => ({
              ...prev,
              routines: prev.routines.filter((r) => r.id !== id),
            }))
          }
          onRunRoutine={handleRunRoutine}
          onAddMacro={(macro) =>
            setState((prev) => ({
              ...prev,
              macros: [{ ...macro, id: `mac-${Date.now()}` }, ...prev.macros],
            }))
          }
          onDeleteMacro={(id) =>
            setState((prev) => ({
              ...prev,
              macros: prev.macros.filter((m) => m.id !== id),
            }))
          }
          onAddPhrase={(phrase) =>
            setState((prev) => ({
              ...prev,
              phrases: [{ ...phrase, id: `phr-${Date.now()}` }, ...prev.phrases],
            }))
          }
          onDeletePhrase={(id) =>
            setState((prev) => ({
              ...prev,
              phrases: prev.phrases.filter((p) => p.id !== id),
            }))
          }
          onAddWhatsAppPin={(item) =>
            setState((prev) => ({
              ...prev,
              whatsappPins: [{ ...item, id: `wp-${Date.now()}` }, ...prev.whatsappPins],
            }))
          }
          onDeleteWhatsAppPin={(id) =>
            setState((prev) => ({
              ...prev,
              whatsappPins: prev.whatsappPins.filter((p) => p.id !== id),
            }))
          }
          onStatusFeedback={(m) => showFeedback(m, { tag: 'Rotina' })}
        />
      );
    }
    if (activeSection === 'system') {
      return (
        <SystemView
          accent={accent}
          mascot={mascot}
          telemetry={telemetry}
          cpuHistory={cpuHistory}
          ramHistory={ramHistory}
          gameModeActive={state.settings.gameModeActive}
          onToggleGameMode={(active) => void handleToggleGameMode(active)}
          onRefresh={() => void refreshTelemetry()}
          onNavigate={(tab) => setActiveSection(tab)}
          onStatusFeedback={(m) => showFeedback(m, { tag: 'Sistema' })}
        />
      );
    }
    if (activeSection === 'workspace') {
      return (
        <WorkspaceView
          accent={accent}
          tasks={state.tasks}
          reminders={state.reminders}
          notes={state.notes}
          macros={state.macros}
          phrases={state.phrases}
          routines={state.routines}
          whatsappPins={state.whatsappPins}
          clipboardHistory={state.clipboardHistory || []}
          fileTray={state.fileTray || []}
          calendarEvents={calendarEvents}
          calendarConfigured={Boolean(state.settings.calendarIcsUrl?.trim())}
          imapConfig={state.settings.imap}
          todoistConfigured={Boolean(state.settings.todoistToken.trim())}
          activeTimer={activeTimer}
          privacyBlur={state.settings.privacyBlur}
          onAddTask={handleAddTask}
          onToggleTask={handleToggleTask}
          onDeleteTask={(id) =>
            setState((prev) => ({
              ...prev,
              tasks: prev.tasks.filter((t) => t.id !== id),
            }))
          }
          onAddReminder={(item) =>
            setState((prev) => ({
              ...prev,
              reminders: [{ ...item, id: `rem-${Date.now()}`, done: false }, ...prev.reminders],
            }))
          }
          onDeleteReminder={(id) =>
            setState((prev) => ({
              ...prev,
              reminders: prev.reminders.filter((r) => r.id !== id),
            }))
          }
          onSyncTodoist={() => void handleSyncTodoist()}
          onRefreshCalendar={() => void refreshCalendar()}
          onAddNote={(text) =>
            setState((prev) => ({
              ...prev,
              notes: [{ id: `note-${Date.now()}`, text, createdAt: Date.now() }, ...prev.notes],
            }))
          }
          onDeleteNote={(id) =>
            setState((prev) => ({
              ...prev,
              notes: prev.notes.filter((n) => n.id !== id),
            }))
          }
          onPinClipboard={(id) =>
            setState((prev) => ({
              ...prev,
              clipboardHistory: (prev.clipboardHistory || []).map((c) =>
                c.id === id ? { ...c, pinned: !c.pinned } : c
              ),
            }))
          }
          onDeleteClipboard={(id) =>
            setState((prev) => ({
              ...prev,
              clipboardHistory: (prev.clipboardHistory || []).filter((c) => c.id !== id),
            }))
          }
          onClearClipboard={() =>
            setState((prev) => ({
              ...prev,
              clipboardHistory: (prev.clipboardHistory || []).filter((c) => c.pinned),
            }))
          }
          onAddTrayFiles={(files) => void handleAddTrayFiles(files)}
          onRemoveTrayFile={(id) =>
            setState((prev) => ({
              ...prev,
              fileTray: (prev.fileTray || []).filter((f) => f.id !== id),
            }))
          }
          onSendToChat={(p, atts) => {
            setActiveSection('chat');
            void executePrompt(p, atts);
          }}
          onAddMacro={(macro) =>
            setState((prev) => ({
              ...prev,
              macros: [{ ...macro, id: `mac-${Date.now()}` }, ...prev.macros],
            }))
          }
          onDeleteMacro={(id) =>
            setState((prev) => ({
              ...prev,
              macros: prev.macros.filter((m) => m.id !== id),
            }))
          }
          onAddPhrase={(phrase) =>
            setState((prev) => ({
              ...prev,
              phrases: [{ ...phrase, id: `phr-${Date.now()}` }, ...prev.phrases],
            }))
          }
          onDeletePhrase={(id) =>
            setState((prev) => ({
              ...prev,
              phrases: prev.phrases.filter((p) => p.id !== id),
            }))
          }
          onAddRoutine={(routine) =>
            setState((prev) => ({
              ...prev,
              routines: [{ ...routine, id: `rt-${Date.now()}` }, ...prev.routines],
            }))
          }
          onDeleteRoutine={(id) =>
            setState((prev) => ({
              ...prev,
              routines: prev.routines.filter((r) => r.id !== id),
            }))
          }
          onRunRoutine={handleRunRoutine}
          onAddWhatsAppPin={(item) =>
            setState((prev) => ({
              ...prev,
              whatsappPins: [{ ...item, id: `wp-${Date.now()}` }, ...prev.whatsappPins],
            }))
          }
          onDeleteWhatsAppPin={(id) =>
            setState((prev) => ({
              ...prev,
              whatsappPins: prev.whatsappPins.filter((p) => p.id !== id),
            }))
          }
          onStartTimer={(label, seconds) => {
            setActiveTimer({
              label,
              totalSeconds: seconds,
              remainingSeconds: seconds,
              running: true,
            });
            showFeedback(`${label} iniciado.`, { tag: 'Timer' });
          }}
          onToggleTimerRunning={() =>
            setActiveTimer((curr) => (curr ? { ...curr, running: !curr.running } : null))
          }
          onClearTimer={() => setActiveTimer(null)}
          onStatusFeedback={(m) => showFeedback(m)}
        />
      );
    }
    return (
      <StudioView
        accent={accent}
        translateSeed={translateSeed}
        downloadSeed={downloadSeed}
        cliSeed={cliSeed}
        recording={recording}
        recordingSeconds={recordingSeconds}
        snakeBest={state.snakeBest}
        reflexBestMs={state.reflexBestMs}
        onSnakeBest={(score) =>
          setState((prev) => ({
            ...prev,
            snakeBest: Math.max(prev.snakeBest || 0, score),
          }))
        }
        onReflexBest={(ms) =>
          setState((prev) => ({
            ...prev,
            reflexBestMs: prev.reflexBestMs === null ? ms : Math.min(prev.reflexBestMs, ms),
          }))
        }
        onStartRecording={(opts) => void handleStartRecording(opts)}
        onStopRecording={handleStopRecording}
        onCliStatusChange={setCliStatus}
        onAskAiFromMeeting={(p) => {
          setActiveSection('chat');
          void executePrompt(p);
        }}
        onStatusFeedback={(m) => showFeedback(m, { tag: 'Estúdio' })}
      />
    );
  };

  const upcomingMeeting = useMemo(() => {
    const nowMs = now.getTime();
    return (
      calendarEvents.find(
        (ev) => ev.meetingUrl && ev.startAt - nowMs <= 10 * 60_000 && ev.endAt > nowMs
      ) || null
    );
  }, [calendarEvents, now]);

  /* ==================== MODE 0: FLOATING DESKTOP WIDGETS ==================== */
  if (viewMode === 'widget') {
    const waterHabit = state.habits[0];
    const nextTask = state.tasks.find((t) => !t.done);
    return (
      <MotionConfig reducedMotion="user">
        <div style={surfaceVars} className="h-dvh w-full bg-transparent">
          <Suspense fallback={null}>
            <DesktopWidget
              accent={accent}
              clockText={clockText}
              dateText={dateText}
              nowPlaying={nowPlaying}
              waterHabit={waterHabit}
              nextTask={nextTask}
              onMediaAction={(action) => handleMediaAction(action)}
              onIncrementWater={() => {
                if (!waterHabit) return;
                setState((prev) => ({
                  ...prev,
                  habits: prev.habits.map((h) =>
                    h.id === waterHabit.id
                      ? { ...h, current: h.current >= h.target ? 0 : h.current + 1 }
                      : h
                  ),
                }));
              }}
              onToggleTask={handleToggleTask}
              onClose={() => {
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, desktopWidgetsEnabled: false },
                }));
                void desktopBridge.toggleWidgetWindow(false);
              }}
            />
          </Suspense>
        </div>
      </MotionConfig>
    );
  }

  /* ==================== MODE 1: ONBOARDING & PERMISSIONS WINDOW ==================== */
  if (viewMode === 'onboarding') {
    return (
      <MotionConfig reducedMotion="user">
        <Tooltip.Provider delayDuration={320} skipDelayDuration={0}>
          <Suspense fallback={null}>
            <OnboardingWindow
              accent={accent}
              settings={state.settings}
              onUpdateSettings={(next) => setState((prev) => ({ ...prev, settings: next }))}
              onComplete={(openFullWindow) => {
                if (isDesktop) {
                  desktopBridge.completeOnboarding(openFullWindow);
                } else {
                  setViewMode(openFullWindow ? 'window' : 'bar');
                }
              }}
            />
          </Suspense>
        </Tooltip.Provider>
      </MotionConfig>
    );
  }

  /* ==================== MODE 2: REFERENCE-INSPIRED FULL CONFIGURATION WINDOW ==================== */
  if (viewMode === 'window') {
    const aiLabel =
      state.settings.ai.provider === 'auto-free'
        ? 'Automático grátis'
        : state.settings.ai.provider === 'local-rules'
          ? 'Offline'
          : state.settings.ai.provider === 'ollama'
            ? `Ollama · ${state.settings.ai.ollamaModel || 'local'}`
            : state.settings.ai.provider === 'nvidia'
              ? 'NVIDIA NIM'
              : state.settings.ai.provider === 'gemini'
                ? 'Gemini'
                : state.settings.ai.provider === 'claude'
                  ? 'Claude'
                  : state.settings.ai.openaiBaseUrl.includes('groq')
                  ? 'Groq'
                  : 'OpenAI';

    const currentWinMeta =
      WINDOW_NAV_ITEMS.find((i) => i.id === windowSection) || WINDOW_NAV_ITEMS[0];

    const normalizedQuery = settingsSearch
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    const filteredNav = normalizedQuery
      ? WINDOW_NAV_ITEMS.filter(
          (item) =>
            item.label
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .includes(normalizedQuery) || item.keywords.includes(normalizedQuery)
        )
      : WINDOW_NAV_ITEMS;

    const renderNavGroup = (group: WindowNavItem['group'], heading?: string) => {
      const items = filteredNav.filter((i) => i.group === group);
      if (items.length === 0) return null;
      return (
        <div className="space-y-0.5">
          {heading && (
            <div className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-widest ink-4">
              {heading}
            </div>
          )}
          {items.map((item) => {
            const Icon = item.icon;
            const active = windowSection === item.id;
            const badge =
              item.id === 'routines' && openTasksCount + activeRemindersCount > 0
                ? String(openTasksCount + activeRemindersCount)
                : item.id === 'system' && telemetry
                  ? `${telemetry.cpu}%`
                  : null;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setWindowSection(item.id)}
                className={cn(
                  'novva-press flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left text-xs font-semibold transition-colors',
                  active
                    ? 'border-hairline-strong surface-raised ink-1'
                    : 'border-transparent ink-2 hover:bg-white/[0.04] hover-ink-1'
                )}
              >
                <Icon
                  className={cn(
                    'size-4 shrink-0',
                    active ? accent.text : 'ink-3'
                  )}
                />
                <span className="flex-1 truncate">{item.label}</span>
                {badge !== null && (
                  <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold ink-2 tabular-nums">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      );
    };

    const renderWindowStage = () => {
      if (windowSection === 'home') {
        return (
          <WindowHomeView
            accent={accent}
            settings={state.settings}
            mood={mood}
            xp={state.xp}
            telemetry={telemetry}
            openTasksCount={openTasksCount}
            activeRemindersCount={activeRemindersCount}
            routinesCount={state.routines.length}
            shortcutsCount={(state.customShortcuts || []).length}
            listening={listening}
            onNavigate={(sec) => setWindowSection(sec)}
            onToggleVoice={toggleVoice}
            onRunSamplePrompt={(cmd) => {
              setWindowSection('chat');
              void executePrompt(cmd);
            }}
          />
        );
      }
      if (windowSection === 'personalize') {
        return (
          <CustomizeView
            mode="personalize"
            accent={accent}
            settings={state.settings}
            xp={state.xp}
            clockText={clockText}
            clockWithSecondsText={clockWithSecondsText}
            dateShortText={dateText}
            telemetry={telemetry}
            weather={weather}
            quotes={quotes}
            nowPlaying={nowPlaying}
            openTasksCount={openTasksCount}
            tasks={state.tasks}
            activeTimer={activeTimer}
            onUpdate={(next) => setState((prev) => ({ ...prev, settings: next }))}
            onStatusFeedback={(m) => showFeedback(m, { tag: 'Visual' })}
          />
        );
      }
      if (windowSection === 'notch') {
        return (
          <CustomizeView
            mode="notch"
            accent={accent}
            settings={state.settings}
            xp={state.xp}
            clockText={clockText}
            clockWithSecondsText={clockWithSecondsText}
            dateShortText={dateText}
            telemetry={telemetry}
            weather={weather}
            quotes={quotes}
            nowPlaying={nowPlaying}
            openTasksCount={openTasksCount}
            tasks={state.tasks}
            activeTimer={activeTimer}
            onUpdate={(next) => setState((prev) => ({ ...prev, settings: next }))}
            onStatusFeedback={(m) => showFeedback(m, { tag: 'Entalho' })}
          />
        );
      }
      if (windowSection === 'brain') {
        return (
          <BrainView
            accent={accent}
            settings={state.settings}
            onUpdate={(next) => setState((prev) => ({ ...prev, settings: next }))}
            onStatusFeedback={(m) => showFeedback(m, { tag: 'Cérebro' })}
          />
        );
      }
      if (windowSection === 'functions') {
        return (
          <FunctionsView
            accent={accent}
            assistantName={assistantName}
            shortcuts={state.customShortcuts || []}
            routines={state.routines}
            onAddShortcut={(name, target) =>
              setState((prev) => ({
                ...prev,
                customShortcuts: [
                  { id: `sc-${Date.now()}`, name, target, createdAt: Date.now() },
                  ...(prev.customShortcuts || []),
                ],
              }))
            }
            onDeleteShortcut={(id) =>
              setState((prev) => ({
                ...prev,
                customShortcuts: (prev.customShortcuts || []).filter((s) => s.id !== id),
              }))
            }
            onAddRoutine={(routine) =>
              setState((prev) => ({
                ...prev,
                routines: [{ ...routine, id: `rt-${Date.now()}` }, ...prev.routines],
              }))
            }
            onDeleteRoutine={(id) =>
              setState((prev) => ({
                ...prev,
                routines: prev.routines.filter((r) => r.id !== id),
              }))
            }
            onRunRoutine={handleRunRoutine}
            onRunCommand={(cmd) => {
              setWindowSection('chat');
              void executePrompt(cmd);
            }}
            onStatusFeedback={(m) => showFeedback(m, { tag: 'Funções' })}
          />
        );
      }
      if (windowSection === 'voice') {
        return (
          <SettingsView
            lockedTab="general"
            accent={accent}
            settings={state.settings}
            webhooks={state.webhooks}
            updateState={updateState}
            onAddWebhook={(item) =>
              setState((prev) => ({
                ...prev,
                webhooks: [{ ...item, id: `wh-${Date.now()}` }, ...prev.webhooks],
              }))
            }
            onDeleteWebhook={(id) =>
              setState((prev) => ({
                ...prev,
                webhooks: prev.webhooks.filter((w) => w.id !== id),
              }))
            }
            onCheckUpdates={async () => {
              const res = await desktopBridge.checkForUpdates(state.settings.updateSource);
              setUpdateState(res);
              if (res.message) showFeedback(res.message, { tag: 'Update' });
            }}
            onPickLocalUpdate={async () => {
              const res = await desktopBridge.pickLocalUpdate();
              setUpdateState(res);
              if (res.message) showFeedback(res.message, { tag: 'Update' });
            }}
            onDownloadUpdate={async () => {
              const res = await desktopBridge.downloadUpdate();
              setUpdateState(res);
            }}
            onInstallUpdate={() => {
              void desktopBridge.installUpdate();
            }}
            onUpdate={(next) => setState((prev) => ({ ...prev, settings: next }))}
            onStatusFeedback={(m) => showFeedback(m, { tag: 'Voz' })}
          />
        );
      }
      if (windowSection === 'connections') {
        return (
          <SettingsView
            lockedTab="integrations"
            accent={accent}
            settings={state.settings}
            webhooks={state.webhooks}
            updateState={updateState}
            onAddWebhook={(item) =>
              setState((prev) => ({
                ...prev,
                webhooks: [{ ...item, id: `wh-${Date.now()}` }, ...prev.webhooks],
              }))
            }
            onDeleteWebhook={(id) =>
              setState((prev) => ({
                ...prev,
                webhooks: prev.webhooks.filter((w) => w.id !== id),
              }))
            }
            onCheckUpdates={async () => {
              const res = await desktopBridge.checkForUpdates(state.settings.updateSource);
              setUpdateState(res);
              if (res.message) showFeedback(res.message, { tag: 'Update' });
            }}
            onPickLocalUpdate={async () => {
              const res = await desktopBridge.pickLocalUpdate();
              setUpdateState(res);
              if (res.message) showFeedback(res.message, { tag: 'Update' });
            }}
            onDownloadUpdate={async () => {
              const res = await desktopBridge.downloadUpdate();
              setUpdateState(res);
            }}
            onInstallUpdate={() => {
              void desktopBridge.installUpdate();
            }}
            onUpdate={(next) => setState((prev) => ({ ...prev, settings: next }))}
            onStatusFeedback={(m) => showFeedback(m, { tag: 'Conexões' })}
          />
        );
      }
      if (windowSection === 'chat') {
        return (
          <ChatView
            accent={accent}
            assistantName={assistantName}
            mascot={mascot}
            mood={mood}
            messages={state.messages}
            streamingReply={streamingReply}
            memories={state.memories}
            privacyBlur={state.settings.privacyBlur}
            prompt={prompt}
            attachments={pendingAttachments}
            listening={listening}
            micLevel={micLevel}
            inputRef={promptInputRef}
            onPromptChange={setPrompt}
            onAddAttachments={(items) =>
              setPendingAttachments((prev) => [...prev, ...items].slice(0, 4))
            }
            onRemoveAttachment={(id) =>
              setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
            }
            onSubmitPrompt={handlePromptSubmit}
            onToggleVoice={toggleVoice}
            onQuickPrompt={(p) => void executePrompt(p)}
            onConfirmWhatsApp={(id, draft) => void handleConfirmWhatsApp(id, draft)}
            onClearChat={() => setState((prev) => ({ ...prev, messages: [] }))}
          />
        );
      }
      if (windowSection === 'memory') {
        return (
          <MemoryView
            accent={accent}
            userName={state.settings.userName || 'Você'}
            memories={state.memories}
            privacyBlur={state.settings.privacyBlur}
            onAddMemory={handleAddMemory}
            onUpdateMemory={handleUpdateMemory}
            onDeleteMemory={(id) =>
              setState((prev) => ({
                ...prev,
                memories: prev.memories.filter((m) => m.id !== id),
              }))
            }
          />
        );
      }
      if (windowSection === 'tasks') {
        return (
          <TasksView
            accent={accent}
            tasks={state.tasks}
            todoistConfigured={Boolean(state.settings.todoistToken.trim())}
            privacyBlur={state.settings.privacyBlur}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
            onCyclePriority={handleCycleTaskPriority}
            onDeleteTask={(id) =>
              setState((prev) => ({
                ...prev,
                tasks: prev.tasks.filter((t) => t.id !== id),
              }))
            }
            onSyncTodoist={() => void handleSyncTodoist()}
          />
        );
      }
      if (windowSection === 'system') {
        return (
          <SystemView
            accent={accent}
            mascot={mascot}
            telemetry={telemetry}
            cpuHistory={cpuHistory}
            ramHistory={ramHistory}
            gameModeActive={state.settings.gameModeActive}
            onToggleGameMode={(active) => void handleToggleGameMode(active)}
            onRefresh={() => void refreshTelemetry()}
            onNavigate={(tab) => setWindowSection(tab === 'tasks' ? 'tasks' : 'studio')}
            onStatusFeedback={(m) => showFeedback(m, { tag: 'Sistema' })}
          />
        );
      }
      if (windowSection === 'routines') {
        return (
          <WorkspaceView
            accent={accent}
            tasks={state.tasks}
            reminders={state.reminders}
            notes={state.notes}
            macros={state.macros}
            phrases={state.phrases}
            routines={state.routines}
            whatsappPins={state.whatsappPins}
            clipboardHistory={state.clipboardHistory || []}
            fileTray={state.fileTray || []}
            calendarEvents={calendarEvents}
            calendarConfigured={Boolean(state.settings.calendarIcsUrl?.trim())}
            imapConfig={state.settings.imap}
            todoistConfigured={Boolean(state.settings.todoistToken.trim())}
            activeTimer={activeTimer}
            privacyBlur={state.settings.privacyBlur}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
            onDeleteTask={(id) =>
              setState((prev) => ({
                ...prev,
                tasks: prev.tasks.filter((t) => t.id !== id),
              }))
            }
            onAddReminder={(item) =>
              setState((prev) => ({
                ...prev,
                reminders: [{ ...item, id: `rem-${Date.now()}`, done: false }, ...prev.reminders],
              }))
            }
            onDeleteReminder={(id) =>
              setState((prev) => ({
                ...prev,
                reminders: prev.reminders.filter((r) => r.id !== id),
              }))
            }
            onSyncTodoist={() => void handleSyncTodoist()}
            onRefreshCalendar={() => void refreshCalendar()}
            onAddNote={(text) =>
              setState((prev) => ({
                ...prev,
                notes: [{ id: `note-${Date.now()}`, text, createdAt: Date.now() }, ...prev.notes],
              }))
            }
            onDeleteNote={(id) =>
              setState((prev) => ({
                ...prev,
                notes: prev.notes.filter((n) => n.id !== id),
              }))
            }
            onPinClipboard={(id) =>
              setState((prev) => ({
                ...prev,
                clipboardHistory: (prev.clipboardHistory || []).map((c) =>
                  c.id === id ? { ...c, pinned: !c.pinned } : c
                ),
              }))
            }
            onDeleteClipboard={(id) =>
              setState((prev) => ({
                ...prev,
                clipboardHistory: (prev.clipboardHistory || []).filter((c) => c.id !== id),
              }))
            }
            onClearClipboard={() =>
              setState((prev) => ({
                ...prev,
                clipboardHistory: (prev.clipboardHistory || []).filter((c) => c.pinned),
              }))
            }
            onAddTrayFiles={(files) => void handleAddTrayFiles(files)}
            onRemoveTrayFile={(id) =>
              setState((prev) => ({
                ...prev,
                fileTray: (prev.fileTray || []).filter((f) => f.id !== id),
              }))
            }
            onSendToChat={(p, atts) => {
              setWindowSection('chat');
              void executePrompt(p, atts);
            }}
            onAddMacro={(macro) =>
              setState((prev) => ({
                ...prev,
                macros: [{ ...macro, id: `mac-${Date.now()}` }, ...prev.macros],
              }))
            }
            onDeleteMacro={(id) =>
              setState((prev) => ({
                ...prev,
                macros: prev.macros.filter((m) => m.id !== id),
              }))
            }
            onAddPhrase={(phrase) =>
              setState((prev) => ({
                ...prev,
                phrases: [{ ...phrase, id: `phr-${Date.now()}` }, ...prev.phrases],
              }))
            }
            onDeletePhrase={(id) =>
              setState((prev) => ({
                ...prev,
                phrases: prev.phrases.filter((p) => p.id !== id),
              }))
            }
            onAddRoutine={(routine) =>
              setState((prev) => ({
                ...prev,
                routines: [{ ...routine, id: `rt-${Date.now()}` }, ...prev.routines],
              }))
            }
            onDeleteRoutine={(id) =>
              setState((prev) => ({
                ...prev,
                routines: prev.routines.filter((r) => r.id !== id),
              }))
            }
            onRunRoutine={handleRunRoutine}
            onAddWhatsAppPin={(item) =>
              setState((prev) => ({
                ...prev,
                whatsappPins: [{ ...item, id: `wp-${Date.now()}` }, ...prev.whatsappPins],
              }))
            }
            onDeleteWhatsAppPin={(id) =>
              setState((prev) => ({
                ...prev,
                whatsappPins: prev.whatsappPins.filter((p) => p.id !== id),
              }))
            }
            onStartTimer={(label, seconds) => {
              setActiveTimer({
                label,
                totalSeconds: seconds,
                remainingSeconds: seconds,
                running: true,
              });
              showFeedback(`${label} iniciado.`, { tag: 'Timer' });
            }}
            onToggleTimerRunning={() =>
              setActiveTimer((curr) => (curr ? { ...curr, running: !curr.running } : null))
            }
            onClearTimer={() => setActiveTimer(null)}
            onStatusFeedback={(m) => showFeedback(m)}
          />
        );
      }
      return (
        <StudioView
          accent={accent}
          translateSeed={translateSeed}
          downloadSeed={downloadSeed}
          cliSeed={cliSeed}
          recording={recording}
          recordingSeconds={recordingSeconds}
          snakeBest={state.snakeBest}
          reflexBestMs={state.reflexBestMs}
          onSnakeBest={(score) =>
            setState((prev) => ({
              ...prev,
              snakeBest: Math.max(prev.snakeBest || 0, score),
            }))
          }
          onReflexBest={(ms) =>
            setState((prev) => ({
              ...prev,
              reflexBestMs: prev.reflexBestMs === null ? ms : Math.min(prev.reflexBestMs, ms),
            }))
          }
          onStartRecording={(opts) => void handleStartRecording(opts)}
          onStopRecording={handleStopRecording}
          onCliStatusChange={setCliStatus}
          onAskAiFromMeeting={(p) => {
            setWindowSection('chat');
            void executePrompt(p);
          }}
          onStatusFeedback={(m) => showFeedback(m, { tag: 'Estúdio' })}
        />
      );
    };

    const CurrentWinIcon = currentWinMeta.icon;

    return (
      <MotionConfig reducedMotion="user">
        <Tooltip.Provider delayDuration={320} skipDelayDuration={0}>
          <div
            style={surfaceVars}
            className="relative flex h-dvh w-full flex-col overflow-hidden surface-bezel ink-1"
          >
            <AnimatePresence>
              {windowSplash && (
                <NovvaSplashLoader
                  accent={accent}
                  mascot={mascot}
                  assistantName={assistantName}
                  caption="Abrindo central de configurações..."
                />
              )}
            </AnimatePresence>

            {/* Minimal Frameless Draggable Titlebar */}
            <header className="novva-drag flex h-10 shrink-0 items-center justify-between border-b border-hairline surface-inset px-3.5">
              <div className="novva-no-drag flex min-w-0 items-center gap-2">
                {nowPlaying ? (
                  <div className="flex min-w-0 items-center gap-2 rounded-full border border-hairline surface-inset py-0.5 pl-1 pr-2">
                    {nowPlaying.coverDataUrl ? (
                      <img
                        src={nowPlaying.coverDataUrl}
                        alt={nowPlaying.album || nowPlaying.title}
                        className="size-5 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                      />
                    ) : (
                      <span
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-full',
                          nowPlaying.source === 'spotify'
                            ? 'bg-[#1DB954]/20 text-[#1DB954]'
                            : cn(accent.bgSoft, accent.text)
                        )}
                      >
                        <Music className="size-2.5" />
                      </span>
                    )}
                    <span className="max-w-[180px] truncate text-[11px] font-medium ink-1">
                      {nowPlaying.title}
                      {nowPlaying.artist ? (
                        <span className="font-normal ink-3"> · {nowPlaying.artist}</span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMediaAction('playpause')}
                      aria-label={nowPlaying.isPlaying ? 'Pausar música' : 'Tocar música'}
                      className="novva-press flex size-5 shrink-0 items-center justify-center rounded-full control-contrast"
                    >
                      {nowPlaying.isPlaying ? (
                        <Pause className="size-2.5 fill-current" />
                      ) : (
                        <Play className="size-2.5 translate-x-[0.5px] fill-current" />
                      )}
                    </button>
                  </div>
                ) : (
                  <span className="flex items-center gap-1.5 font-mono text-[11px] ink-3">
                    <span className={cn('size-1.5 rounded-full', accent.dot)} />
                    <span className="font-display font-bold ink-2">{assistantName}</span>
                    <span className="ink-4">·</span>
                    <span className="capitalize">{dateText}</span>
                  </span>
                )}

                {telemetry && (
                  <button
                    type="button"
                    onClick={() => setWindowSection('system')}
                    className="hidden rounded-full border border-hairline surface-inset px-2 py-0.5 font-mono text-[10px] ink-3 hover:border-hairline-strong hover-ink-1 tabular-nums md:inline-flex"
                  >
                    CPU {telemetry.cpu}% · RAM {telemetry.ramUsedGB}G · Nota{' '}
                    <span className={cn('ml-1 font-bold', accent.text)}>{telemetry.score}</span>
                  </button>
                )}
              </div>

              <div className="novva-no-drag flex items-center gap-1.5">
                <span className="mr-1 font-mono text-[11px] font-semibold ink-2 tabular-nums">
                  {clockText}
                </span>
                <button
                  type="button"
                  onClick={handleReturnToIsland}
                  className={cn(
                    'novva-press focus-ring inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold shadow-xs',
                    accent.border,
                    accent.bgSoft,
                    accent.text
                  )}
                >
                  <Sparkles className="size-3" />
                  Ir para a Ilha
                </button>
                <button
                  type="button"
                  onClick={() =>
                    isDesktop ? desktopBridge.openOnboarding() : setViewMode('onboarding')
                  }
                  aria-label="Permissões de microfone e câmera"
                  className="novva-press focus-ring flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1"
                >
                  <ShieldCheck className="size-3.5" />
                </button>
                {isDesktop && (
                  <div className="ml-1 flex items-center gap-0.5 border-l border-hairline pl-1.5">
                    <button
                      type="button"
                      onClick={() => desktopBridge.windowControl('minimize')}
                      aria-label="Minimizar"
                      className="novva-press flex size-7 items-center justify-center rounded-lg ink-3 hover:bg-white/5 hover-ink-1"
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => desktopBridge.windowControl('maximize')}
                      aria-label="Maximizar"
                      className="novva-press flex size-7 items-center justify-center rounded-lg ink-3 hover:bg-white/5 hover-ink-1"
                    >
                      <Maximize2 className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => desktopBridge.windowControl('close')}
                      aria-label="Fechar janela"
                      className="novva-press flex size-7 items-center justify-center rounded-lg ink-3 hover:bg-rose-500/20 hover:text-rose-400"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </header>

            {/* Floating feedback toast inside Full Window */}
            <div className="pointer-events-none fixed inset-x-0 top-12 z-40 flex justify-center px-3">
              <AnimatePresence>
                {inlineBanner && (
                  <motion.div
                    key={inlineBanner.text}
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-auto flex max-w-lg items-center gap-2 rounded-full border border-hairline-strong surface-raised px-3.5 py-1.5 text-xs shadow-2xl"
                  >
                    <span className={cn('size-2 shrink-0 rounded-full', accent.dot)} />
                    {inlineBanner.tag && (
                      <span className={cn('font-mono text-[10px] font-semibold', accent.text)}>
                        {inlineBanner.tag}
                      </span>
                    )}
                    <span className="truncate font-medium ink-1">{inlineBanner.text}</span>
                    <button
                      type="button"
                      onClick={() => setInlineBanner(null)}
                      aria-label="Fechar aviso"
                      className="ink-3 hover-ink-1"
                    >
                      <X className="size-3" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Reference-style Sidebar + Main Configuration Canvas */}
            <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[232px_minmax(0,1fr)] overflow-hidden">
              <aside className="flex min-h-0 flex-col justify-between border-r border-hairline surface-inset p-3">
                <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
                  {/* Compact Assistant Identity Header */}
                  <button
                    type="button"
                    onClick={() => setWindowSection('personalize')}
                    className="novva-press flex shrink-0 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left hover:bg-white/[0.04]"
                  >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-hairline surface-bezel">
                      <NovvaMascot mood={mood} config={mascot} size={30} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-sm font-extrabold ink-1">
                        {assistantName}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-medium ink-3">
                        <span className={cn('size-1.5 rounded-full', accent.dot)} />
                        <span className="truncate">{MASCOT_MOOD_LABELS[mood]}</span>
                      </div>
                    </div>
                  </button>

                  {/* Search Configuration Input — identical to reference videos */}
                  <div className="focus-within-ring flex shrink-0 items-center gap-2 rounded-xl border border-hairline surface-panel px-2.5 py-1.5">
                    <Search className="size-3.5 shrink-0 ink-4" />
                    <input
                      type="text"
                      aria-label="Buscar configuração"
                      value={settingsSearch}
                      onChange={(e) => setSettingsSearch(e.target.value)}
                      placeholder="Buscar configuração..."
                      className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-45 focus:outline-none"
                    />
                    {settingsSearch && (
                      <button
                        type="button"
                        onClick={() => setSettingsSearch('')}
                        aria-label="Limpar busca"
                        className="ink-4 hover-ink-1"
                      >
                        <X className="size-3" />
                      </button>
                    )}
                  </div>

                  {/* Categorized Navigation */}
                  <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5" aria-label="Navegação de configurações">
                    {renderNavGroup('main')}
                    {renderNavGroup('assistant', 'Assistente')}
                    {renderNavGroup('system', 'Sistema e conexões')}
                    {filteredNav.length === 0 && (
                      <div className="px-2 py-4 text-center text-[11px] ink-4">
                        Nenhuma seção encontrada.
                      </div>
                    )}
                  </nav>
                </div>

                {/* Quiet Footer Tip + Quick Actions */}
                <div className="mt-2 shrink-0 space-y-2 border-t border-hairline pt-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <IconAction
                      size="xs"
                      label="Borrão (Alt+Shift+B)"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, privacyBlur: !prev.settings.privacyBlur },
                        }))
                      }
                      active={state.settings.privacyBlur}
                      accent={accent}
                    >
                      {state.settings.privacyBlur ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </IconAction>
                    <IconAction
                      size="xs"
                      label="Menu radial (Alt+Q)"
                      onClick={() => setRadialOpen(true)}
                      accent={accent}
                    >
                      <Compass className="size-3.5" />
                    </IconAction>
                    <IconAction
                      size="xs"
                      label="Modo Foco (Alt+J)"
                      onClick={() => setHudOpen(true)}
                      accent={accent}
                    >
                      <Maximize2 className="size-3.5" />
                    </IconAction>
                  </div>
                  <div className="px-1 text-[10px] ink-4">
                    Dica: <span className="font-mono ink-3">Alt+Space</span> abre no topo
                  </div>
                </div>
              </aside>

              {/* Main Configuration Stage */}
              <main className="flex min-h-0 min-w-0 flex-col overflow-hidden surface-bezel px-6 pb-3.5 pt-5">
                {windowSection !== 'home' && (
                  <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-hairline surface-panel ink-2">
                        <CurrentWinIcon className={cn('size-5', accent.text)} />
                      </span>
                      <div>
                        <h1 className="font-display text-2xl font-extrabold tracking-tight ink-1">
                          {currentWinMeta.label}
                        </h1>
                        <p className="text-xs ink-3">{currentWinMeta.subtitle}</p>
                      </div>
                    </div>

                    {windowSection !== 'chat' && (
                      <form
                        onSubmit={handlePromptSubmit}
                        className="focus-within-ring flex w-full max-w-sm items-center gap-2 rounded-xl border border-hairline surface-panel py-1 pl-3.5 pr-1.5 shadow-sm"
                      >
                        <input
                          ref={promptInputRef}
                          type="text"
                          aria-label={`Falar ou digitar ao ${assistantName}`}
                          value={prompt}
                          onChange={(e) => setPrompt(e.target.value)}
                          placeholder={`Falar ou digitar ao ${assistantName}...`}
                          className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={toggleVoice}
                          aria-label={listening ? 'Parar escuta' : 'Falar comando'}
                          className={cn(
                            'novva-press flex size-7 shrink-0 items-center justify-center rounded-full shadow-xs',
                            accent.bgSolid
                          )}
                        >
                          {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                        </button>
                        {prompt.trim() && (
                          <button
                            type="submit"
                            aria-label="Executar"
                            className="novva-press flex size-7 shrink-0 items-center justify-center rounded-full control-contrast"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                        )}
                      </form>
                    )}
                  </div>
                )}

                <div className="min-h-0 min-w-0 flex-1">
                  <motion.div
                    key={windowSection}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full min-w-0"
                  >
                    <Suspense fallback={<div className="h-full animate-pulse rounded-2xl surface-panel/40" />}>
                      {renderWindowStage()}
                    </Suspense>
                  </motion.div>
                </div>

                {/* Quiet Status Footer */}
                <footer className="mt-3 flex shrink-0 items-center justify-between gap-3 border-t border-hairline pt-2.5 text-[10px] ink-4">
                  <div className="flex items-center gap-2 font-mono">
                    <button
                      type="button"
                      onClick={() => setWindowSection('brain')}
                      className="inline-flex items-center gap-1.5 rounded-full border border-hairline surface-inset px-2 py-0.5 ink-3 hover:border-hairline-strong hover-ink-1"
                    >
                      <span className={cn('size-1.5 rounded-full', accent.dot)} />
                      {aiLabel}
                    </button>
                    {weather && (
                      <span className="hidden sm:inline">
                        {weather.city} · {weather.tempC}°C
                      </span>
                    )}
                  </div>
                  <div className="hidden font-mono sm:block">
                    Passe o mouse na ilha para widgets · Clique para painel · Alt+Space atalho
                  </div>
                </footer>
              </main>
            </div>

            {/* Full-screen overlays */}
            <Suspense fallback={null}>
              <AnimatePresence>
                {radialOpen && (
                  <RadialMenu
                    accent={accent}
                    clockText={clockText}
                    onSelect={(a) => void handleRadialAction(a)}
                    onClose={() => setRadialOpen(false)}
                  />
                )}
              </AnimatePresence>
              <AnimatePresence>
                {hudOpen && (
                  <FocusHud
                    accent={accent}
                    mood={mood}
                    mascotConfig={mascot}
                    assistantName={assistantName}
                    clockText={clockText}
                    dateText={dateText}
                    telemetry={telemetry}
                    weather={weather}
                    quotes={quotes}
                    tasks={state.tasks}
                    activeTimer={activeTimer}
                    lastReply={lastAssistantReply}
                    listening={listening}
                    micLevel={micLevel}
                    privacyBlur={state.settings.privacyBlur}
                    onToggleVoice={toggleVoice}
                    onSubmitPrompt={(p) => void executePrompt(p)}
                    onClose={() => setHudOpen(false)}
                  />
                )}
              </AnimatePresence>
            </Suspense>
          </div>
        </Tooltip.Provider>
      </MotionConfig>
    );
  }

  /* ==================== MODE 3: REDESIGNED KOBI-STYLE TOP DYNAMIC ISLAND ==================== */
  const shape = bar.shape;
  const isNotchShape = shape === 'notch';
  const isCapsuleShape = shape === 'capsule';
  const expandedWidth = Math.max(480, Math.min(viewportWidth - 32, bar.expandedWidth));

  // Real DOM-measured collapsed width (measured via ResizeObserver inside CollapsedPillContent)
  const fallbackPillWidth = Math.max(160, Math.min(viewportWidth - 36, bar.collapsedWidth));
  const collapsedWidth =
    listening && !expanded
      ? Math.max(320, Math.min(viewportWidth - 36, 400))
      : bar.pillAutoWidth !== false
        ? Math.max(116, Math.min(viewportWidth - 32, Math.min(920, measuredPillWidth ?? fallbackPillWidth)))
        : fallbackPillWidth;

  // Smart Hover Preview width: auto-fits enfileirados (single horizontal row) or honors configured width in grid mode
  const enabledHoverWidgets = (bar.hoverWidgets || []).filter((w) => w.enabled);
  const isHoverRowLayout = (bar.hoverPreviewLayout || 'row') === 'row';
  const idealRowWidth =
    enabledHoverWidgets.length === 0
      ? 420
      : enabledHoverWidgets.reduce((acc, w) => acc + (w.size === 'wide' ? 248 : 176), 0) +
        Math.max(0, enabledHoverWidgets.length - 1) * 8 +
        32;

  const previewWidth = isHoverRowLayout
    ? Math.max(
        420,
        Math.min(viewportWidth - 28, Math.min(Math.max(bar.hoverPreviewWidth || 740, 880), idealRowWidth))
      )
    : Math.max(440, Math.min(viewportWidth - 32, bar.hoverPreviewWidth || 740));

  const showHoverPreview = hoverPreviewOpen && !expanded && !listening;
  const activeShellWidth = expanded
    ? expandedWidth
    : showHoverPreview
      ? previewWidth
      : collapsedWidth;

  const collapsedRadius = Math.min(bar.borderRadius, 20);
  const islandCollapsedRadius = Math.min(Math.max(bar.borderRadius - 8, 12), 16);
  const capsuleExpandedRadius = Math.min(bar.borderRadius + 8, 32);
  const isOpenSurface = expanded || showHoverPreview;

  const shellRadius = isNotchShape
    ? isOpenSurface
      ? `0px 0px ${bar.borderRadius}px ${bar.borderRadius}px`
      : `0px 0px ${collapsedRadius}px ${collapsedRadius}px`
    : isCapsuleShape
      ? isOpenSurface
        ? `${capsuleExpandedRadius}px`
        : '999px'
      : isOpenSurface
        ? `${bar.borderRadius}px`
        : `${islandCollapsedRadius}px`;

  const topPadding = isNotchShape
    ? bar.topOffset
    : isCapsuleShape
      ? Math.max(bar.topOffset, 12)
      : Math.max(bar.topOffset, 8);
  const pillGlow = bar.pillGlowIntensity ?? 0;

  const alignClass =
    bar.position === 'top-left'
      ? 'items-start pl-2'
      : bar.position === 'top-right'
        ? 'items-end pr-2'
        : 'items-center';

  return (
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={320} skipDelayDuration={0}>
        <div
          style={surfaceVars}
          className={cn(
            'relative flex h-dvh w-full flex-col',
            alignClass,
            isDesktop ? 'bg-transparent' : bar.surface === 'light' ? 'bg-[#e5e7eb]' : 'bg-[#080912]'
          )}
        >
          {/* Click-outside backdrop in browser preview */}
          {!isDesktop && (expanded || showHoverPreview) && !hudOpen && !radialOpen && (
            <div
              className="fixed inset-0 z-10"
              onClick={() => {
                setExpanded(false);
                setHoverPreviewOpen(false);
              }}
              aria-hidden="true"
            />
          )}

          {/* Top-docked Dynamic Island Shell (hover = widgets preview, click = full panel) */}
          <div
            style={{ paddingTop: topPadding }}
            className="relative z-20 flex flex-col items-center"
            onMouseEnter={handleShellMouseEnter}
            onMouseLeave={handleShellMouseLeave}
            onDragOver={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) {
                e.preventDefault();
                desktopBridge.setInteractive(true);
              }
            }}
            onDrop={(e) => {
              if (e.dataTransfer?.files?.length) {
                e.preventDefault();
                void handleAddTrayFiles(e.dataTransfer.files);
              }
            }}
          >
            <motion.div
              initial={false}
              animate={{ width: activeShellWidth }}
              transition={SHELL_SPRING}
              className="relative"
            >
              {/* Floating Notification Pill overlaid directly on top of the Dynamic Island */}
              <div className="pointer-events-none absolute inset-x-0 top-1.5 z-30 flex justify-center px-2">
                <AnimatePresence>
                  {inlineBanner && (
                    <motion.div
                      key={inlineBanner.text}
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      role="status"
                      aria-live="polite"
                      className="pointer-events-auto flex max-w-[min(92vw,520px)] items-center gap-2 rounded-full border border-hairline-strong surface-raised px-3.5 py-1 text-xs shadow-2xl"
                    >
                      <span className={cn('size-1.5 shrink-0 rounded-full', accent.dot)} />
                      {inlineBanner.tag && (
                        <span className={cn('shrink-0 font-mono text-[10px] font-semibold', accent.text)}>
                          {inlineBanner.tag}
                        </span>
                      )}
                      <span className="truncate font-medium ink-1">{inlineBanner.text}</span>
                      {inlineBanner.downloadUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const url = inlineBanner.downloadUrl!;
                            setDownloadSeed(url);
                            setActiveSection('studio');
                            setExpanded(true);
                            setInlineBanner(null);
                          }}
                          className={cn('shrink-0 text-[11px] font-bold', accent.text)}
                        >
                          Baixar
                        </button>
                      )}
                      {inlineBanner.canOpenChat && expanded && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSection('chat');
                            setInlineBanner(null);
                          }}
                          className={cn('shrink-0 text-[11px] font-semibold', accent.text)}
                        >
                          Abrir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setInlineBanner(null)}
                        aria-label="Fechar notificação"
                        className="shrink-0 ink-3 hover-ink-1"
                      >
                        <X className="size-3" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <section
                style={{
                  borderRadius: shellRadius,
                  opacity: bar.opacity / 100,
                  borderColor:
                    listening && !expanded
                      ? accent.hex
                      : isCapsuleShape
                        ? `color-mix(in srgb, ${accent.hex} ${isOpenSurface ? 30 : 42}%, rgba(255,255,255,0.16))`
                        : undefined,
                  boxShadow:
                    listening && !expanded
                      ? `0 10px 28px rgba(0, 0, 0, 0.62), 0 0 18px color-mix(in srgb, ${accent.hex} 42%, transparent)`
                      : isOpenSurface
                        ? '0 16px 38px rgba(0, 0, 0, 0.62)'
                        : pillGlow > 0
                          ? `0 8px 22px rgba(0, 0, 0, 0.52), 0 0 14px color-mix(in srgb, ${accent.hex} ${pillGlow}%, transparent)`
                          : '0 8px 22px rgba(0, 0, 0, 0.55)',
                  transition: 'border-radius 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                aria-label={assistantName}
                className={cn(
                  'w-full overflow-hidden border border-hairline-strong surface-bezel [contain:layout_style_paint]',
                  isNotchShape && bar.topOffset === 0 && 'border-t-0',
                  !isDesktop && bar.surface === 'glass' && 'backdrop-blur-md'
                )}
              >
                {/* COMPACT PILL ROW (100% customizable widgets & live voice bar) */}
                {!expanded && (
                  <CollapsedPillContent
                    bar={bar}
                    accent={accent}
                    mascot={mascot}
                    mood={mood}
                    assistantName={assistantName}
                    clockText={clockText}
                    clockWithSecondsText={clockWithSecondsText}
                    dateShortText={dateText}
                    telemetry={telemetry}
                    weather={weather}
                    quotes={quotes}
                    nowPlaying={nowPlaying}
                    openTasksCount={openTasksCount}
                    recording={recording}
                    recordingSeconds={recordingSeconds}
                    activeTimer={activeTimer}
                    cliStatus={cliStatus}
                    upcomingMeeting={upcomingMeeting}
                    listening={listening}
                    liveTranscript={prompt}
                    micLevel={micLevel}
                    onMeasuredWidth={setMeasuredPillWidth}
                    onExpand={() => {
                      setHoverPreviewOpen(false);
                      setExpanded(true);
                    }}
                    onOpenSection={(tab) => {
                      setHoverPreviewOpen(false);
                      setActiveSection(tab);
                      setExpanded(true);
                    }}
                    onJoinMeeting={(url) => void desktopBridge.openTarget(url)}
                    onToggleVoice={toggleVoice}
                    onStopRecording={handleStopRecording}
                    onMediaAction={(action) => handleMediaAction(action)}
                  />
                )}

                {/* CUSTOMIZABLE HOVER WIDGETS PREVIEW (GPU-composited reveal, unmounts cleanly on exit) */}
                <AnimatePresence initial={false}>
                  {showHoverPreview && (
                    <motion.div
                      key="hover-widgets-preview"
                      initial={{ opacity: 0, y: -6, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.985 }}
                      transition={PANEL_REVEAL_TRANSITION}
                      style={{ transformOrigin: 'top center', willChange: 'transform, opacity' }}
                      className="overflow-hidden"
                    >
                      <HoverWidgetsPreview
                        bar={bar}
                        accent={accent}
                        mascot={mascot}
                        mood={mood}
                        assistantName={assistantName}
                        clockText={clockText}
                        dateText={dateText}
                        telemetry={telemetry}
                        weather={weather}
                        quotes={quotes}
                        nowPlaying={nowPlaying}
                        tasks={state.tasks}
                        activeTimer={activeTimer}
                        listening={listening}
                        privacyBlur={state.settings.privacyBlur}
                        onMediaAction={(action) => handleMediaAction(action)}
                        onToggleTask={handleToggleTask}
                        onStartPomodoro={() => {
                          setActiveTimer({
                            label: 'Foco 25m',
                            totalSeconds: 1500,
                            remainingSeconds: 1500,
                            running: true,
                          });
                          showFeedback('Foco 25m iniciado.', { tag: 'Timer' });
                        }}
                        onToggleVoice={toggleVoice}
                        onLaunchApp={async (appId) => {
                          const res = await desktopBridge.openTarget(appId);
                          showFeedback(res.message);
                        }}
                        onOpenPanel={(tab) => {
                          setHoverPreviewOpen(false);
                          if (tab) setActiveSection(tab);
                          setExpanded(true);
                        }}
                        onOpenSettingsWindow={(sec) => handleOpenFullWindow(sec || 'notch')}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* EXPANDED 2-ZONE NOTCH BODY (Unmounts completely when collapsed for 60-120fps & WCAG focus integrity!) */}
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div
                      key="expanded-panel-body"
                      initial={{ opacity: 0, y: -8, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.985 }}
                      transition={PANEL_REVEAL_TRANSITION}
                      style={{ transformOrigin: 'top center', willChange: 'transform, opacity' }}
                      className="overflow-hidden"
                    >
                      <div
                        style={{ width: expandedWidth, height: 496 }}
                        className="grid grid-cols-[168px_minmax(0,1fr)] gap-0"
                      >
                        {/* LEFT REFERENCE-STYLE SIDEBAR INSIDE NOTCH */}
                        <aside className="flex min-h-0 flex-col justify-between border-r border-hairline surface-inset p-2.5">
                          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                            {/* Living Mascot + Name + Real Mood Status + XP Level */}
                            <button
                              type="button"
                              onClick={() => setExpanded(false)}
                              aria-label={`Recolher ${assistantName}`}
                              className="flex w-full shrink-0 items-center gap-2 rounded-xl p-1 text-left hover:bg-white/5"
                            >
                              <NovvaMascot mood={mood} config={mascot} size={32} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-display text-xs font-extrabold ink-1">
                                  {assistantName}
                                </div>
                                <div className="flex items-center gap-1 text-[10px] ink-3">
                                  <span className={cn('size-1.5 rounded-full', accent.dot)} />
                                  <span className="truncate">{MASCOT_MOOD_LABELS[mood]}</span>
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5">
                                  <span className="font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                                    Nv {level}
                                  </span>
                                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-track">
                                    <div
                                      className="h-full rounded-full bg-amber-400"
                                      style={{ width: `${Math.max(8, levelPct)}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            </button>

                            {/* Complete Reference Tab List */}
                            <nav className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5" aria-label="Seções do Novva">
                              {SIDEBAR_ITEMS.map((item) => {
                                const Icon = item.icon;
                                const active = activeSection === item.id;
                                const doneHabits = state.habits.filter((h) => h.current >= h.target).length;
                                const badge =
                                  item.id === 'tasks' && openTasksCount > 0
                                    ? String(openTasksCount)
                                    : item.id === 'reminders' && activeRemindersCount > 0
                                      ? String(activeRemindersCount)
                                      : item.id === 'habits' && state.habits.length > 0
                                        ? `${doneHabits}/${state.habits.length}`
                                        : item.id === 'timers' && activeTimer
                                          ? '1'
                                          : null;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    aria-current={active ? 'page' : undefined}
                                    onClick={() => setActiveSection(item.id)}
                                    className={cn(
                                      'novva-press flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold transition-colors',
                                      active
                                        ? cn(accent.bgSoft, accent.text)
                                        : 'ink-2 hover:bg-white/[0.05] hover-ink-1'
                                    )}
                                  >
                                    <Icon className="size-3.5 shrink-0 opacity-85" />
                                    <span className="flex-1 truncate">{item.label}</span>
                                    {badge !== null && (
                                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold ink-2 tabular-nums">
                                        {badge}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </nav>
                          </div>

                          {/* Bottom Configurações Button (Opens Full Window) + Quick Controls */}
                          <div className="mt-1.5 shrink-0 space-y-1.5 border-t border-hairline pt-2">
                            <button
                              type="button"
                              onClick={() => handleOpenFullWindow('home')}
                              className="novva-press flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold ink-2 hover:bg-white/[0.05] hover-ink-1"
                            >
                              <Settings className="size-3.5 shrink-0 opacity-85" />
                              <span className="flex-1 truncate">Configurações</span>
                              <AppWindow className="size-3 shrink-0 ink-4" />
                            </button>
                            <div className="flex items-center justify-between gap-1">
                              <IconAction
                                size="xs"
                                label="Borrão (Alt+Shift+B)"
                                onClick={() =>
                                  setState((prev) => ({
                                    ...prev,
                                    settings: {
                                      ...prev.settings,
                                      privacyBlur: !prev.settings.privacyBlur,
                                    },
                                  }))
                                }
                                active={state.settings.privacyBlur}
                                accent={accent}
                              >
                                {state.settings.privacyBlur ? (
                                  <EyeOff className="size-3" />
                                ) : (
                                  <Eye className="size-3" />
                                )}
                              </IconAction>
                              <IconAction
                                size="xs"
                                label="Menu radial (Alt+Q)"
                                onClick={() => setRadialOpen(true)}
                                accent={accent}
                              >
                                <Compass className="size-3" />
                              </IconAction>
                              <IconAction
                                size="xs"
                                label="Modo foco (Alt+J)"
                                onClick={() => setHudOpen(true)}
                                accent={accent}
                              >
                                <Maximize2 className="size-3" />
                              </IconAction>
                              <IconAction
                                size="xs"
                                label="Recolher ilha"
                                onClick={() => setExpanded(false)}
                                accent={accent}
                              >
                                <ChevronUp className="size-3" />
                              </IconAction>
                            </div>
                          </div>
                        </aside>

                        {/* RIGHT MAIN CONTENT STAGE */}
                        <div className="flex min-h-0 min-w-0 flex-col p-3.5">
                          <div className="min-h-0 flex-1">
                            <motion.div
                              key={activeSection}
                              initial={{ opacity: 0, y: 5 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                              className="h-full"
                            >
                              <Suspense fallback={<div className="h-full animate-pulse rounded-2xl surface-panel/40" />}>
                                {renderActiveStage()}
                              </Suspense>
                            </motion.div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            </motion.div>

            {/* Claude Code / Codex / Gemini CLI Approval Pop-up right under the Collapsed Island */}
            <AnimatePresence>
              {pendingCliApproval && (
                <motion.div
                  key="cli-approval-popup"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={PANEL_REVEAL_TRANSITION}
                  role="dialog"
                  aria-label="Aprovar envio para agente de código"
                  className="mt-2.5 w-[min(92vw,440px)] rounded-2xl border border-hairline-strong surface-bezel p-3.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cn('size-2 rounded-full', accent.dot)} />
                      <span className="font-display text-xs font-bold ink-1">
                        Aprovar envio para{' '}
                        {pendingCliApproval.cli === 'claude'
                          ? 'Claude Code'
                          : pendingCliApproval.cli === 'codex'
                            ? 'Codex'
                            : 'Gemini CLI'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingCliApproval(null)}
                      aria-label="Cancelar envio"
                      className="rounded-lg p-1 ink-3 hover:bg-white/5 hover-ink-1"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>

                  <div className="mt-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11px] font-medium ink-3">Sessão / contexto</span>
                        <input
                          type="text"
                          value={pendingCliApproval.sessionNote}
                          onChange={(e) =>
                            setPendingCliApproval((curr) =>
                              curr ? { ...curr, sessionNote: e.target.value } : null
                            )
                          }
                          placeholder="Ex: última sessão, refactor..."
                          className="mt-1 w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-medium ink-3">Arquivo em trabalho</span>
                        <input
                          type="text"
                          value={pendingCliApproval.targetFile}
                          onChange={(e) =>
                            setPendingCliApproval((curr) =>
                              curr ? { ...curr, targetFile: e.target.value } : null
                            )
                          }
                          placeholder="Ex: src/App.tsx"
                          className="mt-1 w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="flex items-end gap-1.5">
                      <label className="min-w-0 flex-1">
                        <span className="text-[11px] font-medium ink-3">Pasta do projeto</span>
                        <input
                          type="text"
                          value={pendingCliApproval.cwd}
                          onChange={(e) =>
                            setPendingCliApproval((curr) =>
                              curr ? { ...curr, cwd: e.target.value } : null
                            )
                          }
                          placeholder="Pasta atual ou selecione..."
                          className="mt-1 w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 font-mono text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          const picked = await desktopBridge.pickFolder();
                          if (picked) {
                            setPendingCliApproval((curr) => (curr ? { ...curr, cwd: picked } : null));
                          }
                        }}
                        className="novva-press rounded-xl border border-hairline surface-panel px-2.5 py-1.5 text-xs font-medium ink-2 hover:border-hairline-strong hover-ink-1"
                      >
                        Pasta
                      </button>
                    </div>

                    <label className="block">
                      <span className="text-[11px] font-medium ink-3">Mensagem para enviar</span>
                      <textarea
                        rows={2}
                        value={pendingCliApproval.prompt}
                        onChange={(e) =>
                          setPendingCliApproval((curr) =>
                            curr ? { ...curr, prompt: e.target.value } : null
                          )
                        }
                        placeholder="Descreva a instrução..."
                        className="mt-1 w-full resize-none rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingCliApproval(null)}
                      className="novva-press rounded-xl border border-hairline surface-inset px-3 py-1.5 text-xs font-semibold ink-2 hover:border-hairline-strong hover-ink-1"
                    >
                      Recusar
                    </button>
                    <button
                      type="button"
                      disabled={!pendingCliApproval.prompt.trim()}
                      onClick={() => void handleApproveCliDispatch()}
                      className={cn(
                        'novva-press rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-40',
                        accent.bgSolid
                      )}
                    >
                      Aprovar e enviar
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Quick AI Context floating micro-card (Alt+A) */}
            <Suspense fallback={null}>
              <AnimatePresence>
                {quickContext && (
                  <div className="mt-2.5 flex justify-center">
                    <QuickContextBar
                      accent={accent}
                      context={quickContext}
                      onRunAction={(p, atts) => {
                        setActiveSection('chat');
                        setExpanded(true);
                        void executePrompt(p, atts);
                      }}
                      onClose={() => setQuickContext(null)}
                    />
                  </div>
                )}
              </AnimatePresence>
            </Suspense>
          </div>

          {/* Quiet shortcut hint in browser preview only */}
          {!isDesktop && (
            <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-10 -translate-x-1/2 font-mono text-[11px] ink-4">
              Alt+Space barra · Alt+Q radial · Alt+J foco · Alt+Shift+B borrão
            </div>
          )}

          {/* Reminder Alert */}
          <AnimatePresence>
            {firingReminder &&
              (firingReminder.fullscreen ? (
                <ReminderAlert
                  key={firingReminder.id}
                  reminder={firingReminder}
                  accent={accent}
                  onDismiss={(id) => {
                    stopReminderAlarm();
                    setState((prev) => ({
                      ...prev,
                      reminders: prev.reminders.map((r) =>
                        r.id === id ? { ...r, done: true } : r
                      ),
                    }));
                    setFiringReminder(null);
                    awardXp(5);
                  }}
                  onSnooze={(id, mins) => {
                    stopReminderAlarm();
                    setState((prev) => ({
                      ...prev,
                      reminders: prev.reminders.map((r) =>
                        r.id === id ? { ...r, triggerAt: Date.now() + mins * 60_000 } : r
                      ),
                    }));
                    setFiringReminder(null);
                    showFeedback(`Adiado +${mins} min.`, { tag: 'Lembrete' });
                  }}
                />
              ) : (
                <div
                  key={firingReminder.id}
                  className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3"
                >
                  <ReminderAlert
                    reminder={firingReminder}
                    accent={accent}
                    onDismiss={(id) => {
                      stopReminderAlarm();
                      setState((prev) => ({
                        ...prev,
                        reminders: prev.reminders.map((r) =>
                          r.id === id ? { ...r, done: true } : r
                        ),
                      }));
                      setFiringReminder(null);
                      awardXp(5);
                    }}
                    onSnooze={(id, mins) => {
                      stopReminderAlarm();
                      setState((prev) => ({
                        ...prev,
                        reminders: prev.reminders.map((r) =>
                          r.id === id ? { ...r, triggerAt: Date.now() + mins * 60_000 } : r
                        ),
                      }));
                      setFiringReminder(null);
                      showFeedback(`Adiado +${mins} min.`, { tag: 'Lembrete' });
                    }}
                  />
                </div>
              ))}
          </AnimatePresence>

          {/* Full-screen overlays */}
          <Suspense fallback={null}>
            <AnimatePresence>
              {radialOpen && (
                <RadialMenu
                  accent={accent}
                  clockText={clockText}
                  onSelect={(a) => void handleRadialAction(a)}
                  onClose={() => setRadialOpen(false)}
                />
              )}
            </AnimatePresence>

            <AnimatePresence>
              {hudOpen && (
                <FocusHud
                  accent={accent}
                  mood={mood}
                  mascotConfig={mascot}
                  assistantName={assistantName}
                  clockText={clockText}
                  dateText={dateText}
                  telemetry={telemetry}
                  weather={weather}
                  quotes={quotes}
                  tasks={state.tasks}
                  activeTimer={activeTimer}
                  lastReply={lastAssistantReply}
                  listening={listening}
                  micLevel={micLevel}
                  privacyBlur={state.settings.privacyBlur}
                  onToggleVoice={toggleVoice}
                  onSubmitPrompt={(p) => void executePrompt(p)}
                  onClose={() => setHudOpen(false)}
                />
              )}
            </AnimatePresence>
          </Suspense>
        </div>
      </Tooltip.Provider>
    </MotionConfig>
  );
}

export default App;
