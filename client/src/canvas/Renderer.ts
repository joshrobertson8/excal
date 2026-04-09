import rough from 'roughjs';
import { drawElement } from './rough';
import { getBounds, getHandles } from './hitTest';
import type { Element, Viewport } from '../types';

export interface RemoteCursor {
  clientId: number;
  x: number;
  y: number;
  name: string;
  color: string;
}

export function render(
  canvas: HTMLCanvasElement,
  elements: Element[],
  viewport: Viewport,
  selection: string[],
  draft: Element | null,
  marquee: { x: number; y: number; w: number; h: number } | null,
  cursors: RemoteCursor[]
) {
  const ctx = canvas.getContext('2d')!;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(dpr, dpr);
  ctx.translate(viewport.x, viewport.y);
  ctx.scale(viewport.zoom, viewport.zoom);

  const rc = rough.canvas(canvas);
  for (const el of elements) drawElement(ctx, rc, el);
  if (draft) drawElement(ctx, rc, draft);

  // selection outlines
  ctx.strokeStyle = '#6965db';
  ctx.lineWidth = 1 / viewport.zoom;
  ctx.setLineDash([4 / viewport.zoom, 4 / viewport.zoom]);
  for (const id of selection) {
    const el = elements.find((e) => e.id === id);
    if (!el) continue;
    const b = getBounds(el);
    const pad = 4 / viewport.zoom;
    ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
  }
  ctx.setLineDash([]);
  // handles
  for (const id of selection) {
    const el = elements.find((e) => e.id === id);
    if (!el) continue;
    const handles = getHandles(el);
    const s = 8 / viewport.zoom;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#6965db';
    ctx.lineWidth = 1.5 / viewport.zoom;
    for (const [_, [hx, hy]] of Object.entries(handles)) {
      ctx.beginPath();
      ctx.rect(hx - s / 2, hy - s / 2, s, s);
      ctx.fill();
      ctx.stroke();
    }
  }

  if (marquee) {
    ctx.strokeStyle = '#6965db';
    ctx.fillStyle = 'rgba(105,101,219,0.08)';
    ctx.lineWidth = 1 / viewport.zoom;
    ctx.fillRect(marquee.x, marquee.y, marquee.w, marquee.h);
    ctx.strokeRect(marquee.x, marquee.y, marquee.w, marquee.h);
  }

  // remote cursors (in world space)
  for (const c of cursors) {
    ctx.save();
    ctx.translate(c.x, c.y);
    const s = 1 / viewport.zoom;
    ctx.scale(s, s);
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(4, 12);
    ctx.lineTo(10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.font = '12px system-ui, sans-serif';
    const tw = ctx.measureText(c.name).width + 10;
    ctx.fillRect(12, 4, tw, 18);
    ctx.fillStyle = '#fff';
    ctx.fillText(c.name, 17, 17);
    ctx.restore();
  }
}

export function resizeCanvas(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
}
