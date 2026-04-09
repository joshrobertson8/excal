import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as Y from 'yjs';
import { nanoid } from 'nanoid';
import { createRoom, elementToYMap, yMapToElement } from '../sync/yjs';
import { render, resizeCanvas, type RemoteCursor } from '../canvas/Renderer';
import { hitTest, hitHandle, screenToWorld, getBounds, type Handle } from '../canvas/hitTest';
import { useStore } from '../store';
import type { Element, Tool } from '../types';
import Toolbar from '../components/Toolbar';
import PropertiesPanel from '../components/PropertiesPanel';
import ShareButton from '../components/ShareButton';
import PresenceList from '../components/PresenceList';

type PointerMode =
  | { kind: 'idle' }
  | { kind: 'drawing'; element: Element }
  | { kind: 'freedraw'; element: Element }
  | { kind: 'moving'; startPointer: [number, number]; startPositions: Record<string, [number, number]> }
  | { kind: 'resizing'; id: string; handle: Handle; original: Element }
  | { kind: 'marquee'; start: [number, number]; current: [number, number] }
  | { kind: 'panning'; start: [number, number]; origin: { x: number; y: number } };

export default function Room() {
  const { roomId } = useParams<{ roomId: string }>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const [editingText, setEditingText] = useState<{ id: string | null; x: number; y: number; value: string; fontSize: number } | null>(null);

  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const viewport = useStore((s) => s.viewport);
  const setViewport = useStore((s) => s.setViewport);
  const selection = useStore((s) => s.selection);
  const setSelection = useStore((s) => s.setSelection);
  const style = useStore((s) => s.style);
  const user = useStore((s) => s.user);

  const room = useMemo(() => createRoom(roomId || 'default'), [roomId]);
  const [elements, setElements] = useState<Element[]>([]);
  const [cursors, setCursors] = useState<RemoteCursor[]>([]);
  const [presence, setPresence] = useState<{ clientId: number; name: string; color: string }[]>([]);
  const pointerMode = useRef<PointerMode>({ kind: 'idle' });
  const draftRef = useRef<Element | null>(null);
  const marqueeRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const undoMgrRef = useRef<Y.UndoManager | null>(null);
  const spaceDown = useRef(false);

  // Mirror Y.Array to React state
  useEffect(() => {
    const sync = () => setElements(room.elements.toArray().map(yMapToElement));
    room.elements.observeDeep(sync);
    sync();
    return () => room.elements.unobserveDeep(sync);
  }, [room]);

  // Awareness: set local user + listen for remotes
  useEffect(() => {
    const aw = room.provider.awareness;
    aw.setLocalStateField('user', { name: user.name, color: user.color });
    const handler = () => {
      const states = Array.from(aw.getStates().entries());
      const cs: RemoteCursor[] = [];
      const pres: { clientId: number; name: string; color: string }[] = [];
      for (const [cid, state] of states) {
        const u = (state as any).user;
        if (!u) continue;
        pres.push({ clientId: cid, name: u.name, color: u.color });
        if (cid === aw.clientID) continue;
        const c = (state as any).cursor;
        if (c) cs.push({ clientId: cid, x: c.x, y: c.y, name: u.name, color: u.color });
      }
      setCursors(cs);
      setPresence(pres);
    };
    aw.on('change', handler);
    handler();
    return () => aw.off('change', handler);
  }, [room, user]);

  // Undo manager
  useEffect(() => {
    const um = new Y.UndoManager(room.elements, { trackedOrigins: new Set([room.localOrigin]) });
    undoMgrRef.current = um;
    return () => um.destroy();
  }, [room]);

  // Cleanup room on unmount
  useEffect(() => () => room.destroy(), [room]);

  // Redraw loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    resizeCanvas(canvas);
    const ro = new ResizeObserver(() => {
      resizeCanvas(canvas);
      draw();
    });
    ro.observe(canvas);
    draw();
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { draw(); /* eslint-disable-next-line */ }, [elements, viewport, selection, cursors]);

  function draw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    render(canvas, elements, viewport, selection, draftRef.current, marqueeRef.current, cursors);
  }

  // Keyboard
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (editingText) return;
      if (e.code === 'Space') spaceDown.current = true;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) undoMgrRef.current?.redo();
        else undoMgrRef.current?.undo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length) {
        e.preventDefault();
        deleteSelection();
        return;
      }
      const map: Record<string, Tool> = {
        v: 'select', r: 'rect', o: 'ellipse', d: 'diamond', l: 'line',
        a: 'arrow', p: 'freedraw', t: 'text', e: 'eraser', h: 'hand',
      };
      if (!mod && map[e.key]) setTool(map[e.key]);
    };
    const keyup = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDown.current = false;
    };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, editingText, setTool]);

  function deleteSelection() {
    const toDelete = new Set(selection);
    room.doc.transact(() => {
      for (let i = room.elements.length - 1; i >= 0; i--) {
        const m = room.elements.get(i);
        if (toDelete.has(m.get('id'))) room.elements.delete(i, 1);
      }
    }, room.localOrigin);
    setSelection([]);
  }

  function addElement(el: Element) {
    room.doc.transact(() => {
      room.elements.push([elementToYMap(el)]);
    }, room.localOrigin);
  }

  function updateElement(id: string, patch: Partial<Element>) {
    room.doc.transact(() => {
      for (let i = 0; i < room.elements.length; i++) {
        const m = room.elements.get(i);
        if (m.get('id') === id) {
          for (const [k, v] of Object.entries(patch)) {
            if (k === 'points' && v) {
              const arr = new Y.Array<number>();
              for (const [px, py] of v as [number, number][]) arr.push([px, py]);
              m.set('points', arr);
            } else m.set(k, v);
          }
          return;
        }
      }
    }, room.localOrigin);
  }

  function makeElement(type: Element['type'], x: number, y: number, w = 0, h = 0): Element {
    return {
      id: nanoid(10),
      type, x, y, w, h,
      stroke: style.stroke,
      fill: style.fill,
      strokeWidth: style.strokeWidth,
      strokeStyle: style.strokeStyle,
      roughness: style.roughness,
      opacity: style.opacity,
      angle: 0,
      seed: Math.floor(Math.random() * 1e9),
      ...(type === 'freedraw' ? { points: [[0, 0]] as [number, number][] } : {}),
      ...(type === 'text' ? { text: '', fontSize: style.fontSize } : {}),
    };
  }

  // Pointer
  function getWorldPointer(e: React.PointerEvent) {
    const rect = canvasRef.current!.getBoundingClientRect();
    return screenToWorld(viewport, e.clientX - rect.left, e.clientY - rect.top);
  }

  function onPointerDown(e: React.PointerEvent) {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const [wx, wy] = getWorldPointer(e);

    // pan: space/middle/hand tool
    if (spaceDown.current || e.button === 1 || tool === 'hand') {
      pointerMode.current = { kind: 'panning', start: [e.clientX, e.clientY], origin: { x: viewport.x, y: viewport.y } };
      return;
    }

    if (tool === 'select') {
      // Handle resize?
      for (const id of selection) {
        const el = elements.find((x) => x.id === id);
        if (!el) continue;
        const h = hitHandle(el, wx, wy, viewport.zoom);
        if (h) {
          pointerMode.current = { kind: 'resizing', id, handle: h, original: { ...el } };
          return;
        }
      }
      // Hit existing?
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (hitTest(el, wx, wy)) {
          const ids = selection.includes(el.id) ? selection : [el.id];
          setSelection(ids);
          const starts: Record<string, [number, number]> = {};
          for (const id of ids) {
            const e2 = elements.find((x) => x.id === id);
            if (e2) starts[id] = [e2.x, e2.y];
          }
          pointerMode.current = { kind: 'moving', startPointer: [wx, wy], startPositions: starts };
          return;
        }
      }
      setSelection([]);
      pointerMode.current = { kind: 'marquee', start: [wx, wy], current: [wx, wy] };
      return;
    }

    if (tool === 'eraser') {
      for (let i = elements.length - 1; i >= 0; i--) {
        if (hitTest(elements[i], wx, wy)) {
          const id = elements[i].id;
          room.doc.transact(() => {
            for (let j = 0; j < room.elements.length; j++) {
              if (room.elements.get(j).get('id') === id) { room.elements.delete(j, 1); break; }
            }
          }, room.localOrigin);
          break;
        }
      }
      return;
    }

    if (tool === 'text') {
      setEditingText({ id: null, x: wx, y: wy, value: '', fontSize: style.fontSize });
      setTimeout(() => textInputRef.current?.focus(), 0);
      return;
    }

    if (tool === 'freedraw') {
      const el = makeElement('freedraw', wx, wy);
      el.points = [[0, 0]];
      draftRef.current = el;
      pointerMode.current = { kind: 'freedraw', element: el };
      draw();
      return;
    }

    // shape tools
    const el = makeElement(tool as Element['type'], wx, wy, 0, 0);
    draftRef.current = el;
    pointerMode.current = { kind: 'drawing', element: el };
    draw();
  }

  function onPointerMove(e: React.PointerEvent) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const [wx, wy] = screenToWorld(viewport, e.clientX - rect.left, e.clientY - rect.top);

    // broadcast cursor
    const aw = room.provider.awareness;
    aw.setLocalStateField('cursor', { x: wx, y: wy });

    const m = pointerMode.current;
    switch (m.kind) {
      case 'drawing': {
        const el = m.element;
        let w = wx - el.x;
        let h = wy - el.y;
        if (e.shiftKey && (el.type === 'rect' || el.type === 'ellipse' || el.type === 'diamond')) {
          const s = Math.max(Math.abs(w), Math.abs(h));
          w = Math.sign(w || 1) * s;
          h = Math.sign(h || 1) * s;
        }
        draftRef.current = { ...el, w, h };
        draw();
        break;
      }
      case 'freedraw': {
        const el = m.element;
        const pts = [...(el.points || []), [wx - el.x, wy - el.y] as [number, number]];
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        const w = Math.max(...xs) - Math.min(...xs);
        const h = Math.max(...ys) - Math.min(...ys);
        draftRef.current = { ...el, points: pts, w, h };
        m.element.points = pts;
        draw();
        break;
      }
      case 'moving': {
        const dx = wx - m.startPointer[0];
        const dy = wy - m.startPointer[1];
        for (const id of selection) {
          const start = m.startPositions[id];
          if (!start) continue;
          updateElement(id, { x: start[0] + dx, y: start[1] + dy });
        }
        break;
      }
      case 'resizing': {
        const o = m.original;
        let { x, y, w, h } = o;
        const r = x + w, b = y + h;
        if (m.handle.includes('e')) w = wx - x;
        if (m.handle.includes('s')) h = wy - y;
        if (m.handle.includes('w')) { w = r - wx; x = wx; }
        if (m.handle.includes('n')) { h = b - wy; y = wy; }
        if (m.handle === 'n' || m.handle === 's') { w = o.w; x = o.x; }
        if (m.handle === 'e' || m.handle === 'w') { h = o.h; y = o.y; }
        updateElement(m.id, { x, y, w, h });
        break;
      }
      case 'marquee': {
        m.current = [wx, wy];
        const x = Math.min(m.start[0], wx);
        const y = Math.min(m.start[1], wy);
        const w = Math.abs(wx - m.start[0]);
        const h = Math.abs(wy - m.start[1]);
        marqueeRef.current = { x, y, w, h };
        const inside = elements.filter((el) => {
          const b = getBounds(el);
          return b.x >= x && b.y >= y && b.x + b.w <= x + w && b.y + b.h <= y + h;
        }).map((el) => el.id);
        setSelection(inside);
        draw();
        break;
      }
      case 'panning': {
        const dx = e.clientX - m.start[0];
        const dy = e.clientY - m.start[1];
        setViewport({ ...viewport, x: m.origin.x + dx, y: m.origin.y + dy });
        break;
      }
    }
  }

  function onPointerUp() {
    const m = pointerMode.current;
    if (m.kind === 'drawing' && draftRef.current) {
      const el = draftRef.current;
      if (Math.abs(el.w) > 2 || Math.abs(el.h) > 2) addElement(el);
    }
    if (m.kind === 'freedraw' && draftRef.current) {
      addElement(draftRef.current);
    }
    draftRef.current = null;
    marqueeRef.current = null;
    pointerMode.current = { kind: 'idle' };
    draw();
    // after shape placement, jump back to select
    if (m.kind === 'drawing' || m.kind === 'freedraw') setTool('select');
  }

  function onWheel(e: React.WheelEvent) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const rect = canvasRef.current!.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const newZoom = Math.max(0.1, Math.min(8, viewport.zoom * factor));
      const nx = mx - (mx - viewport.x) * (newZoom / viewport.zoom);
      const ny = my - (my - viewport.y) * (newZoom / viewport.zoom);
      setViewport({ x: nx, y: ny, zoom: newZoom });
    } else {
      setViewport({ ...viewport, x: viewport.x - e.deltaX, y: viewport.y - e.deltaY });
    }
  }

  function onDoubleClick(e: React.MouseEvent) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const [wx, wy] = screenToWorld(viewport, e.clientX - rect.left, e.clientY - rect.top);
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i];
      if (el.type === 'text' && hitTest(el, wx, wy)) {
        setEditingText({ id: el.id, x: el.x, y: el.y, value: el.text || '', fontSize: el.fontSize || 20 });
        setTimeout(() => textInputRef.current?.focus(), 0);
        return;
      }
    }
    setEditingText({ id: null, x: wx, y: wy, value: '', fontSize: style.fontSize });
    setTimeout(() => textInputRef.current?.focus(), 0);
  }

  function commitText() {
    if (!editingText) return;
    const { id, x, y, value, fontSize } = editingText;
    if (value.trim() === '') {
      if (id) {
        room.doc.transact(() => {
          for (let i = 0; i < room.elements.length; i++) {
            if (room.elements.get(i).get('id') === id) { room.elements.delete(i, 1); break; }
          }
        }, room.localOrigin);
      }
      setEditingText(null);
      return;
    }
    const ctx = canvasRef.current!.getContext('2d')!;
    ctx.font = `${fontSize}px 'Comic Sans MS', cursive`;
    const lines = value.split('\n');
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const h = lines.length * fontSize * 1.2;
    if (id) {
      updateElement(id, { text: value, w, h, fontSize });
    } else {
      const el = makeElement('text', x, y, w, h);
      el.text = value;
      el.fontSize = fontSize;
      addElement(el);
    }
    setEditingText(null);
  }

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[#f8f9fb]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
        style={{ cursor: spaceDown.current || tool === 'hand' ? 'grab' : 'default' }}
      />
      {editingText && (
        <textarea
          ref={textInputRef}
          value={editingText.value}
          onChange={(e) => setEditingText({ ...editingText, value: e.target.value })}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { setEditingText(null); }
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commitText();
          }}
          className="absolute resize-none border-none bg-transparent outline-none"
          style={{
            left: editingText.x * viewport.zoom + viewport.x,
            top: editingText.y * viewport.zoom + viewport.y,
            fontSize: editingText.fontSize * viewport.zoom,
            fontFamily: "'Comic Sans MS', cursive",
            color: style.stroke,
            minWidth: 100,
            lineHeight: 1.2,
          }}
        />
      )}
      <Toolbar />
      <PropertiesPanel
        selection={selection}
        elements={elements}
        onUpdate={updateElement}
      />
      <div className="absolute right-4 top-4 flex items-center gap-3">
        <PresenceList presence={presence} />
        <ShareButton />
      </div>
    </div>
  );
}
