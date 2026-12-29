import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { SegmentedControl } from '@/components/ui/Primitives';

interface MiniGamesProps {
  accent: AccentTokens;
  snakeBest: number;
  reflexBestMs: number | null;
  onSnakeBest: (score: number) => void;
  onReflexBest: (ms: number) => void;
}

export function MiniGames({
  accent,
  snakeBest,
  reflexBestMs,
  onSnakeBest,
  onReflexBest,
}: MiniGamesProps) {
  const [game, setGame] = useState<'snake' | 'reflex' | '2048'>('snake');

  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <SegmentedControl<'snake' | 'reflex' | '2048'>
          layoutGroupId="studio-games-tab"
          size="xs"
          value={game}
          onChange={setGame}
          options={[
            { id: 'snake', label: 'Snake' },
            { id: 'reflex', label: 'Reflexo' },
            { id: '2048', label: '2048' },
          ]}
        />
        <span className="font-mono text-[11px] ink-3 tabular-nums">
          {game === 'snake'
            ? `Recorde ${snakeBest}`
            : game === 'reflex'
              ? reflexBestMs
                ? `Melhor ${reflexBestMs}ms`
                : 'Teste de reação'
              : 'Setas / WASD'}
        </span>
      </div>

      <div className="min-h-0 flex-1">
        {game === 'snake' && (
          <SnakeGame accent={accent} best={snakeBest} onNewBest={onSnakeBest} />
        )}
        {game === 'reflex' && (
          <ReflexGame accent={accent} bestMs={reflexBestMs} onNewBest={onReflexBest} />
        )}
        {game === '2048' && <Game2048 accent={accent} />}
      </div>
    </div>
  );
}

/* ==================== 1. MINIMALIST SNAKE ==================== */
const GRID = 14;

function SnakeGame({
  accent,
  best,
  onNewBest,
}: {
  accent: AccentTokens;
  best: number;
  onNewBest: (score: number) => void;
}) {
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [snake, setSnake] = useState<Array<[number, number]>>([
    [7, 7],
    [6, 7],
    [5, 7],
  ]);
  const [food, setFood] = useState<[number, number]>([10, 7]);
  const [score, setScore] = useState(0);
  const dirRef = useRef<[number, number]>([1, 0]);
  const bestRef = useRef(best);
  bestRef.current = best;

  const reset = () => {
    dirRef.current = [1, 0];
    setSnake([
      [7, 7],
      [6, 7],
      [5, 7],
    ]);
    setFood([10, 7]);
    setScore(0);
    setGameOver(false);
    setRunning(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!running) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = (activeEl?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || activeEl?.isContentEditable) return;
      const [dx, dy] = dirRef.current;
      if ((e.key === 'ArrowUp' || e.key === 'w') && dy !== 1) {
        e.preventDefault();
        dirRef.current = [0, -1];
      } else if ((e.key === 'ArrowDown' || e.key === 's') && dy !== -1) {
        e.preventDefault();
        dirRef.current = [0, 1];
      } else if ((e.key === 'ArrowLeft' || e.key === 'a') && dx !== 1) {
        e.preventDefault();
        dirRef.current = [-1, 0];
      } else if ((e.key === 'ArrowRight' || e.key === 'd') && dx !== -1) {
        e.preventDefault();
        dirRef.current = [1, 0];
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSnake((prev) => {
        const [hx, hy] = prev[0];
        const [dx, dy] = dirRef.current;
        const nx = (hx + dx + GRID) % GRID;
        const ny = (hy + dy + GRID) % GRID;

        if (prev.some(([sx, sy]) => sx === nx && sy === ny)) {
          setRunning(false);
          setGameOver(true);
          return prev;
        }

        const ate = nx === food[0] && ny === food[1];
        const next: Array<[number, number]> = [[nx, ny], ...(ate ? prev : prev.slice(0, -1))];

        if (ate) {
          setScore((s) => {
            const ns = s + 1;
            if (ns > bestRef.current) onNewBest(ns);
            return ns;
          });
          let fx = Math.floor(Math.random() * GRID);
          let fy = Math.floor(Math.random() * GRID);
          for (let tries = 0; tries < 25; tries += 1) {
            if (!next.some(([sx, sy]) => sx === fx && sy === fy)) break;
            fx = Math.floor(Math.random() * GRID);
            fy = Math.floor(Math.random() * GRID);
          }
          setFood([fx, fy]);
        }
        return next;
      });
    }, 125);
    return () => window.clearInterval(id);
  }, [running, food, onNewBest]);

  return (
    <div className="flex h-full items-center justify-between gap-4">
      <div
        className="grid size-52 shrink-0 rounded-xl border border-hairline surface-inset p-1.5"
        style={{ gridTemplateColumns: `repeat(${GRID}, 1fr)`, gap: 1 }}
      >
        {Array.from({ length: GRID * GRID }, (_, idx) => {
          const x = idx % GRID;
          const y = Math.floor(idx / GRID);
          const isHead = snake[0][0] === x && snake[0][1] === y;
          const isBody = !isHead && snake.some(([sx, sy]) => sx === x && sy === y);
          const isFood = food[0] === x && food[1] === y;
          return (
            <span
              key={idx}
              className={cn(
                'rounded-[2px]',
                isHead
                  ? 'bg-zinc-100'
                  : isBody
                    ? accent.dot
                    : isFood
                      ? 'bg-rose-400'
                      : 'bg-white/[0.03]'
              )}
            />
          );
        })}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase ink-3">Pontos</div>
          <div className={cn('font-mono text-3xl font-semibold tabular-nums', accent.text)}>
            {score}
          </div>
          <p className="mt-1 text-xs ink-3 text-pretty">
            {gameOver
              ? 'Fim de jogo. Tente superar o recorde.'
              : running
                ? 'Use as setas ou WASD.'
                : 'Pressione iniciar para jogar.'}
          </p>
        </div>

        <button
          type="button"
          onClick={reset}
          className={cn(
            'novva-press inline-flex w-fit items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium',
            accent.bgSolid
          )}
        >
          <RotateCcw className="size-3.5" />
          {running ? 'Reiniciar' : 'Iniciar'}
        </button>
      </div>
    </div>
  );
}

/* ==================== 2. REACTION / REFLEX TEST ==================== */
function ReflexGame({
  accent,
  bestMs,
  onNewBest,
}: {
  accent: AccentTokens;
  bestMs: number | null;
  onNewBest: (ms: number) => void;
}) {
  const [phase, setPhase] = useState<'idle' | 'wait' | 'go' | 'early' | 'done'>('idle');
  const [lastMs, setLastMs] = useState<number | null>(null);
  const startRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = () => {
    if (phase === 'idle' || phase === 'early' || phase === 'done') {
      setPhase('wait');
      const delay = 1400 + Math.random() * 2400;
      timerRef.current = window.setTimeout(() => {
        startRef.current = performance.now();
        setPhase('go');
      }, delay);
      return;
    }

    if (phase === 'wait') {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setPhase('early');
      return;
    }

    if (phase === 'go') {
      const ms = Math.max(1, Math.round(performance.now() - startRef.current));
      setLastMs(ms);
      setPhase('done');
      if (bestMs === null || ms < bestMs) onNewBest(ms);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        'novva-press flex h-full w-full flex-col items-center justify-center rounded-xl border text-center',
        phase === 'go'
          ? cn('border-transparent', accent.bgSolid)
          : phase === 'wait'
            ? 'border-amber-400/35 bg-amber-400/10 ink-1'
            : phase === 'early'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              : 'border-hairline surface-inset ink-1 hover:border-hairline-strong'
      )}
    >
      <div className="font-mono text-3xl font-semibold tabular-nums">
        {phase === 'idle' && 'Iniciar'}
        {phase === 'wait' && 'Aguarde...'}
        {phase === 'go' && 'CLIQUE!'}
        {phase === 'early' && 'Cedo demais'}
        {phase === 'done' && `${lastMs} ms`}
      </div>
      <div className="mt-1.5 text-xs opacity-75">
        {phase === 'idle' && 'Clique quando o painel acender.'}
        {phase === 'wait' && 'Espere a cor mudar.'}
        {phase === 'go' && 'Agora!'}
        {phase === 'early' && 'Clique para tentar de novo.'}
        {phase === 'done' && 'Clique para medir novamente.'}
      </div>
    </button>
  );
}

/* ==================== 3. MINIMALIST 2048 ==================== */
function spawnTile(board: number[]): number[] {
  const empty: number[] = [];
  board.forEach((v, i) => {
    if (v === 0) empty.push(i);
  });
  if (!empty.length) return board;
  const pick = empty[Math.floor(Math.random() * empty.length)];
  const next = [...board];
  next[pick] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideRow(row: number[]): { out: number[]; gained: number } {
  const compact = row.filter((n) => n !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < compact.length; i += 1) {
    if (compact[i] === compact[i + 1]) {
      const merged = compact[i] * 2;
      out.push(merged);
      gained += merged;
      i += 1;
    } else {
      out.push(compact[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { out, gained };
}

function Game2048({ accent }: { accent: AccentTokens }) {
  const [board, setBoard] = useState<number[]>(() => spawnTile(spawnTile(Array(16).fill(0))));
  const [score, setScore] = useState(0);

  const reset = () => {
    setBoard(spawnTile(spawnTile(Array(16).fill(0))));
    setScore(0);
  };

  const move = useCallback((dir: 'left' | 'right' | 'up' | 'down') => {
    setBoard((prev) => {
      const next = Array(16).fill(0) as number[];
      let gainedTotal = 0;

      for (let i = 0; i < 4; i += 1) {
        const line: number[] = [];
        for (let j = 0; j < 4; j += 1) {
          const idx =
            dir === 'left'
              ? i * 4 + j
              : dir === 'right'
                ? i * 4 + (3 - j)
                : dir === 'up'
                  ? j * 4 + i
                  : (3 - j) * 4 + i;
          line.push(prev[idx]);
        }
        const { out, gained } = slideRow(line);
        gainedTotal += gained;
        for (let j = 0; j < 4; j += 1) {
          const idx =
            dir === 'left'
              ? i * 4 + j
              : dir === 'right'
                ? i * 4 + (3 - j)
                : dir === 'up'
                  ? j * 4 + i
                  : (3 - j) * 4 + i;
          next[idx] = out[j];
        }
      }

      const changed = next.some((v, idx) => v !== prev[idx]);
      if (!changed) return prev;
      if (gainedTotal > 0) setScore((s) => s + gainedTotal);
      return spawnTile(next);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = (activeEl?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || activeEl?.isContentEditable) return;
      if (e.key === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        move('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        move('right');
      } else if (e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        move('up');
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        move('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  return (
    <div className="flex h-full items-center justify-between gap-4">
      <div className="grid size-52 shrink-0 grid-cols-4 gap-1.5 rounded-xl border border-hairline surface-inset p-1.5">
        {board.map((val, idx) => (
          <div
            key={idx}
            className={cn(
              'flex items-center justify-center rounded-lg font-mono text-xs font-semibold tabular-nums',
              val === 0
                ? 'bg-track opacity-35 text-transparent'
                : val >= 64
                  ? accent.bgSolid
                  : val >= 16
                    ? 'border border-hairline-strong surface-raised ink-1'
                    : 'border border-hairline surface-panel ink-2'
            )}
          >
            {val || '0'}
          </div>
        ))}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase ink-3">Pontuação</div>
          <div className={cn('font-mono text-3xl font-semibold tabular-nums', accent.text)}>
            {score}
          </div>
          <p className="mt-1 text-xs ink-3 text-pretty">
            Combine peças iguais com as setas ou WASD.
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="novva-press inline-flex w-fit items-center gap-1.5 rounded-lg border border-hairline surface-panel px-3 py-1.5 text-xs font-medium ink-1 hover:border-hairline-strong"
        >
          <RotateCcw className="size-3.5" />
          Novo jogo
        </button>
      </div>
    </div>
  );
}
