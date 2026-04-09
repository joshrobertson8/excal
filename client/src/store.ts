import { create } from 'zustand';
import type { Tool, Viewport, Style } from './types';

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
}

const palette = ['#e11d48', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
const randColor = () => palette[Math.floor(Math.random() * palette.length)];
const randName = () => 'user-' + Math.random().toString(36).slice(2, 6);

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
  },
  setStyle: (s) => set((state) => ({ style: { ...state.style, ...s } })),
  user: { name: randName(), color: randColor() },
}));
