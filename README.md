<div align="center">

<img src="public/images/app/fretmaker-logo.svg" alt="" width="88" />

# Fretmaker

**Build any chord on a 3D guitar or bass, hear it, and drop a clean diagram straight into your lyric sheet.**

[**Open Fretmaker →**](https://fretmaker.vercel.app)

[![Live](https://img.shields.io/badge/live-fretmaker.vercel.app-e11d48?style=flat-square)](https://fretmaker.vercel.app)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000?style=flat-square&logo=nextdotjs)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-10251e?style=flat-square)](#license)

<br />

<a href=".github/assets/demo.mp4">
  <img src=".github/assets/demo-poster.png" alt="Play the demo: picking popular chords, building a C by hand and accepting the suggested shape, changing guitar and room, switching to dark mode, browsing the library, retuning to Drop D, opening the diagram and strumming in Zen mode" width="100%" />
</a>

<sub><a href=".github/assets/demo.mp4">Watch the 42-second demo</a>. In the app, every chord you pick also plays.</sub>

</div>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-dark.png" />
  <img src=".github/assets/hero-light.png" alt="Fretmaker showing Cmaj7 on a nylon-string guitar in a bedroom, with numbered finger dots on the neck, the frets and notes, a search field and a row of popular chords" width="100%" />
</picture>

## Why

As a guitarist, I wanted a quick way to make those little chord boxes for the cheat sheets in my lyric documents. Drawing them by hand was slow, and most generators looked dated or couldn't do the chord I needed. So I built one that's pleasant to play with, and gives you a crisp image at the end.

## What you can do

### Build a chord and hear it

Click a fret to place a finger. Click it again to choose which finger (1 index, 2 middle, 3 ring, 4 pinky); one more click after the pinky takes the finger off again. Right-click or Shift-click goes round the other way, and a middle-click leaves a plain dot for "any finger". Click the buttons beside the nut to mute or open a string, or **Mute all** above them.

Fretmaker names the chord as you go, slash chords included, and shows the frets and the notes that sound. The name is also in the browser tab. Open strings below the chord are left out of the name, as a player would leave them out: fret a C and it reads C, not C/E. Mute a lower string and the open one above it counts as the bass.

Strum it, strum it slowly, or drag the pick across the strings yourself. Click a single string to hear that note, and click **Notes** to hear the open strings in your tuning.

### Get the usual fingering

Placed the right frets with other fingers, or left strings open that the chord doesn't use? A small callout asks **"Is this C?"** and shows the usual shape. Point at it to try it on the fretboard, where the dots it would change are ringed with dashes, then click **Apply**, or close it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/suggestion-dark.png" />
  <img src=".github/assets/suggestion-light.png" alt="The 'Is this C?' callout above the neck of an electric guitar, with fingers 1, 2 and 3 previewed in dashed rings and an Apply button" width="100%" />
</picture>

### Eleven instruments, each in its own room

Every sound has its own guitar and its own room behind it, and no two rooms are alike. Each has a day and a night, which follow the light and dark themes, and things in it that move: a curtain, a fire, a record going round.

| Instrument | Room |
| --- | --- |
| Nylon Acoustic | A musician's bedroom |
| Steel Acoustic | A cabin in the snow |
| Clean Electric | A surf shack |
| Overdriven | A garage |
| Distortion | A stage |
| Jazz Electric | A jazz club |
| Muted Electric | A recording studio |
| Harmonics | An attic under the stars |
| 12-String Acoustic | A glasshouse |
| Bass | A record shop |
| Bass (5-String) | A loft over the city |

Recorded guitar and bass samples, played through the Web Audio API.

### Find any of 273 chords

Search by name with <kbd>⌘</kbd> <kbd>F</kbd> (Am, G7, F#m7b5…), or open the library with <kbd>⌘</kbd> <kbd>K</kbd>. It has open chords, slash chords and movable shapes in all twelve keys. Each card shows the name, the diagram and the frets, with a button to hear it. Filter as you type, move with the arrow keys, press <kbd>Space</kbd> to hear a chord and <kbd>Enter</kbd> to put it on the fretboard. The most common chords also sit one tap away in a row along the bottom.

The library is for six-string guitars; the basses name what you play from its notes.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/browse-dark.png" />
  <img src=".github/assets/browse-light.png" alt="The chords library: a filter field, jump links for each key, and a grid of cards, each with a chord's name, a play button, its diagram and its frets" width="100%" />
</picture>

### Play in other tunings

Pick a preset, or retune each string up and down. Chord names and notes follow the tuning, and **Back to standard** is always one click away. The same menu turns the guitar round for left-handed players.

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/tuning-dark.png" />
        <img src=".github/assets/tuning-light.png" alt="The tuning menu with Drop D chosen: a left-handed switch, presets from Standard to Drop C, each with its notes, and steppers to tune each string" width="100%" />
      </picture>
    </td>
    <td width="50%" valign="top">

**Guitar**<br />
Standard · Drop D · Double drop D · DADGAD · Open D · Open E · Open G · Open A · Open C · Half step down · Whole step down · Drop C

**Bass**<br />
Standard · Drop D · Half step down · Whole step down · Drop C · BEAD · Tenor

**Bass (5-String)**<br />
Standard · High C · Drop A · Half step down · Whole step down

</td>
  </tr>
</table>

### Export a diagram you'd actually use

Every chord becomes a clean diagram, ready for a lyric sheet, a lesson handout or a setlist. Choose the size (XS to XL), the format (PNG, JPG or SVG), the line and background colours (transparent by default), and whether to show finger numbers and the name.

Then download it, or drag it straight into any folder or document. On a phone, press and hold to save or share.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/export-dark.png" />
  <img src=".github/assets/export-light.png" alt="The Am7 diagram preview next to its settings: name, size, format, finger numbers, colours and a Download PNG button" width="100%" />
</picture>

### Strum in Zen mode

A quiet, full-screen room with nothing but the strings and a pick. Hold the mouse button, or your finger on a phone, and sweep across the strings to strum. Switch chords with keys <kbd>1</kbd>–<kbd>9</kbd> as you play.

<img src=".github/assets/zen.png" alt="Zen mode: six strings across a dark green stage, the chord name G in the background, and a red pick" width="100%" />

### Keep the chords of a song

Save the chords you need and switch between them with <kbd>1</kbd>–<kbd>9</kbd>. They stay in your browser between visits, along with your tuning and instrument. Clearing them takes a deliberate press and hold, and you can still undo it.

### On your phone too

The whole app works by touch, with comfortable tap targets and the same guitars and rooms.

<p align="center">
  <img src=".github/assets/mobile-light.png" alt="Fretmaker on a phone in light mode, showing Am" width="45%" />
  &nbsp;
  <img src=".github/assets/mobile-dark.png" alt="Fretmaker on a phone in dark mode, showing Am" width="45%" />
</p>

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| <kbd>Space</kbd> | Strum the chord |
| <kbd>S</kbd> | Strum it slowly |
| <kbd>Z</kbd> | Open Zen mode |
| <kbd>1</kbd>–<kbd>9</kbd> | Load a saved chord (works in Zen mode too) |
| <kbd>I</kbd> | Choose the instrument |
| <kbd>T</kbd> | Choose the tuning |
| <kbd>D</kbd> | Open the chord diagram |
| <kbd>⌘</kbd> <kbd>F</kbd> or <kbd>/</kbd> | Find a chord |
| <kbd>⌘</kbd> <kbd>K</kbd> | Open the chords library |
| <kbd>⌘</kbd> <kbd>Z</kbd> | Undo |
| <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>Z</kbd> | Redo |
| <kbd>Esc</kbd> | Leave Zen mode or close a dialog |

On Windows and Linux, use <kbd>Ctrl</kbd> instead of <kbd>⌘</kbd>. The same list is in the app, behind the **?** button.

## Built with

- [Next.js 16](https://nextjs.org) and [React 19](https://react.dev), with the React Compiler
- [Tailwind CSS 4](https://tailwindcss.com) and [Base UI](https://base-ui.com) components in the [shadcn/ui](https://ui.shadcn.com) style
- [three.js](https://threejs.org) for the guitars and the rooms behind them
- [Lucide](https://lucide.dev) icons and the [Inter](https://rsms.me/inter/) typeface
- The Web Audio API, with samples from [MIDI.js soundfonts](https://github.com/gleitz/midi-js-soundfonts)
- [Biome](https://biomejs.dev) for linting and formatting

The guitars and their rooms are built in code: there are no model or texture files behind them.

## Run it locally

You'll need [Bun](https://bun.sh) (or Node.js 20+ with npm).

```bash
git clone https://github.com/aPinix/chord-generator.git
cd chord-generator
bun install
bun dev
```

Then open [localhost:3000](http://localhost:3000).

| Command | What it does |
| --- | --- |
| `bun dev` | Start the development server |
| `bun run build` | Build for production |
| `bun start` | Serve the production build |
| `bun lint` | Check the code with Biome, then type-check it |
| `bun lint:fix` | Apply Biome's safe fixes, then type-check |
| `bun run format` | Format the code with Biome |

## Feedback

Found a bug or missing a chord? [Open an issue](https://github.com/aPinix/chord-generator/issues/new/choose), or use **Feedback** in the app to send an email with your device and browser already filled in.

## License

MIT

<br />

<p align="center">
  Made with ❤️ in Portugal by <a href="https://apinix.com">André Pinto</a> (<a href="https://github.com/aPinix">@aPinix</a>)
</p>
