import type { Element } from './types';

let local: Element[] = [];

export function setClipboard(els: Element[]) {
  local = els.map((e) => ({ ...e }));
  try {
    navigator.clipboard.writeText(JSON.stringify({ __excal: true, elements: local })).catch(() => {});
  } catch {}
}

export async function getClipboard(): Promise<Element[]> {
  try {
    const txt = await navigator.clipboard.readText();
    const parsed = JSON.parse(txt);
    if (parsed && parsed.__excal && Array.isArray(parsed.elements)) return parsed.elements;
  } catch {}
  return local;
}
