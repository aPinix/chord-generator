import type { GuitarLook } from './guitar-looks';

/**
 * The shape of the neck, in the instrument's own space. Both the 3D model
 * and the buttons laid over it read from here, so they always agree.
 *
 * Units are roughly centimetres on a guitar. `x` runs from the nut towards
 * the bridge, `y` runs across the neck with the high string on the positive
 * side, and `z` rises out of the fretboard.
 *
 * Every instrument is drawn to the same scale length, so frets fall in the
 * same places on all of them. What differs from one to the next is how many
 * strings there are, how far apart, how thick, and how many frets.
 */

// A real neck halves its fret spacing every 12 frets. This one halves every
// 24, so the upper frets stay big enough to press.
const FIRST_FRET = 2.4;
const FRET_RATIO = 2 ** (-1 / 24);

/** Distance from the nut to a fret wire. Fret 0 is the nut. */
export const fretX = (fret: number) =>
  (FIRST_FRET * (1 - FRET_RATIO ** fret)) / (1 - FRET_RATIO);

/** Where a finger sits: between two wires, a touch nearer the higher one */
export const fingerX = (fret: number) =>
  fretX(fret - 1) + (fretX(fret) - fretX(fret - 1)) * 0.54;

export const fretMid = (fret: number) => (fretX(fret - 1) + fretX(fret)) / 2;

export const BRIDGE_X = 60;

/** The open-string buttons stand in a column just behind the nut */
export const OPEN_BUTTON_X = -1.3;

// Strings rise slightly towards the bridge
const STRING_Z_NUT = 0.2;
const STRING_Z_BRIDGE = 0.52;

export const stringZ = (x: number) =>
  STRING_Z_NUT + ((STRING_Z_BRIDGE - STRING_Z_NUT) * x) / BRIDGE_X;

/** Frets with a pearl dot; the twelfth has two */
export const SINGLE_INLAYS = [3, 5, 7, 9, 15, 17, 19, 21] as const;
export const DOUBLE_INLAYS = [12] as const;

interface NeckSpec {
  /** Strings to fret; a pair counts as one */
  strings: number;
  frets: number;
  /** Distance between neighbouring strings at the nut and at the bridge */
  nutPitch: number;
  bridgePitch: number;
  /** Fretboard beyond the outer strings, each side */
  margin: number;
  /** String radii, high string first */
  radii: readonly number[];
  /** The first wound string, counting from the high one */
  woundFrom: number;
  /**
   * A twelve-string: the radius of each string's partner, high string
   * first, and half the gap between the two at the nut and at the bridge.
   */
  pair?: { radii: readonly number[]; nut: number; bridge: number };
}

export interface Neck {
  readonly strings: number;
  readonly frets: number;
  readonly nutPitch: number;
  readonly radii: readonly number[];
  readonly woundFrom: number;
  /** The fretboard runs a little past the last wire */
  readonly end: number;
  /** The partner strings of a twelve-string, or null */
  readonly pair: {
    readonly radii: readonly number[];
    /** Half the gap between a string and its partner at `x` */
    offsetAt: (x: number) => number;
  } | null;
  /** Distance between neighbouring strings at `x` */
  pitchAt: (x: number) => number;
  /** `index` 0 is the high string, as everywhere else in the app */
  stringY: (index: number, x: number) => number;
  /** Half the width of the fretboard at `x` */
  halfWidthAt: (x: number) => number;
}

function makeNeck(spec: NeckSpec): Neck {
  const middle = (spec.strings - 1) / 2;
  const pitchAt = (x: number) =>
    spec.nutPitch + ((spec.bridgePitch - spec.nutPitch) * x) / BRIDGE_X;
  const { pair } = spec;
  return {
    strings: spec.strings,
    frets: spec.frets,
    nutPitch: spec.nutPitch,
    radii: spec.radii,
    woundFrom: spec.woundFrom,
    end: fretX(spec.frets) + 0.85,
    pair: pair
      ? {
          radii: pair.radii,
          offsetAt: (x) => pair.nut + ((pair.bridge - pair.nut) * x) / BRIDGE_X,
        }
      : null,
    pitchAt,
    stringY: (index, x) => (middle - index) * pitchAt(x),
    halfWidthAt: (x) => middle * pitchAt(x) + spec.margin,
  };
}

const GUITAR_RADII = [0.022, 0.026, 0.032, 0.041, 0.051, 0.062] as const;

/** Six strings: every classical, steel-string and electric guitar */
export const GUITAR_NECK = makeNeck({
  strings: 6,
  frets: 21,
  nutPitch: 0.85,
  bridgePitch: 1.2,
  margin: 0.45,
  radii: GUITAR_RADII,
  woundFrom: 3,
});

/** Six pairs on a slightly wider neck. The G and everything below is wound. */
const TWELVE_NECK = makeNeck({
  strings: 6,
  frets: 21,
  nutPitch: 0.94,
  bridgePitch: 1.3,
  margin: 0.5,
  radii: GUITAR_RADII,
  woundFrom: 2,
  // The top two pairs are the same string twice; below them the partner is
  // a thin one, an octave up
  pair: {
    radii: [0.022, 0.026, 0.015, 0.019, 0.025, 0.031],
    nut: 0.12,
    bridge: 0.15,
  },
});

/** Four thick strings, set well apart, and a fret fewer */
const BASS_NECK = makeNeck({
  strings: 4,
  frets: 20,
  nutPitch: 1.02,
  bridgePitch: 1.52,
  margin: 0.55,
  radii: [0.052, 0.072, 0.092, 0.112],
  woundFrom: 0,
});

/** Five, a little closer together, on a broader neck */
const BASS5_NECK = makeNeck({
  strings: 5,
  frets: 20,
  nutPitch: 0.94,
  bridgePitch: 1.4,
  margin: 0.55,
  radii: [0.052, 0.072, 0.092, 0.112, 0.136],
  woundFrom: 0,
});

/** The neck an instrument is built on */
export function neckFor(look: GuitarLook): Neck {
  if (look.kind === 'twelve') return TWELVE_NECK;
  if (look.kind === 'bass') return look.strings === 5 ? BASS5_NECK : BASS_NECK;
  return GUITAR_NECK;
}
