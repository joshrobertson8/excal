interface Props {
  presence: { clientId: number; name: string; color: string }[];
  followUserId: number | null;
  selfId: number | null;
  onFollow: (id: number | null) => void;
}

export default function PresenceList({ presence, followUserId, selfId, onFollow }: Props) {
  return (
    <div className="flex -space-x-2">
      {presence.map((p) => {
        const following = followUserId === p.clientId;
        const isSelf = p.clientId === selfId;
        return (
          <button
            key={p.clientId}
            title={isSelf ? `${p.name} (you)` : `Follow ${p.name}`}
            onClick={() => !isSelf && onFollow(following ? null : p.clientId)}
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white ring-2 transition ${
              following ? 'ring-indigo-500 scale-110' : 'ring-white'
            }`}
            style={{ background: p.color }}
          >
            {p.name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
