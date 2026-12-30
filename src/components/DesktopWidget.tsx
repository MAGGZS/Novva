import { Check, Droplets, Music, Pause, Play, Plus, SkipForward, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type { HabitItem, NowPlayingSnapshot, TaskItem } from '@/types/novva';

interface DesktopWidgetProps {
  accent: AccentTokens;
  clockText: string;
  dateText: string;
  nowPlaying: NowPlayingSnapshot | null;
  waterHabit?: HabitItem;
  nextTask?: TaskItem;
  onMediaAction: (action: 'playpause' | 'next') => void;
  onIncrementWater: () => void;
  onToggleTask: (id: string) => void;
  onClose: () => void;
}

export function DesktopWidget({
  accent,
  clockText,
  dateText,
  nowPlaying,
  waterHabit,
  nextTask,
  onMediaAction,
  onIncrementWater,
  onToggleTask,
  onClose,
}: DesktopWidgetProps) {
  const waterPct = waterHabit
    ? Math.min(100, Math.round((waterHabit.current / Math.max(1, waterHabit.target)) * 100))
    : 0;

  return (
    <div className="flex h-dvh w-full flex-col gap-2.5 bg-transparent p-2 select-none">
      {/* Draggable Clock Card */}
      <div className="novva-drag bento-card group relative rounded-2xl border border-hairline-strong px-3.5 py-3 shadow-xl backdrop-blur-md">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar widgets"
          className="novva-no-drag absolute right-2 top-2 flex size-5 items-center justify-center rounded-md ink-4 opacity-0 transition-opacity hover:bg-white/10 hover-ink-1 group-hover:opacity-100"
        >
          <X className="size-3" />
        </button>
        <div className="font-display text-3xl font-extrabold leading-none tracking-tight ink-1 tabular-nums">
          {clockText}
        </div>
        <div className="mt-1 text-[11px] capitalize ink-3">{dateText}</div>
      </div>

      {/* Spotify / Now Playing Mini Widget */}
      {nowPlaying && (
        <div className="bento-card flex items-center gap-2.5 rounded-2xl border border-hairline-strong p-2.5 shadow-xl backdrop-blur-md">
          {nowPlaying.coverDataUrl ? (
            <img
              src={nowPlaying.coverDataUrl}
              alt={nowPlaying.album || nowPlaying.title}
              className="size-10 shrink-0 rounded-xl border border-white/15 object-cover"
            />
          ) : (
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-hairline surface-inset">
              <Music className="size-4 text-[#1DB954]" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold ink-1">{nowPlaying.title}</div>
            <div className="truncate text-[10px] ink-3">{nowPlaying.artist || nowPlaying.appName}</div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onMediaAction('playpause')}
              aria-label={nowPlaying.isPlaying ? 'Pausar' : 'Tocar'}
              className="novva-press flex size-7 items-center justify-center rounded-lg control-contrast"
            >
              {nowPlaying.isPlaying ? (
                <Pause className="size-3 fill-current" />
              ) : (
                <Play className="size-3 translate-x-[0.5px] fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onMediaAction('next')}
              aria-label="Próxima"
              className="novva-press flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-2 hover-ink-1"
            >
              <SkipForward className="size-3" />
            </button>
          </div>
        </div>
      )}

      {/* Water Habit Widget */}
      {waterHabit && (
        <button
          type="button"
          onClick={onIncrementWater}
          className="bento-card novva-press flex items-center justify-between gap-3 rounded-2xl border border-hairline-strong px-3 py-2.5 text-left shadow-xl backdrop-blur-md hover:border-white/25"
        >
          <div className="flex items-center gap-2.5">
            <span className={cn('flex size-8 items-center justify-center rounded-xl', accent.bgSoft, accent.text)}>
              <Droplets className="size-4" />
            </span>
            <div>
              <div className="font-mono text-sm font-bold ink-1 tabular-nums">
                {waterHabit.current}/{waterHabit.target}{' '}
                <span className="font-sans text-[10px] font-normal ink-3">{waterHabit.unit}</span>
              </div>
              <div className="mt-1 h-1 w-24 overflow-hidden rounded-full bg-track">
                <div className={cn('h-full rounded-full', accent.dot)} style={{ width: `${waterPct}%` }} />
              </div>
            </div>
          </div>
          <span className="flex size-6 items-center justify-center rounded-full border border-hairline surface-inset ink-2">
            <Plus className="size-3" />
          </span>
        </button>
      )}

      {/* Next Task Widget */}
      {nextTask && (
        <button
          type="button"
          onClick={() => onToggleTask(nextTask.id)}
          className="bento-card novva-press flex items-center gap-2.5 rounded-2xl border border-hairline-strong px-3 py-2.5 text-left shadow-xl backdrop-blur-md hover:border-white/25"
        >
          <span className="flex size-4 shrink-0 items-center justify-center rounded-[5px] border border-hairline-strong">
            <Check className="size-2.5 opacity-0" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] uppercase tracking-wider ink-4">Próxima tarefa</div>
            <div className="truncate text-xs font-medium ink-1">{nextTask.title}</div>
          </div>
          {nextTask.time && (
            <span className="font-mono text-[10px] ink-3 tabular-nums">{nextTask.time}</span>
          )}
        </button>
      )}
    </div>
  );
}
