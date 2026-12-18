// A small in-memory cache for rendered public data. One Cloud Run instance,
// five minutes, invalidated on every admin write. No separate service to run.
type Entry = { value: unknown; expires: number };
const g = globalThis as unknown as { __lianwangCache?: Map<string, Entry> };
const store = (g.__lianwangCache ??= new Map<string, Entry>());

export const PUBLIC_TTL_MS = 5 * 60 * 1000;

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  store.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}

export function invalidate(prefix: string) {
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}
