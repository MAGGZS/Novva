import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Brain,
  Link2,
  List,
  Maximize2,
  Network,
  Plus,
  Search,
  Trash2,
  Unlink,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type { MemoryCategory, MemoryFact } from '@/types/novva';

interface MemoryViewProps {
  accent: AccentTokens;
  userName: string;
  memories: MemoryFact[];
  privacyBlur: boolean;
  onAddMemory: (text: string, category?: MemoryCategory) => void;
  onUpdateMemory?: (id: string, patch: Partial<Pick<MemoryFact, 'text' | 'category' | 'links'>>) => void;
  onDeleteMemory: (id: string) => void;
}

interface CategoryDef {
  id: MemoryCategory;
  label: string;
  color: string;
  pattern?: RegExp;
}

const CATEGORIES: CategoryDef[] = [
  {
    id: 'pessoas',
    label: 'Pessoas',
    color: '#ec4899',
    pattern: /(m[aã]e|pai|irm[aã]|esposa|marido|namorad|filh|amig|fam[ií]lia|chama|nome|cliente|equipe)/i,
  },
  {
    id: 'trabalho',
    label: 'Trabalho',
    color: '#38bdf8',
    pattern: /(trabalho|empresa|cnpj|projeto|escrit[oó]rio|c[oó]digo|dev|design|empreendedor|com[eé]rcio|loja|neg[oó]cio)/i,
  },
  {
    id: 'rotina',
    label: 'Rotina',
    color: '#34d399',
    pattern: /(acordo|academia|rem[eé]dio|estudo|curso|toda|todo dia|rotina|hor[aá]rio|dormir|manh[aã])/i,
  },
  {
    id: 'datas',
    label: 'Datas',
    color: '#fbbf24',
    pattern: /(anivers[aá]rio|nasceu|casamento|\bdata\b|dia \d|\d{1,2}\/\d{1,2}|dentista|m[eé]dico)/i,
  },
  {
    id: 'gostos',
    label: 'Gostos',
    color: '#a78bfa',
    pattern: /(gosto|amo|adoro|prefiro|favorit|caf[eé]|pizza|m[uú]sica|filme|time|praia|jogo|tema)/i,
  },
  {
    id: 'outras',
    label: 'Outras coisas',
    color: '#94a3b8',
  },
];

const STOP_WORDS = new Set([
  'para', 'como', 'mais', 'isso', 'essa', 'esse', 'aqui', 'tudo', 'muito', 'sobre',
  'depois', 'antes', 'entre', 'tenho', 'minha', 'meu', 'meus', 'minhas', 'chama',
  'nome', 'esta', 'este', 'pela', 'pelo', 'quando', 'onde', 'porque', 'voce',
]);

function classifyMemory(mem: MemoryFact): MemoryCategory {
  if (mem.category) return mem.category;
  for (const cat of CATEGORIES) {
    if (cat.pattern && cat.pattern.test(mem.text)) return cat.id;
  }
  return 'outras';
}

function tokenizeKeywords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return new Set(words);
}

function shorten(text: string, max = 26): string {
  const clean = text.trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

interface SimNode {
  id: string;
  kind: 'hub' | 'category' | 'memory';
  label: string;
  fullText: string;
  category?: MemoryCategory;
  color: string;
  radius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned?: boolean;
}

interface SimEdge {
  source: string;
  target: string;
  kind: 'hierarchy' | 'manual' | 'semantic';
  strength: number;
  distance: number;
}

export function MemoryView({
  accent,
  userName,
  memories,
  privacyBlur,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
}: MemoryViewProps) {
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [draftCat, setDraftCat] = useState<MemoryCategory | 'auto'>('auto');
  const [mode, setMode] = useState<'graph' | 'list'>('graph');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [linkingFromId, setLinkingFromId] = useState<string | null>(null);
  const [hiddenCats, setHiddenCats] = useState<Set<MemoryCategory>>(() => new Set());
  const [showSemanticLinks, setShowSemanticLinks] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodesRef = useRef<Map<string, SimNode>>(new Map());
  const edgesRef = useRef<SimEdge[]>([]);
  const cameraRef = useRef({ x: 0, y: 0, zoom: 1 });
  const hoverIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const queryRef = useRef('');
  const linkingFromRef = useRef<string | null>(null);
  const dragRef = useRef<{
    type: 'node' | 'pan' | null;
    nodeId?: string;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    moved: boolean;
  }>({ type: null, startX: 0, startY: 0, camStartX: 0, camStartY: 0, moved: false });

  selectedIdRef.current = selectedId;
  queryRef.current = query.trim().toLowerCase();
  linkingFromRef.current = linkingFromId;

  const visibleMemories = useMemo(
    () => memories.filter((m) => !hiddenCats.has(classifyMemory(m))),
    [memories, hiddenCats]
  );

  // Build / reconcile graph topology whenever memories, categories or semantic toggle change
  const graphStats = useMemo(() => {
    const prevNodes = nodesRef.current;
    const nextNodes = new Map<string, SimNode>();
    const edges: SimEdge[] = [];

    // Central Hub
    const prevHub = prevNodes.get('__hub__');
    nextNodes.set('__hub__', {
      id: '__hub__',
      kind: 'hub',
      label: userName || 'Você',
      fullText: `Núcleo de memória de ${userName || 'Você'}`,
      color: accent.hex,
      radius: 13,
      x: prevHub?.x ?? 0,
      y: prevHub?.y ?? 0,
      vx: prevHub?.vx ?? 0,
      vy: prevHub?.vy ?? 0,
      pinned: prevHub?.pinned ?? false,
    });

    const catCounts = new Map<MemoryCategory, number>();
    for (const m of visibleMemories) {
      const c = classifyMemory(m);
      catCounts.set(c, (catCounts.get(c) || 0) + 1);
    }

    const activeCats = CATEGORIES.filter(
      (c) => !hiddenCats.has(c.id) && (catCounts.get(c.id) || 0) > 0
    );
    const catsToRender =
      activeCats.length > 0
        ? activeCats
        : CATEGORIES.filter((c) => !hiddenCats.has(c.id)).slice(0, 3);

    catsToRender.forEach((cat, idx) => {
      const cid = `cat:${cat.id}`;
      const existing = prevNodes.get(cid);
      const angle = (idx / Math.max(1, catsToRender.length)) * Math.PI * 2 - Math.PI / 2;
      const count = catCounts.get(cat.id) || 0;
      nextNodes.set(cid, {
        id: cid,
        kind: 'category',
        label: count > 0 ? `${cat.label} (${count})` : cat.label,
        fullText: `Grupo ${cat.label}`,
        category: cat.id,
        color: cat.color,
        radius: 8 + Math.min(5, count * 0.7),
        x: existing?.x ?? Math.cos(angle) * 95,
        y: existing?.y ?? Math.sin(angle) * 78,
        vx: existing?.vx ?? 0,
        vy: existing?.vy ?? 0,
        pinned: existing?.pinned ?? false,
      });
      edges.push({
        source: '__hub__',
        target: cid,
        kind: 'hierarchy',
        strength: 0.055,
        distance: 92,
      });
    });

    // Memory leaf nodes
    const keywordMap = new Map<string, Set<string>>();
    visibleMemories.forEach((mem, idx) => {
      const catId = classifyMemory(mem);
      const catDef = CATEGORIES.find((c) => c.id === catId) || CATEGORIES[5];
      const catNode = nextNodes.get(`cat:${catId}`);
      const existing = prevNodes.get(mem.id);
      const angle = (idx * 2.39996) % (Math.PI * 2);
      nextNodes.set(mem.id, {
        id: mem.id,
        kind: 'memory',
        label: shorten(mem.text, 24),
        fullText: mem.text,
        category: catId,
        color: catDef.color,
        radius: 5.5 + Math.min(3, (mem.links?.length || 0) * 1.1),
        x: existing?.x ?? (catNode?.x || 0) + Math.cos(angle) * 62,
        y: existing?.y ?? (catNode?.y || 0) + Math.sin(angle) * 56,
        vx: existing?.vx ?? 0,
        vy: existing?.vy ?? 0,
        pinned: existing?.pinned ?? false,
      });

      if (catNode) {
        edges.push({
          source: `cat:${catId}`,
          target: mem.id,
          kind: 'hierarchy',
          strength: 0.06,
          distance: 66,
        });
      }

      keywordMap.set(mem.id, tokenizeKeywords(mem.text));
    });

    // Manual user-created Obsidian links
    const edgeSeen = new Set<string>();
    let manualLinksCount = 0;
    for (const mem of visibleMemories) {
      for (const targetId of mem.links || []) {
        if (!nextNodes.has(targetId) || targetId === mem.id) continue;
        const key = [mem.id, targetId].sort().join('::');
        if (edgeSeen.has(key)) continue;
        edgeSeen.add(key);
        manualLinksCount += 1;
        edges.push({
          source: mem.id,
          target: targetId,
          kind: 'manual',
          strength: 0.045,
          distance: 84,
        });
      }
    }

    // Automatic semantic links (shared keywords between memories, like Obsidian backlinks)
    let semanticLinksCount = 0;
    if (showSemanticLinks) {
      for (let i = 0; i < visibleMemories.length; i += 1) {
        const a = visibleMemories[i];
        const kwA = keywordMap.get(a.id);
        if (!kwA || kwA.size === 0) continue;
        for (let j = i + 1; j < visibleMemories.length; j += 1) {
          const b = visibleMemories[j];
          const key = [a.id, b.id].sort().join('::');
          if (edgeSeen.has(key)) continue;
          const kwB = keywordMap.get(b.id);
          if (!kwB) continue;
          let shared = 0;
          for (const w of kwA) {
            if (kwB.has(w)) shared += 1;
          }
          if (shared > 0) {
            edgeSeen.add(key);
            semanticLinksCount += 1;
            edges.push({
              source: a.id,
              target: b.id,
              kind: 'semantic',
              strength: 0.02,
              distance: 105,
            });
          }
        }
      }
    }

    nodesRef.current = nextNodes;
    edgesRef.current = edges;
    return {
      nodeCount: nextNodes.size,
      edgeCount: edges.length,
      connectionsCount: manualLinksCount + semanticLinksCount,
    };
  }, [accent.hex, hiddenCats, showSemanticLinks, userName, visibleMemories]);

  // Physics simulation + crisp Canvas 2D renderer (Obsidian Graph style)
  useEffect(() => {
    if (mode !== 'graph') return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let rafId = 0;
    let width = container.clientWidth || 640;
    let height = container.clientHeight || 300;

    const resize = () => {
      if (!canvas || !container) return;
      width = Math.max(240, container.clientWidth);
      height = Math.max(180, container.clientHeight);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const stepAndDraw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const nodes = Array.from(nodesRef.current.values());
      const edges = edgesRef.current;

      // 1. Force-directed physics step
      const repulsion = 2100;
      const centerGravity = 0.008;
      const damping = 0.84;

      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        if (!a.pinned) {
          a.vx += -a.x * centerGravity;
          a.vy += -a.y * centerGravity;
        }
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let distSq = dx * dx + dy * dy;
          if (distSq < 16) {
            dx = (Math.random() - 0.5) * 4;
            dy = (Math.random() - 0.5) * 4;
            distSq = dx * dx + dy * dy + 1;
          }
          const dist = Math.sqrt(distSq);
          const force = Math.min(12, repulsion / distSq);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          if (!a.pinned) {
            a.vx -= fx * 0.04;
            a.vy -= fy * 0.04;
          }
          if (!b.pinned) {
            b.vx += fx * 0.04;
            b.vy += fy * 0.04;
          }
        }
      }

      for (const edge of edges) {
        const s = nodesRef.current.get(edge.source);
        const t = nodesRef.current.get(edge.target);
        if (!s || !t) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const diff = (dist - edge.distance) * edge.strength;
        const fx = (dx / dist) * diff;
        const fy = (dy / dist) * diff;
        if (!s.pinned) {
          s.vx += fx;
          s.vy += fy;
        }
        if (!t.pinned) {
          t.vx -= fx;
          t.vy -= fy;
        }
      }

      for (const n of nodes) {
        if (n.pinned) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx *= damping;
        n.vy *= damping;
        n.x += n.vx;
        n.y += n.vy;
      }

      // 2. Render Obsidian-style Graph
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cam = cameraRef.current;
      const cx = width / 2 + cam.x;
      const cy = height / 2 + cam.y;

      // Subtle infinite dot grid that moves with pan/zoom
      const gridStep = 28 * cam.zoom;
      if (gridStep >= 12) {
        ctx.fillStyle = 'rgba(205, 214, 246, 0.09)';
        const offX = ((cx % gridStep) + gridStep) % gridStep;
        const offY = ((cy % gridStep) + gridStep) % gridStep;
        for (let gx = offX; gx < width; gx += gridStep) {
          for (let gy = offY; gy < height; gy += gridStep) {
            ctx.fillRect(gx, gy, 1.2, 1.2);
          }
        }
      }

      const focusId = hoverIdRef.current || selectedIdRef.current;
      const neighbors = new Set<string>();
      if (focusId) {
        neighbors.add(focusId);
        for (const e of edges) {
          if (e.source === focusId) neighbors.add(e.target);
          if (e.target === focusId) neighbors.add(e.source);
        }
      }

      const q = queryRef.current;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(cam.zoom, cam.zoom);

      // Draw edges
      for (const edge of edges) {
        const s = nodesRef.current.get(edge.source);
        const t = nodesRef.current.get(edge.target);
        if (!s || !t) continue;

        const isHighlighted =
          focusId !== null && (edge.source === focusId || edge.target === focusId);
        const dimmed = focusId !== null && !isHighlighted;

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);

        if (edge.kind === 'manual') {
          ctx.setLineDash([]);
          ctx.strokeStyle = isHighlighted
            ? accent.hex
            : dimmed
              ? 'rgba(155, 243, 90, 0.09)'
              : 'rgba(155, 243, 90, 0.55)';
          ctx.lineWidth = isHighlighted ? 2.1 : 1.5;
        } else if (edge.kind === 'semantic') {
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = isHighlighted
            ? 'rgba(167, 139, 250, 0.85)'
            : dimmed
              ? 'rgba(167, 139, 250, 0.06)'
              : 'rgba(167, 139, 250, 0.32)';
          ctx.lineWidth = isHighlighted ? 1.5 : 1;
        } else {
          ctx.setLineDash([]);
          ctx.strokeStyle = isHighlighted
            ? 'rgba(241, 245, 249, 0.55)'
            : dimmed
              ? 'rgba(205, 214, 246, 0.05)'
              : 'rgba(205, 214, 246, 0.16)';
          ctx.lineWidth = isHighlighted ? 1.6 : 1;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Draw nodes
      for (const node of nodes) {
        const isSelected = selectedIdRef.current === node.id;
        const isHovered = hoverIdRef.current === node.id;
        const isLinkingSrc = linkingFromRef.current === node.id;
        const isNeighbor = !focusId || neighbors.has(node.id);
        const matchesQuery =
          !q ||
          node.fullText.toLowerCase().includes(q) ||
          node.label.toLowerCase().includes(q);

        const alpha = !matchesQuery ? 0.14 : isNeighbor ? 1 : 0.2;
        ctx.globalAlpha = alpha;

        // Ambient glow halo
        if (node.kind === 'hub' || isSelected || isHovered || isLinkingSrc || (q && matchesQuery && node.kind === 'memory')) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + (isSelected || isLinkingSrc ? 9 : 6), 0, Math.PI * 2);
          ctx.fillStyle = isLinkingSrc ? accent.hex : node.color;
          ctx.globalAlpha = alpha * 0.24;
          ctx.fill();
          ctx.globalAlpha = alpha;
        }

        // Core node circle
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + (isHovered ? 1.4 : 0), 0, Math.PI * 2);
        ctx.fillStyle = node.kind === 'hub' ? '#f8fafc' : node.color;
        ctx.fill();

        if (node.kind === 'hub' || isSelected || isLinkingSrc) {
          ctx.lineWidth = isLinkingSrc ? 2.6 : 2;
          ctx.strokeStyle = isLinkingSrc ? accent.hex : node.kind === 'hub' ? accent.hex : '#ffffff';
          ctx.stroke();
        }

        // Labels (Obsidian crisp fade-in on zoom or focus)
        const showLabel =
          node.kind !== 'memory' ||
          cam.zoom >= 0.78 ||
          isHovered ||
          isSelected ||
          (q.length > 0 && matchesQuery);

        if (showLabel) {
          const fontSize = node.kind === 'hub' ? 11.5 : node.kind === 'category' ? 10.5 : 9.5;
          ctx.font = `${node.kind === 'memory' ? 500 : 700} ${fontSize}px Figtree, ui-sans-serif, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle =
            isSelected || isHovered
              ? '#ffffff'
              : node.kind === 'memory'
                ? 'rgba(226, 232, 240, 0.85)'
                : '#f1f5f9';
          ctx.fillText(node.label, node.x, node.y + node.radius + 5);
        }
      }

      ctx.restore();
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(stepAndDraw);
    };

    rafId = window.requestAnimationFrame(stepAndDraw);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [accent.hex, mode]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const cam = cameraRef.current;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - rect.width / 2 - cam.x) / cam.zoom;
    const wy = (sy - rect.height / 2 - cam.y) / cam.zoom;
    return { wx, wy };
  }, []);

  const findNodeAt = useCallback((wx: number, wy: number): SimNode | null => {
    const nodes = Array.from(nodesRef.current.values()).reverse();
    for (const n of nodes) {
      const hitR = Math.max(11, n.radius + 6);
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= hitR * hitR) return n;
    }
    return null;
  }, []);

  const handleToggleLink = useCallback(
    (sourceId: string, targetId: string) => {
      if (!onUpdateMemory || sourceId === targetId) return;
      const sourceMem = memories.find((m) => m.id === sourceId);
      const targetMem = memories.find((m) => m.id === targetId);
      if (!sourceMem || !targetMem) return;
      const curr = sourceMem.links || [];
      const exists = curr.includes(targetId);
      const nextLinks = exists ? curr.filter((x) => x !== targetId) : [...curr, targetId];
      onUpdateMemory(sourceId, { links: nextLinks });
      if (exists && targetMem.links?.includes(sourceId)) {
        onUpdateMemory(targetId, { links: targetMem.links.filter((x) => x !== sourceId) });
      }
    },
    [memories, onUpdateMemory]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);

    if (hit && linkingFromId && hit.kind === 'memory' && hit.id !== linkingFromId) {
      handleToggleLink(linkingFromId, hit.id);
      setLinkingFromId(null);
      return;
    }

    if (hit) {
      hit.pinned = true;
      dragRef.current = {
        type: 'node',
        nodeId: hit.id,
        startX: e.clientX,
        startY: e.clientY,
        camStartX: cameraRef.current.x,
        camStartY: cameraRef.current.y,
        moved: false,
      };
    } else {
      dragRef.current = {
        type: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        camStartX: cameraRef.current.x,
        camStartY: cameraRef.current.y,
        moved: false,
      };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.type === 'node' && drag.nodeId) {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      const node = nodesRef.current.get(drag.nodeId);
      if (node) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) {
          drag.moved = true;
        }
        node.x = wx;
        node.y = wy;
        node.vx = 0;
        node.vy = 0;
      }
      return;
    }
    if (drag.type === 'pan') {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 3) drag.moved = true;
      cameraRef.current.x = drag.camStartX + dx;
      cameraRef.current.y = drag.camStartY + dy;
      return;
    }

    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);
    hoverIdRef.current = hit ? hit.id : null;
    if (canvasRef.current) {
      canvasRef.current.style.cursor = hit
        ? linkingFromId && hit.kind === 'memory'
          ? 'crosshair'
          : 'grab'
        : 'default';
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.type === 'node' && drag.nodeId) {
      const node = nodesRef.current.get(drag.nodeId);
      if (node) node.pinned = false;
      if (!drag.moved) {
        if (node?.kind === 'memory') {
          setSelectedId((curr) => (curr === node.id ? null : node.id));
        } else {
          setSelectedId(null);
        }
      }
    } else if (drag.type === 'pan' && !drag.moved) {
      setSelectedId(null);
      setLinkingFromId(null);
    }
    dragRef.current.type = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    cameraRef.current.zoom = Math.max(0.45, Math.min(2.6, cameraRef.current.zoom * factor));
  };

  const resetCamera = () => {
    cameraRef.current = { x: 0, y: 0, zoom: 1 };
  };

  const selectedMemory = useMemo(
    () => memories.find((m) => m.id === selectedId) || null,
    [memories, selectedId]
  );

  const selectedConnections = useMemo(() => {
    if (!selectedMemory) return [];
    const ids = new Set<string>(selectedMemory.links || []);
    for (const m of memories) {
      if (m.links?.includes(selectedMemory.id)) ids.add(m.id);
    }
    return memories.filter((m) => ids.has(m.id));
  }, [memories, selectedMemory]);

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleMemories.filter((m) => !q || m.text.toLowerCase().includes(q));
  }, [visibleMemories, query]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onAddMemory(clean, draftCat === 'auto' ? undefined : draftCat);
    setDraft('');
  };

  const toggleCategoryFilter = (cat: MemoryCategory) => {
    setHiddenCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* Top Bar — Reference Video 2 + Obsidian Controls */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-xl bg-pink-500/20 text-pink-400">
              <Brain className="size-4" />
            </span>
            <h2 className="font-display text-lg font-extrabold tracking-tight ink-1">Memória</h2>
          </div>

          <div className="focus-within-ring flex min-w-[140px] max-w-xs flex-1 items-center gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-1.5">
            <Search className="size-3.5 shrink-0 ink-4" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Procurar nó ou lembrança..."
              className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-45 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Limpar busca"
                className="ink-4 hover-ink-1"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden font-mono text-[10px] ink-3 tabular-nums sm:inline">
            {memories.length} {memories.length === 1 ? 'lembrança' : 'lembranças'} ·{' '}
            {graphStats.connectionsCount} conexões
          </span>
          <div className="flex items-center rounded-xl border border-hairline surface-inset p-0.5">
            <button
              type="button"
              onClick={() => setMode('graph')}
              className={cn(
                'novva-press inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold',
                mode === 'graph' ? cn(accent.bgSoft, accent.text) : 'ink-3 hover-ink-1'
              )}
            >
              <Network className="size-3" />
              Canvas
            </button>
            <button
              type="button"
              onClick={() => setMode('list')}
              className={cn(
                'novva-press inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold',
                mode === 'list' ? cn(accent.bgSoft, accent.text) : 'ink-3 hover-ink-1'
              )}
            >
              <List className="size-3" />
              Lista
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Pills (Obsidian Groups) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {CATEGORIES.map((cat) => {
            const hidden = hiddenCats.has(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => toggleCategoryFilter(cat.id)}
                className={cn(
                  'novva-press inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-opacity',
                  hidden
                    ? 'border-hairline surface-inset ink-4 opacity-45'
                    : 'border-hairline surface-panel ink-2 hover:border-hairline-strong'
                )}
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.label}
              </button>
            );
          })}
        </div>

        {mode === 'graph' && (
          <button
            type="button"
            onClick={() => setShowSemanticLinks((v) => !v)}
            className={cn(
              'novva-press inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
              showSemanticLinks
                ? 'border-violet-400/35 bg-violet-500/15 text-violet-300'
                : 'border-hairline surface-inset ink-4'
            )}
          >
            <Link2 className="size-2.5" />
            Auto-conexões
          </button>
        )}
      </div>

      {/* Main Obsidian Force-Directed Canvas OR List */}
      {mode === 'graph' ? (
        <div
          ref={containerRef}
          className={cn(
            'bento-card relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-hairline bg-[#0b0d12]',
            privacyBlur && 'blur-sm select-none'
          )}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="block h-full w-full touch-none"
          />

          {/* Linking Mode Banner */}
          {linkingFromId && (
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full border border-[#9bf35a]/45 bg-[#12160f]/95 px-3 py-1 text-[11px] font-semibold text-[#9bf35a] shadow-lg">
              <Link2 className="size-3.5" />
              Clique em outro nó de memória para conectar
              <button
                type="button"
                onClick={() => setLinkingFromId(null)}
                className="ml-1 rounded-full p-0.5 hover:bg-white/10"
              >
                <X className="size-3" />
              </button>
            </div>
          )}

          {/* Obsidian-style Zoom / Reset Floating Controls */}
          <div className="absolute right-2.5 top-2.5 flex flex-col gap-1 rounded-xl border border-hairline bg-[#11131a]/90 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                cameraRef.current.zoom = Math.min(2.6, cameraRef.current.zoom * 1.2);
              }}
              aria-label="Aumentar zoom"
              className="novva-press flex size-6 items-center justify-center rounded-lg ink-2 hover:bg-white/10 hover-ink-1"
            >
              <ZoomIn className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                cameraRef.current.zoom = Math.max(0.45, cameraRef.current.zoom * 0.82);
              }}
              aria-label="Diminuir zoom"
              className="novva-press flex size-6 items-center justify-center rounded-lg ink-2 hover:bg-white/10 hover-ink-1"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={resetCamera}
              aria-label="Centralizar grafo"
              className="novva-press flex size-6 items-center justify-center rounded-lg ink-2 hover:bg-white/10 hover-ink-1"
            >
              <Maximize2 className="size-3" />
            </button>
          </div>

          {/* Subtle Interaction Hint */}
          {!selectedMemory && (
            <div className="pointer-events-none absolute bottom-2.5 left-3 rounded-full border border-hairline bg-black/55 px-2.5 py-0.5 text-[10px] ink-4 backdrop-blur-xs">
              Arraste nós · Arraste o fundo para mover · Scroll para zoom · Clique em um nó para conectar
            </div>
          )}

          {/* Selected Node Obsidian Inspector */}
          {selectedMemory && (
            <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-2 rounded-xl border border-hairline-strong bg-[#12141d]/95 p-3 shadow-2xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CATEGORIES.map((cat) => {
                      const active = classifyMemory(selectedMemory) === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => onUpdateMemory?.(selectedMemory.id, { category: cat.id })}
                          className={cn(
                            'rounded-full border px-1.5 py-0.5 text-[9px] font-semibold',
                            active
                              ? 'border-white/30 bg-white/10 ink-1'
                              : 'border-transparent ink-4 hover-ink-1'
                          )}
                        >
                          <span
                            className="mr-1 inline-block size-1.5 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs font-medium leading-snug ink-1 text-pretty">
                    {selectedMemory.text}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {onUpdateMemory && memories.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setLinkingFromId((curr) =>
                          curr === selectedMemory.id ? null : selectedMemory.id
                        )
                      }
                      className={cn(
                        'novva-press inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold',
                        linkingFromId === selectedMemory.id
                          ? cn(accent.border, accent.bgSoft, accent.text)
                          : 'border-hairline surface-inset ink-2 hover:border-hairline-strong hover-ink-1'
                      )}
                    >
                      <Link2 className="size-3" />
                      Conectar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteMemory(selectedMemory.id);
                      setSelectedId(null);
                    }}
                    aria-label="Apagar lembrança"
                    className="novva-press flex size-7 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                  >
                    <Trash2 className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label="Fechar"
                    className="flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover-ink-1"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>

              {selectedConnections.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 border-t border-hairline pt-2">
                  <span className="text-[10px] ink-4">Conectado a:</span>
                  {selectedConnections.map((target) => (
                    <span
                      key={target.id}
                      className="inline-flex items-center gap-1 rounded-full border border-hairline surface-inset px-2 py-0.5 text-[10px] ink-2"
                    >
                      {shorten(target.text, 22)}
                      <button
                        type="button"
                        onClick={() => handleToggleLink(selectedMemory.id, target.id)}
                        title="Desconectar"
                        className="ink-4 hover:text-rose-400"
                      >
                        <Unlink className="size-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div
          className={cn(
            'bento-card min-h-0 flex-1 space-y-1.5 overflow-y-auto rounded-2xl border border-hairline p-3',
            privacyBlur && 'blur-sm select-none'
          )}
        >
          {filteredList.length === 0 ? (
            <div className="flex h-full min-h-[120px] flex-col items-center justify-center text-center">
              <p className="text-xs font-medium ink-2">Nenhuma lembrança encontrada</p>
              <p className="mt-0.5 text-[11px] ink-4">
                Salve um fato abaixo para criar seu primeiro nó no canvas.
              </p>
            </div>
          ) : (
            filteredList.map((mem) => {
              const cat = CATEGORIES.find((c) => c.id === classifyMemory(mem)) || CATEGORIES[5];
              return (
                <div
                  key={mem.id}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-hairline surface-inset px-3 py-2 text-xs hover:border-hairline-strong"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-medium ink-1 text-pretty">{mem.text}</div>
                      <div className="text-[10px] ink-4">
                        {cat.label}
                        {mem.links && mem.links.length > 0 ? ` · ${mem.links.length} conexão(ões)` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(mem.id)}
                    aria-label="Apagar lembrança"
                    className="shrink-0 rounded-lg p-1.5 ink-4 opacity-0 transition-opacity hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Bottom Quick-Save Input + Category Selector */}
      <form onSubmit={handleSubmit} className="flex shrink-0 items-center gap-2">
        <select
          value={draftCat}
          onChange={(e) => setDraftCat(e.target.value as MemoryCategory | 'auto')}
          aria-label="Grupo da memória"
          className="rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs ink-2 focus:border-hairline-strong focus:outline-none"
        >
          <option value="auto" className="bg-[#111219]">
            Auto
          </option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id} className="bg-[#111219]">
              {c.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Guardar algo importante (ex.: minha namorada se chama Ana)"
          className="focus-within-ring min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-3.5 py-2 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Guardar na memória"
          className={cn(
            'novva-press focus-ring flex size-9 shrink-0 items-center justify-center rounded-xl border border-hairline surface-panel ink-1 hover:border-hairline-strong disabled:opacity-40',
            draft.trim() && cn('border-transparent', accent.bgSolid)
          )}
        >
          <Plus className="size-4" />
        </button>
      </form>
    </div>
  );
}
