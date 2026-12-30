import type { FormEvent } from 'react';
import {
  ArrowRight,
  Bell,
  CheckSquare,
  Droplets,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  Send,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type {
  ActiveTimer,
  ChatMessage,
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
  userName?: string;
  assistantName?: string;
  clockText: string;
  dateText: string;
  telemetry: TelemetrySnapshot | null;
  weather: WeatherSnapshot | null;
  quotes?: QuotesSnapshot | null;
  nowPlaying?: NowPlayingSnapshot | null;
  messages?: ChatMessage[];
  tasks: TaskItem[];
  remindersCount?: number;
  habits: HabitItem[];
  activeTimer: ActiveTimer | null;
  prompt?: string;
  listening?: boolean;
  privacyBlur: boolean;
  onPromptChange?: (v: string) => void;
  onSubmitPrompt?: (e: FormEvent) => void;
  onToggleVoice?: () => void;
  onRunRoutine: () => void;
  onIncrementHabit: (id: string) => void;
  onAddTask: (title: string) => void;
  onToggleTask: (id: string) => void;
  onStartPomodoro: () => void;
  onMediaAction: (action: 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown') => void;
  onLaunchApp: (appId: string) => void;
  onNavigate: (tab: TabId) => void;
}

export function NowView({
  accent,
  userName = 'Você',
  assistantName = 'Novva',
  telemetry,
  nowPlaying,
  messages = [],
  tasks,
  remindersCount = 0,
  habits,
  prompt = '',
  listening = false,
  privacyBlur,
  onPromptChange,
  onSubmitPrompt,
  onToggleVoice,
  onMediaAction,
  onLaunchApp,
  onNavigate,
}: NowViewProps) {
  const recentMessages = messages.slice(-4);
  const openTasks = tasks.filter((t) => !t.done).length;
  const doneHabits = habits.filter((h) => h.current >= h.target).length;
  const progressPct =
    nowPlaying && nowPlaying.durationSec && nowPlaying.durationSec > 0
      ? Math.min(100, Math.round(((nowPlaying.positionSec || 0) / nowPlaying.durationSec) * 100))
      : 0;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Greeting Header — identical to Reference Video 2 (frame_003) */}
      <div className="shrink-0">
        <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight ink-1">
          Olá, {userName}!
        </h2>
        <p className="mt-0.5 text-xs ink-3">
          Escreva, fale ou diga &quot;Ei, {assistantName}&quot;
        </p>

        {/* Wide Pill Ask Input */}
        {onSubmitPrompt && onPromptChange && (
          <form
            onSubmit={onSubmitPrompt}
            className="focus-within-ring mt-2.5 flex items-center gap-2 rounded-2xl border border-hairline surface-inset py-1.5 pl-4 pr-1.5"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              placeholder={`Escreva ou fale com ${assistantName}...`}
              className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-45 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!prompt.trim()}
              aria-label="Enviar comando"
              className="novva-press flex size-7 shrink-0 items-center justify-center rounded-full border border-hairline surface-panel ink-2 hover-ink-1 disabled:opacity-35"
            >
              <Send className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleVoice}
              aria-label={listening ? 'Parar escuta' : 'Falar comando'}
              className={cn(
                'novva-press flex size-7 shrink-0 items-center justify-center rounded-full shadow-xs',
                accent.bgSolid
              )}
            >
              {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
            </button>
          </form>
        )}
      </div>

      {/* Main 2-Column Stage: Recent Conversation (Left) + Spotify Deck (Right) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-12">
        {/* Left: Live Recent Chat Card */}
        <button
          type="button"
          onClick={() => onNavigate('chat')}
          className="bento-card focus-ring group flex min-h-0 flex-col justify-between overflow-hidden rounded-2xl border border-hairline p-3 text-left hover:border-hairline-strong sm:col-span-7"
        >
          <div className={cn('min-h-0 flex-1 space-y-2 overflow-hidden', privacyBlur && 'blur-sm select-none')}>
            {recentMessages.length === 0 ? (
              <div className="flex h-full flex-col items-start justify-center gap-1.5 px-1">
                <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold', accent.bgSoft, accent.text)}>
                  Pronto para ajudar
                </span>
                <p className="text-xs font-medium ink-2">
                  Peça para abrir o Spotify, verificar seu PC, criar tarefas ou guardar algo na memória.
                </p>
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ink-3 group-hover-ink-1">
                  Abrir conversa <ArrowRight className="size-3" />
                </span>
              </div>
            ) : (
              recentMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}
                >
                  <div
                    className={cn(
                      'max-w-[88%] rounded-xl px-2.5 py-1.5 text-[11px] leading-snug',
                      msg.role === 'user'
                        ? cn('border', accent.border, accent.bgSoft, 'ink-1')
                        : 'surface-inset ink-2'
                    )}
                  >
                    <p className="line-clamp-2">{msg.content}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </button>

        {/* Right: Spotify / Media Card like Reference Video 2 */}
        <section
          aria-label="Player de música"
          className="bento-card relative flex min-h-0 flex-col justify-between overflow-hidden rounded-2xl border border-hairline p-3 sm:col-span-5"
        >
          <div className="flex items-center gap-2.5">
            {nowPlaying?.coverDataUrl ? (
              <img
                src={nowPlaying.coverDataUrl}
                alt={nowPlaying.title}
                className="size-11 shrink-0 rounded-xl border border-white/15 object-cover shadow-md"
              />
            ) : (
              <button
                type="button"
                onClick={() => onLaunchApp('spotify')}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-hairline bg-[#1DB954]/15 text-[#1DB954]"
              >
                <Music className="size-5" />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold ink-1">
                {nowPlaying?.title || 'Spotify'}
              </div>
              <div className="mt-0.5 truncate text-[11px] ink-3">
                {nowPlaying?.artist || 'Toque algo para controlar'}
              </div>
            </div>
          </div>

          <div className="my-2 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onMediaAction('prev')}
              aria-label="Faixa anterior"
              className="novva-press flex size-8 items-center justify-center rounded-full border border-hairline surface-inset ink-2 hover-ink-1"
            >
              <SkipBack className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMediaAction('playpause')}
              aria-label={nowPlaying?.isPlaying ? 'Pausar' : 'Tocar'}
              className="novva-press flex size-10 items-center justify-center rounded-full control-contrast shadow-md hover:opacity-90"
            >
              {nowPlaying?.isPlaying ? (
                <Pause className="size-4 fill-current" />
              ) : (
                <Play className="size-4 translate-x-[0.5px] fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onMediaAction('next')}
              aria-label="Próxima faixa"
              className="novva-press flex size-8 items-center justify-center rounded-full border border-hairline surface-inset ink-2 hover-ink-1"
            >
              <SkipForward className="size-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onMediaAction('voldown')}
              aria-label="Abaixar volume"
              className="ink-3 hover-ink-1"
            >
              <Volume1 className="size-3.5" />
            </button>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-track">
              <div
                className={cn('h-full rounded-full transition-[width] duration-300', accent.dot)}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => onMediaAction('volup')}
              aria-label="Aumentar volume"
              className="ink-3 hover-ink-1"
            >
              <Volume2 className="size-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Compact Status Cards (Lembretes · Tarefas · Hábitos / PC) */}
      <div className="grid shrink-0 grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('reminders')}
          className="bento-card novva-press flex items-center justify-between rounded-2xl border border-hairline px-3 py-2.5 text-left hover:border-hairline-strong"
        >
          <div>
            <div className="font-display text-lg font-extrabold leading-none ink-1 tabular-nums">
              {remindersCount}
            </div>
            <div className="mt-1 text-[10px] ink-3">lembretes</div>
          </div>
          <span className="flex size-7 items-center justify-center rounded-xl bg-rose-500/18 text-rose-400">
            <Bell className="size-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="bento-card novva-press flex items-center justify-between rounded-2xl border border-hairline px-3 py-2.5 text-left hover:border-hairline-strong"
        >
          <div>
            <div className="font-display text-lg font-extrabold leading-none ink-1 tabular-nums">
              {openTasks}
            </div>
            <div className="mt-1 text-[10px] ink-3">tarefas abertas</div>
          </div>
          <span className="flex size-7 items-center justify-center rounded-xl bg-emerald-500/18 text-emerald-400">
            <CheckSquare className="size-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('habits')}
          className="bento-card novva-press flex items-center justify-between rounded-2xl border border-hairline px-3 py-2.5 text-left hover:border-hairline-strong"
        >
          <div>
            <div className="font-display text-lg font-extrabold leading-none ink-1 tabular-nums">
              {doneHabits}/{habits.length}
            </div>
            <div className="mt-1 text-[10px] ink-3">
              hábitos{telemetry ? ` · CPU ${telemetry.cpu}%` : ''}
            </div>
          </div>
          <span className="flex size-7 items-center justify-center rounded-xl bg-sky-500/18 text-sky-400">
            <Droplets className="size-3.5" />
          </span>
        </button>
      </div>
    </div>
  );
}
