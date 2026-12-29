import type { CSSProperties } from 'react';
import type { AccentPreset, SurfaceTheme } from '@/types/novva';

export interface AccentTokens {
  label: string;
  dot: string;
  text: string;
  bgSoft: string;
  bgSolid: string;
  border: string;
  stroke: string;
  swatch: string;
  hex: string;
}

export const ACCENT_TOKENS: Record<AccentPreset, AccentTokens> = {
  lime: {
    label: 'Lima',
    dot: 'bg-[#9bf35a]',
    text: 'text-[#9bf35a]',
    bgSoft: 'bg-[#9bf35a]/14',
    bgSolid: 'bg-[#9bf35a] text-[#0b1006] hover:bg-[#aef777]',
    border: 'border-[#9bf35a]/40',
    stroke: '#9bf35a',
    swatch: 'bg-[#9bf35a]',
    hex: '#9bf35a',
  },
  emerald: {
    label: 'Esmeralda',
    dot: 'bg-emerald-400',
    text: 'text-emerald-400',
    bgSoft: 'bg-emerald-400/14',
    bgSolid: 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300',
    border: 'border-emerald-400/38',
    stroke: '#34d399',
    swatch: 'bg-emerald-400',
    hex: '#34d399',
  },
  sky: {
    label: 'Ciano',
    dot: 'bg-[#5ad8ff]',
    text: 'text-[#5ad8ff]',
    bgSoft: 'bg-[#5ad8ff]/14',
    bgSolid: 'bg-[#5ad8ff] text-[#05121a] hover:bg-[#7ce2ff]',
    border: 'border-[#5ad8ff]/38',
    stroke: '#5ad8ff',
    swatch: 'bg-[#5ad8ff]',
    hex: '#5ad8ff',
  },
  violet: {
    label: 'Lavanda',
    dot: 'bg-[#b49bff]',
    text: 'text-[#b49bff]',
    bgSoft: 'bg-[#b49bff]/14',
    bgSolid: 'bg-[#b49bff] text-[#0e0a1a] hover:bg-[#c6b2ff]',
    border: 'border-[#b49bff]/38',
    stroke: '#b49bff',
    swatch: 'bg-[#b49bff]',
    hex: '#b49bff',
  },
  amber: {
    label: 'Âmbar',
    dot: 'bg-[#ffb340]',
    text: 'text-[#ffb340]',
    bgSoft: 'bg-[#ffb340]/14',
    bgSolid: 'bg-[#ffb340] text-[#171005] hover:bg-[#ffc366]',
    border: 'border-[#ffb340]/38',
    stroke: '#ffb340',
    swatch: 'bg-[#ffb340]',
    hex: '#ffb340',
  },
  rose: {
    label: 'Rosa',
    dot: 'bg-[#ff7ac8]',
    text: 'text-[#ff7ac8]',
    bgSoft: 'bg-[#ff7ac8]/14',
    bgSolid: 'bg-[#ff7ac8] text-[#1a0712] hover:bg-[#ff96d3]',
    border: 'border-[#ff7ac8]/38',
    stroke: '#ff7ac8',
    swatch: 'bg-[#ff7ac8]',
    hex: '#ff7ac8',
  },
  custom: {
    label: 'Livre',
    dot: 'bg-[var(--novva-accent)]',
    text: 'text-[var(--novva-accent)]',
    bgSoft: 'bg-[color-mix(in_srgb,var(--novva-accent)_15%,transparent)]',
    bgSolid: 'bg-[var(--novva-accent)] text-zinc-950 hover:opacity-90',
    border: 'border-[color-mix(in_srgb,var(--novva-accent)_40%,transparent)]',
    stroke: 'var(--novva-accent)',
    swatch: 'bg-[var(--novva-accent)]',
    hex: '#9bf35a',
  },
};

export function resolveAccentTokens(preset: AccentPreset, customHex?: string): AccentTokens {
  const base = ACCENT_TOKENS[preset] || ACCENT_TOKENS.lime;
  if (preset !== 'custom') return base;
  const hex = /^#[0-9a-f]{6}$/i.test(customHex || '') ? customHex! : '#9bf35a';
  return { ...base, hex, stroke: hex };
}

export interface SurfaceThemeDef {
  id: SurfaceTheme;
  label: string;
  vars: Record<string, string>;
}

export const SURFACE_THEMES: Record<SurfaceTheme, SurfaceThemeDef> = {
  obsidian: {
    id: 'obsidian',
    label: 'Obsidiana',
    vars: {
      '--novva-bezel': '#050508',
      '--novva-surface': '#111219',
      '--novva-raised': '#191b25',
      '--novva-inset': '#0a0b10',
      '--novva-hairline': 'rgba(205, 214, 246, 0.09)',
      '--novva-hairline-strong': 'rgba(205, 214, 246, 0.18)',
      '--novva-divider': 'rgba(205, 214, 246, 0.08)',
      '--novva-track': 'rgba(205, 214, 246, 0.13)',
      '--novva-ring': 'rgba(155, 243, 90, 0.45)',
      '--novva-control-bg': '#f2f4ff',
      '--novva-control-fg': '#07080d',
      '--novva-ink-1': '#f2f4ff',
      '--novva-ink-2': '#aeb4d0',
      '--novva-ink-3': '#767c99',
      '--novva-ink-4': '#4b5068',
    },
  },
  midnight: {
    id: 'midnight',
    label: 'Noite',
    vars: {
      '--novva-bezel': '#0d0e1a',
      '--novva-surface': '#161829',
      '--novva-raised': '#1f2238',
      '--novva-inset': '#090a14',
      '--novva-hairline': 'rgba(196, 205, 245, 0.12)',
      '--novva-hairline-strong': 'rgba(196, 205, 245, 0.24)',
      '--novva-divider': 'rgba(196, 205, 245, 0.10)',
      '--novva-track': 'rgba(196, 205, 245, 0.15)',
      '--novva-ring': 'rgba(155, 243, 90, 0.48)',
      '--novva-control-bg': '#f1f3ff',
      '--novva-control-fg': '#0d0e1a',
      '--novva-ink-1': '#f1f3ff',
      '--novva-ink-2': '#b6bce0',
      '--novva-ink-3': '#838ab0',
      '--novva-ink-4': '#51577a',
    },
  },
  graphite: {
    id: 'graphite',
    label: 'Grafite',
    vars: {
      '--novva-bezel': '#121318',
      '--novva-surface': '#1b1d24',
      '--novva-raised': '#242731',
      '--novva-inset': '#0e0f14',
      '--novva-hairline': 'rgba(255, 255, 255, 0.09)',
      '--novva-hairline-strong': 'rgba(255, 255, 255, 0.18)',
      '--novva-divider': 'rgba(255, 255, 255, 0.08)',
      '--novva-track': 'rgba(255, 255, 255, 0.12)',
      '--novva-ring': 'rgba(255, 255, 255, 0.36)',
      '--novva-control-bg': '#f6f7f9',
      '--novva-control-fg': '#111216',
      '--novva-ink-1': '#f6f7f9',
      '--novva-ink-2': '#c2c5cf',
      '--novva-ink-3': '#858a99',
      '--novva-ink-4': '#555a66',
    },
  },
  glass: {
    id: 'glass',
    label: 'Vidro',
    vars: {
      '--novva-bezel': 'rgba(10, 11, 18, 0.80)',
      '--novva-surface': 'rgba(22, 24, 36, 0.74)',
      '--novva-raised': 'rgba(36, 39, 56, 0.84)',
      '--novva-inset': 'rgba(7, 8, 13, 0.70)',
      '--novva-hairline': 'rgba(220, 228, 255, 0.13)',
      '--novva-hairline-strong': 'rgba(220, 228, 255, 0.24)',
      '--novva-divider': 'rgba(220, 228, 255, 0.10)',
      '--novva-track': 'rgba(220, 228, 255, 0.15)',
      '--novva-ring': 'rgba(220, 228, 255, 0.44)',
      '--novva-control-bg': '#fafafa',
      '--novva-control-fg': '#09090b',
      '--novva-ink-1': '#fafafa',
      '--novva-ink-2': '#d4d8ec',
      '--novva-ink-3': '#959cb8',
      '--novva-ink-4': '#626882',
    },
  },
  light: {
    id: 'light',
    label: 'Claro',
    vars: {
      '--novva-bezel': '#f5f6fa',
      '--novva-surface': '#ffffff',
      '--novva-raised': '#ebedf5',
      '--novva-inset': '#eef0f6',
      '--novva-hairline': 'rgba(13, 14, 26, 0.10)',
      '--novva-hairline-strong': 'rgba(13, 14, 26, 0.20)',
      '--novva-divider': 'rgba(13, 14, 26, 0.08)',
      '--novva-track': 'rgba(13, 14, 26, 0.14)',
      '--novva-ring': 'rgba(13, 14, 26, 0.40)',
      '--novva-control-bg': '#11121c',
      '--novva-control-fg': '#fafbff',
      '--novva-ink-1': '#0d0e1a',
      '--novva-ink-2': '#3e4259',
      '--novva-ink-3': '#666b85',
      '--novva-ink-4': '#9197b0',
    },
  },
};

export function getSurfaceCssVars(
  theme: SurfaceTheme,
  customAccentHex: string
): CSSProperties {
  const def = SURFACE_THEMES[theme] || SURFACE_THEMES.obsidian;
  const safeHex = /^#[0-9a-f]{6}$/i.test(customAccentHex || '') ? customAccentHex : '#9bf35a';
  return {
    ...def.vars,
    '--novva-accent': safeHex,
  } as CSSProperties;
}
