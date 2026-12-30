import { useRef, useState } from 'react';
import { Check, GripHorizontal, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
  ACCENT_TOKENS,
  SURFACE_THEMES,
  type AccentTokens,
} from '@/lib/accent';
import { DEFAULT_BAR_CONFIG, DEFAULT_HOVER_WIDGETS, DEFAULT_MASCOT_CONFIG } from '@/lib/defaults';
import { desktopBridge } from '@/lib/desktopBridge';
import {
  CollapsedPillContent,
  PILL_PRESETS,
  PILL_WIDGET_CATALOG,
} from '@/components/CollapsedPillContent';
import {
  HOVER_WIDGET_CATALOG,
  HOVER_WIDGET_PRESETS,
  HoverWidgetsPreview,
} from '@/components/HoverWidgetsPreview';
import {
  MASCOT_ACCESSORIES,
  MASCOT_BODY_PRESETS,
  MASCOT_EYE_PRESETS,
  MASCOT_EYE_STYLES,
  MASCOT_MOOD_LABELS,
  NovvaMascot,
} from '@/components/NovvaMascot';
import {
  PrecisionSlider,
  SectionLabel,
  SegmentedControl,
  ToggleSwitch,
} from '@/components/ui/Primitives';
import { CALL_SOUND_OPTIONS, playCallSound } from '@/lib/sounds';
import type {
  AccentPreset,
  ActiveTimer,
  AssistantMood,
  BarCustomization,
  BarLayoutMode,
  BarPosition,
  BarShape,
  HoverWidgetConfig,
  HoverWidgetId,
  MascotConfig,
  NovvaSettings,
  NowPlayingSnapshot,
  PillDividerStyle,
  PillMediaStyle,
  PillWidgetId,
  QuotesSnapshot,
  SurfaceTheme,
  TaskItem,
  TelemetrySnapshot,
  WeatherSnapshot,
} from '@/types/novva';

interface CustomizeViewProps {
  accent: AccentTokens;
  settings: NovvaSettings;
  xp: number;
  clockText: string;
  clockWithSecondsText: string;
  dateShortText: string;
  telemetry: TelemetrySnapshot | null;
  weather: WeatherSnapshot | null;
  quotes: QuotesSnapshot | null;
  nowPlaying: NowPlayingSnapshot | null;
  openTasksCount: number;
  tasks?: TaskItem[];
  activeTimer?: ActiveTimer | null;
  mode?: 'all' | 'personalize' | 'notch';
  onUpdate: (next: NovvaSettings) => void;
  onStatusFeedback: (msg: string) => void;
}

const PREVIEW_MOODS: AssistantMood[] = [
  'idle',
  'happy',
  'laugh',
  'love',
  'cool',
  'listening',
  'thinking',
  'speaking',
  'surprised',
  'angry',
  'cry',
  'sleep',
  'done',
];

export function CustomizeView({
  accent,
  settings,
  xp,
  clockText,
  clockWithSecondsText,
  dateShortText,
  telemetry,
  weather,
  quotes,
  nowPlaying,
  openTasksCount,
  tasks = [],
  activeTimer = null,
  mode = 'all',
  onUpdate,
  onStatusFeedback,
}: CustomizeViewProps) {
  const [section, setSection] = useState<'hover' | 'pill' | 'mascot' | 'bar'>(() =>
    mode === 'personalize' ? 'mascot' : 'hover'
  );
  const [previewMood, setPreviewMood] = useState<AssistantMood>('idle');
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const [catalogDrag, setCatalogDrag] = useState<{
    id: HoverWidgetId;
    x: number;
    y: number;
    overStage: boolean;
  } | null>(null);
  const catalogDragRef = useRef<{
    id: HoverWidgetId;
    pointerId: number;
    startX: number;
    startY: number;
    dragging: boolean;
  } | null>(null);

  const activeSection = mode === 'personalize' ? 'mascot' : section;

  const patch = (partial: Partial<NovvaSettings>) => onUpdate({ ...settings, ...partial });
  const patchMascot = (partial: Partial<MascotConfig>) =>
    onUpdate({ ...settings, mascot: { ...settings.mascot, ...partial } });
  const patchBar = (partial: Partial<BarCustomization>) =>
    onUpdate({
      ...settings,
      barShape: partial.shape ?? settings.bar.shape,
      bar: { ...settings.bar, ...partial },
    });

  const activeWidgets = settings.bar.pillWidgets || DEFAULT_BAR_CONFIG.pillWidgets;
  const hoverWidgets: HoverWidgetConfig[] =
    settings.bar.hoverWidgets && settings.bar.hoverWidgets.length > 0
      ? settings.bar.hoverWidgets
      : DEFAULT_HOVER_WIDGETS;

  const updateHoverWidgets = (nextList: HoverWidgetConfig[]) => {
    patchBar({ hoverWidgets: nextList });
  };

  const reorderEnabledHoverWidgets = (nextEnabledIds: HoverWidgetId[]) => {
    const byId = new Map(hoverWidgets.map((w) => [w.id, w]));
    const reorderedEnabled = nextEnabledIds
      .map((id) => byId.get(id))
      .filter((w): w is HoverWidgetConfig => Boolean(w));
    const disabled = hoverWidgets.filter((w) => !w.enabled);
    updateHoverWidgets([...reorderedEnabled, ...disabled]);
  };

  const toggleHoverWidget = (id: HoverWidgetId) => {
    const exists = hoverWidgets.some((w) => w.id === id);
    if (!exists) {
      const meta = HOVER_WIDGET_CATALOG.find((c) => c.id === id);
      updateHoverWidgets([
        ...hoverWidgets,
        { id, enabled: true, size: meta?.defaultSize || 'compact' },
      ]);
      return;
    }
    updateHoverWidgets(
      hoverWidgets.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w))
    );
  };

  const toggleHoverWidgetSize = (id: HoverWidgetId) => {
    updateHoverWidgets(
      hoverWidgets.map((w) =>
        w.id === id ? { ...w, size: w.size === 'wide' ? 'compact' : 'wide' } : w
      )
    );
  };

  const enableHoverWidget = (id: HoverWidgetId) => {
    const exists = hoverWidgets.some((w) => w.id === id);
    if (!exists) {
      const meta = HOVER_WIDGET_CATALOG.find((c) => c.id === id);
      updateHoverWidgets([
        ...hoverWidgets,
        { id, enabled: true, size: meta?.defaultSize || 'compact' },
      ]);
      onStatusFeedback(`${meta?.shortLabel || id} adicionado ao hover.`);
      return;
    }
    const alreadyEnabled = hoverWidgets.find((w) => w.id === id)?.enabled;
    if (alreadyEnabled) return;
    updateHoverWidgets(
      hoverWidgets.map((w) => (w.id === id ? { ...w, enabled: true } : w))
    );
    const meta = HOVER_WIDGET_CATALOG.find((c) => c.id === id);
    onStatusFeedback(`${meta?.shortLabel || id} adicionado ao hover.`);
  };

  const isPointerOverStage = (clientX: number, clientY: number) => {
    const rect = previewStageRef.current?.getBoundingClientRect();
    if (!rect) return false;
    return (
      clientX >= rect.left - 12 &&
      clientX <= rect.right + 12 &&
      clientY >= rect.top - 12 &&
      clientY <= rect.bottom + 12
    );
  };

  const handleCatalogPointerDown = (
    id: HoverWidgetId,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    catalogDragRef.current = {
      id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
    };
  };

  const handleCatalogPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = catalogDragRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    if (!sess.dragging && Math.hypot(e.clientX - sess.startX, e.clientY - sess.startY) < 6) {
      return;
    }
    sess.dragging = true;
    setCatalogDrag({
      id: sess.id,
      x: e.clientX,
      y: e.clientY,
      overStage: isPointerOverStage(e.clientX, e.clientY),
    });
  };

  const handleCatalogPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = catalogDragRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const wasDragging = sess.dragging;
    const droppedOverStage = wasDragging && isPointerOverStage(e.clientX, e.clientY);
    const id = sess.id;
    catalogDragRef.current = null;
    setCatalogDrag(null);

    if (!wasDragging) {
      // Simple click toggles widget ON/OFF in the live preview above!
      toggleHoverWidget(id);
    } else if (droppedOverStage) {
      // Dragged onto the preview stage adds/enables it!
      enableHoverWidget(id);
    }
  };

  const updatePillWidgets = (nextList: PillWidgetId[]) => {
    const set = new Set(nextList);
    patchBar({
      pillWidgets: nextList,
      showMascot: set.has('mascot'),
      showBrand: set.has('brand'),
      showCpu: set.has('cpu'),
      showRam: set.has('ram'),
      showClock: set.has('clock'),
      showWeather: set.has('weather'),
      showMic: set.has('mic'),
    });
  };

  const toggleWidget = (id: PillWidgetId) => {
    if (activeWidgets.includes(id)) {
      updatePillWidgets(activeWidgets.filter((w) => w !== id));
    } else {
      updatePillWidgets([...activeWidgets, id]);
    }
  };

  const level = Math.floor(xp / 50) + 1;
  const levelPct = (xp % 50) * 2;
  const enabledHoverCount = hoverWidgets.filter((w) => w.enabled).length;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-2.5">
      {/* Top Bento switcher */}
      {mode !== 'personalize' && (
        <div className="bento-card flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline px-3 py-2">
          <SegmentedControl<'hover' | 'pill' | 'mascot' | 'bar'>
            layoutGroupId="customize-section"
            size="xs"
            value={activeSection}
            onChange={setSection}
            options={
              mode === 'notch'
                ? [
                    { id: 'hover', label: 'Widgets do Hover' },
                    { id: 'pill', label: 'Barra recolhida' },
                    { id: 'bar', label: 'Painel e geometria' },
                  ]
                : [
                    { id: 'hover', label: 'Widgets do Hover' },
                    { id: 'pill', label: 'Ilha recolhida' },
                    { id: 'mascot', label: 'Mascote' },
                    { id: 'bar', label: 'Painel e layout' },
                  ]
            }
          />

          <button
            type="button"
            onClick={() => {
              if (activeSection === 'mascot') {
                patchMascot({ ...DEFAULT_MASCOT_CONFIG });
                onStatusFeedback('Mascote restaurado.');
              } else if (activeSection === 'hover') {
                patchBar({
                  hoverPreviewEnabled: true,
                  hoverPreviewLayout: 'row',
                  hoverPreviewColumns: 3,
                  hoverPreviewWidth: 740,
                  hoverWidgets: DEFAULT_HOVER_WIDGETS.map((w) => ({ ...w })),
                });
                onStatusFeedback('Widgets do preview restaurados.');
              } else if (activeSection === 'pill') {
                patchBar({
                  pillWidgets: [...DEFAULT_BAR_CONFIG.pillWidgets],
                  pillMediaStyle: DEFAULT_BAR_CONFIG.pillMediaStyle,
                  pillClockSeconds: DEFAULT_BAR_CONFIG.pillClockSeconds,
                  pillGlowIntensity: DEFAULT_BAR_CONFIG.pillGlowIntensity,
                  pillCustomText: '',
                  pillDivider: DEFAULT_BAR_CONFIG.pillDivider,
                  pillAutoWidth: DEFAULT_BAR_CONFIG.pillAutoWidth,
                  showMascot: true,
                  showBrand: true,
                  showCpu: true,
                  showRam: true,
                  showClock: true,
                  showWeather: false,
                  showMic: true,
                });
                onStatusFeedback('Ilha recolhida restaurada.');
              } else {
                onUpdate({
                  ...settings,
                  accent: 'lime',
                  barShape: DEFAULT_BAR_CONFIG.shape,
                  bar: { ...DEFAULT_BAR_CONFIG },
                });
                onStatusFeedback('Barra restaurada para o padrão.');
              }
            }}
            className="novva-press focus-ring inline-flex items-center gap-1 rounded-lg border border-hairline surface-inset px-2.5 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
          >
            <RotateCcw className="size-3" />
            Restaurar
          </button>
        </div>
      )}

      {/* HOVER PREVIEW WIDGETS BUILDER */}
      {activeSection === 'hover' && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-hidden">
          {/* Live Interactive Hover Preview Stage */}
          <section
            aria-label="Prévia ao vivo do preview ao passar o mouse"
            className="bento-card flex min-w-0 shrink-0 flex-col gap-2 overflow-hidden rounded-2xl border border-hairline p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SectionLabel>Prévia ao vivo dos widgets</SectionLabel>
                <span className="font-mono text-[11px] ink-4 tabular-nums">
                  ({enabledHoverCount})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {HOVER_WIDGET_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      patchBar({
                        hoverPreviewColumns: preset.columns,
                        hoverWidgets: preset.widgets.map((w) => ({ ...w })),
                      });
                      onStatusFeedback(`Preset "${preset.label}" aplicado.`);
                    }}
                    className="novva-press rounded-lg border border-hairline surface-inset px-2 py-0.5 text-[11px] font-medium ink-3 hover:border-hairline-strong hover-ink-1"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              ref={previewStageRef}
              className={cn(
                'relative w-full min-w-0 overflow-hidden rounded-xl border surface-inset px-3 pb-3 pt-0 transition-colors',
                catalogDrag?.overStage
                  ? cn(accent.border, 'ring-2 ring-[var(--novva-accent)]/40')
                  : 'border-hairline'
              )}
            >
              {catalogDrag && (
                <div
                  className={cn(
                    'pointer-events-none absolute inset-x-3 bottom-2 z-30 flex justify-center',
                    catalogDrag.overStage ? 'opacity-100' : 'opacity-70'
                  )}
                >
                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-[10px] font-bold shadow-md',
                      catalogDrag.overStage
                        ? accent.bgSolid
                        : 'border-hairline-strong surface-raised ink-2'
                    )}
                  >
                    {catalogDrag.overStage
                      ? 'Solte aqui para adicionar à barra'
                      : 'Arraste até aqui para adicionar'}
                  </span>
                </div>
              )}
              <div
                style={{
                  width:
                    (settings.bar.hoverPreviewLayout || 'row') === 'row'
                      ? '100%'
                      : `${Math.min(680, Math.max(420, settings.bar.hoverPreviewWidth || 740))}px`,
                  maxWidth: '100%',
                  borderRadius: '0px 0px 20px 20px',
                }}
                className="mx-auto w-full min-w-0 overflow-hidden border border-t-0 border-hairline-strong surface-bezel shadow-xl"
              >
                <div className="flex h-8 items-center justify-between px-3 text-[11px]">
                  <div className="flex items-center gap-2">
                    <NovvaMascot mood={previewMood} config={settings.mascot} size={20} />
                    <span className="font-display text-xs font-bold ink-1">
                      {settings.assistantName || 'Novva'}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] ink-3 tabular-nums">{clockText}</span>
                </div>
                <HoverWidgetsPreview
                  bar={settings.bar}
                  accent={accent}
                  mascot={settings.mascot}
                  mood={previewMood}
                  assistantName={settings.assistantName || 'Novva'}
                  clockText={clockText}
                  dateText={dateShortText}
                  telemetry={telemetry}
                  weather={weather}
                  quotes={quotes}
                  nowPlaying={nowPlaying}
                  tasks={tasks}
                  activeTimer={activeTimer}
                  listening={false}
                  privacyBlur={false}
                  previewMode
                  onReorderWidgets={reorderEnabledHoverWidgets}
                  onToggleWidgetSize={toggleHoverWidgetSize}
                  onRemoveWidget={toggleHoverWidget}
                />
              </div>
            </div>

            <div className="flex w-full items-center justify-between text-[11px] ink-4">
              <span className="inline-flex items-center gap-1.5">
                <GripHorizontal className={cn('size-3.5', accent.text)} />
                Segure e arraste qualquer widget acima para reordenar
              </span>
              <span className="font-mono tabular-nums">
                {(settings.bar.hoverPreviewLayout || 'row') === 'row'
                  ? 'Enfileirado'
                  : `Grade ${settings.bar.hoverPreviewColumns || 3} col`}
              </span>
            </div>
          </section>

          {/* Bottom 2-column Builder: Hover Widget List | Preview Settings */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
            <section
              aria-label="Widgets do preview ao passar o mouse"
              className="bento-card flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-7"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <SectionLabel>Escolher widgets (clique ou arraste acima)</SectionLabel>
                </div>
                <span className="font-mono text-[11px] ink-4 tabular-nums">
                  {enabledHoverCount} ativo(s)
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {HOVER_WIDGET_CATALOG.map((meta) => {
                  const cfg = hoverWidgets.find((w) => w.id === meta.id) || {
                    id: meta.id,
                    enabled: false,
                    size: meta.defaultSize,
                  };
                  const isBeingDragged = catalogDrag?.id === meta.id;
                  return (
                    <div
                      key={meta.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={cfg.enabled}
                      aria-label={`${meta.label}: ${cfg.enabled ? 'ativo, clique para remover' : 'inativo, clique ou arraste para adicionar'}`}
                      onPointerDown={(e) => handleCatalogPointerDown(meta.id, e)}
                      onPointerMove={handleCatalogPointerMove}
                      onPointerUp={handleCatalogPointerUp}
                      onPointerCancel={handleCatalogPointerUp}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleHoverWidget(meta.id);
                        }
                      }}
                      title={
                        cfg.enabled
                          ? 'Clique para remover da prévia'
                          : 'Clique ou arraste para cima para adicionar'
                      }
                      className={cn(
                        'group/cat relative flex min-w-0 cursor-pointer touch-none select-none flex-col rounded-2xl border p-1 transition-all',
                        cfg.enabled
                          ? cn(accent.border, 'bg-white/[0.03] shadow-sm')
                          : 'border-hairline surface-inset opacity-75 hover:border-hairline-strong hover:opacity-100',
                        isBeingDragged && 'scale-[0.97] opacity-40'
                      )}
                    >
                      {/* Real live visual widget card preview */}
                      <div className="pointer-events-none h-full min-h-[108px] w-full min-w-0">
                        <HoverWidgetsPreview
                          bar={settings.bar}
                          accent={accent}
                          mascot={settings.mascot}
                          mood={previewMood}
                          assistantName={settings.assistantName || 'Novva'}
                          clockText={clockText}
                          dateText={dateShortText}
                          telemetry={telemetry}
                          weather={weather}
                          quotes={quotes}
                          nowPlaying={nowPlaying}
                          tasks={tasks}
                          activeTimer={activeTimer}
                          listening={false}
                          privacyBlur={false}
                          previewMode
                          singleCardId={meta.id}
                        />
                      </div>

                      {/* Clean top-right status & 1x/2x toggle */}
                      <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1">
                        {cfg.enabled && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleHoverWidgetSize(meta.id);
                            }}
                            title="Alternar largura (1x ou 2x)"
                            className="novva-press rounded-md border border-hairline-strong surface-raised px-1.5 py-0.5 font-mono text-[10px] font-bold ink-2 hover-ink-1 shadow-sm"
                          >
                            {cfg.size === 'wide' ? '2x' : '1x'}
                          </button>
                        )}
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm',
                            cfg.enabled
                              ? accent.bgSolid
                              : 'border border-hairline-strong surface-raised ink-3'
                          )}
                        >
                          {cfg.enabled ? (
                            <>
                              <Check className="size-2.5" />
                              Ativo
                            </>
                          ) : (
                            <>
                              <Plus className="size-2.5" />
                              Adicionar
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Floating drag ghost while dragging a card from the gallery up to the live preview */}
              {catalogDrag && (
                <div
                  style={{
                    position: 'fixed',
                    left: catalogDrag.x - 105,
                    top: catalogDrag.y - 54,
                    width: 210,
                    zIndex: 9999,
                  }}
                  className="pointer-events-none scale-[1.03] rounded-2xl border border-[var(--novva-accent)] surface-bezel p-1 shadow-2xl"
                >
                  <HoverWidgetsPreview
                    bar={settings.bar}
                    accent={accent}
                    mascot={settings.mascot}
                    mood={previewMood}
                    assistantName={settings.assistantName || 'Novva'}
                    clockText={clockText}
                    dateText={dateShortText}
                    telemetry={telemetry}
                    weather={weather}
                    quotes={quotes}
                    nowPlaying={nowPlaying}
                    tasks={tasks}
                    activeTimer={activeTimer}
                    listening={false}
                    privacyBlur={false}
                    previewMode
                    singleCardId={catalogDrag.id}
                  />
                </div>
              )}
            </section>

            <section
              aria-label="Comportamento do preview de hover"
              className="bento-card min-h-0 space-y-3 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-5"
            >
              <SectionLabel>Comportamento do hover</SectionLabel>

              <div className="divide-y divide-hairline rounded-xl border border-hairline surface-inset px-2.5 py-0.5">
                <ToggleSwitch
                  label="Preview com widgets no hover"
                  detail="Passar o mouse abre só os widgets (clique abre o painel completo)"
                  checked={settings.bar.hoverPreviewEnabled ?? true}
                  accent={accent}
                  onCheckedChange={(v) => patchBar({ hoverPreviewEnabled: v })}
                />
                <ToggleSwitch
                  label="Ocultar ao abrir navegador"
                  detail="Some automaticamente quando você usa Chrome/Edge e volta ao minimizar"
                  checked={settings.autoHideBrowser}
                  accent={accent}
                  onCheckedChange={(v) => patch({ autoHideBrowser: v })}
                />
                <ToggleSwitch
                  label="Ocultar em tela cheia / jogos"
                  checked={settings.autoHideFullscreen}
                  accent={accent}
                  onCheckedChange={(v) => patch({ autoHideFullscreen: v })}
                />
              </div>

              <div>
                <SectionLabel className="mb-1.5">Disposição dos widgets</SectionLabel>
                <SegmentedControl<'row' | 'grid-2' | 'grid-3'>
                  layoutGroupId="hover-layout-mode"
                  size="xs"
                  value={
                    (settings.bar.hoverPreviewLayout || 'row') === 'row'
                      ? 'row'
                      : settings.bar.hoverPreviewColumns === 2
                        ? 'grid-2'
                        : 'grid-3'
                  }
                  onChange={(val) => {
                    if (val === 'row') {
                      patchBar({ hoverPreviewLayout: 'row' });
                    } else if (val === 'grid-2') {
                      patchBar({ hoverPreviewLayout: 'grid', hoverPreviewColumns: 2 });
                    } else {
                      patchBar({ hoverPreviewLayout: 'grid', hoverPreviewColumns: 3 });
                    }
                  }}
                  options={[
                    { id: 'row', label: 'Enfileirado' },
                    { id: 'grid-2', label: 'Grade 2 col' },
                    { id: 'grid-3', label: 'Grade 3 col' },
                  ]}
                />
              </div>

              <SliderField
                label="Largura máxima"
                value={settings.bar.hoverPreviewWidth || 740}
                min={480}
                max={920}
                unit="px"
                accent={accent}
                onChange={(hoverPreviewWidth) => patchBar({ hoverPreviewWidth })}
              />

              <label className="block rounded-xl border border-hairline surface-inset p-2.5">
                <span className="text-[11px] font-medium ink-2">Cidade do widget de Clima</span>
                <input
                  type="text"
                  value={settings.city}
                  onChange={(e) => patch({ city: e.target.value })}
                  placeholder="São Paulo"
                  className="mt-1 w-full rounded-lg border border-hairline surface-panel px-2.5 py-1.5 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
            </section>
          </div>
        </div>
      )}

      {/* COLLAPSED PILL COMPLETE CUSTOMIZER */}
      {activeSection === 'pill' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
          {/* Live Interactive Pill Preview Stage */}
          <section
            aria-label="Prévia ao vivo da ilha recolhida"
            className="bento-card relative flex shrink-0 flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-hairline px-3 py-3"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className={cn('size-3', accent.text)} />
                <SectionLabel>Prévia ao vivo da barra recolhida</SectionLabel>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {PILL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      const set = new Set(preset.widgets);
                      patchBar({
                        pillWidgets: [...preset.widgets],
                        pillMediaStyle: preset.mediaStyle ?? settings.bar.pillMediaStyle,
                        showMascot: set.has('mascot'),
                        showBrand: set.has('brand'),
                        showCpu: set.has('cpu'),
                        showRam: set.has('ram'),
                        showClock: set.has('clock'),
                        showWeather: set.has('weather'),
                        showMic: set.has('mic'),
                      });
                      onStatusFeedback(`Preset "${preset.label}" aplicado.`);
                    }}
                    className="novva-press focus-ring rounded-md border border-hairline surface-inset px-2 py-0.5 text-[10px] font-medium ink-3 hover:border-hairline-strong hover-ink-1"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={cn(
                'w-full overflow-x-auto rounded-xl border border-hairline bg-[#050508]/90 px-4',
                settings.bar.shape === 'notch' ? 'pb-4 pt-0' : 'py-3.5'
              )}
            >
              <div
                style={{
                  borderRadius:
                    settings.bar.shape === 'notch'
                      ? `0px 0px ${Math.min(settings.bar.borderRadius, 20)}px ${Math.min(settings.bar.borderRadius, 20)}px`
                      : settings.bar.shape === 'capsule'
                        ? '999px'
                        : `${Math.min(Math.max(settings.bar.borderRadius - 8, 12), 16)}px`,
                  borderColor:
                    settings.bar.shape === 'capsule'
                      ? `color-mix(in srgb, ${accent.hex} 42%, rgba(255,255,255,0.16))`
                      : undefined,
                  boxShadow:
                    settings.bar.shape === 'capsule'
                      ? `0 8px 26px rgba(0, 0, 0, 0.60), 0 0 24px color-mix(in srgb, ${accent.hex} ${Math.min(55, (settings.bar.pillGlowIntensity ?? 18) + 14)}%, transparent)`
                      : `0 6px 22px rgba(0, 0, 0, 0.55), 0 0 16px color-mix(in srgb, ${accent.hex} ${settings.bar.pillGlowIntensity ?? 18}%, transparent)`,
                  width: settings.bar.pillAutoWidth ? 'max-content' : `${Math.min(540, settings.bar.collapsedWidth)}px`,
                }}
                className={cn(
                  'mx-auto overflow-visible border border-hairline-strong surface-bezel',
                  settings.bar.shape === 'notch' && 'border-t-0'
                )}
              >
                <CollapsedPillContent
                  bar={settings.bar}
                  accent={accent}
                  mascot={settings.mascot}
                  mood={previewMood}
                  assistantName={settings.assistantName || 'Novva'}
                  clockText={clockText}
                  clockWithSecondsText={clockWithSecondsText}
                  dateShortText={dateShortText}
                  telemetry={telemetry}
                  weather={weather}
                  quotes={quotes}
                  nowPlaying={nowPlaying}
                  openTasksCount={openTasksCount}
                  preview
                  onReorderWidgets={updatePillWidgets}
                  onRemoveWidget={toggleWidget}
                />
              </div>
            </div>

            <div className="flex w-full items-center justify-between text-[10px] ink-4">
              <span className="inline-flex items-center gap-1.5">
                <GripHorizontal className={cn('size-3', accent.text)} />
                Segure e arraste os itens direto na barra acima para reorganizar (passe o mouse para remover)
              </span>
              <span className="font-mono tabular-nums">{activeWidgets.length} ativo(s)</span>
            </div>
          </section>

          {/* Bottom 2-column Bento Builder: Widget Catalog | Fine-tune options */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
            {/* Left: Widget Catalog */}
            <section
              aria-label="Widgets da ilha"
              className="bento-card flex min-h-0 flex-col gap-2.5 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-7"
            >
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <SectionLabel>Adicionar ou remover widgets</SectionLabel>
                  <span className="font-mono text-[10px] ink-4 tabular-nums">
                    {activeWidgets.length} ativo(s)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {PILL_WIDGET_CATALOG.map((item) => {
                    const enabled = activeWidgets.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleWidget(item.id)}
                        className={cn(
                          'novva-press focus-ring flex flex-col items-start rounded-xl border px-2.5 py-1.5 text-left',
                          enabled
                            ? cn(accent.border, accent.bgSoft, 'ink-1')
                            : 'border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1'
                        )}
                      >
                        <span className={cn('text-[11px] font-semibold', enabled && accent.text)}>
                          {item.label}
                        </span>
                        <span className="mt-0.5 line-clamp-1 text-[10px] ink-4">
                          {item.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Right: Visual Details & Custom Text */}
            <section
              aria-label="Estilo dos itens da ilha"
              className="bento-card min-h-0 space-y-2.5 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-5"
            >
              <div>
                <SectionLabel className="mb-1.5">Exibição do Spotify / Música</SectionLabel>
                <SegmentedControl<PillMediaStyle>
                  layoutGroupId="pill-media-style"
                  size="xs"
                  value={settings.bar.pillMediaStyle || 'compact'}
                  onChange={(pillMediaStyle) => patchBar({ pillMediaStyle })}
                  options={[
                    { id: 'cover-only', label: 'Só capa' },
                    { id: 'compact', label: 'Capa + faixa' },
                    { id: 'full', label: 'Faixa + artista' },
                  ]}
                />
              </div>

              <div>
                <SectionLabel className="mb-1.5">Separador entre métricas</SectionLabel>
                <SegmentedControl<PillDividerStyle>
                  layoutGroupId="pill-divider-style"
                  size="xs"
                  value={settings.bar.pillDivider || 'dot'}
                  onChange={(pillDivider) => patchBar({ pillDivider })}
                  options={[
                    { id: 'none', label: 'Nenhum' },
                    { id: 'dot', label: 'Ponto ·' },
                    { id: 'line', label: 'Linha |' },
                  ]}
                />
              </div>

              <div className="divide-y divide-hairline rounded-xl border border-hairline surface-inset px-2.5 py-0.5">
                <ToggleSwitch
                  label="Largura automática"
                  detail="Ajusta o tamanho da ilha aos itens ativos"
                  checked={settings.bar.pillAutoWidth ?? true}
                  accent={accent}
                  onCheckedChange={(pillAutoWidth) => patchBar({ pillAutoWidth })}
                />
                <ToggleSwitch
                  label="Relógio com segundos"
                  checked={Boolean(settings.bar.pillClockSeconds)}
                  accent={accent}
                  onCheckedChange={(pillClockSeconds) => patchBar({ pillClockSeconds })}
                />
                <ToggleSwitch
                  label="Widgets flutuantes na Área de Trabalho"
                  checked={Boolean(settings.desktopWidgetsEnabled)}
                  accent={accent}
                  onCheckedChange={(v) => {
                    patch({ desktopWidgetsEnabled: v });
                    void desktopBridge.toggleWidgetWindow(v);
                  }}
                />
              </div>

              <SliderField
                label="Brilho ambiente"
                value={settings.bar.pillGlowIntensity ?? 18}
                min={0}
                max={60}
                unit="%"
                accent={accent}
                onChange={(pillGlowIntensity) => patchBar({ pillGlowIntensity })}
              />

              <label className="block rounded-xl border border-hairline surface-inset p-2">
                <span className="text-[11px] font-medium ink-2">Texto / status livre na ilha</span>
                <input
                  type="text"
                  maxLength={24}
                  value={settings.bar.pillCustomText || ''}
                  onChange={(e) => patchBar({ pillCustomText: e.target.value })}
                  placeholder="Ex: ⚡ Foco, Em call..."
                  className="mt-1 w-full rounded-lg border border-hairline surface-panel px-2 py-1 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
                />
              </label>
            </section>
          </div>
        </div>
      )}

      {/* MASCOT CUSTOMIZER */}
      {activeSection === 'mascot' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
          {/* Live orb preview + 13 moods tester Bento Card */}
          <section
            aria-label="Prévia do mascote"
            className="bento-card flex min-h-0 flex-col justify-between gap-3 rounded-2xl border border-hairline p-3 sm:col-span-5"
          >
            <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-hairline surface-inset py-5">
              <div className="relative">
                <NovvaMascot mood={previewMood} config={settings.mascot} size={74} />
              </div>
              <div className="relative mt-2 flex items-center gap-2 text-xs">
                <span className="font-display font-bold ink-1">{settings.assistantName || 'Novva'}</span>
                <span className="ink-4">·</span>
                <span className={cn('font-medium', accent.text)}>{MASCOT_MOOD_LABELS[previewMood]}</span>
              </div>
              <div className="relative mt-2 flex w-40 items-center gap-2">
                <span className="font-mono text-[10px] font-semibold ink-2 tabular-nums">Nv {level}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-track">
                  <div className={cn('h-full rounded-full transition-[width] duration-300', accent.dot)} style={{ width: `${levelPct}%` }} />
                </div>
                <span className="font-mono text-[10px] ink-4 tabular-nums">{xp}xp</span>
              </div>
            </div>

            <div>
              <SectionLabel className="mb-1.5">Testar expressões</SectionLabel>
              <div className="flex flex-wrap gap-1">
                {PREVIEW_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreviewMood(m)}
                    className={cn(
                      'novva-press focus-ring rounded-lg border px-2 py-0.5 text-[10px] font-medium',
                      previewMood === m
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1'
                    )}
                  >
                    {MASCOT_MOOD_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Right: Full Mascot controls Bento Card */}
          <section
            aria-label="Controles do mascote"
            className="bento-card min-h-0 space-y-3 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-7"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block rounded-xl border border-hairline surface-inset p-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">
                  Nome (também &quot;Ei, ...&quot;)
                </span>
                <input
                  type="text"
                  value={settings.assistantName}
                  onChange={(e) => patch({ assistantName: e.target.value })}
                  placeholder="Novva"
                  className="mt-1 w-full rounded-lg border border-hairline surface-panel px-2.5 py-1 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
              <label className="block rounded-xl border border-hairline surface-inset p-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">
                  Como chamar você
                </span>
                <input
                  type="text"
                  value={settings.userName}
                  onChange={(e) => patch({ userName: e.target.value })}
                  placeholder="Seu nome"
                  className="mt-1 w-full rounded-lg border border-hairline surface-panel px-2.5 py-1 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                />
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <SectionLabel>Cor da bolinha</SectionLabel>
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] ink-3">
                  <span>Livre</span>
                  <input
                    type="color"
                    value={settings.mascot.bodyColor}
                    onChange={(e) => patchMascot({ bodyColor: e.target.value })}
                    className="size-4 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </label>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {MASCOT_BODY_PRESETS.map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => patchMascot({ bodyColor: b.color, eyeColor: b.eye })}
                    className={cn(
                      'novva-press inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px]',
                      settings.mascot.bodyColor.toLowerCase() === b.color.toLowerCase()
                        ? 'border-hairline-strong surface-raised ink-1'
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    <span
                      className="size-2.5 rounded-full border border-hairline-strong"
                      style={{ backgroundColor: b.color }}
                    />
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <SectionLabel className="mb-1.5">Estilo dos olhos</SectionLabel>
                <div className="grid grid-cols-3 gap-1">
                  {MASCOT_EYE_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => patchMascot({ eyeStyle: st.id })}
                      className={cn(
                        'novva-press rounded-md border py-1 text-[11px]',
                        settings.mascot.eyeStyle === st.id
                          ? 'border-hairline-strong surface-raised ink-1'
                          : 'border-hairline surface-inset ink-3 hover-ink-1'
                      )}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <SectionLabel>Cor dos olhos</SectionLabel>
                  <input
                    type="color"
                    value={settings.mascot.eyeColor}
                    onChange={(e) => patchMascot({ eyeColor: e.target.value })}
                    aria-label="Cor personalizada dos olhos"
                    className="size-4 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MASCOT_EYE_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Olhos ${hex}`}
                      onClick={() => patchMascot({ eyeColor: hex })}
                      className={cn(
                        'novva-press size-6 rounded-full border',
                        settings.mascot.eyeColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-white ring-1 ring-white/40'
                          : 'border-white/15'
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <SectionLabel className="mb-1.5">Acessório</SectionLabel>
              <div className="flex flex-wrap gap-1">
                {MASCOT_ACCESSORIES.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => patchMascot({ accessory: acc.id })}
                    className={cn(
                      'novva-press rounded-md border px-2 py-1 text-[11px]',
                      settings.mascot.accessory === acc.id
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-hairline pt-2.5 sm:grid-cols-2">
              <div>
                <SectionLabel className="mb-1.5">Cor do visor</SectionLabel>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'Sem visor', value: 'none' },
                    { label: 'Preto', value: '#09090b' },
                    { label: 'Grafite', value: '#27272a' },
                    { label: 'Azul', value: '#1e293b' },
                    { label: 'Verde', value: '#052e16' },
                    { label: 'Roxo', value: '#2e1065' },
                  ].map((v) => {
                    const active = (settings.mascot.visorColor || 'none') === v.value;
                    return (
                      <button
                        key={v.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => patchMascot({ visorColor: v.value })}
                        className={cn(
                          'novva-press inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px]',
                          active
                            ? 'border-hairline-strong surface-raised ink-1'
                            : 'border-hairline surface-inset ink-3 hover-ink-1'
                        )}
                      >
                        {v.value !== 'none' && (
                          <span
                            className="size-2.5 rounded-full border border-hairline-strong"
                            style={{ backgroundColor: v.value }}
                          />
                        )}
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <SectionLabel className="mb-1.5">Tamanho no entalho</SectionLabel>
                <SegmentedControl<'sm' | 'md' | 'lg'>
                  layoutGroupId="mascot-notch-size"
                  size="xs"
                  value={settings.mascot.notchSize || 'md'}
                  onChange={(notchSize) => {
                    const collapsedHeight = notchSize === 'sm' ? 34 : notchSize === 'lg' ? 46 : 40;
                    const scale = notchSize === 'sm' ? 0.9 : notchSize === 'lg' ? 1.15 : 1;
                    onUpdate({
                      ...settings,
                      mascot: { ...settings.mascot, notchSize, scale },
                      bar: { ...settings.bar, collapsedHeight },
                    });
                  }}
                  options={[
                    { id: 'sm', label: 'Pequeno' },
                    { id: 'md', label: 'Médio' },
                    { id: 'lg', label: 'Grande' },
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center gap-3 border-t border-hairline pt-2">
              <span className="text-[11px] ink-3">Tamanho</span>
              <PrecisionSlider
                value={Math.round(settings.mascot.scale * 100)}
                min={85}
                max={125}
                accent={accent}
                ariaLabel="Tamanho do mascote"
                onChange={(v) => patchMascot({ scale: Number((v / 100).toFixed(2)) })}
              />
              <span className="w-9 text-right font-mono text-[11px] ink-2 tabular-nums">
                {Math.round(settings.mascot.scale * 100)}%
              </span>
            </div>

            <div className="divide-y divide-hairline rounded-xl border border-hairline surface-inset px-2.5 py-0.5">
              <ToggleSwitch
                label="Piscar naturalmente"
                checked={settings.mascot.blinkEnabled}
                accent={accent}
                onCheckedChange={(v) => patchMascot({ blinkEnabled: v })}
              />
              <ToggleSwitch
                label="Olhos seguem o mouse"
                checked={settings.mascot.eyeTracking}
                accent={accent}
                onCheckedChange={(v) => patchMascot({ eyeTracking: v })}
              />
              <ToggleSwitch
                label="Bochechas em humores felizes"
                checked={settings.mascot.blushEnabled}
                accent={accent}
                onCheckedChange={(v) => patchMascot({ blushEnabled: v })}
              />
            </div>
          </section>
        </div>
      )}

      {/* FULL BAR PERSONALIZATION STUDIO */}
      {activeSection === 'bar' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
          {/* Left Bento Card: Layout, Shape, Theme, Accent, Identity */}
          <section
            aria-label="Aparência da barra"
            className="bento-card min-h-0 space-y-3 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-6"
          >
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Layout</SectionLabel>
              <SegmentedControl<BarLayoutMode>
                layoutGroupId="bar-layout-mode"
                size="xs"
                value={settings.bar.layout}
                onChange={(layout) => patchBar({ layout })}
                options={[
                  { id: 'classic', label: 'Clássico' },
                  { id: 'columns', label: 'Colunas' },
                ]}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <SectionLabel>Formato</SectionLabel>
                <SegmentedControl<BarShape>
                  layoutGroupId="bar-shape-mode"
                  size="xs"
                  value={settings.bar.shape}
                  onChange={(shape) => patchBar({ shape })}
                  options={[
                    { id: 'notch', label: 'Entalho' },
                    { id: 'island', label: 'Ilha' },
                    { id: 'capsule', label: 'Cápsula' },
                  ]}
                />
              </div>
              <p className="text-right text-[10px] ink-4">
                {settings.bar.shape === 'notch'
                  ? 'Colado no topo da tela, estilo MacBook Notch.'
                  : settings.bar.shape === 'island'
                    ? 'Dock flutuante retangular com cantos suaves (squircle).'
                    : 'Pílula slim 100% arredondada com borda iluminada.'}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Posição</SectionLabel>
              <SegmentedControl<BarPosition>
                layoutGroupId="bar-position-mode"
                size="xs"
                value={settings.bar.position || 'top-center'}
                onChange={(position) => patchBar({ position })}
                options={[
                  { id: 'top-left', label: 'Canto esq.' },
                  { id: 'top-center', label: 'Centro' },
                  { id: 'top-right', label: 'Canto dir.' },
                ]}
              />
            </div>

            <div>
              <SectionLabel className="mb-1.5">Som de chamado</SectionLabel>
              <div className="flex flex-wrap gap-1">
                {CALL_SOUND_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      patch({ callSound: opt.id });
                      playCallSound(opt.id);
                    }}
                    className={cn(
                      'novva-press rounded-lg border px-2 py-1 text-[11px] font-medium',
                      settings.callSound === opt.id
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <SectionLabel className="mb-1.5">Tema da barra</SectionLabel>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(SURFACE_THEMES) as SurfaceTheme[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => patchBar({ surface: key })}
                    className={cn(
                      'novva-press rounded-lg border px-2.5 py-1 text-[11px] font-medium',
                      settings.bar.surface === key
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    {SURFACE_THEMES[key].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <SectionLabel>Cor de destaque</SectionLabel>
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] ink-3">
                  <span>Personalizada</span>
                  <input
                    type="color"
                    value={settings.bar.customAccentHex}
                    onChange={(e) => {
                      onUpdate({
                        ...settings,
                        accent: 'custom',
                        bar: { ...settings.bar, customAccentHex: e.target.value },
                      });
                    }}
                    className="size-4 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['lime', 'emerald', 'sky', 'violet', 'amber', 'rose'] as AccentPreset[]).map((key) => {
                  const tok = ACCENT_TOKENS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => patch({ accent: key })}
                      className={cn(
                        'novva-press inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px]',
                        settings.accent === key
                          ? 'border-hairline-strong surface-raised ink-1'
                          : 'border-hairline surface-inset ink-3 hover-ink-1'
                      )}
                    >
                      <span className={cn('size-2 rounded-full', tok.swatch)} />
                      {tok.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right Bento Card: Exact geometry sliders + assistant name */}
          <section
            aria-label="Dimensões e geometria"
            className="bento-card min-h-0 space-y-2.5 overflow-y-auto rounded-2xl border border-hairline p-3 sm:col-span-6"
          >
            <SectionLabel>Dimensões e geometria</SectionLabel>

            <SliderField
              label="Largura recolhida"
              value={settings.bar.collapsedWidth}
              min={200}
              max={640}
              unit="px"
              accent={accent}
              onChange={(v) => patchBar({ collapsedWidth: v, pillAutoWidth: false })}
            />
            <SliderField
              label="Largura expandida"
              value={settings.bar.expandedWidth}
              min={660}
              max={980}
              unit="px"
              accent={accent}
              onChange={(v) => patchBar({ expandedWidth: v })}
            />
            <SliderField
              label="Altura recolhida"
              value={settings.bar.collapsedHeight}
              min={34}
              max={50}
              unit="px"
              accent={accent}
              onChange={(v) => patchBar({ collapsedHeight: v })}
            />
            <SliderField
              label="Arredondamento"
              value={settings.bar.borderRadius}
              min={10}
              max={28}
              unit="px"
              accent={accent}
              onChange={(v) => patchBar({ borderRadius: v })}
            />
            <SliderField
              label="Opacidade"
              value={settings.bar.opacity}
              min={72}
              max={100}
              unit="%"
              accent={accent}
              onChange={(v) => patchBar({ opacity: v })}
            />
            <SliderField
              label="Distância do topo"
              value={settings.bar.topOffset}
              min={0}
              max={24}
              unit="px"
              accent={accent}
              onChange={(v) => patchBar({ topOffset: v })}
            />

            <label className="block rounded-xl border border-hairline surface-inset p-2.5">
              <span className="text-[11px] font-medium ink-2">Nome exibido na barra</span>
              <input
                type="text"
                value={settings.assistantName}
                onChange={(e) => patch({ assistantName: e.target.value })}
                placeholder="Novva"
                className="mt-1.5 w-full rounded-lg border border-hairline surface-panel px-2.5 py-1.5 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
              />
            </label>
          </section>
        </div>
      )}
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  unit,
  accent,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  accent: AccentTokens;
  onChange: (val: number) => void;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-28 shrink-0 text-[11px] ink-2">{label}</span>
      <PrecisionSlider
        value={value}
        min={min}
        max={max}
        accent={accent}
        ariaLabel={label}
        onChange={onChange}
      />
      <span className="w-12 shrink-0 text-right font-mono text-[11px] ink-3 tabular-nums">
        {value}
        {unit}
      </span>
    </div>
  );
}
