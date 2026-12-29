import { motion } from 'motion/react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { NovvaMascot } from '@/components/NovvaMascot';
import type { MascotConfig } from '@/types/novva';

interface NovvaSplashLoaderProps {
  accent: AccentTokens;
  mascot: MascotConfig;
  assistantName?: string;
  caption?: string;
}

export function NovvaSplashLoader({
  accent,
  mascot,
  assistantName = 'Novva',
  caption = 'Preparando seu assistente...',
}: NovvaSplashLoaderProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050508] select-none"
    >
      {/* Branded Novva Precision Orbital Mascot Emblem */}
      <div className="relative flex size-32 items-center justify-center">
        <svg
          viewBox="0 0 128 128"
          className="novva-orbit absolute inset-0 size-full"
          aria-hidden="true"
        >
          <circle
            cx="64"
            cy="64"
            r="56"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1.5"
          />
          <circle
            cx="64"
            cy="64"
            r="56"
            fill="none"
            stroke={accent.hex}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="68 284"
          />
        </svg>

        <svg
          viewBox="0 0 128 128"
          className="novva-orbit-rev absolute inset-0 size-full"
          aria-hidden="true"
        >
          <circle
            cx="64"
            cy="64"
            r="46"
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeDasharray="36 254"
          />
        </svg>

        <motion.div
          initial={{ scale: 0.86, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.08 }}
          className="relative z-10 flex size-20 items-center justify-center rounded-full border border-white/10 bg-[#08090e] shadow-2xl"
        >
          <NovvaMascot mood="happy" config={mascot} size={58} />
        </motion.div>
      </div>

      {/* Display Wordmark */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="mt-5 text-center"
      >
        <div className="font-display text-2xl font-extrabold text-[#f2f4ff]">
          {assistantName}
        </div>
        <div className="mt-1 font-mono text-[11px] text-[#767c99]">{caption}</div>
      </motion.div>

      {/* Silky Indeterminate Novva Progress Capsule */}
      <div className="mt-6 h-1 w-40 overflow-hidden rounded-full bg-white/10">
        <motion.div
          initial={{ x: '-100%' }}
          animate={{ x: '220%' }}
          transition={{ duration: 1.15, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }}
          className={cn('h-full w-1/2 rounded-full', accent.dot)}
        />
      </div>
    </motion.div>
  );
}

export function NovvaInlineLoader({
  accent,
  label = 'Carregando...',
}: {
  accent: AccentTokens;
  label?: string;
}) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-hairline surface-inset px-3 py-1.5 text-xs ink-2">
      <span className="relative flex size-3.5 items-center justify-center">
        <svg viewBox="0 0 20 20" className="novva-orbit size-3.5" aria-hidden="true">
          <circle
            cx="10"
            cy="10"
            r="7.5"
            fill="none"
            stroke="var(--novva-hairline-strong)"
            strokeWidth="2"
          />
          <circle
            cx="10"
            cy="10"
            r="7.5"
            fill="none"
            stroke={accent.hex}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="16 32"
          />
        </svg>
      </span>
      <span className="font-mono text-[11px]">{label}</span>
    </div>
  );
}
