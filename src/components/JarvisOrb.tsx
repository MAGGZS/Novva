import { useEffect, useRef } from 'react';
import type { AssistantMood } from '@/types/novva';

interface JarvisOrbProps {
  accentHex: string;
  mood: AssistantMood;
  micLevel?: number;
  size?: number;
}

// Lightweight 60fps Canvas 3D Fibonacci Particle Sphere + orbital energy rings (zero WebGL/Three.js overhead)
export function JarvisOrb({ accentHex, mood, micLevel = 0, size = 180 }: JarvisOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const levelRef = useRef(micLevel);
  const moodRef = useRef(mood);
  levelRef.current = micLevel;
  moodRef.current = mood;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    // Precompute 140 points on a Fibonacci sphere
    const N = 140;
    const points: Array<{ x: number; y: number; z: number; phase: number }> = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i += 1) {
      const y = 1 - (i / (N - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      points.push({
        x: Math.cos(theta) * radiusAtY,
        y,
        z: Math.sin(theta) * radiusAtY,
        phase: i * 0.27,
      });
    }

    let rafId = 0;
    let angle = 0;
    let smoothAmp = 0;

    const render = (now: number) => {
      const t = now * 0.001;
      const m = moodRef.current;
      const targetAmp =
        m === 'listening'
          ? Math.max(0.25, levelRef.current * 1.3)
          : m === 'speaking'
            ? 0.35 + Math.abs(Math.sin(t * 7.5)) * 0.45
            : m === 'thinking'
              ? 0.28
              : 0.06;
      smoothAmp += (targetAmp - smoothAmp) * 0.14;

      const speed = m === 'thinking' ? 0.022 : m === 'listening' || m === 'speaking' ? 0.015 : 0.007;
      angle += speed;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const baseR = size * 0.31;

      // Ambient inner core glow
      const grad = ctx.createRadialGradient(cx, cy, baseR * 0.1, cx, cy, baseR * (1.55 + smoothAmp * 0.35));
      grad.addColorStop(0, `${accentHex}55`);
      grad.addColorStop(0.55, `${accentHex}1c`);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.75, 0, Math.PI * 2);
      ctx.fill();

      // Subtle orbital rings
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = `${accentHex}38`;
      ctx.lineWidth = 1;
      ctx.rotate(angle * 0.7);
      ctx.beginPath();
      ctx.ellipse(0, 0, baseR * (1.28 + smoothAmp * 0.14), baseR * 0.46, 0.3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(-angle * 1.3);
      ctx.strokeStyle = `${accentHex}24`;
      ctx.beginPath();
      ctx.ellipse(0, 0, baseR * (1.36 + smoothAmp * 0.18), baseR * 0.52, -0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Project 3D sphere points
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const cosB = Math.cos(angle * 0.45);
      const sinB = Math.sin(angle * 0.45);

      for (const p of points) {
        const wave = 1 + Math.sin(t * 4.5 + p.phase) * 0.09 * (0.4 + smoothAmp * 2.4);
        const rx = (p.x * cosA - p.z * sinA) * wave;
        const rz1 = (p.x * sinA + p.z * cosA) * wave;
        const ry = (p.y * cosB - rz1 * sinB) * wave;
        const rz = p.y * sinB + rz1 * cosB;

        const depth = (rz + 1.4) / 2.4;
        const px = cx + rx * baseR;
        const py = cy + ry * baseR;
        const dotR = Math.max(0.8, (1.1 + depth * 1.65) * (1 + smoothAmp * 0.25));
        const alpha = Math.max(0.15, Math.min(0.95, 0.18 + depth * 0.78));

        ctx.fillStyle = accentHex;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(px, py, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [accentHex, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      aria-hidden="true"
      className="pointer-events-none select-none"
    />
  );
}
