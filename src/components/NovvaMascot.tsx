import { memo, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { AssistantMood, MascotAccessory, MascotConfig, MascotEyeStyle } from '@/types/novva';

export const MASCOT_MOOD_LABELS: Record<AssistantMood, string> = {
  idle: 'Repouso',
  listening: 'Ouvindo',
  thinking: 'Pensando',
  speaking: 'Falando',
  happy: 'Feliz',
  laugh: 'Rindo',
  love: 'Carinho',
  cool: 'Descolado',
  surprised: 'Surpreso',
  angry: 'Bravo',
  cry: 'Triste',
  sleep: 'Dormindo',
  done: 'Concluído',
  alert: 'Alerta',
};

export const MASCOT_EYE_STYLES: Array<{ id: MascotEyeStyle; label: string }> = [
  { id: 'pill', label: 'Pílula' },
  { id: 'round', label: 'Redondo' },
  { id: 'oval', label: 'Oval' },
  { id: 'big', label: 'Brilho' },
  { id: 'pixel', label: 'Pixel' },
  { id: 'line', label: 'Traço' },
];

export const MASCOT_ACCESSORIES: Array<{ id: MascotAccessory; label: string }> = [
  { id: 'none', label: 'Nenhum' },
  { id: 'headphones', label: 'Fones' },
  { id: 'glasses', label: 'Óculos' },
  { id: 'crown', label: 'Coroa' },
  { id: 'halo', label: 'Auréola' },
  { id: 'beanie', label: 'Gorro' },
  { id: 'cap', label: 'Boné' },
  { id: 'party', label: 'Festa' },
  { id: 'bow', label: 'Laço' },
  { id: 'horns', label: 'Chifrinhos' },
  { id: 'flower', label: 'Flor' },
];

export const MASCOT_BODY_PRESETS: Array<{ label: string; color: string; eye: string }> = [
  { label: 'Nuvem', color: '#f4f4f6', eye: '#09090b' },
  { label: 'Obsidiana', color: '#18181c', eye: '#f4f4f6' },
  { label: 'Menta', color: '#d1fae5', eye: '#064e3b' },
  { label: 'Gelo', color: '#e0f2fe', eye: '#0c4a6e' },
  { label: 'Âmbar', color: '#fef3c7', eye: '#78350f' },
  { label: 'Pêssego', color: '#ffedd5', eye: '#7c2d12' },
  { label: 'Lavanda', color: '#ede9fe', eye: '#4c1d95' },
  { label: 'Rosa', color: '#fce7f3', eye: '#831843' },
  { label: 'Grafite', color: '#3f3f46', eye: '#34d399' },
];

export const MASCOT_EYE_PRESETS = [
  '#09090b',
  '#f4f4f6',
  '#34d399',
  '#38bdf8',
  '#fbbf24',
  '#fb7185',
  '#a78bfa',
];

interface NovvaMascotProps {
  mood: AssistantMood;
  config: MascotConfig;
  size?: number;
  className?: string;
}

function renderNormalEye(x: number, y: number, style: MascotEyeStyle, color: string) {
  if (style === 'round') {
    return <circle cx={x} cy={y} r={2.8} fill={color} />;
  }
  if (style === 'oval') {
    return <ellipse cx={x} cy={y} rx={2.1} ry={3.4} fill={color} />;
  }
  if (style === 'pixel') {
    return <rect x={x - 2.3} y={y - 2.8} width={4.6} height={5.6} rx={0.7} fill={color} />;
  }
  if (style === 'big') {
    return (
      <g>
        <circle cx={x} cy={y} r={3.5} fill={color} />
        <circle cx={x - 1.1} cy={y - 1.2} r={1.05} fill="#ffffff" opacity={0.85} />
      </g>
    );
  }
  if (style === 'line') {
    return <rect x={x - 3} y={y - 0.9} width={6} height={1.8} rx={0.9} fill={color} />;
  }
  // Default: sleek pill eyes (bolinha minimalista com olhinhos)
  return <rect x={x - 1.85} y={y - 3.4} width={3.7} height={6.8} rx={1.85} fill={color} />;
}

function renderEyesForMood(mood: AssistantMood, style: MascotEyeStyle, c: string) {
  const L = 14.2;
  const R = 25.8;
  const Y = 19.5;

  const arcUp = (x: number) => (
    <path
      d={`M${x - 3.1} ${Y + 1.1} Q${x} ${Y - 3.2} ${x + 3.1} ${Y + 1.1}`}
      stroke={c}
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
    />
  );

  const arcDown = (x: number) => (
    <path
      d={`M${x - 3} ${Y - 0.8} Q${x} ${Y + 2.6} ${x + 3} ${Y - 0.8}`}
      stroke={c}
      strokeWidth={1.9}
      fill="none"
      strokeLinecap="round"
    />
  );

  const heart = (x: number) => (
    <path
      d={`M${x} ${Y + 2.9} l-3.1 -3.1 a1.85 1.85 0 0 1 3.1 -2.3 a1.85 1.85 0 0 1 3.1 2.3 z`}
      fill="#fb7185"
    />
  );

  const star = (x: number) => (
    <path
      d={`M${x} ${Y - 3.5} l1.05 2.3 2.5 .3 -1.85 1.75 .48 2.5 -2.18 -1.25 -2.18 1.25 .48 -2.5 -1.85 -1.75 2.5 -.3 z`}
      fill="#fbbf24"
    />
  );

  switch (mood) {
    case 'happy':
      return (
        <>
          {arcUp(L)}
          {arcUp(R)}
        </>
      );
    case 'laugh':
      return (
        <>
          {arcUp(L)}
          {arcUp(R)}
          <path d={`M17 ${Y + 3.4} Q20 ${Y + 6.8} 23 ${Y + 3.4} Z`} fill={c} />
        </>
      );
    case 'love':
      return (
        <>
          {heart(L)}
          {heart(R)}
        </>
      );
    case 'done':
      return (
        <>
          {star(L)}
          {star(R)}
        </>
      );
    case 'sleep':
      return (
        <>
          {arcDown(L)}
          {arcDown(R)}
        </>
      );
    case 'cool':
      return (
        <>
          <rect x={9} y={16} width={22} height={6.5} rx={3.25} fill="#09090b" />
          <rect x={11.5} y={17.3} width={6.5} height={1.7} rx={0.85} fill="#ffffff" opacity={0.35} />
        </>
      );
    case 'surprised':
    case 'alert':
      return (
        <>
          <circle cx={L} cy={Y} r={3.4} fill="none" stroke={c} strokeWidth={1.7} />
          <circle cx={R} cy={Y} r={3.4} fill="none" stroke={c} strokeWidth={1.7} />
          <ellipse cx={20} cy={25} rx={1.35} ry={1.6} fill={c} />
        </>
      );
    case 'angry':
      return (
        <>
          {renderNormalEye(L, Y + 0.6, style, c)}
          {renderNormalEye(R, Y + 0.6, style, c)}
          <path d="M11 14 L17.5 16.2" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
          <path d="M29 14 L22.5 16.2" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
        </>
      );
    case 'cry':
      return (
        <>
          {arcDown(L)}
          {arcDown(R)}
          <path d="M13 22.8 q-1 2.4 0 3.5 q1 -1.1 0 -3.5 z" fill="#38bdf8" />
          <path d="M27 22.8 q-1 2.4 0 3.5 q1 -1.1 0 -3.5 z" fill="#38bdf8" />
        </>
      );
    case 'thinking':
      return (
        <>
          <g transform="translate(1.4 -1.8)">
            {renderNormalEye(L, Y, style, c)}
            {renderNormalEye(R, Y, style, c)}
          </g>
        </>
      );
    default:
      return (
        <>
          {renderNormalEye(L, Y, style, c)}
          {renderNormalEye(R, Y, style, c)}
        </>
      );
  }
}

function renderAccessory(acc: MascotAccessory) {
  switch (acc) {
    case 'headphones':
      return (
        <g>
          <path d="M4.5 19 Q4.5 2 20 2 Q35.5 2 35.5 19" stroke="#27272a" strokeWidth={2.5} fill="none" />
          <rect x={1} y={14.5} width={4.8} height={9.5} rx={2.4} fill="#34d399" />
          <rect x={34.2} y={14.5} width={4.8} height={9.5} rx={2.4} fill="#34d399" />
        </g>
      );
    case 'glasses':
      return (
        <g stroke="#27272a" strokeWidth={1.5} fill="none">
          <circle cx={14.2} cy={19.5} r={4.8} />
          <circle cx={25.8} cy={19.5} r={4.8} />
          <line x1={19} y1={19.5} x2={21} y2={19.5} />
        </g>
      );
    case 'crown':
      return (
        <g>
          <path d="M11 6.5 L12.2 -0.5 L16.2 3.2 L20 -2.5 L23.8 3.2 L27.8 -0.5 L29 6.5 Z" fill="#fbbf24" stroke="#b45309" strokeWidth={0.7} />
          <circle cx={20} cy={2.4} r={1.1} fill="#fb7185" />
        </g>
      );
    case 'halo':
      return <ellipse cx={20} cy={-1.5} rx={9} ry={2.4} fill="none" stroke="#fbbf24" strokeWidth={1.8} />;
    case 'beanie':
      return (
        <g>
          <path d="M6.5 10 Q7 -1.5 20 -1.5 Q33 -1.5 33.5 10 Z" fill="#38bdf8" />
          <rect x={5.5} y={7.5} width={29} height={3.8} rx={1.9} fill="#0284c7" />
          <circle cx={20} cy={-2.5} r={2.4} fill="#f4f4f6" />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d="M7 10 Q7.5 0.5 20 0.5 Q31.5 0.5 32.5 10 Z" fill="#10b981" />
          <path d="M20 8.8 L39 10 L37.5 12 L20 10.8 Z" fill="#047857" />
        </g>
      );
    case 'party':
      return (
        <g>
          <path d="M13.5 6.5 L19.5 -6 L25.5 6.5 Z" fill="#fb7185" />
          <path d="M15.4 2.5 L23.6 2.5" stroke="#fbbf24" strokeWidth={1.4} />
          <circle cx={19.5} cy={-6.4} r={1.8} fill="#fbbf24" />
        </g>
      );
    case 'bow':
      return (
        <g transform="translate(28 6.5)">
          <path d="M0 0 l-4.5 -3.4 v6.8 z M0 0 l4.5 -3.4 v6.8 z" fill="#fb7185" />
          <circle cx={0} cy={0} r={1.5} fill="#be123c" />
        </g>
      );
    case 'horns':
      return (
        <g fill="#f43f5e">
          <path d="M10 8.5 L7.5 0.5 L14 6 Z" />
          <path d="M30 8.5 L32.5 0.5 L26 6 Z" />
        </g>
      );
    case 'flower':
      return (
        <g transform="translate(30 6.5)">
          <circle cx={0} cy={-2.4} r={2} fill="#f9a8d4" />
          <circle cx={2.3} cy={0} r={2} fill="#f9a8d4" />
          <circle cx={0} cy={2.4} r={2} fill="#f9a8d4" />
          <circle cx={-2.3} cy={0} r={2} fill="#f9a8d4" />
          <circle cx={0} cy={0} r={1.4} fill="#fbbf24" />
        </g>
      );
    default:
      return null;
  }
}

export const NovvaMascot = memo(function NovvaMascot({
  mood,
  config,
  size = 26,
  className,
}: NovvaMascotProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const gazeGroupRef = useRef<SVGGElement | null>(null);
  const centerRef = useRef<{ cx: number; cy: number } | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [blinking, setBlinking] = useState(false);

  // Natural randomized blink every 3.4s - 6.2s (respects reduced motion)
  useEffect(() => {
    const canBlink =
      !prefersReducedMotion &&
      config.blinkEnabled &&
      ['idle', 'listening', 'speaking', 'thinking', 'angry'].includes(mood);
    if (!canBlink) {
      setBlinking(false);
      return;
    }

    let cancelled = false;
    let t1: number | null = null;
    let t2: number | null = null;

    const schedule = () => {
      const waitMs = 3400 + Math.random() * 2800;
      t1 = window.setTimeout(() => {
        if (cancelled || document.hidden) {
          schedule();
          return;
        }
        setBlinking(true);
        t2 = window.setTimeout(() => {
          if (cancelled) return;
          setBlinking(false);
          if (Math.random() < 0.18) {
            t1 = window.setTimeout(() => {
              if (cancelled) return;
              setBlinking(true);
              t2 = window.setTimeout(() => {
                if (!cancelled) {
                  setBlinking(false);
                  schedule();
                }
              }, 115);
            }, 130);
          } else {
            schedule();
          }
        }, 135);
      }, waitMs);
    };

    schedule();
    return () => {
      cancelled = true;
      if (t1) window.clearTimeout(t1);
      if (t2) window.clearTimeout(t2);
    };
  }, [config.blinkEnabled, mood, prefersReducedMotion]);

  // Zero-re-render GPU eye-tracking: caches bounding box & mutates SVG transform directly inside rAF
  useEffect(() => {
    const groupEl = gazeGroupRef.current;
    if (!config.eyeTracking || prefersReducedMotion) {
      if (groupEl) groupEl.style.transform = 'translate3d(0px, 0px, 0px)';
      return;
    }

    const updateCenter = () => {
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        centerRef.current = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
      }
    };

    updateCenter();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateCenter) : null;
    if (ro && svgRef.current) ro.observe(svgRef.current);
    window.addEventListener('resize', updateCenter, { passive: true });

    let raf = 0;
    let lastX = 0;
    let lastY = 0;
    const onMove = (e: PointerEvent) => {
      if (document.hidden || raf) return;
      lastX = e.clientX;
      lastY = e.clientY;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const target = gazeGroupRef.current;
        if (!target) return;
        if (!centerRef.current) updateCenter();
        const c = centerRef.current;
        if (!c) return;
        const dx = lastX - c.cx;
        const dy = lastY - c.cy;
        const dist = Math.hypot(dx, dy) || 1;
        const factor = Math.min(1, dist / 320);
        const gx = ((dx / dist) * 1.75 * factor).toFixed(2);
        const gy = ((dy / dist) * 1.35 * factor).toFixed(2);
        target.style.transform = `translate3d(${gx}px, ${gy}px, 0px)`;
      });
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', updateCenter);
      ro?.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [config.eyeTracking, prefersReducedMotion]);

  const finalSize = Math.round(size * (config.scale || 1));
  const showBlush = config.blushEnabled && ['happy', 'laugh', 'love', 'done'].includes(mood);

  return (
    <motion.svg
      ref={svgRef}
      width={finalSize}
      height={finalSize}
      viewBox="-2 -6 44 46"
      overflow="visible"
      className={className}
      aria-hidden="true"
      animate={
        prefersReducedMotion
          ? { x: 0, y: 0, scale: 1 }
          : mood === 'happy' || mood === 'laugh'
            ? { y: [0, -1.5, 0] }
            : mood === 'angry'
              ? { x: [0, -1.2, 1.2, 0] }
              : mood === 'surprised'
                ? { scale: [1, 1.07, 1] }
                : { x: 0, y: 0, scale: 1 }
      }
      transition={
        mood === 'happy' || mood === 'laugh'
          ? { duration: 0.45, repeat: 2, ease: 'easeInOut' }
          : mood === 'angry'
            ? { duration: 0.22, repeat: 2 }
            : { duration: 0.2 }
      }
    >
      {/* Pure spherical orb body ("bolinha") */}
      <circle
        cx={20}
        cy={20}
        r={16.5}
        fill={config.bodyColor}
        stroke="rgba(255,255,255,0.14)"
        strokeWidth={1}
      />

      {/* Optional visor face plate (when user selects a visor tint distinct from default) */}
      {config.visorColor && config.visorColor !== 'none' && config.visorColor !== '#111219' && (
        <rect
          x={8.2}
          y={13}
          width={23.6}
          height={13}
          rx={6.5}
          fill={config.visorColor}
          opacity={0.92}
        />
      )}

      {/* Soft blush cheeks on joyful moods */}
      {showBlush && (
        <g opacity={0.42}>
          <ellipse cx={10.5} cy={24.2} rx={2.2} ry={1.1} fill="#fb7185" />
          <ellipse cx={29.5} cy={24.2} rx={2.2} ry={1.1} fill="#fb7185" />
        </g>
      )}

      {/* Eyes with zero-rerender GPU gaze + crisp organic blink */}
      <g
        ref={gazeGroupRef}
        style={{
          transform: 'translate3d(0px, 0px, 0px)',
          transition: 'transform 90ms ease-out',
        }}
      >
        <g
          style={{
            transformBox: 'fill-box',
            transformOrigin: 'center',
            transform: blinking ? 'scaleY(0.08)' : 'scaleY(1)',
            transition: 'transform 90ms ease-in-out',
          }}
        >
          {renderEyesForMood(mood, config.eyeStyle, config.eyeColor)}
        </g>
      </g>

      {/* Subtle animated mouth when speaking */}
      {mood === 'speaking' && (
        <motion.rect
          x={17.6}
          y={25.2}
          width={4.8}
          height={1.6}
          rx={0.8}
          fill={config.eyeColor}
          animate={{ scaleY: [1, 2.3, 0.8, 1.9, 1] }}
          transition={{ duration: 0.55, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        />
      )}

      {/* Minimal sound arcs when listening */}
      {mood === 'listening' && (
        <motion.path
          d="M38.5 15 q2.6 5 0 10"
          stroke="#fb7185"
          strokeWidth={1.6}
          fill="none"
          strokeLinecap="round"
          animate={{ opacity: [0.25, 1, 0.25] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      {/* Tiny floating thought dot when thinking */}
      {mood === 'thinking' && (
        <motion.circle
          cx={35}
          cy={7}
          r={2}
          fill={config.eyeColor === '#09090b' ? '#a1a1aa' : config.eyeColor}
          animate={{ opacity: [0.3, 1, 0.3], y: [0, -1.5, 0] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      {/* Floating Z when sleeping */}
      {mood === 'sleep' && (
        <motion.text
          x={33}
          y={7}
          fontSize={7.5}
          fontWeight={700}
          fill="#93c5fd"
          animate={{ opacity: [0, 1, 0], y: [2, -4] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          z
        </motion.text>
      )}

      {/* Optional accessory */}
      {renderAccessory(config.accessory)}
    </motion.svg>
  );
});
