export type ElementType =
  | 'rect' | 'ellipse' | 'diamond' | 'line' | 'arrow' | 'freedraw' | 'text'
  | 'highlighter' | 'sticky' | 'frame';

export type Tool = ElementType | 'select' | 'hand' | 'eraser' | 'laser';

export type ToolbarPosition = 'top' | 'bottom' | 'left' | 'right';

export interface Element {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  w: number;
  h: number;
  points?: [number, number][];
  text?: string;
  fontSize?: number;
  stroke: string;
  fill: string;
  strokeWidth: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  roughness: number;
  opacity: number;
  angle: number;
  seed: number;
  locked?: boolean;
  rx?: number; // rounded corner radius for rects
  z?: number;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface Style {
  stroke: string;
  fill: string;
  strokeWidth: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  roughness: number;
  opacity: number;
  fontSize: number;
  rx: number;
}
