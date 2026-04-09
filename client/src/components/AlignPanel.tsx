import type { AlignMode } from '../actions';

interface Props {
  count: number;
  onAlign: (m: AlignMode) => void;
  onDistribute: (axis: 'h' | 'v') => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onToggleLock: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export default function AlignPanel(p: Props) {
  if (p.count < 1) return null;
  const Btn = ({ onClick, title, children }: any) => (
    <button
      onClick={onClick}
      title={title}
      className="flex h-8 w-8 items-center justify-center rounded hover:bg-neutral-100 text-neutral-700"
    >
      {children}
    </button>
  );
  return (
    <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 gap-1 rounded-xl bg-white p-1.5 shadow-lg ring-1 ring-black/5">
      {p.count >= 2 && (
        <>
          <Btn onClick={() => p.onAlign('left')} title="Align left">⇤</Btn>
          <Btn onClick={() => p.onAlign('center-h')} title="Align center">↔</Btn>
          <Btn onClick={() => p.onAlign('right')} title="Align right">⇥</Btn>
          <Btn onClick={() => p.onAlign('top')} title="Align top">⤒</Btn>
          <Btn onClick={() => p.onAlign('middle-v')} title="Align middle">↕</Btn>
          <Btn onClick={() => p.onAlign('bottom')} title="Align bottom">⤓</Btn>
          <div className="mx-1 w-px bg-neutral-200" />
        </>
      )}
      {p.count >= 3 && (
        <>
          <Btn onClick={() => p.onDistribute('h')} title="Distribute horizontally">⇔</Btn>
          <Btn onClick={() => p.onDistribute('v')} title="Distribute vertically">⇳</Btn>
          <div className="mx-1 w-px bg-neutral-200" />
        </>
      )}
      <Btn onClick={p.onSendToBack} title="Send to back (⌘⇧[)">⤓▫</Btn>
      <Btn onClick={p.onSendBackward} title="Send backward (⌘[)">▫↓</Btn>
      <Btn onClick={p.onBringForward} title="Bring forward (⌘])">▪↑</Btn>
      <Btn onClick={p.onBringToFront} title="Bring to front (⌘⇧])">⤒▪</Btn>
      <div className="mx-1 w-px bg-neutral-200" />
      <Btn onClick={p.onDuplicate} title="Duplicate (⌘D)">⧉</Btn>
      <Btn onClick={p.onToggleLock} title="Lock/unlock (⌘L)">🔒</Btn>
      <Btn onClick={p.onDelete} title="Delete">🗑</Btn>
    </div>
  );
}
