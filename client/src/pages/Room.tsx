import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as Y from 'yjs';
import { nanoid } from 'nanoid';
import { createRoom, elementToYMap, yMapToElement } from '../sync/yjs';
import { render, resizeCanvas, type RemoteCursor, type RemoteSelection, type Ping, type Reaction } from '../canvas/Renderer';
import { hitTest, hitHandle, screenToWorld, getBounds, selectionBounds, type Handle } from '../canvas/hitTest';
import { useStore } from '../store';
import type { Element, Tool } from '../types';
import Toolbar from '../components/Toolbar';
import PropertiesPanel from '../components/PropertiesPanel';
import TopBar from '../components/TopBar';
import AlignPanel from '../components/AlignPanel';
import Minimap from '../components/Minimap';
import ZoomControls from '../components/ZoomControls';
import Toasts from '../components/Toasts';
import {
  updateElement as doUpdate,
  deleteIds,
  duplicateIds,
  pasteElements,
  bringForward,
  sendBackward,
  bringToFront,
  sendToBack,
  toggleLock,
  alignSelection,
  distributeSelection,
  snap,
  type AlignMode,
} from '../actions';
import { setClipboard, getClipboard } from '../clipboard';
import { recognize } from '../shapeRecognize';
import { exportPNG, exportJSON, importJSON, downloadDataURL, getAllElements } from '../exportImport';

type PointerMode =
  | { kind: 'idle' }
  | { kind: 'drawing'; element: Element }
  | { kind: 'freedraw'; element: Element }
  | { kind: 'moving'; startPointer: [number, number]; startPositions: Record<string, [number, number]> }
  | { kind: 'resizing'; id: string; handle: Handle; original: Element }
  | { kind: 'rotating'; id: string; center: [number, number]; startAngle: number; originalAngle: number }
  | { kind: 'marquee'; start: [number, number]; current: [number, number] }
  | { kind: 'panning'; start: [number, number]; origin: { x: number; y: number } }
  | { kind: 'laser'; points: [number, number][] };

const REACTION_KEYS: Record<string, string> = {
  '1': '👍', '2': '❤️', '3': '🎉', '4': '🔥', '5': '😂',
  '6': '👀', '7': '💯', '8': '✅', '9': '❓',
};

export default function Room() {
  const { roomId } = useParams<{ roomId: string }>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const [editingText, setEditingText] = useState<{ id: string | null; x: number; y: number; w: number; h: number; value: string; fontSize: number; forType: 'text' | 'sticky' | 'frame' } | null>(null);

  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const viewport = useStore((s) => s.viewport);
  const setViewport = useStore((s) => s.setViewport);
  const selection = useStore((s) => s.selection);
  const setSelection = useStore((s) => s.setSelection);
  const style = useStore((s) => s.style);
  const user = useStore((s) => s.user);
  const showGrid = useStore((s) => s.showGrid);
  const snapToGrid = useStore((s) => s.snapToGrid);
  const gridSize = useStore((s) => s.gridSize);
  const showMinimap = useStore((s) => s.showMinimap);
  const followUserId = useStore((s) => s.followUserId);
  const setFollowUserId = useStore((s) => s.setFollowUserId);

  const room = useMemo(() => createRoom(roomId || 'default'), [roomId]);
  const [elements, setElements] = useState<Element[]>([]);
  const [cursors, setCursors] = useState<RemoteCursor[]>([]);
  const [remoteSelections, setRemoteSelections] = useState<RemoteSelection[]>([]);
  const [presence, setPresence] = useState<{ clientId: number; name: string; color: string }[]>([]);
  const [pings, setPings] = useState<Ping[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [laserTrails, setLaserTrails] = useState<Map<number, { points: [number, number][]; color: string }>>(new Map());
  const [toasts, setToasts] = useState<{ id: string; text: string; color: string }[]>([]);
  const pointerMode = useRef<PointerMode>({ kind: 'idle' });
  const draftRef = useRef<Element | null>(null);
  const marqueeRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const undoMgrRef = useRef<Y.UndoManager | null>(null);
  const spaceDown = useRef(false);
  const animRef = useRef<number>(0);
  const drawRef = useRef<() => void>(() => {});

  // Mirror Y.Array to React state
  useEffect(() => {
    const sync = () => setElements(room.elements.toArray().map(yMapToElement));
    room.elements.observeDeep(sync);
    sync();
    return () => room.elements.unobserveDeep(sync);
  }, [room]);

  // Awareness
  useEffect(() => {
    const aw = room.provider.awareness;
    aw.setLocalStateField('user', { name: user.name, color: user.color });
    let knownIds = new Set<number>();
    const handler = () => {
      const states = Array.from(aw.getStates().entries());
      const cs: RemoteCursor[] = [];
      const rs: RemoteSelection[] = [];
      const pres: { clientId: number; name: string; color: string }[] = [];
      const currentIds = new Set<number>();
      const lasers = new Map<number, { points: [number, number][]; color: string }>();
      for (const [cid, state] of states) {
        const u = (state as any).user;
        if (!u) continue;
        currentIds.add(cid);
        pres.push({ clientId: cid, name: u.name, color: u.color });
        if (cid === aw.clientID) continue;
        const c = (state as any).cursor;
        if (c) cs.push({ clientId: cid, x: c.x, y: c.y, name: u.name, color: u.color });
        const sel = (state as any).selection;
        if (sel && sel.length) rs.push({ clientId: cid, ids: sel, color: u.color, name: u.name });
        const lz = (state as any).laser;
        if (lz) lasers.set(cid, { points: lz, color: u.color });
      }
      // join/leave toasts
      for (const id of currentIds) {
        if (!knownIds.has(id) && id !== aw.clientID && knownIds.size > 0) {
          const p = pres.find((x) => x.clientId === id);
          if (p) pushToast(`${p.name} joined`, p.color);
        }
      }
      for (const id of knownIds) {
        if (!currentIds.has(id) && id !== aw.clientID) {
          pushToast(`Someone left`, '#999');
        }
      }
      knownIds = currentIds;
      setCursors(cs);
      setRemoteSelections(rs);
      setPresence(pres);
      setLaserTrails(lasers);
    };
    aw.on('change', handler);
    handler();
    knownIds = new Set(Array.from(aw.getStates().keys()));
    return () => aw.off('change', handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, user]);

  // Broadcast local selection
  useEffect(() => {
    room.provider.awareness.setLocalStateField('selection', selection);
  }, [room, selection]);

  // Broadcast local viewport (for follow)
  useEffect(() => {
    room.provider.awareness.setLocalStateField('viewport', viewport);
  }, [room, viewport]);

  // Follow user: mirror their viewport
  useEffect(() => {
    if (followUserId == null) return;
    const aw = room.provider.awareness;
    const handler = () => {
      const st = aw.getStates().get(followUserId);
      if (!st) return;
      const vp = (st as any).viewport;
      if (vp) setViewport(vp);
    };
    aw.on('change', handler);
    handler();
    return () => aw.off('change', handler);
  }, [room, followUserId, setViewport]);

  // Listen for broadcast pings, reactions, "bring all here" via Y.Map
  useEffect(() => {
    const bcast = room.doc.getMap('broadcast');
    const handler = (e: Y.YMapEvent<any>) => {
      e.changes.keys.forEach((_, key) => {
        const val = bcast.get(key);
        if (!val) return;
        if (key.startsWith('ping:')) {
          setPings((p) => [...p, val as Ping]);
        } else if (key.startsWith('react:')) {
          setReactions((r) => [...r, val as Reaction]);
        } else if (key === 'gather') {
          const v = val as { viewport: any; by: number };
          if (v.by !== room.provider.awareness.clientID) setViewport(v.viewport);
        }
      });
    };
    bcast.observe(handler);
    return () => bcast.unobserve(handler);
  }, [room, setViewport]);

  // Animate pings/reactions fading
  useEffect(() => {
    const loop = () => {
      const now = Date.now();
      setPings((p) => {
        const f = p.filter((x) => now - x.start < 1500);
        return f.length === p.length ? p : f;
      });
      setReactions((r) => {
        const f = r.filter((x) => now - x.start < 2000);
        return f.length === r.length ? r : f;
      });
      drawRef.current();
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Undo manager
  useEffect(() => {
    const um = new Y.UndoManager(room.elements, { trackedOrigins: new Set([room.localOrigin]) });
    undoMgrRef.current = um;
    return () => um.destroy();
  }, [room]);

  useEffect(() => () => room.destroy(), [room]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    resizeCanvas(canvas);
    const ro = new ResizeObserver(() => { resizeCanvas(canvas); draw(); });
    ro.observe(canvas);
    draw();
    return () => ro.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { draw(); /* eslint-disable-next-line */ }, [elements, viewport, selection, cursors, remoteSelections, showGrid, laserTrails]);

  function pushToast(text: string, color: string) {
    const id = nanoid(6);
    setToasts((ts) => [...ts, { id, text, color }]);
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 3000);
  }

  drawRef.current = draw;
  function draw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    render({
      canvas,
      elements,
      viewport,
      selection,
      draft: draftRef.current,
      marquee: marqueeRef.current,
      cursors,
      remoteSelections,
      showGrid,
      gridSize,
      pings,
      reactions,
      laser: laserTrails,
    });
  }

  // Keyboard
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (editingText) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space') spaceDown.current = true;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) undoMgrRef.current?.redo();
        else undoMgrRef.current?.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selection.length) {
          const newIds = duplicateIds(room, selection);
          setSelection(newIds);
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        if (selection.length) {
          const sel = elements.filter((el) => selection.includes(el.id));
          setClipboard(sel);
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        getClipboard().then((els) => {
          if (els.length) {
            const newIds = pasteElements(room, els, 20, 20);
            setSelection(newIds);
          }
        });
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelection(elements.map((el) => el.id));
        return;
      }
      if (mod && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        if (selection.length) toggleLock(room, selection);
        return;
      }
      if (mod && e.key === ']') {
        e.preventDefault();
        if (selection.length) (e.shiftKey ? bringToFront : bringForward)(room, selection);
        return;
      }
      if (mod && e.key === '[') {
        e.preventDefault();
        if (selection.length) (e.shiftKey ? sendToBack : sendBackward)(room, selection);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length) {
        e.preventDefault();
        deleteIds(room, selection);
        setSelection([]);
        return;
      }
      if (!mod && !e.shiftKey && REACTION_KEYS[e.key]) {
        dropReaction(REACTION_KEYS[e.key]);
        return;
      }
      if (!mod && e.key === 'g') { useStore.getState().toggleGrid(); return; }
      if (!mod && e.key === 'G') { useStore.getState().toggleSnap(); return; }
      if (e.shiftKey && e.key === '!') { fitContent(); return; }
      const map: Record<string, Tool> = {
        v: 'select', r: 'rect', o: 'ellipse', d: 'diamond', l: 'line',
        a: 'arrow', p: 'freedraw', m: 'highlighter', t: 'text', s: 'sticky',
        f: 'frame', k: 'laser', e: 'eraser', h: 'hand',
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
  }, [selection, elements, editingText, setTool, room]);

  function updateElement(id: string, patch: Partial<Element>) {
    doUpdate(room, id, patch);
  }

  function addElement(el: Element) {
    room.doc.transact(() => {
      room.elements.push([elementToYMap(el)]);
    }, room.localOrigin);
  }

  function dropReaction(emoji: string) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const mx = (lastPointerScreen.current?.[0] ?? rect.width / 2);
    const my = (lastPointerScreen.current?.[1] ?? rect.height / 2);
    const [wx, wy] = screenToWorld(viewport, mx, my);
    const r: Reaction = { id: nanoid(6), x: wx, y: wy, emoji, start: Date.now() };
    const bcast = room.doc.getMap('broadcast');
    bcast.set(`react:${r.id}`, r);
    setTimeout(() => bcast.delete(`react:${r.id}`), 2100);
    setReactions((arr) => [...arr, r]);
  }

  function dropPing(wx: number, wy: number) {
    const p: Ping = { clientId: room.provider.awareness.clientID, x: wx, y: wy, color: user.color, start: Date.now() };
    const bcast = room.doc.getMap('broadcast');
    const key = `ping:${nanoid(6)}`;
    bcast.set(key, p);
    setTimeout(() => bcast.delete(key), 1600);
    setPings((arr) => [...arr, p]);
  }

  function bringAllHere() {
    const bcast = room.doc.getMap('broadcast');
    bcast.set('gather', { viewport, by: room.provider.awareness.clientID });
    pushToast('Brought everyone to your view', user.color);
  }

  function fitContent() {
    if (elements.length === 0) return;
    const sb = selectionBounds(elements);
    if (!sb) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const pad = 80;
    const zx = (rect.width - pad * 2) / sb.w;
    const zy = (rect.height - pad * 2) / sb.h;
    const zoom = Math.min(zx, zy, 4);
    const x = rect.width / 2 - (sb.x + sb.w / 2) * zoom;
    const y = rect.height / 2 - (sb.y + sb.h / 2) * zoom;
    setViewport({ x, y, zoom });
  }

  function makeElement(type: Element['type'], x: number, y: number, w = 0, h = 0): Element {
    const base: Element = {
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
      rx: type === 'rect' ? style.rx : 0,
    };
    if (type === 'freedraw' || type === 'highlighter') base.points = [[0, 0]];
    if (type === 'text') { base.text = ''; base.fontSize = style.fontSize; }
    if (type === 'sticky') {
      base.text = '';
      base.fontSize = 18;
      base.fill = '#fff9b0';
      base.w = 180; base.h = 180;
    }
    if (type === 'frame') {
      base.text = 'Frame';
    }
    return base;
  }

  const lastPointerScreen = useRef<[number, number] | null>(null);

  function getWorldPointer(e: React.PointerEvent): [number, number] {
    const rect = canvasRef.current!.getBoundingClientRect();
    lastPointerScreen.current = [e.clientX - rect.left, e.clientY - rect.top];
    const [wx, wy] = screenToWorld(viewport, e.clientX - rect.left, e.clientY - rect.top);
    return [snap(wx, gridSize, snapToGrid), snap(wy, gridSize, snapToGrid)];
  }

  function onPointerDown(e: React.PointerEvent) {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const [wx, wy] = getWorldPointer(e);

    // Ping: Alt + click (any tool)
    if (e.altKey && tool === 'select') {
      dropPing(wx, wy);
      return;
    }

    if (spaceDown.current || e.button === 1 || tool === 'hand') {
      pointerMode.current = { kind: 'panning', start: [e.clientX, e.clientY], origin: { x: viewport.x, y: viewport.y } };
      return;
    }

    if (tool === 'laser') {
      pointerMode.current = { kind: 'laser', points: [[wx, wy]] };
      room.provider.awareness.setLocalStateField('laser', [[wx, wy]]);
      return;
    }

    if (tool === 'select') {
      for (const id of selection) {
        const el = elements.find((x) => x.id === id);
        if (!el || el.locked) continue;
        const h = hitHandle(el, wx, wy, viewport.zoom);
        if (h === 'rotate') {
          const b = getBounds(el);
          const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
          pointerMode.current = { kind: 'rotating', id, center: [cx, cy], startAngle: Math.atan2(wy - cy, wx - cx), originalAngle: el.angle };
          return;
        }
        if (h) {
          pointerMode.current = { kind: 'resizing', id, handle: h, original: { ...el } };
          return;
        }
      }
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (hitTest(el, wx, wy)) {
          if (el.locked) { setSelection([el.id]); return; }
          const ids = selection.includes(el.id) ? selection : (e.shiftKey ? [...selection, el.id] : [el.id]);
          setSelection(ids);
          const starts: Record<string, [number, number]> = {};
          for (const id of ids) {
            const e2 = elements.find((x) => x.id === id);
            if (e2 && !e2.locked) starts[id] = [e2.x, e2.y];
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
        if (hitTest(elements[i], wx, wy) && !elements[i].locked) {
          deleteIds(room, [elements[i].id]);
          break;
        }
      }
      return;
    }

    if (tool === 'text') {
      setEditingText({ id: null, x: wx, y: wy, w: 200, h: 40, value: '', fontSize: style.fontSize, forType: 'text' });
      setTimeout(() => textInputRef.current?.focus(), 0);
      return;
    }

    if (tool === 'sticky') {
      const el = makeElement('sticky', wx, wy, 180, 180);
      addElement(el);
      setEditingText({ id: el.id, x: el.x, y: el.y, w: el.w, h: el.h, value: '', fontSize: 18, forType: 'sticky' });
      setTimeout(() => textInputRef.current?.focus(), 0);
      setTool('select');
      return;
    }

    if (tool === 'freedraw' || tool === 'highlighter') {
      const el = makeElement(tool as any, wx, wy);
      el.points = [[0, 0]];
      draftRef.current = el;
      pointerMode.current = { kind: 'freedraw', element: el };
      draw();
      return;
    }

    const el = makeElement(tool as Element['type'], wx, wy, 0, 0);
    draftRef.current = el;
    pointerMode.current = { kind: 'drawing', element: el };
    draw();
  }

  function onPointerMove(e: React.PointerEvent) {
    const rect = canvasRef.current!.getBoundingClientRect();
    lastPointerScreen.current = [e.clientX - rect.left, e.clientY - rect.top];
    let [wx, wy] = screenToWorld(viewport, e.clientX - rect.left, e.clientY - rect.top);
    const wxSnap = snap(wx, gridSize, snapToGrid);
    const wySnap = snap(wy, gridSize, snapToGrid);

    // cursor broadcast
    room.provider.awareness.setLocalStateField('cursor', { x: wx, y: wy });

    const m = pointerMode.current;
    switch (m.kind) {
      case 'drawing': {
        const el = m.element;
        let w = wxSnap - el.x;
        let h = wySnap - el.y;
        if (e.shiftKey && (el.type === 'rect' || el.type === 'ellipse' || el.type === 'diamond')) {
          const s = Math.max(Math.abs(w), Math.abs(h));
          w = Math.sign(w || 1) * s;
          h = Math.sign(h || 1) * s;
        }
        if (e.shiftKey && (el.type === 'line' || el.type === 'arrow')) {
          const angle = Math.round(Math.atan2(h, w) / (Math.PI / 4)) * (Math.PI / 4);
          const dist = Math.hypot(w, h);
          w = Math.cos(angle) * dist;
          h = Math.sin(angle) * dist;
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
      case 'laser': {
        m.points.push([wx, wy]);
        if (m.points.length > 30) m.points.shift();
        room.provider.awareness.setLocalStateField('laser', m.points);
        draw();
        break;
      }
      case 'moving': {
        const dx = wxSnap - m.startPointer[0];
        const dy = wySnap - m.startPointer[1];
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
        if (m.handle.includes('e')) w = wxSnap - x;
        if (m.handle.includes('s')) h = wySnap - y;
        if (m.handle.includes('w')) { w = r - wxSnap; x = wxSnap; }
        if (m.handle.includes('n')) { h = b - wySnap; y = wySnap; }
        if (m.handle === 'n' || m.handle === 's') { w = o.w; x = o.x; }
        if (m.handle === 'e' || m.handle === 'w') { h = o.h; y = o.y; }
        updateElement(m.id, { x, y, w, h });
        break;
      }
      case 'rotating': {
        const angle = Math.atan2(wy - m.center[1], wx - m.center[0]);
        const delta = angle - m.startAngle;
        updateElement(m.id, { angle: m.originalAngle + delta });
        break;
      }
      case 'marquee': {
        m.current = [wxSnap, wySnap];
        const x = Math.min(m.start[0], wxSnap);
        const y = Math.min(m.start[1], wySnap);
        const w = Math.abs(wxSnap - m.start[0]);
        const h = Math.abs(wySnap - m.start[1]);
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
      const el = draftRef.current;
      // Shape recognition for freedraw (not highlighter)
      if (el.type === 'freedraw' && el.points) {
        const abs = el.points.map(([px, py]) => [el.x + px, el.y + py] as [number, number]);
        const recognized = recognize(abs, el);
        if (recognized) addElement(recognized);
        else addElement(el);
      } else {
        addElement(el);
      }
    }
    if (m.kind === 'laser') {
      room.provider.awareness.setLocalStateField('laser', null);
    }
    draftRef.current = null;
    marqueeRef.current = null;
    pointerMode.current = { kind: 'idle' };
    draw();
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
      if (el.locked) continue;
      if ((el.type === 'text' || el.type === 'sticky' || el.type === 'frame') && hitTest(el, wx, wy)) {
        setEditingText({ id: el.id, x: el.x, y: el.y, w: el.w, h: el.h, value: el.text || '', fontSize: el.fontSize || 20, forType: el.type });
        setTimeout(() => textInputRef.current?.focus(), 0);
        return;
      }
    }
    setEditingText({ id: null, x: wx, y: wy, w: 200, h: 40, value: '', fontSize: style.fontSize, forType: 'text' });
    setTimeout(() => textInputRef.current?.focus(), 0);
  }

  function commitText() {
    if (!editingText) return;
    const { id, x, y, w, h, value, fontSize, forType } = editingText;
    if (value.trim() === '' && !id) { setEditingText(null); return; }
    if (value.trim() === '' && forType === 'text' && id) {
      deleteIds(room, [id]);
      setEditingText(null);
      return;
    }
    if (id) {
      const patch: Partial<Element> = { text: value, fontSize };
      if (forType === 'text') {
        const ctx = canvasRef.current!.getContext('2d')!;
        ctx.font = `${fontSize}px 'Comic Sans MS', cursive`;
        const lines = value.split('\n');
        patch.w = Math.max(...lines.map((l) => ctx.measureText(l).width));
        patch.h = lines.length * fontSize * 1.2;
      }
      updateElement(id, patch);
    } else {
      const ctx = canvasRef.current!.getContext('2d')!;
      ctx.font = `${fontSize}px 'Comic Sans MS', cursive`;
      const lines = value.split('\n');
      const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const th = lines.length * fontSize * 1.2;
      const el = makeElement('text', x, y, tw, th);
      el.text = value;
      el.fontSize = fontSize;
      addElement(el);
    }
    setEditingText(null);
  }

  const selfId = room.provider.awareness.clientID;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#f8f9fb]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          cursor:
            spaceDown.current || tool === 'hand' ? 'grab' :
            tool === 'laser' ? 'crosshair' :
            tool === 'eraser' ? 'cell' : 'default',
        }}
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
          className="absolute z-30 resize-none border-none bg-transparent outline-none"
          style={{
            left: (editingText.x + (editingText.forType === 'sticky' ? 12 : 0)) * viewport.zoom + viewport.x,
            top: (editingText.y + (editingText.forType === 'sticky' ? 12 : 0)) * viewport.zoom + viewport.y,
            width: editingText.forType === 'sticky' ? (editingText.w - 24) * viewport.zoom : undefined,
            height: editingText.forType === 'sticky' ? (editingText.h - 24) * viewport.zoom : undefined,
            fontSize: editingText.fontSize * viewport.zoom,
            fontFamily: "'Comic Sans MS', cursive",
            color: style.stroke,
            minWidth: 100,
            lineHeight: 1.25,
          }}
        />
      )}
      <Toolbar />
      <PropertiesPanel selection={selection} elements={elements} onUpdate={updateElement} />
      <TopBar
        presence={presence}
        followUserId={followUserId}
        selfId={selfId}
        onFollow={setFollowUserId}
        onExportPNG={() => {
          const url = exportPNG(elements);
          if (url) downloadDataURL(url, `excal-${Date.now()}.png`);
        }}
        onExportJSON={() => exportJSON(getAllElements(room))}
        onImportJSON={(f) => importJSON(room, f).catch((e) => pushToast(e.message, '#e03131'))}
        onBringAllHere={bringAllHere}
      />
      <AlignPanel
        count={selection.length}
        onAlign={(m: AlignMode) => alignSelection(room, elements, selection, m)}
        onDistribute={(axis) => distributeSelection(room, elements, selection, axis)}
        onBringForward={() => bringForward(room, selection)}
        onSendBackward={() => sendBackward(room, selection)}
        onBringToFront={() => bringToFront(room, selection)}
        onSendToBack={() => sendToBack(room, selection)}
        onToggleLock={() => toggleLock(room, selection)}
        onDuplicate={() => {
          const ids = duplicateIds(room, selection);
          setSelection(ids);
        }}
        onDelete={() => { deleteIds(room, selection); setSelection([]); }}
      />
      <ZoomControls onFit={fitContent} />
      {showMinimap && (
        <Minimap
          elements={elements}
          viewport={viewport}
          onJumpTo={(wx, wy) => {
            const rect = canvasRef.current!.getBoundingClientRect();
            setViewport({ x: rect.width / 2 - wx * viewport.zoom, y: rect.height / 2 - wy * viewport.zoom, zoom: viewport.zoom });
          }}
        />
      )}
      <Toasts toasts={toasts} />
    </div>
  );
}
