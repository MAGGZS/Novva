import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  EyeOff,
  Languages,
  Maximize2,
  Terminal,
  Timer,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';

export type RadialActionId =
  | 'terminal'
  | 'translate'
  | 'pomodoro'
  | 'privacy'
  | 'hud'
  | 'clean-temp';

interface RadialMenuProps {
  accent: AccentTokens;
  clockText: string;
  onSelect: (action: RadialActionId) => void;
  onClose: () => void;
}

const ITEMS: Array<{
  id: RadialActionId;
  label: string;
  hint: string;
  icon: typeof Terminal;
  angleDeg: number;
}> = [
  { id: 'terminal', label: 'Terminal', hint: 'Abre o console', icon: Terminal, angleDeg: -90 },
  { id: 'translate', label: 'Traduzir', hint: 'Texto copiado', icon: Languages, angleDeg: -30 },
  { id: 'pomodoro', label: 'Foco 25m', hint: 'Inicia contador', icon: Timer, angleDeg: 30 },
  { id: 'privacy', label: 'Borrão', hint: 'Oculta textos', icon: EyeOff, angleDeg: 90 },
  { id: 'hud', label: 'Tela cheia', hint: 'Modo foco', icon: Maximize2, angleDeg: 150 },
  { id: 'clean-temp', label: 'Limpar', hint: 'Temporários', icon: Trash2, angleDeg: 210 },
];

export function RadialMenu({ accent, clockText, onSelect, onClose }: RadialMenuProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeItem = ITEMS.find((item) => item.id === hovered);
  const radius = 108;

  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14, ease: 'easeOut' }}
      onClick={onClose}
      role="dialog"
      aria-label="Menu radial"
    >
      <motion.div
        className="relative size-72 rounded-full border border-hairline-strong surface-bezel shadow-2xl"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 440, damping: 34 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
          <span className="font-mono text-lg font-semibold ink-1 tabular-nums">
            {activeItem ? activeItem.label : clockText}
          </span>
          <span className="mt-0.5 text-[11px] ink-3">
            {activeItem ? activeItem.hint : 'Esc fecha'}
          </span>
        </div>

        {ITEMS.map((item) => {
          const Icon = item.icon;
          const rad = (item.angleDeg * Math.PI) / 180;
          const x = Math.cos(rad) * radius;
          const y = Math.sin(rad) * radius;
          const isHot = hovered === item.id;

          return (
            <div
              key={item.id}
              style={{
                transform: `translate(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px))`,
              }}
              className="absolute left-1/2 top-1/2"
            >
              <button
                type="button"
                onMouseEnter={() => setHovered(item.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(item.id)}
                onClick={() => {
                  onSelect(item.id);
                  onClose();
                }}
                aria-label={`${item.label}: ${item.hint}`}
                className={cn(
                  'novva-press flex size-16 flex-col items-center justify-center gap-1 rounded-full border text-[10px] font-medium outline-none focus-visible:ring-1 focus-visible:ring-white/40',
                  isHot
                    ? cn('border-transparent shadow-lg', accent.bgSolid)
                    : 'border-hairline surface-panel ink-2 hover:border-hairline-strong hover-ink-1'
                )}
              >
                <Icon className="size-4" />
                <span className="max-w-14 truncate">{item.label}</span>
              </button>
            </div>
          );
        })}
      </motion.div>
    </motion.div>
  );
}
