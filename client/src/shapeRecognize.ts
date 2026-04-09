import type { Element } from './types';

// Attempt to recognize a simple shape from a freedraw stroke (absolute world points).
// Returns a new element (rect/ellipse/line) if confident, else null.
export function recognize(points: [number, number][], base: Element): Element | null {
  if (points.length < 8) return null;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = maxX - minX, h = maxY - minY;
  if (w < 10 && h < 10) return null;

  // Total path length
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  const diag = Math.hypot(w, h);

  // Line: low aspect + path length close to endpoint distance
  const end = Math.hypot(points[points.length - 1][0] - points[0][0], points[points.length - 1][1] - points[0][1]);
  if (end / len > 0.9 && Math.min(w, h) < Math.max(w, h) * 0.15) {
    return { ...base, type: 'line', x: points[0][0], y: points[0][1], w: points[points.length - 1][0] - points[0][0], h: points[points.length - 1][1] - points[0][1], points: undefined };
  }

  // Closed shape: start close to end
  const closed = Math.hypot(points[points.length - 1][0] - points[0][0], points[points.length - 1][1] - points[0][1]) < diag * 0.25;
  if (!closed) return null;

  // Rectangle vs ellipse: sample points' distance from center
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const rx = w / 2, ry = h / 2;
  let rectErr = 0, ellErr = 0;
  for (const [px, py] of points) {
    // distance from bounding rect perimeter
    const dxL = Math.abs(px - minX), dxR = Math.abs(px - maxX);
    const dyT = Math.abs(py - minY), dyB = Math.abs(py - maxY);
    const distRect = Math.min(dxL, dxR, dyT, dyB);
    rectErr += distRect;
    // ellipse residual
    const nx = (px - cx) / rx, ny = (py - cy) / ry;
    const r = Math.hypot(nx, ny);
    ellErr += Math.abs(r - 1) * Math.min(rx, ry);
  }
  rectErr /= points.length;
  ellErr /= points.length;
  const thresh = diag * 0.08;
  if (rectErr < ellErr && rectErr < thresh) {
    return { ...base, type: 'rect', x: minX, y: minY, w, h, points: undefined };
  }
  if (ellErr < thresh) {
    return { ...base, type: 'ellipse', x: minX, y: minY, w, h, points: undefined };
  }
  return null;
}
