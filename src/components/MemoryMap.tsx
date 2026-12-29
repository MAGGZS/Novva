import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type { MemoryFact } from '@/types/novva';

interface MemoryMapProps {
  memories: MemoryFact[];
  accent: AccentTokens;
  privacyBlur: boolean;
  onDeleteMemory: (id: string) => void;
}

type CategoryKey = 'trabalho' | 'familia' | 'rotina' | 'datas' | 'gostos' | 'geral';

const CATEGORIES: Array<{
  id: CategoryKey;
  label: string;
  color: string;
  angle: number;
  pattern?: RegExp;
}> = [
  {
    id: 'trabalho',
    label: 'Trabalho',
    color: '#38bdf8',
    angle: -90,
    pattern: /(trabalho|empresa|cliente|reuni[aã]o|projeto|escrit[oó]rio|c[oó]digo|dev|design)/i,
  },
  {
    id: 'familia',
    label: 'Pessoas',
    color: '#fb7185',
    angle: -30,
    pattern: /(m[aã]e|pai|irm[aã]|esposa|marido|namorad|filh|amig|cachorr|gat|fam[ií]lia)/i,
  },
  {
    id: 'rotina',
    label: 'Rotina',
    color: '#34d399',
    angle: 30,
    pattern: /(acordo|academia|rem[eé]dio|estudo|curso|toda|todo dia|rotina|hor[aá]rio|dormir)/i,
  },
  {
    id: 'datas',
    label: 'Datas',
    color: '#fbbf24',
    angle: 90,
    pattern: /(anivers[aá]rio|nasceu|casamento|\bdata\b|dia \d|\d{1,2}\/\d{1,2}|dentista|m[eé]dico)/i,
  },
  {
    id: 'gostos',
    label: 'Gostos',
    color: '#a78bfa',
    angle: 150,
    pattern: /(gosto|amo|adoro|prefiro|favorit|caf[eé]|pizza|m[uú]sica|filme|time|praia|jogo)/i,
  },
  {
    id: 'geral',
    label: 'Geral',
    color: '#a1a1aa',
    angle: 210,
  },
];

function classifyMemory(text: string): CategoryKey {
  for (const cat of CATEGORIES) {
    if (cat.pattern && cat.pattern.test(text)) return cat.id;
  }
  return 'geral';
}

export function MemoryMap({
  memories,
  accent,
  privacyBlur,
  onDeleteMemory,
}: MemoryMapProps) {
  const [selectedCat, setSelectedCat] = useState<CategoryKey | null>(null);

  const grouped = useMemo(() => {
    const map: Record<CategoryKey, MemoryFact[]> = {
      trabalho: [],
      familia: [],
      rotina: [],
      datas: [],
      gostos: [],
      geral: [],
    };
    for (const mem of memories) {
      map[classifyMemory(mem.text)].push(mem);
    }
    return map;
  }, [memories]);

  const activeList = selectedCat ? grouped[selectedCat] : memories;

  return (
    <div className="flex h-full flex-col gap-2">
      {/* Constellation SVG Map */}
      <div className="relative flex items-center justify-center rounded-xl border border-hairline surface-inset p-1">
        <svg viewBox="0 0 240 132" className="h-28 w-full max-w-[240px]">
          {CATEGORIES.map((cat) => {
            const count = grouped[cat.id].length;
            const rad = (cat.angle * Math.PI) / 180;
            const nx = 120 + Math.cos(rad) * 76;
            const ny = 66 + Math.sin(rad) * 44;
            const active = selectedCat === cat.id;

            return (
              <g
                key={cat.id}
                role="button"
                tabIndex={0}
                aria-label={`Filtrar categoria ${cat.label} (${count})`}
                onClick={() => setSelectedCat((c) => (c === cat.id ? null : cat.id))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCat((c) => (c === cat.id ? null : cat.id));
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <line
                  x1={120}
                  y1={66}
                  x2={nx}
                  y2={ny}
                  stroke={active ? cat.color : 'var(--novva-hairline-strong)'}
                  strokeWidth={active ? 1.6 : 1}
                  strokeDasharray={count === 0 ? '2 3' : undefined}
                />
                <circle
                  cx={nx}
                  cy={ny}
                  r={count > 0 ? 11 : 8}
                  fill={active ? cat.color : 'var(--novva-surface)'}
                  stroke={cat.color}
                  strokeWidth={active ? 1.8 : 1.2}
                  opacity={count > 0 || active ? 1 : 0.45}
                />
                <text
                  x={nx}
                  y={ny + 3.2}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontFamily="var(--font-mono)"
                  fontWeight="600"
                  fill={active ? '#09090b' : 'var(--novva-ink-1)'}
                >
                  {count}
                </text>
                <text
                  x={nx}
                  y={ny + (ny > 66 ? 21 : -14)}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill={active ? cat.color : 'var(--novva-ink-3)'}
                >
                  {cat.label}
                </text>
              </g>
            );
          })}

          {/* Central hub */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Mostrar todas as ${memories.length} memórias`}
            onClick={() => setSelectedCat(null)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedCat(null);
              }
            }}
            style={{ cursor: 'pointer', outline: 'none' }}
          >
            <circle
              cx={120}
              cy={66}
              r={14}
              fill="var(--novva-bezel)"
              stroke={accent.hex}
              strokeWidth={1.6}
            />
            <text
              x={120}
              y={69.5}
              textAnchor="middle"
              fontSize="9"
              fontFamily="var(--font-mono)"
              fontWeight="600"
              fill="var(--novva-ink-1)"
              style={{ pointerEvents: 'none' }}
            >
              {memories.length}
            </text>
          </g>
        </svg>
      </div>

      {/* Filtered list */}
      <div
        className={cn(
          'flex-1 divide-y divide-hairline overflow-y-auto pr-0.5',
          privacyBlur && 'blur-sm select-none'
        )}
      >
        {activeList.length === 0 ? (
          <p className="py-2 text-[11px] ink-3">
            {selectedCat
              ? 'Nenhuma memória nessa categoria.'
              : 'Diga "lembra que..." para mapear suas preferências.'}
          </p>
        ) : (
          activeList.map((mem) => (
            <div
              key={mem.id}
              className="group flex items-start justify-between gap-2 py-1.5 text-[11px] leading-snug ink-2"
            >
              <span>{mem.text}</span>
              <button
                type="button"
                onClick={() => onDeleteMemory(mem.id)}
                aria-label="Remover memória"
                className="novva-press shrink-0 opacity-0 ink-4 hover:text-rose-400 group-hover:opacity-100"
              >
                <Trash2 className="size-3" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
