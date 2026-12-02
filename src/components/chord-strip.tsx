'use client';

import { PlusIcon, Trash2Icon, XIcon } from 'lucide-react';
import { useMemo } from 'react';
import {
  chordToStrings,
  formatChordName,
  getPopularChords,
} from '@/lib/chord-data';
import { cn } from '@/lib/utils';
import type { SavedChord, StringState } from '@/types/chord';
import { HoldToConfirmButton } from './hold-to-confirm-button';

/** Saved chords beyond this one have no number key */
export const SAVED_CHORD_HOTKEYS = 9;

interface ChordStripProps {
  saved: SavedChord[];
  /** The saved chord currently on the fretboard, if any */
  activeSavedId: string | null;
  /** What the chord on the fretboard would be saved as */
  currentName: string;
  /** Fret pattern on the fretboard, as "X 0 2 2 1 0" (low string first) */
  currentPattern: string;
  onSave: () => void;
  onSelectSaved: (chord: SavedChord) => void;
  onRemoveSaved: (id: string) => void;
  onClearSaved: () => void;
  onSelectPopular: (strings: StringState[], name: string) => void;
  /** The chords most songs use are guitar shapes: hidden on a bass */
  hasPopular?: boolean;
  className?: string;
}

const chip =
  'flex h-9 shrink-0 cursor-pointer items-center rounded-full text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-stage-foreground pointer-coarse:h-10';

/**
 * One row of chords: your saved ones first, by tap or number key, then the
 * chords most songs use. It scrolls sideways when it runs out of room.
 */
export function ChordStrip({
  saved,
  activeSavedId,
  currentName,
  currentPattern,
  onSave,
  onSelectSaved,
  onRemoveSaved,
  onClearSaved,
  onSelectPopular,
  hasPopular = true,
  className,
}: ChordStripProps) {
  const popular = useMemo(() => getPopularChords(), []);

  return (
    <div
      className={cn(
        // Fades out at both edges, where chords scroll off
        'fb-scroll mx-auto flex w-max max-w-full items-center gap-1.5 overflow-x-auto px-4 py-1 [mask-image:linear-gradient(90deg,transparent,black_1rem,black_calc(100%-1rem),transparent)] sm:px-6',
        className
      )}
    >
      <section aria-label="Saved chords" className="contents">
        <button
          className={cn(
            chip,
            'gap-1.5 bg-(--glass) pr-3.5 pl-2.5 font-medium hover:bg-(--glass-hover) disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-(--glass)'
          )}
          disabled={activeSavedId !== null}
          onClick={onSave}
          type="button"
        >
          <PlusIcon className="size-4" strokeWidth={2} />
          {activeSavedId !== null ? 'Saved' : `Save ${currentName}`}
        </button>

        {saved.map((chord, index) => {
          const isActive = chord.id === activeSavedId;
          const hotkey = index < SAVED_CHORD_HOTKEYS ? index + 1 : null;

          return (
            <div
              className={cn(
                chip,
                'cursor-default',
                isActive
                  ? 'bg-stage-foreground text-stage'
                  : 'bg-(--glass) hover:bg-(--glass-hover)'
              )}
              key={chord.id}
            >
              <button
                aria-label={
                  hotkey
                    ? `${chord.name}, saved chord ${hotkey}`
                    : `${chord.name}, saved chord`
                }
                aria-pressed={isActive}
                className="flex h-full cursor-pointer items-center gap-2 rounded-l-full pr-0.5 pl-1.5 outline-none focus-visible:ring-2 focus-visible:ring-stage-foreground"
                onClick={() => onSelectSaved(chord)}
                type="button"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                    isActive
                      ? 'bg-stage/15 text-stage'
                      : 'bg-stage-foreground/10 text-stage-muted'
                  )}
                >
                  {hotkey ?? '·'}
                </span>
                {chord.name}
              </button>
              <button
                aria-label={`Remove ${chord.name} from saved chords`}
                className={cn(
                  'flex h-full w-8 cursor-pointer items-center justify-center rounded-r-full outline-none focus-visible:ring-2 focus-visible:ring-stage-foreground',
                  isActive
                    ? 'text-stage/70 hover:text-stage'
                    : 'text-stage-muted hover:text-stage-foreground'
                )}
                onClick={() => onRemoveSaved(chord.id)}
                type="button"
              >
                <XIcon className="size-3.5" strokeWidth={2.5} />
              </button>
            </div>
          );
        })}

        {saved.length > 1 && (
          <HoldToConfirmButton
            className="h-9 shrink-0 px-2.5 text-sm font-medium text-stage-muted transition-colors hover:text-stage-foreground focus-visible:ring-stage-foreground pointer-coarse:h-10"
            fillClassName="bg-primary text-primary-foreground"
            icon={Trash2Icon}
            label={`Clear all ${saved.length} saved chords. Press and hold to confirm.`}
            onConfirm={onClearSaved}
          >
            <span className="max-sm:hidden">Hold to clear</span>
          </HoldToConfirmButton>
        )}
      </section>

      {hasPopular && (
        <span
          aria-hidden="true"
          className="mx-1.5 h-5 w-px shrink-0 bg-stage-foreground/20"
        />
      )}

      <section
        aria-label="Popular chords"
        className="contents"
        hidden={!hasPopular}
      >
        {(hasPopular ? popular : []).map((chord) => {
          const name = formatChordName(chord.chordName);
          const isActive = chord.strings === currentPattern;
          return (
            <button
              aria-label={`${name}, frets ${chord.strings}`}
              aria-pressed={isActive}
              className={cn(
                chip,
                'min-w-9 justify-center px-3 pointer-coarse:min-w-10',
                isActive
                  ? 'bg-stage-foreground text-stage'
                  : 'text-stage-foreground/85 hover:bg-(--glass-hover) hover:text-stage-foreground'
              )}
              key={chord.chordName}
              onClick={() => onSelectPopular(chordToStrings(chord), name)}
              type="button"
            >
              {name}
            </button>
          );
        })}
      </section>
    </div>
  );
}
