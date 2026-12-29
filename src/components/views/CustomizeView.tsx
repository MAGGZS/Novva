import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
  ACCENT_TOKENS,
  SURFACE_THEMES,
  type AccentTokens,
} from '@/lib/accent';
import { DEFAULT_BAR_CONFIG, DEFAULT_MASCOT_CONFIG } from '@/lib/defaults';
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
  SurfaceTheme,
} from '@/types/novva';

interface CustomizeViewProps {
  accent: AccentTokens;
  settings: NovvaSettings;
  xp: number;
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
  onUpdate,
  onStatusFeedback,
}: CustomizeViewProps) {
  const [section, setSection] = useState<'mascot' | 'bar'>('mascot');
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

  const level = Math.floor(xp / 50) + 1;
  const levelPct = (xp % 50) * 2;

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Top switcher: Mascote vs Barra */}
      <div className="flex items-center justify-between gap-2">
        <SegmentedControl<'mascot' | 'bar'>
          layoutGroupId="customize-section"
          size="xs"
          value={section}
          onChange={setSection}
          options={[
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
            } else {
              onUpdate({
                ...settings,
                accent: 'emerald',
                barShape: DEFAULT_BAR_CONFIG.shape,
                bar: { ...DEFAULT_BAR_CONFIG },
              });
              onStatusFeedback('Barra restaurada para o padrão.');
            }
          }}
          className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-[11px] ink-3 hover-ink-1"
        >
          <RotateCcw className="size-3" />
          Restaurar
        </button>
      </div>

      {/* MASCOT CUSTOMIZER */}
      {section === 'mascot' ? (
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-hairline overflow-y-auto sm:grid-cols-12 sm:divide-x sm:divide-y-0 sm:overflow-hidden">
          {/* Live orb preview + 13 moods tester */}
          <div className="flex flex-col justify-between gap-3 pb-3 sm:col-span-5 sm:pb-0 sm:pr-4">
            <div className="flex flex-col items-center justify-center rounded-xl border border-hairline surface-inset py-4">
              <NovvaMascot mood={previewMood} config={settings.mascot} size={76} />
              <div className="mt-2 flex items-center gap-2 text-xs">
                <span className="font-medium ink-1">{settings.assistantName || 'Novva'}</span>
                <span className="ink-4">·</span>
                <span className="ink-3">{MASCOT_MOOD_LABELS[previewMood]}</span>
              </div>
              <div className="mt-2 flex w-40 items-center gap-2">
                <span className="font-mono text-[10px] ink-3 tabular-nums">Nv {level}</span>
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-track">
                  <div className={cn('h-full rounded-full', accent.dot)} style={{ width: `${levelPct}%` }} />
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
                      'novva-press rounded-md border px-2 py-0.5 text-[10px] font-medium',
                      previewMood === m
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    {MASCOT_MOOD_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Full Mascot controls */}
          <div className="space-y-3 overflow-y-auto pt-3 pr-1 sm:col-span-7 sm:pl-4 sm:pt-0">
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

            <div className="divide-y divide-hairline border-t border-hairline">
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
          </div>
        </div>
      ) : (
        /* FULL BAR PERSONALIZATION STUDIO */
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-hairline overflow-y-auto sm:grid-cols-12 sm:divide-x sm:divide-y-0 sm:overflow-hidden">
          {/* Left: Layout, Shape, Theme, Accent, Identity */}
          <div className="space-y-3 overflow-y-auto pb-3 pr-1 sm:col-span-6 sm:pb-0 sm:pr-4">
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

            <div>
              <SectionLabel className="mb-1.5">Visível na barra recolhida</SectionLabel>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['showMascot', 'Mascote'],
                    ['showBrand', 'Nome'],
                    ['showCpu', 'CPU'],
                    ['showRam', 'RAM'],
                    ['showClock', 'Relógio'],
                    ['showWeather', 'Clima'],
                    ['showMic', 'Microfone'],
                  ] as const
                ).map(([field, label]) => {
                  const on = settings.bar[field];
                  return (
                    <button
                      key={field}
                      type="button"
                      onClick={() => patchBar({ [field]: !on })}
                      className={cn(
                        'novva-press rounded-md border px-2 py-1 text-[11px]',
                        on
                          ? cn(accent.border, accent.bgSoft, accent.text)
                          : 'border-hairline surface-inset ink-4 hover-ink-1'
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Exact geometry sliders + assistant name */}
          <div className="space-y-2.5 overflow-y-auto pt-3 pr-1 sm:col-span-6 sm:pl-4 sm:pt-0">
            <SectionLabel>Dimensões e geometria</SectionLabel>

            <SliderField
              label="Largura recolhida"
              value={settings.bar.collapsedWidth}
              min={200}
              max={460}
              unit="px"
              accent={accent}
              onChange={(v) => patchBar({ collapsedWidth: v })}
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

            <label className="block border-t border-hairline pt-2">
              <span className="text-[11px] ink-3">Nome exibido na barra</span>
              <input
                type="text"
                value={settings.assistantName}
                onChange={(e) => patch({ assistantName: e.target.value })}
                placeholder="Novva"
                className="mt-1 w-full rounded-lg border border-hairline surface-inset px-2.5 py-1 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
              />
            </label>
          </div>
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
