import { create } from 'zustand';
import type { Tool, Viewport, Style, ToolbarPosition } from './types';

interface State {
  tool: Tool;
  setTool: (t: Tool) => void;
  viewport: Viewport;
  setViewport: (v: Viewport) => void;
  selection: string[];
  setSelection: (ids: string[]) => void;
  style: Style;
  setStyle: (s: Partial<Style>) => void;
  user: { name: string; color: string };
  toolbarPosition: ToolbarPosition;
  setToolbarPosition: (p: ToolbarPosition) => void;
  showGrid: boolean;
  snapToGrid: boolean;
  gridSize: number;
  toggleGrid: () => void;
  toggleSnap: () => void;
  showMinimap: boolean;
  toggleMinimap: () => void;
  followUserId: number | null;
  setFollowUserId: (id: number | null) => void;
}

const palette = ['#e11d48', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
const rand = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const adjectives = ['Quick', 'Bright', 'Calm', 'Bold', 'Happy', 'Lucky', 'Swift', 'Keen'];
const animals = ['Fox', 'Otter', 'Hare', 'Owl', 'Lynx', 'Wolf', 'Hawk', 'Bear'];
const randName = () => `${rand(adjectives)} ${rand(animals)}`;

export const useStore = create<State>((set) => ({
  tool: 'select',
  setTool: (tool) => set({ tool }),
  viewport: { x: 0, y: 0, zoom: 1 },
  setViewport: (viewport) => set({ viewport }),
  selection: [],
  setSelection: (selection) => set({ selection }),
  style: {
    stroke: '#1e1e1e',
    fill: 'transparent',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1.5,
    opacity: 1,
    fontSize: 20,
    rx: 0,
  },
  setStyle: (s) => set((state) => ({ style: { ...state.style, ...s } })),
  user: { name: randName(), color: rand(palette) },
  toolbarPosition: 'top',
  setToolbarPosition: (toolbarPosition) => set({ toolbarPosition }),
  showGrid: false,
  snapToGrid: false,
  gridSize: 20,
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleSnap: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
  showMinimap: true,
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
  followUserId: null,
  setFollowUserId: (followUserId) => set({ followUserId }),
}));
