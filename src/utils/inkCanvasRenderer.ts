import type { WorksheetStroke } from '../types';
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
    ctx.globalAlpha = 0.34;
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

    if (shape === 'line' || shape === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (shape === 'arrow') {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        if (len > 4) {
          const angle = Math.atan2(dy, dx);
          const headLen = Math.min(26, Math.max(10, lineWidth * 3.4));
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(
            x2 - headLen * Math.cos(angle - Math.PI / 6),
            y2 - headLen * Math.sin(angle - Math.PI / 6)
          );
          ctx.moveTo(x2, y2);
          ctx.lineTo(
            x2 - headLen * Math.cos(angle + Math.PI / 6),
            y2 - headLen * Math.sin(angle + Math.PI / 6)
          );
          ctx.stroke();
        }
      }
    } else if (shape === 'rect') {
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);
      ctx.strokeRect(rx, ry, rw, rh);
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

  if (pts.length === 1) {
    const r = computeStrokeWidthPx(stroke.widthRatio, widthPx, pts[0].p, stroke.tool) / 2;
    ctx.beginPath();
    ctx.arc(pts[0].x * widthPx, pts[0].y * heightPx, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (stroke.tool === 'highlighter') {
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

  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const prevX = prev.x * widthPx;
    const prevY = prev.y * heightPx;
    const currX = curr.x * widthPx;
    const currY = curr.y * heightPx;
    ctx.lineWidth = computeStrokeWidthPx(
      stroke.widthRatio,
      widthPx,
      (prev.p + curr.p) / 2,
      'pen'
    );
    ctx.beginPath();
    if (i === 1) {
      ctx.moveTo(prevX, prevY);
      ctx.lineTo((prevX + currX) / 2, (prevY + currY) / 2);
    } else {
      const prev2 = pts[i - 2];
      const mid1X = ((prev2.x + prev.x) / 2) * widthPx;
      const mid1Y = ((prev2.y + prev.y) / 2) * heightPx;
      const mid2X = (prevX + currX) / 2;
      const mid2Y = (prevY + currY) / 2;
      ctx.moveTo(mid1X, mid1Y);
      ctx.quadraticCurveTo(prevX, prevY, mid2X, mid2Y);
    }
    ctx.stroke();
  }

  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  ctx.lineWidth = computeStrokeWidthPx(stroke.widthRatio, widthPx, last.p, 'pen');
  ctx.beginPath();
  ctx.moveTo(((prev.x + last.x) / 2) * widthPx, ((prev.y + last.y) / 2) * heightPx);
  ctx.lineTo(last.x * widthPx, last.y * heightPx);
  ctx.stroke();

  ctx.restore();
}

export function drawIncrementalPenSegment(
  ctx: CanvasRenderingContext2D,
  stroke: WorksheetStroke,
  fromIdx: number,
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
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  if (pts.length === 1) {
    const r = computeStrokeWidthPx(stroke.widthRatio, widthPx, pts[0].p, 'pen') / 2;
    ctx.beginPath();
    ctx.arc(pts[0].x * widthPx, pts[0].y * heightPx, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const start = Math.max(1, fromIdx);
  for (let i = start; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const prevX = prev.x * widthPx;
    const prevY = prev.y * heightPx;
    const currX = curr.x * widthPx;
    const currY = curr.y * heightPx;
    ctx.lineWidth = computeStrokeWidthPx(
      stroke.widthRatio,
      widthPx,
      (prev.p + curr.p) / 2,
      'pen'
    );
    ctx.beginPath();
    if (i === 1) {
      ctx.moveTo(prevX, prevY);
      ctx.lineTo((prevX + currX) / 2, (prevY + currY) / 2);
    } else {
      const prev2 = pts[i - 2];
      const mid1X = ((prev2.x + prev.x) / 2) * widthPx;
      const mid1Y = ((prev2.y + prev.y) / 2) * heightPx;
      const mid2X = (prevX + currX) / 2;
      const mid2Y = (prevY + currY) / 2;
      ctx.moveTo(mid1X, mid1Y);
      ctx.quadraticCurveTo(prevX, prevY, mid2X, mid2Y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
