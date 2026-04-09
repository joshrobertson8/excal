import { useStore } from '../store';
import type { Element } from '../types';

const strokeColors = ['#1e1e1e', '#e03131', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5'];
const fillColors = ['transparent', '#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99', '#eebefa', '#fff9b0'];

interface Props {
  selection: string[];
  elements: Element[];
  onUpdate: (id: string, patch: Partial<Element>) => void;
}

export default function PropertiesPanel({ selection, elements, onUpdate }: Props) {
  const style = useStore((s) => s.style);
  const setStyle = useStore((s) => s.setStyle);
  const toolbarPosition = useStore((s) => s.toolbarPosition);

  const selected = elements.filter((e) => selection.includes(e.id));
  const target = selected[0];

  const apply = (patch: Partial<Element>) => {
    if (selected.length) selected.forEach((el) => onUpdate(el.id, patch));
    else setStyle(patch as any);
  };

  const current: any = target || style;

  // offset from toolbar position
  const posClass =
    toolbarPosition === 'left'
      ? 'left-20 top-4'
      : toolbarPosition === 'right'
      ? 'right-20 top-4'
      : toolbarPosition === 'bottom'
      ? 'left-4 bottom-20'
      : 'left-4 top-20';

  return (
    <div className={`absolute ${posClass} z-10 w-56 rounded-xl bg-white p-4 shadow-lg ring-1 ring-black/5 max-h-[80vh] overflow-y-auto`}>
      <div className="mb-1 text-xs font-semibold text-neutral-500">Stroke</div>
      <div className="mb-3 flex gap-1.5">
        {strokeColors.map((c) => (
          <button
            key={c}
            onClick={() => apply({ stroke: c })}
            className={`h-6 w-6 rounded border ${current.stroke === c ? 'ring-2 ring-indigo-500' : ''}`}
            style={{ background: c }}
          />
        ))}
      </div>
      <div className="mb-1 text-xs font-semibold text-neutral-500">Fill</div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {fillColors.map((c) => (
          <button
            key={c}
            onClick={() => apply({ fill: c })}
            className={`h-6 w-6 rounded border ${current.fill === c ? 'ring-2 ring-indigo-500' : ''}`}
            style={{ background: c === 'transparent' ? 'repeating-linear-gradient(45deg,#eee,#eee 4px,#fff 4px,#fff 8px)' : c }}
          />
        ))}
      </div>
      <div className="mb-1 text-xs font-semibold text-neutral-500">Stroke width</div>
      <div className="mb-3 flex gap-1.5">
        {[1, 2, 4, 8].map((w) => (
          <button
            key={w}
            onClick={() => apply({ strokeWidth: w })}
            className={`flex h-7 flex-1 items-center justify-center rounded border ${current.strokeWidth === w ? 'bg-indigo-100 ring-1 ring-indigo-500' : ''}`}
          >
            <div style={{ width: 18, height: w, background: '#1e1e1e', borderRadius: 2 }} />
          </button>
        ))}
      </div>
      <div className="mb-1 text-xs font-semibold text-neutral-500">Style</div>
      <div className="mb-3 flex gap-1.5">
        {(['solid', 'dashed', 'dotted'] as const).map((s) => (
          <button
            key={s}
            onClick={() => apply({ strokeStyle: s })}
            className={`h-7 flex-1 rounded border text-xs ${current.strokeStyle === s ? 'bg-indigo-100 ring-1 ring-indigo-500' : ''}`}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="mb-1 text-xs font-semibold text-neutral-500">Sloppiness</div>
      <div className="mb-3 flex gap-1.5">
        {[0, 1.5, 3].map((r, i) => (
          <button
            key={r}
            onClick={() => apply({ roughness: r })}
            className={`h-7 flex-1 rounded border text-xs ${current.roughness === r ? 'bg-indigo-100 ring-1 ring-indigo-500' : ''}`}
          >
            {['clean', 'rough', 'wild'][i]}
          </button>
        ))}
      </div>
      <div className="mb-1 text-xs font-semibold text-neutral-500">Corners</div>
      <div className="mb-3 flex gap-1.5">
        {[0, 8, 20].map((r) => (
          <button
            key={r}
            onClick={() => apply({ rx: r })}
            className={`h-7 flex-1 rounded border text-xs ${(current.rx || 0) === r ? 'bg-indigo-100 ring-1 ring-indigo-500' : ''}`}
          >
            {r === 0 ? 'sharp' : r === 8 ? 'round' : 'pill'}
          </button>
        ))}
      </div>
      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-neutral-500">
        <span>Opacity</span>
        <span>{Math.round((current.opacity ?? 1) * 100)}%</span>
      </div>
      <input
        type="range"
        min={0.1}
        max={1}
        step={0.05}
        value={current.opacity ?? 1}
        onChange={(e) => apply({ opacity: parseFloat(e.target.value) })}
        className="mb-3 w-full"
      />
      {(target?.type === 'text' || target?.type === 'sticky') && (
        <>
          <div className="mb-1 text-xs font-semibold text-neutral-500">Font size</div>
          <div className="flex gap-1.5">
            {[14, 20, 28, 40].map((s) => (
              <button
                key={s}
                onClick={() => apply({ fontSize: s })}
                className={`h-7 flex-1 rounded border text-xs ${current.fontSize === s ? 'bg-indigo-100 ring-1 ring-indigo-500' : ''}`}
              >
                {s}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
