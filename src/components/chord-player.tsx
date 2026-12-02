'use client';

import { PlayIcon } from 'lucide-react';
import { useHotkey } from '@/hooks/use-hotkey';
import { AndTooltip } from './and/and-tooltip';

export const STRUM_SPEED = { normal: 50, slow: 200 } as const;

interface ChordPlayerProps {
  /** Called with the milliseconds between strings */
  onStrum: (speed: number) => void;
}

/** Pressed buttons here change colour rather than shrink. */
export function ChordPlayer({ onStrum }: ChordPlayerProps) {
  // Space strums; S is the same strum taken slowly
  useHotkey('s', () => onStrum(STRUM_SPEED.slow));

  return (
    <>
      <AndTooltip
        asChild
        shortcut="Space"
        trigger={
          <button
            aria-keyshortcuts="Space"
            className="flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-stage-foreground pr-4.5 pl-3.5 text-sm font-semibold text-stage transition-colors outline-none focus-visible:ring-2 focus-visible:ring-stage-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-transparent active:bg-stage-foreground/80 sm:pointer-coarse:h-11"
            onClick={() => onStrum(STRUM_SPEED.normal)}
            type="button"
          >
            <PlayIcon className="size-4 fill-current" strokeWidth={2} />
            Strum
          </button>
        }
      >
        Strum the chord
      </AndTooltip>
      <AndTooltip
        asChild
        shortcut="S"
        trigger={
          <button
            aria-keyshortcuts="S"
            aria-label="Strum slowly"
            className="h-10 shrink-0 cursor-pointer rounded-full px-3.5 text-sm font-medium text-stage-foreground transition-colors outline-none hover:bg-(--glass-hover) focus-visible:ring-2 focus-visible:ring-stage-foreground active:bg-stage-foreground/15 sm:pointer-coarse:h-11"
            onClick={() => onStrum(STRUM_SPEED.slow)}
            type="button"
          >
            Slow
          </button>
        }
      >
        Strum slowly
      </AndTooltip>
    </>
  );
}
