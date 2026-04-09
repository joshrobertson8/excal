import { useNavigate } from 'react-router-dom';
import { nanoid } from 'nanoid';

export default function Home() {
  const nav = useNavigate();
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#f8f9fb]">
      <div className="text-center">
        <h1 className="text-5xl font-bold text-neutral-800" style={{ fontFamily: "'Comic Sans MS', cursive" }}>
          excal
        </h1>
        <p className="mt-2 text-neutral-500">Real-time collaborative whiteboard</p>
        <button
          onClick={() => nav(`/r/${nanoid(10)}`)}
          className="mt-8 rounded-lg bg-indigo-600 px-6 py-3 font-medium text-white shadow hover:bg-indigo-700"
        >
          New whiteboard
        </button>
      </div>
    </div>
  );
}
