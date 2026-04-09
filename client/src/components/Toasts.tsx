interface Toast {
  id: string;
  text: string;
  color: string;
}

export default function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none absolute bottom-20 right-4 z-30 flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="rounded-lg bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-black/5"
          style={{ borderLeft: `3px solid ${t.color}` }}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
