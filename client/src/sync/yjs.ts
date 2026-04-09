import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import type { Element } from '../types';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:1234';

export interface RoomDoc {
  doc: Y.Doc;
  provider: WebsocketProvider;
  elements: Y.Array<Y.Map<any>>;
  localOrigin: symbol;
  destroy: () => void;
}

export function createRoom(roomId: string): RoomDoc {
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(WS_URL, roomId, doc);
  const elements = doc.getArray<Y.Map<any>>('elements');
  const localOrigin = Symbol('local');
  return {
    doc,
    provider,
    elements,
    localOrigin,
    destroy: () => {
      provider.destroy();
      doc.destroy();
    },
  };
}

export function elementToYMap(el: Element): Y.Map<any> {
  const m = new Y.Map<any>();
  for (const [k, v] of Object.entries(el)) {
    if (k === 'points' && v) {
      const arr = new Y.Array<number>();
      for (const [px, py] of v as [number, number][]) arr.push([px, py]);
      m.set('points', arr);
    } else {
      m.set(k, v);
    }
  }
  return m;
}

export function yMapToElement(m: Y.Map<any>): Element {
  const obj: any = {};
  m.forEach((v, k) => {
    if (k === 'points' && v instanceof Y.Array) {
      const pts: [number, number][] = [];
      const flat = v.toArray();
      for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
      obj.points = pts;
    } else {
      obj[k] = v;
    }
  });
  return obj as Element;
}
