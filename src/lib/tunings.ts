/**
 * A tuning is the open-string MIDI notes, from the lowest string to the
 * highest: six for a guitar, four or five for a bass.
 */
export type TuningNotes = readonly number[];

export interface TuningPreset {
  id: string;
  name: string;
  notes: TuningNotes;
  /** Spell accidentals as flats (E♭) rather than sharps (D♯) */
  flats?: boolean;
}

export const STANDARD_TUNING: TuningNotes = [40, 45, 50, 55, 59, 64];

export const TUNING_PRESETS: readonly TuningPreset[] = [
  { id: 'standard', name: 'Standard', notes: STANDARD_TUNING },
  { id: 'drop-d', name: 'Drop D', notes: [38, 45, 50, 55, 59, 64] },
  {
    id: 'double-drop-d',
    name: 'Double drop D',
    notes: [38, 45, 50, 55, 59, 62],
  },
  { id: 'dadgad', name: 'DADGAD', notes: [38, 45, 50, 55, 57, 62] },
  { id: 'open-d', name: 'Open D', notes: [38, 45, 50, 54, 57, 62] },
  { id: 'open-e', name: 'Open E', notes: [40, 47, 52, 56, 59, 64] },
  { id: 'open-g', name: 'Open G', notes: [38, 43, 50, 55, 59, 62] },
  { id: 'open-a', name: 'Open A', notes: [40, 45, 52, 57, 61, 64] },
  { id: 'open-c', name: 'Open C', notes: [36, 43, 48, 55, 60, 64] },
  {
    id: 'half-step-down',
    name: 'Half step down',
    notes: [39, 44, 49, 54, 58, 63],
    flats: true,
  },
  {
    id: 'whole-step-down',
    name: 'Whole step down',
    notes: [38, 43, 48, 53, 57, 62],
  },
  { id: 'drop-c', name: 'Drop C', notes: [36, 43, 48, 53, 57, 62] },
];

/** A bass sits an octave below the guitar's four low strings */
export const BASS_TUNING: TuningNotes = [28, 33, 38, 43];
/** A five-string adds a low B */
export const BASS5_TUNING: TuningNotes = [23, 28, 33, 38, 43];

export const BASS_TUNING_PRESETS: readonly TuningPreset[] = [
  { id: 'standard', name: 'Standard', notes: BASS_TUNING },
  { id: 'drop-d', name: 'Drop D', notes: [26, 33, 38, 43] },
  {
    id: 'half-step-down',
    name: 'Half step down',
    notes: [27, 32, 37, 42],
    flats: true,
  },
  { id: 'whole-step-down', name: 'Whole step down', notes: [26, 31, 36, 41] },
  { id: 'drop-c', name: 'Drop C', notes: [24, 31, 36, 41] },
  { id: 'bead', name: 'BEAD', notes: [23, 28, 33, 38] },
  { id: 'tenor', name: 'Tenor', notes: [33, 38, 43, 48] },
];

export const BASS5_TUNING_PRESETS: readonly TuningPreset[] = [
  { id: 'standard', name: 'Standard', notes: BASS5_TUNING },
  { id: 'high-c', name: 'High C', notes: [28, 33, 38, 43, 48] },
  { id: 'drop-a', name: 'Drop A', notes: [21, 28, 33, 38, 43] },
  {
    id: 'half-step-down',
    name: 'Half step down',
    notes: [22, 27, 32, 37, 42],
    flats: true,
  },
  {
    id: 'whole-step-down',
    name: 'Whole step down',
    notes: [21, 26, 31, 36, 41],
  },
];

/** How far a string may be retuned from standard, in semitones */
export const TUNING_RANGE = { down: -7, up: 4 } as const;

const SHARP_NAMES = [
  'C',
  'C♯',
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
];
const FLAT_NAMES = [
  'C',
  'D♭',
  'D',
  'E♭',
  'E',
  'F',
  'G♭',
  'G',
  'A♭',
  'A',
  'B♭',
  'B',
];

/** The name of a MIDI note without its octave, e.g. 61 → "C♯" */
export function noteName(midi: number, flats = false): string {
  const names = flats ? FLAT_NAMES : SHARP_NAMES;
  return names[((midi % 12) + 12) % 12];
}

export function isSameTuning(a: readonly number[], b: readonly number[]) {
  return a.length === b.length && a.every((note, i) => note === b[i]);
}

/** The preset matching these notes, if any, among an instrument's own */
export function findTuningPreset(
  notes: readonly number[],
  presets: readonly TuningPreset[] = TUNING_PRESETS
): TuningPreset | undefined {
  return presets.find((preset) => isSameTuning(preset.notes, notes));
}

/** `standard` is the instrument's own standard tuning; a guitar's by default */
export function isStandardTuning(
  notes: readonly number[],
  standard: TuningNotes = STANDARD_TUNING
) {
  return isSameTuning(notes, standard);
}

/** A check that a stored value is a tuning this instrument can take */
export const isValidTuningFor =
  (standard: TuningNotes) =>
  (value: unknown): value is TuningNotes =>
    Array.isArray(value) &&
    value.length === standard.length &&
    value.every(
      (note, i) =>
        Number.isInteger(note) &&
        note >= standard[i] + TUNING_RANGE.down &&
        note <= standard[i] + TUNING_RANGE.up
    );

export const isValidTuning = isValidTuningFor(STANDARD_TUNING);
