// The "Needs attention" strip and the tabs ask for the same window; share one request per key for a minute.
const memo = new Map<string, { at: number; p: Promise<any> }>();

export function cached<T>(key: string, fn: () => Promise<T>, ttlMs = 60_000): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.p;
  const p = fn().catch(e => { memo.delete(key); throw e; });
  memo.set(key, { at: Date.now(), p });
  return p;
}
