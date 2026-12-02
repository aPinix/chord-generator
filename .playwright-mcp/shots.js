// Takes the README's screenshots. Run it with the Playwright MCP's
// "run code" tool against a running copy of the app (see URL below).
// They are saved as JPEGs, which is what the README shows.
async (page) => {
  const URL = 'http://localhost:3111/';
  const dir = '/Users/apinix/git/aPinix/apps/chord-generator/.github/assets';
  // Leave empty to take them all, or name the ones to retake
  const ONLY = [];
  const wants = (name) => ONLY.length === 0 || ONLY.includes(name);
  const browser = page.context().browser();
  const done = [];

  /** A fresh visit in one theme, with one instrument, settled and quiet */
  const open = async (theme, guitar, opts = {}) => {
    const ctx = await browser.newContext({
      viewport: opts.viewport ?? { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      hasTouch: !!opts.touch,
      isMobile: !!opts.touch,
    });
    await ctx.addInitScript(
      ([t, g]) => {
        try {
          localStorage.setItem('theme-mode-fretmaker', t);
          localStorage.setItem('chord-diagram-guitar', g);
        } catch {}
      },
      [theme, guitar]
    );
    const p = await ctx.newPage();
    await p.goto(URL);
    // The Diagram button's pulse and the dev overlay stay out of the picture
    await p.addStyleTag({
      content:
        'nextjs-portal{display:none!important}.nudge,.nudge::after{animation:none!important}',
    });
    await p.waitForSelector('.scene[data-ready]', { timeout: 30000 });
    await p
      .getByRole('button', {
        name: theme === 'dark' ? 'Dark theme' : 'Light theme',
      })
      .first()
      .click();
    // The guitar arrives, the room goes soft, day turns to night
    await p.waitForTimeout(4500);
    return { ctx, p };
  };
  const rest = async (p, ms = 900) => {
    await p.mouse.move(5, 5);
    await p.waitForTimeout(ms);
  };
  const load = async (p, name) => {
    const input = p.getByPlaceholder(/Find a chord/);
    await input.fill(name);
    await p.waitForTimeout(500);
    await input.press('Enter');
    await rest(p, 1400);
  };
  const fret = (p, label) =>
    p.getByRole('button', { name: label, exact: true }).first().click();

  for (const theme of ['light', 'dark']) {
    if (wants(`hero-${theme}`)) {
      const { ctx, p } = await open(theme, 'acoustic_guitar_nylon');
      await load(p, 'Cmaj7');
      await p.screenshot({ path: `${dir}/hero-${theme}.jpg` });
      done.push(`hero-${theme}`);
      await ctx.close();
    }

    // A chord built by hand, and the usual shape offered for it
    if (wants(`suggestion-${theme}`)) {
      const { ctx, p } = await open(theme, 'electric_guitar_clean');
      await fret(p, 'A string, fret 3');
      await fret(p, 'D string, fret 2');
      await fret(p, 'B string, fret 1');
      await rest(p, 900);
      const offer = p.getByRole('button', { name: /^(Use|Switch to) the usual/ });
      await offer.hover();
      await p.waitForTimeout(900);
      const callout = await offer.boundingBox();
      const heading = await p
        .getByRole('button', { name: /Mute all|Open all/ })
        .boundingBox();
      await p.screenshot({
        path: `${dir}/suggestion-${theme}.jpg`,
        clip: {
          x: Math.max(heading.x - 60, 0),
          y: callout.y - 40,
          width: 820,
          height: 400,
        },
      });
      done.push(`suggestion-${theme}`);
      await ctx.close();
    }

    if (wants(`browse-${theme}`)) {
      const { ctx, p } = await open(theme, 'acoustic_guitar_steel');
      await p.keyboard.press('Meta+k');
      await rest(p, 1400);
      await p.screenshot({ path: `${dir}/browse-${theme}.jpg` });
      done.push(`browse-${theme}`);
      await ctx.close();
    }

    if (wants(`tuning-${theme}`)) {
      const { ctx, p } = await open(theme, 'acoustic_guitar_steel');
      await load(p, 'D');
      await p.getByRole('button', { name: /^Tuning:/ }).click();
      await p.waitForTimeout(600);
      await p.getByRole('button', { name: /^Drop D/ }).click();
      await rest(p, 900);
      const menu = await p
        .getByRole('list', { name: 'Preset tunings' })
        .locator(
          'xpath=ancestor::*[@data-slot="popover-content" or @role="dialog"][1]'
        )
        .boundingBox();
      await p.screenshot({
        path: `${dir}/tuning-${theme}.jpg`,
        clip: {
          x: Math.max(menu.x - 24, 0),
          y: Math.max(menu.y - 24, 0),
          width: 517,
          height: Math.min(menu.height + 150, 900 - Math.max(menu.y - 24, 0)),
        },
      });
      done.push(`tuning-${theme}`);
      await ctx.close();
    }

    if (wants(`export-${theme}`)) {
      const { ctx, p } = await open(theme, 'electric_guitar_jazz');
      await load(p, 'Am7');
      await p.getByRole('button', { name: /^Chord diagram/ }).click();
      await rest(p, 1600);
      const sheet = await p.getByRole('dialog').boundingBox();
      await p.screenshot({
        path: `${dir}/export-${theme}.jpg`,
        clip: { x: 0, y: sheet.y - 40, width: 1440, height: 900 - sheet.y + 40 },
      });
      done.push(`export-${theme}`);
      await ctx.close();
    }

    if (wants(`mobile-${theme}`)) {
      const { ctx, p } = await open(theme, 'acoustic_guitar_nylon', {
        viewport: { width: 390, height: 844 },
        touch: true,
      });
      await p.getByRole('button', { name: /^Am, frets/ }).tap();
      await p.waitForTimeout(1800);
      await p.screenshot({ path: `${dir}/mobile-${theme}.jpg` });
      done.push(`mobile-${theme}`);
      await ctx.close();
    }
  }

  if (wants('zen')) {
    const { ctx, p } = await open('dark', 'distortion_guitar');
    await load(p, 'G');
    await p.getByRole('button', { name: /Zen mode/ }).click();
    await p.mouse.move(720, 300);
    await p.waitForTimeout(2200);
    await p.screenshot({ path: `${dir}/zen.jpg` });
    done.push('zen');
    await ctx.close();
  }

  return done;
}
