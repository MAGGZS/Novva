import { memo, useEffect, useRef, type ReactNode } from 'react';
import { Reorder } from 'motion/react';
import {
  CheckSquare,
  CloudSun,
  Cpu,
  DollarSign,
  Flame,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Terminal,
  Video,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { NovvaMascot } from '@/components/NovvaMascot';
import { IconAction } from '@/components/ui/Primitives';
import type {
  ActiveTimer,
  AssistantMood,
  BarCustomization,
  CalendarEventItem,
  CliRunStatus,
  MascotConfig,
  NowPlayingSnapshot,
  PillWidgetId,
  QuotesSnapshot,
  TabId,
  TelemetrySnapshot,
  WeatherSnapshot,
} from '@/types/novva';

export const PILL_WIDGET_CATALOG: Array<{
  id: PillWidgetId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { id: 'mascot', label: 'Mascote vivo', shortLabel: 'Mascote', description: 'Rosto animado do Novva' },
  { id: 'brand', label: 'Nome', shortLabel: 'Nome', description: 'Nome do assistente' },
  { id: 'media', label: 'Spotify / Música', shortLabel: 'Música', description: 'Capa do álbum e faixa atual' },
  { id: 'mediaControls', label: 'Controles ⏮⏯⏭', shortLabel: 'Controles', description: 'Play, pausa e faixas na ilha' },
  { id: 'cpu', label: 'CPU (%)', shortLabel: 'CPU', description: 'Uso do processador ao vivo' },
  { id: 'ram', label: 'RAM (GB)', shortLabel: 'RAM', description: 'Memória em uso' },
  { id: 'gpu', label: 'GPU (°C)', shortLabel: 'GPU', description: 'Temperatura/uso da placa' },
  { id: 'tasks', label: 'Tarefas', shortLabel: 'Tarefas', description: 'Contador de pendências' },
  { id: 'weather', label: 'Clima (°C)', shortLabel: 'Clima', description: 'Temperatura da cidade' },
  { id: 'usd', label: 'Dólar (US$)', shortLabel: 'Dólar', description: 'Cotação atual USD/BRL' },
  { id: 'date', label: 'Data curta', shortLabel: 'Data', description: 'Dia da semana e mês' },
  { id: 'clock', label: 'Relógio', shortLabel: 'Relógio', description: 'Hora atual em tempo real' },
  { id: 'mic', label: 'Microfone', shortLabel: 'Mic', description: 'Atalho de comando de voz' },
];

export const PILL_PRESETS: Array<{
  id: string;
  label: string;
  widgets: PillWidgetId[];
  mediaStyle?: BarCustomization['pillMediaStyle'];
}> = [
  {
    id: 'default',
    label: 'Padrão',
    widgets: ['mascot', 'brand', 'media', 'cpu', 'ram', 'clock', 'mic'],
    mediaStyle: 'compact',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    widgets: ['mascot', 'media', 'clock'],
    mediaStyle: 'compact',
  },
  {
    id: 'music',
    label: 'Spotify Focus',
    widgets: ['media', 'mediaControls', 'clock'],
    mediaStyle: 'full',
  },
  {
    id: 'gamer',
    label: 'Dev / Gamer',
    widgets: ['mascot', 'cpu', 'ram', 'gpu', 'tasks', 'clock', 'mic'],
    mediaStyle: 'cover-only',
  },
  {
    id: 'executive',
    label: 'Executivo',
    widgets: ['mascot', 'weather', 'usd', 'tasks', 'date', 'clock', 'mic'],
    mediaStyle: 'compact',
  },
];

const METRIC_IDS = new Set<PillWidgetId>(['cpu', 'ram', 'gpu', 'weather', 'usd', 'date']);

function formatTimerShort(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface CollapsedPillContentProps {
  bar: BarCustomization;
  accent: AccentTokens;
  mascot: MascotConfig;
  mood: AssistantMood;
  assistantName: string;
  clockText: string;
  clockWithSecondsText: string;
  dateShortText: string;
  telemetry: TelemetrySnapshot | null;
  weather: WeatherSnapshot | null;
  quotes: QuotesSnapshot | null;
  nowPlaying: NowPlayingSnapshot | null;
  openTasksCount: number;
  recording?: boolean;
  recordingSeconds?: number;
  activeTimer?: ActiveTimer | null;
  cliStatus?: CliRunStatus | null;
  upcomingMeeting?: CalendarEventItem | null;
  listening?: boolean;
  liveTranscript?: string;
  micLevel?: number;
  preview?: boolean;
  onExpand?: () => void;
  onOpenSection?: (tab: TabId) => void;
  onJoinMeeting?: (url: string) => void;
  onToggleVoice?: () => void;
  onStopRecording?: () => void;
  onMediaAction?: (action: 'playpause' | 'next' | 'prev') => void;
  onReorderWidgets?: (next: PillWidgetId[]) => void;
  onRemoveWidget?: (id: PillWidgetId) => void;
  onMeasuredWidth?: (width: number) => void;
}

export const CollapsedPillContent = memo(function CollapsedPillContent({
  bar,
  accent,
  mascot,
  mood,
  assistantName,
  clockText,
  clockWithSecondsText,
  dateShortText,
  telemetry,
  weather,
  quotes,
  nowPlaying,
  openTasksCount,
  recording = false,
  recordingSeconds = 0,
  activeTimer = null,
  cliStatus = null,
  upcomingMeeting = null,
  listening = false,
  liveTranscript = '',
  micLevel = 0,
  preview = false,
  onExpand,
  onOpenSection,
  onJoinMeeting,
  onToggleVoice,
  onStopRecording,
  onMediaAction,
  onReorderWidgets,
  onRemoveWidget,
  onMeasuredWidth,
}: CollapsedPillContentProps) {
  const measureRef = useRef<HTMLDivElement | null>(null);
  const lastReportedRef = useRef<number>(0);

  const widgets = bar.pillWidgets && bar.pillWidgets.length > 0 ? bar.pillWidgets : [];
  const mediaStyle = bar.pillMediaStyle || 'compact';
  const dividerStyle = bar.pillDivider || 'dot';
  const customText = (bar.pillCustomText || '').trim();
  const effectiveHeight =
    bar.shape === 'capsule' ? Math.max(30, bar.collapsedHeight - 5) : bar.collapsedHeight;
  const horizontalPad = bar.shape === 'capsule' ? 28 : 24;

  // Measure real intrinsic width via ResizeObserver so pillAutoWidth fits components pixel-accurately
  useEffect(() => {
    if (!onMeasuredWidth || preview || listening) return;
    const el = measureRef.current;
    if (!el) return;

    const report = () => {
      const contentW = Math.ceil(el.scrollWidth);
      const total = contentW + horizontalPad + 4;
      if (Math.abs(total - lastReportedRef.current) >= 2) {
        lastReportedRef.current = total;
        onMeasuredWidth(total);
      }
    };

    report();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(report) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  });

  // Reference Video 2 live voice strip when listening on the collapsed notch
  if (listening && !preview) {
    return (
      <div
        style={{ height: effectiveHeight }}
        className="flex items-center justify-between gap-2.5 whitespace-nowrap px-3"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <NovvaMascot
            mood="listening"
            config={mascot}
            size={Math.max(19, Math.min(26, effectiveHeight - 12))}
          />
          <span className="size-2 shrink-0 animate-pulse rounded-full bg-rose-500" />
          <span className="min-w-0 flex-1 truncate text-xs font-medium ink-1">
            {liveTranscript.trim() || 'Fale...'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span aria-label="Captando áudio" className="inline-flex h-4 items-end gap-0.5">
            {[0.45, 0.85, 1, 0.7, 0.5].map((mult, idx) => (
              <span
                key={idx}
                className="h-4 w-0.5 origin-bottom rounded-full bg-rose-400 transition-transform duration-75"
                style={{
                  transform: `scaleY(${Math.max(0.2, Math.min(1, 0.22 + micLevel * 0.78 * mult))})`,
                }}
              />
            ))}
          </span>
          <button
            type="button"
            onClick={() => onToggleVoice?.()}
            aria-label="Cancelar voz"
            className="novva-press flex size-5 items-center justify-center rounded-full border border-hairline surface-inset ink-3 hover:border-rose-400/50 hover:text-rose-300"
          >
            <X className="size-3" />
          </button>
        </div>
      </div>
    );
  }

  // Sample fallback data strictly for the live customizer preview
  const effectiveMedia: NowPlayingSnapshot | null =
    nowPlaying ||
    (preview
      ? {
          source: 'spotify',
          appName: 'Spotify',
          title: 'Só Quero Ver',
          artist: 'BK',
          album: 'DLRE',
          isPlaying: true,
          coverDataUrl: null,
          updatedAt: Date.now(),
        }
      : null);

  const effectiveCpu = telemetry?.cpu ?? (preview ? 24 : null);
  const effectiveRam = telemetry?.ramUsedGB ?? (preview ? 5.1 : null);
  const effectiveGpuTemp = telemetry?.gpu?.tempC ?? (preview ? 52 : null);
  const effectiveTempC = weather?.tempC ?? (preview ? 28 : null);
  const effectiveUsd = quotes?.usdBrl ?? (preview ? 5.68 : null);

  const renderedEntries: Array<{ id: string; isMetric: boolean; node: ReactNode }> = [];

  for (const id of widgets) {
    if (id === 'mascot') {
      renderedEntries.push({
        id,
        isMetric: false,
        node: (
          <button
            type="button"
            onClick={() => onExpand?.()}
            className="focus-ring flex shrink-0 items-center rounded-lg p-0.5"
            aria-label={`Expandir ${assistantName}`}
          >
            <NovvaMascot
              mood={mood}
              config={mascot}
              size={Math.max(19, Math.min(28, effectiveHeight - 12))}
            />
          </button>
        ),
      });
      continue;
    }

    if (id === 'brand') {
      renderedEntries.push({
        id,
        isMetric: false,
        node: (
          <button
            type="button"
            onClick={() => onExpand?.()}
            className="focus-ring shrink-0 rounded-md px-0.5 font-display text-xs font-bold ink-1"
            aria-label={`Expandir ${assistantName}`}
          >
            {assistantName}
          </button>
        ),
      });
      continue;
    }

    if (id === 'media') {
      if (!effectiveMedia) continue;
      const isSpotify = effectiveMedia.source === 'spotify';
      renderedEntries.push({
        id,
        isMetric: false,
        node: (
          <button
            type="button"
            onClick={() => (onOpenSection ? onOpenSection('now') : onExpand?.())}
            title={`${effectiveMedia.title}${effectiveMedia.artist ? ` — ${effectiveMedia.artist}` : ''} (${effectiveMedia.appName})`}
            className={cn(
              'novva-press focus-ring flex min-w-0 items-center gap-1.5 rounded-full border border-hairline surface-inset text-left hover:border-hairline-strong',
              mediaStyle === 'cover-only' ? 'p-0.5' : 'py-0.5 pl-0.5 pr-2'
            )}
          >
            <span className="relative shrink-0">
              {effectiveMedia.coverDataUrl ? (
                <img
                  src={effectiveMedia.coverDataUrl}
                  alt={effectiveMedia.album || effectiveMedia.title}
                  className="size-5 rounded-full object-cover ring-1 ring-white/15"
                />
              ) : (
                <span
                  className={cn(
                    'flex size-5 items-center justify-center rounded-full',
                    isSpotify ? 'bg-[#1DB954]/20 text-[#1DB954]' : cn(accent.bgSoft, accent.text)
                  )}
                >
                  <Music className="size-2.5" />
                </span>
              )}
              {mediaStyle === 'cover-only' && effectiveMedia.isPlaying && (
                <span
                  className={cn(
                    'absolute -bottom-0.5 -right-0.5 size-2 rounded-full border border-[#050508]',
                    isSpotify ? 'bg-[#1DB954]' : accent.dot
                  )}
                />
              )}
            </span>

            {mediaStyle !== 'cover-only' && (
              <span
                className={cn(
                  'truncate text-[11px] font-medium ink-1',
                  mediaStyle === 'full' ? 'max-w-[164px]' : 'max-w-[104px]'
                )}
              >
                {effectiveMedia.title}
                {mediaStyle === 'full' && effectiveMedia.artist ? (
                  <span className="font-normal ink-3"> · {effectiveMedia.artist}</span>
                ) : null}
              </span>
            )}

            {mediaStyle !== 'cover-only' && effectiveMedia.isPlaying && (
              <span
                className={cn(
                  'size-1.5 shrink-0 animate-pulse rounded-full',
                  isSpotify ? 'bg-[#1DB954]' : accent.dot
                )}
              />
            )}
          </button>
        ),
      });
      continue;
    }

    if (id === 'mediaControls') {
      renderedEntries.push({
        id,
        isMetric: false,
        node: (
          <div className="flex shrink-0 items-center gap-0.5 rounded-full border border-hairline surface-inset p-0.5">
            <button
              type="button"
              onClick={() => onMediaAction?.('prev')}
              aria-label="Faixa anterior"
              className="novva-press flex size-5 items-center justify-center rounded-full ink-3 hover:bg-white/10 hover-ink-1"
            >
              <SkipBack className="size-2.5" />
            </button>
            <button
              type="button"
              onClick={() => onMediaAction?.('playpause')}
              aria-label={effectiveMedia?.isPlaying ? 'Pausar' : 'Reproduzir'}
              className="novva-press flex size-5 items-center justify-center rounded-full control-contrast"
            >
              {effectiveMedia?.isPlaying ? (
                <Pause className="size-2.5 fill-current" />
              ) : (
                <Play className="size-2.5 translate-x-[0.5px] fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onMediaAction?.('next')}
              aria-label="Próxima faixa"
              className="novva-press flex size-5 items-center justify-center rounded-full ink-3 hover:bg-white/10 hover-ink-1"
            >
              <SkipForward className="size-2.5" />
            </button>
          </div>
        ),
      });
      continue;
    }

    if (id === 'cpu') {
      if (effectiveCpu === null) continue;
      renderedEntries.push({
        id,
        isMetric: true,
        node: (
          <button
            type="button"
            onClick={() => (onOpenSection ? onOpenSection('system') : onExpand?.())}
            title="Uso de CPU"
            aria-label={`CPU ${effectiveCpu}%`}
            className="focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded font-mono text-[11px] ink-3 hover-ink-1 tabular-nums"
          >
            <Cpu className="size-3 opacity-60" />
            {effectiveCpu}%
          </button>
        ),
      });
      continue;
    }

    if (id === 'ram') {
      if (effectiveRam === null) continue;
      renderedEntries.push({
        id,
        isMetric: true,
        node: (
          <button
            type="button"
            onClick={() => (onOpenSection ? onOpenSection('system') : onExpand?.())}
            title="Memória RAM em uso"
            aria-label={`Memória RAM ${effectiveRam} gigabytes`}
            className="focus-ring shrink-0 whitespace-nowrap rounded font-mono text-[11px] ink-3 hover-ink-1 tabular-nums"
          >
            {effectiveRam}G
          </button>
        ),
      });
      continue;
    }

    if (id === 'gpu') {
      if (effectiveGpuTemp === null) continue;
      renderedEntries.push({
        id,
        isMetric: true,
        node: (
          <button
            type="button"
            onClick={() => (onOpenSection ? onOpenSection('system') : onExpand?.())}
            title="Temperatura da GPU"
            aria-label={`GPU ${effectiveGpuTemp} graus`}
            className="focus-ring inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded font-mono text-[11px] ink-3 hover-ink-1 tabular-nums"
          >
            <Flame className="size-3 text-amber-400/80" />
            {effectiveGpuTemp}°
          </button>
        ),
      });
      continue;
    }

    if (id === 'tasks') {
      renderedEntries.push({
        id,
        isMetric: false,
        node: (
          <button
            type="button"
            onClick={() => (onOpenSection ? onOpenSection('tasks') : onExpand?.())}
            title="Tarefas pendentes"
            aria-label={`${openTasksCount} tarefas pendentes`}
            className="novva-press focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-hairline surface-inset px-2 py-0.5 font-mono text-[11px] font-semibold ink-2 hover:border-hairline-strong hover-ink-1 tabular-nums"
          >
            <CheckSquare className={cn('size-3', accent.text)} />
            {openTasksCount}
          </button>
        ),
      });
      continue;
    }

    if (id === 'weather') {
      if (effectiveTempC === null) continue;
      renderedEntries.push({
        id,
        isMetric: true,
        node: (
          <button
            type="button"
            onClick={() => (onOpenSection ? onOpenSection('now') : onExpand?.())}
            title={weather ? `${weather.city}: ${weather.condition}` : 'Clima'}
            aria-label={`Clima ${effectiveTempC} graus`}
            className="focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded font-mono text-[11px] ink-2 hover-ink-1 tabular-nums"
          >
            <CloudSun className={cn('size-3', accent.text)} />
            {effectiveTempC}°
          </button>
        ),
      });
      continue;
    }

    if (id === 'usd') {
      if (effectiveUsd === null) continue;
      renderedEntries.push({
        id,
        isMetric: true,
        node: (
          <button
            type="button"
            onClick={() => (onOpenSection ? onOpenSection('now') : onExpand?.())}
            title="Cotação do Dólar"
            aria-label={`Dólar ${effectiveUsd.toFixed(2)} reais`}
            className="focus-ring inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded font-mono text-[11px] ink-3 hover-ink-1 tabular-nums"
          >
            <DollarSign className="size-3 opacity-65" />
            {effectiveUsd.toFixed(2)}
          </button>
        ),
      });
      continue;
    }

    if (id === 'date') {
      renderedEntries.push({
        id,
        isMetric: true,
        node: (
          <button
            type="button"
            onClick={() => (onOpenSection ? onOpenSection('now') : onExpand?.())}
            aria-label={`Data ${dateShortText}`}
            className="focus-ring shrink-0 whitespace-nowrap rounded text-[11px] capitalize ink-3 hover-ink-1"
          >
            {dateShortText}
          </button>
        ),
      });
      continue;
    }

    if (id === 'clock') {
      renderedEntries.push({
        id,
        isMetric: false,
        node: (
          <button
            type="button"
            onClick={() => onExpand?.()}
            aria-label={`Hora atual ${clockText}`}
            className="focus-ring shrink-0 whitespace-nowrap rounded font-mono text-xs font-semibold ink-1 tabular-nums"
          >
            {bar.pillClockSeconds ? clockWithSecondsText : clockText}
          </button>
        ),
      });
      continue;
    }

    if (id === 'mic') {
      renderedEntries.push({
        id,
        isMetric: false,
        node: preview ? (
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-hairline surface-panel ink-2">
            <Mic className="size-3.5" />
          </span>
        ) : (
          <IconAction
            size="xs"
            label={listening ? 'Parar voz' : 'Falar comando'}
            onClick={() => onToggleVoice?.()}
            active={listening}
            accent={accent}
          >
            {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
          </IconAction>
        ),
      });
    }
  }

  const isAutoFit = bar.pillAutoWidth !== false;

  return (
    <div
      style={{ height: effectiveHeight }}
      className={cn(
        'flex flex-nowrap items-center whitespace-nowrap',
        isAutoFit ? 'justify-center' : 'justify-between',
        bar.shape === 'capsule' ? 'px-3.5' : 'px-3'
      )}
    >
      <div
        ref={measureRef}
        className={cn(
          'flex flex-nowrap items-center gap-2 whitespace-nowrap',
          isAutoFit ? 'w-max' : 'w-full justify-between'
        )}
      >
        {renderedEntries.length === 0 && !customText && !recording && !activeTimer && !listening ? (
          <button
            type="button"
            onClick={() => onExpand?.()}
            aria-label={`Expandir ${assistantName}`}
            className="mx-auto flex items-center gap-2 rounded-full px-3 py-1"
          >
            <span className={cn('size-2 rounded-full', accent.dot)} />
          </button>
        ) : (
          <div
            className={cn(
              'flex flex-nowrap items-center gap-2 whitespace-nowrap',
              isAutoFit ? 'w-max' : 'min-w-0 flex-1 justify-between'
            )}
          >
            {onReorderWidgets ? (
              <div className="flex flex-nowrap items-center gap-2 whitespace-nowrap">
                <Reorder.Group
                  axis="x"
                  values={renderedEntries.map((e) => e.id as PillWidgetId)}
                  onReorder={onReorderWidgets}
                  as="div"
                  className="flex flex-nowrap items-center gap-1.5"
                >
                  {renderedEntries.map((entry, idx) => {
                    const prev = idx > 0 ? renderedEntries[idx - 1] : null;
                    const showSep =
                      dividerStyle !== 'none' &&
                      prev &&
                      (entry.isMetric || prev.isMetric) &&
                      METRIC_IDS.has(entry.id as PillWidgetId) &&
                      METRIC_IDS.has(prev.id as PillWidgetId);

                    return (
                      <Reorder.Item
                        key={entry.id}
                        value={entry.id as PillWidgetId}
                        as="div"
                        whileDrag={{ scale: 1.07, zIndex: 30 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                        title="Segure e arraste para reorganizar"
                        className="group/pill-item relative flex shrink-0 cursor-grab select-none items-center gap-1.5 rounded-full px-0.5 py-0.5 transition-colors hover:bg-white/[0.06] active:cursor-grabbing"
                      >
                        <div className="pointer-events-none flex items-center gap-1.5">
                          {showSep &&
                            (dividerStyle === 'dot' ? (
                              <span aria-hidden="true" className="select-none text-[11px] ink-4">
                                ·
                              </span>
                            ) : (
                              <span aria-hidden="true" className="h-3 w-px bg-white/15" />
                            ))}
                          {entry.node}
                        </div>
                        {onRemoveWidget && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveWidget(entry.id as PillWidgetId);
                            }}
                            aria-label={`Remover ${entry.id}`}
                            className="absolute -right-1.5 -top-1.5 z-20 flex size-4 items-center justify-center rounded-full border border-hairline-strong surface-raised ink-2 opacity-0 shadow-sm transition-opacity hover:border-rose-400/60 hover:bg-rose-500 hover:text-white group-hover/pill-item:opacity-100 group-focus-within/pill-item:opacity-100"
                          >
                            <X className="size-2.5" />
                          </button>
                        )}
                      </Reorder.Item>
                    );
                  })}
                </Reorder.Group>

                {customText && (
                  <span className="max-w-[120px] shrink-0 truncate rounded-full border border-hairline surface-inset px-2 py-0.5 text-[11px] font-medium ink-2">
                    {customText}
                  </span>
                )}
              </div>
            ) : (
              <div
                className={cn(
                  'flex flex-nowrap items-center gap-2 whitespace-nowrap',
                  !isAutoFit && 'min-w-0 flex-1 justify-between'
                )}
              >
                {renderedEntries.map((entry, idx) => {
                  const prev = idx > 0 ? renderedEntries[idx - 1] : null;
                  const showSep =
                    dividerStyle !== 'none' &&
                    prev &&
                    (entry.isMetric || prev.isMetric) &&
                    METRIC_IDS.has(entry.id as PillWidgetId) &&
                    METRIC_IDS.has(prev.id as PillWidgetId);

                  return (
                    <div key={entry.id} className="flex shrink-0 items-center gap-2">
                      {showSep &&
                        (dividerStyle === 'dot' ? (
                          <span aria-hidden="true" className="select-none text-[11px] ink-4">
                            ·
                          </span>
                        ) : (
                          <span aria-hidden="true" className="h-3 w-px bg-white/15" />
                        ))}
                      {entry.node}
                    </div>
                  );
                })}

                {customText && (
                  <span className="max-w-[120px] shrink-0 truncate rounded-full border border-hairline surface-inset px-2 py-0.5 text-[11px] font-medium ink-2">
                    {customText}
                  </span>
                )}
              </div>
            )}

            {/* Live transient status pills (recording / CLI agent / upcoming meeting / timer / voice capture) */}
            {(recording || activeTimer || listening || cliStatus?.running || upcomingMeeting) && (
              <div className="flex shrink-0 items-center gap-1.5">
                {cliStatus?.running && (
                  <button
                    type="button"
                    onClick={() => onOpenSection?.('studio')}
                    title={`${cliStatus.cli.toUpperCase()}: ${cliStatus.prompt}`}
                    className={cn(
                      'novva-press inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold',
                      accent.border,
                      accent.bgSoft,
                      accent.text
                    )}
                  >
                    <Terminal className="size-2.5 animate-pulse" />
                    {cliStatus.cli.toUpperCase()}
                  </button>
                )}

                {upcomingMeeting?.meetingUrl && !recording && (
                  <button
                    type="button"
                    onClick={() => onJoinMeeting?.(upcomingMeeting.meetingUrl!)}
                    title={`Entrar em: ${upcomingMeeting.title}`}
                    className={cn(
                      'novva-press inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold',
                      accent.bgSolid
                    )}
                  >
                    <Video className="size-2.5" />
                    Entrar
                  </button>
                )}

                {recording && (
                  <button
                    type="button"
                    onClick={() => onStopRecording?.()}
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
                      'shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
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
                        className={cn('h-4 w-0.5 origin-bottom rounded-full transition-transform duration-75', accent.dot)}
                        style={{
                          transform: `scaleY(${Math.max(0.2, Math.min(1, 0.2 + micLevel * 0.8 * mult))})`,
                        }}
                      />
                    ))}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
