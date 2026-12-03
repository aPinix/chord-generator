// MIDI notes of the open strings, low string to high string.
// Standard tuning: E2=40, A2=45, D3=50, G3=55, B3=59, E4=64
let openStringMidi: number[] = [40, 45, 50, 55, 59, 64];

/** Retune the guitar. Notes run from the low string to the high string. */
export function setTuning(notes: readonly number[]): void {
  openStringMidi = [...notes];
}

// Note names for MIDI numbers
const NOTE_NAMES = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

// Available guitar types, in the order the instrument list shows them
export const GUITAR_TYPES = {
  acoustic_guitar_nylon: 'Nylon Acoustic',
  acoustic_guitar_steel: 'Steel Acoustic',
  electric_guitar_clean: 'Clean Electric',
  overdriven_guitar: 'Overdriven',
  distortion_guitar: 'Distortion',
  electric_guitar_jazz: 'Jazz Electric',
  electric_guitar_muted: 'Muted Electric',
  guitar_harmonics: 'Harmonics',
  acoustic_guitar_12: '12-String Acoustic',
  electric_bass_finger: 'Bass',
  electric_bass_5: 'Bass (5-String)',
} as const;

export type GuitarType = keyof typeof GUITAR_TYPES;

// Most sounds are a set of samples of their own. These borrow another's:
// a twelve-string is a steel-string doubled, and both basses are one bass.
const SAMPLES: Partial<Record<GuitarType, string>> = {
  acoustic_guitar_12: 'acoustic_guitar_steel',
  electric_bass_5: 'electric_bass_finger',
};

// A twelve-string has two strings to each course. From the low string up:
// the four low courses add a string an octave above, the top two a second
// string at the same pitch.
const TWELVE_STRING_PAIRS = [12, 12, 12, 12, 0, 0];

/** How far above each string its partner sounds, or null for single strings */
function getPairs(): readonly number[] | null {
  return currentGuitarType === 'acoustic_guitar_12'
    ? TWELVE_STRING_PAIRS
    : null;
}

// Soundfont base URL
// MusyngKite is the fuller-sounding of the two sets this host carries
const SOUNDFONT_BASE = 'https://gleitz.github.io/midi-js-soundfonts/MusyngKite';

// Current guitar type (default: nylon acoustic)
let currentGuitarType: GuitarType = 'acoustic_guitar_nylon';
let guitarTypeInitialized = false;

// Initialize guitar type from localStorage (client-side only)
function initGuitarType(): void {
  if (guitarTypeInitialized) return;
  guitarTypeInitialized = true;
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('chord-diagram-guitar');
    if (saved && saved in GUITAR_TYPES) {
      currentGuitarType = saved as GuitarType;
    }
  }
}

export function getGuitarType(): GuitarType {
  initGuitarType();
  return currentGuitarType;
}

export function setGuitarType(type: GuitarType): void {
  initGuitarType();
  if (type !== currentGuitarType) {
    currentGuitarType = type;
    // Clear cache when guitar type changes to load new samples
    audioBufferCache.clear();
    loadingPromises.clear();
  }
}

function getSoundfontUrl(): string {
  return `${SOUNDFONT_BASE}/${SAMPLES[currentGuitarType] ?? currentGuitarType}-mp3`;
}

// Cache for loaded audio buffers
const audioBufferCache = new Map<string, AudioBuffer>();
const loadingPromises = new Map<string, Promise<AudioBuffer | null>>();

// Convert MIDI note number to note name (e.g., 40 -> "E2")
function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const note = NOTE_NAMES[midi % 12];
  return `${note}${octave}`;
}

// Get MIDI note for a string and fret
function getMidiNote(
  stringIndex: number,
  fret: number,
  tuning: readonly number[] = openStringMidi
): number {
  return tuning[stringIndex] + fret;
}

// Load a single note sample
async function loadNote(
  noteName: string,
  ctx: AudioContext
): Promise<AudioBuffer | null> {
  // Check cache first
  const cached = audioBufferCache.get(noteName);
  if (cached) return cached;

  // Check if already loading
  const loading = loadingPromises.get(noteName);
  if (loading) return loading;

  // Start loading
  const loadPromise = (async () => {
    try {
      const response = await fetch(`${getSoundfontUrl()}/${noteName}.mp3`);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      audioBufferCache.set(noteName, audioBuffer);
      return audioBuffer;
    } catch {
      console.warn(`Failed to load note: ${noteName}`);
      return null;
    }
  })();

  loadingPromises.set(noteName, loadPromise);
  return loadPromise;
}

export type StringFret = number | 'X' | 0;

export interface PlayChordOptions {
  strumSpeed?: number; // milliseconds between each string
  duration?: number; // how long each note rings
  /** Play in this tuning (low string first) instead of the guitar's current one */
  tuning?: readonly number[];
}

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    playThroughSilentSwitch();
    audioContext = new AudioContext();
    keepAwake(audioContext);
  }
  return audioContext;
}

/**
 * An iPhone treats a web page's sound as it does a game's: the silent switch
 * mutes it. Say this is an instrument, to be heard like music, and the switch
 * is passed over and only the volume buttons count. The other side of it:
 * music playing from another app stops while this page has the speaker.
 * Safari 16.4 and later; anything else has no such setting and is left as is.
 */
function playThroughSilentSwitch(): void {
  const { audioSession } = navigator as Navigator & {
    audioSession?: { type: string };
  };
  if (!audioSession) return;
  try {
    audioSession.type = 'playback';
  } catch {
    // A browser that knows the setting but not this value: stay as we were
  }
}

// A browser starts the sound switched off, and only a tap or a key press may
// switch it on. On an iPhone a drag does not count, not even as the finger
// lifts, and the sound is switched off again whenever the page is left or
// another app takes the speaker. So the pick, which is only ever dragged,
// cannot start the sound itself: every tap and key press anywhere on the
// page is taken as the chance to.
function keepAwake(ctx: AudioContext): void {
  const wake = () => {
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
    document.addEventListener(type, wake, { capture: true, passive: true });
  }
  ctx.addEventListener('statechange', () => {
    if (ctx.state === 'running') tell('awake');
  });
}

/** How long the browser gets to switch the sound on before a note is let go */
const WAKE_MS = 250;

/**
 * Switch the sound on if it is off, and say whether it is on. A note asked
 * for while it is off is dropped, not kept: the browser would hold every
 * one of them and play them all at once at the next tap.
 */
async function awake(ctx: AudioContext): Promise<boolean> {
  if (ctx.state === 'running') return true;
  const isOn = () => ctx.state === 'running';
  const asked = ctx.resume().then(isOn, () => false);
  const waited = new Promise<boolean>((resolve) => {
    setTimeout(() => resolve(isOn()), WAKE_MS);
  });
  const on = await Promise.race([asked, waited]);
  if (!on) tell('blocked');
  return on;
}

/** Switch the sound on. Only works from a tap or a key press. */
export function wakeSound(): void {
  const ctx = getAudioContext();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

/** `blocked`: a note could not sound. `awake`: the sound came on. */
export type SoundNews = 'blocked' | 'awake';
const soundListeners = new Set<(news: SoundNews) => void>();

function tell(news: SoundNews): void {
  for (const listener of soundListeners) listener(news);
}

/** Hear when a note is lost to the browser's silence, and when sound returns */
export function watchSound(listener: (news: SoundNews) => void): () => void {
  soundListeners.add(listener);
  return () => {
    soundListeners.delete(listener);
  };
}

// Preload common guitar notes for faster playback
export async function preloadGuitarSounds(): Promise<void> {
  const ctx = getAudioContext();
  // Preload notes from fret 0-12 for all strings
  const notesToLoad: string[] = [];
  for (let string = 0; string < openStringMidi.length; string++) {
    for (let fret = 0; fret <= 12; fret++) {
      const midi = getMidiNote(string, fret);
      notesToLoad.push(midiToNoteName(midi));
    }
  }
  // Remove duplicates
  const uniqueNotes = [...new Set(notesToLoad)];
  await Promise.all(uniqueNotes.map((note) => loadNote(note, ctx)));
}

// Everything plays through one chain: a touch of room, then a compressor so
// six strings together stay clean instead of clipping.
let output: AudioNode | null = null;

/** A short, dark burst of decaying noise: the sound of a small room */
function roomImpulse(ctx: AudioContext): AudioBuffer {
  const seconds = 1.1;
  const length = Math.floor(ctx.sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let smoothed = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Smoothing the noise takes the hiss off the top of the reverb
      smoothed += (Math.random() * 2 - 1 - smoothed) * 0.35;
      data[i] = smoothed * (1 - t) ** 3.2;
    }
  }
  return impulse;
}

function getOutput(ctx: AudioContext): AudioNode {
  if (output) return output;

  const input = ctx.createGain();
  input.gain.value = 0.6;

  const reverb = ctx.createConvolver();
  reverb.buffer = roomImpulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.2;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.knee.value = 14;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.25;

  input.connect(compressor);
  input.connect(reverb);
  reverb.connect(wet);
  wet.connect(compressor);
  compressor.connect(ctx.destination);

  output = input;
  return input;
}

// One voice per string: a string can only sound one note, so plucking it
// again cuts its previous note off, as it would on a real guitar. The second
// string of a pair is kept under its own number.
const PARTNER = 100;
const stringVoices = new Map<
  number,
  { source: AudioBufferSourceNode; gain: GainNode }
>();

/** Sound one string. `velocity` runs from 0 to 1. */
function startVoice(
  ctx: AudioContext,
  buffer: AudioBuffer,
  stringIndex: number,
  startTime: number,
  velocity: number,
  duration: number
): AudioBufferSourceNode {
  const previous = stringVoices.get(stringIndex);
  if (previous) {
    previous.gain.gain.cancelScheduledValues(startTime);
    previous.gain.gain.setTargetAtTime(0, startTime, 0.012);
    previous.source.stop(startTime + 0.1);
  }

  const level = Math.min(Math.max(velocity, 0.05), 1);
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  // A soft pluck is duller than a hard one, not just quieter
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2400 + level * level * 13000;
  tone.Q.value = 0.3;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  source.connect(tone);
  tone.connect(gain);
  gain.connect(getOutput(ctx));
  source.start(startTime);
  source.stop(startTime + duration);

  stringVoices.set(stringIndex, { source, gain });
  return source;
}

/**
 * Sound the second string of a pair, where the instrument has pairs. It is
 * struck a hair after its partner, a little softer, and never quite in tune
 * with it: that shimmer is the sound of a twelve-string.
 */
function startPartner(
  ctx: AudioContext,
  stringIndex: number,
  midiNote: number,
  startTime: number,
  velocity: number,
  duration: number
): void {
  const above = getPairs()?.[stringIndex];
  if (above === undefined) return;
  loadNote(midiToNoteName(midiNote + above), ctx).then((buffer) => {
    if (!buffer) return;
    const voice = startVoice(
      ctx,
      buffer,
      stringIndex + PARTNER,
      Math.max(ctx.currentTime, startTime + 0.014),
      velocity * 0.82,
      duration
    );
    voice.detune.value = above === 0 ? 7 : -4;
  });
}

// Play a chord given string/fret positions (low E to high E order)
export function playChord(
  strings: StringFret[],
  options: PlayChordOptions = {}
): void {
  const { strumSpeed = 50, duration = 3, tuning } = options;
  const ctx = getAudioContext();

  awake(ctx).then((on) => {
    if (!on) return;
    const now = ctx.currentTime;
    let struck = 0;

    // Play each string from low E (index 0) to high E (index 5)
    strings.forEach((fret, stringIndex) => {
      // Skip muted strings (X)
      if (fret === 'X') return;

      const midiNote = getMidiNote(stringIndex, fret as number, tuning);
      // No hand strums evenly: the pick digs into the first strings a little
      // harder, and the gaps between strings wander by a few milliseconds
      const planned =
        now + (stringIndex * strumSpeed) / 1000 + (Math.random() - 0.5) * 0.006;
      const velocity = 0.82 - struck * 0.035 + (Math.random() - 0.5) * 0.12;
      struck += 1;

      loadNote(midiToNoteName(midiNote), ctx).then((buffer) => {
        if (!buffer) return;
        startVoice(
          ctx,
          buffer,
          stringIndex,
          Math.max(ctx.currentTime, planned),
          velocity,
          duration
        );
      });
      startPartner(ctx, stringIndex, midiNote, planned, velocity, duration);
    });
  });
}

// Convert UI string order (high E to low E) to audio order (low E to high E)
export function uiStringsToAudioStrings(uiStrings: StringFret[]): StringFret[] {
  return [...uiStrings].reverse();
}

/** Load the samples a chord needs, so the first pluck is not late. */
export function preloadChord(strings: StringFret[]): void {
  const ctx = getAudioContext();
  const pairs = getPairs();
  strings.forEach((fret, stringIndex) => {
    if (fret === 'X') return;
    const midiNote = getMidiNote(stringIndex, fret as number);
    loadNote(midiToNoteName(midiNote), ctx);
    const above = pairs?.[stringIndex];
    if (above) loadNote(midiToNoteName(midiNote + above), ctx);
  });
}

/**
 * Pluck a single string (0 = low string).
 * @param velocity loudness from 0 to 1
 * @param delay seconds from now, used to spread a fast strum
 */
export async function pluckString(
  stringIndex: number,
  fret: StringFret,
  velocity = 0.8,
  delay = 0
): Promise<void> {
  if (fret === 'X') return;

  const ctx = getAudioContext();
  if (!(await awake(ctx))) return;

  const requestedAt = ctx.currentTime;
  const midiNote = getMidiNote(stringIndex, fret as number);
  startPartner(ctx, stringIndex, midiNote, requestedAt + delay, velocity, 3.5);
  const buffer = await loadNote(midiToNoteName(midiNote), ctx);
  if (!buffer) return;

  startVoice(
    ctx,
    buffer,
    stringIndex,
    Math.max(ctx.currentTime, requestedAt + delay),
    velocity,
    3.5
  );
}
