import { useStore } from '../store';
import type { Tool } from '../types';

const tools: { id: Tool; label: string; key: string }[] = [
  { id: 'select', label: '↖', key: 'V' },
  { id: 'hand', label: '✋', key: 'H' },
  { id: 'rect', label: '▭', key: 'R' },
  { id: 'diamond', label: '◇', key: 'D' },
  { id: 'ellipse', label: '○', key: 'O' },
  { id: 'arrow', label: '→', key: 'A' },
  { id: 'line', label: '—', key: 'L' },
  { id: 'freedraw', label: '✎', key: 'P' },
  { id: 'text', label: 'T', key: 'T' },
  { id: 'eraser', label: '⌫', key: 'E' },
];

export default function Toolbar() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  return (
    <div className="absolute left-1/2 top-4 flex -translate-x-1/2 gap-1 rounded-xl bg-white p-1.5 shadow-lg ring-1 ring-black/5">
      {tools.map((t) => (
        <button
          key={t.id}
          onClick={() => setTool(t.id)}
          title={`${t.id} (${t.key})`}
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
