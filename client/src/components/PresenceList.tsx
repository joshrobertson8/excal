interface Props {
  presence: { clientId: number; name: string; color: string }[];
}

export default function PresenceList({ presence }: Props) {
  return (
    <div className="flex -space-x-2">
      {presence.map((p) => (
        <div
          key={p.clientId}
          title={p.name}
          className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white ring-2 ring-white"
          style={{ background: p.color }}
        >
          {p.name.slice(-2).toUpperCase()}
        </div>
      ))}
    </div>
  );
}
