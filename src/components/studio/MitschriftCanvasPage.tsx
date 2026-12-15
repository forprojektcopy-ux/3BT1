import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type {
  MitschriftPage,
  MitschriftTemplate,
  WorksheetEraserMode,
  WorksheetStroke,
  WorksheetStrokeShape,
  WorksheetTextBox,
} from '../../types';
import {
  drawIncrementalPenSegment,
  drawSmoothStroke,
} from '../../utils/inkCanvasRenderer';
import {
  applyEraserToStrokes,
  classifyWorksheetPointer,
  computeCanvasBackingSize,
  normalizePagePoint,
} from '../../utils/worksheetEngine';

export type MitschriftActiveTool =
  | 'pen'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'eraser'
  | 'text'
  | 'pan';

export interface MitschriftStylusSession {
  activePenPointerId: number | null;
  lastPenActivityMs: number;
  isLiveZooming: boolean;
  isTwoFingerGesture: boolean;
  cancelActiveTouchStroke: (() => void) | null;
  stopInertia: (() => void) | null;
}

const PEN_PALM_COOLDOWN_MS = 450;

export function isMitschriftPenSessionActive(
  session: MitschriftStylusSession,
  nowMs = performance.now()
): boolean {
  return (
    session.activePenPointerId !== null ||
    nowMs - session.lastPenActivityMs < PEN_PALM_COOLDOWN_MS
  );
}

function getPaperPatternStyle(template: MitschriftTemplate): React.CSSProperties {
  if (template === 'lined') {
    return {
      backgroundColor: '#ffffff',
      backgroundImage:
        'linear-gradient(to right, transparent 62px, #fecaca 62px, #fecaca 64px, transparent 64px), linear-gradient(to bottom, transparent 31px, #dbe4ee 32px)',
      backgroundSize: '100% 100%, 100% 32px',
    };
  }
  if (template === 'grid') {
    return {
      backgroundColor: '#ffffff',
      backgroundImage:
        'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
      backgroundSize: '26px 26px',
    };
  }
  if (template === 'dotted') {
    return {
      backgroundColor: '#ffffff',
      backgroundImage: 'radial-gradient(#94a3b8 1.15px, transparent 1.15px)',
      backgroundSize: '22px 22px',
    };
  }
  return { backgroundColor: '#ffffff' };
}

interface MitschriftCanvasPageProps {
  page: MitschriftPage;
  totalPages: number;
  readOnly?: boolean;
  activeTool: MitschriftActiveTool;
  eraserMode: WorksheetEraserMode;
  eraserRadius: number;
  penColor: string;
  highlighterColor: string;
  penWidthRatio: number;
  stylusOnlyMode: boolean;
  zoomPercent: number;
  stylusSessionRef: React.MutableRefObject<MitschriftStylusSession>;
  onPageInteract: (pageNumber: number) => void;
  onChangePage: (pageNumber: number, updater: (prev: MitschriftPage) => MitschriftPage) => void;
  onDeletePage?: (pageNumber: number) => void;
  registerPageRef?: (pageNumber: number, el: HTMLDivElement | null) => void;
  registerCanvasRef?: (pageNumber: number, el: HTMLCanvasElement | null) => void;
}

export function MitschriftCanvasPage({
  page,
  totalPages,
  readOnly = false,
  activeTool,
  eraserMode,
  eraserRadius,
  penColor,
  highlighterColor,
  penWidthRatio,
  stylusOnlyMode,
  zoomPercent,
  stylusSessionRef,
  onPageInteract,
  onChangePage,
  onDeletePage,
  registerPageRef,
  registerCanvasRef,
}: MitschriftCanvasPageProps) {
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<WorksheetStroke | null>(null);
  const lastEraserPtRef = useRef<{ x: number; y: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const strokeStartMsRef = useRef<number>(0);
  const strokesRef = useRef<WorksheetStroke[]>(page.strokes);
  const cssSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const textInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    strokesRef.current = page.strokes;
  }, [page.strokes]);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const cssWidth = stage.clientWidth;
    const cssHeight = stage.clientHeight;
    if (cssWidth <= 0 || cssHeight <= 0) return;
    cssSizeRef.current = { width: cssWidth, height: cssHeight };

    const { width: targetW, height: targetH } = computeCanvasBackingSize(
      cssWidth,
      cssHeight,
      window.devicePixelRatio || 1,
      1650
    );

    if (Math.abs(canvas.width - targetW) >= 2 || Math.abs(canvas.height - targetH) >= 2) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(canvas.width / cssWidth, 0, 0, canvas.height / cssHeight, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    for (const s of strokesRef.current) {
      drawSmoothStroke(ctx, s, cssWidth, cssHeight);
    }
    if (activeStrokeRef.current) {
      drawSmoothStroke(ctx, activeStrokeRef.current, cssWidth, cssHeight);
    }
  }, []);

  useEffect(() => {
    redrawCanvas();
  }, [page.strokes, zoomPercent, redrawCanvas]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => {
      if (stylusSessionRef.current.isLiveZooming) return;
      redrawCanvas();
    });
    obs.observe(stage);
    return () => obs.disconnect();
  }, [redrawCanvas, stylusSessionRef]);

  useEffect(() => {
    if (readOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onNativeTouch = (e: TouchEvent) => {
      const hasStylus = Array.from(e.touches).some(
        (t) => (t as Touch & { touchType?: string }).touchType === 'stylus'
      );
      if (
        hasStylus ||
        !stylusOnlyMode ||
        e.touches.length >= 2 ||
        isMitschriftPenSessionActive(stylusSessionRef.current)
      ) {
        e.preventDefault();
      }
    };
    canvas.addEventListener('touchstart', onNativeTouch, { passive: false });
    canvas.addEventListener('touchmove', onNativeTouch, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', onNativeTouch);
      canvas.removeEventListener('touchmove', onNativeTouch);
    };
  }, [readOnly, stylusOnlyMode, stylusSessionRef]);

  useEffect(() => {
    if (editingBoxId && textInputRef.current) {
      textInputRef.current.focus();
    }
  }, [editingBoxId]);

  const commitTextBox = () => {
    if (!editingBoxId) return;
    const trimmed = draftText.trim();
    onChangePage(page.pageNumber, (prev) => ({
      ...prev,
      textBoxes: trimmed
        ? prev.textBoxes.map((b) => (b.id === editingBoxId ? { ...b, text: draftText } : b))
        : prev.textBoxes.filter((b) => b.id !== editingBoxId),
    }));
    setEditingBoxId(null);
    setDraftText('');
  };

  const cancelTouchStrokeIfPinching = useCallback(() => {
    if (activePointerIdRef.current === null || activePointerTypeRef.current !== 'touch') {
      return;
    }
    const canvas = canvasRef.current;
    const pid = activePointerIdRef.current;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    activeStrokeRef.current = null;
    if (canvas) {
      try {
        if (canvas.hasPointerCapture(pid)) {
          canvas.releasePointerCapture(pid);
        }
      } catch {
        // Ignore
      }
    }
    redrawCanvas();
  }, [redrawCanvas]);

  const handlePointerEnterOrHover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    if (e.pointerType === 'pen') {
      stylusSessionRef.current.lastPenActivityMs = performance.now();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const now = performance.now();
    const session = stylusSessionRef.current;
    if (e.pointerType === 'pen') {
      session.lastPenActivityMs = now;
    }

    const role = classifyWorksheetPointer({
      pointerType: e.pointerType,
      stylusOnlyMode,
      isPenActiveOrRecent: isMitschriftPenSessionActive(session, now),
      activeTool,
    });

    if (role === 'ignore') {
      e.stopPropagation();
      return;
    }
    if (role === 'pan_or_zoom' || (e.pointerType === 'touch' && session.isTwoFingerGesture)) {
      return;
    }

    onPageInteract(page.pageNumber);

    if (activeTool === 'text') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      e.stopPropagation();
      const pt = normalizePagePoint(
        e.clientX,
        e.clientY,
        canvas.getBoundingClientRect(),
        e.pressure
      );
      const newBox: WorksheetTextBox = {
        id: `tb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.min(0.75, Math.max(0.04, pt.x)),
        y: Math.min(0.9, Math.max(0.03, pt.y)),
        text: '',
        color: penColor,
        fontSizeRatio: 0.017,
      };
      onChangePage(page.pageNumber, (prev) => ({
        ...prev,
        textBoxes: [...prev.textBoxes, newBox],
      }));
      setEditingBoxId(newBox.id);
      setDraftText('');
      return;
    }

    if (e.button !== 0 && e.pointerType === 'mouse') return;
    session.stopInertia?.();
    e.preventDefault();
    e.stopPropagation();

    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }

    if (e.pointerType === 'pen') {
      session.activePenPointerId = e.pointerId;
      session.lastPenActivityMs = now;
    }

    const pt = normalizePagePoint(
      e.clientX,
      e.clientY,
      canvas.getBoundingClientRect(),
      e.pressure
    );

    if (activeTool === 'eraser') {
      activePointerIdRef.current = e.pointerId;
      activePointerTypeRef.current = e.pointerType;
      lastEraserPtRef.current = { x: pt.x, y: pt.y };
      onChangePage(page.pageNumber, (prev) => {
        const res = applyEraserToStrokes(prev.strokes, pt, pt, eraserRadius, eraserMode);
        if (!res.changed) return prev;
        return { ...prev, strokes: res.strokes };
      });
      return;
    }

    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;
    strokeStartMsRef.current = now;
    if (e.pointerType === 'touch') {
      session.cancelActiveTouchStroke = () => {
        if (performance.now() - strokeStartMsRef.current < 160) {
          cancelTouchStrokeIfPinching();
        }
      };
    }

    const shape: WorksheetStrokeShape =
      activeTool === 'line' ||
      activeTool === 'arrow' ||
      activeTool === 'rect' ||
      activeTool === 'circle'
        ? activeTool
        : 'freehand';

    const newStroke: WorksheetStroke = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool: activeTool === 'highlighter' ? 'highlighter' : 'pen',
      color: activeTool === 'highlighter' ? highlighterColor : penColor,
      widthRatio: activeTool === 'highlighter' ? 0.022 : penWidthRatio,
      points: [pt],
      shape,
    };
    activeStrokeRef.current = newStroke;

    if (newStroke.tool === 'pen' && shape === 'freehand') {
      const ctx = canvas.getContext('2d');
      const { width: cssW, height: cssH } = cssSizeRef.current;
      if (ctx && cssW > 0 && cssH > 0) {
        ctx.setTransform(canvas.width / cssW, 0, 0, canvas.height / cssH, 0, 0);
        drawIncrementalPenSegment(ctx, newStroke, 0, cssW, cssH);
        return;
      }
    }
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const now = performance.now();
    const session = stylusSessionRef.current;
    if (e.pointerType === 'pen') {
      session.lastPenActivityMs = now;
    }
    if (activePointerIdRef.current !== e.pointerId) return;

    if (e.pointerType === 'touch' && session.isTwoFingerGesture) {
      cancelTouchStrokeIfPinching();
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    const coalesced =
      typeof (e.nativeEvent as PointerEvent).getCoalescedEvents === 'function'
        ? (e.nativeEvent as PointerEvent).getCoalescedEvents()
        : null;
    const eventList = coalesced && coalesced.length > 0 ? coalesced : [e.nativeEvent];

    if (activeTool === 'eraser') {
      const lastEv = eventList[eventList.length - 1];
      const pt = normalizePagePoint(lastEv.clientX, lastEv.clientY, rect, lastEv.pressure);
      const prevPt = lastEraserPtRef.current || pt;
      lastEraserPtRef.current = { x: pt.x, y: pt.y };
      onChangePage(page.pageNumber, (prev) => {
        const res = applyEraserToStrokes(prev.strokes, prevPt, pt, eraserRadius, eraserMode);
        if (!res.changed) return prev;
        return { ...prev, strokes: res.strokes };
      });
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;

    const prevLen = active.points.length;
    if (active.shape && active.shape !== 'freehand') {
      const lastEv = eventList[eventList.length - 1];
      const pt = normalizePagePoint(lastEv.clientX, lastEv.clientY, rect, lastEv.pressure);
      if (active.points.length === 1) {
        active.points.push(pt);
      } else {
        active.points[1] = pt;
      }
      redrawCanvas();
      return;
    }

    for (let i = 0; i < eventList.length; i++) {
      const ev = eventList[i];
      const pt = normalizePagePoint(ev.clientX, ev.clientY, rect, ev.pressure);
      const lastPt = active.points[active.points.length - 1];
      if (!lastPt || Math.hypot(pt.x - lastPt.x, pt.y - lastPt.y) >= 0.0005) {
        active.points.push(pt);
      }
    }

    if (active.points.length === prevLen) return;

    if (active.tool === 'pen') {
      const ctx = canvas.getContext('2d');
      const { width: cssW, height: cssH } = cssSizeRef.current;
      if (ctx && cssW > 0 && cssH > 0) {
        ctx.setTransform(canvas.width / cssW, 0, 0, canvas.height / cssH, 0, 0);
        drawIncrementalPenSegment(ctx, active, prevLen, cssW, cssH);
        return;
      }
    }
    redrawCanvas();
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const session = stylusSessionRef.current;
    if (e.pointerType === 'pen') {
      if (session.activePenPointerId === e.pointerId) {
        session.activePenPointerId = null;
      }
      session.lastPenActivityMs = performance.now();
    }
    if (session.cancelActiveTouchStroke) {
      session.cancelActiveTouchStroke = null;
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    lastEraserPtRef.current = null;

    const canvas = canvasRef.current;
    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length > 0) {
      onChangePage(page.pageNumber, (prev) => ({
        ...prev,
        strokes: [...prev.strokes, finished],
      }));
    }
  };

  const hasContent =
    page.strokes.length > 0 || page.textBoxes.length > 0 || page.images.length > 0;

  return (
    <section
      ref={(el) => {
        if (registerPageRef) {
          registerPageRef(page.pageNumber, el as HTMLDivElement | null);
        }
      }}
      data-page-number={page.pageNumber}
      aria-label={`Seite ${page.pageNumber}: ${page.title}`}
      className="space-y-2"
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-600">
          Seite {page.pageNumber} / {totalPages} · {page.title}
        </span>
        {!readOnly && (
          <div className="flex items-center gap-2">
            {hasContent && (
              <button
                type="button"
                onClick={() => {
                  onChangePage(page.pageNumber, (prev) => ({
                    ...prev,
                    strokes: [],
                    textBoxes: [],
                    images: [],
                  }));
                  setEditingBoxId(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Leeren</span>
              </button>
            )}
            {totalPages > 1 && onDeletePage && (
              <button
                type="button"
                onClick={() => onDeletePage(page.pageNumber)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Seite entfernen</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div
        ref={stageRef}
        data-testid={`mitschrift-stage-p${page.pageNumber}`}
        style={{
          aspectRatio: String(page.aspectRatio || 1.414),
          containerType: 'inline-size',
          ...(page.backgroundDataUrl ? { backgroundColor: '#ffffff' } : getPaperPatternStyle(page.template)),
        }}
        className="relative w-full mx-auto rounded-xl shadow-md border border-slate-200 overflow-hidden select-none"
      >
        {page.backgroundDataUrl && (
          <img
            src={page.backgroundDataUrl}
            alt={page.title}
            draggable={false}
            className="w-full h-full object-contain block pointer-events-none select-none"
          />
        )}

        {/* Placed User Photos on Page */}
        {page.images.map((img) => (
          <div
            key={img.id}
            style={{
              left: `${img.x * 100}%`,
              top: `${img.y * 100}%`,
              width: `${img.w * 100}%`,
              height: `${img.h * 100}%`,
            }}
            className="absolute z-[5] rounded-lg overflow-hidden border border-slate-200/80 shadow-xs pointer-events-none"
          >
            <img
              src={img.dataUrl}
              alt="Eingefügtes Bild"
              draggable={false}
              className="w-full h-full object-contain bg-white/80"
            />
          </div>
        ))}

        {/* High-DPI Drawing Canvas */}
        <canvas
          ref={(el) => {
            canvasRef.current = el;
            if (registerCanvasRef) {
              registerCanvasRef(page.pageNumber, el);
            }
          }}
          data-testid={`mitschrift-canvas-p${page.pageNumber}`}
          onPointerEnter={handlePointerEnterOrHover}
          onPointerMove={(e) => {
            handlePointerEnterOrHover(e);
            handlePointerMove(e);
          }}
          onPointerDown={handlePointerDown}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          style={{ touchAction: readOnly ? 'auto' : 'none' }}
          className={`absolute inset-0 w-full h-full z-10 ${
            readOnly
              ? 'pointer-events-none'
              : activeTool === 'pan'
              ? 'cursor-grab active:cursor-grabbing'
              : activeTool === 'text'
              ? 'cursor-text'
              : activeTool === 'eraser'
              ? 'cursor-cell'
              : 'cursor-crosshair'
          }`}
        />

        {/* Delete controls for placed images sit above canvas when editable */}
        {!readOnly &&
          page.images.map((img) => (
            <button
              key={`del-${img.id}`}
              type="button"
              onClick={() =>
                onChangePage(page.pageNumber, (prev) => ({
                  ...prev,
                  images: prev.images.filter((item) => item.id !== img.id),
                }))
              }
              title="Bild entfernen"
              aria-label="Eingefügtes Bild entfernen"
              style={{
                left: `${Math.min(96, (img.x + img.w) * 100)}%`,
                top: `${Math.max(1, img.y * 100)}%`,
                transform: 'translate(-100%, 4px)',
              }}
              className="absolute z-20 w-6 h-6 rounded-full bg-white/95 border border-slate-300 text-red-600 hover:bg-red-50 shadow-sm flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ))}

        {/* Typed Text Notes */}
        {page.textBoxes.map((box) => {
          const isEditing = !readOnly && editingBoxId === box.id;
          return (
            <div
              key={box.id}
              style={{
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
              }}
              className="absolute z-20 max-w-[46%]"
            >
              {isEditing ? (
                <div className="bg-white border-2 border-[#0d9488] rounded-xl shadow-lg p-2 min-w-[180px] sm:min-w-[240px] space-y-1.5">
                  <textarea
                    ref={textInputRef}
                    rows={2}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Text auf die Mitschrift schreiben..."
                    className="w-full px-2 py-1 text-xs sm:text-sm text-[#0b2545] border border-slate-200 rounded-lg focus:outline-none focus:border-[#0d9488]"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onChangePage(page.pageNumber, (prev) => ({
                          ...prev,
                          textBoxes: prev.textBoxes.filter((b) => b.id !== box.id),
                        }));
                        setEditingBoxId(null);
                      }}
                      className="px-2 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                    >
                      Löschen
                    </button>
                    <button
                      type="button"
                      onClick={commitTextBox}
                      className="px-2.5 py-1 text-[11px] font-bold bg-[#0d9488] text-white rounded-md cursor-pointer"
                    >
                      Fertig
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => {
                    if (readOnly) return;
                    setEditingBoxId(box.id);
                    setDraftText(box.text);
                  }}
                  style={{ color: box.color }}
                  title={readOnly ? box.text : 'Antippen zum Bearbeiten'}
                  className="px-2 py-0.5 rounded-md bg-white/90 border border-[#0d9488]/45 shadow-2xs text-left text-xs sm:text-sm font-semibold leading-snug hover:border-[#0b2545] disabled:cursor-default cursor-pointer whitespace-pre-wrap break-words"
                >
                  {box.text}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
