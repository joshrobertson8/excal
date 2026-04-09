import type { Element, Viewport } from '../types';

export function getBounds(el: Element) {
  const x = Math.min(el.x, el.x + el.w);
  const y = Math.min(el.y, el.y + el.h);
  const w = Math.abs(el.w);
  const h = Math.abs(el.h);
  return { x, y, w, h };
}

export function hitTest(el: Element, px: number, py: number): boolean {
  const b = getBounds(el);
  const pad = Math.max(8, el.strokeWidth + 4);
  return px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad;
}

export function screenToWorld(v: Viewport, sx: number, sy: number): [number, number] {
  return [(sx - v.x) / v.zoom, (sy - v.y) / v.zoom];
}

export function worldToScreen(v: Viewport, wx: number, wy: number): [number, number] {
  return [wx * v.zoom + v.x, wy * v.zoom + v.y];
}

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rotate';

export function getHandles(el: Element): Record<Exclude<Handle, 'rotate'>, [number, number]> {
  const b = getBounds(el);
  return {
    nw: [b.x, b.y],
    n: [b.x + b.w / 2, b.y],
    ne: [b.x + b.w, b.y],
    e: [b.x + b.w, b.y + b.h / 2],
    se: [b.x + b.w, b.y + b.h],
    s: [b.x + b.w / 2, b.y + b.h],
    sw: [b.x, b.y + b.h],
    w: [b.x, b.y + b.h / 2],
  };
}

export function getRotateHandle(el: Element, zoom: number): [number, number] {
  const b = getBounds(el);
  return [b.x + b.w / 2, b.y - 24 / zoom];
}

export function hitHandle(el: Element, px: number, py: number, zoom: number): Handle | null {
  const size = 10 / zoom;
  const [rx, ry] = getRotateHandle(el, zoom);
  if (Math.hypot(px - rx, py - ry) <= size) return 'rotate';
  const handles = getHandles(el);
  for (const [name, [hx, hy]] of Object.entries(handles)) {
    if (Math.abs(px - hx) <= size && Math.abs(py - hy) <= size) return name as Handle;
  }
  return null;
}

export function selectionBounds(els: Element[]): { x: number; y: number; w: number; h: number } | null {
  if (els.length === 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const el of els) {
    const b = getBounds(el);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
