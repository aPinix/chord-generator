import { useCallback, useEffect, useRef, useState } from 'react';

// The app was called G-Chord once, and its keys began with that name.
// Whatever a visitor saved back then is carried over to the new key the
// first time it is looked for, so the rename costs nobody their chords.
const KEY_PREFIX = 'fretmaker-';
const OLD_KEY_PREFIX = 'g-chord-';

/** What is stored under `key`, moving it from the key's old name if need be */
function readStored(key: string): string | null {
  const stored = localStorage.getItem(key);
  if (stored !== null || !key.startsWith(KEY_PREFIX)) return stored;

  const oldKey = OLD_KEY_PREFIX + key.slice(KEY_PREFIX.length);
  const old = localStorage.getItem(oldKey);
  if (old === null) return null;
  localStorage.setItem(key, old);
  localStorage.removeItem(oldKey);
  return old;
}

/**
 * State that is kept in localStorage. The stored value is read after mount,
 * so the server render and the first client render agree.
 */
export function usePersistentState<T>(
  key: string,
  initialValue: T,
  isValid: (value: unknown) => value is T
): [T, (value: T | ((previous: T) => T)) => void] {
  const [state, setState] = useState<T>(initialValue);
  const hydrated = useRef(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: read once on mount
  useEffect(() => {
    try {
      const stored = readStored(key);
      if (stored !== null) {
        const parsed: unknown = JSON.parse(stored);
        if (isValid(parsed)) setState(parsed);
      }
    } catch {
      // Unreadable storage: keep the initial value
    }
    hydrated.current = true;
  }, []);

  const set = useCallback(
    (value: T | ((previous: T) => T)) => {
      setState((previous) => {
        const next =
          typeof value === 'function'
            ? (value as (previous: T) => T)(previous)
            : value;
        if (hydrated.current) {
          try {
            localStorage.setItem(key, JSON.stringify(next));
          } catch {
            // Storage full or blocked: the state still works for this visit
          }
        }
        return next;
      });
    },
    [key]
  );

  return [state, set];
}
