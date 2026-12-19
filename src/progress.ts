import { useEffect, useState } from 'react';
import { chapterTotal, type Chapter } from './plan.ts';

const storageKey = (year: number) => `vereda:leitura:v1:${year}`;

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

function loadProgress(year: number) {
  try {
    return { read: decodeProgress(localStorage.getItem(storageKey(year))), unavailable: false };
  } catch {
    return { read: new Set<number>(), unavailable: true };
  }
}

export function useProgress(initialYear: number) {
  const [year, setYear] = useState(initialYear);
  const [progress, setProgress] = useState(() => loadProgress(initialYear));
  const [unsaved, setUnsaved] = useState(new Map<number, Set<number>>());

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (!unsaved.has(year) && (event.key === storageKey(year) || event.key === null)) {
        setProgress(loadProgress(year));
      }
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [year, unsaved]);

  function selectYear(next: number) {
    if (next === year) return;
    setYear(next);
    const cached = unsaved.get(next);
    setProgress(cached ? { read: cached, unavailable: true } : loadProgress(next));
  }

  function markChapters(chapters: readonly Chapter[], mark: boolean) {
    const latest = loadProgress(year);
    const read = new Set(progress.unavailable || latest.unavailable ? progress.read : latest.read);
    for (const { id } of chapters) {
      if (mark) read.add(id);
      else read.delete(id);
    }

    try {
      localStorage.setItem(storageKey(year), JSON.stringify([...read]));
      if (unsaved.has(year)) {
        const remaining = new Map(unsaved);
        remaining.delete(year);
        setUnsaved(remaining);
      }
      setProgress({ read, unavailable: false });
    } catch {
      setUnsaved(new Map(unsaved).set(year, read));
      setProgress({ read, unavailable: true });
    }
  }

  return { year, selectYear, markChapters, ...progress };
}
