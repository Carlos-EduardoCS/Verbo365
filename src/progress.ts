import { useEffect, useState } from 'react';
import { cloud } from './cloud.ts';
import { chapterTotal, type Chapter } from './plan.ts';

const storageKey = (year: number) => `vereda:leitura:v1:${year}`;
const accountKey = (owner: string, year: number) => `verbo365:${owner}:${year}`;
type Changes = Record<number, boolean>;

function accountCache(owner: string, year: number) {
  const pending: Changes = {};
  try {
    const data = JSON.parse(localStorage.getItem(accountKey(owner, year)) ?? '{}');
    for (const [key, mark] of Object.entries(data.pending ?? {})) {
      const id = Number(key);
      if (Number.isInteger(id) && id >= 1 && id <= chapterTotal && typeof mark === 'boolean') {
        pending[id] = mark;
      }
    }
    return { read: decodeProgress(JSON.stringify(data.read)), pending, unavailable: false };
  } catch {
    return { read: new Set<number>(), pending, unavailable: true };
  }
}

function saveAccount(owner: string, year: number, read: Set<number>, pending: Changes) {
  localStorage.setItem(accountKey(owner, year), JSON.stringify({ read: [...read], pending }));
}

// Cada capítulo é independente. Uma marcação offline não substitui o ano inteiro de outro celular.
export function clearSyncedCache(owner: string) {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(`verbo365:${owner}:`)) continue;
    const year = Number(key.split(':').at(-1));
    const cache = accountCache(owner, year);
    if (!cache.unavailable && !Object.keys(cache.pending).length) localStorage.removeItem(key);
  }
}

async function syncAccount(owner: string, year: number, active: () => boolean) {
  async function flush() {
    const client = cloud!;
    async function checkSession() {
      const { data } = await client.auth.getSession();
      if (!active() || data.session?.user.id !== owner) throw new Error('Sessão alterada');
    }
    await checkSession();
    const prefix = `verbo365:${owner}:`;
    const years = Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => Number(key.slice(prefix.length)))
      .filter((value) => Number.isInteger(value) && value >= 1 && value <= 9999);

    for (const plan of years) {
      const snapshot = accountCache(owner, plan).pending;
      const ids = Object.keys(snapshot).map(Number);
      if (!ids.length) continue;
      const add = ids.filter((id) => snapshot[id]);
      const remove = ids.filter((id) => !snapshot[id]);
      if (add.length) {
        await client.from('read_chapters').upsert(
          add.map((chapter) => ({ owner_id: owner, plan_year: plan, chapter })),
          { ignoreDuplicates: true },
        ).throwOnError();
      }
      for (let offset = 0; offset < remove.length; offset += 150) {
        await client.from('read_chapters').delete().eq('owner_id', owner).eq('plan_year', plan)
          .in('chapter', remove.slice(offset, offset + 150)).throwOnError();
      }
      await checkSession();
      const latest = accountCache(owner, plan);
      for (const id of ids) {
        if (latest.pending[id] === snapshot[id]) delete latest.pending[id];
      }
      saveAccount(owner, plan, latest.read, latest.pending);
    }
    await checkSession();
    const { data } = await client.rpc('year_progress', { plan: year }).throwOnError();
    await checkSession();
    if (!Array.isArray(data)) throw new Error('Progresso indisponível');
    const read = decodeProgress(JSON.stringify(data));
    const { pending } = accountCache(owner, year);
    for (const [key, mark] of Object.entries(pending)) {
      if (mark) read.add(Number(key));
      else read.delete(Number(key));
    }
    saveAccount(owner, year, read, pending);
    return read;
  }
  return navigator.locks ? navigator.locks.request('verbo365:' + owner, flush) : flush();
}

function decodeProgress(value: string | null): Set<number> {
  try {
    const ids: unknown = JSON.parse(value ?? '[]');
    if (Array.isArray(ids)) {
      return new Set(ids.filter((id) => Number.isInteger(id) && id >= 1 && id <= chapterTotal));
    }
  } catch {
    // A malformed value is treated as an empty plan.
  }
  return new Set();
}

export function loadProgress(year: number) {
  try {
    return { read: decodeProgress(localStorage.getItem(storageKey(year))), unavailable: false };
  } catch {
    return { read: new Set<number>(), unavailable: true };
  }
}

export function useProgress(initialYear: number, owner?: string) {
  const [sync, setSync] = useState<'local' | 'pending' | 'saved' | 'error'>(owner ? 'pending' : 'local');
  const [revision, setRevision] = useState(0);
  const load = (value: number) => owner ? accountCache(owner, value) : loadProgress(value);
  const [year, setYear] = useState(initialYear);
  const [progress, setProgress] = useState(() => load(initialYear));
  const [unsaved, setUnsaved] = useState(new Map<number, { read: Set<number>; pending: Changes }>());

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      const key = owner ? accountKey(owner, year) : storageKey(year);
      if (!unsaved.has(year) && (event.key === key || event.key === null)) {
        setProgress(load(year));
      }
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [year, unsaved, owner]);

  useEffect(() => {
    if (!owner || !cloud || unsaved.has(year)) return;
    let active = true;
    async function refresh() {
      if (!owner || !active) return;
      try {
        const read = await syncAccount(owner, year, () => active);
        if (active) {
          setProgress({ read, unavailable: false });
          setSync('saved');
        }
      } catch {
        if (active) setSync('error');
      }
    }
    const timer = window.setTimeout(refresh, 180);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [owner, year, revision, unsaved]);

  function selectYear(next: number) {
    if (next === year) return;
    setYear(next);
    const cached = unsaved.get(next);
    setProgress(cached ? { read: cached.read, unavailable: true } : load(next));
    if (owner) setSync('pending');
  }

  function markChapters(chapters: readonly Pick<Chapter, 'id'>[], mark: boolean) {
    const latest = load(year);
    const read = new Set(progress.unavailable || latest.unavailable ? progress.read : latest.read);
    for (const { id } of chapters) {
      if (mark) read.add(id);
      else read.delete(id);
    }

    const pending = { ...unsaved.get(year)?.pending };
    for (const { id } of chapters) pending[id] = mark;
    try {
      if (owner) {
        saveAccount(owner, year, read, { ...accountCache(owner, year).pending, ...pending });
        setSync('pending');
        setRevision((value) => value + 1);
      } else {
        localStorage.setItem(storageKey(year), JSON.stringify([...read]));
      }
      if (unsaved.has(year)) {
        const remaining = new Map(unsaved);
        remaining.delete(year);
        setUnsaved(remaining);
      }
      setProgress({ read, unavailable: false });
    } catch {
      setUnsaved(new Map(unsaved).set(year, { read, pending }));
      if (owner) setSync('error');
      setProgress({ read, unavailable: true });
    }
  }

  return { year, selectYear, markChapters, sync, retry: () => setRevision((v) => v + 1), ...progress };
}
