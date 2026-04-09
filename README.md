# excal

Real-time collaborative whiteboard. Excalidraw-style hand-drawn shapes with live multi-user sync via shareable room links.

## Quick start
```bash
npm install
npm run dev
```
Client on http://localhost:5173, ws server on ws://localhost:1234.

Click "New Whiteboard" to get a room URL; share it to collaborate live.

## Stack
- React + Vite + TypeScript + Tailwind + Zustand
- Canvas + Rough.js (sketchy rendering) + perfect-freehand
- Yjs + y-websocket (CRDT sync, undo, persistence)
- Node ws server with LevelDB persistence
