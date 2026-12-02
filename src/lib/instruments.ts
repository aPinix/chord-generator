import type { GuitarType } from '@/lib/chord-audio';
import {
  BASS5_TUNING,
  BASS5_TUNING_PRESETS,
  BASS_TUNING,
  BASS_TUNING_PRESETS,
  STANDARD_TUNING,
  TUNING_PRESETS,
  type TuningNotes,
  type TuningPreset,
} from '@/lib/tunings';

/**
 * What is being played: how many strings there are to fret, how they are
 * tuned, and whether a guitarist's chord shapes fit it. Every sound in the
 * sound menu belongs to one of these.
 */

/** Instruments with the same number of strings share a fretboard and a tuning */
export type StringFamily = 'six' | 'five' | 'four';

export interface Instrument {
  family: StringFamily;
  /** Strings to fret. A twelve-string has six: each is a pair, fretted as one. */
  strings: number;
  /** What to call it in a sentence */
  noun: 'guitar' | 'bass';
  standard: TuningNotes;
  presets: readonly TuningPreset[];
  /** The chord library, the search and the row of popular chords apply */
  hasChordLibrary: boolean;
}

const GUITAR: Instrument = {
  family: 'six',
  strings: 6,
  noun: 'guitar',
  standard: STANDARD_TUNING,
  presets: TUNING_PRESETS,
  hasChordLibrary: true,
};

const BASS: Instrument = {
  family: 'four',
  strings: 4,
  noun: 'bass',
  standard: BASS_TUNING,
  presets: BASS_TUNING_PRESETS,
  hasChordLibrary: false,
};

const BASS5: Instrument = {
  family: 'five',
  strings: 5,
  noun: 'bass',
  standard: BASS5_TUNING,
  presets: BASS5_TUNING_PRESETS,
  hasChordLibrary: false,
};

export const INSTRUMENTS: Record<StringFamily, Instrument> = {
  six: GUITAR,
  five: BASS5,
  four: BASS,
};

/** The instrument a sound is played on */
export function instrumentFor(type: GuitarType): Instrument {
  if (type === 'electric_bass_finger') return BASS;
  if (type === 'electric_bass_5') return BASS5;
  // A twelve-string is fretted, tuned and named exactly as a six-string is
  return GUITAR;
}
