import { useStore } from '../store';
import type { Tool, ToolbarPosition } from '../types';

const tools: { id: Tool; label: string; key: string; title: string }[] = [
  { id: 'select', label: '↖', key: 'V', title: 'Select' },
  { id: 'hand', label: '✋', key: 'H', title: 'Pan' },
  { id: 'rect', label: '▭', key: 'R', title: 'Rectangle' },
  { id: 'diamond', label: '◇', key: 'D', title: 'Diamond' },
  { id: 'ellipse', label: '○', key: 'O', title: 'Ellipse' },
  { id: 'arrow', label: '→', key: 'A', title: 'Arrow' },
  { id: 'line', label: '—', key: 'L', title: 'Line' },
  { id: 'freedraw', label: '✎', key: 'P', title: 'Pen' },
  { id: 'highlighter', label: '🖍', key: 'M', title: 'Highlighter' },
  { id: 'text', label: 'T', key: 'T', title: 'Text' },
  { id: 'sticky', label: '▢', key: 'S', title: 'Sticky note' },
  { id: 'frame', label: '⧈', key: 'F', title: 'Frame' },
  { id: 'laser', label: '⦿', key: 'K', title: 'Laser pointer' },
  { id: 'eraser', label: '⌫', key: 'E', title: 'Eraser' },
];

const positions: ToolbarPosition[] = ['top', 'right', 'bottom', 'left'];

export default function Toolbar() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const pos = useStore((s) => s.toolbarPosition);
  const setPos = useStore((s) => s.setToolbarPosition);

  const vertical = pos === 'left' || pos === 'right';
  const containerClass = {
    top: 'left-1/2 top-4 -translate-x-1/2 flex-row',
    bottom: 'left-1/2 bottom-4 -translate-x-1/2 flex-row',
    left: 'left-4 top-1/2 -translate-y-1/2 flex-col',
    right: 'right-4 top-1/2 -translate-y-1/2 flex-col',
  }[pos];

  const cyclePos = () => {
    const i = positions.indexOf(pos);
    setPos(positions[(i + 1) % positions.length]);
  };

  return (
    <div
      className={`absolute z-20 flex ${containerClass} gap-1 rounded-xl bg-white p-1.5 shadow-lg ring-1 ring-black/5`}
    >
      <button
        onClick={cyclePos}
        title={`Dock: ${pos} (click to rotate)`}
        className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
      >
        ⋮⋮
      </button>
      <div className={`${vertical ? 'my-1 h-px w-full' : 'mx-1 h-full w-px'} bg-neutral-200`} />
      {tools.map((t) => (
        <button
          key={t.id}
          onClick={() => setTool(t.id)}
          title={`${t.title} (${t.key})`}
          className={`flex h-9 w-9 items-center justify-center rounded-lg text-lg transition ${
            tool === t.id ? 'bg-indigo-100 text-indigo-700' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
