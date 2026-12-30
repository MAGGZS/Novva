import { useState } from 'react';
import { GripHorizontal, RotateCcw, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
  ACCENT_TOKENS,
  SURFACE_THEMES,
  type AccentTokens,
} from '@/lib/accent';
import { DEFAULT_BAR_CONFIG, DEFAULT_MASCOT_CONFIG } from '@/lib/defaults';
import { desktopBridge } from '@/lib/desktopBridge';
import {
  CollapsedPillContent,
  PILL_PRESETS,
  PILL_WIDGET_CATALOG,
} from '@/components/CollapsedPillContent';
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
  AssistantMood,
  BarCustomization,
  BarLayoutMode,
  BarPosition,
  BarShape,
  MascotConfig,
  NovvaSettings,
  NowPlayingSnapshot,
  PillDividerStyle,
  PillMediaStyle,
  PillWidgetId,
  QuotesSnapshot,
  SurfaceTheme,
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
  onUpdate,
  onStatusFeedback,
}: CustomizeViewProps) {
  const [section, setSection] = useState<'mascot' | 'pill' | 'bar'>('pill');
  const [previewMood, setPreviewMood] = useState<AssistantMood>('idle');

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

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* Top Bento switcher: Ilha recolhida · Mascote · Barra e layout */}
      <div className="bento-card flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-hairline px-3 py-2">
        <SegmentedControl<'pill' | 'mascot' | 'bar'>
          layoutGroupId="customize-section"
          size="xs"
          value={section}
          onChange={setSection}
          options={[
            { id: 'pill', label: 'Ilha recolhida' },
            { id: 'mascot', label: 'Mascote' },
            { id: 'bar', label: 'Barra e layout' },
          ]}
        />

        <button
          type="button"
          onClick={() => {
            if (section === 'mascot') {
              patchMascot({ ...DEFAULT_MASCOT_CONFIG });
              onStatusFeedback('Mascote restaurado.');
            } else if (section === 'pill') {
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

      {/* COLLAPSED PILL COMPLETE CUSTOMIZER */}
      {section === 'pill' && (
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
      {section === 'mascot' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
          {/* Live orb preview + 13 moods tester Bento Card */}
          <section
            aria-label="Prévia do mascote"
            className="bento-card flex min-h-0 flex-col justify-between gap-3 rounded-2xl border border-hairline p-3 sm:col-span-5"
          >
            <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-hairline surface-inset py-4">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-8 size-32 rounded-full opacity-20 blur-2xl"
                style={{ backgroundColor: accent.hex }}
              />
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
      {section === 'bar' && (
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
