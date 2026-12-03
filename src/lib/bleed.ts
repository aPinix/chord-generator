/**
 * Lets the scene fill an iPhone's screen in Safari, bars and all.
 *
 * Since iOS 26, Safari's status bar and toolbar are glass laid over the
 * page. What shows through them is the page itself, where the page reaches
 * beyond the part of the screen it is given. A page that is exactly as tall
 * as that part has nothing there, and Safari fills the gap with the page's
 * background colour: two flat bands, above and below the scene. Nothing
 * `position: fixed` can reach under the bars, and nor can a background.
 *
 * So the page is made taller than the screen by `--bleed` at each end, and
 * held scrolled down by that much. Nothing moves, as the page cannot be
 * scrolled by hand (see globals.css), but there is now page under the bars,
 * and the scene's picture is drawn out into it.
 *
 * Safari does not say how tall each bar is, only how much of the screen the
 * two take between them. That much is left at both ends, which is always
 * enough, wherever the bars are.
 */

/**
 * Runs before the page first paints (see the root layout): measures the
 * bleed, and keeps the page held there from then on.
 */
export const BLEED_SCRIPT = `(function () {
  var root = document.documentElement;
  // Only Safari's engine on iOS and iPadOS, from the version with glass
  // bars, and only in a browser tab: a home-screen app has no bars
  if (
    !window.CSS ||
    !CSS.supports('-webkit-touch-callout', 'none') ||
    !CSS.supports('anchor-name', '--a') ||
    navigator.standalone
  ) {
    return;
  }
  var bleed = 0;
  function isTyping() {
    var at = document.activeElement;
    return (
      !!at &&
      (at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName))
    );
  }
  // Safari moves the page up to keep a field clear of the keyboard: let it,
  // until the typing is over. It has no business moving it down.
  function hold() {
    if (!bleed) return;
    var off = window.scrollY - bleed;
    if (isTyping() ? off < -0.5 : Math.abs(off) > 0.5) {
      window.scrollTo(0, bleed);
    }
  }
  function measure() {
    // The screen's own size never turns with the phone
    var long = Math.max(screen.width, screen.height);
    var short = Math.min(screen.width, screen.height);
    var across = root.clientWidth;
    // A window that is not the full width of the screen has no bars over it
    var tall =
      Math.abs(across - short) < 2 ? long : Math.abs(across - long) < 2 ? short : 0;
    var gap = tall ? tall - root.clientHeight : 0;
    var next = gap > 0 ? Math.min(Math.ceil(gap), 240) : 0;
    if (next !== bleed) {
      bleed = next;
      root.style.setProperty('--bleed', bleed + 'px');
      root.toggleAttribute('data-bleed', bleed > 0);
    }
    hold();
  }
  try {
    history.scrollRestoration = 'manual';
  } catch (e) {}
  measure();
  window.__holdBleed = measure;
  ['DOMContentLoaded', 'load', 'pageshow', 'resize', 'orientationchange'].forEach(
    function (name) {
      window.addEventListener(name, measure);
    }
  );
  window.addEventListener('scroll', hold, { passive: true });
  document.addEventListener('focusout', function () {
    setTimeout(hold, 300);
  });
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', measure);
  }
})()`;

/** Runs once the page's content is in the document, still before it paints */
export const BLEED_HOLD_SCRIPT = 'window.__holdBleed&&window.__holdBleed()';
