import type { WorksheetEraserMode, WorksheetStroke } from '../types';
import {
  buildArrowheadGeometry,
  buildInkRibbonPolygon,
} from './inkGeometry';
import { computeStrokeWidthPx } from './worksheetEngine';

export function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  stroke: WorksheetStroke,
  widthPx: number,
  heightPx: number
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;

  if (stroke.tool === 'highlighter') {
    ctx.globalAlpha = 0.32;
    ctx.globalCompositeOperation = 'multiply';
  } else {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  const shape = stroke.shape || 'freehand';
  if (shape !== 'freehand' && pts.length >= 2) {
    const start = pts[0];
    const end = pts[pts.length - 1];
    const x1 = start.x * widthPx;
    const y1 = start.y * heightPx;
    const x2 = end.x * widthPx;
    const y2 = end.y * heightPx;
    const lineWidth = computeStrokeWidthPx(stroke.widthRatio, widthPx, 0.55, stroke.tool);
    ctx.lineWidth = lineWidth;

    if (shape === 'line') {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (shape === 'arrow') {
      const arrow = buildArrowheadGeometry(x1, y1, x2, y2, lineWidth);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(arrow.shaftEnd.x, arrow.shaftEnd.y);
      ctx.stroke();

      if (arrow.headPolygon) {
        ctx.beginPath();
        ctx.moveTo(arrow.headPolygon[0].x, arrow.headPolygon[0].y);
        for (let i = 1; i < arrow.headPolygon.length; i++) {
          ctx.lineTo(arrow.headPolygon[i].x, arrow.headPolygon[i].y);
        }
        ctx.closePath();
        ctx.fill();
      }
    } else if (shape === 'rect') {
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.stroke();
    } else if (shape === 'circle') {
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const rx = Math.max(1, Math.abs(x2 - x1) / 2);
      const ry = Math.max(1, Math.abs(y2 - y1) / 2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (stroke.tool === 'highlighter') {
    if (pts.length === 1) {
      const r = computeStrokeWidthPx(stroke.widthRatio, widthPx, pts[0].p, 'highlighter') / 2;
      ctx.beginPath();
      ctx.arc(pts[0].x * widthPx, pts[0].y * heightPx, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.lineWidth = computeStrokeWidthPx(stroke.widthRatio, widthPx, 0.5, 'highlighter');
    ctx.beginPath();
    ctx.moveTo(pts[0].x * widthPx, pts[0].y * heightPx);
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = ((pts[i].x + pts[i + 1].x) / 2) * widthPx;
      const yc = ((pts[i].y + pts[i + 1].y) / 2) * heightPx;
      ctx.quadraticCurveTo(pts[i].x * widthPx, pts[i].y * heightPx, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x * widthPx, last.y * heightPx);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Smooth continuous variable-width ink ribbon polygon (zero notches, natural velocity & pressure flow)
  const polygon = buildInkRibbonPolygon(pts, widthPx, heightPx, stroke.widthRatio);
  if (polygon.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(polygon[0].x, polygon[0].y);
    for (let i = 1; i < polygon.length; i++) {
      ctx.lineTo(polygon[i].x, polygon[i].y);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export function drawEraserCursorOverlay(
  ctx: CanvasRenderingContext2D,
  xNorm: number,
  yNorm: number,
  radiusNorm: number,
  widthPx: number,
  heightPx: number,
  mode: WorksheetEraserMode
): void {
  const cx = xNorm * widthPx;
  const cy = yNorm * heightPx;
  const r = Math.max(4, radiusNorm * widthPx);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = mode === 'spot' ? 'rgba(244, 63, 94, 0.12)' : 'rgba(239, 68, 68, 0.16)';
  ctx.fill();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(225, 29, 72, 0.85)';
  if (mode === 'stroke') {
    ctx.setLineDash([4, 3]);
  }
  ctx.stroke();

  // Inner crisp center crosshair dot for exact placement
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(cx, cy, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(225, 29, 72, 0.9)';
  ctx.fill();
  ctx.restore();
}

export function drawPenNibOverlay(
  ctx: CanvasRenderingContext2D,
  xNorm: number,
  yNorm: number,
  widthRatio: number,
  color: string,
  widthPx: number,
  heightPx: number,
  isHighlighter: boolean
): void {
  const cx = xNorm * widthPx;
  const cy = yNorm * heightPx;
  const r = Math.max(2, (computeStrokeWidthPx(widthRatio, widthPx, 0.55, isHighlighter ? 'highlighter' : 'pen')) * 0.5);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = isHighlighter ? 0.35 : 0.7;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}

export function drawIncrementalPenSegment(
  ctx: CanvasRenderingContext2D,
  stroke: WorksheetStroke,
  _fromIdx: number,
  widthPx: number,
  heightPx: number
): void {
  drawSmoothStroke(ctx, stroke, widthPx, heightPx);
}
