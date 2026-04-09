import * as Y from 'yjs';
import { nanoid } from 'nanoid';
import type { Element } from './types';
import type { RoomDoc } from './sync/yjs';
import { elementToYMap, yMapToElement } from './sync/yjs';
import { getBounds } from './canvas/hitTest';

export function findIndex(room: RoomDoc, id: string): number {
  for (let i = 0; i < room.elements.length; i++) {
    if (room.elements.get(i).get('id') === id) return i;
  }
  return -1;
}

export function findMap(room: RoomDoc, id: string): Y.Map<any> | null {
  const i = findIndex(room, id);
  return i >= 0 ? room.elements.get(i) : null;
}

export function updateElement(room: RoomDoc, id: string, patch: Partial<Element>) {
  room.doc.transact(() => {
    const m = findMap(room, id);
    if (!m) return;
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'points' && v) {
        const arr = new Y.Array<number>();
        for (const [px, py] of v as [number, number][]) arr.push([px, py]);
        m.set('points', arr);
      } else m.set(k, v as any);
    }
  }, room.localOrigin);
}

export function deleteIds(room: RoomDoc, ids: string[]) {
  const set = new Set(ids);
  room.doc.transact(() => {
    for (let i = room.elements.length - 1; i >= 0; i--) {
      if (set.has(room.elements.get(i).get('id'))) room.elements.delete(i, 1);
    }
  }, room.localOrigin);
}

export function duplicateIds(room: RoomDoc, ids: string[], dx = 20, dy = 20): string[] {
  const set = new Set(ids);
  const newIds: string[] = [];
  room.doc.transact(() => {
    for (let i = 0; i < room.elements.length; i++) {
      const m = room.elements.get(i);
      if (!set.has(m.get('id'))) continue;
      const el = yMapToElement(m);
      const copy: Element = { ...el, id: nanoid(10), x: el.x + dx, y: el.y + dy };
      room.elements.push([elementToYMap(copy)]);
      newIds.push(copy.id);
    }
  }, room.localOrigin);
  return newIds;
}

export function pasteElements(room: RoomDoc, elements: Element[], dx = 0, dy = 0): string[] {
  const newIds: string[] = [];
  room.doc.transact(() => {
    for (const el of elements) {
      const copy: Element = { ...el, id: nanoid(10), x: el.x + dx, y: el.y + dy };
      room.elements.push([elementToYMap(copy)]);
      newIds.push(copy.id);
    }
  }, room.localOrigin);
  return newIds;
}

export function bringForward(room: RoomDoc, ids: string[]) {
  room.doc.transact(() => {
    const idx = ids.map((id) => findIndex(room, id)).filter((i) => i >= 0).sort((a, b) => b - a);
    for (const i of idx) {
      if (i >= room.elements.length - 1) continue;
      const m = room.elements.get(i);
      const el = yMapToElement(m);
      room.elements.delete(i, 1);
      room.elements.insert(i + 1, [elementToYMap(el)]);
    }
  }, room.localOrigin);
}

export function sendBackward(room: RoomDoc, ids: string[]) {
  room.doc.transact(() => {
    const idx = ids.map((id) => findIndex(room, id)).filter((i) => i >= 0).sort((a, b) => a - b);
    for (const i of idx) {
      if (i <= 0) continue;
      const m = room.elements.get(i);
      const el = yMapToElement(m);
      room.elements.delete(i, 1);
      room.elements.insert(i - 1, [elementToYMap(el)]);
    }
  }, room.localOrigin);
}

export function bringToFront(room: RoomDoc, ids: string[]) {
  room.doc.transact(() => {
    const set = new Set(ids);
    const moved: Element[] = [];
    for (let i = room.elements.length - 1; i >= 0; i--) {
      const m = room.elements.get(i);
      if (set.has(m.get('id'))) {
        moved.unshift(yMapToElement(m));
        room.elements.delete(i, 1);
      }
    }
    for (const el of moved) room.elements.push([elementToYMap(el)]);
  }, room.localOrigin);
}

export function sendToBack(room: RoomDoc, ids: string[]) {
  room.doc.transact(() => {
    const set = new Set(ids);
    const moved: Element[] = [];
    for (let i = room.elements.length - 1; i >= 0; i--) {
      const m = room.elements.get(i);
      if (set.has(m.get('id'))) {
        moved.unshift(yMapToElement(m));
        room.elements.delete(i, 1);
      }
    }
    room.elements.insert(0, moved.map(elementToYMap));
  }, room.localOrigin);
}

export function toggleLock(room: RoomDoc, ids: string[]) {
  room.doc.transact(() => {
    for (const id of ids) {
      const m = findMap(room, id);
      if (m) m.set('locked', !m.get('locked'));
    }
  }, room.localOrigin);
}

export type AlignMode = 'left' | 'center-h' | 'right' | 'top' | 'middle-v' | 'bottom';

export function alignSelection(room: RoomDoc, elements: Element[], ids: string[], mode: AlignMode) {
  const sel = elements.filter((e) => ids.includes(e.id));
  if (sel.length < 2) return;
  const bounds = sel.map((e) => ({ id: e.id, b: getBounds(e) }));
  const minX = Math.min(...bounds.map((x) => x.b.x));
  const maxX = Math.max(...bounds.map((x) => x.b.x + x.b.w));
  const minY = Math.min(...bounds.map((x) => x.b.y));
  const maxY = Math.max(...bounds.map((x) => x.b.y + x.b.h));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  room.doc.transact(() => {
    for (const { id, b } of bounds) {
      const m = findMap(room, id);
      if (!m) continue;
      let nx = m.get('x') as number;
      let ny = m.get('y') as number;
      const dx = nx - b.x;
      const dy = ny - b.y;
      if (mode === 'left') nx = minX + dx;
      else if (mode === 'right') nx = maxX - b.w + dx;
      else if (mode === 'center-h') nx = cx - b.w / 2 + dx;
      else if (mode === 'top') ny = minY + dy;
      else if (mode === 'bottom') ny = maxY - b.h + dy;
      else if (mode === 'middle-v') ny = cy - b.h / 2 + dy;
      m.set('x', nx);
      m.set('y', ny);
    }
  }, room.localOrigin);
}

export function distributeSelection(room: RoomDoc, elements: Element[], ids: string[], axis: 'h' | 'v') {
  const sel = elements.filter((e) => ids.includes(e.id));
  if (sel.length < 3) return;
  const bounds = sel.map((e) => ({ id: e.id, b: getBounds(e), el: e })).sort((a, b) =>
    axis === 'h' ? a.b.x - b.b.x : a.b.y - b.b.y
  );
  const first = bounds[0].b;
  const last = bounds[bounds.length - 1].b;
  const totalSpan = axis === 'h'
    ? (last.x + last.w) - first.x
    : (last.y + last.h) - first.y;
  const sumSizes = bounds.reduce((s, { b }) => s + (axis === 'h' ? b.w : b.h), 0);
  const gap = (totalSpan - sumSizes) / (bounds.length - 1);
  let cursor = axis === 'h' ? first.x : first.y;
  room.doc.transact(() => {
    for (const { id, b, el } of bounds) {
      const m = findMap(room, id);
      if (!m) continue;
      if (axis === 'h') {
        m.set('x', el.x + (cursor - b.x));
        cursor += b.w + gap;
      } else {
        m.set('y', el.y + (cursor - b.y));
        cursor += b.h + gap;
      }
    }
  }, room.localOrigin);
}

export function snap(v: number, size: number, enabled: boolean): number {
  if (!enabled) return v;
  return Math.round(v / size) * size;
}
