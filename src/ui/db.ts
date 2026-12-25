// IndexedDB, one store, small helpers. Everything that belongs together is written in one transaction, so a crash can never leave half a morning.
const NAME = 'terrarium',
  STORE = 'kv';
let open: Promise<IDBDatabase> | null = null;
const db = () =>
  (open ??= new Promise((ok, no) => {
    const q = indexedDB.open(NAME, 1);
    q.onupgradeneeded = () => q.result.createObjectStore(STORE);
    q.onsuccess = () => {
      q.result.onversionchange = () => {
        q.result.close();
        open = null;
      };
      ok(q.result);
    };
    q.onerror = () => {
      open = null;
      no(q.error);
    };
  }));
export async function get<T>(k: string): Promise<T | undefined> {
  const d = await db();
  return new Promise((ok, no) => {
    const q = d.transaction(STORE).objectStore(STORE).get(k);
    q.onsuccess = () => ok(q.result as T);
    q.onerror = () => no(q.error);
  });
}
export async function keys(prefix = ''): Promise<string[]> {
  const d = await db();
  return new Promise((ok, no) => {
    const q = d
      .transaction(STORE)
      .objectStore(STORE)
      .getAllKeys(prefix ? IDBKeyRange.bound(prefix, prefix + '\uffff') : undefined);
    q.onsuccess = () => ok(q.result as string[]);
    q.onerror = () => no(q.error);
  });
}
/** all or nothing; undefined deletes */
export async function put(o: Record<string, unknown>): Promise<void> {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(STORE, 'readwrite', { durability: 'strict' }),
      s = t.objectStore(STORE);
    for (const [k, v] of Object.entries(o)) v === undefined ? s.delete(k) : s.put(v, k);
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => no(t.error ?? new Error('The save was interrupted.'));
  });
}
export const wipe = async () => {
  const d = await db();
  await new Promise<void>((ok, no) => {
    const t = d.transaction(STORE, 'readwrite');
    t.objectStore(STORE).clear();
    t.oncomplete = () => ok();
    t.onerror = () => no(t.error);
  });
};
/** which old evenings to let go: two weeks of days, then one a week, then one a month */
export const thin = (days: number[], now: number) =>
  days.filter(d => {
    const a = now - d;
    return a > 14 && !(a <= 98 && d % 7 === 0) && d % 28 !== 0;
  });
export async function persist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist();
    return true;
  } catch {
    return false;
  }
}
export async function used() {
  try {
    return (await navigator.storage.estimate()).usage ?? 0;
  } catch {
    return 0;
  }
}
