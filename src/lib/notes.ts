import {
  findLibraryChord,
  formatChordName,
  readShape,
} from '@/lib/chord-data';
import { type RatedChord, rateChordFromNotes } from '@/lib/chord-namer';
import {
  isStandardTuning,
  noteName,
  STANDARD_TUNING,
  type TuningNotes,
} from '@/lib/tunings';
import type { StringState } from '@/types/chord';

// Strings are kept high string first in the UI, tunings low string first
const tuningIndex = (stringIndex: number, tuning: TuningNotes) =>
  tuning.length - 1 - stringIndex;

/** The MIDI note a string sounds at its current fret, or null when muted. */
export function getSoundingMidi(
  stringIndex: number,
  fret: StringState['fret'],
  tuning: TuningNotes = STANDARD_TUNING
): number | null {
  if (fret === 'X') return null;
  return tuning[tuningIndex(stringIndex, tuning)] + fret;
}

/** Sounding note names from the low string to the high string. */
export function getSoundingNotes(
  strings: StringState[],
  tuning: TuningNotes = STANDARD_TUNING,
  flats = false
): (string | null)[] {
  return strings
    .map((s, i) => {
      const midi = getSoundingMidi(i, s.fret, tuning);
      return midi === null ? null : noteName(midi, flats);
    })
    .reverse();
}

/** Open-string names in UI order (high string first). */
export function getStringNames(
  tuning: TuningNotes = STANDARD_TUNING,
  flats = false
): string[] {
  return [...tuning].reverse().map((midi) => noteName(midi, flats));
}

/** Fret numbers from the low string to the high string. */
export function getFretPattern(strings: StringState[]): string[] {
  return strings.map((s) => (s.fret === 'X' ? '×' : String(s.fret))).reverse();
}

/**
 * Name the chord on the fretboard. On a guitar in standard tuning the chord
 * library is checked first, so its shapes keep their familiar names.
 * `standard` is the instrument's own standard tuning.
 *
 * Low open strings nobody would play are left out of the name (see
 * `readShape`), so a C shape reads "C" with the low E still open.
 */
export function detectChord(
  strings: StringState[],
  tuning: TuningNotes = STANDARD_TUNING,
  standard: TuningNotes = STANDARD_TUNING
): string | null {
  // Every string open is a starting point, not a chord worth naming
  if (isStandardTuning(tuning, standard) && strings.every((s) => s.fret === 0))
    return null;

  // The library is of six-string guitar shapes
  const fromLibrary = isStandardTuning(tuning)
    ? findLibraryChord(strings)
    : undefined;
  if (fromLibrary) return formatChordName(fromLibrary.chord.chordName);

  // Otherwise the notes decide: the simplest chord any reading makes, and
  // the shape as given when two readings are as good
  let best: RatedChord | null = null;
  for (const reading of readShape(strings)) {
    const sounding = reading
      .map((s, i) => getSoundingMidi(i, s.fret, tuning))
      .filter((midi): midi is number => midi !== null);
    const rated = rateChordFromNotes(sounding);
    if (rated && (!best || rated.mark < best.mark)) best = rated;
  }
  return best?.name ?? null;
}

/** Split a chord name into its root (with accidental) and the rest. */
export function splitChordName(name: string): { root: string; rest: string } {
  const match = /^([A-G][#b♯♭]?)(.*)$/.exec(name);
  if (!match) return { root: name, rest: '' };
  return { root: match[1], rest: match[2] };
}
