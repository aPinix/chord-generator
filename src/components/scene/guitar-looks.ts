import type { GuitarType } from '@/lib/chord-audio';

/**
 * Which instrument each sound is played on. Kept apart from the 3D code so
 * the page can read it without loading three.js.
 */

export type GuitarKind = 'classical' | 'steel' | 'electric' | 'twelve' | 'bass';

/** The room the guitar is shown in. Each is built in rooms.ts. */
export type RoomSetting =
  | 'den'
  | 'stage'
  | 'studio'
  | 'attic'
  | 'shop'
  | 'loft'
  | 'sunroom'
  | 'cabin'
  | 'shack'
  | 'lounge'
  | 'garage';

export interface GuitarLook {
  kind: GuitarKind;
  room: RoomSetting;
  /** Electric and bass: the lacquer on the body */
  body?: string;
  /** Electric and bass: the pickguard */
  guard?: string;
  /** Bass only: four strings or five */
  strings?: number;
}

const IVORY = '#f5f1e6';
const BLACK = '#1b1b1d';
const TORTOISE = '#4a2016';

export const GUITAR_LOOKS: Record<GuitarType, GuitarLook> = {
  // Nylon strings, slotted headstock, round soundhole
  acoustic_guitar_nylon: { kind: 'classical', room: 'den' },
  // Dreadnought: bronze strings, pin bridge, tortoise pickguard
  acoustic_guitar_steel: { kind: 'steel', room: 'cabin' },
  // The electrics share one body and differ in their finish. Every guitar
  // has a room to itself: no two are shown in the same one.
  electric_guitar_jazz: {
    kind: 'electric',
    room: 'lounge',
    body: '#e9c779',
    guard: BLACK,
  },
  electric_guitar_clean: {
    kind: 'electric',
    room: 'shack',
    body: '#e8344f',
    guard: IVORY,
  },
  electric_guitar_muted: {
    kind: 'electric',
    room: 'studio',
    body: '#8fbfe0',
    guard: IVORY,
  },
  overdriven_guitar: {
    kind: 'electric',
    room: 'garage',
    body: '#f08a2c',
    guard: BLACK,
  },
  distortion_guitar: {
    kind: 'electric',
    room: 'stage',
    body: '#1f1f22',
    guard: TORTOISE,
  },
  guitar_harmonics: {
    kind: 'electric',
    room: 'attic',
    body: '#f3efe4',
    guard: TORTOISE,
  },
  // A dreadnought with twelve strings in six pairs, and a longer head for
  // twelve tuners
  acoustic_guitar_12: { kind: 'twelve', room: 'sunroom' },
  // Long neck, four fat strings, one split pickup: sunburst, in a record shop
  electric_bass_finger: {
    kind: 'bass',
    room: 'shop',
    body: '#c8511f',
    guard: TORTOISE,
    strings: 4,
  },
  // The five-string, in black, in a loft high over the city
  electric_bass_5: {
    kind: 'bass',
    room: 'loft',
    body: '#16171a',
    guard: IVORY,
    strings: 5,
  },
};

/**
 * The colour behind each instrument's picture in the sound menu: one that
 * its body stands out against, and no two alike.
 */
export const GUITAR_TINTS: Record<GuitarType, string> = {
  acoustic_guitar_nylon: '#8fc7a4',
  acoustic_guitar_steel: '#5b8fb9',
  electric_guitar_jazz: '#7b5ea7',
  electric_guitar_clean: '#bfe3f2',
  electric_guitar_muted: '#ffc9a3',
  overdriven_guitar: '#2d3a6b',
  distortion_guitar: '#f2d24b',
  guitar_harmonics: '#3aa6a0',
  acoustic_guitar_12: '#c96f4a',
  electric_bass_finger: '#3d6b57',
  electric_bass_5: '#f29bb2',
};

export const DEFAULT_GUITAR: GuitarType = 'acoustic_guitar_nylon';

/** Two looks are the same instrument when this matches */
export const lookKey = (look: GuitarLook) =>
  `${look.kind}:${look.strings ?? ''}:${look.body ?? ''}:${look.guard ?? ''}`;
