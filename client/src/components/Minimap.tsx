import { useEffect, useRef } from 'react';
import rough from 'roughjs';
import { drawElement } from '../canvas/rough';
import { getBounds } from '../canvas/hitTest';
import type { Element, Viewport } from '../types';

interface Props {
  elements: Element[];
  viewport: Viewport;
  onJumpTo: (cx: number, cy: number) => void;
}

export default function Minimap({ elements, viewport, onJumpTo }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const W = 200, H = 140;

  useEffect(() => {
    const canvas = ref.current!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#f8f9fb';
    ctx.fillRect(0, 0, W, H);
    if (elements.length === 0) return;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of elements) {
      const b = getBounds(el);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    // include viewport
    const vpLeft = -viewport.x / viewport.zoom;
    const vpTop = -viewport.y / viewport.zoom;
    const vpRight = vpLeft + (window.innerWidth / viewport.zoom);
    const vpBottom = vpTop + (window.innerHeight / viewport.zoom);
    minX = Math.min(minX, vpLeft);
    minY = Math.min(minY, vpTop);
    maxX = Math.max(maxX, vpRight);
    maxY = Math.max(maxY, vpBottom);

    const pad = 20;
    const sx = (W - pad * 2) / (maxX - minX);
    const sy = (H - pad * 2) / (maxY - minY);
    const scale = Math.min(sx, sy, 0.5);
    ctx.translate(pad - minX * scale, pad - minY * scale);
    ctx.scale(scale, scale);

    const rc = rough.canvas(canvas);
    for (const el of elements) {
      const simple: Element = { ...el, roughness: 0, strokeWidth: Math.max(1, el.strokeWidth / 2) };
      drawElement(ctx, rc, simple);
    }
    // viewport rect
    ctx.strokeStyle = '#6965db';
    ctx.lineWidth = 2 / scale;
    ctx.strokeRect(vpLeft, vpTop, vpRight - vpLeft, vpBottom - vpTop);
    (canvas as any).__mapScale = scale;
    (canvas as any).__mapOffset = [pad - minX * scale, pad - minY * scale];
  }, [elements, viewport]);

  function handleClick(e: React.MouseEvent) {
    const canvas = ref.current!;
    const scale = (canvas as any).__mapScale as number;
    const offset = (canvas as any).__mapOffset as [number, number];
    if (!scale) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - offset[0]) / scale;
    const wy = (my - offset[1]) / scale;
    onJumpTo(wx, wy);
  }

  return (
    <div className="absolute bottom-4 right-4 z-20 rounded-lg bg-white p-1 shadow-lg ring-1 ring-black/5">
      <canvas
        ref={ref}
        onClick={handleClick}
        style={{ width: W, height: H, cursor: 'pointer', display: 'block' }}
      />
    </div>
  );
}
