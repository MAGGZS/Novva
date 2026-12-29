import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  ArrowUp,
  Compass,
  Eye,
  EyeOff,
  Maximize2,
  Mic,
  MicOff,
  Palette,
  Settings,
  Square,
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
import { NovvaMascot } from '@/components/NovvaMascot';
import { RadialMenu, type RadialActionId } from '@/components/RadialMenu';
import { FocusHud } from '@/components/FocusHud';
import { ReminderAlert } from '@/components/ReminderAlert';
import { IconAction, SegmentedControl } from '@/components/ui/Primitives';
import { NowView } from '@/components/views/NowView';
import { ColumnsView } from '@/components/views/ColumnsView';
import { ChatView } from '@/components/views/ChatView';
import { SystemView } from '@/components/views/SystemView';
import { WorkspaceView } from '@/components/views/WorkspaceView';
import { StudioView } from '@/components/views/StudioView';
import { SettingsView } from '@/components/views/SettingsView';
import { CustomizeView } from '@/components/views/CustomizeView';
import type {
  ActiveTimer,
  AssistantMood,
  ChatMessage,
  CodingCliId,
  CustomRoutine,
  NovvaPersistedState,
  QuotesSnapshot,
  ReminderItem,
  TabId,
  TelemetrySnapshot,
  UpdateState,
  WeatherSnapshot,
  WhatsAppDraft,
} from '@/types/novva';

const NAV_OPTIONS: Array<{ id: TabId; label: string }> = [
  { id: 'now', label: 'Agora' },
  { id: 'chat', label: 'Conversa' },
  { id: 'system', label: 'Sistema' },
  { id: 'workspace', label: 'Espaço' },
  { id: 'studio', label: 'Estúdio' },
];

const SHELL_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 34,
  mass: 0.9,
};

function formatClock(date: Date): string {
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function formatTimerShort(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function App() {
  const isDesktop = isDesktopRuntime();

  const [state, setState] = useState<NovvaPersistedState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  const [expanded, setExpanded] = useState(!isDesktop);
  const [activeTab, setActiveTab] = useState<TabId>('now');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [radialOpen, setRadialOpen] = useState(false);
  const [hudOpen, setHudOpen] = useState(false);

  const [mood, setMood] = useState<AssistantMood>('idle');
  const [prompt, setPrompt] = useState('');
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

  // Hydrate persisted state (deep-merge new bar/mascot fields + strip legacy demo seeds)
  useEffect(() => {
    const SEED_TASK_IDS = new Set(['task-1', 'task-2', 'task-3']);
    const SEED_NOTE_IDS = new Set(['note-1']);
    const SEED_MEM_IDS = new Set(['mem-1']);
    const SEED_MACRO_IDS = new Set(['mac-1', 'mac-2']);
    const SEED_PIN_IDS = new Set(['wp-1', 'wp-2']);
    const SEED_MSG_IDS = new Set(['msg-welcome']);

    void desktopBridge.readStore().then((saved) => {
      if (saved && saved.settings) {
        const mergedBar = {
          ...DEFAULT_BAR_CONFIG,
          ...(saved.settings.bar || {}),
          shape: saved.settings.bar?.shape ?? saved.settings.barShape ?? DEFAULT_BAR_CONFIG.shape,
        };
        const mergedMascot = {
          ...DEFAULT_MASCOT_CONFIG,
          ...(saved.settings.mascot || {}),
        };

        setState({
          ...DEFAULT_STATE,
          ...saved,
          settings: {
            ...DEFAULT_STATE.settings,
            ...saved.settings,
            barShape: mergedBar.shape,
            bar: mergedBar,
            mascot: mergedMascot,
            ai: { ...DEFAULT_STATE.settings.ai, ...(saved.settings.ai || {}) },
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
          messages: (saved.messages || []).filter((m) => !SEED_MSG_IDS.has(m.id)),
          xp: typeof saved.xp === 'number' ? saved.xp : 0,
          snakeBest: typeof saved.snakeBest === 'number' ? saved.snakeBest : 0,
          reflexBestMs: typeof saved.reflexBestMs === 'number' ? saved.reflexBestMs : null,
        });
      }
      setHydrated(true);
    });
  }, []);

  // Persist state locally
  useEffect(() => {
    if (!hydrated) return;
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

  // Sync active surface theme CSS variables to :root so Radix Portals (Tooltips, Dialogs) match Light/Dark themes
  useEffect(() => {
    const root = document.documentElement;
    for (const [key, val] of Object.entries(surfaceVars)) {
      root.style.setProperty(key, String(val));
    }
  }, [surfaceVars]);
  useEffect(() => {
    desktopBridge.setAutoHideFullscreen(state.settings.autoHideFullscreen);
    desktopBridge.setAutoHideBrowser(state.settings.autoHideBrowser);
  }, [state.settings.autoHideFullscreen, state.settings.autoHideBrowser]);

  useEffect(() => {
    desktopBridge.setBarPosition(bar.position || 'top-center');
  }, [bar.position]);

  // Focus Electron window when expanded so clicking anywhere outside fires OS blur reliably
  useEffect(() => {
    if (!isDesktop) return;
    if (expanded || firingReminder) {
      desktopBridge.setInteractive(true);
      desktopBridge.focusWindow();
    } else if (!radialOpen && !hudOpen) {
      desktopBridge.setInteractive(false);
    }
  }, [isDesktop, expanded, firingReminder, radialOpen, hudOpen]);

  // Sync Electron bounds for full-screen overlays
  useEffect(() => {
    if (!isDesktop) return;
    const fullscreenNeeded = radialOpen || hudOpen || Boolean(firingReminder?.fullscreen);
    desktopBridge.setOverlayMode(fullscreenNeeded ? 'fullscreen' : 'bar');
    if (fullscreenNeeded) desktopBridge.setInteractive(true);
  }, [isDesktop, radialOpen, hudOpen, firingReminder]);

  // Reminder alarm watcher (every 2 seconds)
  useEffect(() => {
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
  }, [assistantName, firingReminder, state.reminders]);

  // Clipboard YouTube / Instagram link watcher (Desktop only)
  useEffect(() => {
    if (!isDesktop || !state.settings.clipboardMediaWatch) return;
    const mediaRe =
      /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/|instagram\.com\/(?:reel|p)\/)[^\s]+/i;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      void desktopBridge.getClipboard().then((clip) => {
        const clean = clip.trim();
        if (!clean || clean === lastClipUrlRef.current) return;
        if (mediaRe.test(clean)) {
          lastClipUrlRef.current = clean;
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
  }, [isDesktop, showFeedback, state.settings.clipboardMediaWatch]);

  // Clock tick & viewport resize tracking
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10_000);
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // Telemetry polling
  const refreshTelemetry = useCallback(async () => {
    const snap = await desktopBridge.getTelemetry();
    setTelemetry(snap);
    setCpuHistory((prev) => [...prev.slice(1), snap.cpu]);
    setRamHistory((prev) => [...prev.slice(1), snap.ramPercent]);
  }, []);

  useEffect(() => {
    void refreshTelemetry();
    const id = window.setInterval(() => {
      if (!document.hidden) void refreshTelemetry();
    }, 2200);
    return () => window.clearInterval(id);
  }, [refreshTelemetry]);

  // Weather fetch
  useEffect(() => {
    let cancelled = false;
    void fetchWeatherForCity(state.settings.city).then((res) => {
      if (!cancelled && res) setWeather(res);
    });
    return () => {
      cancelled = true;
    };
  }, [state.settings.city]);

  // Market quotes fetch (USD / EUR / BTC)
  useEffect(() => {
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
  }, []);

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

  // Recording duration tick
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

  // Add task helper (mirrors to Todoist when token is configured)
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

  // Toggle task helper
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

  // Todoist sync helper
  const handleSyncTodoist = useCallback(async () => {
    const token = state.settings.todoistToken.trim();
    if (!token) {
      showFeedback('Configure o token do Todoist em Ajustes > Integrações.', { tag: 'Todoist' });
      return;
    }
    try {
      const remote = await fetchTodoistTasks(token);
      setState((prev) => {
        const existingTodoistIds = new Set(
          prev.tasks.map((t) => t.todoistId).filter(Boolean) as string[]
        );
        const fresh = remote.filter((r) => !r.todoistId || !existingTodoistIds.has(r.todoistId));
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

  // Command execution
  const executePrompt = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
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

      if (result.xpGain) {
        awardXp(result.xpGain);
      }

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
        setCustomizeOpen(false);
        setSettingsOpen(true);
      } else if (result.effects?.openTab) {
        setSettingsOpen(false);
        setCustomizeOpen(false);
        setActiveTab(result.effects.openTab);
      } else if (result.whatsappDraft) {
        setSettingsOpen(false);
        setCustomizeOpen(false);
        setActiveTab('chat');
      } else if (activeTab !== 'chat' && !hudOpen) {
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
          onEnd: () => flashMood(targetMood, 1400),
        });
      } else {
        flashMood(targetMood, 2200);
      }
    },
    [
      activeTab,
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

  // Run custom routine directly
  const handleRunRoutine = useCallback(
    (routine: CustomRoutine) => {
      void executePrompt(routine.triggerPhrase);
    },
    [executePrompt]
  );

  // Voice capture toggle
  const toggleVoice = useCallback(() => {
    if (listening) {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      setListening(false);
      setMood('idle');
      return;
    }

    if (!isVoiceSupported()) {
      showFeedback('Microfone indisponível neste ambiente.');
      return;
    }

    stopSpeaking();
    playCallSound(state.settings.callSound || 'crystal');
    setListening(true);
    setMicLevel(0);
    setMood('listening');
    showFeedback('Ouvindo... fale agora (clique no mic para enviar).', {
      tag: 'Voz',
      durationMs: 14000,
    });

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
        setListening(false);
        setMicLevel(0);
        setMood('thinking');
        showFeedback('Transcrevendo sua fala...', { tag: 'Voz', durationMs: 10000 });
      },
      onFinal: (finalText) => {
        setListening(false);
        setMicLevel(0);
        stopVoiceRef.current = null;
        setPrompt('');
        void executePrompt(finalText);
      },
      onError: (err) => {
        setListening(false);
        setMicLevel(0);
        stopVoiceRef.current = null;
        setMood('idle');
        if (err === 'aborted') return;
        if (err === 'no-speech') {
          showFeedback('Não ouvi nenhuma fala. Tente falar um pouco mais alto.', { tag: 'Voz' });
        } else if (err === 'not-allowed') {
          showFeedback('Microfone bloqueado nas permissões de privacidade do Windows.', {
            tag: 'Voz',
          });
        } else if (err === 'no-mic-device') {
          showFeedback('Nenhum microfone conectado ou ativo encontrado no PC.', { tag: 'Voz' });
        } else {
          showFeedback(err || 'Falha ao capturar microfone.', { tag: 'Voz' });
        }
      },
      onEnd: () => {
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
    state.settings.callSound,
    state.settings.micDeviceId,
  ]);

  // Continuous wake word ("Ei, Novva ..." / "Nova ...") with phonetic PT-BR matching
  useEffect(() => {
    if (!state.settings.wakeWordEnabled || listening || !isVoiceSupported()) return;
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
      new Set([
        baseName,
        ...(baseName === 'nova' ? ['novva', 'nova', 'noba', 'novo'] : []),
      ])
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
          const match = norm.match(wakeRe);
          if (!match) return;

          // Extract command preserving original Portuguese accents/case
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
            // User called "Ei, Novva" alone — open active real-time listening for the command!
            window.setTimeout(() => {
              toggleVoice();
            }, 140);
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
            // Proceed without mic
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
        if (opts.hideBar) setExpanded(false);
        showFeedback('Gravando tela...', { tag: 'REC' });
      } catch {
        showFeedback('Gravação cancelada.');
      }
    },
    [assistantName, isDesktop, showFeedback]
  );

  // Global & view shortcuts
  useEffect(() => {
    const unsubscribe = desktopBridge.onShortcut((action) => {
      if (action === 'toggle-bar') {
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
        setCustomizeOpen(false);
        setExpanded(true);
        setSettingsOpen(true);
      } else if (action === 'window-blur') {
        if (!hudOpen && !radialOpen && !document.querySelector('[role="alertdialog"]')) {
          setSettingsOpen(false);
          setCustomizeOpen(false);
          setExpanded(false);
          desktopBridge.setInteractive(false);
        }
      } else if (action === 'open-translate') {
        setExpanded(true);
        setSettingsOpen(false);
        setCustomizeOpen(false);
        setActiveTab('studio');
        void desktopBridge.getClipboard().then((clip) => {
          if (clip.trim()) setTranslateSeed(clip.trim());
        });
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && expanded && !hudOpen && !radialOpen) {
        if (customizeOpen) setCustomizeOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else setExpanded(false);
      }
      if (e.altKey && expanded && !hudOpen && !radialOpen) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < NAV_OPTIONS.length) {
          e.preventDefault();
          setSettingsOpen(false);
          setCustomizeOpen(false);
          setActiveTab(NAV_OPTIONS[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unsubscribe();
      window.removeEventListener('keydown', onKey);
    };
  }, [customizeOpen, expanded, hudOpen, radialOpen, settingsOpen, showFeedback]);

  // Radial menu action handler
  const handleRadialAction = useCallback(
    async (action: RadialActionId) => {
      if (action === 'terminal') {
        const res = await desktopBridge.openTarget('terminal');
        showFeedback(res.message);
      } else if (action === 'translate') {
        setExpanded(true);
        setSettingsOpen(false);
        setCustomizeOpen(false);
        setActiveTab('studio');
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
        setSettingsOpen(false);
        setCustomizeOpen(false);
        setActiveTab('system');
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

  // Hover-to-open handlers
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
          setSettingsOpen(false);
          setCustomizeOpen(false);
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
  const dateText = useMemo(() => formatDate(now), [now]);
  const lastAssistantReply = useMemo(() => {
    const found = [...state.messages].reverse().find((m) => m.role === 'assistant');
    return found?.content || null;
  }, [state.messages]);

  // Dynamic Bar Customization Metrics
  const shape = bar.shape;
  const isNotchShape = shape === 'notch';
  const isCapsuleShape = shape === 'capsule';
  const expandedWidth = Math.max(360, Math.min(viewportWidth - 36, bar.expandedWidth));
  const baseCollapsed = Math.max(
    180,
    Math.min(viewportWidth - 36, isCapsuleShape ? Math.min(bar.collapsedWidth, 240) : bar.collapsedWidth)
  );
  const collapsedWidth =
    recording || activeTimer ? Math.min(viewportWidth - 36, baseCollapsed + 56) : baseCollapsed;

  const collapsedRadius = Math.min(bar.borderRadius, 20);
  const shellRadius = isNotchShape
    ? expanded
      ? `0px 0px ${bar.borderRadius}px ${bar.borderRadius}px`
      : `0px 0px ${collapsedRadius}px ${collapsedRadius}px`
    : expanded
      ? `${bar.borderRadius}px`
      : '999px';

  const topPadding = isNotchShape ? bar.topOffset : Math.max(bar.topOffset, 8);
  const collapsedMetrics = useMemo(() => {
    if (isCapsuleShape || !telemetry) return '';
    const parts: string[] = [];
    if (bar.showCpu) parts.push(`${telemetry.cpu}%`);
    if (bar.showRam) parts.push(`${telemetry.ramUsedGB}G`);
    return parts.join(' · ');
  }, [bar.showCpu, bar.showRam, isCapsuleShape, telemetry]);

  const activeStageKey = customizeOpen
    ? 'customize'
    : settingsOpen
      ? 'settings'
      : activeTab === 'now' && bar.layout === 'columns'
        ? 'columns'
        : activeTab;

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = prompt.trim();
    if (!val) return;
    setPrompt('');
    void executePrompt(val);
  };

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
            isDesktop ? 'bg-transparent' : bar.surface === 'light' ? 'bg-[#e5e7eb]' : 'bg-[#050506]'
          )}
        >
          {/* Click-outside backdrop in browser preview */}
          {!isDesktop && expanded && !hudOpen && !radialOpen && (
            <div
              className="fixed inset-0 z-10"
              onClick={() => {
                setSettingsOpen(false);
                setCustomizeOpen(false);
                setExpanded(false);
              }}
              aria-hidden="true"
            />
          )}

          {/* Top-docked Instrument Shell */}
          <div
            style={{ paddingTop: topPadding }}
            className="relative z-20 flex items-start justify-center"
            onMouseEnter={handleShellMouseEnter}
            onMouseLeave={handleShellMouseLeave}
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
                      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                      role="status"
                      aria-live="polite"
                      className="pointer-events-auto flex max-w-[min(92vw,520px)] items-center gap-2 rounded-full border border-hairline-strong surface-raised px-3 py-1 text-xs shadow-xl"
                    >
                      <span className={cn('size-1.5 shrink-0 rounded-full', accent.dot)} />
                      {inlineBanner.tag && (
                        <span
                          className={cn(
                            'shrink-0 font-mono text-[10px] font-medium',
                            accent.text
                          )}
                        >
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
                            setSettingsOpen(false);
                            setCustomizeOpen(false);
                            setActiveTab('studio');
                            setExpanded(true);
                            setInlineBanner(null);
                          }}
                          className={cn('shrink-0 text-[11px] font-semibold', accent.text)}
                        >
                          Baixar
                        </button>
                      )}
                      {inlineBanner.canOpenChat && expanded && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            setCustomizeOpen(false);
                            setActiveTab('chat');
                            setInlineBanner(null);
                          }}
                          className={cn('shrink-0 text-[11px] font-medium', accent.text)}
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
                style={{ opacity: bar.opacity / 100 }}
                aria-label={assistantName}
                className={cn(
                  'w-full overflow-hidden border border-hairline-strong surface-bezel shadow-2xl',
                  isNotchShape && bar.topOffset === 0 && 'border-t-0',
                  bar.surface === 'glass' && 'backdrop-blur-md'
                )}
              >
                {/* Compact / Header Bar */}
                <div
                  style={{ height: expanded ? 48 : bar.collapsedHeight }}
                  className={cn(
                    'flex items-center justify-between gap-2 px-3.5 transition-colors duration-150',
                    expanded && 'border-b border-hairline'
                  )}
                >
                  {/* Brand / Mascot / Collapse trigger + Live activity badge */}
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (expanded) {
                          setSettingsOpen(false);
                          setCustomizeOpen(false);
                        }
                        setExpanded((v) => !v);
                      }}
                      className="focus-ring flex shrink-0 items-center gap-2 rounded-lg px-1 py-0.5 text-left"
                      aria-expanded={expanded}
                      aria-label={expanded ? `Recolher ${assistantName}` : `Expandir ${assistantName}`}
                    >
                      {(expanded || bar.showMascot) && (
                        <NovvaMascot
                          mood={mood}
                          config={mascot}
                          size={expanded ? 24 : Math.max(20, Math.min(28, bar.collapsedHeight - 14))}
                        />
                      )}
                      {(expanded || bar.showBrand) && (
                        <span className="text-xs font-semibold ink-1">{assistantName}</span>
                      )}
                      {!expanded && !bar.showMascot && !bar.showBrand && (
                        <span className={cn('size-2 rounded-full', accent.dot)} />
                      )}
                    </button>

                    {recording && (
                      <button
                        type="button"
                        onClick={handleStopRecording}
                        aria-label="Parar gravação"
                        className="novva-press inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-[11px] font-medium text-rose-300 tabular-nums"
                      >
                        <Square className="size-2.5 fill-current" />
                        {formatTimerShort(recordingSeconds)}
                      </button>
                    )}

                    {activeTimer && !recording && (
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums',
                          accent.bgSoft,
                          accent.text
                        )}
                      >
                        {formatTimerShort(activeTimer.remainingSeconds)}
                      </span>
                    )}

                    {listening && (
                      <span
                        aria-label="Captando áudio"
                        className="inline-flex h-4 shrink-0 items-end gap-0.5 px-1"
                      >
                        {[0.55, 1, 0.7].map((mult, idx) => (
                          <span
                            key={idx}
                            className={cn('w-0.5 rounded-full transition-[height] duration-75', accent.dot)}
                            style={{
                              height: `${Math.max(3, Math.round(3 + micLevel * 12 * mult))}px`,
                            }}
                          />
                        ))}
                      </span>
                    )}
                  </div>

                  {/* Expanded center navigation */}
                  {expanded && (
                    <motion.nav
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="hidden sm:block"
                      aria-label="Seções"
                    >
                      <SegmentedControl<TabId>
                        layoutGroupId="novva-primary-nav"
                        size="xs"
                        value={activeTab}
                        onChange={(tab) => {
                          setSettingsOpen(false);
                          setCustomizeOpen(false);
                          setActiveTab(tab);
                        }}
                        options={NAV_OPTIONS}
                      />
                    </motion.nav>
                  )}

                  {/* Right controls */}
                  {!expanded ? (
                    <div className="flex shrink-0 items-center gap-2">
                      {collapsedMetrics && (
                        <span className="hidden font-mono text-[11px] ink-3 tabular-nums sm:inline">
                          {collapsedMetrics}
                        </span>
                      )}
                      {!isCapsuleShape && bar.showWeather && weather && (
                        <span className="hidden font-mono text-[11px] ink-2 tabular-nums sm:inline">
                          {weather.tempC}°
                        </span>
                      )}
                      {bar.showClock && (
                        <span className="font-mono text-xs font-medium ink-1 tabular-nums">
                          {clockText}
                        </span>
                      )}
                      {bar.showMic && (
                        <IconAction
                          size="xs"
                          label={listening ? 'Parar voz' : 'Falar comando'}
                          onClick={toggleVoice}
                          active={listening}
                          accent={accent}
                        >
                          {listening ? (
                            <MicOff className="size-3.5" />
                          ) : (
                            <Mic className="size-3.5" />
                          )}
                        </IconAction>
                      )}
                    </div>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1">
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
                          <EyeOff className="size-3.5" />
                        ) : (
                          <Eye className="size-3.5" />
                        )}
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
                        label="Modo foco (Alt+J)"
                        onClick={() => setHudOpen(true)}
                        accent={accent}
                      >
                        <Maximize2 className="size-3.5" />
                      </IconAction>
                      <IconAction
                        size="xs"
                        label="Personalizar mascote e barra"
                        onClick={() => {
                          setSettingsOpen(false);
                          setCustomizeOpen((v) => !v);
                        }}
                        active={customizeOpen}
                        accent={accent}
                      >
                        <Palette className="size-3.5" />
                      </IconAction>
                      <IconAction
                        size="xs"
                        label="Ajustes"
                        onClick={() => {
                          setCustomizeOpen(false);
                          setSettingsOpen((v) => !v);
                        }}
                        active={settingsOpen}
                        accent={accent}
                      >
                        <Settings className="size-3.5" />
                      </IconAction>
                    </div>
                  )}
                </div>

                {/* Synchronized height body — fixed inner width prevents text re-wrapping or squashing */}
                <motion.div
                  initial={false}
                  animate={{ height: expanded ? 392 : 0, opacity: expanded ? 1 : 0 }}
                  transition={SHELL_SPRING}
                  aria-hidden={!expanded}
                  className={cn('overflow-hidden', !expanded && 'pointer-events-none')}
                >
                  <div style={{ width: expandedWidth }} className="mx-auto p-3.5">
                    {/* Mobile nav row */}
                    <div className="mb-3 overflow-x-auto sm:hidden">
                      <SegmentedControl<TabId>
                        layoutGroupId="novva-mobile-nav"
                        size="xs"
                        value={activeTab}
                        onChange={(tab) => {
                          setSettingsOpen(false);
                          setCustomizeOpen(false);
                          setActiveTab(tab);
                        }}
                        options={NAV_OPTIONS}
                      />
                    </div>

                    {/* Unified inset command bar */}
                    <form
                      onSubmit={handlePromptSubmit}
                      className="flex items-center gap-1.5 rounded-[10px] border border-hairline surface-inset px-2 py-1 focus-within:border-hairline-strong"
                    >
                      <button
                        type="button"
                        onClick={toggleVoice}
                        aria-label={listening ? 'Parar escuta' : 'Falar comando'}
                        className={cn(
                          'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg',
                          listening ? accent.bgSolid : 'ink-3 hover-ink-1'
                        )}
                      >
                        {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                      </button>

                      <input
                        ref={promptInputRef}
                        type="text"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Comando, rotina ou pergunta..."
                        className="min-w-0 flex-1 bg-transparent px-1 py-1 text-xs ink-1 placeholder:text-zinc-500 focus:outline-none"
                      />

                      <button
                        type="submit"
                        aria-label="Executar"
                        disabled={!prompt.trim()}
                        className={cn(
                          'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg disabled:opacity-30',
                          accent.bgSolid
                        )}
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                    </form>

                    {/* Active view stage — uniform height prevents vertical jumping between tabs */}
                    <div className="mt-3.5 h-[312px]">
                      <motion.div
                        key={activeStageKey}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.13, ease: [0.23, 1, 0.32, 1] }}
                        className="h-full"
                      >
                        {customizeOpen ? (
                          <CustomizeView
                            accent={accent}
                            settings={state.settings}
                            xp={state.xp}
                            onUpdate={(next) =>
                              setState((prev) => ({ ...prev, settings: next }))
                            }
                            onStatusFeedback={(m) => showFeedback(m, { tag: 'Estilo' })}
                          />
                        ) : settingsOpen ? (
                          <SettingsView
                            accent={accent}
                            settings={state.settings}
                            webhooks={state.webhooks}
                            updateState={updateState}
                            onAddWebhook={(item) =>
                              setState((prev) => ({
                                ...prev,
                                webhooks: [
                                  { ...item, id: `wh-${Date.now()}` },
                                  ...prev.webhooks,
                                ],
                              }))
                            }
                            onDeleteWebhook={(id) =>
                              setState((prev) => ({
                                ...prev,
                                webhooks: prev.webhooks.filter((w) => w.id !== id),
                              }))
                            }
                            onCheckUpdates={async () => {
                              const res = await desktopBridge.checkForUpdates(
                                state.settings.updateSource
                              );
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
                            onUpdate={(next) =>
                              setState((prev) => ({ ...prev, settings: next }))
                            }
                            onStatusFeedback={(m) => showFeedback(m, { tag: 'Ajustes' })}
                          />
                        ) : activeTab === 'now' && bar.layout === 'columns' ? (
                          <ColumnsView
                            accent={accent}
                            clockText={clockText}
                            telemetry={telemetry}
                            weather={weather}
                            quotes={quotes}
                            tasks={state.tasks}
                            routines={state.routines}
                            whatsappPins={state.whatsappPins}
                            privacyBlur={state.settings.privacyBlur}
                            onAddTask={(title) => handleAddTask(title)}
                            onToggleTask={handleToggleTask}
                            onMediaAction={(action) => {
                              void desktopBridge.mediaControl(action);
                              showFeedback('Comando de mídia enviado.', { tag: 'Mídia' });
                            }}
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
                        ) : activeTab === 'now' ? (
                          <NowView
                            accent={accent}
                            clockText={clockText}
                            dateText={dateText}
                            telemetry={telemetry}
                            weather={weather}
                            quotes={quotes}
                            tasks={state.tasks}
                            habits={state.habits}
                            activeTimer={activeTimer}
                            privacyBlur={state.settings.privacyBlur}
                            onRunRoutine={() => void executePrompt('bom dia')}
                            onIncrementHabit={(id) => {
                              setState((prev) => ({
                                ...prev,
                                habits: prev.habits.map((h) =>
                                  h.id === id
                                    ? { ...h, current: h.current >= h.target ? 0 : h.current + 1 }
                                    : h
                                ),
                              }));
                              awardXp(5);
                            }}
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
                            onMediaAction={(action) => {
                              void desktopBridge.mediaControl(action);
                              showFeedback('Comando de mídia enviado.', { tag: 'Mídia' });
                            }}
                            onLaunchApp={async (appId) => {
                              const res = await desktopBridge.openTarget(appId);
                              showFeedback(res.message);
                            }}
                            onNavigate={(tab) => setActiveTab(tab)}
                          />
                        ) : activeTab === 'chat' ? (
                          <ChatView
                            accent={accent}
                            messages={state.messages}
                            streamingReply={streamingReply}
                            memories={state.memories}
                            privacyBlur={state.settings.privacyBlur}
                            onQuickPrompt={(p) => void executePrompt(p)}
                            onConfirmWhatsApp={(id, draft) =>
                              void handleConfirmWhatsApp(id, draft)
                            }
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
                            onClearChat={() =>
                              setState((prev) => ({ ...prev, messages: [] }))
                            }
                          />
                        ) : activeTab === 'system' ? (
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
                        ) : activeTab === 'workspace' ? (
                          <WorkspaceView
                            accent={accent}
                            tasks={state.tasks}
                            reminders={state.reminders}
                            notes={state.notes}
                            macros={state.macros}
                            phrases={state.phrases}
                            routines={state.routines}
                            whatsappPins={state.whatsappPins}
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
                                reminders: [
                                  { ...item, id: `rem-${Date.now()}`, done: false },
                                  ...prev.reminders,
                                ],
                              }))
                            }
                            onDeleteReminder={(id) =>
                              setState((prev) => ({
                                ...prev,
                                reminders: prev.reminders.filter((r) => r.id !== id),
                              }))
                            }
                            onSyncTodoist={() => void handleSyncTodoist()}
                            onAddNote={(text) =>
                              setState((prev) => ({
                                ...prev,
                                notes: [
                                  { id: `note-${Date.now()}`, text, createdAt: Date.now() },
                                  ...prev.notes,
                                ],
                              }))
                            }
                            onDeleteNote={(id) =>
                              setState((prev) => ({
                                ...prev,
                                notes: prev.notes.filter((n) => n.id !== id),
                              }))
                            }
                            onAddMacro={(macro) =>
                              setState((prev) => ({
                                ...prev,
                                macros: [
                                  { ...macro, id: `mac-${Date.now()}` },
                                  ...prev.macros,
                                ],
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
                                phrases: [
                                  { ...phrase, id: `phr-${Date.now()}` },
                                  ...prev.phrases,
                                ],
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
                                routines: [
                                  { ...routine, id: `rt-${Date.now()}` },
                                  ...prev.routines,
                                ],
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
                                whatsappPins: [
                                  { ...item, id: `wp-${Date.now()}` },
                                  ...prev.whatsappPins,
                                ],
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
                              setActiveTimer((curr) =>
                                curr ? { ...curr, running: !curr.running } : null
                              )
                            }
                            onClearTimer={() => setActiveTimer(null)}
                            onStatusFeedback={(m) => showFeedback(m)}
                          />
                        ) : (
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
                                reflexBestMs:
                                  prev.reflexBestMs === null
                                    ? ms
                                    : Math.min(prev.reflexBestMs, ms),
                              }))
                            }
                            onStartRecording={(opts) => void handleStartRecording(opts)}
                            onStopRecording={handleStopRecording}
                            onStatusFeedback={(m) => showFeedback(m, { tag: 'Estúdio' })}
                          />
                        )}
                      </motion.div>
                    </div>
                  </div>
                </motion.div>
              </motion.section>
            </motion.div>
          </div>

          {/* Quiet shortcut reference in browser preview only */}
          {!isDesktop && (
            <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-10 -translate-x-1/2 font-mono text-[11px] ink-4">
              Alt+Space barra · Alt+Q radial · Alt+J foco · Alt+Shift+B borrão
            </div>
          )}

          {/* Reminder Alert (floating over notch or fullscreen urgent alarm) */}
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
                privacyBlur={state.settings.privacyBlur}
                onToggleVoice={toggleVoice}
                onSubmitPrompt={(p) => void executePrompt(p)}
                onClose={() => setHudOpen(false)}
              />
            )}
          </AnimatePresence>
        </div>
      </Tooltip.Provider>
    </MotionConfig>
  );
}

export default App;
