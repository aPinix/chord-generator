'use client';

import {
  EraserIcon,
  EyeIcon,
  EyeOffIcon,
  type LucideIcon,
  Redo2Icon,
  SearchIcon,
  Undo2Icon,
  WandSparklesIcon,
  XIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { APP_NAME } from '@/config/variables.config';
import { useHistory } from '@/hooks/use-history';
import { isTextField, useHotkey } from '@/hooks/use-hotkey';
import { usePersistentState } from '@/hooks/use-persistent-state';
import {
  playChord,
  pluckString,
  preloadChord,
  setTuning,
} from '@/lib/chord-audio';
import {
  chordToStrings,
  findLibraryChord,
  findLibraryChordByName,
  formatChordName,
  stringsToPattern,
} from '@/lib/chord-data';
import { glassPanel } from '@/lib/glass';
import { instrumentFor, type StringFamily } from '@/lib/instruments';
import {
  detectChord,
  getFretPattern,
  getSoundingNotes,
  getStringNames,
  splitChordName,
} from '@/lib/notes';
import {
  BASS_TUNING,
  BASS5_TUNING,
  findTuningPreset,
  isStandardTuning,
  isValidTuning,
  isValidTuningFor,
  STANDARD_TUNING,
  type TuningNotes,
} from '@/lib/tunings';
import { cn } from '@/lib/utils';
import type { SavedChord, StringState } from '@/types/chord';
import { AndTooltip } from './and/and-tooltip';
import { ChordDiagram } from './chord-diagram';
import { ChordPlayer, STRUM_SPEED } from './chord-player';
import { ChordSearch } from './chord-search';
import { ChordStrip, SAVED_CHORD_HOTKEYS } from './chord-strip';
import { DiagramGlyph } from './glyphs';
import type { Strum } from './guitar-fretboard';
import { SoundSelect, TuningMenu } from './guitar-setup';
import { Header, HeaderTagline } from './layout/header';
import { PickIcon } from './pick-icon';
import { DEFAULT_GUITAR, GUITAR_LOOKS } from './scene/guitar-looks';
import { GuitarScene } from './scene/guitar-scene';
import { SceneHelp } from './scene-help';
import { SoundNotice } from './sound-notice';
import { ThemeModeSelector } from './theme/theme-mode-selector';
import { ZenMode } from './zen-mode';

interface ChordState {
  strings: StringState[];
  customName: string;
  useCustom: boolean;
}

/** Nothing on the fretboard: every string open */
const blankChord = (strings: number): ChordState => ({
  strings: Array.from({ length: strings }, () => ({
    fret: 0,
    finger: undefined,
  })),
  customName: '',
  useCustom: false,
});

// Instruments with different numbers of strings each keep a fretboard, an
// undo history and a tuning of their own, so going over to the bass and back
// loses nothing
const BLANK: Record<StringFamily, ChordState> = {
  six: blankChord(6),
  five: blankChord(5),
  four: blankChord(4),
};

const TUNING_STORAGE_KEY = 'fretmaker-tuning';
const BASS_TUNING_STORAGE_KEY = 'fretmaker-tuning-bass';
const BASS5_TUNING_STORAGE_KEY = 'fretmaker-tuning-bass5';
const isValidBassTuning = isValidTuningFor(BASS_TUNING);
const isValidBass5Tuning = isValidTuningFor(BASS5_TUNING);

// The Diagram button draws the eye now and then: first soon after the page
// settles, then every half minute, and not straight after the sheet has
// been open.
const NUDGE_FIRST_MS = 8000;
const NUDGE_EVERY_MS = 30_000;
const NUDGE_REST_MS = 45_000;
/** Longer than the pulse itself: clears it where no animation ran to end it */
const NUDGE_LASTS_MS = 3000;
const SAVED_CHORDS_STORAGE_KEY = 'fretmaker-saved-chords';
const SHOW_NAME_STORAGE_KEY = 'fretmaker-show-name';
const LEFT_HANDED_STORAGE_KEY = 'fretmaker-left-handed';

const isBoolean = (value: unknown): value is boolean =>
  typeof value === 'boolean';

const isSavedChordList = (value: unknown): value is SavedChord[] =>
  Array.isArray(value) &&
  value.every(
    (chord) =>
      typeof chord === 'object' &&
      chord !== null &&
      typeof chord.id === 'string' &&
      typeof chord.name === 'string' &&
      Array.isArray(chord.strings) &&
      chord.strings.length >= 4 &&
      chord.strings.length <= 6
  );

// Only fret positions decide whether two shapes are the same chord
const fretKey = (strings: StringState[]) =>
  strings.map((s) => s.fret).join(',');

const isSearchField = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('[role="combobox"]') !== null;

// Anything that has taken over the keyboard: a dialog, an open menu or list
const isInOverlay = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  target.closest(
    '[role="dialog"], [role="listbox"], [role="menu"], [data-slot="popover-content"], [data-slot="select-content"]'
  ) !== null;

export function ChordDesigner() {
  // The sound menu owns the choice; the scene shows the matching instrument
  const [guitarType, setGuitarType] = useState(DEFAULT_GUITAR);
  const instrument = instrumentFor(guitarType);
  const { family } = instrument;

  const histories = {
    six: useHistory<ChordState>(BLANK.six),
    five: useHistory<ChordState>(BLANK.five),
    four: useHistory<ChordState>(BLANK.four),
  };
  const {
    state: chordState,
    set: setChordState,
    undo,
    redo,
    canUndo,
    canRedo,
  } = histories[family];

  const { strings, customName, useCustom } = chordState;
  const [strum, setStrum] = useState<Strum | null>(null);
  const [isZenOpen, setIsZenOpen] = useState(false);
  const [isDiagramOpen, setIsDiagramOpen] = useState(false);
  // Now and then the Diagram button draws the eye: it is what the chord is for
  const [isNudging, setIsNudging] = useState(false);
  const hasNudged = useRef(false);
  const diagramSeenAt = useRef(0);
  useHotkey('d', () => setIsDiagramOpen(true));
  useHotkey('z', () => setIsZenOpen(true));
  // The interface waits for the guitar to arrive before it fades in
  const [isReady, setIsReady] = useState(false);
  const handleSettled = useCallback(() => setIsReady(true), []);
  useEffect(() => {
    // Never leave the controls hidden if the scene is slow to load
    const fallback = setTimeout(() => setIsReady(true), 8000);
    return () => clearTimeout(fallback);
  }, []);

  // On a phone the search field hides behind an icon until it is wanted
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const openSearch = () => {
    // Focus within the tap itself, or iOS keeps the keyboard down
    flushSync(() => setIsSearchOpen(true));
    searchRef.current?.querySelector('input')?.focus();
  };
  useEffect(() => {
    if (!isSearchOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target)
      ) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isSearchOpen]);

  const [guitarTuning, setGuitarTuning] = usePersistentState<TuningNotes>(
    TUNING_STORAGE_KEY,
    STANDARD_TUNING,
    isValidTuning
  );
  const [bassTuning, setBassTuning] = usePersistentState<TuningNotes>(
    BASS_TUNING_STORAGE_KEY,
    BASS_TUNING,
    isValidBassTuning
  );
  const [bass5Tuning, setBass5Tuning] = usePersistentState<TuningNotes>(
    BASS5_TUNING_STORAGE_KEY,
    BASS5_TUNING,
    isValidBass5Tuning
  );
  const [tuning, setTuningState] =
    family === 'four'
      ? [bassTuning, setBassTuning]
      : family === 'five'
        ? [bass5Tuning, setBass5Tuning]
        : [guitarTuning, setGuitarTuning];

  // Saved chords are kept together; the strip shows the ones that fit the
  // instrument in hand
  const [allSavedChords, setSavedChords] = usePersistentState<SavedChord[]>(
    SAVED_CHORDS_STORAGE_KEY,
    [],
    isSavedChordList
  );
  const savedChords = useMemo(
    () =>
      allSavedChords.filter(
        (chord) => chord.strings.length === instrument.strings
      ),
    [allSavedChords, instrument.strings]
  );

  // Whether the chord name is printed on the exported diagram
  const [showName, setShowName] = usePersistentState<boolean>(
    SHOW_NAME_STORAGE_KEY,
    true,
    isBoolean
  );

  // Left-handed players see the guitar mirrored, nut on the right
  const [isLeftHanded, setIsLeftHanded] = usePersistentState<boolean>(
    LEFT_HANDED_STORAGE_KEY,
    false,
    isBoolean
  );

  // Keep the audio engine in the same tuning as the fretboard
  useEffect(() => {
    setTuning(tuning);
  }, [tuning]);

  const tuningPreset = findTuningPreset(tuning, instrument.presets);
  const flats = tuningPreset?.flats ?? false;
  const isStandard = isStandardTuning(tuning, instrument.standard);
  const stringNames = useMemo(
    () => getStringNames(tuning, flats),
    [tuning, flats]
  );
  const stringNamesLowFirst = useMemo(
    () => [...stringNames].reverse(),
    [stringNames]
  );
  const soundingNotes = useMemo(
    () => getSoundingNotes(strings, tuning, flats),
    [strings, tuning, flats]
  );

  // The name follows the notes, so it stays right when the tuning changes
  const detectedName = useMemo(
    () => detectChord(strings, tuning, instrument.standard),
    [strings, tuning, instrument.standard]
  );
  // An unrecognised shape reads "Custom" rather than an old name
  const chordName = useCustom ? customName : (detectedName ?? '');
  const isBlank = strings.every((s) => s.fret === 0);

  // The tab says which chord is on the fretboard: "Fretmaker (Am7)". With
  // no chord, or a shape that has no name, it is the app's name alone.
  useEffect(() => {
    const name = chordName.trim();
    document.title = name ? `${APP_NAME} (${name})` : APP_NAME;
    return () => {
      document.title = APP_NAME;
    };
  }, [chordName]);

  // While the sheet is shut the Diagram button jumps now and then: soon
  // after the interface appears, then every half minute, chord or no chord.
  // Someone who has just had the sheet open is left alone for a while.
  useEffect(() => {
    if (!isReady || isDiagramOpen) return;
    let timer = 0;
    const wait = (delay: number) => {
      timer = window.setTimeout(() => {
        const isQuiet =
          document.visibilityState === 'visible' &&
          !document.querySelector('[data-covers-scene]');
        if (isQuiet) {
          hasNudged.current = true;
          setIsNudging(true);
        }
        wait(NUDGE_EVERY_MS);
      }, delay);
    };
    const sinceSeen = Date.now() - diagramSeenAt.current;
    wait(
      diagramSeenAt.current && sinceSeen < NUDGE_REST_MS
        ? NUDGE_REST_MS - sinceSeen
        : hasNudged.current
          ? NUDGE_EVERY_MS
          : NUDGE_FIRST_MS
    );
    return () => clearTimeout(timer);
  }, [isReady, isDiagramOpen]);

  useEffect(() => {
    if (!isDiagramOpen) return;
    diagramSeenAt.current = Date.now();
    setIsNudging(false);
  }, [isDiagramOpen]);

  // With reduced motion the button only wears a ring for a moment, and no
  // animation ends to take it off again
  useEffect(() => {
    if (!isNudging) return;
    const timer = setTimeout(() => setIsNudging(false), NUDGE_LASTS_MS);
    return () => clearTimeout(timer);
  }, [isNudging]);
  // Exactly what Clear would leave behind: nothing left to clear
  const isCleared = isBlank && customName === '' && !useCustom;

  // A shape the library knows, played with other fingers (or "any finger"):
  // offer the library's fingering. Library shapes assume standard tuning.
  //
  // Three cases:
  // - the exact shape is in the library: offer its fingering
  // - the shape is a library chord over low open strings nobody plays: offer
  //   the library's shape, which mutes them, unless the chord has a name of
  //   its own (a C/E picked from the library is no C to tidy up)
  // - the notes make a chord the library knows, played another way, and no
  //   finger is chosen yet: offer the library's usual shape for that chord
  const fingeringSuggestion = useMemo(() => {
    if (!instrument.hasChordLibrary || !isStandard || isBlank) return null;

    const match = findLibraryChord(strings);
    if (match) {
      if (match.unplayed > 0 && useCustom) return null;
      const suggested = chordToStrings(match.chord);
      const differs =
        match.unplayed > 0 ||
        suggested.some(
          (s, i) =>
            s.fret !== 0 && s.fret !== 'X' && s.finger !== strings[i].finger
        );
      return differs
        ? {
            kind:
              match.unplayed > 0 ? ('shape' as const) : ('fingering' as const),
            name: formatChordName(match.chord.chordName),
            strings: suggested,
          }
        : null;
    }

    const fretted = strings.filter((s) => s.fret !== 0 && s.fret !== 'X');
    const allAnyFinger = fretted.every((s) => s.finger === undefined);
    if (!detectedName || !allAnyFinger) return null;

    const usual = findLibraryChordByName(detectedName);
    return usual
      ? {
          kind: 'shape' as const,
          name: detectedName,
          strings: chordToStrings(usual),
        }
      : null;
  }, [
    instrument.hasChordLibrary,
    isStandard,
    isBlank,
    strings,
    detectedName,
    useCustom,
  ]);

  // One string at a time, with the chosen sound and tuning
  const handlePlayNote = useCallback(
    (lowStringIndex: number) => {
      const fret = strings[strings.length - 1 - lowStringIndex].fret;
      pluckString(lowStringIndex, fret);
    },
    [strings]
  );

  // The pick in the scene: each string it crosses sounds on its own
  const handlePluck = useCallback(
    (stringIndex: number, velocity: number, delay: number) => {
      pluckString(
        strings.length - 1 - stringIndex,
        strings[stringIndex].fret,
        velocity,
        delay
      );
    },
    [strings]
  );
  const handlePickUp = useCallback(() => {
    preloadChord([...strings].reverse().map((s) => s.fret));
  }, [strings]);

  // Closing the suggestion holds until the dots or fingers change
  const suggestionKey = JSON.stringify(strings);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const offeredSuggestion =
    dismissedKey === suggestionKey ? null : fingeringSuggestion;

  // The callout fades out in place rather than vanishing, so it keeps
  // showing the last suggestion until the fade ends
  const [shownSuggestion, setShownSuggestion] = useState(offeredSuggestion);
  useEffect(() => {
    if (offeredSuggestion) setShownSuggestion(offeredSuggestion);
  }, [offeredSuggestion]);

  // Hovering the suggestion tries it on the fretboard before committing
  const [isPreviewingSuggestion, setIsPreviewingSuggestion] = useState(false);
  const fretboardStrings =
    isPreviewingSuggestion && offeredSuggestion
      ? offeredSuggestion.strings
      : strings;

  const applyFingering = useCallback(() => {
    if (!offeredSuggestion) return;
    setIsPreviewingSuggestion(false);
    setChordState({ ...chordState, strings: offeredSuggestion.strings });
  }, [offeredSuggestion, chordState, setChordState]);

  const dismissFingering = useCallback(() => {
    setIsPreviewingSuggestion(false);
    setDismissedKey(suggestionKey);
  }, [suggestionKey]);

  const handleStrum = useCallback(
    (speed: number) => {
      // Audio wants the low string first, the UI keeps the high string first
      playChord(
        [...strings].reverse().map((s) => s.fret),
        { strumSpeed: speed }
      );
      setStrum({ id: Date.now(), speed });
    },
    [strings]
  );

  // A new tuning is heard straight away: the same shape, strummed as retuned
  const handleTuningChange = useCallback(
    (next: TuningNotes) => {
      setTuningState(next);
      // The audio engine is told now, ahead of the effect that keeps it in step
      setTuning(next);
      handleStrum(STRUM_SPEED.normal);
    },
    [setTuningState, handleStrum]
  );

  // Let the strings settle, so a later re-render doesn't replay the strum
  useEffect(() => {
    if (!strum) return;
    const settle = setTimeout(
      () => setStrum(null),
      1000 + strum.speed * (strings.length - 1)
    );
    return () => clearTimeout(settle);
  }, [strum, strings.length]);

  /** Put a chord on the fretboard, keeping `name` if detection disagrees. */
  const loadChord = useCallback(
    (newStrings: StringState[], name?: string) => {
      const keepName =
        Boolean(name) &&
        name !== detectChord(newStrings, tuning, instrument.standard);
      setChordState({
        strings: newStrings,
        customName: keepName && name ? name : '',
        useCustom: keepName,
      });
    },
    [tuning, setChordState, instrument.standard]
  );

  // Library shapes are named for standard tuning; elsewhere the notes decide
  const handleLibrarySelect = useCallback(
    (newStrings: StringState[], name: string) => {
      loadChord(newStrings, isStandard ? name : undefined);
    },
    [loadChord, isStandard]
  );

  // The open strings in the current tuning, chord or not
  const handlePlayOpen = useCallback(() => {
    playChord(Array(strings.length).fill(0), {
      strumSpeed: STRUM_SPEED.normal,
    });
  }, [strings.length]);

  // Picking a popular chord plays it straight away, strings and all
  const handlePopularSelect = useCallback(
    (newStrings: StringState[], name: string) => {
      handleLibrarySelect(newStrings, name);
      playChord(
        [...newStrings].reverse().map((s) => s.fret),
        { strumSpeed: STRUM_SPEED.normal }
      );
      setStrum({ id: Date.now(), speed: STRUM_SPEED.normal });
    },
    [handleLibrarySelect]
  );

  const handleSavedSelect = useCallback(
    (chord: SavedChord) => {
      loadChord(chord.strings, chord.name);
    },
    [loadChord]
  );

  const activeSavedId = useMemo(() => {
    const key = fretKey(strings);
    return (
      savedChords.find((chord) => fretKey(chord.strings) === key)?.id ?? null
    );
  }, [savedChords, strings]);

  // A saved chord needs a label even when the shape has no name
  const saveName =
    chordName || (isBlank ? 'Open' : getFretPattern(strings).join(''));

  const handleSaveChord = useCallback(() => {
    if (activeSavedId !== null) return;
    setSavedChords((previous) => [
      ...previous,
      { id: crypto.randomUUID(), name: saveName, strings },
    ]);
  }, [activeSavedId, saveName, strings, setSavedChords]);

  // Kept until the "Undo" toast goes away, so ⌘Z can bring them back too
  const clearedSaved = useRef<SavedChord[] | null>(null);

  const restoreSaved = useCallback(() => {
    const cleared = clearedSaved.current;
    if (!cleared) return false;
    clearedSaved.current = null;
    // Back among whatever is saved for the other instruments
    setSavedChords((previous) => [...previous, ...cleared]);
    toast.dismiss('saved-chords-cleared');
    return true;
  }, [setSavedChords]);

  const handleClearSaved = useCallback(() => {
    const cleared = savedChords;
    if (cleared.length === 0) return;
    clearedSaved.current = cleared;
    setSavedChords((previous) =>
      previous.filter((chord) => !cleared.includes(chord))
    );
    toast(
      cleared.length === 1
        ? 'Cleared 1 saved chord'
        : `Cleared ${cleared.length} saved chords`,
      {
        id: 'saved-chords-cleared',
        duration: 8000,
        action: { label: 'Undo', onClick: () => restoreSaved() },
        onAutoClose: () => {
          clearedSaved.current = null;
        },
        onDismiss: () => {
          clearedSaved.current = null;
        },
      }
    );
  }, [savedChords, setSavedChords, restoreSaved]);

  const handleRemoveSaved = useCallback(
    (id: string) => {
      setSavedChords((previous) => previous.filter((chord) => chord.id !== id));
    },
    [setSavedChords]
  );

  // Keyboard: undo and redo, Space to strum, 1–9 for saved chords. The
  // single letters (S, I, T, D) belong to the controls they press.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      // ⌘Z undoes and ⌘⇧Z redoes (Ctrl on Windows, where Ctrl+Y also redoes).
      // With Shift held the key arrives as "Z", hence the lower-casing.
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        (key === 'z' || key === 'y')
      ) {
        // The search box keeps the browser's own text undo
        if (isSearchField(e.target)) return;
        e.preventDefault();
        if (key === 'y' || e.shiftKey) {
          redo();
        } else if (!restoreSaved()) {
          // Right after clearing saved chords, ⌘Z brings them back first
          undo();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Number keys work everywhere but in a text field, Zen mode included
      if (/^[1-9]$/.test(e.key) && !isTextField(e.target)) {
        const chord = savedChords[Number(e.key) - 1];
        if (chord && Number(e.key) <= SAVED_CHORD_HOTKEYS) {
          e.preventDefault();
          handleSavedSelect(chord);
        }
        return;
      }
    };

    // Space always strums, whatever button was pressed last. Only typing
    // keeps it, and dialogs and open menus, which have their own keys (Zen
    // mode strums with it too). Caught on the way down, before the focused
    // button or menu can act on it, so a strum is all it ever does.
    const handleSpace = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTextField(e.target) || isInOverlay(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keydown' && !e.repeat) handleStrum(STRUM_SPEED.normal);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keydown', handleSpace, true);
    // A button is pressed when Space comes back up: that is stopped too
    window.addEventListener('keyup', handleSpace, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keydown', handleSpace, true);
      window.removeEventListener('keyup', handleSpace, true);
    };
  }, [undo, redo, handleStrum, savedChords, handleSavedSelect, restoreSaved]);

  const handleStringChange = useCallback(
    (stringIndex: number, fret: number | 'X' | 0) => {
      const newStrings = [...strings];
      newStrings[stringIndex] = { ...newStrings[stringIndex], fret };
      // New frets make a new chord, so the name follows the notes again.
      // A typed name stays in the field, one click away.
      setChordState({ ...chordState, strings: newStrings, useCustom: false });
    },
    [strings, chordState, setChordState]
  );

  const handleFingerChange = useCallback(
    (stringIndex: number, finger: number | undefined) => {
      const newStrings = [...strings];
      newStrings[stringIndex] = { ...newStrings[stringIndex], finger };
      setChordState({
        ...chordState,
        strings: newStrings,
      });
    },
    [strings, chordState, setChordState]
  );

  // Several strings in one step, so one Undo takes them all back
  const handleStringsChange = useCallback(
    (newStrings: StringState[]) => {
      setChordState({ ...chordState, strings: newStrings, useCustom: false });
    },
    [chordState, setChordState]
  );

  // A normal history step, so Undo brings the chord back
  const handleClear = useCallback(() => {
    setChordState(BLANK[family]);
  }, [setChordState, family]);

  const handleCustomNameChange = useCallback(
    (value: string) => {
      setChordState({
        ...chordState,
        customName: value,
        // An emptied field falls back to the detected name
        useCustom: value !== '',
      });
    },
    [chordState, setChordState]
  );

  const handleUseCustomToggle = useCallback(
    (value: boolean) => {
      setChordState({
        ...chordState,
        useCustom: value,
      });
    },
    [chordState, setChordState]
  );

  const tuningLabel = isStandard
    ? undefined
    : (tuningPreset?.name ?? 'Custom tuning');

  // Undo, redo and clear: beside the chord name on a phone, in the dock
  // on a wider screen
  const editButtons = (
    <>
      <ToolbarIconButton
        disabled={!canUndo}
        icon={Undo2Icon}
        label="Undo"
        onClick={undo}
        shortcut="⌘Z"
      />
      <ToolbarIconButton
        disabled={!canRedo}
        icon={Redo2Icon}
        label="Redo"
        onClick={redo}
        shortcut="⌘⇧Z"
      />
      <ToolbarIconButton
        disabled={isCleared}
        icon={EraserIcon}
        label="Clear the fretboard"
        onClick={handleClear}
      />
    </>
  );

  return (
    <>
      <section
        aria-label="Fretboard"
        className="scene relative h-screen text-stage-foreground"
        data-ready={isReady || undefined}
      >
        <GuitarScene
          callout={
            shownSuggestion && {
              ...calloutAnchor(strings, shownSuggestion.strings),
              node: (
                <FingeringSuggestion
                  isVisible={offeredSuggestion !== null}
                  kind={shownSuggestion.kind}
                  name={shownSuggestion.name}
                  onApply={applyFingering}
                  onDismiss={dismissFingering}
                  onHidden={() => {
                    setShownSuggestion(null);
                    setIsPreviewingSuggestion(false);
                  }}
                  onPreviewChange={setIsPreviewingSuggestion}
                  strings={shownSuggestion.strings}
                />
              ),
            }
          }
          isLeftHanded={isLeftHanded}
          isPreviewing={isPreviewingSuggestion && offeredSuggestion !== null}
          look={GUITAR_LOOKS[guitarType]}
          onFingerChange={handleFingerChange}
          onGuitarShown={() => handleStrum(STRUM_SPEED.normal)}
          onPickUp={handlePickUp}
          onPluck={handlePluck}
          onSettled={handleSettled}
          onStringChange={handleStringChange}
          onStringsChange={handleStringsChange}
          onStrum={() => handleStrum(STRUM_SPEED.normal)}
          stringNames={stringNames}
          strings={fretboardStrings}
          strum={strum}
        />

        {/*
          The interface floats over the scene. Only the controls themselves
          take presses; everywhere else a press goes through to the guitar.
        */}
        <HeaderTagline />
        <div className="hud pointer-events-none absolute inset-0 isolate flex flex-col [&_:is(a,button,input,.glass)]:pointer-events-auto">
          <Header>
            {/* The chord search and library are of guitar shapes: a bass
                does without them */}
            <div
              className="max-sm:absolute max-sm:inset-x-3 max-sm:top-2.5 max-sm:z-30 max-sm:hidden sm:w-80 lg:w-[26rem] max-sm:data-open:block short:absolute short:inset-x-3 short:top-2.5 short:z-30 short:hidden short:w-auto short:data-open:block"
              data-open={isSearchOpen || undefined}
              hidden={!instrument.hasChordLibrary}
              ref={searchRef}
            >
              <ChordSearch
                onChordSelect={(newStrings, name) => {
                  handleLibrarySelect(newStrings, name);
                  setIsSearchOpen(false);
                }}
              />
            </div>
            <button
              aria-label="Find a chord"
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full glass outline-none hover:[--glass:var(--glass-lit)] focus-visible:ring-2 focus-visible:ring-stage-foreground sm:hidden short:flex"
              hidden={!instrument.hasChordLibrary}
              onClick={openSearch}
              type="button"
            >
              <SearchIcon className="size-4.5" />
            </button>
            <SceneHelp />
            <ThemeModeSelector />
          </Header>

          <div className="contents" inert={!isReady}>
            <div
              // Left-handed, the body is on this side, so the name moves over
              className={cn(
                'hud-item flex px-4 pt-2.5 sm:px-6 lg:pt-6 short:absolute short:top-3 short:left-40 short:p-0',
                isLeftHanded && 'justify-end text-right short:justify-start'
              )}
              style={{ '--from': '-10px' } as React.CSSProperties}
            >
              <ChordHeading
                className="short:flex short:items-center short:gap-4"
                isBlank={isBlank}
                isRightAligned={isLeftHanded}
                name={chordName}
                notes={soundingNotes}
                onPlayNote={handlePlayNote}
                onPlayOpen={handlePlayOpen}
                strings={strings}
              />
            </div>

            {/* Below the dock's breakpoint the edit buttons sit under the header */}
            <div
              className={cn(
                'absolute top-[4.25rem] lg:hidden short:hidden',
                isLeftHanded ? 'left-4 sm:left-6' : 'right-4 sm:right-6'
              )}
            >
              <div
                className="hud-item flex items-center rounded-full p-1 glass"
                style={{ '--from': '0px' } as React.CSSProperties}
              >
                {editButtons}
              </div>
            </div>

            <div className="flex-1" />

            <div
              className="hud-item pointer-events-auto"
              style={{ '--i': 1 } as React.CSSProperties}
            >
              <ChordStrip
                activeSavedId={activeSavedId}
                currentName={saveName}
                currentPattern={stringsToPattern(strings)}
                hasPopular={instrument.hasChordLibrary}
                onClearSaved={handleClearSaved}
                onRemoveSaved={handleRemoveSaved}
                onSave={handleSaveChord}
                onSelectPopular={handlePopularSelect}
                onSelectSaved={handleSavedSelect}
                saved={savedChords}
              />
            </div>

            <div
              className="hud-item flex items-center justify-center gap-1.5 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-6 lg:pb-5"
              style={{ '--i': 2 } as React.CSSProperties}
            >
              <div className="flex items-center rounded-full p-1 glass lg:justify-self-start">
                <SoundSelect
                  onGuitarChange={(type) => {
                    setGuitarType(type);
                    // Fetch the new sound's notes while the guitar turns
                    // round, ready for the strum that greets it
                    handlePickUp();
                  }}
                />
                <TuningMenu
                  instrument={instrument}
                  isLeftHanded={isLeftHanded}
                  onLeftHandedChange={setIsLeftHanded}
                  onTuningChange={handleTuningChange}
                  tuning={tuning}
                />
              </div>

              <div className="flex items-center gap-0.5 rounded-full p-1 glass max-lg:order-first">
                <ChordPlayer onStrum={handleStrum} />
                <AndTooltip
                  asChild
                  shortcut="Z"
                  trigger={
                    <button
                      aria-keyshortcuts="Z"
                      aria-label="Zen mode"
                      className="flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full pr-4 pl-3 text-sm font-medium transition-colors outline-none hover:bg-(--glass-hover) focus-visible:ring-2 focus-visible:ring-stage-foreground active:bg-stage-foreground/15 sm:pointer-coarse:h-11 compact:w-10 compact:justify-center compact:px-0"
                      onClick={() => setIsZenOpen(true)}
                      type="button"
                    >
                      <PickIcon className="h-4.5 w-4 text-pick" />
                      <span className="compact:hidden">Zen</span>
                    </button>
                  }
                >
                  Zen mode: strum it full screen
                </AndTooltip>
              </div>

              <div className="flex items-center gap-2 lg:justify-self-end">
                <div className="flex items-center rounded-full p-1 glass max-lg:hidden short:flex">
                  {editButtons}
                </div>
                <AndTooltip
                  asChild
                  shortcut="D"
                  trigger={
                    <button
                      aria-keyshortcuts="D"
                      aria-label="Chord diagram: preview and download"
                      className="nudge flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full pr-5 pl-4 text-sm font-medium glass transition-colors outline-none hover:[--glass:var(--glass-lit)] focus-visible:ring-2 focus-visible:ring-stage-foreground active:[--glass:var(--glass-pressed)] sm:pointer-coarse:h-13 compact:w-12 compact:justify-center compact:px-0"
                      data-nudging={isNudging || undefined}
                      onAnimationEnd={(event) => {
                        // The band of light finishes first; wait for the jump
                        if (event.animationName === 'nudge-jump') {
                          setIsNudging(false);
                        }
                      }}
                      onClick={() => setIsDiagramOpen(true)}
                      type="button"
                    >
                      <DiagramGlyph className="size-6" strings={strings} />
                      <span className="compact:hidden">Diagram</span>
                    </button>
                  }
                >
                  Preview and download
                </AndTooltip>
              </div>
            </div>
          </div>
        </div>
        <SoundNotice />
      </section>

      {/* The diagram rises from below the scene */}
      <Sheet onOpenChange={setIsDiagramOpen} open={isDiagramOpen}>
        <SheetContent
          // Frosted like the chords library, with the scene blurred behind it
          className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-[2.25rem] border-0 shadow-[0_-24px_64px_-20px_rgb(0_0_0/45%)] frost-panel sm:rounded-t-[2.75rem]"
          data-covers-scene=""
          showCloseButton={false}
          side="bottom"
        >
          {/* The same round button that closes the chords library, the same
              distance from the corner, which is rounded to run parallel
              to it */}
          <SheetClose
            aria-label="Close the diagram"
            className="absolute top-4 right-4 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground/8 text-muted-foreground transition-colors outline-none hover:bg-foreground/16 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:bg-foreground/22 sm:top-6 sm:right-6 pointer-coarse:size-11"
          >
            <XIcon className="size-5" />
          </SheetClose>
          <div className="container mx-auto px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
            <SheetHeader className="mb-8 max-w-xl gap-0 p-0">
              <SheetTitle className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Your chord diagram
              </SheetTitle>
              <SheetDescription className="mt-2 text-lg text-muted-foreground">
                Ready for a lyric sheet, a lesson handout or a setlist.
              </SheetDescription>
            </SheetHeader>

            <ChordDiagram
              chordName={chordName}
              nameField={
                <ChordNameField
                  customName={customName}
                  detectedName={detectedName}
                  onCustomNameChange={handleCustomNameChange}
                  onShowNameChange={setShowName}
                  onUseCustomChange={handleUseCustomToggle}
                  showName={showName}
                  useCustom={useCustom}
                />
              }
              showName={showName}
              stringNames={stringNamesLowFirst}
              strings={strings}
            />
          </div>
        </SheetContent>
      </Sheet>

      <ZenMode
        activeSavedId={activeSavedId}
        chordName={chordName}
        fallbackName={isBlank ? 'Chord' : 'Custom'}
        notes={soundingNotes}
        onOpenChange={setIsZenOpen}
        onSelectSaved={handleSavedSelect}
        open={isZenOpen}
        savedChords={savedChords}
        strings={strings}
        tuningLabel={tuningLabel}
      />
    </>
  );
}

interface ChordHeadingProps {
  className?: string;
  /** Line the frets and notes up with the right edge */
  isRightAligned?: boolean;
  name: string;
  strings: StringState[];
  /** Sounding notes, low string first */
  notes: (string | null)[];
  isBlank: boolean;
  /** Play one string, by its index from the low string */
  onPlayNote: (lowStringIndex: number) => void;
  /** Strum the open strings in the current tuning */
  onPlayOpen: () => void;
}

/** The chord name set large, with its fret pattern and sounding notes. */
function ChordHeading({
  className,
  isRightAligned = false,
  name,
  strings,
  notes,
  isBlank,
  onPlayNote,
  onPlayOpen,
}: ChordHeadingProps) {
  const frets = getFretPattern(strings);
  const { root, rest } = splitChordName(name);

  return (
    <div className={cn('min-w-0', className)}>
      {/* One line always: longer names step down in size instead of wrapping */}
      <p
        aria-live="polite"
        className={cn(
          'font-display leading-none font-extrabold tracking-tighter whitespace-nowrap short:text-[1.75rem]!',
          name.length <= 4
            ? 'text-[clamp(2.5rem,6.5vw,5.5rem)]'
            : name.length <= 7
              ? 'text-[clamp(2.125rem,5.5vw,4.75rem)]'
              : 'text-[clamp(1.75rem,4.5vw,4rem)]'
        )}
      >
        {name ? (
          <>
            <span className="sr-only">Chord: </span>
            {root}
            {rest && <span className="text-[0.58em]">{rest}</span>}
          </>
        ) : (
          // No chord to name yet, so the placeholder stays in the background
          <span className="opacity-30">{isBlank ? 'Chord' : 'Custom'}</span>
        )}
      </p>

      {/* On a phone the two rows share one line, without their labels */}
      <dl
        className={cn(
          'mt-1 flex flex-wrap items-center gap-x-4 text-base sm:mt-4 sm:gap-x-8 sm:text-lg short:mt-0! short:flex-nowrap short:gap-x-4! short:text-base!',
          isRightAligned && 'justify-end short:justify-start'
        )}
      >
        <div className="flex items-baseline gap-3">
          <dt className="text-sm text-stage-muted max-sm:sr-only short:sr-only">
            Frets
          </dt>
          <dd className="font-semibold tracking-[0.18em] tabular-nums">
            {frets.join('')}
          </dd>
        </div>
        <div className="flex items-baseline gap-3">
          {/* The label itself strums the open strings, to hear the tuning */}
          <dt className="max-sm:sr-only short:sr-only">
            <button
              className="-mx-1.5 cursor-pointer rounded-full px-1.5 py-0.5 text-sm text-stage-muted underline decoration-stage-muted/40 decoration-dotted underline-offset-4 transition-colors outline-none hover:text-stage-foreground focus-visible:ring-2 focus-visible:ring-stage-foreground"
              onClick={onPlayOpen}
              title="Strum the open strings"
              type="button"
            >
              Notes
            </button>
          </dt>
          {/* Each note plays its string on its own */}
          <dd className="-mx-1.5 flex font-semibold short:max-[44rem]:hidden">
            {notes.map((note, index) =>
              note === null ? (
                <span
                  className="flex h-8 min-w-6 items-center justify-center text-stage-muted/60 sm:min-w-7"
                  key={index}
                >
                  <span aria-hidden="true">×</span>
                  <span className="sr-only">Muted</span>
                </span>
              ) : (
                <button
                  aria-label={`Play ${note}, string ${notes.length - index}`}
                  className="flex h-8 min-w-6 cursor-pointer items-center justify-center rounded-full px-1 transition-colors outline-none hover:bg-(--glass-hover) focus-visible:ring-2 focus-visible:ring-stage-foreground active:bg-(--glass-hover) sm:min-w-7 sm:px-1.5 sm:pointer-coarse:h-10 sm:pointer-coarse:min-w-9"
                  key={index}
                  onClick={() => onPlayNote(index)}
                  title={`Play ${note}`}
                  type="button"
                >
                  {note}
                </button>
              )
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * Which fret the suggestion points at: the middle of your shape, or of the
 * suggested one when nothing is fretted yet.
 */
function calloutAnchor(current: StringState[], suggested: StringState[]) {
  const frets = (list: StringState[]) =>
    list.flatMap((s) =>
      typeof s.fret === 'number' && s.fret > 0 ? [s.fret] : []
    );
  const shape = frets(current).length ? frets(current) : frets(suggested);
  if (!shape.length) return { fret: 1 };
  return { fret: Math.round((Math.min(...shape) + Math.max(...shape)) / 2) };
}

interface FingeringSuggestionProps {
  /** Same frets with the usual fingers, or the usual shape for the chord */
  kind: 'fingering' | 'shape';
  name: string;
  /** The library's fingering, high string first */
  strings: StringState[];
  /** False while fading out after it no longer applies */
  isVisible: boolean;
  onApply: () => void;
  /** Close it without changing anything */
  onDismiss: () => void;
  /** Called once the fade-out has finished */
  onHidden: () => void;
  /** True while pointing at or focusing it, to try it on the fretboard */
  onPreviewChange: (isPreviewing: boolean) => void;
}

/** Round an element's width up to a whole pixel, once it is on the page */
const snapToWholePixels = (element: HTMLElement | null) => {
  if (!element) return;
  element.style.width = `${Math.ceil(element.getBoundingClientRect().width)}px`;
};

/**
 * A callout on the fretboard, beside the chord: the usual fingers, numbered.
 * Pointing at it tries them on the fretboard; clicking keeps them.
 */
function FingeringSuggestion({
  kind,
  name,
  strings,
  isVisible,
  onApply,
  onDismiss,
  onHidden,
  onPreviewChange,
}: FingeringSuggestionProps) {
  // Low string first, the way fingerings are read
  const fingers = [...strings].reverse();
  const description =
    kind === 'fingering'
      ? `Use the usual ${name} fingering`
      : `Switch to the usual ${name} shape`;

  return (
    <div
      aria-hidden={!isVisible}
      className={cn(
        glassPanel,
        'relative flex h-11 items-center gap-1 rounded-full pr-1.5 text-popover-foreground transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none starting:translate-y-1 starting:opacity-0',
        !isVisible && 'pointer-events-none translate-y-1 opacity-0'
      )}
      onTransitionEnd={(e) => {
        if (
          !isVisible &&
          e.target === e.currentTarget &&
          e.propertyName === 'opacity'
        )
          onHidden();
      }}
    >
      {/* Points down at the chord; the fretboard sets where */}
      <span
        aria-hidden="true"
        className="absolute top-full left-(--arrow-x) h-1.5 w-3.5 -translate-x-1/2 frost-panel [clip-path:polygon(0_0,100%_0,50%_100%)]"
      />
      <button
        aria-label={description}
        className="group/callout relative flex h-full cursor-pointer items-center gap-2.5 rounded-full pl-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onBlur={() => onPreviewChange(false)}
        onClick={onApply}
        onFocus={(e) => {
          // Keyboard focus previews; a tap or click goes straight to applying
          if (e.currentTarget.matches(':focus-visible')) onPreviewChange(true);
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onPreviewChange(true);
        }}
        onPointerLeave={() => onPreviewChange(false)}
        tabIndex={isVisible ? 0 : -1}
        type="button"
      >
        {/* Names the chord it has in mind. A whole-pixel width keeps the
            dots after it on the pixel grid, whatever the name's length. */}
        <span
          className="text-xs font-medium whitespace-nowrap"
          key={name}
          ref={snapToWholePixels}
        >
          Is this <strong className="font-extrabold">{name}</strong>?
        </span>
        <span aria-hidden="true" className="flex gap-0.5">
          {fingers.map((s, index) => (
            <span
              className={cn(
                // 13px digits in a 24px circle land on whole pixels, dead centre
                'flex size-6 items-center justify-center rounded-full text-[0.8125rem] font-bold',
                s.finger
                  ? 'finger-dot'
                  : 'text-muted-foreground ring-[1.5px] ring-foreground/25 ring-inset'
              )}
              data-finger={s.finger}
              // Flat: no shadow, so they read as a key, not as dots to press
              data-flat=""
              key={index}
            >
              {s.finger ?? (s.fret === 'X' ? '×' : '')}
            </span>
          ))}
        </span>
        {/* Says what a click does */}
        <span className="flex h-8 items-center gap-1 rounded-full bg-primary pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap text-primary-foreground transition-colors group-hover/callout:bg-primary/90">
          <WandSparklesIcon aria-hidden="true" className="size-3.5" />
          Apply
        </span>
      </button>
      <button
        aria-label="Dismiss the suggestion"
        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground ring-[1.5px] ring-border transition-colors outline-none ring-inset hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onDismiss}
        tabIndex={isVisible ? 0 : -1}
        title="Dismiss"
        type="button"
      >
        <XIcon className="size-3.5" strokeWidth={2.25} />
      </button>
    </div>
  );
}

interface ToolbarIconButtonProps {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
}

function ToolbarIconButton({
  icon: Icon,
  label,
  shortcut,
  disabled,
  onClick,
}: ToolbarIconButtonProps) {
  return (
    <AndTooltip
      asChild
      shortcut={shortcut}
      trigger={
        <button
          aria-label={label}
          className="flex size-10 cursor-pointer items-center justify-center rounded-full transition-colors outline-none hover:bg-(--glass-hover) focus-visible:ring-2 focus-visible:ring-stage-foreground disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent sm:pointer-coarse:size-11"
          disabled={disabled}
          onClick={onClick}
          type="button"
        >
          <Icon className="size-5" />
        </button>
      }
    >
      {label}
    </AndTooltip>
  );
}

interface ChordNameFieldProps {
  detectedName: string | null;
  customName: string;
  useCustom: boolean;
  /** Whether the name is printed on the diagram */
  showName: boolean;
  onCustomNameChange: (value: string) => void;
  onUseCustomChange: (value: boolean) => void;
  onShowNameChange: (value: boolean) => void;
}

/** Choose between the detected chord name and one you type yourself. */
function ChordNameField({
  detectedName,
  customName,
  useCustom,
  showName,
  onCustomNameChange,
  onUseCustomChange,
  onShowNameChange,
}: ChordNameFieldProps) {
  // With no name there is nothing to show or hide
  const hasName = useCustom ? customName.trim() !== '' : Boolean(detectedName);

  return (
    <div className="flex w-full items-center gap-2">
      <div
        className={cn(
          'flex h-10 min-w-0 flex-1 items-center gap-1 rounded-full bg-muted p-1 transition-shadow focus-within:ring-2 focus-within:ring-ring pointer-coarse:h-12',
          !showName && 'opacity-50'
        )}
      >
        {detectedName && (
          <button
            aria-pressed={!useCustom}
            className={cn(
              'h-8 shrink-0 cursor-pointer rounded-full px-3 font-display text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-10',
              useCustom
                ? 'text-muted-foreground hover:text-foreground'
                : 'bg-card text-foreground shadow-sm dark:bg-foreground/15'
            )}
            onClick={() => onUseCustomChange(false)}
            title="Use the detected chord name"
            type="button"
          >
            {detectedName}
          </button>
        )}
        <input
          aria-label="Custom chord name"
          className={cn(
            'h-8 min-w-0 flex-1 rounded-full bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground pointer-coarse:h-10 pointer-coarse:text-base',
            useCustom &&
              detectedName &&
              'bg-card shadow-sm dark:bg-foreground/15'
          )}
          onChange={(e) => onCustomNameChange(e.target.value)}
          onFocus={() => customName && onUseCustomChange(true)}
          placeholder={detectedName ? 'Or type your own' : 'Name this chord'}
          value={customName}
        />
      </div>
      <AndTooltip
        asChild
        trigger={
          <button
            // Not `disabled`: it still takes the pointer, so it can say why
            aria-disabled={!hasName}
            aria-label="Show the name on the diagram"
            aria-pressed={showName}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full ring-1 ring-foreground/12 transition-[background-color,opacity] outline-none ring-inset hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring active:scale-97 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent aria-disabled:active:scale-100 pointer-coarse:size-11"
            onClick={() => {
              if (hasName) onShowNameChange(!showName);
            }}
            type="button"
          >
            {showName ? (
              <EyeIcon className="size-4" />
            ) : (
              <EyeOffIcon className="size-4" />
            )}
          </button>
        }
      >
        {!hasName
          ? 'This chord has no name to show'
          : showName
            ? 'Hide the name on the diagram'
            : 'Show the name on the diagram'}
      </AndTooltip>
    </div>
  );
}
