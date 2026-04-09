import { useRef } from 'react';
import ShareButton from './ShareButton';
import PresenceList from './PresenceList';

interface Props {
  presence: { clientId: number; name: string; color: string }[];
  followUserId: number | null;
  selfId: number | null;
  onFollow: (id: number | null) => void;
  onExportPNG: () => void;
  onExportJSON: () => void;
  onImportJSON: (f: File) => void;
  onBringAllHere: () => void;
}

export default function TopBar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
      <div className="flex items-center gap-1 rounded-lg bg-white p-1 shadow ring-1 ring-black/5">
        <button
          className="rounded px-2 py-1 text-xs hover:bg-neutral-100"
          onClick={p.onBringAllHere}
          title="Bring everyone to my view"
        >
          📣
        </button>
        <button
          className="rounded px-2 py-1 text-xs hover:bg-neutral-100"
          onClick={p.onExportPNG}
          title="Export PNG"
        >
          PNG
        </button>
        <button
          className="rounded px-2 py-1 text-xs hover:bg-neutral-100"
          onClick={p.onExportJSON}
          title="Export JSON"
        >
          JSON
        </button>
        <button
          className="rounded px-2 py-1 text-xs hover:bg-neutral-100"
          onClick={() => fileRef.current?.click()}
          title="Import JSON"
        >
          ⭳
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) p.onImportJSON(f);
            e.target.value = '';
          }}
        />
      </div>
      <PresenceList presence={p.presence} followUserId={p.followUserId} selfId={p.selfId} onFollow={p.onFollow} />
      <ShareButton />
    </div>
  );
}
