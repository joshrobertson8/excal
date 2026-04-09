import rough from 'roughjs';
import type { Element } from './types';
import { drawElement } from './canvas/rough';
import { getBounds } from './canvas/hitTest';
import type { RoomDoc } from './sync/yjs';
import { elementToYMap, yMapToElement } from './sync/yjs';
import { nanoid } from 'nanoid';

export function exportPNG(elements: Element[], padding = 40): string {
  if (elements.length === 0) return '';
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const el of elements) {
    const b = getBounds(el);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  }
  const w = Math.ceil(maxX - minX) + padding * 2;
  const h = Math.ceil(maxY - minY) + padding * 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(-minX + padding, -minY + padding);
  const rc = rough.canvas(canvas);
  for (const el of elements) drawElement(ctx, rc, el);
  return canvas.toDataURL('image/png');
}

export function downloadDataURL(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
}

export function exportJSON(elements: Element[]) {
  const blob = new Blob([JSON.stringify({ __excal: true, version: 1, elements }, null, 2)], { type: 'application/json' });
  downloadDataURL(URL.createObjectURL(blob), `excal-${Date.now()}.json`);
}

export async function importJSON(room: RoomDoc, file: File) {
  const text = await file.text();
  const data = JSON.parse(text);
  if (!data.__excal || !Array.isArray(data.elements)) throw new Error('Invalid excal file');
  room.doc.transact(() => {
    for (const el of data.elements as Element[]) {
      const copy = { ...el, id: nanoid(10) };
      room.elements.push([elementToYMap(copy)]);
    }
  }, room.localOrigin);
}

export function getAllElements(room: RoomDoc): Element[] {
  return room.elements.toArray().map(yMapToElement);
}
