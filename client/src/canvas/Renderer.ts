import rough from 'roughjs';
import { drawElement } from './rough';
import { getBounds, getHandles, getRotateHandle } from './hitTest';
import type { Element, Viewport } from '../types';

export interface RemoteCursor {
  clientId: number;
  x: number;
  y: number;
  name: string;
  color: string;
}

export interface RemoteSelection {
  clientId: number;
  ids: string[];
  color: string;
  name: string;
}

export interface Ping {
  clientId: number;
  x: number;
  y: number;
  color: string;
  start: number;
}

export interface Reaction {
  id: string;
  x: number;
  y: number;
  emoji: string;
  start: number;
}

export interface RenderArgs {
  canvas: HTMLCanvasElement;
  elements: Element[];
  viewport: Viewport;
  selection: string[];
  draft: Element | null;
  marquee: { x: number; y: number; w: number; h: number } | null;
  cursors: RemoteCursor[];
  remoteSelections: RemoteSelection[];
  showGrid: boolean;
  gridSize: number;
  pings: Ping[];
  reactions: Reaction[];
  laser: Map<number, { points: [number, number][]; color: string }>;
}

export function render(a: RenderArgs) {
  const { canvas, elements, viewport } = a;
  const ctx = canvas.getContext('2d')!;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(dpr, dpr);
  ctx.translate(viewport.x, viewport.y);
  ctx.scale(viewport.zoom, viewport.zoom);

  // Grid
  if (a.showGrid) {
    const rect = canvas.getBoundingClientRect();
    const worldLeft = -viewport.x / viewport.zoom;
    const worldTop = -viewport.y / viewport.zoom;
    const worldRight = worldLeft + rect.width / viewport.zoom;
    const worldBottom = worldTop + rect.height / viewport.zoom;
    const g = a.gridSize;
    const startX = Math.floor(worldLeft / g) * g;
    const startY = Math.floor(worldTop / g) * g;
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1 / viewport.zoom;
    ctx.beginPath();
    for (let x = startX; x <= worldRight; x += g) {
      ctx.moveTo(x, worldTop); ctx.lineTo(x, worldBottom);
    }
    for (let y = startY; y <= worldBottom; y += g) {
      ctx.moveTo(worldLeft, y); ctx.lineTo(worldRight, y);
    }
    ctx.stroke();
  }

  const rc = rough.canvas(canvas);
  for (const el of elements) drawElement(ctx, rc, el);
  if (a.draft) drawElement(ctx, rc, a.draft);

  // remote selection outlines (colored per user)
  for (const rs of a.remoteSelections) {
    ctx.strokeStyle = rs.color;
    ctx.lineWidth = 2 / viewport.zoom;
    ctx.setLineDash([]);
    for (const id of rs.ids) {
      const el = elements.find((e) => e.id === id);
      if (!el) continue;
      const b = getBounds(el);
      const pad = 6 / viewport.zoom;
      ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    }
  }

  // local selection outlines
  ctx.strokeStyle = '#6965db';
  ctx.lineWidth = 1.5 / viewport.zoom;
  ctx.setLineDash([4 / viewport.zoom, 4 / viewport.zoom]);
  for (const id of a.selection) {
    const el = elements.find((e) => e.id === id);
    if (!el) continue;
    const b = getBounds(el);
    const pad = 4 / viewport.zoom;
    ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
  }
  ctx.setLineDash([]);
  // handles + rotation
  for (const id of a.selection) {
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
    // rotate handle
    const [rx, ry] = getRotateHandle(el, viewport.zoom);
    const b = getBounds(el);
    ctx.beginPath();
    ctx.moveTo(b.x + b.w / 2, b.y);
    ctx.lineTo(rx, ry);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, ry, s / 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // lock icon
    if (el.locked) {
      ctx.fillStyle = '#6965db';
      ctx.font = `${14 / viewport.zoom}px system-ui`;
      ctx.fillText('🔒', b.x + b.w - 16 / viewport.zoom, b.y - 6 / viewport.zoom);
    }
  }

  if (a.marquee) {
    ctx.strokeStyle = '#6965db';
    ctx.fillStyle = 'rgba(105,101,219,0.08)';
    ctx.lineWidth = 1 / viewport.zoom;
    ctx.fillRect(a.marquee.x, a.marquee.y, a.marquee.w, a.marquee.h);
    ctx.strokeRect(a.marquee.x, a.marquee.y, a.marquee.w, a.marquee.h);
  }

  // laser trails
  for (const [, laser] of a.laser) {
    if (laser.points.length < 2) continue;
    ctx.strokeStyle = laser.color;
    ctx.lineWidth = 4 / viewport.zoom;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.moveTo(laser.points[0][0], laser.points[0][1]);
    for (let i = 1; i < laser.points.length; i++) ctx.lineTo(laser.points[i][0], laser.points[i][1]);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // pings (expanding rings)
  const now = Date.now();
  for (const p of a.pings) {
    const t = (now - p.start) / 1500;
    if (t > 1) continue;
    const r = (20 + t * 80) / viewport.zoom;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3 / viewport.zoom;
    ctx.globalAlpha = 1 - t;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // reactions (floating emoji)
  for (const r of a.reactions) {
    const t = (now - r.start) / 2000;
    if (t > 1) continue;
    ctx.globalAlpha = 1 - t;
    ctx.font = `${40 / viewport.zoom}px system-ui`;
    ctx.textBaseline = 'middle';
    ctx.fillText(r.emoji, r.x, r.y - t * 60 / viewport.zoom);
    ctx.globalAlpha = 1;
  }

  // remote cursors
  for (const c of a.cursors) {
    ctx.save();
    ctx.translate(c.x, c.y);
    const s = 1 / viewport.zoom;
    ctx.scale(s, s);
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 18);
    ctx.lineTo(5, 13);
    ctx.lineTo(12, 13);
    ctx.closePath();
    ctx.fill();
    ctx.font = '12px system-ui, sans-serif';
    const tw = ctx.measureText(c.name).width + 10;
    ctx.fillRect(14, 4, tw, 18);
    ctx.fillStyle = '#fff';
    ctx.fillText(c.name, 19, 17);
    ctx.restore();
  }
}

export function resizeCanvas(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
}
