// Records the README's demo. Run it with the Playwright MCP's "run code"
// tool against a running copy of the app (see URL below). It saves frames
// as fast as the page allows; the time each file was written paces the
// video that ffmpeg then makes of them. Returns how many frames it took.
async (page) => {
  const URL = 'http://localhost:3111/';
  // Somewhere outside the repository: the frames are raw material
  const dir = '/private/tmp/fretmaker-demo';
  const browser = page.context().browser();
  const size = { width: 1280, height: 800 };
  const ctx = await browser.newContext({
    viewport: size,
    deviceScaleFactor: 1,
    colorScheme: 'light',
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('theme-mode-fretmaker', 'light');
      localStorage.setItem('chord-diagram-guitar', 'acoustic_guitar_nylon');
    } catch {}
    // A visible cursor, since recordings don't show the real one
    const install = () => {
      if (document.getElementById('demo-cursor')) return;
      const c = document.createElement('div');
      c.id = 'demo-cursor';
      c.style.cssText =
        'position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(16,37,30,.28);border:2px solid rgba(255,255,255,.95);box-shadow:0 1px 4px rgba(0,0,0,.35);pointer-events:none;z-index:2147483647;transition:transform .12s ease, background .12s ease;';
      document.documentElement.appendChild(c);
      addEventListener(
        'mousemove',
        (e) => {
          c.style.left = `${e.clientX}px`;
          c.style.top = `${e.clientY}px`;
        },
        true
      );
      addEventListener(
        'mousedown',
        () => {
          c.style.transform = 'scale(.7)';
          c.style.background = 'rgba(225,29,72,.5)';
        },
        true
      );
      addEventListener(
        'mouseup',
        () => {
          c.style.transform = '';
          c.style.background = 'rgba(16,37,30,.28)';
        },
        true
      );
      const s = document.createElement('style');
      s.textContent =
        'nextjs-portal{display:none!important}.nudge,.nudge::after{animation:none!important}';
      document.documentElement.appendChild(s);
    };
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', install);
    else install();
  });
  const p = await ctx.newPage();
  const wait = (ms) => p.waitForTimeout(ms);
  // Move like a hand would: in steps, towards the centre of an element
  const moveTo = async (x, y, steps = 18) => {
    await p.mouse.move(x, y, { steps });
  };
  const goto = async (locator, steps = 18) => {
    const b = await locator.boundingBox();
    await moveTo(b.x + b.width / 2, b.y + b.height / 2, steps);
    return b;
  };
  const click = async (locator, pause = 500) => {
    await goto(locator);
    await wait(120);
    await p.mouse.down();
    await wait(70);
    await p.mouse.up();
    await wait(pause);
  };
  const button = (name) => p.getByRole('button', { name }).first();

  await p.goto(URL);
  await p.waitForSelector('.scene[data-ready]', { timeout: 30000 });
  await p.mouse.move(640, 400);
  await wait(3200);

  let recording = true;
  let frame = 0;
  const recorder = (async () => {
    while (recording) {
      const name = String(frame++).padStart(5, '0');
      try {
        await p.screenshot({
          path: `${dir}/f${name}.jpg`,
          type: 'jpeg',
          quality: 90,
        });
      } catch {}
    }
  })();
  await wait(700);

  // Popular chords play as you pick them
  for (const n of ['G', 'C', 'D', 'Em']) {
    await click(button(new RegExp(`^${n}, frets`)), 950);
  }

  // Build a chord by hand; the usual shape is offered
  await click(button(/^Clear the fretboard/), 500);
  await click(p.getByRole('button', { name: 'A string, fret 3', exact: true }).first(), 350);
  await click(p.getByRole('button', { name: 'D string, fret 2', exact: true }).first(), 350);
  await click(p.getByRole('button', { name: 'B string, fret 1', exact: true }).first(), 800);
  const offer = button(/^(Use|Switch to) the usual/);
  await goto(offer, 22);
  await wait(1300);
  await click(offer, 900);
  await click(p.getByRole('button', { name: 'Strum', exact: true }), 1300);

  // Another guitar, in another room
  await click(p.locator('[aria-label="Guitar sound"]').first(), 900);
  await click(p.getByRole('option', { name: 'Steel Acoustic' }), 3600);
  await click(p.locator('[aria-label="Guitar sound"]').first(), 900);
  await click(p.getByRole('option', { name: 'Distortion' }), 3600);

  // After dark
  await click(button('Dark theme'), 3000);

  // Browse the library
  await goto(button(/Browse/));
  await wait(200);
  await p.keyboard.press('Meta+k');
  await wait(1100);
  await p.keyboard.type('maj7', { delay: 110 });
  await wait(800);
  await p.keyboard.press('ArrowDown');
  await wait(300);
  await p.keyboard.press('ArrowRight');
  await wait(300);
  await p.keyboard.press('ArrowRight');
  await wait(400);
  await p.keyboard.press('Space');
  await wait(900);
  await p.keyboard.press('Enter');
  await wait(1500);

  // Tuning
  await click(button(/^Tuning:/), 800);
  await click(button(/^Drop D/), 1000);
  await p.keyboard.press('Escape');
  await wait(900);

  // The diagram, ready to take away
  await click(button(/^Chord diagram/), 2400);
  await p.keyboard.press('Escape');
  await wait(1000);

  // Zen mode: strum with the pick
  await click(button(/Zen mode/), 1500);
  await moveTo(640, 170, 20);
  await wait(300);
  for (let i = 0; i < 3; i++) {
    await p.mouse.down();
    await moveTo(660, 640, 22);
    await p.mouse.up();
    await wait(450);
    await moveTo(640, 170, 14);
    await wait(250);
  }
  await wait(700);
  await p.keyboard.press('Escape');
  await wait(1500);

  recording = false;
  await recorder;
  await ctx.close();
  return frame;
}
