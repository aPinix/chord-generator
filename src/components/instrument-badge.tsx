'use client';

import { Volume2Icon } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';
import type { GuitarType } from '@/lib/chord-audio';
import { cn } from '@/lib/utils';
import { GUITAR_LOOKS, GUITAR_TINTS, lookKey } from './scene/guitar-looks';

// Pictures of the instruments, by look. They are taken once, a little after
// the page has settled, from the models the scene itself shows.
const portraits = new Map<string, string>();
const listeners = new Set<() => void>();
let hasStarted = false;

/** Long enough for the scene to load and fly in first */
const START_AFTER_MS = 2500;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function start(first: GuitarType) {
  if (hasStarted) return;
  hasStarted = true;
  window.setTimeout(async () => {
    try {
      const { takePortraits } = await import('./scene/guitar-portrait');
      // The instrument in hand first, then the rest in the menu's order
      const types = Object.keys(GUITAR_LOOKS) as GuitarType[];
      const jobs = [first, ...types.filter((type) => type !== first)].map(
        (type) => ({
          key: lookKey(GUITAR_LOOKS[type]),
          look: GUITAR_LOOKS[type],
        })
      );
      takePortraits(jobs, (key, url) => {
        portraits.set(key, url);
        for (const listener of listeners) listener();
      });
    } catch {
      // No WebGL: the circles keep their plain icon
    }
  }, START_AFTER_MS);
}

interface InstrumentBadgeProps {
  type: GuitarType;
  className?: string;
}

/**
 * The instrument itself in a coloured circle. It is drawn larger than the
 * circle, so the head and the end of the body reach past its edge.
 */
export function InstrumentBadge({ type, className }: InstrumentBadgeProps) {
  const key = lookKey(GUITAR_LOOKS[type]);
  const url = useSyncExternalStore(
    subscribe,
    () => portraits.get(key),
    () => undefined
  );
  useEffect(() => start(type), [type]);

  return (
    <span
      aria-hidden
      className={cn(
        'relative flex size-7 shrink-0 items-center justify-center rounded-full',
        className
      )}
      style={{ backgroundColor: GUITAR_TINTS[type] }}
    >
      {url ? (
        // biome-ignore lint/performance/noImgElement: a picture made in the page, not a file to optimise
        <img
          alt=""
          className="pointer-events-none absolute top-1/2 left-1/2 size-[168%] max-w-none -translate-1/2 drop-shadow-[0_1px_1.5px_rgb(0_0_0/40%)]"
          draggable={false}
          src={url}
        />
      ) : (
        <Volume2Icon className="size-3.5 text-white!" />
      )}
    </span>
  );
}
