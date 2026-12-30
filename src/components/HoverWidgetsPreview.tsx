import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Reorder, motion } from 'motion/react';
import {
  Activity,
  AppWindow,
  Check,
  CheckSquare,
  Clock,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Code2,
  Cpu,
  DollarSign,
  ExternalLink,
  Flame,
  Globe,
  GripVertical,
  Mic,
  MicOff,
  Music,
  PanelTopOpen,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Terminal,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type {
  ActiveTimer,
  AssistantMood,
  BarCustomization,
  HoverWidgetConfig,
  HoverWidgetId,
  MascotConfig,
  NowPlayingSnapshot,
  QuotesSnapshot,
  TabId,
  TaskItem,
  TelemetrySnapshot,
  WeatherSnapshot,
  WindowSectionId,
} from '@/types/novva';
import { NovvaMascot, MASCOT_MOOD_LABELS } from '@/components/NovvaMascot';

export interface HoverWidgetMeta {
  id: HoverWidgetId;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
  defaultSize: 'compact' | 'wide';
  icon: typeof Music;
}

export const HOVER_WIDGET_CATALOG: HoverWidgetMeta[] = [
  {
    id: 'spotify',
    label: 'Spotify / Música',
    shortLabel: 'Spotify',
    description: 'Capa do álbum, faixa atual, progresso e controles rápidos',
    badgeColor: 'bg-[#1DB954]/15 text-[#1DB954]',
    defaultSize: 'wide',
    icon: Music,
  },
  {
    id: 'weather',
    label: 'Clima agora',
    shortLabel: 'Clima',
    description: 'Temperatura, condição do céu e cidade em tempo real',
    badgeColor: 'surface-inset border border-hairline ink-2',
    defaultSize: 'compact',
    icon: CloudSun,
  },
  {
    id: 'memory',
    label: 'Memória & CPU',
    shortLabel: 'Memória',
    description: 'Uso de RAM, CPU, nota de saúde e verificação rápida do PC',
    badgeColor: 'surface-inset border border-hairline ink-2',
    defaultSize: 'compact',
    icon: Cpu,
  },
  {
    id: 'tasks',
    label: 'Tarefas rápidas',
    shortLabel: 'Tarefas',
    description: 'Próximas pendências com conclusão em 1 clique',
    badgeColor: 'surface-inset border border-hairline ink-2',
    defaultSize: 'compact',
    icon: CheckSquare,
  },
  {
    id: 'clock',
    label: 'Relógio & Foco',
    shortLabel: 'Relógio',
    description: 'Hora, data e botão instantâneo de Pomodoro 25m',
    badgeColor: 'surface-inset border border-hairline ink-2',
    defaultSize: 'compact',
    icon: Clock,
  },
  {
    id: 'quotes',
    label: 'Cotações',
    shortLabel: 'Cotações',
    description: 'Dólar, Euro e Bitcoin atualizados ao vivo',
    badgeColor: 'surface-inset border border-hairline ink-2',
    defaultSize: 'compact',
    icon: DollarSign,
  },
  {
    id: 'quickActions',
    label: 'Ações & Voz',
    shortLabel: 'Ações',
    description: 'Botão de falar com o agente + atalhos rápidos de apps',
    badgeColor: 'surface-inset border border-hairline ink-2',
    defaultSize: 'wide',
    icon: Zap,
  },
];

export const HOVER_WIDGET_PRESETS: Array<{
  id: string;
  label: string;
  columns: 2 | 3;
  widgets: HoverWidgetConfig[];
}> = [
  {
    id: 'default',
    label: 'Padrão',
    columns: 3,
    widgets: [
      { id: 'spotify', enabled: true, size: 'wide' },
      { id: 'weather', enabled: true, size: 'compact' },
      { id: 'memory', enabled: true, size: 'compact' },
      { id: 'tasks', enabled: true, size: 'compact' },
      { id: 'clock', enabled: true, size: 'compact' },
      { id: 'quickActions', enabled: false, size: 'wide' },
      { id: 'quotes', enabled: false, size: 'compact' },
    ],
  },
  {
    id: 'media-pc',
    label: 'Spotify & PC',
    columns: 3,
    widgets: [
      { id: 'spotify', enabled: true, size: 'wide' },
      { id: 'memory', enabled: true, size: 'compact' },
      { id: 'weather', enabled: true, size: 'compact' },
      { id: 'quickActions', enabled: true, size: 'wide' },
      { id: 'tasks', enabled: false, size: 'compact' },
      { id: 'clock', enabled: false, size: 'compact' },
      { id: 'quotes', enabled: false, size: 'compact' },
    ],
  },
  {
    id: 'productivity',
    label: 'Produtividade',
    columns: 3,
    widgets: [
      { id: 'tasks', enabled: true, size: 'wide' },
      { id: 'clock', enabled: true, size: 'compact' },
      { id: 'weather', enabled: true, size: 'compact' },
      { id: 'memory', enabled: true, size: 'compact' },
      { id: 'quotes', enabled: true, size: 'compact' },
      { id: 'spotify', enabled: false, size: 'wide' },
      { id: 'quickActions', enabled: false, size: 'wide' },
    ],
  },
  {
    id: 'minimal',
    label: 'Compacto',
    columns: 2,
    widgets: [
      { id: 'spotify', enabled: true, size: 'wide' },
      { id: 'weather', enabled: true, size: 'compact' },
      { id: 'memory', enabled: true, size: 'compact' },
      { id: 'tasks', enabled: false, size: 'compact' },
      { id: 'clock', enabled: false, size: 'compact' },
      { id: 'quotes', enabled: false, size: 'compact' },
      { id: 'quickActions', enabled: false, size: 'wide' },
    ],
  },
];

function formatShortTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function WeatherGlyph({ condition, className }: { condition?: string; className?: string }) {
  const low = (condition || '').toLowerCase();
  if (low.includes('tempestade') || low.includes('trov')) return <CloudLightning className={className} />;
  if (low.includes('chuva') || low.includes('garoa')) return <CloudRain className={className} />;
  if (low.includes('limpo') || low.includes('sol')) return <Sun className={className} />;
  if (low.includes('nublado')) return <Cloud className={className} />;
  return <CloudSun className={className} />;
}

interface HoverWidgetsPreviewProps {
  bar: BarCustomization;
  accent: AccentTokens;
  mascot: MascotConfig;
  mood: AssistantMood;
  assistantName: string;
  clockText: string;
  dateText: string;
  telemetry: TelemetrySnapshot | null;
  weather: WeatherSnapshot | null;
  quotes: QuotesSnapshot | null;
  nowPlaying: NowPlayingSnapshot | null;
  tasks: TaskItem[];
  activeTimer: ActiveTimer | null;
  listening: boolean;
  privacyBlur: boolean;
  previewMode?: boolean;
  singleCardId?: HoverWidgetId;
  onMediaAction?: (action: 'playpause' | 'next' | 'prev') => void;
  onToggleTask?: (id: string) => void;
  onStartPomodoro?: () => void;
  onToggleVoice?: () => void;
  onLaunchApp?: (target: string) => void;
  onOpenPanel?: (tab?: TabId) => void;
  onOpenSettingsWindow?: (section?: WindowSectionId) => void;
  onReorderWidgets?: (nextEnabledOrder: HoverWidgetId[]) => void;
  onToggleWidgetSize?: (id: HoverWidgetId) => void;
  onRemoveWidget?: (id: HoverWidgetId) => void;
}

export const HoverWidgetsPreview = memo(function HoverWidgetsPreview({
  bar,
  accent,
  mascot,
  mood,
  assistantName,
  clockText,
  dateText,
  telemetry,
  weather,
  quotes,
  nowPlaying,
  tasks,
  activeTimer,
  listening,
  privacyBlur,
  previewMode = false,
  singleCardId,
  onMediaAction,
  onToggleTask,
  onStartPomodoro,
  onToggleVoice,
  onLaunchApp,
  onOpenPanel,
  onOpenSettingsWindow,
  onReorderWidgets,
  onToggleWidgetSize,
  onRemoveWidget,
}: HoverWidgetsPreviewProps) {
  const configured = bar.hoverWidgets && bar.hoverWidgets.length > 0 ? bar.hoverWidgets : [];
  const baseEnabled = configured.filter((w) => w.enabled);
  const layoutMode = bar.hoverPreviewLayout || 'row';
  const isRowLayout = layoutMode === 'row';
  const columns = bar.hoverPreviewColumns === 2 ? 2 : 3;
  const interactiveArrange = Boolean(previewMode && onReorderWidgets);

  // Local draft order during drag (zero disk-write/IPC lag until pointerup)
  const [draftOrder, setDraftOrder] = useState<HoverWidgetId[] | null>(null);
  const [gridDraggingId, setGridDraggingId] = useState<HoverWidgetId | null>(null);

  const cardNodesRef = useRef<Map<HoverWidgetId, HTMLDivElement>>(new Map());
  const gridDragRef = useRef<{
    id: HoverWidgetId;
    pointerId: number;
    lastSwapAt: number;
    order: HoverWidgetId[];
  } | null>(null);

  useEffect(() => {
    if (!gridDragRef.current) {
      setDraftOrder(null);
    }
  }, [bar.hoverWidgets]);

  const enabledMap = new Map(baseEnabled.map((w) => [w.id, w]));
  const enabledWidgets: HoverWidgetConfig[] = draftOrder
    ? draftOrder
        .map((id) => enabledMap.get(id))
        .filter((w): w is HoverWidgetConfig => Boolean(w))
    : baseEnabled;

  // Grid mode pointer drag (clean live slot-swapping without competing translate3d/FLIP transforms)
  const beginGridDrag = (id: HoverWidgetId, e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveArrange || isRowLayout || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const currentOrder = baseEnabled.map((w) => w.id);
    gridDragRef.current = {
      id,
      pointerId: e.pointerId,
      lastSwapAt: 0,
      order: currentOrder,
    };
    setDraftOrder(currentOrder);
    setGridDraggingId(id);
  };

  const moveGridDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = gridDragRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    const nowMs = performance.now();
    if (nowMs - sess.lastSwapAt < 160) return;

    for (const candidateId of sess.order) {
      if (candidateId === sess.id) continue;
      const node = cardNodesRef.current.get(candidateId);
      if (!node) continue;
      const rect = node.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        const fromIdx = sess.order.indexOf(sess.id);
        const toIdx = sess.order.indexOf(candidateId);
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) continue;
        const next = [...sess.order];
        const [movedItem] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, movedItem);
        sess.order = next;
        sess.lastSwapAt = nowMs;
        setDraftOrder(next);
        break;
      }
    }
  };

  const endGridDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = gridDragRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const finalOrder = sess.order;
    const changed =
      finalOrder.length === baseEnabled.length &&
      finalOrder.some((id, idx) => baseEnabled[idx]?.id !== id);
    gridDragRef.current = null;
    setGridDraggingId(null);
    setDraftOrder(null);
    if (changed) onReorderWidgets?.(finalOrder);
  };

  const renderFloatingControls = (cfg: HoverWidgetConfig) => (
    <div className="absolute right-1.5 top-1.5 z-20 flex items-center gap-1 opacity-0 transition-opacity group-hover/hw:opacity-100 group-focus-within/hw:opacity-100">
      <span
        aria-hidden="true"
        className="pointer-events-none flex size-5 items-center justify-center rounded-lg border border-hairline-strong surface-raised ink-3 shadow-sm"
      >
        <GripVertical className="size-3" />
      </span>
      {onToggleWidgetSize && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWidgetSize(cfg.id);
          }}
          aria-label={`Alternar largura de ${cfg.id}: ${cfg.size === 'wide' ? '2x' : '1x'}`}
          title="Alternar largura (1x ou 2x)"
          className={cn(
            'novva-press rounded-lg border px-1.5 py-0.5 font-mono text-[10px] font-bold shadow-sm',
            cfg.size === 'wide'
              ? cn(accent.border, 'surface-raised', accent.text)
              : 'border-hairline-strong surface-raised ink-2 hover-ink-1'
          )}
        >
          {cfg.size === 'wide' ? '2x' : '1x'}
        </button>
      )}
      {onRemoveWidget && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemoveWidget(cfg.id);
          }}
          aria-label={`Remover widget ${cfg.id}`}
          className="novva-press flex size-5 items-center justify-center rounded-lg border border-hairline-strong surface-raised ink-2 shadow-sm hover:border-rose-400/60 hover:bg-rose-500 hover:text-white"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );

  const wrapWidgetCard = (cfg: HoverWidgetConfig, content: ReactNode) => {
    if (singleCardId) {
      return (
        <div key={cfg.id} className="h-full min-w-0">
          {content}
        </div>
      );
    }
    const sizeClass = isRowLayout
      ? cfg.size === 'wide'
        ? 'min-w-[186px] flex-[1.4_1_0%]'
        : 'min-w-[132px] flex-[1_1_0%]'
      : cfg.size === 'wide'
        ? 'col-span-2 min-w-0'
        : 'col-span-1 min-w-0';

    if (!interactiveArrange) {
      return (
        <div key={cfg.id} className={sizeClass}>
          {content}
        </div>
      );
    }

    // Single-row mode uses Motion's native Reorder.Item (identical to CollapsedPillContent — zero overlap!)
    if (isRowLayout) {
      return (
        <Reorder.Item
          key={cfg.id}
          value={cfg.id}
          as="div"
          whileDrag={{ scale: 1.02, zIndex: 30 }}
          transition={{ type: 'spring', stiffness: 500, damping: 36 }}
          title="Segure e arraste para os lados para reorganizar"
          className={cn(
            sizeClass,
            'group/hw relative cursor-grab select-none rounded-2xl active:cursor-grabbing hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-white/25'
          )}
        >
          <div className="pointer-events-none h-full">{content}</div>
          {renderFloatingControls(cfg)}
        </Reorder.Item>
      );
    }

    // Grid mode uses clean slot-swapping pointer drag
    const isDragging = gridDraggingId === cfg.id;
    return (
      <motion.div
        key={cfg.id}
        layout="position"
        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
        ref={(el) => {
          if (el) cardNodesRef.current.set(cfg.id, el);
          else cardNodesRef.current.delete(cfg.id);
        }}
        className={cn(sizeClass, 'group/hw relative', isDragging && 'z-30')}
      >
        <div
          onPointerDown={(e) => beginGridDrag(cfg.id, e)}
          onPointerMove={moveGridDrag}
          onPointerUp={endGridDrag}
          onPointerCancel={endGridDrag}
          title="Segure e arraste sobre outro widget para trocar de lugar"
          className={cn(
            'relative h-full touch-none select-none rounded-2xl transition-all',
            isDragging
              ? 'scale-[1.02] cursor-grabbing outline outline-2 -outline-offset-2 outline-[var(--novva-accent)] shadow-xl'
              : 'cursor-grab hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-white/25'
          )}
        >
          <div className="pointer-events-none h-full">{content}</div>
          {renderFloatingControls(cfg)}
        </div>
      </motion.div>
    );
  };

  // Sample fallback data strictly for live preview inside settings
  const effectiveMedia: NowPlayingSnapshot | null =
    nowPlaying ||
    (previewMode
      ? {
          source: 'spotify',
          appName: 'Spotify',
          title: 'Highway to Hell',
          artist: 'AC/DC',
          album: 'Highway to Hell',
          isPlaying: true,
          positionSec: 112,
          durationSec: 208,
          coverDataUrl: null,
          updatedAt: Date.now(),
        }
      : null);

  const effectiveWeather: WeatherSnapshot | null =
    weather ||
    (previewMode
      ? { tempC: 25, condition: 'Parcialmente nublado', city: 'São Paulo', updatedAt: Date.now() }
      : null);

  const effectiveTelemetry =
    telemetry ||
    (previewMode
      ? {
          cpu: 24,
          ramPercent: 52,
          ramUsedGB: 8.3,
          ramTotalGB: 16,
          score: 88,
          uptimeSeconds: 12400,
          hostname: 'Meu PC',
          cpuModel: 'Local',
          platform: 'win32',
          gpu: { name: 'GPU', usage: 18, tempC: 51 },
          processes: [{ pid: 1, name: 'chrome', memMB: 1240 }],
        }
      : null);

  const effectiveQuotes =
    quotes ||
    (previewMode ? { usdBrl: 5.74, eurBrl: 6.18, btcBrl: 512000, updatedAt: Date.now() } : null);

  const pendingTasks = tasks.filter((t) => !t.done);
  const displayTasks =
    pendingTasks.length > 0
      ? pendingTasks.slice(0, 3)
      : previewMode
        ? [
            { id: 'prev-1', title: 'Revisar layout do painel', time: '14:00', done: false, createdAt: 0 },
            { id: 'prev-2', title: 'Enviar proposta ao cliente', time: '16:30', done: false, createdAt: 0 },
          ]
        : [];

  const renderWidget = (cfg: HoverWidgetConfig) => {
    const cardHeight = 'h-full';

    if (cfg.id === 'spotify') {
      const isSpotify = !effectiveMedia || effectiveMedia.source === 'spotify';
      const pct =
        effectiveMedia && effectiveMedia.durationSec && effectiveMedia.durationSec > 0
          ? Math.min(100, Math.round(((effectiveMedia.positionSec || 0) / effectiveMedia.durationSec) * 100))
          : 0;

      return wrapWidgetCard(
        cfg,
        <div
          className={cn(
            cardHeight,
            'bento-card relative flex flex-col justify-between overflow-hidden rounded-2xl border border-hairline p-2.5'
          )}
        >
          <div className="relative flex items-center gap-2.5">
            {effectiveMedia?.coverDataUrl ? (
              <img
                src={effectiveMedia.coverDataUrl}
                alt={effectiveMedia.album || effectiveMedia.title}
                className="size-10 shrink-0 rounded-xl border border-white/15 object-cover shadow-md"
              />
            ) : (
              <div
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-xl border border-hairline',
                  isSpotify ? 'bg-[#1DB954]/15 text-[#1DB954]' : cn(accent.bgSoft, accent.text)
                )}
              >
                <Music className="size-4" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-xs font-bold leading-tight ink-1">
                  {effectiveMedia ? effectiveMedia.title : 'Spotify parado'}
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold',
                    isSpotify ? 'bg-[#1DB954]/15 text-[#1DB954]' : 'border border-hairline surface-inset ink-3'
                  )}
                >
                  {effectiveMedia?.appName || 'Spotify'}
                </span>
              </div>
              <div className="mt-0.5 truncate text-[11px] ink-3">
                {effectiveMedia
                  ? effectiveMedia.artist || effectiveMedia.album || (effectiveMedia.isPlaying ? 'Tocando agora' : 'Pausado')
                  : 'Abra ou dê play para controlar aqui'}
              </div>
            </div>
          </div>

          {effectiveMedia && effectiveMedia.durationSec && effectiveMedia.durationSec > 0 ? (
            <div className="relative mt-2 flex items-center gap-1.5">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-track">
                <div
                  className={cn(
                    'h-full w-full origin-left rounded-full transition-transform duration-300',
                    isSpotify ? 'bg-[#1DB954]' : accent.dot
                  )}
                  style={{ transform: `scaleX(${pct / 100})` }}
                />
              </div>
              <span className="font-mono text-[10px] ink-4 tabular-nums">
                {formatShortTime(effectiveMedia.positionSec || 0)}
              </span>
            </div>
          ) : null}

          <div className="relative mt-2 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={previewMode}
                onClick={() => onMediaAction?.('prev')}
                aria-label="Faixa anterior"
                className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-2 hover:border-hairline-strong hover-ink-1"
              >
                <SkipBack className="size-3" />
              </button>
              <button
                type="button"
                disabled={previewMode}
                onClick={() => onMediaAction?.('playpause')}
                aria-label={effectiveMedia?.isPlaying ? 'Pausar' : 'Tocar'}
                className={cn(
                  'novva-press flex h-6 w-8 items-center justify-center rounded-lg shadow-xs',
                  isSpotify ? 'bg-[#1DB954] text-[#04140a] hover:bg-[#22cc5e]' : accent.bgSolid
                )}
              >
                {effectiveMedia?.isPlaying ? (
                  <Pause className="size-3 fill-current" />
                ) : (
                  <Play className="size-3 translate-x-[0.5px] fill-current" />
                )}
              </button>
              <button
                type="button"
                disabled={previewMode}
                onClick={() => onMediaAction?.('next')}
                aria-label="Próxima faixa"
                className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-2 hover:border-hairline-strong hover-ink-1"
              >
                <SkipForward className="size-3" />
              </button>
            </div>

            {!effectiveMedia && !previewMode && (
              <button
                type="button"
                onClick={() => onLaunchApp?.('spotify')}
                className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-[10px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
              >
                <ExternalLink className="size-2.5" />
                Abrir
              </button>
            )}
          </div>
        </div>
      );
    }

    if (cfg.id === 'weather') {
      return wrapWidgetCard(
        cfg,
        <div
          className={cn(
            cardHeight,
            'bento-card relative flex flex-col justify-between overflow-hidden rounded-2xl border border-hairline p-2.5'
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">Clima</span>
            <WeatherGlyph
              condition={effectiveWeather?.condition}
              className="size-4 text-sky-400"
            />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-extrabold leading-none ink-1 tabular-nums">
              {effectiveWeather ? `${effectiveWeather.tempC}°` : '--'}
            </span>
            <span className="truncate text-[10px] font-medium ink-3">
              {effectiveWeather?.city || 'Sem cidade'}
            </span>
          </div>
          <div className="mt-1.5 truncate text-[10px] ink-2">
            {effectiveWeather?.condition || 'Carregando previsão...'}
          </div>
        </div>
      );
    }

    if (cfg.id === 'memory') {
      const ramPct = effectiveTelemetry?.ramPercent ?? 0;
      const cpuPct = effectiveTelemetry?.cpu ?? 0;
      const ramBarColor =
        ramPct >= 85 ? 'bg-rose-400' : ramPct >= 70 ? 'bg-amber-400' : 'bg-emerald-400';

      return wrapWidgetCard(
        cfg,
        <div
          className={cn(
            cardHeight,
            'bento-card flex flex-col justify-between rounded-2xl border border-hairline p-2.5'
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider ink-3">
              <Activity className="size-3 text-amber-400" />
              Memória
            </span>
            <button
              type="button"
              disabled={previewMode}
              onClick={() => onOpenPanel?.('system')}
              className={cn(
                'rounded-md border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[9px] font-semibold hover:border-hairline-strong',
                accent.text
              )}
            >
              Nota {effectiveTelemetry?.score ?? '--'}
            </button>
          </div>

          <div className="mt-1.5 space-y-1.5 font-mono tabular-nums">
            <div>
              <div className="flex items-baseline justify-between text-[10px]">
                <span className="font-sans ink-3">RAM</span>
                <span className="font-bold ink-1">
                  {effectiveTelemetry
                    ? `${effectiveTelemetry.ramUsedGB}/${effectiveTelemetry.ramTotalGB}G`
                    : '--'}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-track">
                <div
                  className={cn('h-full w-full origin-left rounded-full transition-transform duration-300', ramBarColor)}
                  style={{ transform: `scaleX(${Math.min(100, ramPct) / 100})` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between text-[10px]">
                <span className="font-sans ink-3">CPU</span>
                <span className="font-semibold ink-2">
                  {effectiveTelemetry ? `${cpuPct}%` : '--'}
                  {effectiveTelemetry?.gpu?.tempC ? (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 text-amber-400">
                      <Flame className="inline size-2.5" />
                      {effectiveTelemetry.gpu.tempC}°
                    </span>
                  ) : null}
                </span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-track">
                <div
                  className="h-full w-full origin-left rounded-full bg-sky-400/85 transition-transform duration-300"
                  style={{ transform: `scaleX(${Math.min(100, cpuPct) / 100})` }}
                />
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (cfg.id === 'clock') {
      const timerPct = activeTimer
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round(((activeTimer.totalSeconds - activeTimer.remainingSeconds) / Math.max(1, activeTimer.totalSeconds)) * 100)
            )
          )
        : 0;

      return wrapWidgetCard(
        cfg,
        <div
          className={cn(
            cardHeight,
            'bento-card flex flex-col justify-between rounded-2xl border border-hairline p-2.5'
          )}
        >
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-display text-xl font-extrabold leading-none ink-1 tabular-nums">
              {clockText}
            </span>
            <span className="truncate text-[10px] capitalize ink-3">{dateText}</span>
          </div>

          {activeTimer ? (
            <div className="mt-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="truncate font-medium ink-2">{activeTimer.label}</span>
                <span className={cn('font-mono font-bold tabular-nums', accent.text)}>
                  {formatShortTime(activeTimer.remainingSeconds)}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-track">
                <div
                  className={cn('h-full w-full origin-left rounded-full transition-transform duration-300', accent.dot)}
                  style={{ transform: `scaleX(${timerPct / 100})` }}
                />
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={previewMode}
              onClick={() => onStartPomodoro?.()}
              className="novva-press mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-hairline surface-inset px-2 py-1 text-[10px] font-semibold ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <Timer className={cn('size-3', accent.text)} />
              Iniciar Foco 25m
            </button>
          )}
        </div>
      );
    }

    if (cfg.id === 'tasks') {
      return wrapWidgetCard(
        cfg,
        <div
          className={cn(
            cardHeight,
            'bento-card flex flex-col justify-between rounded-2xl border border-hairline p-2.5'
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">Tarefas</span>
            <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[9px] font-semibold ink-2 tabular-nums">
              {pendingTasks.length}
            </span>
          </div>

          <div className={cn('mt-1.5 space-y-1', privacyBlur && 'blur-xs select-none')}>
            {displayTasks.length === 0 ? (
              <div className="py-1.5 text-[10px] ink-4">Tudo em dia por aqui.</div>
            ) : (
              displayTasks.slice(0, 2).map((task) => (
                <button
                  key={task.id}
                  type="button"
                  role="checkbox"
                  aria-checked={task.done}
                  aria-label={`Concluir tarefa: ${task.title}`}
                  disabled={previewMode}
                  onClick={() => onToggleTask?.(task.id)}
                  className="group flex w-full items-center gap-1.5 rounded-lg px-1 py-0.5 text-left text-[11px] ink-1 hover:bg-white/[0.04]"
                >
                  <span className="flex size-3.5 shrink-0 items-center justify-center rounded border border-hairline-strong group-hover:border-white/50">
                    <Check className="size-2 opacity-0 group-hover:opacity-60" />
                  </span>
                  <span className="flex-1 truncate">{task.title}</span>
                </button>
              ))
            )}
          </div>
        </div>
      );
    }

    if (cfg.id === 'quotes') {
      return wrapWidgetCard(
        cfg,
        <div
          className={cn(
            cardHeight,
            'bento-card flex flex-col justify-between rounded-2xl border border-hairline p-2.5'
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">Mercado</span>
            <DollarSign className={cn('size-3', accent.text)} />
          </div>
          <div className="mt-1.5 space-y-1 font-mono text-[11px] tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-sans text-[10px] ink-3">Dólar</span>
              <span className="font-bold ink-1">
                {effectiveQuotes ? `R$ ${effectiveQuotes.usdBrl.toFixed(2)}` : '--'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-[10px] ink-3">Euro</span>
              <span className="font-semibold ink-2">
                {effectiveQuotes ? `R$ ${effectiveQuotes.eurBrl.toFixed(2)}` : '--'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-[10px] ink-3">BTC</span>
              <span className={cn('font-semibold', accent.text)}>
                {effectiveQuotes ? `R$ ${Math.round(effectiveQuotes.btcBrl / 1000)}k` : '--'}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // quickActions
    return wrapWidgetCard(
      cfg,
      <div
        className={cn(
          cardHeight,
          'bento-card flex flex-col justify-between gap-2 rounded-2xl border border-hairline p-2.5'
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">
            Ações rápidas
          </span>
          <button
            type="button"
            disabled={previewMode}
            onClick={() => onToggleVoice?.()}
            className={cn(
              'novva-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold shadow-xs',
              accent.bgSolid
            )}
          >
            {listening ? <MicOff className="size-3" /> : <Mic className="size-3" />}
            {listening ? 'Ouvindo...' : `Falar com ${assistantName}`}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { id: 'spotify', label: 'Spotify', icon: Music },
            { id: 'chrome', label: 'Chrome', icon: Globe },
            { id: 'terminal', label: 'Terminal', icon: Terminal },
            { id: 'code', label: 'VS Code', icon: Code2 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                disabled={previewMode}
                onClick={() => onLaunchApp?.(item.id)}
                className="novva-press flex flex-col items-center justify-center gap-1 rounded-xl border border-hairline surface-inset py-1.5 text-[10px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
              >
                <Icon className="size-3.5" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  if (singleCardId) {
    const singleCfg: HoverWidgetConfig = configured.find((w) => w.id === singleCardId) || {
      id: singleCardId,
      enabled: true,
      size: HOVER_WIDGET_CATALOG.find((c) => c.id === singleCardId)?.defaultSize || 'compact',
    };
    return <div className="h-full min-w-0">{renderWidget(singleCfg)}</div>;
  }

  return (
    <div className="border-t border-hairline px-3 pb-2.5 pt-2.5">
      {enabledWidgets.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] py-5 text-center">
          <p className="text-xs font-medium ink-2">Nenhum widget selecionado no preview</p>
          <p className="mt-0.5 text-[11px] ink-4">
            Ative Spotify, Clima, Memória ou Tarefas na janela de configurações.
          </p>
        </div>
      ) : isRowLayout ? (
        interactiveArrange && onReorderWidgets ? (
          <Reorder.Group
            axis="x"
            values={enabledWidgets.map((w) => w.id)}
            onReorder={onReorderWidgets}
            as="div"
            className="flex w-full min-w-0 flex-nowrap items-stretch gap-2 overflow-x-auto px-0.5 py-1.5"
          >
            {enabledWidgets.map((cfg) => renderWidget(cfg))}
          </Reorder.Group>
        ) : (
          <div className="flex w-full min-w-0 flex-nowrap items-stretch gap-2 overflow-x-auto px-0.5 py-1.5">
            {enabledWidgets.map((cfg) => renderWidget(cfg))}
          </div>
        )
      ) : (
        <div
          className={cn(
            'grid gap-2 px-0.5 py-1.5',
            columns === 2 ? 'grid-cols-2' : 'grid-cols-3'
          )}
        >
          {enabledWidgets.map((cfg) => renderWidget(cfg))}
        </div>
      )}

      {!previewMode && (
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-hairline pt-2">
          <div className="flex min-w-0 items-center gap-2">
            <NovvaMascot mood={mood} config={mascot} size={20} />
            <span className="truncate text-[11px] font-semibold ink-2">{assistantName}</span>
            <span className="inline-flex items-center gap-1 text-[10px] ink-4">
              <span className={cn('size-1.5 rounded-full', accent.dot)} />
              {MASCOT_MOOD_LABELS[mood]}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenSettingsWindow?.('notch')}
              className="novva-press focus-ring inline-flex items-center gap-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-[10px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <SlidersHorizontal className="size-3" />
              Personalizar widgets
            </button>
            <button
              type="button"
              onClick={() => onOpenPanel?.('now')}
              className={cn(
                'novva-press focus-ring inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold',
                accent.border,
                accent.bgSoft,
                accent.text
              )}
            >
              <PanelTopOpen className="size-3" />
              Painel
            </button>
            <button
              type="button"
              onClick={() => onOpenSettingsWindow?.('home')}
              title="Abrir janela completa de configurações"
              className="novva-press focus-ring inline-flex items-center gap-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-[10px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <AppWindow className="size-3" />
              Janela
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
