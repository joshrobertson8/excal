import { useStore } from '../store';

interface Props {
  onFit: () => void;
}

export default function ZoomControls({ onFit }: Props) {
  const viewport = useStore((s) => s.viewport);
  const setViewport = useStore((s) => s.setViewport);
  const showGrid = useStore((s) => s.showGrid);
  const snapToGrid = useStore((s) => s.snapToGrid);
  const toggleGrid = useStore((s) => s.toggleGrid);
  const toggleSnap = useStore((s) => s.toggleSnap);

  const zoomAt = (factor: number) => {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const nz = Math.max(0.1, Math.min(8, viewport.zoom * factor));
    const nx = cx - (cx - viewport.x) * (nz / viewport.zoom);
    const ny = cy - (cy - viewport.y) * (nz / viewport.zoom);
    setViewport({ x: nx, y: ny, zoom: nz });
  };

  return (
    <div className="absolute bottom-4 left-4 z-20 flex gap-1 rounded-lg bg-white p-1 shadow-lg ring-1 ring-black/5">
      <button className="h-8 w-8 rounded hover:bg-neutral-100" onClick={() => zoomAt(0.9)} title="Zoom out (⌘-)">−</button>
      <button className="h-8 px-2 rounded hover:bg-neutral-100 text-sm" onClick={() => setViewport({ ...viewport, zoom: 1 })} title="Reset zoom">
        {Math.round(viewport.zoom * 100)}%
      </button>
      <button className="h-8 w-8 rounded hover:bg-neutral-100" onClick={() => zoomAt(1.1)} title="Zoom in (⌘+)">+</button>
      <button className="h-8 w-8 rounded hover:bg-neutral-100" onClick={onFit} title="Fit content (Shift+1)">⛶</button>
      <div className="mx-1 w-px bg-neutral-200" />
      <button
        className={`h-8 w-8 rounded ${showGrid ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-neutral-100'}`}
        onClick={toggleGrid}
        title="Toggle grid (G)"
      >
        ⌗
      </button>
      <button
        className={`h-8 w-8 rounded text-sm ${snapToGrid ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-neutral-100'}`}
        onClick={toggleSnap}
        title="Snap to grid (⇧G)"
      >
        ⊞
      </button>
    </div>
  );
}
