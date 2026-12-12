type CacheEntry = {
  value: unknown;
  expiresAt: number;
};

const DEFAULT_TTL_MS = 30_000;
const MAX_ENTRIES = 300;

const store = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();

function prune(now: number) {
  if (store.size < MAX_ENTRIES) return;

  for (const [key, entry] of store) {
    if (entry.expiresAt <= now) store.delete(key);
  }

  while (store.size >= MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

/**
 * Tiny in-process read cache for shared, non-user-specific queries.
 * Writes invalidate it automatically through the Prisma middleware in lib/prisma.ts.
 */
export async function cachedQuery<T>(
  key: string,
  query: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS
): Promise<T> {
  const now = Date.now();
  const entry = store.get(key);

  if (entry && entry.expiresAt > now) {
    return entry.value as T;
  }

  const pending = inFlight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const promise = query()
    .then((value) => {
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
      prune(Date.now());
      return value;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

export function invalidateCachedQueries() {
  store.clear();
  inFlight.clear();
}
