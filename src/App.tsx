import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  AppWindow,
  ArrowUp,
  CalendarCheck2,
  ChevronUp,
  Compass,
  Cpu,
  Eye,
  EyeOff,
  Home,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minus,
  Music,
  Palette,
  Pause,
  Play,
  Settings,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { getSurfaceCssVars, resolveAccentTokens } from '@/lib/accent';
import {
  DEFAULT_BAR_CONFIG,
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
  NovvaPersistedState,
  NowPlayingSnapshot,
  PillWidgetId,
  QuickContextPayload,
  QuotesSnapshot,
  ReminderItem,
  TabId,
  TelemetrySnapshot,
  TrayFileItem,
  UpdateState,
  WeatherSnapshot,
  WhatsAppDraft,
} from '@/types/novva';

type SectionId = TabId | 'customize' | 'settings';

const SIDEBAR_ITEMS: Array<{
  id: SectionId;
  label: string;
  subtitle: string;
  icon: typeof Home;
}> = [
  { id: 'now', label: 'Agora', subtitle: 'Resumo do dia, mídia e atalhos', icon: Home },
  { id: 'chat', label: 'Conversa', subtitle: 'IA conectada + mapa de memórias', icon: MessageSquare },
  { id: 'workspace', label: 'Espaço', subtitle: 'Agenda, lembretes, rotinas e WhatsApp', icon: CalendarCheck2 },
  { id: 'system', label: 'Sistema', subtitle: 'Saúde do PC, Pro Max e áudio por app', icon: Cpu },
  { id: 'studio', label: 'Estúdio', subtitle: 'Agentes CLI, mídia, tradutor e pausa', icon: Wrench },
  { id: 'customize', label: 'Meu Novva', subtitle: 'Mascote vivo e controle total da barra', icon: Palette },
  { id: 'settings', label: 'Ajustes', subtitle: 'Voz, provedor de IA, integrações e update', icon: Settings },
];

const SHELL_SPRING = {
  type: 'spring' as const,
  stiffness: 310,
  damping: 30,
  mass: 0.85,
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
  if (
    t === 'now' ||
    t === 'chat' ||
    t === 'workspace' ||
    t === 'system' ||
    t === 'studio' ||
    t === 'customize' ||
    t === 'settings'
  ) {
    return t;
  }
  return 'now';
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

  const mergedBar = {
    ...DEFAULT_BAR_CONFIG,
    ...(savedBar || {}),
    shape: savedBar?.shape ?? saved.settings?.barShape ?? DEFAULT_BAR_CONFIG.shape,
    pillWidgets,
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

  const [expanded, setExpanded] = useState(!isDesktop);
  const [activeSection, setActiveSection] = useState<SectionId>(getInitialSection);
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
      if (
        tab === 'now' ||
        tab === 'chat' ||
        tab === 'workspace' ||
        tab === 'system' ||
        tab === 'studio' ||
        tab === 'customize' ||
        tab === 'settings'
      ) {
        setActiveSection(tab);
      }
    });
  }, []);

  // Persist state locally
  useEffect(() => {
    if (!hydrated) return;
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    void desktopBridge.writeStore(state);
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
    if (expanded || firingReminder || quickContext) {
      desktopBridge.setInteractive(true);
      desktopBridge.focusWindow();
    } else if (!radialOpen && !hudOpen) {
      desktopBridge.setInteractive(false);
    }
  }, [isDesktop, viewMode, expanded, firingReminder, quickContext, radialOpen, hudOpen]);

  useEffect(() => {
    if (!isDesktop || viewMode !== 'bar') return;
    const fullscreenNeeded = radialOpen || hudOpen || Boolean(firingReminder?.fullscreen);
    desktopBridge.setOverlayMode(fullscreenNeeded ? 'fullscreen' : 'bar');
    if (fullscreenNeeded) desktopBridge.setInteractive(true);
  }, [isDesktop, viewMode, radialOpen, hudOpen, firingReminder]);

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
    const isLight = viewMode === 'bar' && !expanded && !hudOpen;
    const includeGpu = Boolean(bar.pillWidgets?.includes('gpu'));
    const snap = await desktopBridge.getTelemetry({ light: isLight, includeGpu });
    setTelemetry(snap);
    setCpuHistory((prev) => [...prev.slice(1), snap.cpu]);
    setRamHistory((prev) => [...prev.slice(1), snap.ramPercent]);
  }, [bar.pillWidgets, expanded, hudOpen, viewMode]);

  useEffect(() => {
    if (viewMode === 'onboarding' || viewMode === 'widget') return;
    void refreshTelemetry();
    const id = window.setInterval(() => {
      if (!document.hidden) void refreshTelemetry();
    }, 2600);
    return () => window.clearInterval(id);
  }, [refreshTelemetry, viewMode]);

  // Smart Now Playing (Spotify / Windows SMTC) polling
  const needsMediaPoll =
    viewMode === 'window' ||
    viewMode === 'widget' ||
    expanded ||
    Boolean(bar.pillWidgets?.includes('media')) ||
    Boolean(bar.pillWidgets?.includes('mediaControls'));

  const refreshNowPlaying = useCallback(async () => {
    const snap = await desktopBridge.getNowPlaying();
    setNowPlaying(snap);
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

  // Tasks & Todoist
  const handleAddTask = useCallback(
    (title: string, time?: string) => {
      const clean = title.trim();
      if (!clean) return;
      setState((prev) => ({
        ...prev,
        tasks: [
          {
            id: `task-${Date.now()}`,
            title: clean,
            time,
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
        setCliSeed({
          cli: result.effects.runCli.cli,
          prompt: result.effects.runCli.prompt,
          nonce: Date.now(),
        });
      }

      if (result.playAudioDataUrl) {
        playAudioDataUrl(result.playAudioDataUrl);
      }

      if (result.effects?.openHud) {
        setHudOpen(true);
      } else if (result.effects?.openSettings) {
        setActiveSection('settings');
      } else if (result.effects?.openTab) {
        setActiveSection(result.effects.openTab);
      } else if (result.whatsappDraft) {
        setActiveSection('chat');
      } else if (activeSection !== 'chat' && !hudOpen) {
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
          piperEnabled: state.settings.piperEnabled,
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
      state.settings,
      state.tasks,
      state.webhooks,
      telemetry,
      weather,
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
        setExpanded(true);
        setActiveSection('settings');
      } else if (action === 'window-blur' && viewMode === 'bar') {
        if (!hudOpen && !radialOpen && !document.querySelector('[role="alertdialog"]')) {
          setExpanded(false);
          desktopBridge.setInteractive(false);
        }
      } else if (action === 'open-translate') {
        setExpanded(true);
        setActiveSection('studio');
        void desktopBridge.getClipboard().then((clip) => {
          if (clip.trim()) setTranslateSeed(clip.trim());
        });
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && viewMode === 'bar' && expanded && !hudOpen && !radialOpen) {
        setExpanded(false);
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
      await desktopBridge.openTarget(`https://wa.me/?text=${encodeURIComponent(draft.message)}`);
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.id === messageId && m.whatsappDraft
            ? { ...m, whatsappDraft: { ...m.whatsappDraft, sent: true } }
            : m
        ),
      }));
      showFeedback(`WhatsApp aberto para ${draft.recipient}.`, { tag: 'WhatsApp' });
    },
    [showFeedback]
  );

  const handleOpenFullWindow = () => {
    if (isDesktop) {
      setExpanded(false);
      desktopBridge.openAppWindow(activeSection);
    } else {
      setWindowSplash(true);
      setViewMode('window');
    }
  };

  const handleReturnToIsland = () => {
    if (isDesktop) {
      desktopBridge.windowControl('to-island');
    } else {
      setViewMode('bar');
      setExpanded(true);
    }
  };

  // Hover-to-open handlers (bar mode)
  const handleShellMouseEnter = () => {
    desktopBridge.setInteractive(true);
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (state.settings.hoverToOpen && !expanded) {
      hoverOpenTimerRef.current = window.setTimeout(() => setExpanded(true), 180);
    }
  };

  const handleShellMouseLeave = () => {
    if (hoverOpenTimerRef.current) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    const hasModal = Boolean(document.querySelector('[role="alertdialog"]'));
    if (state.settings.hoverToOpen && expanded && !radialOpen && !hudOpen && !hasModal) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
        hoverCloseTimerRef.current = window.setTimeout(() => {
          setExpanded(false);
          desktopBridge.setInteractive(false);
        }, 420);
        return;
      }
    }
    if (!radialOpen && !hudOpen && !hasModal) {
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

  const currentMeta =
    SIDEBAR_ITEMS.find((i) => i.id === activeSection) || SIDEBAR_ITEMS[0];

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
          clockText={clockText}
          dateText={dateText}
          telemetry={telemetry}
          weather={weather}
          quotes={quotes}
          nowPlaying={nowPlaying}
          tasks={state.tasks}
          habits={state.habits}
          activeTimer={activeTimer}
          privacyBlur={state.settings.privacyBlur}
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
          onDeleteMemory={(id) =>
            setState((prev) => ({
              ...prev,
              memories: prev.memories.filter((m) => m.id !== id),
            }))
          }
          onAddMemoryPrompt={() => {
            setPrompt('Lembra que ');
            promptInputRef.current?.focus();
          }}
          onClearChat={() => setState((prev) => ({ ...prev, messages: [] }))}
        />
      );
    }
    if (activeSection === 'system') {
      return (
        <SystemView
          accent={accent}
          telemetry={telemetry}
          cpuHistory={cpuHistory}
          ramHistory={ramHistory}
          gameModeActive={state.settings.gameModeActive}
          onToggleGameMode={(active) => void handleToggleGameMode(active)}
          onRefresh={() => void refreshTelemetry()}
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

  /* ==================== MODE 2: KOBI-INSPIRED FULL DESKTOP WINDOW ==================== */
  if (viewMode === 'window') {
    const aiLabel =
      state.settings.ai.provider === 'local-rules'
        ? 'Offline'
        : state.settings.ai.provider === 'ollama'
          ? `Ollama · ${state.settings.ai.ollamaModel || 'local'}`
          : state.settings.ai.provider === 'nvidia'
            ? 'NVIDIA NIM'
            : state.settings.ai.provider === 'gemini'
              ? 'Gemini'
              : 'OpenAI';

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
                  caption="Abrindo espaço de trabalho..."
                />
              )}
            </AnimatePresence>

            {/* Minimal Kobi Frameless Draggable Titlebar */}
            <header className="novva-drag flex h-10 shrink-0 items-center justify-between border-b border-hairline bg-[#06060b] px-3.5">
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
                    onClick={() => setActiveSection('system')}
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

            {/* Spacious Kobi Night-Desk Body */}
            <div className="grid min-h-0 flex-1 grid-cols-[238px_1fr]">
              {/* Kobi Signature Left Sidebar */}
              <aside className="flex min-h-0 flex-col justify-between border-r border-hairline bg-[#080911] p-3.5">
                <div className="min-h-0 space-y-3.5 overflow-y-auto pr-0.5">
                  {/* Hero Living Mascot Card with subtle ambient glow */}
                  <button
                    type="button"
                    onClick={() => setActiveSection('customize')}
                    className="bento-card novva-press focus-ring group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border border-hairline p-3 text-left hover:border-hairline-strong"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full opacity-20 blur-2xl"
                      style={{ backgroundColor: accent.hex }}
                    />
                    <div className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl border border-hairline bg-[#050508]">
                      <NovvaMascot mood={mood} config={mascot} size={40} />
                    </div>
                    <div className="relative min-w-0 flex-1">
                      <div className="truncate font-display text-sm font-extrabold ink-1">
                        {assistantName}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium ink-3">
                        <span className={cn('size-1.5 rounded-full', accent.dot)} />
                        <span className="truncate">{MASCOT_MOOD_LABELS[mood]}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className={cn('font-mono text-[10px] font-bold tabular-nums', accent.text)}>
                          Nv {level}
                        </span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-track">
                          <div
                            className={cn('h-full rounded-full transition-[width] duration-300', accent.dot)}
                            style={{ width: `${levelPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </button>

                  {/* Kobi Vertical Pill Navigation */}
                  <nav className="space-y-1" aria-label="Navegação principal">
                    {SIDEBAR_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = activeSection === item.id;
                      const badge =
                        item.id === 'workspace' && openTasksCount + activeRemindersCount > 0
                          ? String(openTasksCount + activeRemindersCount)
                          : item.id === 'system' && telemetry
                            ? `${telemetry.cpu}%`
                            : null;
                      const showLiveMusicDot = item.id === 'now' && nowPlaying?.isPlaying;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveSection(item.id)}
                          className={cn(
                            'novva-press focus-ring relative flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors',
                            active
                              ? cn(accent.border, accent.bgSoft, accent.text)
                              : 'border-transparent ink-2 hover:bg-white/[0.04] hover-ink-1'
                          )}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="flex-1 truncate">{item.label}</span>
                          {showLiveMusicDot && (
                            <span
                              title={`Tocando: ${nowPlaying?.title}`}
                              className="size-1.5 shrink-0 animate-pulse rounded-full bg-[#1DB954]"
                            />
                          )}
                          {badge !== null && (
                            <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold ink-2 tabular-nums">
                              {badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </div>

                {/* Kobi-inspired Mini Style Switcher + Quick Controls */}
                <div className="mt-3 shrink-0 space-y-2.5 border-t border-hairline pt-3">
                  <div className="rounded-2xl border border-hairline surface-inset p-2">
                    <div className="mb-1.5 flex items-center justify-between px-0.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">
                        Visual da tela Agora
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'classic' as const, label: 'Clássico' },
                          { id: 'columns' as const, label: 'Colunas' },
                        ]
                      ).map((opt) => {
                        const on = bar.layout === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setState((prev) => ({
                                ...prev,
                                settings: {
                                  ...prev.settings,
                                  bar: { ...prev.settings.bar, layout: opt.id },
                                },
                              }));
                              setActiveSection('now');
                            }}
                            className={cn(
                              'novva-press focus-ring flex flex-col items-center gap-1 rounded-xl border py-1.5 text-[10px] font-semibold',
                              on
                                ? cn(accent.border, accent.bgSoft, accent.text)
                                : 'border-hairline surface-panel ink-3 hover:border-hairline-strong hover-ink-1'
                            )}
                          >
                            {/* Miniature wireframe icon like Kobi */}
                            <span className="flex h-3.5 w-8 items-center justify-center gap-0.5">
                              {opt.id === 'classic' ? (
                                <>
                                  <span className="h-full w-3 rounded-[2px] bg-current opacity-40" />
                                  <span className="h-full w-4 rounded-[2px] bg-current opacity-70" />
                                </>
                              ) : (
                                <>
                                  <span className="h-full flex-1 rounded-[2px] bg-current opacity-45" />
                                  <span className="h-full flex-1 rounded-[2px] bg-current opacity-60" />
                                  <span className="h-full flex-1 rounded-[2px] bg-current opacity-45" />
                                  <span className="h-full flex-1 rounded-[2px] bg-current opacity-60" />
                                </>
                              )}
                            </span>
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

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
                      label="Modo Foco / J.A.R.V.I.S. (Alt+J)"
                      onClick={() => setHudOpen(true)}
                      accent={accent}
                    >
                      <Maximize2 className="size-3.5" />
                    </IconAction>
                  </div>
                </div>
              </aside>

              {/* Main Kobi Night-Desk Canvas */}
              <main className="flex min-h-0 flex-col bg-[#050509] px-6 pb-3.5 pt-5">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-extrabold tracking-tight ink-1">
                      {currentMeta.label}
                    </h1>
                    <p className="text-xs ink-3">{currentMeta.subtitle}</p>
                  </div>

                  {/* Signature Kobi Pill Ask Bar (hidden on Conversa where composer sits at bottom) */}
                  {activeSection !== 'chat' && (
                    <form
                      onSubmit={handlePromptSubmit}
                      className="focus-within-ring flex w-full max-w-md items-center gap-2 rounded-full border border-hairline surface-panel py-1 pl-4 pr-1.5 shadow-sm"
                    >
                      <input
                        ref={promptInputRef}
                        type="text"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder={`Diga ou digite um comando ao ${assistantName}...`}
                        className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                      />
                      {listening && (
                        <span className="inline-flex h-4 items-end gap-0.5 px-1">
                          {[0.55, 1, 0.7].map((mult, idx) => (
                            <span
                              key={idx}
                              className={cn('w-0.5 rounded-full transition-[height] duration-75', accent.dot)}
                              style={{ height: `${Math.max(3, Math.round(3 + micLevel * 12 * mult))}px` }}
                            />
                          ))}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={toggleVoice}
                        aria-label={listening ? 'Parar escuta' : 'Falar comando'}
                        className={cn(
                          'novva-press flex size-8 shrink-0 items-center justify-center rounded-full shadow-xs',
                          accent.bgSolid
                        )}
                      >
                        {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                      </button>
                      {prompt.trim() && (
                        <button
                          type="submit"
                          aria-label="Executar"
                          className="novva-press flex size-8 shrink-0 items-center justify-center rounded-full control-contrast"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                      )}
                    </form>
                  )}
                </div>

                {/* Fluid Bento View Stage */}
                <div className="mt-4 min-h-0 flex-1">
                  <motion.div
                    key={activeSection}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full"
                  >
                    <Suspense fallback={<div className="h-full animate-pulse rounded-2xl surface-panel/40" />}>
                      {renderActiveStage()}
                    </Suspense>
                  </motion.div>
                </div>

                {/* Quiet Kobi Status Footer */}
                <footer className="mt-3 flex shrink-0 items-center justify-between gap-3 border-t border-hairline pt-2.5 text-[10px] ink-4">
                  <div className="flex items-center gap-2 font-mono">
                    <button
                      type="button"
                      onClick={() => setActiveSection('settings')}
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
                    Alt+Space ilha · Alt+A contexto IA · Alt+Q radial · Alt+J foco · Alt+Shift+B borrão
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

  const estimatedAutoWidth = useMemo(() => {
    const active = bar.pillWidgets || DEFAULT_BAR_CONFIG.pillWidgets;
    let total = 28;
    let count = 0;
    for (const id of active) {
      if (id === 'mascot') {
        total += Math.max(24, bar.collapsedHeight - 10);
        count += 1;
      } else if (id === 'brand') {
        total += Math.min(92, Math.max(40, assistantName.length * 8 + 8));
        count += 1;
      } else if (id === 'media') {
        if (!nowPlaying) continue;
        total +=
          bar.pillMediaStyle === 'cover-only'
            ? 32
            : bar.pillMediaStyle === 'full'
              ? 196
              : 136;
        count += 1;
      } else if (id === 'mediaControls') {
        total += 74;
        count += 1;
      } else if (id === 'cpu') {
        if (!telemetry) continue;
        total += 48;
        count += 1;
      } else if (id === 'ram') {
        if (!telemetry) continue;
        total += 38;
        count += 1;
      } else if (id === 'gpu') {
        if (!telemetry?.gpu?.tempC) continue;
        total += 44;
        count += 1;
      } else if (id === 'tasks') {
        total += 42;
        count += 1;
      } else if (id === 'weather') {
        if (!weather) continue;
        total += 46;
        count += 1;
      } else if (id === 'usd') {
        if (!quotes) continue;
        total += 56;
        count += 1;
      } else if (id === 'date') {
        total += 82;
        count += 1;
      } else if (id === 'clock') {
        total += bar.pillClockSeconds ? 66 : 44;
        count += 1;
      } else if (id === 'mic') {
        total += 32;
        count += 1;
      }
    }
    if (bar.pillCustomText?.trim()) {
      total += Math.min(126, bar.pillCustomText.trim().length * 7 + 24);
      count += 1;
    }
    if (count > 1) total += (count - 1) * 10;
    if (recording || activeTimer || listening) total += 66;
    if (cliStatus?.running) total += 82;
    if (upcomingMeeting?.meetingUrl) total += 76;
    return Math.max(120, Math.min(viewportWidth - 36, Math.min(820, total)));
  }, [
    activeTimer,
    assistantName.length,
    bar.collapsedHeight,
    bar.pillClockSeconds,
    bar.pillCustomText,
    bar.pillMediaStyle,
    bar.pillWidgets,
    cliStatus?.running,
    listening,
    nowPlaying,
    quotes,
    recording,
    telemetry,
    upcomingMeeting?.meetingUrl,
    viewportWidth,
    weather,
  ]);

  const collapsedWidth =
    bar.pillAutoWidth !== false
      ? estimatedAutoWidth
      : Math.max(160, Math.min(viewportWidth - 36, bar.collapsedWidth));

  const collapsedRadius = Math.min(bar.borderRadius, 20);
  const islandCollapsedRadius = Math.min(Math.max(bar.borderRadius - 8, 12), 16);
  const capsuleExpandedRadius = Math.min(bar.borderRadius + 8, 32);

  const shellRadius = isNotchShape
    ? expanded
      ? `0px 0px ${bar.borderRadius}px ${bar.borderRadius}px`
      : `0px 0px ${collapsedRadius}px ${collapsedRadius}px`
    : isCapsuleShape
      ? expanded
        ? `${capsuleExpandedRadius}px`
        : '999px'
      : expanded
        ? `${bar.borderRadius}px`
        : `${islandCollapsedRadius}px`;

  const topPadding = isNotchShape
    ? bar.topOffset
    : isCapsuleShape
      ? Math.max(bar.topOffset, 12)
      : Math.max(bar.topOffset, 8);
  const pillGlow = bar.pillGlowIntensity ?? 18;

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
          {!isDesktop && expanded && !hudOpen && !radialOpen && (
            <div
              className="fixed inset-0 z-10"
              onClick={() => setExpanded(false)}
              aria-hidden="true"
            />
          )}

          {/* Top-docked Kobi Dynamic Island Shell (also accepts drag-and-drop files into File Tray!) */}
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
              animate={{ width: expanded ? expandedWidth : collapsedWidth }}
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

              <motion.section
                initial={false}
                animate={{ borderRadius: shellRadius }}
                transition={SHELL_SPRING}
                style={{
                  opacity: bar.opacity / 100,
                  borderColor: isCapsuleShape
                    ? `color-mix(in srgb, ${accent.hex} ${expanded ? 30 : 42}%, rgba(255,255,255,0.16))`
                    : undefined,
                  boxShadow: expanded
                    ? isCapsuleShape
                      ? `0 24px 64px rgba(0, 0, 0, 0.72), 0 0 28px color-mix(in srgb, ${accent.hex} ${Math.min(40, pillGlow + 10)}%, transparent)`
                      : `0 22px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px var(--novva-hairline-strong)`
                    : isCapsuleShape
                      ? `0 10px 30px rgba(0, 0, 0, 0.55), 0 0 24px color-mix(in srgb, ${accent.hex} ${Math.min(55, pillGlow + 14)}%, transparent)`
                      : `0 8px 28px rgba(0, 0, 0, 0.50), 0 0 16px color-mix(in srgb, ${accent.hex} ${pillGlow}%, transparent)`,
                }}
                aria-label={assistantName}
                className={cn(
                  'w-full overflow-hidden border border-hairline-strong surface-bezel',
                  isNotchShape && bar.topOffset === 0 && 'border-t-0',
                  (bar.surface === 'glass' || isCapsuleShape) && 'backdrop-blur-md'
                )}
              >
                {/* COMPACT PILL ROW (100% customizable widgets & order) */}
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
                    micLevel={micLevel}
                    onExpand={() => setExpanded(true)}
                    onOpenSection={(tab) => {
                      setActiveSection(tab);
                      setExpanded(true);
                    }}
                    onJoinMeeting={(url) => void desktopBridge.openTarget(url)}
                    onToggleVoice={toggleVoice}
                    onStopRecording={handleStopRecording}
                    onMediaAction={(action) => handleMediaAction(action)}
                  />
                )}

                {/* EXPANDED KOBI-STYLE 2-ZONE NOTCH BODY (Sidebar + Main Stage) */}
                <motion.div
                  initial={false}
                  animate={{ height: expanded ? 446 : 0, opacity: expanded ? 1 : 0 }}
                  transition={SHELL_SPRING}
                  aria-hidden={!expanded}
                  className={cn('overflow-hidden', !expanded && 'pointer-events-none')}
                >
                  <div
                    style={{ width: expandedWidth, height: 446 }}
                    className="grid grid-cols-[164px_1fr] gap-0"
                  >
                    {/* LEFT KOBI SIDEBAR INSIDE NOTCH */}
                    <aside className="flex min-h-0 flex-col justify-between border-r border-hairline bg-black/25 p-3">
                      <div>
                        {/* Living Mascot + Name + XP Level */}
                        <button
                          type="button"
                          onClick={() => setExpanded(false)}
                          aria-label={`Recolher ${assistantName}`}
                          className="focus-ring flex w-full items-center gap-2.5 rounded-xl p-1 text-left hover:bg-white/5"
                        >
                          <NovvaMascot mood={mood} config={mascot} size={34} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-display text-sm font-extrabold ink-1">
                              {assistantName}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <span className={cn('font-mono text-[10px] font-bold tabular-nums', accent.text)}>
                                Nv {level}
                              </span>
                              <div className="h-1 flex-1 overflow-hidden rounded-full bg-track">
                                <div
                                  className={cn('h-full rounded-full', accent.dot)}
                                  style={{ width: `${levelPct}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </button>

                        {/* Vertical Nav */}
                        <nav className="mt-3 space-y-0.5" aria-label="Seções do Novva">
                          {SIDEBAR_ITEMS.map((item) => {
                            const Icon = item.icon;
                            const active = activeSection === item.id;
                            const badge =
                              item.id === 'workspace' && openTasksCount + activeRemindersCount > 0
                                ? openTasksCount + activeRemindersCount
                                : null;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setActiveSection(item.id)}
                                className={cn(
                                  'novva-press focus-ring flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold',
                                  active
                                    ? cn(accent.bgSoft, accent.text)
                                    : 'ink-2 hover:bg-white/5 hover-ink-1'
                                )}
                              >
                                <Icon className="size-3.5 shrink-0" />
                                <span className="flex-1 truncate">{item.label}</span>
                                {badge !== null && (
                                  <span className="rounded-full bg-track px-1.5 py-0.5 font-mono text-[10px] ink-1 tabular-nums">
                                    {badge}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </nav>
                      </div>

                      {/* Bottom Expand-to-Window + Quick Controls */}
                      <div className="space-y-1.5 border-t border-hairline pt-2.5">
                        <button
                          type="button"
                          onClick={handleOpenFullWindow}
                          className="novva-press focus-ring flex w-full items-center justify-center gap-1.5 rounded-xl border border-hairline surface-panel px-2.5 py-1.5 text-[11px] font-semibold ink-1 hover:border-hairline-strong"
                        >
                          <AppWindow className={cn('size-3.5', accent.text)} />
                          Abrir em janela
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
                      {/* Stage Title + Pill Ask Bar */}
                      <div className="flex shrink-0 items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="truncate font-display text-lg font-extrabold leading-tight ink-1">
                            {currentMeta.label}
                          </h2>
                          <p className="truncate text-[11px] ink-3">{currentMeta.subtitle}</p>
                        </div>

                        {/* Signature Kobi Rounded Ask Pill (hidden on Conversa where composer sits at bottom) */}
                        {activeSection !== 'chat' && (
                          <form
                            onSubmit={handlePromptSubmit}
                            className="focus-within-ring flex w-[310px] shrink-0 items-center gap-1.5 rounded-full border border-hairline surface-inset py-1 pl-3.5 pr-1"
                          >
                            <input
                              ref={promptInputRef}
                              type="text"
                              value={prompt}
                              onChange={(e) => setPrompt(e.target.value)}
                              placeholder="Fale ou digite um comando..."
                              className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                            />
                            {listening && (
                              <span className="inline-flex h-3.5 items-end gap-0.5 px-0.5">
                                {[0.6, 1, 0.7].map((mult, idx) => (
                                  <span
                                    key={idx}
                                    className={cn('w-0.5 rounded-full transition-[height] duration-75', accent.dot)}
                                    style={{ height: `${Math.max(3, Math.round(3 + micLevel * 11 * mult))}px` }}
                                  />
                                ))}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={toggleVoice}
                              aria-label={listening ? 'Parar escuta' : 'Falar comando'}
                              className={cn(
                                'novva-press flex size-7 shrink-0 items-center justify-center rounded-full',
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

                      {/* Uniform height view stage */}
                      <div className="mt-3 min-h-0 flex-1">
                        <motion.div
                          key={activeSection}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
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
              </motion.section>
            </motion.div>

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
