import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Circle,
  Eraser,
  FilePlus2,
  FileUp,
  Grid3X3,
  Hand,
  Highlighter,
  ImagePlus,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Minus,
  Pen,
  Plus,
  Presentation,
  Redo2,
  Save,
  Sparkles,
  Square,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SUBJECT_MAP } from '../../constants/subjects';
import type {
  MitschriftPage,
  MitschriftTemplate,
  StudentNoteDoc,
  WorksheetEraserMode,
} from '../../types';
import { compressImageFile } from '../../utils/imageCompress';
import {
  clampNoteTitle,
  createBlankMitschriftPage,
} from '../../utils/mitschriftStore';
import {
  parsePptxPresentation,
  renderParsedPptxSlidesToDataUrls,
} from '../../utils/pptxImporter';
import {
  clampZoomPercent,
  computeCommittedScrollOffsets,
  computePinchTransform,
  getTouchDistance,
  getTouchMidpoint,
  MAX_WORKSHEET_ZOOM,
  MIN_WORKSHEET_ZOOM,
} from '../../utils/worksheetEngine';
import {
  MitschriftCanvasPage,
  type MitschriftActiveTool,
  type MitschriftStylusSession,
} from './MitschriftCanvasPage';

const PEN_COLORS = [
  { id: 'navy', label: 'Dunkelblau', hex: '#0b2545' },
  { id: 'teal', label: 'Teal', hex: '#0d9488' },
  { id: 'red', label: 'Rot', hex: '#dc2626' },
  { id: 'black', label: 'Schwarz', hex: '#111827' },
  { id: 'purple', label: 'Violett', hex: '#7c3aed' },
  { id: 'orange', label: 'Orange', hex: '#ea580c' },
  { id: 'green', label: 'Grün', hex: '#16a34a' },
] as const;

const HIGHLIGHTER_COLORS = [
  { id: 'yellow', label: 'Gelb', hex: '#facc15' },
  { id: 'mint', label: 'Grün', hex: '#34d399' },
  { id: 'sky', label: 'Blau', hex: '#38bdf8' },
  { id: 'pink', label: 'Pink', hex: '#f472b6' },
] as const;

const PEN_WIDTHS = [
  { id: 'thin', label: 'Fein', ratio: 0.002, dotSizeClass: 'w-1.5 h-1.5' },
  { id: 'medium', label: 'Mittel', ratio: 0.0035, dotSizeClass: 'w-2 h-2' },
  { id: 'bold', label: 'Dick', ratio: 0.0056, dotSizeClass: 'w-3 h-3' },
  { id: 'extra', label: 'Extra dick', ratio: 0.0085, dotSizeClass: 'w-3.5 h-3.5' },
] as const;

const ERASER_RADII = [
  { id: 'sm', label: 'Klein', radius: 0.015 },
  { id: 'md', label: 'Mittel', radius: 0.026 },
  { id: 'lg', label: 'Groß', radius: 0.044 },
] as const;

const ZOOM_STEP_BUTTONS = [100, 130, 165, 200, 240] as const;

const TEMPLATES: { id: MitschriftTemplate; label: string }[] = [
  { id: 'lined', label: 'Liniert' },
  { id: 'grid', label: 'Kariert' },
  { id: 'dotted', label: 'Punkte' },
  { id: 'blank', label: 'Blanko' },
];

interface MitschriftStudioModalProps {
  note: StudentNoteDoc | null;
  initialPages: MitschriftPage[];
  readOnly?: boolean;
  onClose: () => void;
  onSaveNote: (note: StudentNoteDoc, pages: MitschriftPage[]) => Promise<void>;
  onOpenAssistant: (captureCurrentPageDataUrl?: () => string | null) => void;
}

export function MitschriftStudioModal({
  note,
  initialPages,
  readOnly = false,
  onClose,
  onSaveNote,
  onOpenAssistant,
}: MitschriftStudioModalProps) {
  const [title, setTitle] = useState(note?.title || 'Neue Mitschrift');
  const [pages, setPages] = useState<MitschriftPage[]>(() =>
    initialPages.length > 0 ? initialPages : [createBlankMitschriftPage(1, 'lined')]
  );
  const [visiblePageNum, setVisiblePageNum] = useState(1);
  const [lastInteractedPageNum, setLastInteractedPageNum] = useState(1);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'local_only'>(
    'saved'
  );
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [showImportMenu, setShowImportMenu] = useState(false);

  const [activeTool, setActiveTool] = useState<MitschriftActiveTool>(readOnly ? 'pan' : 'pen');
  const [eraserMode, setEraserMode] = useState<WorksheetEraserMode>('spot');
  const [eraserRadius, setEraserRadius] = useState<number>(ERASER_RADII[1].radius);
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].hex);
  const [highlighterColor, setHighlighterColor] = useState<string>(HIGHLIGHTER_COLORS[0].hex);
  const [penWidthRatio, setPenWidthRatio] = useState<number>(PEN_WIDTHS[1].ratio);
  const [stylusOnlyMode, setStylusOnlyMode] = useState(true);
  const [zoomPercent, setZoomPercent] = useState<number>(MIN_WORKSHEET_ZOOM);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Undo / Redo snapshot stacks (each holds deep page snapshots)
  const undoStackRef = useRef<MitschriftPage[][]>([]);
  const redoStackRef = useRef<MitschriftPage[][]>([]);
  const [historyTick, setHistoryTick] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const zoomLayerRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const zoomReadoutRef = useRef<HTMLSpanElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const canvasRefs = useRef<Record<number, HTMLCanvasElement | null>>({});
  const imageLayerInputRef = useRef<HTMLInputElement | null>(null);
  const imagePageInputRef = useRef<HTMLInputElement | null>(null);
  const pptxInputRef = useRef<HTMLInputElement | null>(null);

  const [baseStreamWidthPx, setBaseStreamWidthPx] = useState<number>(896);
  const zoomPercentRef = useRef(zoomPercent);
  zoomPercentRef.current = zoomPercent;
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const stylusOnlyModeRef = useRef(stylusOnlyMode);
  stylusOnlyModeRef.current = stylusOnlyMode;

  const latestTitleRef = useRef(title);
  latestTitleRef.current = title;
  const latestPagesRef = useRef(pages);
  latestPagesRef.current = pages;

  const stylusSessionRef = useRef<MitschriftStylusSession>({
    activePenPointerId: null,
    lastPenActivityMs: -9999,
    isLiveZooming: false,
    isTwoFingerGesture: false,
    cancelActiveTouchStroke: null,
    stopInertia: null,
  });

  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    committedZoom: number;
    anchorContentX: number;
    anchorContentY: number;
    anchorInStreamX: number;
    scrollLeft0: number;
    scrollTop0: number;
    lastMidX: number;
    lastMidY: number;
    lastTargetZoom: number;
    rafId: number | null;
    pendingTransform: { tx: number; ty: number; relScale: number; targetZoom: number } | null;
  } | null>(null);

  const pendingCommitRef = useRef<{
    anchorInStreamX: number;
    anchorContentY: number;
    committedZoom: number;
    targetZoom: number;
    midX: number;
    midY: number;
  } | null>(null);

  const panStateRef = useRef({
    pointerId: null as number | null,
    active: false,
    dragging: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startTimeMs: 0,
    lastTimeMs: 0,
    moveCount: 0,
    startScrollLeft: 0,
    startScrollTop: 0,
    vx: 0,
    vy: 0,
  });

  const inertiaRafRef = useRef<number | null>(null);
  const activeTouchPointerIdsRef = useRef<Set<number>>(new Set());
  const wheelCommitTimerRef = useRef<number | null>(null);
  const wheelZoomStateRef = useRef<{
    active: boolean;
    committedZoom: number;
    liveZoom: number;
    anchorContentX: number;
    anchorContentY: number;
    anchorInStreamX: number;
    scrollLeft0: number;
    scrollTop0: number;
    cursorX: number;
    cursorY: number;
  } | null>(null);

  // Sync state when opening a different note
  useEffect(() => {
    if (!note) return;
    setTitle(note.title);
    setPages(initialPages.length > 0 ? initialPages : [createBlankMitschriftPage(1, 'lined')]);
    setVisiblePageNum(1);
    setLastInteractedPageNum(1);
    undoStackRef.current = [];
    redoStackRef.current = [];
    setHistoryTick((t) => t + 1);
    setSaveState('saved');
    setActiveTool(readOnly ? 'pan' : 'pen');
    setImportError(null);
    setImportProgress(null);
  }, [note?.id, readOnly]);

  const performSave = useCallback(async () => {
    if (!note || readOnly) return;
    setSaveState('saving');
    try {
      const updatedMeta: StudentNoteDoc = {
        ...note,
        title: clampNoteTitle(latestTitleRef.current, 'Mitschrift'),
        pageCount: Math.max(1, latestPagesRef.current.length),
      };
      await onSaveNote(updatedMeta, latestPagesRef.current);
      setSaveState('saved');
    } catch {
      setSaveState('local_only');
    }
  }, [note, readOnly, onSaveNote]);

  // Debounced auto-save after edits
  useEffect(() => {
    if (!note || readOnly || saveState !== 'dirty') return;
    const timer = window.setTimeout(() => {
      void performSave();
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [note, readOnly, saveState, performSave]);

  const pushHistorySnapshot = useCallback((snapshot: MitschriftPage[]) => {
    undoStackRef.current = [...undoStackRef.current.slice(-24), snapshot];
    redoStackRef.current = [];
    setHistoryTick((t) => t + 1);
  }, []);

  const handleChangePage = useCallback(
    (pageNumber: number, updater: (prev: MitschriftPage) => MitschriftPage) => {
      if (readOnly) return;
      setPages((prevPages) => {
        let mutated = false;
        const nextPages = prevPages.map((p) => {
          if (p.pageNumber !== pageNumber) return p;
          const updated = updater(p);
          if (updated !== p) mutated = true;
          return updated;
        });
        if (!mutated) return prevPages;
        pushHistorySnapshot(prevPages);
        setSaveState('dirty');
        return nextPages;
      });
    },
    [readOnly, pushHistorySnapshot]
  );

  const handleUndo = useCallback(() => {
    if (readOnly || undoStackRef.current.length === 0) return;
    const previous = undoStackRef.current[undoStackRef.current.length - 1];
    undoStackRef.current = undoStackRef.current.slice(0, -1);
    redoStackRef.current = [...redoStackRef.current.slice(-24), latestPagesRef.current];
    setPages(previous);
    setSaveState('dirty');
    setHistoryTick((t) => t + 1);
  }, [readOnly]);

  const handleRedo = useCallback(() => {
    if (readOnly || redoStackRef.current.length === 0) return;
    const next = redoStackRef.current[redoStackRef.current.length - 1];
    redoStackRef.current = redoStackRef.current.slice(0, -1);
    undoStackRef.current = [...undoStackRef.current.slice(-24), latestPagesRef.current];
    setPages(next);
    setSaveState('dirty');
    setHistoryTick((t) => t + 1);
  }, [readOnly]);

  const handleClose = useCallback(() => {
    if (!readOnly && saveState === 'dirty') {
      void performSave();
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    onClose();
  }, [readOnly, saveState, performSave, onClose]);

  // Consistent stream width measure
  useEffect(() => {
    if (!note) return;
    const vp = scrollViewportRef.current;
    if (!vp) return;
    const updateBase = () => {
      const cap = isFullscreen ? 1040 : 900;
      const avail = Math.max(280, vp.clientWidth - 6);
      setBaseStreamWidthPx(Math.round(Math.min(cap, avail)));
    };
    updateBase();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(updateBase);
    obs.observe(vp);
    return () => obs.disconnect();
  }, [note, isFullscreen]);

  // Synchronous scroll restore on committed zoom
  useLayoutEffect(() => {
    const zoomLayer = zoomLayerRef.current;
    if (zoomLayer) {
      zoomLayer.style.transform = '';
      zoomLayer.style.willChange = '';
    }
    stylusSessionRef.current.isLiveZooming = false;
    if (zoomReadoutRef.current) {
      zoomReadoutRef.current.textContent = `${zoomPercent}%`;
    }

    const pending = pendingCommitRef.current;
    pendingCommitRef.current = null;
    const vp = scrollViewportRef.current;
    const stream = streamRef.current;
    if (!pending || !vp || !stream) return;

    const ratio = pending.targetZoom / Math.max(MIN_WORKSHEET_ZOOM, pending.committedZoom);
    const { scrollTop } = computeCommittedScrollOffsets({
      anchorContentX: pending.anchorInStreamX,
      anchorContentY: pending.anchorContentY,
      committedZoomPercent: pending.committedZoom,
      targetZoomPercent: pending.targetZoom,
      currentMidX: pending.midX,
      currentMidY: pending.midY,
    });
    const streamLeft = stream.offsetLeft;
    const targetLeft = Math.max(
      0,
      Math.round(streamLeft + pending.anchorInStreamX * ratio - pending.midX)
    );
    vp.scrollLeft = targetLeft;
    vp.scrollTop = scrollTop;
  }, [zoomPercent]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!note) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showImportMenu) {
          setShowImportMenu(false);
          return;
        }
        if (isFullscreen) {
          setIsFullscreen(false);
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          }
          return;
        }
        handleClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
          e.preventDefault();
          handleUndo();
        }
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [note, isFullscreen, showImportMenu, handleClose, handleUndo, handleRedo]);

  const stopInertia = useCallback(() => {
    if (inertiaRafRef.current !== null) {
      window.cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
  }, []);
  stylusSessionRef.current.stopInertia = stopInertia;

  // GPU 2-Finger Pinch-to-Zoom + Ctrl/Trackpad Wheel Zoom
  useEffect(() => {
    if (!note) return;
    const viewport = scrollViewportRef.current;
    if (!viewport) return;

    const schedulePinchFrame = () => {
      const pinch = pinchRef.current;
      if (!pinch || pinch.rafId !== null) return;
      pinch.rafId = window.requestAnimationFrame(() => {
        const activePinch = pinchRef.current;
        if (!activePinch) return;
        activePinch.rafId = null;
        const pending = activePinch.pendingTransform;
        const zoomLayer = zoomLayerRef.current;
        if (!pending || !zoomLayer) return;
        zoomLayer.style.willChange = 'transform';
        zoomLayer.style.transform = `translate3d(${pending.tx}px, ${pending.ty}px, 0) scale(${pending.relScale})`;
        if (zoomReadoutRef.current) {
          zoomReadoutRef.current.textContent = `${pending.targetZoom}%`;
        }
      });
    };

    const commitPinch = () => {
      const pinch = pinchRef.current;
      if (!pinch) return;
      if (pinch.rafId !== null) window.cancelAnimationFrame(pinch.rafId);
      pinchRef.current = null;
      stylusSessionRef.current.isTwoFingerGesture = false;

      const finalZoom = pinch.lastTargetZoom;
      if (finalZoom !== pinch.committedZoom) {
        pendingCommitRef.current = {
          anchorInStreamX: pinch.anchorInStreamX,
          anchorContentY: pinch.anchorContentY,
          committedZoom: pinch.committedZoom,
          targetZoom: finalZoom,
          midX: pinch.lastMidX,
          midY: pinch.lastMidY,
        };
        setZoomPercent(finalZoom);
      } else {
        stylusSessionRef.current.isLiveZooming = false;
        if (zoomLayerRef.current) {
          zoomLayerRef.current.style.transform = '';
          zoomLayerRef.current.style.willChange = '';
        }
        if (zoomReadoutRef.current) {
          zoomReadoutRef.current.textContent = `${finalZoom}%`;
        }
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      const hasStylus = Array.from(e.touches).some(
        (t) => (t as Touch & { touchType?: string }).touchType === 'stylus'
      );
      if (hasStylus || stylusSessionRef.current.activePenPointerId !== null) return;
      if (e.touches.length === 2) {
        e.preventDefault();
        stopInertia();
        panStateRef.current.active = false;
        panStateRef.current.dragging = false;
        stylusSessionRef.current.isTwoFingerGesture = true;
        stylusSessionRef.current.cancelActiveTouchStroke?.();

        const p1 = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        const p2 = { x: e.touches[1].clientX, y: e.touches[1].clientY };
        const dist = getTouchDistance(p1, p2);
        const mid = getTouchMidpoint(p1, p2);
        const rect = viewport.getBoundingClientRect();
        const midX = mid.x - rect.left;
        const midY = mid.y - rect.top;
        const committed = zoomPercentRef.current;
        const streamLeft = streamRef.current?.offsetLeft ?? 0;
        const anchorContentX = viewport.scrollLeft + midX;
        const anchorContentY = viewport.scrollTop + midY;

        stylusSessionRef.current.isLiveZooming = true;
        pinchRef.current = {
          active: true,
          startDist: dist,
          startZoom: committed,
          committedZoom: committed,
          anchorContentX,
          anchorContentY,
          anchorInStreamX: anchorContentX - streamLeft,
          scrollLeft0: viewport.scrollLeft,
          scrollTop0: viewport.scrollTop,
          lastMidX: midX,
          lastMidY: midY,
          lastTargetZoom: committed,
          rafId: null,
          pendingTransform: null,
        };
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const pinch = pinchRef.current;
      if (!pinch?.active || e.touches.length < 2) return;
      e.preventDefault();

      const p1 = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      const p2 = { x: e.touches[1].clientX, y: e.touches[1].clientY };
      const currDist = getTouchDistance(p1, p2);
      const currMid = getTouchMidpoint(p1, p2);
      const rect = viewport.getBoundingClientRect();
      const midX = currMid.x - rect.left;
      const midY = currMid.y - rect.top;

      const tf = computePinchTransform({
        startDist: pinch.startDist,
        currentDist: currDist,
        startZoomPercent: pinch.startZoom,
        committedZoomPercent: pinch.committedZoom,
        anchorContentX: pinch.anchorContentX,
        anchorContentY: pinch.anchorContentY,
        scrollLeft0: pinch.scrollLeft0,
        scrollTop0: pinch.scrollTop0,
        currentMidX: midX,
        currentMidY: midY,
      });

      pinch.lastMidX = midX;
      pinch.lastMidY = midY;
      pinch.lastTargetZoom = tf.targetZoomPercent;
      pinch.pendingTransform = {
        tx: tf.tx,
        ty: tf.ty,
        relScale: tf.relScale,
        targetZoom: tf.targetZoomPercent,
      };
      schedulePinchFrame();
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        if (pinchRef.current?.active) commitPinch();
        stylusSessionRef.current.isTwoFingerGesture = false;
      }
    };

    const commitWheelZoom = () => {
      const ws = wheelZoomStateRef.current;
      if (!ws?.active) return;
      wheelZoomStateRef.current = null;
      if (ws.liveZoom !== ws.committedZoom) {
        pendingCommitRef.current = {
          anchorInStreamX: ws.anchorInStreamX,
          anchorContentY: ws.anchorContentY,
          committedZoom: ws.committedZoom,
          targetZoom: ws.liveZoom,
          midX: ws.cursorX,
          midY: ws.cursorY,
        };
        setZoomPercent(ws.liveZoom);
      } else {
        stylusSessionRef.current.isLiveZooming = false;
        if (zoomLayerRef.current) {
          zoomLayerRef.current.style.transform = '';
          zoomLayerRef.current.style.willChange = '';
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      stopInertia();
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();

      const rect = viewport.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      if (!wheelZoomStateRef.current?.active) {
        const committed = zoomPercentRef.current;
        const streamLeft = streamRef.current?.offsetLeft ?? 0;
        const anchorContentX = viewport.scrollLeft + cursorX;
        const anchorContentY = viewport.scrollTop + cursorY;
        wheelZoomStateRef.current = {
          active: true,
          committedZoom: committed,
          liveZoom: committed,
          anchorContentX,
          anchorContentY,
          anchorInStreamX: anchorContentX - streamLeft,
          scrollLeft0: viewport.scrollLeft,
          scrollTop0: viewport.scrollTop,
          cursorX,
          cursorY,
        };
        stylusSessionRef.current.isLiveZooming = true;
      }

      const ws = wheelZoomStateRef.current;
      const step = Math.abs(e.deltaY) < 40 ? -e.deltaY * 1.1 : e.deltaY < 0 ? 12 : -12;
      ws.liveZoom = clampZoomPercent(ws.liveZoom + step, MIN_WORKSHEET_ZOOM, MAX_WORKSHEET_ZOOM);
      ws.cursorX = cursorX;
      ws.cursorY = cursorY;

      const relScale = ws.liveZoom / Math.max(MIN_WORKSHEET_ZOOM, ws.committedZoom);
      const tx = ws.scrollLeft0 + cursorX - ws.anchorContentX * relScale;
      const ty = ws.scrollTop0 + cursorY - ws.anchorContentY * relScale;

      if (zoomLayerRef.current) {
        zoomLayerRef.current.style.willChange = 'transform';
        zoomLayerRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${relScale})`;
      }
      if (zoomReadoutRef.current) {
        zoomReadoutRef.current.textContent = `${ws.liveZoom}%`;
      }

      if (wheelCommitTimerRef.current !== null) window.clearTimeout(wheelCommitTimerRef.current);
      wheelCommitTimerRef.current = window.setTimeout(commitWheelZoom, 120);
    };

    viewport.addEventListener('touchstart', handleTouchStart, { passive: false });
    viewport.addEventListener('touchmove', handleTouchMove, { passive: false });
    viewport.addEventListener('touchend', handleTouchEnd);
    viewport.addEventListener('touchcancel', handleTouchEnd);
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      if (wheelCommitTimerRef.current !== null) window.clearTimeout(wheelCommitTimerRef.current);
      viewport.removeEventListener('touchstart', handleTouchStart);
      viewport.removeEventListener('touchmove', handleTouchMove);
      viewport.removeEventListener('touchend', handleTouchEnd);
      viewport.removeEventListener('touchcancel', handleTouchEnd);
      viewport.removeEventListener('wheel', handleWheel);
    };
  }, [note, stopInertia]);

  // Visible page tracking
  useEffect(() => {
    if (!note || typeof IntersectionObserver === 'undefined') return;
    const viewport = scrollViewportRef.current;
    if (!viewport) return;

    const obs = new IntersectionObserver(
      (entries) => {
        let bestPage = visiblePageNum;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const pAttr = Number((entry.target as HTMLElement).dataset.pageNumber);
            if (pAttr >= 1) {
              bestRatio = entry.intersectionRatio;
              bestPage = pAttr;
            }
          }
        }
        if (bestRatio > 0) setVisiblePageNum(bestPage);
      },
      { root: viewport, threshold: [0.15, 0.45, 0.7] }
    );

    Object.values(pageRefs.current).forEach((el) => {
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [note, pages.length, visiblePageNum]);

  if (!note) return null;

  const subjectMeta = SUBJECT_MAP[note.subject];
  const activePageObj =
    pages.find((p) => p.pageNumber === visiblePageNum) || pages[0];

  const registerPageRef = (pageNumber: number, el: HTMLDivElement | null) => {
    pageRefs.current[pageNumber] = el;
  };

  const registerCanvasRef = (pageNumber: number, el: HTMLCanvasElement | null) => {
    canvasRefs.current[pageNumber] = el;
  };

  const captureCurrentPageDataUrl = (): string | null => {
    const targetNum = visiblePageNum || 1;
    const canvas = canvasRefs.current[targetNum];
    if (!canvas) return null;
    try {
      const page = pages.find((p) => p.pageNumber === targetNum);
      const outCanvas = document.createElement('canvas');
      outCanvas.width = 768;
      outCanvas.height = Math.round(768 / Math.max(0.6, page?.aspectRatio || 1.414));
      const ctx = outCanvas.getContext('2d');
      if (!ctx) return canvas.toDataURL('image/jpeg', 0.72);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      ctx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);
      return outCanvas.toDataURL('image/jpeg', 0.72);
    } catch {
      return null;
    }
  };

  const applyButtonZoom = (nextZoom: number) => {
    const vp = scrollViewportRef.current;
    const stream = streamRef.current;
    const clamped = clampZoomPercent(nextZoom, MIN_WORKSHEET_ZOOM, MAX_WORKSHEET_ZOOM);
    if (vp && stream) {
      const midX = vp.clientWidth / 2;
      const midY = vp.clientHeight / 2;
      pendingCommitRef.current = {
        anchorInStreamX: vp.scrollLeft + midX - stream.offsetLeft,
        anchorContentY: vp.scrollTop + midY,
        committedZoom: zoomPercent,
        targetZoom: clamped,
        midX,
        midY,
      };
    }
    setZoomPercent(clamped);
  };

  const stepZoom = (dir: 1 | -1) => {
    if (dir === 1) {
      const next = ZOOM_STEP_BUTTONS.find((z) => z > zoomPercent) ?? MAX_WORKSHEET_ZOOM;
      applyButtonZoom(next);
    } else {
      const prev =
        [...ZOOM_STEP_BUTTONS].reverse().find((z) => z < zoomPercent) ?? MIN_WORKSHEET_ZOOM;
      applyButtonZoom(prev);
    }
  };

  const toggleFullscreen = async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    try {
      if (next && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback CSS inset-0 fullscreen still active
    }
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') activeTouchPointerIdsRef.current.add(e.pointerId);
    if (e.pointerType === 'pen') {
      stylusSessionRef.current.lastPenActivityMs = performance.now();
      if (activeToolRef.current !== 'pan') return;
    }
    if (
      e.pointerType === 'touch' &&
      (activeTouchPointerIdsRef.current.size >= 2 || stylusSessionRef.current.isTwoFingerGesture)
    ) {
      panStateRef.current.active = false;
      panStateRef.current.dragging = false;
      return;
    }
    if (e.pointerType === 'touch' && !stylusOnlyModeRef.current && activeToolRef.current !== 'pan') {
      return;
    }
    if (e.pointerType === 'mouse' && activeToolRef.current !== 'pan' && e.button !== 1) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select')) return;

    const vp = scrollViewportRef.current;
    if (!vp) return;
    stopInertia();
    const now = performance.now();
    panStateRef.current = {
      pointerId: e.pointerId,
      active: true,
      dragging: false,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startTimeMs: now,
      lastTimeMs: now,
      moveCount: 0,
      startScrollLeft: vp.scrollLeft,
      startScrollTop: vp.scrollTop,
      vx: 0,
      vy: 0,
    };
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = panStateRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    if (stylusSessionRef.current.isTwoFingerGesture || activeTouchPointerIdsRef.current.size >= 2) {
      p.active = false;
      p.dragging = false;
      return;
    }
    const vp = scrollViewportRef.current;
    if (!vp) return;
    const totalDist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
    if (!p.dragging && totalDist < 4) return;
    p.dragging = true;
    p.moveCount += 1;

    const now = performance.now();
    const dt = Math.max(1, now - p.lastTimeMs);
    const dxStep = e.clientX - p.lastX;
    const dyStep = e.clientY - p.lastY;
    const instVx = dxStep / dt;
    const instVy = dyStep / dt;
    p.vx = p.vx * 0.45 + instVx * 0.55;
    p.vy = p.vy * 0.45 + instVy * 0.55;
    p.lastX = e.clientX;
    p.lastY = e.clientY;
    p.lastTimeMs = now;

    vp.scrollLeft = Math.max(0, p.startScrollLeft - (e.clientX - p.startX));
    vp.scrollTop = Math.max(0, p.startScrollTop - (e.clientY - p.startY));
  };

  const handleViewportPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') activeTouchPointerIdsRef.current.delete(e.pointerId);
    const p = panStateRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    const wasDragging = p.dragging;
    const initVx = p.vx;
    const initVy = p.vy;
    const sinceLastMove = performance.now() - p.lastTimeMs;
    p.active = false;
    p.dragging = false;
    p.pointerId = null;

    if (!wasDragging || sinceLastMove > 80 || Math.hypot(initVx, initVy) < 0.14) return;

    let vx = initVx;
    let vy = initVy;
    let prevT = performance.now();
    const glide = (t: number) => {
      const vp = scrollViewportRef.current;
      if (!vp) {
        inertiaRafRef.current = null;
        return;
      }
      const dt = Math.min(32, Math.max(1, t - prevT));
      prevT = t;
      vp.scrollLeft = Math.max(0, vp.scrollLeft - vx * dt);
      vp.scrollTop = Math.max(0, vp.scrollTop - vy * dt);
      const damp = Math.pow(0.925, dt / 16.67);
      vx *= damp;
      vy *= damp;
      if (Math.hypot(vx, vy) > 0.08) {
        inertiaRafRef.current = window.requestAnimationFrame(glide);
      } else {
        inertiaRafRef.current = null;
      }
    };
    inertiaRafRef.current = window.requestAnimationFrame(glide);
  };

  const handleAddPage = (template: MitschriftTemplate = activePageObj?.template || 'lined') => {
    if (readOnly) return;
    setPages((prev) => {
      pushHistorySnapshot(prev);
      const nextNum = prev.length + 1;
      const added = createBlankMitschriftPage(nextNum, template);
      setSaveState('dirty');
      setTimeout(() => {
        pageRefs.current[nextNum]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return [...prev, added];
    });
  };

  const handleDeletePage = (pageNumber: number) => {
    if (readOnly || pages.length <= 1) return;
    setPages((prev) => {
      pushHistorySnapshot(prev);
      const filtered = prev
        .filter((p) => p.pageNumber !== pageNumber)
        .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
      setSaveState('dirty');
      return filtered;
    });
  };

  const handleTemplateChange = (template: MitschriftTemplate) => {
    if (readOnly) return;
    handleChangePage(visiblePageNum || 1, (prev) => ({
      ...prev,
      template,
    }));
  };

  const handleInsertImageOnPage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowImportMenu(false);
    if (!file || readOnly) return;
    setImportError(null);
    setImportProgress('Bild wird komprimiert...');
    try {
      const dataUrl = await compressImageFile(file);
      const targetNum = lastInteractedPageNum || visiblePageNum || 1;
      handleChangePage(targetNum, (prev) => ({
        ...prev,
        images: [
          ...prev.images.slice(0, 5),
          {
            id: `img-${Date.now()}`,
            x: 0.14 + (prev.images.length % 3) * 0.06,
            y: 0.16 + (prev.images.length % 3) * 0.06,
            w: 0.56,
            h: 0.4,
            dataUrl,
          },
        ],
      }));
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Bild konnte nicht eingefügt werden.');
    } finally {
      setImportProgress(null);
    }
  };

  const handleImportImageAsPage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowImportMenu(false);
    if (!file || readOnly) return;
    setImportError(null);
    setImportProgress('Bildseite wird erstellt...');
    try {
      const dataUrl = await compressImageFile(file);
      setPages((prev) => {
        pushHistorySnapshot(prev);
        const nextNum = prev.length + 1;
        const page = createBlankMitschriftPage(
          nextNum,
          'blank',
          file.name.replace(/\.[^.]+$/, '').slice(0, 60) || `Bild ${nextNum}`,
          1.414,
          dataUrl
        );
        setSaveState('dirty');
        setTimeout(() => {
          pageRefs.current[nextNum]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
        return [...prev, page];
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Bild konnte nicht importiert werden.');
    } finally {
      setImportProgress(null);
    }
  };

  const handleImportPptx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowImportMenu(false);
    if (!file || readOnly) return;
    setImportError(null);
    setImportProgress('PowerPoint wird eingelesen...');
    try {
      const buf = await file.arrayBuffer();
      const deck = await parsePptxPresentation(buf);
      if (deck.slides.length === 0) {
        throw new Error('Keine Folien in dieser PowerPoint-Datei gefunden.');
      }
      const rendered = await renderParsedPptxSlidesToDataUrls(deck, (cur, tot) => {
        setImportProgress(`Folie ${cur} / ${tot} wird gerendert...`);
      });

      setPages((prev) => {
        pushHistorySnapshot(prev);
        // Replace single empty starter page cleanly if nothing was written on it yet
        const first = prev[0];
        const canReplaceEmptyFirst =
          prev.length === 1 &&
          !first.backgroundDataUrl &&
          first.strokes.length === 0 &&
          first.textBoxes.length === 0 &&
          first.images.length === 0;
        const basePages = canReplaceEmptyFirst ? [] : prev;
        const startNum = basePages.length + 1;

        const slidePages: MitschriftPage[] = rendered.map((slide, idx) =>
          createBlankMitschriftPage(
            startNum + idx,
            'blank',
            slide.title || `Folie ${slide.slideNumber}`,
            slide.aspectRatio,
            slide.backgroundDataUrl
          )
        );
        setSaveState('dirty');
        if (!title.trim() || title === 'Neue Mitschrift') {
          setTitle(file.name.replace(/\.pptx$/i, '').slice(0, 80) || 'PowerPoint Mitschrift');
        }
        return [...basePages, ...slidePages];
      });
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'PowerPoint (.pptx) konnte nicht importiert werden.'
      );
    } finally {
      setImportProgress(null);
    }
  };

  const streamWidthPx = Math.round(baseStreamWidthPx * (zoomPercent / 100));
  const canUndo = undoStackRef.current.length > 0 && historyTick >= 0;
  const canRedo = redoStackRef.current.length > 0 && historyTick >= 0;

  return (
    <div
      ref={rootRef}
      data-fullscreen={isFullscreen ? 'true' : 'false'}
      data-stylus-only={stylusOnlyMode ? 'true' : 'false'}
      className="fixed inset-0 z-50 bg-[#eef3f2] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Mitschrift: ${title}`}
    >
      {/* Hidden File Inputs for Imports */}
      <input
        ref={imageLayerInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleInsertImageOnPage}
      />
      <input
        ref={imagePageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleImportImageAsPage}
      />
      <input
        ref={pptxInputRef}
        type="file"
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        className="hidden"
        onChange={handleImportPptx}
      />

      {/* Top Bar */}
      <header className="shrink-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div
          className={`${
            isFullscreen ? 'max-w-none px-2.5 sm:px-5' : 'max-w-7xl mx-auto px-2.5 sm:px-5'
          } h-13 sm:h-14 flex items-center justify-between gap-2`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {!isFullscreen && (
              <button
                type="button"
                onClick={handleClose}
                aria-label="Zurück zum Fach"
                className="inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] sm:px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#0b2545] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Zurück</span>
              </button>
            )}

            <span
              className={`hidden md:inline-block px-2.5 py-0.5 rounded-lg text-[11px] font-bold shrink-0 ${
                subjectMeta?.tagClass || 'bg-slate-100 text-slate-700'
              }`}
            >
              {subjectMeta?.label || note.subject}
            </span>

            {readOnly ? (
              <div className="min-w-0 flex items-center gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#0b2545] truncate">
                  {title}
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-bold shrink-0">
                  Von {note.ownerName}
                </span>
              </div>
            ) : (
              <input
                type="text"
                aria-label="Titel der Mitschrift"
                value={title}
                maxLength={100}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setSaveState('dirty');
                }}
                className="min-w-0 flex-1 max-w-[260px] px-2.5 py-1 rounded-lg border border-transparent hover:border-slate-200 focus:border-[#0d9488] focus:bg-white bg-slate-50/70 font-display text-sm sm:text-base font-bold text-[#0b2545] focus:outline-none truncate"
              />
            )}

            <span
              data-testid="mitschrift-page-indicator"
              className="font-mono text-xs font-bold text-[#0d9488] tabular-nums shrink-0"
            >
              S. {visiblePageNum}/{pages.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!readOnly && (
              <>
                {/* Template Selector (compact on desktop, hidden on extra small in favor of second row or dropdown) */}
                <div className="hidden lg:inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  {TEMPLATES.map((tpl) => {
                    const active = (activePageObj?.template || 'lined') === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleTemplateChange(tpl.id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-white text-[#0b2545] shadow-2xs'
                            : 'text-slate-500 hover:text-[#0b2545]'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    );
                  })}
                </div>

                {/* Add Page Button */}
                <button
                  type="button"
                  onClick={() => handleAddPage()}
                  title="Neue Seite hinzufügen"
                  className="inline-flex items-center gap-1 px-2.5 min-h-[38px] rounded-xl border border-slate-200 bg-white hover:border-[#0d9488] text-xs font-bold text-[#0b2545] cursor-pointer whitespace-nowrap"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-[#0d9488]" />
                  <span className="hidden sm:inline">+ Seite</span>
                </button>

                {/* Import Menu (Images & PPTX) */}
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Bild oder PowerPoint importieren"
                    title="Bild oder PowerPoint importieren"
                    aria-expanded={showImportMenu}
                    onClick={() => setShowImportMenu((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] rounded-xl border border-slate-200 bg-white hover:border-[#0d9488] text-xs font-bold text-[#0b2545] cursor-pointer whitespace-nowrap"
                  >
                    <FileUp className="w-3.5 h-3.5 text-[#0d9488]" />
                    <span className="hidden sm:inline">Import</span>
                  </button>

                  {showImportMenu && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1.5 w-60 rounded-2xl bg-white border border-slate-200 shadow-xl p-1.5 z-50 space-y-1"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => imageLayerInputRef.current?.click()}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-left text-xs font-bold text-[#0b2545] cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4 text-[#0d9488] shrink-0" />
                        <span>Bild auf Seite einfügen</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => imagePageInputRef.current?.click()}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-left text-xs font-bold text-[#0b2545] cursor-pointer"
                      >
                        <LayoutGrid className="w-4 h-4 text-[#0d9488] shrink-0" />
                        <span>Bild als neue Seite</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => pptxInputRef.current?.click()}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-left text-xs font-bold text-[#0b2545] cursor-pointer"
                      >
                        <Presentation className="w-4 h-4 text-[#0d9488] shrink-0" />
                        <span>PowerPoint (.pptx) importieren</span>
                      </button>
                      <div className="border-t border-slate-100 pt-1.5 px-2 pb-1 lg:hidden">
                        <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Papiervorlage
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {TEMPLATES.map((tpl) => {
                            const active = (activePageObj?.template || 'lined') === tpl.id;
                            return (
                              <button
                                key={`m-${tpl.id}`}
                                type="button"
                                onClick={() => {
                                  handleTemplateChange(tpl.id);
                                  setShowImportMenu(false);
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                  active
                                    ? 'bg-[#0b2545] text-white border-[#0b2545]'
                                    : 'bg-slate-50 text-[#0b2545] border-slate-200'
                                }`}
                              >
                                {tpl.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Manual Save & Cloud Sync Indicator */}
                <button
                  type="button"
                  onClick={() => void performSave()}
                  disabled={saveState === 'saving'}
                  title="Mitschrift speichern"
                  className={`inline-flex items-center gap-1.5 px-2.5 min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                    saveState === 'saved'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-[#0b2545] bg-[#0b2545] text-white'
                  }`}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">
                    {saveState === 'saving'
                      ? 'Speichert...'
                      : saveState === 'saved'
                      ? 'Gespeichert'
                      : saveState === 'local_only'
                      ? 'Lokal gesichert'
                      : 'Speichern'}
                  </span>
                </button>
              </>
            )}

            {/* Direct Floating AI Assistant Button in Mitschrift Header */}
            <button
              type="button"
              data-testid="mitschrift-assistant-btn"
              onClick={() => onOpenAssistant(captureCurrentPageDataUrl)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] rounded-xl bg-gradient-to-r from-[#0b2545] to-[#0d9488] text-white text-xs font-bold shadow-xs hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden sm:inline">KI-Assistent</span>
            </button>

            <button
              type="button"
              aria-pressed={isFullscreen}
              aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild öffnen'}
              onClick={toggleFullscreen}
              className={`inline-flex items-center gap-1.5 px-2.5 min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                isFullscreen
                  ? 'bg-[#0b2545] text-white border-[#0b2545]'
                  : 'bg-white text-[#0b2545] border-slate-200 hover:border-[#0d9488]'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-[#0d9488]" />
              )}
            </button>

            {!isFullscreen && (
              <button
                type="button"
                onClick={handleClose}
                aria-label="Mitschrift schließen"
                className="hidden sm:flex w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 items-center justify-center text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {(importProgress || importError) && (
        <div
          className={`px-4 py-2 text-xs font-bold flex items-center justify-between gap-2 ${
            importError
              ? 'bg-red-50 text-red-800 border-b border-red-200'
              : 'bg-emerald-50 text-emerald-900 border-b border-emerald-200'
          }`}
        >
          <span>{importError || importProgress}</span>
          {importError && (
            <button
              type="button"
              onClick={() => setImportError(null)}
              className="p-1 rounded hover:bg-red-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Main Viewport + Sticky Right Pen Rail (same structure as PDF WorksheetAnnotator) */}
      <main
        className={`flex-1 min-h-0 flex items-stretch gap-1.5 sm:gap-4 ${
          isFullscreen ? 'max-w-none px-1.5 sm:px-4' : 'max-w-7xl w-full mx-auto px-1.5 sm:px-5'
        } pt-2 sm:pt-4 pb-2`}
      >
        <div
          ref={scrollViewportRef}
          data-testid="mitschrift-scroll-viewport"
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerEnd}
          onPointerCancel={handleViewportPointerEnd}
          style={{ touchAction: 'none' }}
          className="flex-1 min-w-0 min-h-0 overflow-auto overscroll-contain rounded-2xl pr-1 pb-12"
        >
          <div
            ref={zoomLayerRef}
            data-testid="mitschrift-zoom-layer"
            style={{ transformOrigin: '0 0' }}
            className="min-w-full w-fit"
          >
            <div
              ref={streamRef}
              style={{ width: `${streamWidthPx}px` }}
              className="space-y-6 sm:space-y-8 mx-auto"
            >
              {pages.map((page) => (
                <MitschriftCanvasPage
                  key={`${note.id}-p${page.pageNumber}`}
                  page={page}
                  totalPages={pages.length}
                  readOnly={readOnly}
                  activeTool={activeTool}
                  eraserMode={eraserMode}
                  eraserRadius={eraserRadius}
                  penColor={penColor}
                  highlighterColor={highlighterColor}
                  penWidthRatio={penWidthRatio}
                  stylusOnlyMode={stylusOnlyMode}
                  zoomPercent={zoomPercent}
                  stylusSessionRef={stylusSessionRef}
                  onPageInteract={setLastInteractedPageNum}
                  onChangePage={handleChangePage}
                  onDeletePage={handleDeletePage}
                  registerPageRef={registerPageRef}
                  registerCanvasRef={registerCanvasRef}
                />
              ))}

              {!readOnly && (
                <div className="flex justify-center pt-1 pb-4">
                  <button
                    type="button"
                    onClick={() => handleAddPage()}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-2xl border-2 border-dashed border-slate-300 bg-white/80 hover:border-[#0d9488] hover:bg-white text-xs sm:text-sm font-bold text-[#0b2545] cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4 text-[#0d9488]" />
                    <span>Weitere Seite hinzufügen</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Right Side Tool Rail (Compact 2-Column Dock so all tools stay visible without clipping) */}
        <aside
          aria-label="Stifte und Werkzeuge"
          data-testid="mitschrift-side-rail"
          className="shrink-0 self-start z-20 w-[68px] sm:w-[78px] bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-md p-1.5 flex flex-col items-center gap-1.5 max-h-full overflow-y-auto no-scrollbar"
        >
          {!readOnly && (
            <>
              {/* Active Nib / Eraser Preview Badge */}
              <div
                aria-hidden="true"
                title={
                  activeTool === 'eraser'
                    ? 'Aktive Radierergröße'
                    : activeTool === 'highlighter'
                    ? 'Aktive Markerfarbe'
                    : 'Aktive Stiftspitze'
                }
                className="w-full h-6 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0"
              >
                {activeTool === 'eraser' ? (
                  <span
                    style={{
                      width: `${Math.round(Math.min(18, Math.max(8, eraserRadius * 480)))}px`,
                      height: `${Math.round(Math.min(18, Math.max(8, eraserRadius * 480)))}px`,
                    }}
                    className={`rounded-full bg-rose-500/15 border border-rose-500 block ${
                      eraserMode === 'stroke' ? 'border-dashed' : ''
                    }`}
                  />
                ) : activeTool === 'highlighter' ? (
                  <span
                    style={{ backgroundColor: highlighterColor }}
                    className="w-6 h-2.5 rounded-sm opacity-60 block"
                  />
                ) : (
                  <span
                    style={{
                      backgroundColor: penColor,
                      width: `${Math.round(Math.min(14, Math.max(4, penWidthRatio * 2400)))}px`,
                      height: `${Math.round(Math.min(14, Math.max(4, penWidthRatio * 2400)))}px`,
                    }}
                    className="rounded-full block shadow-2xs"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-1 w-full">
                {(
                  [
                    { id: 'pen', label: 'Stift', icon: Pen },
                    { id: 'highlighter', label: 'Marker', icon: Highlighter },
                    { id: 'line', label: 'Linie (Shift = gerade)', icon: Minus },
                    { id: 'arrow', label: 'Pfeil (Shift = gerade)', icon: ArrowRight },
                    { id: 'rect', label: 'Rechteck (Shift = Quadrat)', icon: Square },
                    { id: 'circle', label: 'Kreis (Shift = 1:1)', icon: Circle },
                    { id: 'eraser', label: 'Radierer', icon: Eraser },
                    { id: 'text', label: 'Text-Notiz', icon: Type },
                  ] as const
                ).map((tool) => {
                  const Icon = tool.icon;
                  const active = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      aria-label={tool.label}
                      title={tool.label}
                      aria-pressed={active}
                      onClick={() => setActiveTool(tool.id)}
                      className={`w-full h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0d9488] text-white shadow-xs'
                          : 'bg-slate-50 text-[#0b2545] hover:bg-emerald-50 hover:text-[#0d9488]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label="Hand / Scrollen"
                  title="Hand / Scrollen"
                  aria-pressed={activeTool === 'pan'}
                  onClick={() => setActiveTool('pan')}
                  className={`col-span-2 w-full h-7 rounded-lg flex items-center justify-center gap-1 text-[10px] font-bold transition-colors cursor-pointer ${
                    activeTool === 'pan'
                      ? 'bg-[#0d9488] text-white shadow-xs'
                      : 'bg-slate-50 text-[#0b2545] hover:bg-emerald-50 hover:text-[#0d9488]'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>Hand</span>
                </button>
              </div>

              <div className="w-full h-px bg-slate-200 shrink-0" />

              {/* Color Swatches + Custom Color Picker */}
              <div className="grid grid-cols-2 gap-1 justify-items-center w-full" role="group" aria-label="Farbe">
                {(activeTool === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS).map((c) => {
                  const selected =
                    activeTool === 'highlighter'
                      ? highlighterColor === c.hex
                      : penColor === c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={`Farbe ${c.label}`}
                      title={c.label}
                      onClick={() =>
                        activeTool === 'highlighter'
                          ? setHighlighterColor(c.hex)
                          : setPenColor(c.hex)
                      }
                      className={`w-6 h-6 sm:w-6.5 sm:h-6.5 rounded-full flex items-center justify-center border-2 transition-transform cursor-pointer ${
                        selected
                          ? 'border-[#0b2545] scale-110 shadow-xs'
                          : 'border-slate-200 hover:scale-105'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: c.hex }}
                        className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full block"
                      />
                    </button>
                  );
                })}
                <label
                  title="Eigene Farbe wählen"
                  className="w-6 h-6 sm:w-6.5 sm:h-6.5 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center cursor-pointer overflow-hidden hover:border-[#0d9488]"
                >
                  <input
                    type="color"
                    aria-label="Eigene Stiftfarbe wählen"
                    value={activeTool === 'highlighter' ? highlighterColor : penColor}
                    onChange={(e) =>
                      activeTool === 'highlighter'
                        ? setHighlighterColor(e.target.value)
                        : setPenColor(e.target.value)
                    }
                    className="w-7 h-7 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              </div>

              {/* Spot vs. Whole-Stroke Eraser Controls */}
              {activeTool === 'eraser' && (
                <>
                  <div className="w-full h-px bg-slate-200 shrink-0" />
                  <button
                    type="button"
                    aria-label={
                      eraserMode === 'spot'
                        ? 'Stellen-Radierer aktiv'
                        : 'Strich-Radierer aktiv'
                    }
                    title={
                      eraserMode === 'spot'
                        ? 'Stellen-Radierer (nur berührte Stelle löschen)'
                        : 'Strich-Radierer (ganzen Strich löschen)'
                    }
                    onClick={() =>
                      setEraserMode((m) => (m === 'spot' ? 'stroke' : 'spot'))
                    }
                    className="w-full py-1 rounded-lg flex items-center justify-center text-[10px] font-extrabold cursor-pointer shrink-0 border bg-rose-50 text-rose-800 border-rose-200 hover:border-rose-400"
                  >
                    <span>{eraserMode === 'spot' ? 'Stelle' : 'Strich'}</span>
                  </button>
                  <div className="grid grid-cols-3 gap-0.5 w-full" aria-label="Radiergummi-Größe">
                    {ERASER_RADII.map((er) => (
                      <button
                        key={er.id}
                        type="button"
                        onClick={() => setEraserRadius(er.radius)}
                        title={`Radierer: ${er.label}`}
                        className={`h-6 rounded-md text-[9px] font-bold cursor-pointer ${
                          eraserRadius === er.radius
                            ? 'bg-[#0b2545] text-white'
                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {er.label.slice(0, 1)}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Stroke Widths */}
              {(activeTool === 'pen' ||
                activeTool === 'line' ||
                activeTool === 'arrow' ||
                activeTool === 'rect' ||
                activeTool === 'circle') && (
                <>
                  <div className="w-full h-px bg-slate-200 shrink-0" />
                  <div className="grid grid-cols-2 gap-1 w-full" role="group" aria-label="Strichstärke">
                    {PEN_WIDTHS.map((w) => {
                      const active = penWidthRatio === w.ratio;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          aria-label={`Strichstärke ${w.label}`}
                          title={`Strich: ${w.label}`}
                          onClick={() => setPenWidthRatio(w.ratio)}
                          className={`w-full h-6.5 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0b2545] text-white'
                              : 'bg-slate-50 text-[#0b2545] hover:bg-slate-100'
                          }`}
                        >
                          <span className={`${w.dotSizeClass} rounded-full bg-current block`} />
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="w-full h-px bg-slate-200 shrink-0" />

              {/* Stylus vs. Finger Mode */}
              <button
                type="button"
                aria-pressed={stylusOnlyMode}
                title={
                  stylusOnlyMode
                    ? 'Stift schreibt · Finger verschiebt & zoomt'
                    : 'Finger & Stift malen'
                }
                onClick={() => setStylusOnlyMode((v) => !v)}
                className={`w-full py-1 rounded-lg flex items-center justify-center gap-1 text-[10px] font-extrabold cursor-pointer shrink-0 border ${
                  stylusOnlyMode
                    ? 'bg-[#0b2545] text-emerald-300 border-[#0b2545]'
                    : 'bg-amber-50 text-amber-800 border-amber-300'
                }`}
              >
                <Pen className="w-3 h-3" />
                <span>{stylusOnlyMode ? 'Stift' : 'Finger'}</span>
              </button>

              <div className="grid grid-cols-2 gap-1 w-full">
                <button
                  type="button"
                  aria-label="Rückgängig"
                  title="Rückgängig (Strg+Z)"
                  disabled={!canUndo}
                  onClick={handleUndo}
                  className="w-full h-7 rounded-lg flex items-center justify-center bg-slate-50 text-[#0b2545] hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Wiederholen"
                  title="Wiederholen (Strg+Y)"
                  disabled={!canRedo}
                  onClick={handleRedo}
                  className="w-full h-7 rounded-lg flex items-center justify-center bg-slate-50 text-[#0b2545] hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {/* Zoom Controls */}
          <div className="grid grid-cols-2 gap-1 w-full">
            <button
              type="button"
              aria-label="Hineinzoomen"
              title={`Zoom (${zoomPercent}%)`}
              onClick={() => stepZoom(1)}
              disabled={zoomPercent >= MAX_WORKSHEET_ZOOM}
              className="w-full h-7 rounded-lg flex items-center justify-center bg-slate-50 text-[#0b2545] hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Herauszoomen"
              title="Herauszoomen"
              onClick={() => stepZoom(-1)}
              disabled={zoomPercent <= MIN_WORKSHEET_ZOOM}
              className="w-full h-7 rounded-lg flex items-center justify-center bg-slate-50 text-[#0b2545] hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-1 w-full px-0.5">
            <button
              type="button"
              title="Zoom zurücksetzen"
              aria-label="Zoom zurücksetzen"
              onClick={() => applyButtonZoom(MIN_WORKSHEET_ZOOM)}
              className="text-[10px] font-mono font-bold text-slate-600 tabular-nums hover:text-[#0d9488] cursor-pointer"
            >
              <span ref={zoomReadoutRef} data-testid="mitschrift-zoom-readout">
                {zoomPercent}%
              </span>
            </button>
            {!readOnly && (
              <button
                type="button"
                aria-label="Papiermuster wechseln"
                title="Papiervorlage wechseln"
                onClick={() => {
                  const cur = activePageObj?.template || 'lined';
                  const idx = TEMPLATES.findIndex((t) => t.id === cur);
                  handleTemplateChange(TEMPLATES[(idx + 1) % TEMPLATES.length].id);
                }}
                className="w-7 h-6.5 rounded-lg flex items-center justify-center bg-slate-50 text-[#0b2545] hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
