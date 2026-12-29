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
  emerald: {
    label: 'Esmeralda',
    dot: 'bg-emerald-400',
    text: 'text-emerald-400',
    bgSoft: 'bg-emerald-400/12',
    bgSolid: 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300',
    border: 'border-emerald-400/35',
    stroke: '#34d399',
    swatch: 'bg-emerald-400',
    hex: '#34d399',
  },
  amber: {
    label: 'Âmbar',
    dot: 'bg-amber-400',
    text: 'text-amber-400',
    bgSoft: 'bg-amber-400/12',
    bgSolid: 'bg-amber-400 text-zinc-950 hover:bg-amber-300',
    border: 'border-amber-400/35',
    stroke: '#fbbf24',
    swatch: 'bg-amber-400',
    hex: '#fbbf24',
  },
  rose: {
    label: 'Carmim',
    dot: 'bg-rose-500',
    text: 'text-rose-400',
    bgSoft: 'bg-rose-500/12',
    bgSolid: 'bg-rose-500 text-white hover:bg-rose-400',
    border: 'border-rose-500/35',
    stroke: '#f43f5e',
    swatch: 'bg-rose-500',
    hex: '#f43f5e',
  },
  sky: {
    label: 'Gelo',
    dot: 'bg-sky-400',
    text: 'text-sky-400',
    bgSoft: 'bg-sky-400/12',
    bgSolid: 'bg-sky-400 text-zinc-950 hover:bg-sky-300',
    border: 'border-sky-400/35',
    stroke: '#38bdf8',
    swatch: 'bg-sky-400',
    hex: '#38bdf8',
  },
  violet: {
    label: 'Índigo',
    dot: 'bg-violet-400',
    text: 'text-violet-400',
    bgSoft: 'bg-violet-400/12',
    bgSolid: 'bg-violet-400 text-zinc-950 hover:bg-violet-300',
    border: 'border-violet-400/35',
    stroke: '#a78bfa',
    swatch: 'bg-violet-400',
    hex: '#a78bfa',
  },
  custom: {
    label: 'Livre',
    dot: 'bg-[var(--novva-accent)]',
    text: 'text-[var(--novva-accent)]',
    bgSoft: 'bg-[color-mix(in_srgb,var(--novva-accent)_14%,transparent)]',
    bgSolid: 'bg-[var(--novva-accent)] text-zinc-950 hover:opacity-90',
    border: 'border-[color-mix(in_srgb,var(--novva-accent)_40%,transparent)]',
    stroke: 'var(--novva-accent)',
    swatch: 'bg-[var(--novva-accent)]',
    hex: '#34d399',
  },
};

export function resolveAccentTokens(preset: AccentPreset, customHex?: string): AccentTokens {
  const base = ACCENT_TOKENS[preset] || ACCENT_TOKENS.emerald;
  if (preset !== 'custom') return base;
  const hex = /^#[0-9a-f]{6}$/i.test(customHex || '') ? customHex! : '#34d399';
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
      '--novva-bezel': '#08080a',
      '--novva-surface': '#101013',
      '--novva-raised': '#17171c',
      '--novva-inset': '#0b0b0e',
      '--novva-hairline': 'rgba(255, 255, 255, 0.07)',
      '--novva-hairline-strong': 'rgba(255, 255, 255, 0.14)',
      '--novva-divider': 'rgba(255, 255, 255, 0.07)',
      '--novva-track': 'rgba(255, 255, 255, 0.11)',
      '--novva-ring': 'rgba(255, 255, 255, 0.34)',
      '--novva-control-bg': '#f4f4f6',
      '--novva-control-fg': '#09090b',
      '--novva-ink-1': '#f4f4f6',
      '--novva-ink-2': '#b4b4bd',
      '--novva-ink-3': '#71717c',
      '--novva-ink-4': '#484852',
    },
  },
  graphite: {
    id: 'graphite',
    label: 'Grafite',
    vars: {
      '--novva-bezel': '#141519',
      '--novva-surface': '#1c1e24',
      '--novva-raised': '#242730',
      '--novva-inset': '#111216',
      '--novva-hairline': 'rgba(255, 255, 255, 0.09)',
      '--novva-hairline-strong': 'rgba(255, 255, 255, 0.17)',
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
      '--novva-bezel': 'rgba(12, 12, 16, 0.82)',
      '--novva-surface': 'rgba(24, 24, 30, 0.72)',
      '--novva-raised': 'rgba(38, 38, 48, 0.82)',
      '--novva-inset': 'rgba(8, 8, 12, 0.68)',
      '--novva-hairline': 'rgba(255, 255, 255, 0.12)',
      '--novva-hairline-strong': 'rgba(255, 255, 255, 0.22)',
      '--novva-divider': 'rgba(255, 255, 255, 0.10)',
      '--novva-track': 'rgba(255, 255, 255, 0.14)',
      '--novva-ring': 'rgba(255, 255, 255, 0.42)',
      '--novva-control-bg': '#fafafa',
      '--novva-control-fg': '#09090b',
      '--novva-ink-1': '#fafafa',
      '--novva-ink-2': '#d4d4dc',
      '--novva-ink-3': '#9494a3',
      '--novva-ink-4': '#60606e',
    },
  },
  midnight: {
    id: 'midnight',
    label: 'Meia-noite',
    vars: {
      '--novva-bezel': '#060c14',
      '--novva-surface': '#0b1523',
      '--novva-raised': '#112136',
      '--novva-inset': '#07101b',
      '--novva-hairline': 'rgba(125, 211, 252, 0.12)',
      '--novva-hairline-strong': 'rgba(125, 211, 252, 0.24)',
      '--novva-divider': 'rgba(125, 211, 252, 0.10)',
      '--novva-track': 'rgba(125, 211, 252, 0.14)',
      '--novva-ring': 'rgba(125, 211, 252, 0.48)',
      '--novva-control-bg': '#f0f9ff',
      '--novva-control-fg': '#060c14',
      '--novva-ink-1': '#f0f9ff',
      '--novva-ink-2': '#bae6fd',
      '--novva-ink-3': '#6e9ec2',
      '--novva-ink-4': '#3b6485',
    },
  },
  light: {
    id: 'light',
    label: 'Claro',
    vars: {
      '--novva-bezel': '#f4f4f6',
      '--novva-surface': '#ffffff',
      '--novva-raised': '#e9e9ee',
      '--novva-inset': '#ebebf0',
      '--novva-hairline': 'rgba(9, 9, 11, 0.10)',
      '--novva-hairline-strong': 'rgba(9, 9, 11, 0.20)',
      '--novva-divider': 'rgba(9, 9, 11, 0.08)',
      '--novva-track': 'rgba(9, 9, 11, 0.14)',
      '--novva-ring': 'rgba(9, 9, 11, 0.42)',
      '--novva-control-bg': '#18181b',
      '--novva-control-fg': '#fafafa',
      '--novva-ink-1': '#09090b',
      '--novva-ink-2': '#3f3f46',
      '--novva-ink-3': '#63636e',
      '--novva-ink-4': '#8e8e99',
    },
  },
};

export function getSurfaceCssVars(
  theme: SurfaceTheme,
  customAccentHex: string
): CSSProperties {
  const def = SURFACE_THEMES[theme] || SURFACE_THEMES.obsidian;
  const safeHex = /^#[0-9a-f]{6}$/i.test(customAccentHex || '') ? customAccentHex : '#34d399';
  return {
    ...def.vars,
    '--novva-accent': safeHex,
  } as CSSProperties;
}
