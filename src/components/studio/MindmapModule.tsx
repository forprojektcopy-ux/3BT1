import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitBranch,
  ListTree,
  Maximize2,
  Minimize2,
  Network,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  X,
} from 'lucide-react';
import type { MindmapNode } from '../../types';

interface MindmapModuleProps {
  root: MindmapNode;
  externalUrl: string;
  externalLabel: string;
}

interface BranchTheme {
  id: string;
  stroke: string;
  cardBg: string;
  cardBorder: string;
  cardText: string;
  activeBg: string;
  activeBorder: string;
  activeText: string;
  toggleBg: string;
  toggleBorder: string;
  toggleText: string;
  dotColor: string;
}

const ROOT_THEME: BranchTheme = {
  id: 'root',
  stroke: '#64748b',
  cardBg: 'bg-[#0b2545]',
  cardBorder: 'border-[#0b2545]',
  cardText: 'text-white',
  activeBg: 'bg-[#0b2545]',
  activeBorder: 'border-[#0d9488]',
  activeText: 'text-white',
  toggleBg: 'bg-white',
  toggleBorder: 'border-[#0b2545]',
  toggleText: 'text-[#0b2545]',
  dotColor: '#0b2545',
};

const BRANCH_THEMES: Record<string, BranchTheme> = {
  'm-funktion': {
    id: 'm-funktion',
    stroke: '#0d9488',
    cardBg: 'bg-[#ecfdf5]',
    cardBorder: 'border-[#99f6e4]',
    cardText: 'text-[#064e3b]',
    activeBg: 'bg-[#0d9488]',
    activeBorder: 'border-[#0f766e]',
    activeText: 'text-white',
    toggleBg: 'bg-white',
    toggleBorder: 'border-[#5eead4]',
    toggleText: 'text-[#0f766e]',
    dotColor: '#0d9488',
  },
  'm-roehre': {
    id: 'm-roehre',
    stroke: '#0284c7',
    cardBg: 'bg-[#eff6ff]',
    cardBorder: 'border-[#bfdbfe]',
    cardText: 'text-[#1e3a8a]',
    activeBg: 'bg-[#0284c7]',
    activeBorder: 'border-[#0369a1]',
    activeText: 'text-white',
    toggleBg: 'bg-white',
    toggleBorder: 'border-[#93c5fd]',
    toggleText: 'text-[#0369a1]',
    dotColor: '#0284c7',
  },
  'm-baender': {
    id: 'm-baender',
    stroke: '#d97706',
    cardBg: 'bg-[#fffbeb]',
    cardBorder: 'border-[#fde68a]',
    cardText: 'text-[#78350f]',
    activeBg: 'bg-[#d97706]',
    activeBorder: 'border-[#b45309]',
    activeText: 'text-white',
    toggleBg: 'bg-white',
    toggleBorder: 'border-[#fcd34d]',
    toggleText: 'text-[#b45309]',
    dotColor: '#d97706',
  },
  'm-typen': {
    id: 'm-typen',
    stroke: '#4f46e5',
    cardBg: 'bg-[#eef2ff]',
    cardBorder: 'border-[#c7d2fe]',
    cardText: 'text-[#312e81]',
    activeBg: 'bg-[#4f46e5]',
    activeBorder: 'border-[#4338ca]',
    activeText: 'text-white',
    toggleBg: 'bg-white',
    toggleBorder: 'border-[#a5b4fc]',
    toggleText: 'text-[#4338ca]',
    dotColor: '#4f46e5',
  },
};

const FALLBACK_THEMES = Object.values(BRANCH_THEMES);

function getThemeForBranch(branchId: string, branchIndex: number): BranchTheme {
  if (branchId === 'root') return ROOT_THEME;
  if (BRANCH_THEMES[branchId]) return BRANCH_THEMES[branchId];
  return FALLBACK_THEMES[branchIndex % FALLBACK_THEMES.length];
}

interface PositionedNode {
  node: MindmapNode;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  centerY: number;
  branchId: string;
  branchIndex: number;
  hasChildren: boolean;
  isExpanded: boolean;
  childCount: number;
  descendantCount: number;
}

interface PositionedEdge {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
}

function collectAllIds(node: MindmapNode): string[] {
  const ids = [node.id];
  node.children?.forEach((child) => {
    ids.push(...collectAllIds(child));
  });
  return ids;
}

function countDescendants(node: MindmapNode): number {
  if (!node.children || node.children.length === 0) return 0;
  return node.children.reduce((sum, child) => sum + 1 + countDescendants(child), 0);
}

function findNodeAndPath(
  node: MindmapNode,
  targetId: string,
  trail: MindmapNode[] = []
): { node: MindmapNode; path: MindmapNode[] } | null {
  const nextTrail = [...trail, node];
  if (node.id === targetId) {
    return { node, path: nextTrail };
  }
  if (!node.children) return null;
  for (const child of node.children) {
    const found = findNodeAndPath(child, targetId, nextTrail);
    if (found) return found;
  }
  return null;
}

function getColumnConfig(depth: number): { x: number; width: number } {
  switch (depth) {
    case 0:
      return { x: 40, width: 220 };
    case 1:
      return { x: 332, width: 234 };
    case 2:
      return { x: 638, width: 228 };
    default:
      return { x: 938, width: 274 };
  }
}

function estimateNodeHeight(node: MindmapNode, depth: number, width: number): number {
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const textWidth = width - (hasChildren ? 46 : 26);
  const avgCharPx = depth === 0 ? 7.8 : depth === 1 ? 7.3 : 6.9;
  const charsPerLine = Math.max(14, Math.floor(textWidth / avgCharPx));
  const lines = Math.max(1, Math.ceil(node.title.length / charsPerLine));
  if (depth === 0) {
    return Math.max(66, 28 + lines * 20);
  }
  if (depth === 1) {
    return Math.max(48, 22 + lines * 18);
  }
  return Math.max(40, 18 + lines * 17);
}

function computeMindmapLayout(
  root: MindmapNode,
  expandedIds: Record<string, boolean>
): {
  nodes: PositionedNode[];
  edges: PositionedEdge[];
  canvasWidth: number;
  canvasHeight: number;
} {
  const V_GAP = 10;
  const BRANCH_GAP = 22;

  interface MeasureBox {
    node: MindmapNode;
    depth: number;
    width: number;
    height: number;
    subtreeHeight: number;
    branchId: string;
    branchIndex: number;
    isExpanded: boolean;
    children: MeasureBox[];
  }

  const measure = (
    node: MindmapNode,
    depth: number,
    branchId: string,
    branchIndex: number
  ): MeasureBox => {
    const { width } = getColumnConfig(depth);
    const height = estimateNodeHeight(node, depth, width);
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isExpanded = hasChildren && Boolean(expandedIds[node.id]);

    const measuredChildren: MeasureBox[] = isExpanded
      ? (node.children || []).map((child, idx) =>
          measure(
            child,
            depth + 1,
            depth === 0 ? child.id : branchId,
            depth === 0 ? idx : branchIndex
          )
        )
      : [];

    let subtreeHeight = height;
    if (measuredChildren.length > 0) {
      const gap = depth === 0 ? BRANCH_GAP : V_GAP;
      const childrenTotal =
        measuredChildren.reduce((sum, c) => sum + c.subtreeHeight, 0) +
        (measuredChildren.length - 1) * gap;
      subtreeHeight = Math.max(height, childrenTotal);
    }

    return {
      node,
      depth,
      width,
      height,
      subtreeHeight,
      branchId,
      branchIndex,
      isExpanded,
      children: measuredChildren,
    };
  };

  const rootBox = measure(root, 0, 'root', 0);
  const nodes: PositionedNode[] = [];
  const edges: PositionedEdge[] = [];
  const PADDING_TOP = 36;
  const PADDING_RIGHT = 48;
  const PADDING_BOTTOM = 40;

  const place = (box: MeasureBox, startY: number): PositionedNode => {
    const { x } = getColumnConfig(box.depth);
    let centerY: number;

    if (box.children.length === 0) {
      centerY = startY + box.subtreeHeight / 2;
    } else {
      const gap = box.depth === 0 ? BRANCH_GAP : V_GAP;
      const childrenTotal =
        box.children.reduce((sum, c) => sum + c.subtreeHeight, 0) +
        (box.children.length - 1) * gap;
      let cursorY = startY + (box.subtreeHeight - childrenTotal) / 2;
      const placedChildren: PositionedNode[] = [];

      box.children.forEach((childBox) => {
        const placedChild = place(childBox, cursorY);
        placedChildren.push(placedChild);
        cursorY += childBox.subtreeHeight + gap;
      });

      const firstCenter = placedChildren[0].centerY;
      const lastCenter = placedChildren[placedChildren.length - 1].centerY;
      centerY = (firstCenter + lastCenter) / 2;

      const theme = getThemeForBranch(
        box.depth === 0 ? '' : box.branchId,
        box.branchIndex
      );

      placedChildren.forEach((childPlaced) => {
        const childTheme = getThemeForBranch(
          childPlaced.branchId,
          childPlaced.branchIndex
        );
        edges.push({
          id: `${box.node.id}->${childPlaced.node.id}`,
          fromId: box.node.id,
          toId: childPlaced.node.id,
          x1: x + box.width + 12,
          y1: centerY,
          x2: childPlaced.x,
          y2: childPlaced.centerY,
          stroke: box.depth === 0 ? childTheme.stroke : theme.stroke,
        });
      });
    }

    const placed: PositionedNode = {
      node: box.node,
      depth: box.depth,
      x,
      y: centerY - box.height / 2,
      width: box.width,
      height: box.height,
      centerY,
      branchId: box.branchId,
      branchIndex: box.branchIndex,
      hasChildren: Boolean(box.node.children && box.node.children.length > 0),
      isExpanded: box.isExpanded,
      childCount: box.node.children?.length || 0,
      descendantCount: countDescendants(box.node),
    };

    nodes.push(placed);
    return placed;
  };

  place(rootBox, PADDING_TOP);

  const maxX = nodes.reduce((max, n) => Math.max(max, n.x + n.width + (n.hasChildren ? 24 : 0)), 0);
  const maxY = nodes.reduce((max, n) => Math.max(max, n.y + n.height), 0);

  return {
    nodes,
    edges,
    canvasWidth: maxX + PADDING_RIGHT,
    canvasHeight: maxY + PADDING_BOTTOM,
  };
}

export function MindmapModule({
  root,
  externalUrl,
  externalLabel,
}: MindmapModuleProps) {
  const allIds = useMemo(() => collectAllIds(root), [root]);

  // Completely expanded by default ("einfach die Mindmap komplett aufgemacht und schön designt")
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    allIds.forEach((id) => {
      initial[id] = true;
    });
    return initial;
  });

  const [selectedNodeId, setSelectedNodeId] = useState<string>(root.id);
  const [viewMode, setViewMode] = useState<'canvas' | 'outline'>('canvas');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Pan & Zoom state
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(0.75);
  const [pan, setPan] = useState({ x: 20, y: 20 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
    moved: false,
  });
  const suppressNextClickRef = useRef(false);

  const layout = useMemo(
    () => computeMindmapLayout(root, expandedIds),
    [root, expandedIds]
  );

  const selectedMatch = useMemo(
    () => findNodeAndPath(root, selectedNodeId) || { node: root, path: [root] },
    [root, selectedNodeId]
  );

  const highlightedIdSet = useMemo(() => {
    const set = new Set<string>();
    selectedMatch.path.forEach((p) => set.add(p.id));
    selectedMatch.node.children?.forEach((c) => set.add(c.id));
    return set;
  }, [selectedMatch]);

  const fitToViewport = useCallback(
    (targetWidth = layout.canvasWidth, targetHeight = layout.canvasHeight) => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const padX = rect.width < 640 ? 16 : 36;
      const padY = rect.width < 640 ? 16 : 32;
      const availW = Math.max(120, rect.width - padX * 2);
      const availH = Math.max(120, rect.height - padY * 2);

      const scaleX = availW / targetWidth;
      const scaleY = availH / targetHeight;
      const nextZoom = Math.min(1.05, Math.max(0.28, Math.min(scaleX, scaleY)));

      const renderedW = targetWidth * nextZoom;
      const renderedH = targetHeight * nextZoom;
      const nextX = Math.max(12, (rect.width - renderedW) / 2);
      const nextY = Math.max(12, (rect.height - renderedH) / 2);

      setZoom(Number(nextZoom.toFixed(2)));
      setPan({ x: Math.round(nextX), y: Math.round(nextY) });
    },
    [layout.canvasWidth, layout.canvasHeight]
  );

  // Fit on initial mount & when switching fullscreen or layout preset
  useEffect(() => {
    if (viewMode !== 'canvas') return;
    const raf = requestAnimationFrame(() => {
      fitToViewport(layout.canvasWidth, layout.canvasHeight);
    });
    return () => cancelAnimationFrame(raf);
  }, [viewMode, isFullscreen, fitToViewport, layout.canvasWidth, layout.canvasHeight]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isFullscreen]);

  const toggleExpand = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    allIds.forEach((id) => {
      next[id] = true;
    });
    setExpandedIds(next);
  };

  const collapseToBranches = () => {
    const next: Record<string, boolean> = { [root.id]: true };
    root.children?.forEach((branch) => {
      next[branch.id] = false;
    });
    setExpandedIds(next);
    setSelectedNodeId(root.id);
  };

  const adjustZoom = (delta: number) => {
    const el = viewportRef.current;
    if (!el) {
      setZoom((z) => Math.min(1.6, Math.max(0.25, Number((z + delta).toFixed(2)))));
      return;
    }
    const rect = el.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;

    setZoom((prevZoom) => {
      const nextZoom = Math.min(1.6, Math.max(0.25, Number((prevZoom + delta).toFixed(2))));
      const ratio = nextZoom / prevZoom;
      setPan((prevPan) => ({
        x: Math.round(cx - (cx - prevPan.x) * ratio),
        y: Math.round(cy - (cy - prevPan.y) * ratio),
      }));
      return nextZoom;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not hijack drags starting on interactive node buttons or toolbar controls
    if ((e.target as HTMLElement).closest('button, a')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setPan({
      x: dragRef.current.origPanX + dx,
      y: dragRef.current.origPanY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    if (dragRef.current.moved) {
      suppressNextClickRef.current = true;
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    }
    dragRef.current.active = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isFullscreen && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    adjustZoom(delta);
  };

  const renderCanvasWorkspace = (fullscreenMode: boolean) => (
    <div
      className={
        fullscreenMode
          ? 'fixed inset-0 z-[60] bg-[#f8fafc] flex flex-col'
          : 'bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs'
      }
    >
      {/* Canvas Top Control Bar */}
      <div className="px-3.5 sm:px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0b2545] cursor-pointer whitespace-nowrap"
          >
            <GitBranch className="w-3.5 h-3.5 text-[#0d9488]" />
            <span>Komplett öffnen</span>
          </button>
          <button
            type="button"
            onClick={collapseToBranches}
            className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <Minimize2 className="w-3.5 h-3.5 text-slate-500" />
            <span>Nur Hauptäste</span>
          </button>
          <span className="hidden md:inline text-xs text-slate-500 pl-1">
            Klicke <span className="font-semibold text-[#0b2545]">&lt; / &gt;</span> zum Auf- &amp; Zuklappen wie in NotebookLM
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {!fullscreenMode && (
            <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('canvas')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'canvas'
                    ? 'bg-white text-[#0b2545] shadow-xs'
                    : 'text-slate-600 hover:text-[#0b2545]'
                }`}
              >
                <Network className="w-3.5 h-3.5" />
                <span>Grafik</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('outline')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'outline'
                    ? 'bg-white text-[#0b2545] shadow-xs'
                    : 'text-slate-600 hover:text-[#0b2545]'
                }`}
              >
                <ListTree className="w-3.5 h-3.5" />
                <span>Gliederung</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            aria-label={fullscreenMode ? 'Vollbild schließen' : 'Mindmap im Vollbild öffnen'}
            className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0b2545] cursor-pointer whitespace-nowrap"
          >
            {fullscreenMode ? (
              <>
                <X className="w-4 h-4" />
                <span>Schließen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Vollbild</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Interactive NotebookLM Mindmap Stage */}
      {viewMode === 'canvas' || fullscreenMode ? (
        <div className="relative flex-1 flex flex-col">
          <div
            ref={viewportRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{
              backgroundImage:
                'radial-gradient(circle, rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
              touchAction: 'none',
            }}
            className={`relative w-full overflow-hidden select-none bg-[#f8fafc] ${
              fullscreenMode ? 'flex-1 min-h-[360px]' : 'h-[470px] sm:h-[580px] lg:h-[670px]'
            } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            {/* Transformed Mindmap Graph Layer */}
            <div
              style={{
                width: layout.canvasWidth,
                height: layout.canvasHeight,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
              }}
              className={`relative ${
                isDragging ? '' : 'transition-transform duration-150 ease-out'
              }`}
            >
              {/* Curved Bezier Connectors (NotebookLM Style) */}
              <svg
                width={layout.canvasWidth}
                height={layout.canvasHeight}
                className="absolute inset-0 pointer-events-none overflow-visible"
                aria-hidden="true"
              >
                {layout.edges.map((edge) => {
                  const dx = Math.max(36, (edge.x2 - edge.x1) * 0.52);
                  const pathData = `M ${edge.x1} ${edge.y1} C ${edge.x1 + dx} ${edge.y1}, ${edge.x2 - dx} ${edge.y2}, ${edge.x2} ${edge.y2}`;
                  const isHighlighted =
                    highlightedIdSet.has(edge.fromId) &&
                    highlightedIdSet.has(edge.toId);
                  return (
                    <path
                      key={edge.id}
                      d={pathData}
                      fill="none"
                      stroke={edge.stroke}
                      strokeWidth={isHighlighted ? 3 : 2}
                      strokeOpacity={isHighlighted ? 0.95 : 0.48}
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              {/* Positioned Interactive Nodes */}
              {layout.nodes.map((item) => {
                const { node, depth, x, y, width, height, branchId, branchIndex } = item;
                const theme = getThemeForBranch(
                  depth === 0 ? 'root' : branchId,
                  branchIndex
                );
                const isSelected = selectedNodeId === node.id;

                return (
                  <div
                    key={node.id}
                    style={{
                      left: x,
                      top: y,
                      width,
                      height,
                    }}
                    className="absolute flex items-center"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (suppressNextClickRef.current) return;
                        setSelectedNodeId(node.id);
                      }}
                      style={{ width, height }}
                      className={`group relative w-full h-full px-3.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer shadow-xs ${
                        isSelected
                          ? `${theme.activeBg} ${theme.activeBorder} ${theme.activeText} ring-2 ring-offset-2 ring-[#0b2545]/25`
                          : `${theme.cardBg} ${theme.cardBorder} ${theme.cardText} hover:brightness-[0.98] hover:shadow-sm`
                      }`}
                    >
                      <span
                        className={`font-display leading-snug line-clamp-2 ${
                          depth === 0
                            ? 'text-[14px] font-bold'
                            : depth === 1
                            ? 'text-[13px] font-bold'
                            : 'text-[12.5px] font-semibold'
                        }`}
                      >
                        {node.title}
                      </span>

                      {item.hasChildren && (
                        <span className="w-5 shrink-0" aria-hidden="true" />
                      )}
                    </button>

                    {/* NotebookLM signature circular expand/collapse chevron right on node edge */}
                    {item.hasChildren && (
                      <button
                        type="button"
                        onClick={(e) => toggleExpand(node.id, e)}
                        aria-label={
                          item.isExpanded
                            ? `${node.title} einklappen`
                            : `${node.title} aufklappen (${item.childCount} Unterpunkte)`
                        }
                        title={
                          item.isExpanded
                            ? 'Zweig einklappen'
                            : `${item.childCount} Unterpunkte aufklappen`
                        }
                        className={`-ml-3.5 relative z-10 w-7 h-7 rounded-full border flex items-center justify-center shadow-xs transition-transform hover:scale-110 cursor-pointer shrink-0 ${theme.toggleBg} ${theme.toggleBorder} ${theme.toggleText}`}
                      >
                        {item.isExpanded ? (
                          <ChevronLeft className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom-Right Zoom & Fit Floating Pill */}
            <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl p-1 shadow-sm">
              <button
                type="button"
                onClick={() => adjustZoom(-0.15)}
                aria-label="Herauszoomen"
                className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-1.5 text-xs font-mono font-semibold text-slate-700 tabular-nums min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => adjustZoom(0.15)}
                aria-label="Hineinzoomen"
                className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <div className="w-px h-5 bg-slate-200 mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={() => fitToViewport()}
                aria-label="Mindmap einpassen"
                className="inline-flex items-center gap-1 px-2.5 h-10 sm:h-9 rounded-lg hover:bg-slate-100 text-xs font-semibold text-[#0b2545] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Einpassen</span>
              </button>
            </div>

            {/* Subtle Drag Hint Top-Left */}
            <div className="hidden sm:flex items-center gap-2 absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-white/90 backdrop-blur-sm border border-slate-200/80 text-[11px] font-medium text-slate-600 pointer-events-none">
              <span>Ziehen zum Verschieben</span>
              <span aria-hidden="true">·</span>
              <span>Knoten anklicken für Erklärung</span>
            </div>
          </div>

          {/* Selected Node Detail Bar */}
          <div className="border-t border-slate-200 bg-white px-4 py-4 sm:px-6 sm:py-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  {selectedMatch.path.map((p, idx) => (
                    <React.Fragment key={p.id}>
                      {idx > 0 && <span aria-hidden="true">›</span>}
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(p.id)}
                        className={`hover:text-[#0b2545] cursor-pointer ${
                          idx === selectedMatch.path.length - 1
                            ? 'font-semibold text-[#0d9488]'
                            : ''
                        }`}
                      >
                        {p.title}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
                <h4 className="font-display text-base sm:text-lg font-bold text-[#0b2545]">
                  {selectedMatch.node.title}
                </h4>
                <p className="text-sm text-slate-700 leading-relaxed max-w-4xl">
                  {selectedMatch.node.summary}
                </p>
              </div>

              {selectedMatch.node.children && selectedMatch.node.children.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selectedMatch.node.children.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => {
                        setExpandedIds((prev) => ({
                          ...prev,
                          [selectedMatch.node.id]: true,
                        }));
                        setSelectedNodeId(child.id);
                      }}
                      className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0b2545] cursor-pointer"
                    >
                      <span>{child.title}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Accessible Mobile-Friendly Connected Outline Tree */
        <div className="p-4 sm:p-6 bg-[#f8fafc] space-y-4">
          <OutlineBranchNode
            node={root}
            depth={0}
            branchId="root"
            branchIndex={0}
            expandedIds={expandedIds}
            selectedNodeId={selectedNodeId}
            onSelect={setSelectedNodeId}
            onToggle={toggleExpand}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header + 1:1 NotebookLM Link */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0d9488] mb-1">
            <Network className="w-4 h-4" />
            <span>Interaktive NotebookLM-Mindmap · Vollständig aufgeklappt</span>
          </div>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0b2545]">
            Mindmap: {root.title}
          </h3>
          <p className="text-sm text-slate-600 mt-1">
            Alle {root.children?.length || 0} Themenäste mit ihren Unterpunkten auf einen Blick — Zweige über{' '}
            <span className="font-semibold text-[#0b2545]">&lt; / &gt;</span> auf- und zuklappen oder Knoten für Prüfungsdetails anklicken.
          </p>
        </div>

        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl bg-[#0b2545] hover:bg-[#133868] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <span>{externalLabel}</span>
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>

      {/* Main Embedded Workspace */}
      {!isFullscreen && renderCanvasWorkspace(false)}

      {/* Dedicated Fullscreen Overlay */}
      {isFullscreen && renderCanvasWorkspace(true)}
    </div>
  );
}

interface OutlineBranchNodeProps {
  node: MindmapNode;
  depth: number;
  branchId: string;
  branchIndex: number;
  expandedIds: Record<string, boolean>;
  selectedNodeId: string;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
}

function OutlineBranchNode({
  node,
  depth,
  branchId,
  branchIndex,
  expandedIds,
  selectedNodeId,
  onSelect,
  onToggle,
}: OutlineBranchNodeProps) {
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const isExpanded = Boolean(expandedIds[node.id]);
  const isSelected = selectedNodeId === node.id;
  const theme = getThemeForBranch(depth === 0 ? 'root' : branchId, branchIndex);

  return (
    <div className={depth > 0 ? 'pl-4 sm:pl-6 relative' : ''}>
      {depth > 0 && (
        <span
          aria-hidden="true"
          style={{ backgroundColor: theme.stroke }}
          className="absolute left-1.5 sm:left-2.5 top-0 bottom-0 w-0.5 opacity-35 rounded-full"
        />
      )}

      <div className="flex items-stretch gap-2 mb-2.5">
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          className={`flex-1 text-left rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${
            isSelected
              ? `${theme.activeBg} ${theme.activeBorder} ${theme.activeText}`
              : `${theme.cardBg} ${theme.cardBorder} ${theme.cardText}`
          }`}
        >
          <div className="font-display text-sm font-bold leading-snug">
            {node.title}
          </div>
          <div
            className={`text-xs mt-1 leading-relaxed ${
              isSelected ? 'opacity-95' : 'opacity-80'
            }`}
          >
            {node.summary}
          </div>
        </button>

        {hasChildren && (
          <button
            type="button"
            onClick={() => onToggle(node.id)}
            aria-label={isExpanded ? `${node.title} einklappen` : `${node.title} aufklappen`}
            className="w-11 min-h-[44px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 shrink-0 cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {hasChildren && isExpanded && (
        <div className="space-y-1">
          {node.children!.map((child, idx) => (
            <OutlineBranchNode
              key={child.id}
              node={child}
              depth={depth + 1}
              branchId={depth === 0 ? child.id : branchId}
              branchIndex={depth === 0 ? idx : branchIndex}
              expandedIds={expandedIds}
              selectedNodeId={selectedNodeId}
              onSelect={onSelect}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}
