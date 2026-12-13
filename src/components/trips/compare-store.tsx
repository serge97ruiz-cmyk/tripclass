"use client";

import { useCallback, useSyncExternalStore } from "react";

export interface CompareItem {
  id: string;
  name: string;
  slug: string;
}

export const MAX_COMPARE = 3;
const KEY = "tripclass:compare";
const listeners = new Set<() => void>();
let cache: { raw: string | null; items: CompareItem[] } = { raw: null, items: [] };

function read(): CompareItem[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(KEY);
  if (raw === cache.raw) return cache.items;
  let items: CompareItem[] = [];
  try {
    const parsed = JSON.parse(raw ?? "[]");
    if (Array.isArray(parsed)) {
      items = parsed
        .filter((x): x is CompareItem => typeof x?.id === "string" && typeof x?.name === "string" && typeof x?.slug === "string")
        .slice(0, MAX_COMPARE);
    }
  } catch {
    items = [];
  }
  cache = { raw, items };
  return items;
}

function write(items: CompareItem[]) {
  window.localStorage.setItem(KEY, JSON.stringify(items));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const EMPTY: CompareItem[] = [];

/** Trips selected for comparison, persisted in localStorage and synced across tabs. */
export function useCompare() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  const toggle = useCallback((item: CompareItem) => {
    const current = read();
    if (current.some((i) => i.id === item.id)) write(current.filter((i) => i.id !== item.id));
    else if (current.length < MAX_COMPARE) write([...current, item]);
  }, []);
  const remove = useCallback((id: string) => write(read().filter((i) => i.id !== id)), []);
  const clear = useCallback(() => write([]), []);
  return { items, toggle, remove, clear, has: (id: string) => items.some((i) => i.id === id), full: items.length >= MAX_COMPARE };
}
