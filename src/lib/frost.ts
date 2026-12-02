/**
 * A stand-in for `backdrop-filter`, for the browsers that mishandle it.
 *
 * The glass controls, the menus and the dialogs blur what is behind them
 * with a live `backdrop-filter`. The browser built into the Claude desktop
 * app drops those blurred layers for a frame whenever a small part of the
 * screen is redrawn under them, which shows as a dialog flashing away on a
 * hover or a press.
 *
 * There, the blur is made by hand instead. Each time the scene draws, it
 * hands over its picture; a small, blurred copy of it goes into the `--frost`
 * variable; and every glass surface paints that copy as its own background,
 * shifted so it lines up with the scene behind. It reads as glass, follows
 * the scene a frame or two behind, and involves no blur at all when the page
 * is composited.
 */

/**
 * Runs before the page first paints (see the root layout) and marks the
 * browsers that need the stand-in. globals.css switches on the mark.
 */
export const FROST_SCRIPT =
  "if(/\\bClaude\\//.test(navigator.userAgent))document.documentElement.dataset.glass='frost'";

/** Whether this browser was given the stand-in rather than the live blur */
export const usesFrost = () =>
  document.documentElement.dataset.glass === 'frost';

// What paints the frost: see the `glass`, `frost-panel` and `frost-veil`
// utilities in globals.css. Matched loosely so variants are caught too.
const SURFACES =
  '[class*="glass"], [class*="frost-panel"], [class*="frost-veil"]';

/** Long edge of the blurred copy, in pixels. It is stretched over the screen. */
const FROST_SIZE = 288;

let scratch: HTMLCanvasElement | null = null;
let current = '';
let previous = '';
let round = 0;
let isEncoding = false;
let isStale = false;

/**
 * Make a new blurred copy from `source` (the scene's canvas, or the still
 * image of it) and hand it to every glass surface.
 *
 * The drawing happens straight away, so a live canvas can be passed while
 * its frame is still in it; encoding and the swap follow a moment later.
 * It is meant to be called on every frame: a copy that arrives while the one
 * before is still being encoded simply waits its turn, and only the newest
 * one waiting is kept.
 */
export function updateFrost(
  source: CanvasImageSource,
  width: number,
  height: number
) {
  if (width < 2 || height < 2) return;
  scratch ??= document.createElement('canvas');
  const scale = FROST_SIZE / Math.max(width, height);
  const w = Math.max(Math.round(width * scale), 2);
  const h = Math.max(Math.round(height * scale), 2);
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w;
    scratch.height = h;
  }
  const ctx = scratch.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);

  if ('filter' in ctx) {
    // A touch richer than the scene, as glass is, and drawn a little
    // oversize so the blur has picture to pull in at the edges
    ctx.filter = 'blur(7px) saturate(1.5)';
    ctx.drawImage(source, -14, -14, w + 28, h + 28);
  } else {
    // No canvas filters: shrinking it right down and stretching it back is
    // a blur of its own
    const tiny = document.createElement('canvas');
    tiny.width = Math.max(Math.round(w / 9), 2);
    tiny.height = Math.max(Math.round(h / 9), 2);
    tiny.getContext('2d')?.drawImage(source, 0, 0, tiny.width, tiny.height);
    (ctx as CanvasRenderingContext2D).imageSmoothingQuality = 'high';
    (ctx as CanvasRenderingContext2D).drawImage(tiny, 0, 0, w, h);
  }

  if (isEncoding) isStale = true;
  else encode();
}

/** Turn what is on the scratch canvas into the picture the glass paints */
function encode() {
  if (!scratch) return;
  isEncoding = true;
  isStale = false;
  const mine = round;
  scratch.toBlob(
    (blob) => {
      void show(blob, mine).finally(() => {
        isEncoding = false;
        // The scene has drawn again since: that picture is the one to show
        if (isStale) encode();
      });
    },
    'image/jpeg',
    0.86
  );
}

async function show(blob: Blob | null, mine: number) {
  if (!blob || mine !== round) return;
  const url = URL.createObjectURL(blob);
  // Decoded before it is used, so no surface is ever left blank
  const probe = new Image();
  probe.src = url;
  try {
    await probe.decode();
  } catch {
    URL.revokeObjectURL(url);
    return;
  }
  if (mine !== round) {
    URL.revokeObjectURL(url);
    return;
  }
  const root = document.documentElement.style;
  // The copy before stays underneath for one more round, as a backstop
  if (previous) URL.revokeObjectURL(previous);
  previous = current;
  current = url;
  root.setProperty('--frost', `url("${current}")`);
  root.setProperty('--frost-under', previous ? `url("${previous}")` : 'none');
}

/** Forget the blurred copy: glass falls back to a plain tint. */
export function clearFrost() {
  round++;
  isStale = false;
  const root = document.documentElement.style;
  root.removeProperty('--frost');
  root.removeProperty('--frost-under');
  for (const url of [current, previous]) if (url) URL.revokeObjectURL(url);
  current = previous = '';
}

/**
 * Keep every glass surface's copy of the scene lined up with the scene.
 * Each surface is told where it sits on screen, and shifts its background
 * by that much. Returns a function that stops the watching.
 */
export function watchFrost() {
  const place = (surface: HTMLElement) => {
    const box = surface.getBoundingClientRect();
    surface.style.setProperty('--frost-x', `${-box.left.toFixed(1)}px`);
    surface.style.setProperty('--frost-y', `${-box.top.toFixed(1)}px`);
  };

  let frame = 0;
  let until = 0;
  const step = () => {
    frame = 0;
    for (const surface of document.querySelectorAll<HTMLElement>(SURFACES)) {
      place(surface);
    }
    if (performance.now() < until) frame = requestAnimationFrame(step);
  };
  // Menus and dialogs slide and settle into place: follow them for a while
  const follow = (milliseconds: number) => {
    until = Math.max(until, performance.now() + milliseconds);
    if (!frame) frame = requestAnimationFrame(step);
  };
  const followBriefly = () => follow(120);
  const followMove = () => follow(900);

  const appeared = new MutationObserver(followMove);
  appeared.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', followBriefly);
  document.addEventListener('scroll', followBriefly, true);
  document.addEventListener('transitionrun', followMove, true);
  document.addEventListener('animationstart', followMove, true);
  followMove();

  return () => {
    cancelAnimationFrame(frame);
    appeared.disconnect();
    window.removeEventListener('resize', followBriefly);
    document.removeEventListener('scroll', followBriefly, true);
    document.removeEventListener('transitionrun', followMove, true);
    document.removeEventListener('animationstart', followMove, true);
  };
}
