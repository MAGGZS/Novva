import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  CloudSun,
  Code2,
  FolderOpen,
  Mic2,
  Music,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Sun,
  Terminal,
  Timer,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { fetchTrackLyrics, type LyricsResult } from '@/lib/lyrics';
import type {
  ActiveTimer,
  HabitItem,
  NowPlayingSnapshot,
  QuotesSnapshot,
  TabId,
  TaskItem,
  TelemetrySnapshot,
  WeatherSnapshot,
} from '@/types/novva';

interface NowViewProps {
  accent: AccentTokens;
  clockText: string;
  dateText: string;
  telemetry: TelemetrySnapshot | null;
  weather: WeatherSnapshot | null;
  quotes?: QuotesSnapshot | null;
  nowPlaying?: NowPlayingSnapshot | null;
  tasks: TaskItem[];
  habits: HabitItem[];
  activeTimer: ActiveTimer | null;
  privacyBlur: boolean;
  onRunRoutine: () => void;
  onIncrementHabit: (id: string) => void;
  onAddTask: (title: string) => void;
  onToggleTask: (id: string) => void;
  onStartPomodoro: () => void;
  onMediaAction: (action: 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown') => void;
  onLaunchApp: (appId: string) => void;
  onNavigate: (tab: TabId) => void;
}

const QUICK_APPS = [
  { id: 'terminal', label: 'Terminal', icon: Terminal },
  { id: 'code', label: 'VS Code', icon: Code2 },
  { id: 'spotify', label: 'Spotify', icon: Music },
  { id: 'explorer', label: 'Arquivos', icon: FolderOpen },
];

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function NowView({
  accent,
  clockText,
  dateText,
  telemetry,
  weather,
  quotes,
  nowPlaying,
  tasks,
  habits,
  activeTimer,
  privacyBlur,
  onRunRoutine,
  onIncrementHabit,
  onAddTask,
  onToggleTask,
  onStartPomodoro,
  onMediaAction,
  onLaunchApp,
  onNavigate,
}: NowViewProps) {
  const [quickTask, setQuickTask] = useState('');
  const [showLyrics, setShowLyrics] = useState(false);
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const allPending = tasks.filter((t) => !t.done);
  const pendingTasks = allPending.slice(0, 5);
  const topProcess = telemetry?.processes[0];

  const trackKey = nowPlaying ? `${nowPlaying.title}|${nowPlaying.artist}` : '';

  useEffect(() => {
    if (!showLyrics || !nowPlaying?.title) return;
    let cancelled = false;
    setLoadingLyrics(true);
    void fetchTrackLyrics(nowPlaying.title, nowPlaying.artist, nowPlaying.album).then((res) => {
      if (!cancelled) {
        setLyrics(res);
        setLoadingLyrics(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [showLyrics, trackKey, nowPlaying?.title, nowPlaying?.artist, nowPlaying?.album]);

  const activeLyricIndex = useMemo(() => {
    if (!lyrics?.synced?.length || !nowPlaying) return -1;
    const pos = nowPlaying.positionSec || 0;
    let idx = -1;
    for (let i = 0; i < lyrics.synced.length; i += 1) {
      if (lyrics.synced[i].timeSec <= pos + 0.8) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, nowPlaying]);

  const progressPct =
    nowPlaying && nowPlaying.durationSec && nowPlaying.durationSec > 0
      ? Math.min(100, Math.round(((nowPlaying.positionSec || 0) / nowPlaying.durationSec) * 100))
      : 0;

  const handleQuickTaskSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = quickTask.trim();
    if (!clean) return;
    onAddTask(clean);
    setQuickTask('');
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
      {/* LEFT COLUMN: Hero Clock + Media Deck + Habits */}
      <div className="flex min-h-0 flex-col gap-2.5 sm:col-span-5">
        {/* Hero Time & Context Bento Card */}
        <section
          aria-label="Relógio e ações rápidas"
          className="bento-card relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-hairline p-3.5"
        >
          {/* Subtle single-source ambient accent tint */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full opacity-20 blur-2xl"
            style={{ backgroundColor: accent.hex }}
          />

          <div className="relative">
            <div className="flex items-start justify-between gap-2">
              <span className="font-display text-[38px] font-extrabold leading-none tracking-tight ink-1 tabular-nums">
                {clockText}
              </span>
              {weather && (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline surface-inset px-2.5 py-1 font-mono text-[11px] font-medium ink-1 tabular-nums">
                  <CloudSun className={cn('size-3.5', accent.text)} />
                  {weather.tempC}°C
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] ink-3">
              <span className="font-medium capitalize ink-2">{dateText}</span>
              {weather && (
                <span className="rounded-md border border-hairline surface-inset px-1.5 py-0.5 text-[10px] ink-3">
                  {weather.city}
                </span>
              )}
              {quotes && (
                <span className="rounded-md border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] ink-3 tabular-nums">
                  US$ {quotes.usdBrl.toFixed(2)}
                </span>
              )}
            </div>
          </div>

          <div className="relative mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRunRoutine}
              className={cn(
                'novva-press focus-ring inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold shadow-sm',
                accent.bgSolid
              )}
            >
              <Sun className="size-3.5 shrink-0" />
              <span>Bom dia</span>
            </button>
            <button
              type="button"
              onClick={onStartPomodoro}
              className={cn(
                'novva-press focus-ring inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold',
                activeTimer
                  ? cn(accent.border, accent.bgSoft, accent.text)
                  : 'border-hairline surface-inset ink-2 hover:border-hairline-strong hover-ink-1'
              )}
            >
              {activeTimer ? (
                <>
                  <span className={cn('size-1.5 animate-pulse rounded-full', accent.dot)} />
                  <span className="font-mono tabular-nums">
                    {formatCountdown(activeTimer.remainingSeconds)}
                  </span>
                </>
              ) : (
                <>
                  <Timer className="size-3.5 shrink-0 ink-3" />
                  <span>Foco 25m</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Media & Volume Grouped Deck (with Spotify / Now Playing Album Cover) */}
        <section
          aria-label="Controles de mídia e volume"
          className="bento-card relative shrink-0 overflow-hidden rounded-2xl border border-hairline px-3 py-2.5"
        >
          {nowPlaying?.coverDataUrl && (
            <img
              src={nowPlaying.coverDataUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 -top-6 size-28 rounded-full object-cover opacity-15 blur-2xl"
            />
          )}

          {nowPlaying ? (
            <div className="relative mb-2 flex items-center gap-2.5">
              <div className="relative shrink-0">
                {nowPlaying.coverDataUrl ? (
                  <img
                    src={nowPlaying.coverDataUrl}
                    alt={nowPlaying.album || nowPlaying.title}
                    className="size-11 rounded-xl border border-white/15 object-cover shadow-md"
                  />
                ) : (
                  <div className="flex size-11 items-center justify-center rounded-xl border border-hairline surface-inset">
                    <Music
                      className={cn(
                        'size-4',
                        nowPlaying.source === 'spotify' ? 'text-[#1DB954]' : accent.text
                      )}
                    />
                  </div>
                )}
                <span
                  title={nowPlaying.appName}
                  className={cn(
                    'absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-[#111219]',
                    nowPlaying.source === 'spotify'
                      ? nowPlaying.isPlaying
                        ? 'bg-[#1DB954]'
                        : 'bg-[#1DB954]/55'
                      : nowPlaying.isPlaying
                        ? accent.dot
                        : 'bg-white/30'
                  )}
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-xs font-bold leading-tight ink-1">
                    {nowPlaying.title}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowLyrics((v) => !v)}
                      title="Mostrar letra sincronizada"
                      className={cn(
                        'novva-press inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold',
                        showLyrics
                          ? cn(accent.border, accent.bgSoft, accent.text)
                          : 'border-hairline surface-inset ink-3 hover-ink-1'
                      )}
                    >
                      <Mic2 className="size-2.5" />
                      Letra
                    </button>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold',
                        nowPlaying.source === 'spotify'
                          ? 'bg-[#1DB954]/15 text-[#1DB954]'
                          : 'border border-hairline surface-inset ink-3'
                      )}
                    >
                      {nowPlaying.appName}
                    </span>
                  </div>
                </div>
                <div className="mt-0.5 truncate text-[11px] ink-3">
                  {nowPlaying.artist || nowPlaying.album || (nowPlaying.isPlaying ? 'Tocando agora' : 'Pausado')}
                  {nowPlaying.artist && nowPlaying.album ? (
                    <span className="ink-4"> · {nowPlaying.album}</span>
                  ) : null}
                </div>
                {Boolean(nowPlaying.durationSec && nowPlaying.durationSec > 0) && (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-track">
                      <div
                        className={cn(
                          'h-full rounded-full transition-[width] duration-500',
                          nowPlaying.source === 'spotify' ? 'bg-[#1DB954]' : accent.dot
                        )}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <span className="shrink-0 font-mono text-[9px] ink-4 tabular-nums">
                      {formatCountdown(nowPlaying.positionSec || 0)}/{formatCountdown(nowPlaying.durationSec || 0)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">
                Mídia
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider ink-4">
                Volume
              </span>
            </div>
          )}

          {showLyrics && nowPlaying && (
            <div className="relative mb-2 max-h-20 overflow-y-auto rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-[11px] leading-relaxed">
              {loadingLyrics ? (
                <span className="ink-4">Buscando letra...</span>
              ) : lyrics?.synced && lyrics.synced.length > 0 ? (
                <div className="space-y-0.5">
                  {lyrics.synced
                    .slice(Math.max(0, activeLyricIndex - 1), Math.max(4, activeLyricIndex + 4))
                    .map((line, i) => {
                      const realIdx = Math.max(0, activeLyricIndex - 1) + i;
                      const isCurr = realIdx === activeLyricIndex;
                      return (
                        <div
                          key={`${line.timeSec}-${i}`}
                          className={cn(
                            'truncate transition-colors',
                            isCurr ? cn('font-semibold', accent.text) : 'ink-3'
                          )}
                        >
                          {line.text}
                        </div>
                      );
                    })}
                </div>
              ) : lyrics?.plain ? (
                <p className="whitespace-pre-wrap ink-2">{lyrics.plain.slice(0, 600)}</p>
              ) : (
                <span className="ink-4">Letra não encontrada para esta faixa.</span>
              )}
            </div>
          )}

          <div className="relative flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-hairline surface-inset p-1">
              <button
                type="button"
                onClick={() => onMediaAction('prev')}
                aria-label="Faixa anterior"
                className="novva-press focus-ring flex size-7 items-center justify-center rounded-lg ink-2 hover:bg-white/5 hover-ink-1"
              >
                <SkipBack className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('playpause')}
                aria-label={nowPlaying?.isPlaying ? 'Pausar' : 'Reproduzir'}
                className="novva-press focus-ring flex h-7 w-9 items-center justify-center rounded-lg control-contrast shadow-xs hover:opacity-90"
              >
                {nowPlaying?.isPlaying ? (
                  <Pause className="size-3.5 fill-current" />
                ) : (
                  <Play className="size-3.5 translate-x-[0.5px] fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('next')}
                aria-label="Próxima faixa"
                className="novva-press focus-ring flex size-7 items-center justify-center rounded-lg ink-2 hover:bg-white/5 hover-ink-1"
              >
                <SkipForward className="size-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-hairline surface-inset p-1">
              <button
                type="button"
                onClick={() => onMediaAction('mute')}
                aria-label="Silenciar"
                className="novva-press focus-ring flex size-7 items-center justify-center rounded-lg ink-3 hover:bg-white/5 hover-ink-1"
              >
                <VolumeX className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('voldown')}
                aria-label="Diminuir volume"
                className="novva-press focus-ring flex size-7 items-center justify-center rounded-lg ink-3 hover:bg-white/5 hover-ink-1"
              >
                <Volume1 className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('volup')}
                aria-label="Aumentar volume"
                className="novva-press focus-ring flex size-7 items-center justify-center rounded-lg ink-3 hover:bg-white/5 hover-ink-1"
              >
                <Volume2 className="size-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Daily Habits Mini-Cards */}
        <section aria-label="Hábitos do dia" className="grid shrink-0 grid-cols-2 gap-2.5">
          {habits.map((habit) => {
            const pct = Math.min(100, Math.round((habit.current / Math.max(1, habit.target)) * 100));
            const completed = habit.current >= habit.target;
            return (
              <button
                key={habit.id}
                type="button"
                onClick={() => onIncrementHabit(habit.id)}
                className={cn(
                  'bento-card novva-press focus-ring group flex flex-col justify-between rounded-2xl border p-2.5 text-left',
                  completed
                    ? cn(accent.border, 'bg-white/[0.03]')
                    : 'border-hairline hover:border-hairline-strong'
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium ink-2 group-hover-ink-1">
                    {habit.label}
                  </span>
                  <span
                    className={cn(
                      'flex size-5 items-center justify-center rounded-full border transition-colors',
                      completed
                        ? cn('border-transparent', accent.bgSolid)
                        : 'border-hairline surface-inset ink-3 group-hover:border-hairline-strong group-hover-ink-1'
                    )}
                  >
                    {completed ? <Check className="size-3" /> : <Plus className="size-3" />}
                  </span>
                </div>

                <div className="mt-1.5 flex items-baseline gap-1 font-mono tabular-nums">
                  <span className={cn('text-base font-bold leading-none', completed ? accent.text : 'ink-1')}>
                    {habit.current}
                  </span>
                  <span className="text-[11px] ink-4">/{habit.target}</span>
                  <span className="ml-0.5 truncate font-sans text-[10px] ink-3">{habit.unit}</span>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-track">
                  <div
                    className={cn('h-full rounded-full transition-[width] duration-300', accent.dot)}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </section>
      </div>

      {/* RIGHT COLUMN: Telemetry + Actionable Tasks + Quick Dock */}
      <div className="flex min-h-0 flex-col gap-2.5 sm:col-span-7">
        {/* Live Telemetry Bento Strip */}
        <button
          type="button"
          onClick={() => onNavigate('system')}
          className="bento-card novva-press focus-ring group flex shrink-0 flex-col gap-2.5 rounded-2xl border border-hairline p-3 text-left hover:border-hairline-strong"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={cn('size-1.5 rounded-full', accent.dot)} />
              <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">
                Sistema ao vivo
              </span>
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              {topProcess && (
                <span className="hidden max-w-[175px] truncate rounded-md border border-hairline surface-inset px-2 py-0.5 font-mono text-[10px] ink-3 tabular-nums sm:inline">
                  {topProcess.name} · {topProcess.memMB}M
                </span>
              )}
              <ArrowUpRight className="size-3.5 shrink-0 ink-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover-ink-1" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 font-mono tabular-nums">
            <div className="rounded-xl border border-hairline surface-inset px-2.5 py-2">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[10px] font-medium ink-3">Saúde</span>
                <span className={cn('text-sm font-bold', accent.text)}>
                  {telemetry?.score ?? '--'}
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-track">
                <div
                  className={cn('h-full rounded-full transition-[width] duration-300', accent.dot)}
                  style={{ width: `${Math.min(100, telemetry?.score ?? 0)}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-hairline surface-inset px-2.5 py-2">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[10px] font-medium ink-3">CPU</span>
                <span className="text-sm font-bold ink-1">
                  {telemetry ? `${telemetry.cpu}%` : '--'}
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-track">
                <div
                  className="h-full rounded-full bg-sky-400/80 transition-[width] duration-300"
                  style={{ width: `${Math.min(100, telemetry?.cpu ?? 0)}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-hairline surface-inset px-2.5 py-2">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[10px] font-medium ink-3">RAM</span>
                <span className="text-sm font-bold ink-1">
                  {telemetry ? `${telemetry.ramUsedGB}G` : '--'}
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-track">
                <div
                  className="h-full rounded-full bg-amber-400/80 transition-[width] duration-300"
                  style={{ width: `${Math.min(100, telemetry?.ramPercent ?? 0)}%` }}
                />
              </div>
            </div>
          </div>
        </button>

        {/* Actionable Tasks Bento Card */}
        <section
          aria-label="Próximas tarefas"
          className="bento-card flex min-h-0 flex-1 flex-col rounded-2xl border border-hairline p-3"
        >
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">
                Próximas tarefas
              </span>
              <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold ink-2 tabular-nums">
                {allPending.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('workspace')}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium ink-3 hover-ink-1"
            >
              <span>Abrir agenda</span>
              <ArrowUpRight className="size-3" />
            </button>
          </div>

          {/* Inline quick-capture input */}
          <form
            onSubmit={handleQuickTaskSubmit}
            className="focus-within-ring mt-2.5 flex shrink-0 items-center gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-1.5"
          >
            <Plus className="size-3.5 shrink-0 ink-4" />
            <input
              type="text"
              value={quickTask}
              onChange={(e) => setQuickTask(e.target.value)}
              placeholder="Adicionar tarefa rápida..."
              className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-45 focus:outline-none"
            />
            {quickTask.trim() && (
              <button
                type="submit"
                className={cn(
                  'novva-press rounded-lg px-2 py-0.5 text-[10px] font-bold',
                  accent.bgSolid
                )}
              >
                Salvar
              </button>
            )}
          </form>

          {/* Task list or composed empty state */}
          <div className="mt-2 min-h-0 flex-1 overflow-y-auto pr-0.5">
            {pendingTasks.length === 0 ? (
              <div className="flex h-full min-h-[76px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-3 text-center">
                <CheckCircle2 className={cn('size-5 opacity-80', accent.text)} />
                <p className="mt-1.5 text-xs font-medium ink-2">Tudo em dia por aqui</p>
                <p className="mt-0.5 text-[11px] ink-4">
                  Adicione uma tarefa acima ou diga &quot;tarefa ...&quot;
                </p>
              </div>
            ) : (
              <ul
                className={cn(
                  'space-y-1',
                  privacyBlur && 'blur-sm select-none'
                )}
              >
                {pendingTasks.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="novva-press focus-ring group flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-2 py-1.5 text-left text-xs ink-1 hover:border-hairline hover:bg-white/[0.03]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-4 shrink-0 items-center justify-center rounded-[5px] border border-hairline-strong transition-colors group-hover:border-white/40">
                          <Check className="size-2.5 opacity-0 transition-opacity group-hover:opacity-40" />
                        </span>
                        <span className="truncate font-medium">{task.title}</span>
                      </span>
                      {task.time && (
                        <span className="shrink-0 rounded-md border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] ink-3 tabular-nums">
                          {task.time}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Hardware-key Quick Launch Dock */}
        <section aria-label="Atalhos de aplicativos" className="grid shrink-0 grid-cols-4 gap-2">
          {QUICK_APPS.map((app) => {
            const Icon = app.icon;
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => onLaunchApp(app.id)}
                className="bento-card novva-press focus-ring group flex items-center gap-2 rounded-xl border border-hairline px-2.5 py-2 text-left hover:border-hairline-strong hover:bg-white/[0.04]"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 transition-colors group-hover-ink-1">
                  <Icon className="size-3.5" />
                </span>
                <span className="truncate text-[11px] font-medium ink-2 group-hover-ink-1">
                  {app.label}
                </span>
              </button>
            );
          })}
        </section>
      </div>
    </div>
  );
}
