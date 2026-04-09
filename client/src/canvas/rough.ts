import rough from 'roughjs';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { Element } from '../types';
import { getStroke } from 'perfect-freehand';

export function getRough(ctx: CanvasRenderingContext2D): RoughCanvas {
  return rough.canvas(ctx.canvas);
}

function strokeDash(style: Element['strokeStyle']): number[] | undefined {
  if (style === 'dashed') return [10, 6];
  if (style === 'dotted') return [2, 6];
  return undefined;
}

export function drawElement(
  ctx: CanvasRenderingContext2D,
  rc: RoughCanvas,
  el: Element
) {
  ctx.save();
  ctx.globalAlpha = el.opacity;
  if (el.angle) {
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    ctx.translate(cx, cy);
    ctx.rotate(el.angle);
    ctx.translate(-cx, -cy);
  }
  const opts = {
    stroke: el.stroke,
    strokeWidth: el.strokeWidth,
    roughness: el.roughness,
    fill: el.fill === 'transparent' ? undefined : el.fill,
    fillStyle: 'hachure',
    seed: el.seed,
    strokeLineDash: strokeDash(el.strokeStyle),
  } as any;

  switch (el.type) {
    case 'rect':
      rc.rectangle(el.x, el.y, el.w, el.h, opts);
      break;
    case 'ellipse':
      rc.ellipse(el.x + el.w / 2, el.y + el.h / 2, Math.abs(el.w), Math.abs(el.h), opts);
      break;
    case 'diamond': {
      const cx = el.x + el.w / 2;
      const cy = el.y + el.h / 2;
      rc.polygon(
        [
          [cx, el.y],
          [el.x + el.w, cy],
          [cx, el.y + el.h],
          [el.x, cy],
        ],
        opts
      );
      break;
    }
    case 'line':
      rc.line(el.x, el.y, el.x + el.w, el.y + el.h, opts);
      break;
    case 'arrow': {
      const x1 = el.x, y1 = el.y, x2 = el.x + el.w, y2 = el.y + el.h;
      rc.line(x1, y1, x2, y2, opts);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const size = 12 + el.strokeWidth * 2;
      rc.line(x2, y2, x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6), opts);
      rc.line(x2, y2, x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6), opts);
      break;
    }
    case 'freedraw': {
      if (!el.points || el.points.length === 0) break;
      const abs = el.points.map(([px, py]) => [el.x + px, el.y + py] as [number, number]);
      const stroke = getStroke(abs, {
        size: el.strokeWidth * 3,
        thinning: 0.6,
        smoothing: 0.5,
        streamline: 0.5,
      });
      if (stroke.length < 2) break;
      ctx.fillStyle = el.stroke;
      ctx.beginPath();
      ctx.moveTo(stroke[0][0], stroke[0][1]);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i][0], stroke[i][1]);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'text': {
      ctx.fillStyle = el.stroke;
      ctx.font = `${el.fontSize || 20}px 'Virgil', 'Comic Sans MS', cursive`;
      ctx.textBaseline = 'top';
      const lines = (el.text || '').split('\n');
      const lh = (el.fontSize || 20) * 1.2;
      lines.forEach((line, i) => ctx.fillText(line, el.x, el.y + i * lh));
      break;
    }
  }
  ctx.restore();
}
