'use client';

import { XIcon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clearFrost, updateFrost, usesFrost, watchFrost } from '@/lib/frost';
import { cn } from '@/lib/utils';
import type { StringState } from '@/types/chord';
import { STRING_NAMES } from '@/types/chord';
import {
  type FretboardCallout,
  GuitarFretboard,
  type Strum,
} from '../guitar-fretboard';
import type { GuitarLook } from './guitar-looks';
import type { GuitarStage } from './guitar-stage';
import {
  DOUBLE_INLAYS,
  fretMid,
  fretX,
  neckFor,
  OPEN_BUTTON_X,
  SINGLE_INLAYS,
} from './neck';

const FINGER_NAMES = ['', 'index', 'middle', 'ring', 'pinky'] as const;
const MARKED_FRETS = new Set<number>([...SINGLE_INLAYS, ...DOUBLE_INLAYS]);

// The open/mute buttons sit over the headstock, just behind the nut
const TOGGLE_X = OPEN_BUTTON_X;
// Room for one row of projected points per fret wire, one point per string
// boundary, on the instrument with the most of each
const GRID_SIZE = 23 * 8 * 2;

// A drag has to travel this far before it slides the neck instead of pressing
const DRAG_THRESHOLD = 8;

// The logo's five rings, from the middle out, as [rx, ry]
const LOADER_RINGS = [
  [5, 6],
  [12, 14],
  [19, 22],
  [26, 30],
  [33, 38],
] as const;

interface GuitarSceneProps {
  strings: StringState[];
  onStringChange: (stringIndex: number, fret: number | 'X' | 0) => void;
  onFingerChange?: (stringIndex: number, finger: number | undefined) => void;
  /** Replace several strings at once, as one step */
  onStringsChange: (strings: StringState[]) => void;
  strum?: Strum | null;
  /** Open-string names, high string first. Defaults to standard tuning */
  stringNames?: readonly string[];
  /** Something to show beside the neck, pointing at `fret` */
  callout?: FretboardCallout | null | false;
  /** Which instrument the neck belongs to */
  look: GuitarLook;
  /** The dots are a suggestion being tried on, not the chord itself */
  isPreviewing?: boolean;
  /** Mirrored for a left-handed player: the nut on the right */
  isLeftHanded?: boolean;
  /** The pick crossed a string. `stringIndex` 0 is the high string. */
  onPluck?: (stringIndex: number, velocity: number, delay: number) => void;
  /** The pick was taken up: a good moment to load the chord's samples */
  onPickUp?: () => void;
  /** The pick was pressed without being dragged */
  onStrum?: () => void;
  /** A newly chosen guitar has taken its place in the scene */
  onGuitarShown?: () => void;
  /** Called once the guitar has arrived, or straight away without WebGL */
  onSettled?: () => void;
}

/**
 * The guitar in its room, with the fretboard's real buttons laid invisibly
 * over the 3D neck. The scene draws the wood, strings and finger dots; the
 * buttons keep clicks, the keyboard and screen readers working as before.
 */
export function GuitarScene({
  strings,
  onStringChange,
  onFingerChange,
  onStringsChange,
  strum,
  stringNames = STRING_NAMES,
  callout,
  look,
  isPreviewing = false,
  isLeftHanded = false,
  onPluck,
  onPickUp,
  onStrum,
  onGuitarShown,
  onSettled,
}: GuitarSceneProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<GuitarStage | null>(null);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const toggleRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const numberRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const muteAllRef = useRef<HTMLButtonElement>(null);
  const calloutRef = useRef<HTMLDivElement>(null);
  const pickRef = useRef<HTMLButtonElement>(null);
  const stillRef = useRef<HTMLImageElement>(null);
  const grid = useRef(new Float32Array(GRID_SIZE));
  // The neck as the page lays it out. The scene's own changes half a turn
  // later, when one instrument has spun out and the next is spinning in.
  const neck = neckFor(look);

  const [status, setStatus] = useState<'loading' | 'live' | 'failed'>(
    'loading'
  );
  const [hasSettled, setHasSettled] = useState(false);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const calloutFret = callout ? callout.fret : null;

  // Read by callbacks the stage holds on to, which must see current values
  const latest = useRef({
    strings,
    isPreviewing,
    isDark,
    calloutFret,
    look,
    isLeftHanded,
    onPluck,
    onGuitarShown,
    onSettled,
  });
  useEffect(() => {
    latest.current = {
      strings,
      isPreviewing,
      isDark,
      calloutFret,
      look,
      isLeftHanded,
      onPluck,
      onGuitarShown,
      onSettled,
    };
  });

  /** Move every button to where its part of the neck is on screen. */
  const layout = useCallback((stage: GuitarStage) => {
    const root = rootRef.current;
    if (!root) return;
    const points = grid.current;
    const point = { x: 0, y: 0 };
    // While one guitar spins out for another, the buttons step aside
    if (stage.isSwapping) root.dataset.swapping = '';
    else delete root.dataset.swapping;

    // The buttons on the page are for the instrument that was asked for; in
    // the half turn before it arrives they wait, out of the way
    const { stringY, halfWidthAt, pitchAt } = stage.neck;
    const stringCount = stage.neck.strings;
    const fretCount = stage.neck.frets;
    if (stringCount !== latest.current.strings.length) return;
    const columns = stringCount + 1;

    for (let fret = 0; fret <= fretCount; fret++) {
      const x = fretX(fret);
      const pitch = pitchAt(x);
      for (let edge = 0; edge < columns; edge++) {
        stage.project(x, (stringCount / 2 - edge) * pitch, 0, point);
        const at = (fret * columns + edge) * 2;
        points[at] = point.x;
        points[at + 1] = point.y;
      }
    }

    // Each fret cell is the box around its four projected corners
    for (let fret = 1; fret <= fretCount; fret++) {
      for (let string = 0; string < stringCount; string++) {
        const cell = cellRefs.current[(fret - 1) * stringCount + string];
        if (!cell) continue;
        const a = ((fret - 1) * columns + string) * 2;
        const b = (fret * columns + string) * 2;
        const xs = [points[a], points[a + 2], points[b], points[b + 2]];
        const ys = [points[a + 1], points[a + 3], points[b + 1], points[b + 3]];
        const left = Math.min(...xs);
        const top = Math.min(...ys);
        cell.style.transform = `translate(${left.toFixed(1)}px,${top.toFixed(1)}px)`;
        cell.style.width = `${(Math.max(...xs) - left).toFixed(1)}px`;
        cell.style.height = `${(Math.max(...ys) - top).toFixed(1)}px`;
      }
    }

    // Open/mute buttons: as big as the gap between two strings allows
    const first = stage.project(TOGGLE_X, stringY(0, 0), 0.2, { x: 0, y: 0 });
    const second = stage.project(TOGGLE_X, stringY(1, 0), 0.2, { x: 0, y: 0 });
    const gap = Math.hypot(second.x - first.x, second.y - first.y);
    const size = Math.min(Math.max(gap - 5, 24), 40);
    for (let string = 0; string < stringCount; string++) {
      const toggle = toggleRefs.current[string];
      if (!toggle) continue;
      stage.project(TOGGLE_X, stringY(string, 0), 0.2, point);
      toggle.style.transform = `translate(${(point.x - size / 2).toFixed(1)}px,${(point.y - size / 2).toFixed(1)}px)`;
      toggle.style.width = toggle.style.height = `${size.toFixed(1)}px`;
    }

    // Fret numbers run along the top edge
    for (let fret = 1; fret <= fretCount; fret++) {
      const number = numberRefs.current[fret - 1];
      if (!number) continue;
      const x = fretMid(fret);
      stage.project(x, halfWidthAt(x) + 0.72, 0, point);
      number.style.transform = `translate(${point.x.toFixed(1)}px,${point.y.toFixed(1)}px) translate(-50%,-50%)`;
    }

    // "Mute all" rests on the topmost of those buttons, as their heading
    if (muteAllRef.current) {
      stage.project(TOGGLE_X, stringY(stringCount - 1, 0), 0.2, point);
      const top = first.y <= point.y ? first : point;
      // A little clear of the button, now that it has a shape of its own
      const y = top.y - size / 2 - muteAllRef.current.offsetHeight / 2 - 5;
      // Keep the label on screen where the nut sits close to an edge
      const half = muteAllRef.current.offsetWidth / 2;
      const x = Math.min(
        Math.max(top.x, half + 4),
        root.clientWidth - half - 4
      );
      muteAllRef.current.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
    }

    // The handle over the pick, where it is kept
    if (pickRef.current) {
      stage.projectPickRest(point);
      pickRef.current.style.transform = `translate(${point.x.toFixed(1)}px,${point.y.toFixed(1)}px) translate(-50%,-50%)`;
    }

    // The suggestion rises from the edge of the neck, pointing at its fret
    const box = calloutRef.current;
    const fret = latest.current.calloutFret;
    if (box && fret) {
      const x = fretMid(fret);
      stage.project(x, halfWidthAt(x) + 0.4, 0, point);
      const width = box.offsetWidth;
      const left = Math.min(
        Math.max(point.x - width / 2, 12),
        root.clientWidth - width - 12
      );
      box.style.transform = `translate(${Math.round(left)}px,${Math.round(point.y)}px) translateY(-100%)`;
      box.style.setProperty(
        '--arrow-x',
        `${Math.min(Math.max(point.x - left, 16), width - 16)}px`
      );
    }
  }, []);

  // Start the scene. three.js is loaded here, after the page has painted.
  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    let stage: GuitarStage | null = null;
    let isCancelled = false;
    const coarse = window.matchMedia('(pointer: coarse)');
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const settle = () => {
      setHasSettled(true);
      latest.current.onSettled?.();
    };

    // At rest the canvas gives way to a still image of its last frame; the
    // moment anything moves, the canvas is back. `round` counts the changes,
    // so a picture that arrives late for its rest is thrown away.
    const still = stillRef.current;
    let round = 0;
    const isFrosted = usesFrost();
    let stillUrl = '';
    const showCanvas = () => {
      round++;
      canvas.style.visibility = '';
      if (still) still.style.visibility = 'hidden';
    };
    const showStill = async () => {
      const mine = ++round;
      if (!stage || !still) return;
      const picture = await stage.capture();
      if (!picture || mine !== round || isCancelled) return;
      const url = URL.createObjectURL(picture);
      still.src = url;
      try {
        await still.decode();
      } catch {
        // An image that will not decode is simply not shown
        URL.revokeObjectURL(url);
        return;
      }
      if (mine !== round || isCancelled) {
        URL.revokeObjectURL(url);
        return;
      }
      if (stillUrl) URL.revokeObjectURL(stillUrl);
      stillUrl = url;
      still.style.visibility = 'visible';
      canvas.style.visibility = 'hidden';
      // The stand-in glass takes its blurred copy from the same picture
      if (isFrosted) {
        updateFrost(still, still.naturalWidth, still.naturalHeight);
      }
    };

    // The glass is a live blur wherever the browser can be trusted with
    // one. Where it cannot, the stand-in gets a fresh picture on every
    // frame the scene draws: see lib/frost.ts.
    const stopFrost = isFrosted ? watchFrost() : null;
    const handleFrame = () => {
      if (isFrosted) updateFrost(canvas, canvas.width, canvas.height);
    };
    const handleActivity = (isActive: boolean) => {
      if (isActive) showCanvas();
      else showStill();
    };

    // Dialogs and sheets mark themselves as covering the scene. While one is
    // up, the scene holds still.
    const watchCover = new MutationObserver(() => {
      stage?.setCovered(document.querySelector('[data-covers-scene]') !== null);
    });
    watchCover.observe(document.body, { childList: true, subtree: true });

    // The canvas is the size of the scene, plus whatever the page lets it
    // run on above and below (the `--bleed` in globals.css)
    const resize = () => {
      stage?.setSize(
        root.clientWidth,
        root.clientHeight,
        coarse.matches,
        Math.max(-canvas.offsetTop, 0)
      );
    };

    const start = async () => {
      try {
        const [{ GuitarStage: Stage }] = await Promise.all([
          import('./guitar-stage'),
          // The finger numbers are drawn with the interface font
          document.fonts?.ready,
        ]);
        if (isCancelled) return;
        stage = new Stage({
          canvas,
          look: latest.current.look,
          isDark: latest.current.isDark,
          reducedMotion,
          fontFamily: getComputedStyle(document.body).fontFamily,
          onLayout: layout,
          onSettled: settle,
          onPluck: (string, velocity, delay) =>
            latest.current.onPluck?.(string, velocity, delay),
          onSwapped: () => latest.current.onGuitarShown?.(),
          onActivity: handleActivity,
          onFrame: handleFrame,
        });
        stage.setMirrored(latest.current.isLeftHanded);
        stageRef.current = stage;
        stage.setStrings(latest.current.strings, latest.current.isPreviewing);
        resize();
        setStatus('live');
        if (reducedMotion) settle();
      } catch (error) {
        // No WebGL: the flat fretboard does the same job
        console.warn('3D scene unavailable, using the flat fretboard', error);
        if (isCancelled) return;
        setStatus('failed');
        settle();
      }
    };
    start();

    const observer = new ResizeObserver(resize);
    observer.observe(root);
    observer.observe(canvas);

    // Scrolling slides along the neck; nothing else here scrolls
    const handleWheel = (event: WheelEvent) => {
      if (!stage?.canPan) return;
      event.preventDefault();
      const delta =
        Math.abs(event.deltaY) > Math.abs(event.deltaX)
          ? event.deltaY
          : event.deltaX;
      stage.panBy(-delta);
    };
    root.addEventListener('wheel', handleWheel, { passive: false });

    // The room leans after a mouse; a finger is busy doing other things
    const handleGaze = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      stage?.setPointer(
        (event.clientX / window.innerWidth) * 2 - 1,
        1 - (event.clientY / window.innerHeight) * 2
      );
    };
    const handleGazeAway = () => stage?.setPointer(0, 0);
    window.addEventListener('pointermove', handleGaze, { passive: true });
    document.documentElement.addEventListener('pointerleave', handleGazeAway);

    return () => {
      isCancelled = true;
      watchCover.disconnect();
      stopFrost?.();
      clearFrost();
      if (stillUrl) URL.revokeObjectURL(stillUrl);
      observer.disconnect();
      root.removeEventListener('wheel', handleWheel);
      window.removeEventListener('pointermove', handleGaze);
      document.documentElement.removeEventListener(
        'pointerleave',
        handleGazeAway
      );
      stage?.dispose();
      stageRef.current = null;
    };
  }, [layout]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun once live
  useEffect(() => {
    stageRef.current?.setDark(isDark);
  }, [isDark, status]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun once live
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.setStrings(strings, isPreviewing);
    // A chord from the library may sit further up the neck than is in view
    const frets = strings.flatMap((s) =>
      typeof s.fret === 'number' && s.fret > 0 ? [s.fret] : []
    );
    if (frets.length) stage.showFrets(Math.min(...frets), Math.max(...frets));
  }, [strings, isPreviewing, status]);

  useEffect(() => {
    if (strum) stageRef.current?.strum(strum.speed);
  }, [strum]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun once live
  useEffect(() => {
    stageRef.current?.setGuitar(look);
  }, [look, status]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun once live
  useEffect(() => {
    stageRef.current?.setMirrored(isLeftHanded);
  }, [isLeftHanded, status]);

  // The callout is placed by the same pass that places the buttons
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when it moves
  useEffect(() => {
    if (stageRef.current) layout(stageRef.current);
  }, [calloutFret, layout]);

  // "Mute all / Open all" only affects strings without a finger on them
  const unfretted = strings.filter((s) => s.fret === 0 || s.fret === 'X');
  const allUnfrettedMuted =
    unfretted.length > 0 && unfretted.every((s) => s.fret === 'X');

  const handleToggleAll = () => {
    const next = allUnfrettedMuted ? 0 : 'X';
    onStringsChange(
      strings.map((s) =>
        s.fret === 0 || s.fret === 'X' ? { ...s, fret: next } : s
      )
    );
  };

  const pressFret = (string: number, fret: number, backwards: boolean) => {
    const current = strings[string];
    const place = (next: StringState) =>
      onStringsChange(strings.map((s, index) => (index === string ? next : s)));
    // Pressing the same fret goes round: nothing there, any finger, 1, 2, 3,
    // 4, and back to nothing. The right button goes round the other way.
    if (current.fret !== fret) {
      // Nothing here yet. Forwards the round starts at any finger; backwards
      // it starts at the little finger.
      if (backwards && onFingerChange) place({ fret, finger: 4 });
      else onStringChange(string, fret);
      return;
    }
    if (!onFingerChange) return;
    const finger = current.finger;
    if (backwards ? finger === undefined : finger === 4) {
      // The end of the round: the finger comes off and the string is open
      place({ fret: 0, finger: undefined });
      return;
    }
    onFingerChange(
      string,
      backwards
        ? finger === 1
          ? undefined
          : (finger ?? 1) - 1
        : (finger ?? 0) + 1
    );
  };

  const pressAnyFinger = (string: number, fret: number) => {
    const current = strings[string];
    if (current.fret === fret && current.finger === undefined) return;
    onStringsChange(
      strings.map((s, index) =>
        index === string ? { fret, finger: undefined } : s
      )
    );
  };

  const pressToggle = (string: number) => {
    const current = strings[string].fret;
    if (current === 'X') {
      onStringChange(string, 0);
    } else if (current === 0) {
      onStringChange(string, 'X');
    } else {
      // Lifting the finger leaves the string open
      onStringsChange(
        strings.map((s, index) =>
          index === string ? { fret: 0, finger: undefined } : s
        )
      );
    }
  };

  // The pick: held down it follows the pointer and plays what it crosses;
  // pressed and let go without moving, it strums the chord
  const pickDrag = useRef<{ id: number; x: number; y: number } | null>(null);
  const pickMoved = useRef(false);

  const movePick = (event: React.PointerEvent) => {
    const root = rootRef.current;
    if (!root) return;
    const bounds = root.getBoundingClientRect();
    stageRef.current?.movePick(
      event.clientX - bounds.left,
      event.clientY - bounds.top
    );
  };

  const handlePickDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pickDrag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    pickMoved.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Without capture the pick is simply dropped when it leaves its handle
    }
    onPickUp?.();
  };

  const handlePickMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const held = pickDrag.current;
    if (!held || held.id !== event.pointerId) return;
    event.stopPropagation();
    if (!pickMoved.current) {
      // A press that stays put is a click, not a pick-up
      if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < 5) {
        return;
      }
      pickMoved.current = true;
      event.currentTarget.dataset.held = '';
      stageRef.current?.grabPick();
    }
    movePick(event);
  };

  const handlePickUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const held = pickDrag.current;
    if (!held || held.id !== event.pointerId) return;
    event.stopPropagation();
    pickDrag.current = null;
    delete event.currentTarget.dataset.held;
    stageRef.current?.dropPick();
  };

  /** The fret cell an event came from, if any */
  const cellOf = (target: EventTarget | null) => {
    const element =
      target instanceof Element ? target.closest('[data-fret]') : null;
    if (!(element instanceof HTMLElement)) return null;
    return {
      string: Number(element.dataset.string),
      fret: Number(element.dataset.fret),
    };
  };

  // Dragging along the neck slides it; a press that stays put is a click
  const drag = useRef<{
    id: number;
    start: number;
    cross: number;
    last: number;
    time: number;
    velocity: number;
    isActive: boolean;
  } | null>(null);
  const wasDragged = useRef(false);

  const alongNeck = (event: React.PointerEvent) => event.clientX;
  const acrossNeck = (event: React.PointerEvent) => event.clientY;

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    wasDragged.current = false;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!stageRef.current?.canPan) return;
    drag.current = {
      id: event.pointerId,
      start: alongNeck(event),
      cross: acrossNeck(event),
      last: alongNeck(event),
      time: event.timeStamp,
      velocity: 0,
      isActive: false,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;

    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const position = alongNeck(event);

    if (!current.isActive) {
      const travelled = Math.abs(position - current.start);
      if (travelled < DRAG_THRESHOLD) return;
      // Mostly across the strings: not a slide along the neck
      if (Math.abs(acrossNeck(event) - current.cross) > travelled) {
        drag.current = null;
        return;
      }
      current.isActive = true;
      current.last = position;
      current.time = event.timeStamp;
      wasDragged.current = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Capture keeps the slide going off the edge; it works without
      }
      return;
    }

    const elapsed = Math.max(event.timeStamp - current.time, 1);
    const moved = position - current.last;
    current.velocity = current.velocity * 0.4 + (moved / elapsed) * 600;
    current.last = position;
    current.time = event.timeStamp;
    stage.panBy(moved);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    if (current.isActive) stageRef.current?.fling(current.velocity);
  };

  if (status === 'failed') {
    return (
      <div className="absolute inset-0 flex items-center bg-stage">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <GuitarFretboard
            callout={callout}
            onFingerChange={onFingerChange}
            onStringChange={onStringChange}
            onStringsChange={onStringsChange}
            stringNames={stringNames}
            strings={strings}
            strum={strum}
            visibleFrets={neck.frets}
          />
        </div>
      </div>
    );
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the whole scene takes the pointer: dragging the pick, and telling a drag from a press on the buttons inside it
    <div
      className="group/scene absolute inset-0 touch-none select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
      data-settled={hasSettled || undefined}
      onAuxClick={(event) => {
        // The middle button always leaves a plain red dot, "any finger":
        // on an empty fret it puts one there, and a numbered finger turns
        // into one
        const cell = event.button === 1 ? cellOf(event.target) : null;
        if (!cell) return;
        event.preventDefault();
        pressAnyFinger(cell.string, cell.fret);
      }}
      onClickCapture={(event) => {
        // The click that ends a drag is not a press
        if (wasDragged.current) {
          wasDragged.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onContextMenu={(event) => {
        // Right-click goes round the fingers the other way
        const cell = cellOf(event.target);
        if (!cell) return;
        event.preventDefault();
        pressFret(cell.string, cell.fret, true);
      }}
      onFocus={(event) => {
        const cell = cellOf(event.target);
        if (!cell || !event.target.matches(':focus-visible')) return;
        stageRef.current?.showFrets(cell.fret, cell.fret);
      }}
      onMouseDown={(event) => {
        // Where the middle button scrolls the page, it must not start to
        if (event.button === 1 && cellOf(event.target)) event.preventDefault();
      }}
      onPointerCancel={handlePointerUp}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      ref={rootRef}
    >
      <canvas
        aria-hidden="true"
        className="scene-picture opacity-0 transition-opacity duration-700 ease-out data-live:opacity-100 motion-reduce:transition-none"
        data-live={status === 'live' || undefined}
        ref={canvasRef}
        // A picture only: the buttons laid over it are what take focus
        tabIndex={-1}
      />
      {/* Until the guitar is there: the logo, its rings rippling outwards */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center transition-[opacity,visibility] duration-500 ease-out data-done:invisible data-done:opacity-0 motion-reduce:transition-none"
        data-done={status !== 'loading' || undefined}
        role="status"
      >
        {status === 'loading' && <span className="sr-only">Loading</span>}
        <svg
          aria-hidden="true"
          className="scene-loader h-16 w-auto text-pick"
          fill="none"
          viewBox="17.5 8.5 61 73.5"
        >
          <mask
            height="73.5"
            id="loader-rings"
            maskUnits="userSpaceOnUse"
            width="61"
            x="17.5"
            y="8.5"
          >
            <rect fill="white" height="73.5" width="61" x="17.5" y="8.5" />
            <g stroke="black" strokeLinecap="round" strokeWidth="3">
              {LOADER_RINGS.map(([rx, ry], index) => (
                <ellipse
                  className="scene-loader-ring"
                  cx="48"
                  cy="40"
                  key={rx}
                  rx={rx}
                  ry={ry}
                  style={{ '--i': index } as React.CSSProperties}
                />
              ))}
            </g>
          </mask>
          <path
            d="M48 80C39.5 80 19.5 45.5 19.5 30C19.5 17.5 30.5 10.5 48 10.5C65.5 10.5 76.5 17.5 76.5 30C76.5 45.5 56.5 80 48 80Z"
            fill="currentColor"
            mask="url(#loader-rings)"
          />
        </svg>
      </div>
      {/*
        The scene at rest. Whenever nothing in it is moving, this picture of
        the last frame takes the canvas's place and the canvas is hidden, so
        the browser is compositing a plain image, and three.js is idle.
      */}
      {/* biome-ignore lint/performance/noImgElement: a copy of the canvas, not content */}
      <img
        alt=""
        aria-hidden="true"
        className="scene-picture invisible"
        draggable={false}
        ref={stillRef}
      />

      {/* Everything below is placed over the neck by `layout` */}
      <div
        className="absolute inset-0 opacity-0 transition-opacity duration-500 group-data-settled/scene:opacity-100 group-data-swapping/scene:opacity-0! group-data-swapping/scene:duration-150 motion-reduce:transition-none"
        inert={!hasSettled}
      >
        {/* Dark glass with white letters, like the string buttons under it:
            it sits on the headstock, which may be pale maple or near black,
            and neither theme's text colour reads on both */}
        <button
          className="absolute top-0 left-0 h-5.5 rounded-full bg-black/60 px-2.5 text-[0.6875rem] leading-none font-semibold whitespace-nowrap text-white transition-colors outline-none after:absolute after:-inset-x-1 after:-top-3 after:bottom-0 hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-white disabled:bg-black/30 disabled:text-white/60 disabled:hover:bg-black/30"
          disabled={unfretted.length === 0}
          onClick={handleToggleAll}
          ref={muteAllRef}
          type="button"
        >
          {allUnfrettedMuted ? 'Open all' : 'Mute all'}
        </button>

        {strings.map((_, string) => {
          const state = strings[string];
          const isOpen = state.fret === 0;
          const isMuted = state.fret === 'X';
          const name = stringNames[string];
          const label = isMuted
            ? 'muted. Click to open it'
            : isOpen
              ? 'open. Click to mute it'
              : `fretted at ${state.fret}. Click to lift the finger`;

          return (
            <button
              aria-label={`${name} string, ${label}`}
              className={cn(
                // Dark glass in both themes: it sits on the guitar, not the room.
                // An open string reads clearly, a fretted one is dimmed, a
                // muted one turns red.
                'absolute top-0 left-0 flex items-center justify-center rounded-full text-[0.8125rem] leading-none font-bold text-white transition-colors outline-none after:absolute after:-inset-1.5 focus-visible:ring-2 focus-visible:ring-white',
                // The shadow lifts it off the pick, which is the same red and
                // can lie under the lowest button
                isMuted &&
                  'bg-pick/90 shadow-[0_1px_5px_rgb(0_0_0/0.45)] hover:bg-pick',
                isOpen && 'bg-black/60 hover:bg-black/75',
                !isMuted &&
                  !isOpen &&
                  'bg-black/25 text-white/55 hover:bg-black/50 hover:text-white'
              )}
              key={`toggle-${string}`}
              onClick={() => pressToggle(string)}
              ref={(element) => {
                toggleRefs.current[string] = element;
              }}
              title={
                isMuted
                  ? 'Muted string'
                  : isOpen
                    ? 'Open string'
                    : 'Lift finger'
              }
              type="button"
            >
              {isMuted ? (
                <XIcon
                  aria-hidden="true"
                  className="size-3.5"
                  strokeWidth={3}
                />
              ) : (
                <span aria-hidden="true">{name}</span>
              )}
            </button>
          );
        })}

        {Array.from({ length: neck.frets }, (_, index) => {
          const fret = index + 1;
          return (
            <span
              aria-hidden="true"
              className={cn(
                // Quiet, with a thin outline so they still read over the room
                // and the guitar's body. The frets with a dot stand out.
                'pointer-events-none absolute top-0 left-0 tabular-nums [paint-order:stroke_fill]',
                MARKED_FRETS.has(fret)
                  ? 'text-[0.8125rem] font-bold text-stage-foreground [-webkit-text-stroke:2.5px_var(--number-edge)]'
                  : 'text-[0.6875rem] font-medium text-stage-foreground/55 [-webkit-text-stroke:2px_var(--number-edge)]'
              )}
              key={`number-${fret}`}
              ref={(element) => {
                numberRefs.current[index] = element;
              }}
            >
              {fret}
            </span>
          );
        })}

        {Array.from({ length: neck.frets }, (_, fretIndex) =>
          strings.map((_, string) => {
            const fret = fretIndex + 1;
            const state = strings[string];
            const isActive = state.fret === fret;
            const finger = isActive ? state.finger : undefined;

            return (
              <button
                aria-label={`${stringNames[string]} string, fret ${fret}${
                  isActive
                    ? finger
                      ? `, ${FINGER_NAMES[finger]} finger`
                      : ', any finger'
                    : ''
                }`}
                aria-pressed={isActive}
                // Clear glass: the scene draws the dot, this takes the press.
                // The faint dot under the pointer is drawn here in the page,
                // so merely moving the mouse never wakes the 3D scene.
                className="absolute top-0 left-0 rounded-lg outline-none after:absolute after:top-1/2 after:left-1/2 after:size-6 after:-translate-1/2 after:rounded-full after:bg-bone/40 after:opacity-0 after:transition-opacity after:duration-100 hover:after:opacity-100 focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:ring-inset focus-visible:after:opacity-100 aria-pressed:after:hidden"
                data-fret={fret}
                data-string={string}
                key={`cell-${fret}-${string}`}
                onClick={(event) => pressFret(string, fret, event.shiftKey)}
                ref={(element) => {
                  cellRefs.current[fretIndex * strings.length + string] =
                    element;
                }}
                type="button"
              />
            );
          })
        )}

        {/*
          Over the 3D pick. The scene draws the pick itself; this is what the
          pointer takes hold of, and what the keyboard can press to strum.
        */}
        <button
          aria-label="Pick. Drag it across the strings to play them, or press it to strum"
          className="absolute top-0 left-0 size-11 cursor-grab touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white data-held:cursor-none"
          onClick={(event) => {
            event.stopPropagation();
            // From the keyboard, or a press that never became a drag
            if (event.detail === 0 || !pickMoved.current) onStrum?.();
            pickMoved.current = false;
          }}
          onLostPointerCapture={handlePickUp}
          onPointerCancel={handlePickUp}
          onPointerDown={handlePickDown}
          onPointerMove={handlePickMove}
          onPointerUp={handlePickUp}
          ref={pickRef}
          title="Drag the pick across the strings"
          type="button"
        />

        {callout && (
          <div className="absolute top-0 left-0 z-10 pb-2" ref={calloutRef}>
            {callout.node}
          </div>
        )}
      </div>
    </div>
  );
}
