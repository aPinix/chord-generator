import * as THREE from 'three';
import type { RoomSetting } from './guitar-looks';

/**
 * The rooms behind the guitar, one for each kind of instrument. They are
 * built from simple shapes and only ever seen out of focus, so what matters
 * is big forms, colour and where the light comes from.
 *
 * Every room has a day and a night, which the light and dark themes show.
 * And every room is alive: leaves stir, flames gutter, neon stutters, dust
 * hangs in the sun. All of it loops for ever and none of it repeats exactly.
 * The guitar hangs at the origin; the back wall is four metres behind it.
 * On a wide screen the camera sees about two metres either side of centre;
 * a phone sees only the middle metre, so each room keeps something telling
 * there.
 */

/**
 * How far out of focus a room sits behind the guitar: 0 is sharp, 1 a wash
 * of colour. Soft enough to stay behind the fretboard, clear enough that
 * the room can still be read.
 */
const SOFT_FOCUS = 1;

const BACK = -400;
const FLOOR = -125;
const CEILING = 160;

type Triple = [number, number, number];
type Pair = [string, string];

/** Small seeded generator, so every visit paints the same surfaces */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How bright something is from one moment to the next; 1 leaves it alone */
type Wave = (time: number) => number;

/** Sunlight as thin cloud drifts over: it dims, slowly, and comes back */
const cloud: Wave = (t) =>
  0.85 + 0.17 * (0.6 * Math.sin(t * 0.21) + 0.4 * Math.sin(t * 0.083 + 1.9));

/** A flame: never still and never regular */
const flame =
  (seed: number, depth = 0.3): Wave =>
  (t) =>
    1 +
    depth *
      (0.5 * Math.sin(t * 8.3 + seed) +
        0.3 * Math.sin(t * 13.7 + seed * 2.1) +
        0.2 * Math.sin(t * 21.1 + seed * 3.7));

/** A small bulb on a string, glinting now and then */
const twinkle =
  (seed: number): Wave =>
  (t) =>
    0.76 +
    0.36 * Math.max(0, Math.sin(t * 1.7 + seed)) ** 2 +
    0.08 * Math.sin(t * 5.1 + seed * 3);

/** A neon tube: a steady hum, and every so often a stutter */
const neon =
  (seed: number): Wave =>
  (t) => {
    const hum = 1 + 0.035 * Math.sin(t * 37 + seed);
    const beat = (t * 0.11 + seed * 0.37) % 1;
    const isOut = beat < 0.012 || (beat > 0.022 && beat < 0.03);
    return hum * (isOut ? 0.5 : 1);
  };

/** A lamp that is simply on: the faintest slow swell */
const breathe =
  (seed: number, depth = 0.05): Wave =>
  (t) =>
    1 + depth * Math.sin(t * 0.7 + seed);

/**
 * Moving air, from about -1.3 to 1.3: a to-and-fro that comes in gusts, with
 * a quicker shiver on top. `phase` keeps neighbours out of step.
 */
const wind = (t: number, phase: number) =>
  (0.55 + 0.45 * Math.sin(t * 0.23 + phase * 0.3) * Math.sin(t * 0.09 + 1.3)) *
    Math.sin(t * 1.15 + phase) +
  0.28 * Math.sin(t * 2.7 + phase * 1.7);

/**
 * Surfaces are painted in near-white, so the same texture works by day and
 * by night: the material's own colour is what tints it.
 */
function paint(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    draw(ctx);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Uneven patches of tone: paint that has aged, concrete, plaster */
function blotches(
  ctx: CanvasRenderingContext2D,
  size: number,
  random: () => number,
  strength: number
) {
  for (let i = 0; i < 70; i++) {
    const x = random() * size;
    const y = random() * size;
    const radius = size * (0.08 + random() * 0.22);
    const fade = ctx.createRadialGradient(x, y, 0, x, y, radius);
    const tone = random() > 0.45 ? '0 0 0' : '255 255 255';
    fade.addColorStop(0, `rgb(${tone} / ${strength * (0.4 + random() * 0.6)})`);
    fade.addColorStop(1, `rgb(${tone} / 0)`);
    ctx.fillStyle = fade;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}

/**
 * A wall as light actually falls on it: a shade darker towards the ceiling
 * and into the corners, darkest where it meets the floor.
 */
function wallTexture(seed: number, roughness = 0.035) {
  return paint(256, (ctx) => {
    blotches(ctx, 256, seeded(seed), roughness);
    const shade = ctx.createLinearGradient(0, 0, 0, 256);
    shade.addColorStop(0, 'rgb(0 0 0 / 22%)');
    shade.addColorStop(0.22, 'rgb(0 0 0 / 3%)');
    shade.addColorStop(0.7, 'rgb(0 0 0 / 0%)');
    shade.addColorStop(0.93, 'rgb(0 0 0 / 14%)');
    shade.addColorStop(1, 'rgb(0 0 0 / 34%)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 256, 256);
    const corners = ctx.createLinearGradient(0, 0, 256, 0);
    corners.addColorStop(0, 'rgb(0 0 0 / 20%)');
    corners.addColorStop(0.16, 'rgb(0 0 0 / 0%)');
    corners.addColorStop(0.84, 'rgb(0 0 0 / 0%)');
    corners.addColorStop(1, 'rgb(0 0 0 / 20%)');
    ctx.fillStyle = corners;
    ctx.fillRect(0, 0, 256, 256);
  });
}

/** Floorboards, each a slightly different tone, with staggered ends */
function boardTexture(seed: number) {
  return paint(512, (ctx) => {
    const random = seeded(seed);
    const rows = 8;
    const height = 512 / rows;
    for (let row = 0; row < rows; row++) {
      let x = -random() * 200;
      while (x < 512) {
        const length = 140 + random() * 220;
        const tone = 205 + Math.floor(random() * 50);
        ctx.fillStyle = `rgb(${tone} ${tone - 6} ${tone - 14})`;
        ctx.fillRect(x, row * height, length, height);
        ctx.fillStyle = 'rgb(0 0 0 / 30%)';
        ctx.fillRect(x + length - 1, row * height, 1.5, height);
        x += length;
      }
      ctx.fillStyle = 'rgb(0 0 0 / 34%)';
      ctx.fillRect(0, row * height, 512, 1.5);
    }
    // A little grain running along the boards
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgb(0 0 0 / ${3 + random() * 6}%)`;
      ctx.fillRect(random() * 512, random() * 512, 30 + random() * 90, 1);
    }
  });
}

/** Square tiles with grout between them */
function tileTexture(seed: number) {
  return paint(256, (ctx) => {
    const random = seeded(seed);
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 4; column++) {
        const tone = 208 + Math.floor(random() * 47);
        ctx.fillStyle = `rgb(${tone} ${tone - 4} ${tone - 10})`;
        ctx.fillRect(column * 64, row * 64, 64, 64);
      }
    }
    ctx.fillStyle = 'rgb(60 40 30 / 55%)';
    for (let i = 0; i <= 4; i++) {
      ctx.fillRect(i * 64 - 1.5, 0, 3, 256);
      ctx.fillRect(0, i * 64 - 1.5, 256, 3);
    }
  });
}

/** Poured concrete: blotchy, with a few hairline marks */
function concreteTexture(seed: number) {
  return paint(256, (ctx) => {
    const random = seeded(seed);
    blotches(ctx, 256, random, 0.1);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgb(0 0 0 / ${4 + random() * 8}%)`;
      ctx.fillRect(random() * 256, random() * 256, 1 + random() * 40, 1);
    }
  });
}

/** A soft round glow, for the haze of light around a window or a lamp */
function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, 'rgb(255 255 255 / 100%)');
    fade.addColorStop(0.3, 'rgb(255 255 255 / 42%)');
    fade.addColorStop(0.65, 'rgb(255 255 255 / 10%)');
    fade.addColorStop(1, 'rgb(255 255 255 / 0%)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

/** A shaft of light: bright where it comes in, gone by the time it lands */
function beamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const along = ctx.createLinearGradient(0, 0, 0, 64);
    along.addColorStop(0, 'rgb(255 255 255 / 100%)');
    along.addColorStop(0.6, 'rgb(255 255 255 / 45%)');
    along.addColorStop(1, 'rgb(255 255 255 / 0%)');
    ctx.fillStyle = along;
    ctx.fillRect(0, 0, 64, 64);
    // Soft at the sides as well
    ctx.globalCompositeOperation = 'destination-in';
    const across = ctx.createLinearGradient(0, 0, 64, 0);
    across.addColorStop(0, 'rgb(255 255 255 / 0%)');
    across.addColorStop(0.2, 'rgb(255 255 255 / 100%)');
    across.addColorStop(0.8, 'rgb(255 255 255 / 100%)');
    across.addColorStop(1, 'rgb(255 255 255 / 0%)');
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * A gig poster or a record sleeve: flat colour, one bold shape and a few
 * lines of small print. Painted in its own colours, not in near-white.
 */
function posterTexture(seed: number) {
  const random = seeded(seed);
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grounds = [
      '#16181d',
      '#f1e9da',
      '#c8452f',
      '#1f4b46',
      '#e3b23c',
      '#2a3a6b',
      '#e9e2d0',
      '#101014',
    ];
    const inks = [
      '#f4efe4',
      '#e0503a',
      '#f0c245',
      '#59b6a6',
      '#11131a',
      '#d98ba8',
    ];
    const pick = (list: string[]) => list[Math.floor(random() * list.length)];
    const ground = pick(grounds);
    const ink = pick(inks.filter((color) => color !== ground));
    const second = pick(inks.filter((color) => color !== ink));
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, 96, 128);
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    const kind = Math.floor(random() * 5);
    if (kind === 0) {
      // A sun sinking into bands
      ctx.beginPath();
      ctx.arc(48, 50, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ground;
      for (let i = 0; i < 4; i++) ctx.fillRect(18, 52 + i * 7, 60, 3);
    } else if (kind === 1) {
      // Rings, like the app's own plectrum
      ctx.lineWidth = 4;
      for (let radius = 6; radius < 40; radius += 9) {
        ctx.beginPath();
        ctx.arc(48, 52, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (kind === 2) {
      // Hills, one behind another
      ctx.fillStyle = second;
      ctx.fillRect(10, 10, 76, 76);
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(10, 86);
      ctx.lineTo(10, 60);
      ctx.lineTo(34, 34);
      ctx.lineTo(52, 56);
      ctx.lineTo(66, 42);
      ctx.lineTo(86, 66);
      ctx.lineTo(86, 86);
      ctx.fill();
    } else if (kind === 3) {
      // A photograph: head and shoulders
      ctx.fillStyle = second;
      ctx.fillRect(12, 12, 72, 72);
      ctx.fillStyle = ground;
      ctx.beginPath();
      ctx.arc(48, 42, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(48, 84, 26, 22, 0, Math.PI, 0);
      ctx.fill();
    } else {
      // Stripes on the slant
      ctx.save();
      ctx.beginPath();
      ctx.rect(10, 10, 76, 78);
      ctx.clip();
      ctx.lineWidth = 9;
      for (let x = -80; x < 120; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, 90);
        ctx.lineTo(x + 80, 8);
        ctx.stroke();
      }
      ctx.restore();
    }
    // The name in big letters, and the small print under it
    ctx.fillStyle = ink;
    ctx.fillRect(14, 96, 30 + random() * 38, 7);
    ctx.globalAlpha = 0.7;
    ctx.fillRect(14, 108, 20 + random() * 30, 3);
    ctx.fillRect(14, 114, 34 + random() * 30, 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A checked blanket: broad bands crossing, with a thin line through each */
function plaidTexture() {
  return paint(128, (ctx) => {
    for (const isAcross of [false, true]) {
      for (let at = 0; at < 128; at += 64) {
        ctx.fillStyle = 'rgb(0 0 0 / 26%)';
        if (isAcross) ctx.fillRect(0, at + 8, 128, 26);
        else ctx.fillRect(at + 8, 0, 26, 128);
        ctx.fillStyle = 'rgb(0 0 0 / 45%)';
        if (isAcross) ctx.fillRect(0, at + 46, 128, 3);
        else ctx.fillRect(at + 46, 0, 3, 128);
      }
    }
  });
}

/** The cloth over a speaker: a fine weave, darker towards the edges */
function grilleTexture() {
  return paint(64, (ctx) => {
    ctx.fillStyle = 'rgb(0 0 0 / 30%)';
    for (let at = 0; at < 64; at += 4) {
      ctx.fillRect(at, 0, 1.5, 64);
      ctx.fillRect(0, at, 64, 1.5);
    }
    const edge = ctx.createRadialGradient(32, 32, 14, 32, 32, 46);
    edge.addColorStop(0, 'rgb(0 0 0 / 0%)');
    edge.addColorStop(1, 'rgb(0 0 0 / 55%)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** The cloth hung behind a band: its mark, big, and a line of lettering */
function bannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Pale cloth, so by day the chord's name can be read in front of it
    ctx.fillStyle = '#f1e8d8';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#a3182f';
    ctx.lineWidth = 6;
    for (let radius = 9; radius < 52; radius += 13) {
      ctx.beginPath();
      ctx.ellipse(128, 54, radius, radius * 1.05, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#a3182f';
    ctx.fillRect(74, 108, 108, 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

interface Tint {
  color: THREE.Color;
  day: THREE.Color;
  night: THREE.Color;
  /** Makes it waver */
  wave?: Wave;
}

interface Dimmer {
  light: THREE.Light;
  day: number;
  night: number;
  wave?: Wave;
}

/** Specks adrift in the air: dust in the sun, fireflies, embers, snow */
interface Motes {
  count: number;
  /** The corners of the space they keep to */
  min: Triple;
  max: Triple;
  color: Pair;
  /** How bright, by day and by night; 0 hides them */
  gain: [number, number];
  size: [number, number];
  /** Climbing speed; negative falls. They fade out at one end and in at the other. */
  rise: number;
  /** How far they stray from their course */
  wander: number;
  /** 0 glows steadily, 1 goes right out between glints */
  pulse: number;
  seed: number;
}

interface Shell {
  wall: Pair;
  side: Pair;
  floor: Pair;
  ceiling: Pair;
  skirting: Pair;
  /** What the floor is laid with */
  flooring: 'boards' | 'tiles' | 'concrete';
  /** Bare concrete walls rather than painted ones */
  isRough?: boolean;
}

export class Room {
  readonly scene = new THREE.Scene();
  /** Everything in the room, nudged as the pointer moves for a little depth */
  readonly room = new THREE.Group();
  readonly setting: RoomSetting;
  /** The tone the blurred room is pulled towards, by day and by night */
  readonly wash = { day: new THREE.Color(), night: new THREE.Color() };
  /** The colour of the light that catches the guitar's edge after dark */
  readonly accent = new THREE.Color('#ff9f4a');
  /**
   * How far out of focus the room is once the guitar has arrived: 1 is a
   * wash of colour. Each room sets it; see SOFT_FOCUS.
   */
  blur = 1;
  /** Set when the light has changed and the shadows need working out again */
  shadowsAreStale = true;
  /**
   * How the room's own light is wavering right now, about 1: firelight on
   * the guitar should gutter with the fire.
   */
  accentGain = 1;

  private night = 0;
  private time = 0;
  private accentWave: Wave | null = null;
  /** How much air moves through the room: 0 is still, 1 an open window */
  private breeze = 0;
  /** Everything that moves, each given the time in seconds */
  private readonly movers: ((time: number) => void)[] = [];
  /** Where new things are put: the room, or something that swings in it */
  private parent: THREE.Object3D = this.room;
  private readonly tints: Tint[] = [];
  private readonly dimmers: Dimmer[] = [];
  private readonly disposables: { dispose: () => void }[] = [];
  private readonly unitBox = this.keep(new THREE.BoxGeometry(1, 1, 1));
  private readonly unitSphere = this.keep(new THREE.SphereGeometry(1, 20, 14));
  private readonly unitDisc = this.keep(new THREE.CircleGeometry(1, 40));
  private readonly unitCone = this.keep(new THREE.ConeGeometry(1, 1, 4));
  private readonly unitDrum = this.keep(
    new THREE.CylinderGeometry(1, 1, 1, 32)
  );
  private readonly unitCard = this.keep(new THREE.PlaneGeometry(1, 1));
  private readonly haloMap = this.keep(haloTexture());
  private readonly beamMap = this.keep(beamTexture());

  constructor(setting: RoomSetting) {
    this.setting = setting;
    this.scene.add(this.room);
    const build: Record<RoomSetting, () => void> = {
      den: () => this.buildDen(),
      stage: () => this.buildStage(),
      studio: () => this.buildStudio(),
      attic: () => this.buildAttic(),
      shop: () => this.buildShop(),
      loft: () => this.buildLoft(),
      cabin: () => this.buildCabin(),
      shack: () => this.buildShack(),
      garage: () => this.buildGarage(),
      lounge: () => this.buildLounge(),
      sunroom: () => this.buildSunroom(),
    };
    build[setting]();
    this.setNight(0);
  }

  // ---- Building blocks ----------------------------------------------------

  private keep<T extends { dispose: () => void }>(item: T) {
    this.disposables.push(item);
    return item;
  }

  /** A colour that fades between its day and night values */
  private tint(target: THREE.Color, day: string, night: string) {
    this.tints.push({
      color: target,
      day: new THREE.Color(day),
      night: new THREE.Color(night),
    });
  }

  /** Matte, lit by the room's lights, and shadowed by what stands in them */
  private matte(day: string, night = day, map?: THREE.Texture) {
    // three.js warns about a parameter that is given but undefined
    const material = this.keep(
      new THREE.MeshLambertMaterial(map ? { map } : undefined)
    );
    this.tint(material.color, day, night);
    return material;
  }

  /**
   * Something that gives off light. Values above 1 bloom into soft glows
   * once the room is blurred.
   */
  private glow(
    day: string,
    dayGain: number,
    night: string,
    nightGain: number,
    wave?: Wave
  ) {
    const material = this.keep(new THREE.MeshBasicMaterial());
    this.tints.push({
      color: material.color,
      day: new THREE.Color(day).multiplyScalar(dayGain),
      night: new THREE.Color(night).multiplyScalar(nightGain),
      wave,
    });
    return material;
  }

  /** Three of the same bulb, glinting out of step, for a string of lights */
  private bulbs(
    day: string,
    dayGain: number,
    night: string,
    nightGain: number
  ) {
    return [0, 2.1, 4.2].map((seed) =>
      this.glow(day, dayGain, night, nightGain, twinkle(seed))
    );
  }

  /**
   * Something that hangs or stands on one point and moves about it: what
   * `build` makes is fixed to that point, and turns with it.
   */
  private pivot(at: Triple, build: () => void) {
    const group = new THREE.Group();
    group.position.set(...at);
    this.room.add(group);
    this.parent = group;
    build();
    this.parent = this.room;
    return group;
  }

  /** Add to the room, or to whatever is being built on a pivot */
  private put(object: THREE.Object3D) {
    if (this.parent !== this.room) object.position.sub(this.parent.position);
    this.parent.add(object);
  }

  /** Hanging from the ceiling, and never quite at rest */
  private swing(group: THREE.Object3D, amount: number, phase: number) {
    this.movers.push((t) => {
      group.rotation.z =
        amount *
        (Math.sin(t * 0.9 + phase) + 0.3 * Math.sin(t * 2.1 + phase * 2));
      group.rotation.x = amount * 0.5 * Math.sin(t * 0.7 + phase + 1);
    });
  }

  /** Leaves outside the window, stirring from side to side */
  private rustle(mesh: THREE.Object3D, amount: number, phase: number) {
    const home = mesh.position.x;
    this.movers.push((t) => {
      mesh.position.x = home + wind(t, phase) * amount;
    });
  }

  private place(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    size: Triple,
    at: Triple
  ) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(...size);
    mesh.position.set(...at);
    // Things that are lit cast and catch shadows; things that glow do not
    const isLit = material instanceof THREE.MeshLambertMaterial;
    mesh.castShadow = isLit;
    mesh.receiveShadow = isLit;
    this.put(mesh);
    return mesh;
  }

  /**
   * The haze of light around something bright: daylight flaring round a
   * window, the glow in the air about a lamp. It is what makes a bright
   * thing look bright in a photograph.
   */
  private halo(
    color: Pair,
    at: Triple,
    size: number | [number, number],
    day: number,
    night: number,
    wave?: Wave
  ) {
    const material = this.keep(
      new THREE.MeshBasicMaterial({
        map: this.haloMap,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    this.tints.push({
      color: material.color,
      day: new THREE.Color(color[0]).multiplyScalar(day),
      night: new THREE.Color(color[1]).multiplyScalar(night),
      wave,
    });
    const [width, height] = typeof size === 'number' ? [size, size] : size;
    const mesh = new THREE.Mesh(this.unitCard, material);
    mesh.scale.set(width, height, 1);
    mesh.position.set(...at);
    mesh.renderOrder = 10;
    this.put(mesh);
    return mesh;
  }

  /**
   * Light coming in through a window, seen in the air: three sheets of it,
   * from the head, the middle and the foot of the window down to where it
   * lands. `lands` is how far along the wall and out into the room that is.
   */
  private shafts(
    x: number,
    y: number,
    width: number,
    height: number,
    lands: [number, number],
    strength: [number, number] = [0.15, 0.03]
  ) {
    const material = this.keep(
      new THREE.MeshBasicMaterial({
        map: this.beamMap,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      })
    );
    this.tints.push({
      color: material.color,
      day: new THREE.Color('#fff0cc').multiplyScalar(strength[0]),
      night: new THREE.Color('#9db4ff').multiplyScalar(strength[1]),
      wave: cloud,
    });
    const [along, out] = lands;
    for (const lift of [1, 0.5, 0]) {
      const from = y - height / 2 + height * lift;
      // Light from higher up lands further into the room
      const reach = 0.5 + 0.5 * lift;
      const left = x - width / 2;
      const right = x + width / 2;
      const geometry = this.keep(new THREE.BufferGeometry());
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [
            [left, from, BACK + 8],
            [right, from, BACK + 8],
            [right + along * reach, FLOOR + 1.5, BACK + 8 + out * reach],
            [left + along * reach, FLOOR + 1.5, BACK + 8 + out * reach],
          ].flat(),
          3
        )
      );
      geometry.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)
      );
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      const sheet = new THREE.Mesh(geometry, material);
      sheet.renderOrder = 9;
      this.room.add(sheet);
    }
  }

  /** Specks adrift in the air. They are bright enough to bloom when blurred. */
  private motes(options: Motes) {
    const { count, min, max, rise, wander, pulse } = options;
    const material = this.keep(
      new THREE.MeshBasicMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    const mesh = this.keep(
      new THREE.InstancedMesh(this.unitSphere, material, count)
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 11;
    this.room.add(mesh);

    const random = seeded(options.seed);
    const specks = Array.from({ length: count }, () => ({
      x: random(),
      y: random(),
      z: random(),
      a: random() * Math.PI * 2,
      b: random() * Math.PI * 2,
      c: random() * Math.PI * 2,
      pace: 0.6 + random() * 0.8,
      size: options.size[0] + random() * (options.size[1] - options.size[0]),
    }));
    const day = new THREE.Color(options.color[0]).multiplyScalar(
      options.gain[0]
    );
    const night = new THREE.Color(options.color[1]).multiplyScalar(
      options.gain[1]
    );
    const span = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    const base = new THREE.Color();
    const color = new THREE.Color();
    const matrix = new THREE.Matrix4();

    this.movers.push((t) => {
      base.lerpColors(day, night, this.night);
      specks.forEach((speck, index) => {
        // Up (or down) through the space, round again at the end
        let height = (speck.y + (t * rise * speck.pace) / span[1]) % 1;
        if (height < 0) height += 1;
        const ends = rise === 0 ? 1 : Math.min(height, 1 - height, 0.16) / 0.16;
        const glint =
          1 -
          pulse +
          pulse *
            Math.max(0, Math.sin(t * speck.pace * 1.3 + speck.a * 3)) ** 2;
        matrix
          .makeScale(speck.size, speck.size, speck.size)
          .setPosition(
            min[0] +
              span[0] * speck.x +
              Math.sin(t * 0.31 * speck.pace + speck.a) * wander,
            min[1] +
              span[1] * height +
              Math.sin(t * 0.43 * speck.pace + speck.b) * wander * 0.5,
            min[2] +
              span[2] * speck.z +
              Math.sin(t * 0.27 * speck.pace + speck.c) * wander
          );
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, color.copy(base).multiplyScalar(glint * ends));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  /** A curtain hanging in folds, from `top` down to `bottom` */
  private curtain(
    x: number,
    top: number,
    bottom: number,
    width: number,
    color: Pair,
    deep: Pair
  ) {
    const folds = Math.max(Math.round(width / 6), 3);
    const each = width / folds;
    // It hangs from its rail, and stirs when the air does
    const hung = this.pivot([x, top, BACK + 13], () => {
      for (let i = 0; i < folds; i++) {
        const isFront = i % 2 === 0;
        this.box(
          this.matte(...(isFront ? color : deep)),
          [each + 0.5, top - bottom, isFront ? 9 : 5],
          [x - width / 2 + each * (i + 0.5), (top + bottom) / 2, BACK + 13]
        );
      }
    });
    const air = this.breeze;
    if (air > 0) {
      this.movers.push((t) => {
        const push = wind(t, x * 0.05) * air;
        hung.rotation.z = push * 0.024;
        hung.scale.x = 1 + push * 0.06;
      });
    }
  }

  private box(material: THREE.Material, size: Triple, at: Triple) {
    return this.place(this.unitBox, material, size, at);
  }

  private ball(material: THREE.Material, radius: number | Triple, at: Triple) {
    const size: Triple =
      typeof radius === 'number' ? [radius, radius, radius] : radius;
    return this.place(this.unitSphere, material, size, at);
  }

  /** A flat circle facing the camera: a plate on a wall, a drum head */
  private disc(material: THREE.Material, radius: number, at: Triple) {
    return this.place(this.unitDisc, material, [radius, radius, 1], at);
  }

  /** A flat circle lying on the floor */
  private rug(material: THREE.Material, radius: number, x: number, z: number) {
    const mesh = this.disc(material, radius, [x, FLOOR + 0.6, z]);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  private light(light: THREE.Light, day: number, night: number, wave?: Wave) {
    this.dimmers.push({ light, day, night, wave });
    this.room.add(light);
    return light;
  }

  /**
   * A warm point of light: a lamp, a fire, a neon tube. The room's main
   * lamp casts shadows, which is most of what makes a room at night.
   */
  private lamp(
    color: string,
    at: Triple,
    day: number,
    night: number,
    castsShadow = false,
    wave?: Wave
  ) {
    const light = new THREE.PointLight(color, 1, 0, 1.4);
    light.position.set(...at);
    if (castsShadow) {
      light.castShadow = true;
      light.shadow.mapSize.set(512, 512);
      light.shadow.camera.near = 4;
      light.shadow.camera.far = 1000;
      light.shadow.bias = -0.004;
      light.shadow.normalBias = 1.5;
    }
    return this.light(light, day, night, wave);
  }

  /** Walls, floor and ceiling */
  private shell(colors: Shell) {
    const surface = (seed: number) =>
      this.keep(colors.isRough ? concreteTexture(seed) : wallTexture(seed));
    // The gradient towards floor and ceiling is laid over rough walls too
    const wallMap = colors.isRough
      ? this.keep(wallTexture(3, 0.11))
      : surface(3);
    const flooring = this.keep(
      colors.flooring === 'tiles'
        ? tileTexture(11)
        : colors.flooring === 'concrete'
          ? concreteTexture(12)
          : boardTexture(13)
    );
    flooring.repeat.set(
      colors.flooring === 'boards' ? 4 : 6,
      colors.flooring === 'boards' ? 4 : 6
    );

    const parts = [
      this.box(
        this.matte(...colors.wall, wallMap),
        [760, 300, 6],
        [0, 15, BACK - 3]
      ),
      this.box(
        this.matte(...colors.side, surface(5)),
        [6, 300, 760],
        [-323, 15, -20]
      ),
      this.box(
        this.matte(...colors.side, surface(7)),
        [6, 300, 760],
        [323, 15, -20]
      ),
      this.box(
        this.matte(...colors.floor, flooring),
        [760, 6, 760],
        [0, FLOOR - 3, -20]
      ),
      this.box(
        this.matte(...colors.ceiling),
        [760, 6, 760],
        [0, CEILING + 3, -20]
      ),
    ];
    // The room itself catches shadows but does not shut out the sun
    for (const part of parts) part.castShadow = false;
    this.box(
      this.matte(...colors.skirting),
      [760, 12, 3],
      [0, FLOOR + 6, BACK + 2]
    );

    // A little haze in the air, so the far wall sits back from what is near
    const haze = new THREE.Fog('#ffffff', 380, 1900);
    this.tint(haze.color, colors.wall[0], colors.wall[1]);
    this.scene.fog = haze;
  }

  /** Daylight from above, and the sun coming in across the room */
  private daylight(
    sky: [string, string],
    ground: [string, string],
    skyLevel: [number, number],
    sunLevel: [number, number]
  ) {
    const hemisphere = new THREE.HemisphereLight('#ffffff', '#ffffff', 1);
    this.tint(hemisphere.color, ...sky);
    this.tint(hemisphere.groundColor, ...ground);
    this.light(hemisphere, ...skyLevel);

    // Low and from the window side. It is placed well outside the room, so
    // everything in the room falls inside its shadow.
    const sun = new THREE.DirectionalLight('#fff0d2', 1);
    sun.position.set(282, 408, -411);
    sun.target.position.set(-60, -120, -100);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const reach = sun.shadow.camera;
    reach.left = reach.bottom = -520;
    reach.right = reach.top = 520;
    reach.near = 10;
    reach.far = 1500;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 2;
    this.room.add(sun.target);
    // The sun goes in and out behind thin cloud
    this.light(sun, ...sunLevel, cloud);
  }

  /** A window on the back wall: a bright pane, a frame, a sill */
  private window(
    x: number,
    y: number,
    width: number,
    height: number,
    pane: THREE.Material,
    frame: THREE.Material
  ) {
    this.box(pane, [width, height, 2], [x, y, BACK + 1]);
    const w = width + 14;
    const h = height + 13;
    this.box(frame, [w, 7, 6], [x, y + height / 2 + 3, BACK + 5]);
    this.box(frame, [w, 7, 6], [x, y - height / 2 - 3, BACK + 5]);
    this.box(frame, [7, h, 6], [x - width / 2 - 3, y, BACK + 5]);
    this.box(frame, [7, h, 6], [x + width / 2 + 3, y, BACK + 5]);
    this.box(frame, [5, height, 5], [x, y, BACK + 5]);
    this.box(frame, [width, 5, 5], [x, y + height * 0.1, BACK + 5]);
    this.box(frame, [w + 16, 6, 18], [x, y - height / 2 - 9, BACK + 11]);
    // Daylight flaring round the frame; a faint blue wash of moonlight
    this.halo(
      ['#fff4dc', '#9db4ff'],
      [x, y, BACK + 30],
      [width * 2.6, height * 2.4],
      0.5,
      0.1,
      cloud
    );
  }

  /** A string of small bulbs sagging between two points on the back wall */
  private drape(
    bulb: THREE.Material[],
    from: number,
    to: number,
    y: number,
    sag: number,
    count: number
  ) {
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      // Big enough to cover a few pixels of the small room render
      this.ball(bulb[i % bulb.length], 3.8, [
        from + (to - from) * t,
        y - sag * 4 * t * (1 - t),
        BACK + 5,
      ]);
    }
  }

  // ---- The rooms ----------------------------------------------------------

  // ---- Rooms meant to be read, not only felt ------------------------------

  /** A poster on the back wall, put up by hand and so not quite straight */
  private poster(
    seed: number,
    x: number,
    y: number,
    width: number,
    tall = 1.33
  ) {
    const sheet = this.matte(
      '#ffffff',
      '#6f6a74',
      this.keep(posterTexture(seed))
    );
    const mesh = this.box(
      sheet,
      [width, width * tall, 0.6],
      [x, y, BACK + 0.8]
    );
    mesh.castShadow = false;
    mesh.rotation.z = (seeded(seed + 90)() - 0.5) * 0.05;
    return mesh;
  }

  /** A guitar hanging on the back wall by its headstock */
  private wallGuitar(
    x: number,
    y: number,
    body: Pair,
    face: Pair,
    isElectric = false
  ) {
    const z = BACK + 5;
    const wood = this.matte(...body);
    const top = this.matte(...face);
    const dark = this.matte('#231712', '#0e0908');
    const wide = isElectric ? 21 : 25;
    // Lower bout, upper bout, and the lighter top let into them
    this.ball(wood, [wide, wide * 1.08, 4], [x, y - 30, z]);
    this.ball(wood, [wide * 0.76, wide * 0.82, 4], [x, y - 2, z]);
    this.ball(top, [wide * 0.86, wide * 0.94, 4.4], [x, y - 30, z + 0.4]);
    this.ball(top, [wide * 0.62, wide * 0.68, 4.4], [x, y - 2, z + 0.4]);
    if (isElectric) {
      this.ball(wood, [8, 12, 4], [x - 15, y + 12, z]);
      this.ball(wood, [8, 12, 4], [x + 15, y + 10, z]);
      this.ball(
        this.matte('#f4efe4', '#5c5a60'),
        [11, 15, 4.8],
        [x + 5, y - 26, z + 0.6]
      );
      this.box(dark, [14, 4, 2], [x, y - 14, z + 3]);
      this.box(dark, [14, 4, 2], [x, y - 32, z + 3]);
    } else {
      this.disc(dark, 7, [x, y - 12, z + 5]);
      this.box(dark, [18, 4, 2], [x, y - 40, z + 3]);
    }
    this.box(
      this.matte(isElectric ? '#e2c08a' : '#6b4226', '#2a1d14'),
      [7, 64, 3],
      [x, y + 44, z + 1]
    );
    this.box(dark, [5.4, 60, 3.4], [x, y + 42, z + 1.4]);
    this.box(wood, [10, 16, 3], [x, y + 84, z + 1]);
    // The hook it hangs from
    this.box(dark, [16, 3, 8], [x, y + 74, z]);
  }

  /**
   * A plant in a pot on a desk or a shelf: long leaves fanning out, each
   * stirring on its own stem when the air moves.
   */
  private sprig(
    at: Triple,
    height: number,
    count = 7,
    pot: Pair = ['#e8dccb', '#4d463e']
  ) {
    const [x, y, z] = at;
    const rim = height * 0.34;
    this.place(
      this.unitDrum,
      this.matte(...pot),
      [height * 0.2, rim, height * 0.2],
      [x, y + rim / 2, z]
    );
    const greens = [
      this.matte('#4c9a5f', '#1b3d2b'),
      this.matte('#377c50', '#143021'),
    ];
    const random = seeded(Math.round(x * 7 + z * 3 + height));
    const air = this.breeze;
    for (let i = 0; i < count; i++) {
      const lean = (i / (count - 1) - 0.5) * 1.7 + (random() - 0.5) * 0.25;
      const length = height * (0.6 + random() * 0.4);
      const stem = this.pivot([x, y + rim, z], () => {
        this.ball(
          greens[i % 2],
          [length * 0.13, length * 0.5, length * 0.07],
          [x, y + rim + length * 0.5, z + (i % 3) * 1.5]
        );
      });
      stem.rotation.z = -lean;
      if (air > 0) {
        const phase = i * 1.7 + x * 0.1;
        this.movers.push((t) => {
          stem.rotation.z = -lean + wind(t, phase) * 0.075 * air;
        });
      }
    }
  }

  /**
   * A musician's bedroom, for the classical guitar: posters and guitars on
   * the wall, a desk under the window with the laptop open, a bed with a
   * checked blanket, and a window on the latch that keeps the curtain and
   * the plants moving.
   */
  private buildDen() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#ece2d0');
    this.wash.night.set('#1b1511');
    this.accent.set('#ffb066');
    this.breeze = 0.8;
    this.accentWave = breathe(0.3, 0.04);
    this.shell({
      wall: ['#efe7d8', '#3a2f28'],
      side: ['#e4dac8', '#30261f'],
      floor: ['#b98c5e', '#33241a'],
      ceiling: ['#f6f2ea', '#3a302a'],
      skirting: ['#f7f3ea', '#4a3d34'],
      flooring: 'boards',
    });
    const wood = this.matte('#c49a6c', '#3a2a1f');
    const pale = this.matte('#e6d3b3', '#4a3a2c');
    const dark = this.matte('#2c2f36', '#121317');
    const cream = this.matte('#f6f1e6', '#5d564e');

    // ---- The window and the desk under it, on the left
    const wx = -196;
    const wy = 46;
    this.window(
      wx,
      wy,
      118,
      138,
      this.glow('#eaf3ff', 3.1, '#1b2c5c', 0.7),
      this.matte('#fbf8f1', '#4a3f38')
    );
    // Rooftops and a tree across the street
    const leaves = this.glow('#a5d08f', 1.5, '#122246', 0.5);
    this.rustle(
      this.ball(leaves, [40, 34, 1], [wx - 30, wy - 60, BACK + 3]),
      3,
      0.7
    );
    this.rustle(
      this.ball(leaves, [30, 24, 1], [wx + 34, wy - 66, BACK + 3]),
      2.4,
      2.6
    );
    this.box(
      this.glow('#d9c7b4', 1.6, '#0f1a38', 0.5),
      [46, 30, 1],
      [wx + 30, wy - 44, BACK + 2.6]
    );
    this.ball(this.glow('#fff1c9', 8, '#e6edff', 5), 9, [
      wx - 28,
      wy + 44,
      BACK + 3,
    ]);
    this.shafts(wx, wy, 118, 138, [70, 150], [0.17, 0.04]);
    // Linen curtains, lifting when the air comes in. They and the window
    // are what the chord's name is read against, so both stay plain.
    this.box(dark, [200, 3.5, 3.5], [wx + 6, wy + 80, BACK + 14]);
    this.curtain(
      wx + 86,
      wy + 80,
      FLOOR + 30,
      50,
      ['#eee3cd', '#463a30'],
      ['#dfd2b8', '#382e26']
    );
    this.curtain(
      wx - 78,
      wy + 80,
      FLOOR + 30,
      24,
      ['#eee3cd', '#463a30'],
      ['#dfd2b8', '#382e26']
    );
    const patch = this.box(
      this.glow('#ffe7b8', 1.6, '#1b2a4a', 0.3, cloud),
      [100, 0.5, 150],
      [-150, FLOOR + 0.9, -290]
    );
    patch.rotation.y = -0.3;

    const deskY = FLOOR + 76;
    const deskZ = BACK + 40;
    this.box(wood, [176, 5, 66], [wx, deskY, deskZ]);
    for (const side of [-80, 80]) {
      this.box(wood, [5, 74, 5], [wx + side, FLOOR + 37, deskZ + 26]);
      this.box(wood, [5, 74, 5], [wx + side, FLOOR + 37, deskZ - 26]);
    }
    // The laptop, open and on
    this.box(dark, [40, 1.6, 27], [wx - 22, deskY + 3.4, deskZ + 8]);
    const screen = this.box(
      this.glow('#dfeaff', 1.5, '#a9c8ff', 3.4, breathe(1.7, 0.06)),
      [38, 25, 1],
      [wx - 22, deskY + 16, deskZ - 7]
    );
    screen.rotation.x = -0.2;
    // Books lying flat, a mug, headphones, a small keyboard
    this.box(
      this.matte('#c8452f', '#4a1f1a'),
      [34, 5, 24],
      [wx + 34, deskY + 5, deskZ + 2]
    );
    this.box(
      this.matte('#2a3a6b', '#141b33'),
      [30, 4, 22],
      [wx + 32, deskY + 9.5, deskZ + 2]
    );
    this.box(
      this.matte('#e3b23c', '#5a4a1f'),
      [26, 4, 20],
      [wx + 35, deskY + 13.5, deskZ + 2]
    );
    this.place(
      this.unitDrum,
      cream,
      [4.6, 10, 4.6],
      [wx + 64, deskY + 7.5, deskZ + 14]
    );
    this.box(dark, [58, 3, 16], [wx - 16, deskY + 4, deskZ + 26]);
    this.box(cream, [54, 1, 9], [wx - 16, deskY + 5.6, deskZ + 28]);
    // A desk lamp, bent over the work
    this.box(
      dark,
      [2.4, 40, 2.4],
      [wx + 76, deskY + 22, deskZ - 14]
    ).rotation.z = 0.25;
    this.box(
      dark,
      [2.4, 30, 2.4],
      [wx + 64, deskY + 50, deskZ - 14]
    ).rotation.z = -0.9;
    this.ball(
      this.glow('#fff0cf', 1.3, '#ffbe6e', 9),
      [9, 6, 9],
      [wx + 50, deskY + 54, deskZ - 12]
    );
    // Plants on the desk and the sill, never quite still
    this.sprig([wx - 70, deskY + 2.5, deskZ - 8], 50, 9);
    this.sprig([wx + 30, wy - 69, BACK + 14], 34, 7, ['#d98a5f', '#4a2a1e']);
    // And a big one on the floor by the curtain
    this.sprig([-132, FLOOR, BACK + 64], 84, 11, ['#d98a5f', '#4a2a1e']);
    // The chair pushed back from it
    this.box(dark, [50, 5, 46], [wx + 6, FLOOR + 48, deskZ + 78]);
    this.box(dark, [50, 46, 5], [wx + 6, FLOOR + 76, deskZ + 100]).rotation.x =
      0.1;
    this.box(dark, [5, 48, 5], [wx + 6, FLOOR + 24, deskZ + 80]);
    this.place(
      this.unitDrum,
      dark,
      [26, 3, 26],
      [wx + 6, FLOOR + 1.5, deskZ + 80]
    );

    // ---- The wall of posters, and the guitars hung among them
    const rows: [number, number, number][] = [
      [-72, 82, 34],
      [18, 86, 30],
      [54, 82, 32],
      [92, 86, 30],
      [130, 82, 34],
      [172, 86, 30],
      [212, 80, 36],
      [256, 86, 32],
      [296, 80, 34],
      [196, 26, 30],
      [238, 22, 34],
    ];
    rows.forEach(([x, y, width], index) => {
      this.poster(31 + index * 7, x, y, width);
    });
    this.wallGuitar(-24, 30, ['#7a3d16', '#2a160c'], ['#e0a04a', '#4a3018']);
    // A shelf of records, a framed photograph and plants reaching up from it
    const shelfY = 26;
    this.box(pale, [140, 4, 22], [90, shelfY, BACK + 12]);
    const sleeves = [
      '#16181d',
      '#c8452f',
      '#e9e2d0',
      '#1f4b46',
      '#e3b23c',
      '#2a3a6b',
      '#d98ba8',
      '#101014',
    ];
    sleeves.forEach((sleeve, index) => {
      const mesh = this.box(
        this.matte(sleeve, '#2b2a30'),
        [3.2, 26, 20],
        [30 + index * 4.2, shelfY + 15, BACK + 12]
      );
      mesh.rotation.z = index === sleeves.length - 1 ? -0.16 : 0;
    });
    this.box(dark, [22, 27, 2], [86, shelfY + 15.5, BACK + 6]);
    this.box(
      this.matte('#d9c9b0', '#4a4238'),
      [17, 22, 2.4],
      [86, shelfY + 15.5, BACK + 6.4]
    );
    this.sprig([116, shelfY + 2, BACK + 13], 30, 7, ['#f1e6d2', '#4a4a44']);
    this.sprig([146, shelfY + 2, BACK + 13], 22, 6, ['#2f3a36', '#141917']);

    // ---- An electric on its stand, and an amp, between the desk and the bed
    const standX = -70;
    this.box(dark, [3, 60, 3], [standX, FLOOR + 30, BACK + 34]);
    this.box(dark, [34, 3, 26], [standX, FLOOR + 1.5, BACK + 40]);
    const sunburst = this.matte('#c8612a', '#3a1c10');
    this.ball(sunburst, [22, 24, 5], [standX, FLOOR + 36, BACK + 44]);
    this.ball(sunburst, [17, 19, 5], [standX, FLOOR + 62, BACK + 43]);
    this.ball(
      this.matte('#f4efe4', '#5c5a60'),
      [11, 14, 5.6],
      [standX + 5, FLOOR + 40, BACK + 45]
    );
    this.box(
      this.matte('#e2c08a', '#3a2d1f'),
      [7, 70, 3.5],
      [standX, FLOOR + 108, BACK + 40]
    ).rotation.x = -0.08;
    this.box(sunburst, [10, 17, 3.5], [standX, FLOOR + 150, BACK + 37]);
    this.box(
      this.matte('#2b2a2a', '#151515'),
      [62, 52, 30],
      [16, FLOOR + 26, BACK + 30]
    );
    this.box(
      this.matte('#b9a27b', '#3a3327', this.keep(grilleTexture())),
      [54, 34, 2],
      [16, FLOOR + 22, BACK + 46]
    );
    this.ball(this.glow('#ff5a4d', 2, '#ff4a3d', 12), 2, [
      38,
      FLOOR + 46,
      BACK + 46,
    ]);

    // ---- The bed along the wall on the right
    const bed = 222;
    const plaid = this.keep(plaidTexture());
    plaid.repeat.set(3, 2);
    this.box(wood, [208, 30, 104], [bed, FLOOR + 15, BACK + 56]);
    this.box(cream, [204, 22, 100], [bed, FLOOR + 38, BACK + 56]);
    this.box(
      this.matte('#9aa7b8', '#2b3340', plaid),
      [150, 25, 104],
      [bed - 28, FLOOR + 39, BACK + 57]
    );
    this.box(
      cream,
      [44, 16, 62],
      [bed + 74, FLOOR + 56, BACK + 44]
    ).rotation.z = 0.2;
    this.box(
      this.matte('#c8452f', '#4a1f1a'),
      [34, 14, 44],
      [bed + 50, FLOOR + 58, BACK + 60]
    ).rotation.z = 0.3;
    this.box(wood, [8, 96, 108], [bed + 106, FLOOR + 48, BACK + 56]);
    // Fairy lights looped above it
    const bulb = this.bulbs('#fff0c9', 1.7, '#ffc46b', 16);
    this.drape(bulb, 110, 220, 138, 16, 10);
    this.drape(bulb, 220, 320, 138, 18, 9);

    // A rug in the middle of the floor
    this.rug(this.matte('#b5533c', '#3d1e18'), 118, 20, -215);
    this.rug(this.matte('#e8d7b5', '#4a4034'), 92, 20, -215).position.y += 0.2;
    this.rug(this.matte('#b5533c', '#3d1e18'), 66, 20, -215).position.y += 0.4;

    this.daylight(
      ['#ffffff', '#8fa6d8'],
      ['#d8b48c', '#2a2019'],
      [1.75, 0.3],
      [2.1, 0.06]
    );
    this.lamp('#ffb766', [wx + 50, deskY + 50, deskZ], 80, 8200, true);
    this.lamp('#ffc27a', [220, 120, BACK + 50], 0, 3000);
    this.lamp('#a9c8ff', [wx - 22, deskY + 20, deskZ + 20], 0, 700);
    this.halo(
      ['#ffe9c2', '#ffb45c'],
      [wx + 50, deskY + 54, deskZ + 10],
      170,
      0.08,
      0.5,
      breathe(0.5)
    );
    this.halo(
      ['#fff4de', '#ffc27a'],
      [215, 128, BACK + 20],
      [300, 120],
      0.04,
      0.34,
      breathe(2.4)
    );
    this.motes({
      count: 18,
      min: [-290, FLOOR + 12, BACK + 30],
      max: [-60, 110, BACK + 230],
      color: ['#fff3d6', '#ffd9a0'],
      gain: [2.6, 1.3],
      size: [1.1, 1.9],
      rise: 1.3,
      wander: 14,
      pulse: 0.7,
      seed: 71,
    });
  }

  /**
   * A stage, for the distortion guitar: a wall of amplifiers, a drum kit on
   * its riser, the band's cloth hung behind and a rig of coloured lamps
   * sweeping through the haze. By day it is the soundcheck, house lights up.
   */
  private buildStage() {
    this.blur = SOFT_FOCUS + 0.04;
    this.wash.day.set('#d8d0de');
    this.wash.night.set('#150c20');
    this.accent.set('#ff4fa3');
    this.breeze = 0.35;
    const throb: Wave = (t) =>
      0.82 + 0.18 * Math.sin(t * 1.9) * Math.sin(t * 0.31 + 1);
    this.accentWave = throb;
    this.shell({
      wall: ['#cfc6d8', '#1a1226'],
      side: ['#bdb3c8', '#140e1e'],
      floor: ['#5a5360', '#120d18'],
      ceiling: ['#8d8498', '#0c0912'],
      skirting: ['#2a2630', '#09070d'],
      flooring: 'boards',
      isRough: true,
    });
    const black = this.matte('#26242b', '#0d0c10');
    const steel = this.matte('#55555f', '#1f1f27');
    const cloth = this.matte('#4a4750', '#17161b', this.keep(grilleTexture()));
    const gold = this.matte('#d9b45a', '#5a4a24');

    // The band's cloth, hung from a bar and never hanging quite still
    const banner = this.pivot([0, 148, BACK + 5], () => {
      const hung = this.box(
        this.matte('#ffffff', '#8a5f86', this.keep(bannerTexture())),
        [330, 165, 1],
        [0, 64, BACK + 5]
      );
      hung.castShadow = false;
    });
    this.box(steel, [350, 4, 4], [0, 149, BACK + 7]);
    this.movers.push((t) => {
      banner.rotation.z = wind(t, 0.4) * 0.006;
      banner.scale.x = 1 + wind(t * 0.7, 2.1) * 0.006;
    });

    // The lighting rig: two rails braced against each other, lamps under it
    const rigZ = -255;
    this.box(steel, [720, 4, 4], [0, 142, rigZ]);
    this.box(steel, [720, 4, 4], [0, 128, rigZ]);
    for (let x = -340; x < 340; x += 34) {
      const brace = this.box(steel, [3, 21, 3], [x + 17, 135, rigZ]);
      brace.rotation.z = (x / 34) % 2 === 0 ? 0.85 : -0.85;
    }
    // A beam widens as it falls. Cut into many small pieces, so the picture
    // of it is not creased along the fold a single four-cornered sheet has.
    const cone = this.keep(new THREE.PlaneGeometry(1, 1, 8, 14));
    const corners = cone.getAttribute('position');
    for (let i = 0; i < corners.count; i++) {
      const fall = 0.5 - corners.getY(i);
      corners.setXYZ(i, corners.getX(i) * (12 + 92 * fall), -236 * fall, 0);
    }
    const colors = [
      '#ff4fa3',
      '#4fd8ff',
      '#ffb347',
      '#9b6bff',
      '#4fd8ff',
      '#ff4fa3',
      '#ffb347',
    ];
    colors.forEach((color, index) => {
      const x = -258 + index * 86;
      const wave: Wave = (t) =>
        0.72 + 0.28 * Math.sin(t * (0.9 + index * 0.13) + index * 1.9);
      const lean = (index - 3) * -0.07;
      // The lamp turns on its yoke, and its beam turns with it
      const head = this.pivot([x, 122, rigZ], () => {
        this.place(this.unitDrum, black, [8, 16, 8], [x, 112, rigZ]);
        this.ball(
          this.glow(color, 1.1, color, 13, wave),
          [6.5, 2.5, 6.5],
          [x, 103, rigZ]
        );
        const material = this.keep(
          new THREE.MeshBasicMaterial({
            map: this.beamMap,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
            side: THREE.DoubleSide,
          })
        );
        this.tints.push({
          color: material.color,
          day: new THREE.Color(color).multiplyScalar(0.07),
          night: new THREE.Color(color).multiplyScalar(0.46),
          wave,
        });
        const beam = new THREE.Mesh(cone, material);
        beam.position.set(x, 102, rigZ);
        beam.renderOrder = 9;
        this.put(beam);
      });
      head.rotation.x = 0.28;
      this.movers.push((t) => {
        head.rotation.z = lean + 0.2 * Math.sin(t * 0.33 + index * 1.4);
      });
    });

    // A wall of amplifiers either side of the drums
    // Half stacks on the left, where full ones would stand behind the
    // chord's name; full stacks on the right
    const stack = (x: number, z: number, cabinets: number) => {
      for (let i = 0; i < cabinets; i++) {
        this.box(black, [80, 74, 36], [x, FLOOR + 37 + i * 76, z]);
        this.box(cloth, [70, 62, 1], [x, FLOOR + 37 + i * 76, z + 18.5]);
      }
      const top = FLOOR + cabinets * 76;
      this.box(black, [76, 26, 30], [x, top + 13, z]);
      this.box(gold, [66, 7, 1], [x, top + 8, z + 15.5]);
      this.ball(this.glow('#ff5a4d', 2, '#ff4a3d', 12), 2, [
        x + 28,
        top + 19,
        z + 15.5,
      ]);
    };
    stack(-262, BACK + 46, 1);
    stack(-176, BACK + 40, 1);
    stack(196, BACK + 40, 2);
    stack(282, BACK + 46, 2);

    // The drum kit, up on its riser
    const kitX = 10;
    const riser = FLOOR + 24;
    const kitZ = BACK + 86;
    this.box(black, [200, 24, 130], [kitX, FLOOR + 12, kitZ]);
    this.box(
      this.glow('#ffffff', 0.9, '#ff4fa3', 6, throb),
      [200, 2, 1],
      [kitX, FLOOR + 22, kitZ + 65.5]
    );
    const shell = this.matte('#c8323c', '#4a141c');
    const skin = this.matte('#f4efe4', '#6a6570');
    const brass = this.matte('#e2c070', '#5a4a28');
    const drum = (
      radius: number,
      depth: number,
      x: number,
      y: number,
      z: number
    ) => {
      const mesh = this.place(
        this.unitDrum,
        shell,
        [radius, depth, radius],
        [x, y, z]
      );
      mesh.rotation.x = Math.PI / 2;
      const head = this.disc(skin, radius * 0.92, [x, y, z + depth / 2 + 0.4]);
      head.castShadow = false;
    };
    drum(30, 40, kitX, riser + 30, kitZ + 10);
    drum(13, 18, kitX - 20, riser + 74, kitZ + 6);
    drum(15, 20, kitX + 20, riser + 74, kitZ + 6);
    drum(19, 30, kitX + 58, riser + 30, kitZ + 2);
    drum(16, 12, kitX - 52, riser + 44, kitZ + 14);
    const cymbals: [number, number, number][] = [
      [-74, 78, 24],
      [72, 92, 27],
      [-34, 104, 22],
    ];
    cymbals.forEach(([dx, dy, radius], index) => {
      this.box(steel, [2, dy, 2], [kitX + dx, riser + dy / 2, kitZ - 4]);
      // Still ringing a little from the last time they were hit
      const plate = this.pivot([kitX + dx, riser + dy, kitZ - 4], () => {
        this.place(
          this.unitDrum,
          brass,
          [radius, 1.2, radius],
          [kitX + dx, riser + dy, kitZ - 4]
        );
      });
      plate.rotation.x = 0.35;
      this.movers.push((t) => {
        plate.rotation.z = 0.05 * Math.sin(t * 1.3 + index * 2.1);
        plate.rotation.x = 0.35 + 0.03 * Math.sin(t * 1.7 + index);
      });
    });

    // Out front: a microphone, wedges, and a guitar waiting on its stand
    this.box(steel, [2, 146, 2], [-96, FLOOR + 73, -236]);
    this.place(this.unitDrum, black, [16, 2, 16], [-96, FLOOR + 1, -236]);
    this.ball(steel, [4, 6.5, 4], [-96, FLOOR + 150, -234]);
    for (const x of [-150, -30, 110]) {
      this.box(black, [74, 30, 44], [x, FLOOR + 16, -205]).rotation.x = -0.5;
      this.box(cloth, [64, 24, 1], [x, FLOOR + 22, -188]).rotation.x = -0.5;
    }
    // The public-address stacks, hung either side
    this.box(black, [56, 132, 44], [-318, 34, -214]);
    this.box(black, [56, 132, 44], [318, 34, -214]);

    this.daylight(
      ['#ffffff', '#a99ad0'],
      ['#9a90a8', '#150e20'],
      [1.55, 0.1],
      [1.3, 0]
    );
    this.lamp('#ff4fa3', [-170, 96, -236], 0, 9000, true, throb);
    this.lamp(
      '#4fd8ff',
      [170, 96, -236],
      0,
      7600,
      false,
      (t) => 0.8 + 0.2 * Math.sin(t * 1.3 + 2)
    );
    this.lamp(
      '#ffb347',
      [kitX, 60, kitZ - 30],
      40,
      4200,
      false,
      breathe(1.1, 0.12)
    );
    // Haze hanging in the beams
    this.halo(
      ['#ffd6ea', '#ff4fa3'],
      [-170, 30, -250],
      [420, 300],
      0.03,
      0.32,
      throb
    );
    this.halo(
      ['#d6f4ff', '#4fd8ff'],
      [170, 30, -250],
      [420, 300],
      0.03,
      0.28,
      breathe(2.2, 0.2)
    );
    this.halo(
      ['#fff0d6', '#ffb347'],
      [kitX, 60, kitZ - 20],
      [300, 180],
      0.02,
      0.22,
      breathe(0.7, 0.15)
    );
    this.motes({
      count: 14,
      min: [-280, FLOOR + 16, BACK + 30],
      max: [10, 120, -190],
      color: ['#ffffff', '#ff7ab8'],
      gain: [1.4, 3.2],
      size: [1.2, 2.1],
      rise: 0.9,
      wander: 22,
      pulse: 0.5,
      seed: 91,
    });
    this.motes({
      count: 12,
      min: [-40, FLOOR + 16, BACK + 30],
      max: [280, 120, -190],
      color: ['#ffffff', '#6fe2ff'],
      gain: [1.4, 3],
      size: [1.2, 2.1],
      rise: 0.9,
      wander: 22,
      pulse: 0.5,
      seed: 92,
    });
  }

  /**
   * A recording studio, for the muted electric: cloth panels and a wooden
   * diffuser on the wall, monitors, a tape machine with its reels turning,
   * a rack of blinking lights and the red lamp that says the tape is rolling.
   */
  private buildStudio() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#f0dcc6');
    this.wash.night.set('#1d140f');
    this.accent.set('#ff7a4a');
    const rolling: Wave = (t) => 0.7 + 0.3 * Math.sin(t * 2.4);
    this.accentWave = breathe(0.9, 0.06);
    this.shell({
      wall: ['#f3dfc9', '#3a2a22'],
      side: ['#e8d2ba', '#30221b'],
      floor: ['#a9774c', '#2c1d14'],
      ceiling: ['#f7efe4', '#33261f'],
      skirting: ['#5a3d2a', '#1c120c'],
      flooring: 'boards',
    });
    const walnut = this.matte('#8a5a3a', '#2a1a11');
    const black = this.matte('#27262a', '#0e0d10');
    const steel = this.matte('#b9b6b0', '#3b3a3d');

    // Cloth panels to soak up the sound: plain, and behind the chord's name
    for (const [index, x] of [-236, -178, -120].entries()) {
      this.box(
        this.matte(index === 1 ? '#f8ecdb' : '#f1e2cd', '#46362c'),
        [50, 118, 3],
        [x, 58, BACK + 2]
      );
    }
    // A diffuser: blocks of wood cut to different depths
    const depth = seeded(17);
    const woods = [
      walnut,
      this.matte('#b07b4f', '#3a2618'),
      this.matte('#d2a273', '#4a3322'),
    ];
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column < 7; column++) {
        const deep = 3 + Math.floor(depth() * 4) * 3;
        this.box(
          woods[Math.floor(depth() * 3)],
          [12, 12, deep],
          [-8 + column * 13, 46 + row * 13, BACK + deep / 2]
        );
      }
    }
    // The tape machine on its shelf, reels going round
    this.box(walnut, [84, 4, 26], [-62, 28, BACK + 14]);
    this.box(steel, [70, 50, 14], [-62, 55, BACK + 10]);
    for (const [index, x] of [-78, -46].entries()) {
      const reel = this.pivot([x, 64, BACK + 18], () => {
        this.place(
          this.unitDrum,
          steel,
          [13, 2, 13],
          [x, 64, BACK + 18]
        ).rotation.x = Math.PI / 2;
        for (const turn of [0, 2.1, 4.2]) {
          this.disc(black, 3.6, [
            x + Math.cos(turn) * 7,
            64 + Math.sin(turn) * 7,
            BACK + 19.4,
          ]);
        }
        this.disc(black, 2, [x, 64, BACK + 19.4]);
      });
      this.movers.push((t) => {
        reel.rotation.z = -t * (index === 0 ? 1.5 : 1.1);
      });
    }
    this.box(black, [60, 9, 1], [-62, 36, BACK + 17.4]);
    for (let i = 0; i < 4; i++) {
      this.ball(
        this.glow('#ffd27a', 1.4, '#ffb347', 7, twinkle(i * 1.7)),
        1.6,
        [-82 + i * 13, 36, BACK + 18.4]
      );
    }
    // "Recording", over the door to the live room
    this.box(black, [54, 20, 6], [118, 104, BACK + 4]);
    this.box(
      this.glow('#ff6a5a', 1.6, '#ff3b30', 11, rolling),
      [46, 13, 1],
      [118, 104, BACK + 7.6]
    );
    this.box(walnut, [84, 196, 4], [118, FLOOR + 98, BACK + 2]);
    // Monitors on their stands
    for (const x of [-150, 60]) {
      this.box(black, [3, 96, 3], [x, FLOOR + 48, BACK + 44]);
      this.place(this.unitDrum, black, [15, 2, 15], [x, FLOOR + 1, BACK + 44]);
      this.box(black, [34, 52, 28], [x, FLOOR + 122, BACK + 44]);
      this.disc(this.matte('#4a484e', '#1a191c'), 11, [
        x,
        FLOOR + 114,
        BACK + 58.4,
      ]);
      this.disc(this.matte('#e0c56a', '#5a4d26'), 4.5, [
        x,
        FLOOR + 114,
        BACK + 58.8,
      ]);
      this.disc(this.matte('#4a484e', '#1a191c'), 4, [
        x,
        FLOOR + 137,
        BACK + 58.4,
      ]);
      this.ball(this.glow('#ffffff', 1.2, '#7dffb0', 8), 0.9, [
        x + 12,
        FLOOR + 100,
        BACK + 58.6,
      ]);
    }
    // The desk, and the rack beside it with every light going
    this.box(walnut, [190, 8, 70], [-46, FLOOR + 62, BACK + 70]);
    this.box(black, [180, 56, 6], [-46, FLOOR + 30, BACK + 104]);
    this.box(walnut, [8, 62, 70], [-140, FLOOR + 31, BACK + 70]);
    this.box(walnut, [8, 62, 70], [48, FLOOR + 31, BACK + 70]);
    for (let i = 0; i < 14; i++) {
      this.ball(
        this.glow(
          '#ffffff',
          1.1,
          i % 4 === 0 ? '#ff5a4d' : '#7dffb0',
          7,
          twinkle(i * 0.9)
        ),
        1.1,
        [-128 + i * 12.6, FLOOR + 48, BACK + 107.4]
      );
    }
    this.box(black, [56, 78, 44], [-222, FLOOR + 39, BACK + 46]);
    for (let row = 0; row < 5; row++) {
      this.box(steel, [50, 9, 1], [-222, FLOOR + 14 + row * 14, BACK + 68.4]);
      for (let i = 0; i < 5; i++) {
        this.ball(
          this.glow(
            '#ffffff',
            1.1,
            (row + i) % 3 === 0 ? '#ffb347' : '#7dffb0',
            8,
            twinkle(row * 2.3 + i)
          ),
          1,
          [-240 + i * 8, FLOOR + 14 + row * 14, BACK + 69.2]
        );
      }
    }
    // A chair on castors, pushed back from the desk
    this.box(black, [46, 6, 44], [10, FLOOR + 46, -236]);
    this.box(black, [46, 40, 6], [10, FLOOR + 70, -214]).rotation.x = 0.12;
    this.box(steel, [4, 44, 4], [10, FLOOR + 22, -236]);
    this.rug(this.matte('#c8623c', '#3d1e14'), 120, -40, -220);
    this.sprig([-262, FLOOR + 78, BACK + 46], 46, 8, ['#e8dccb', '#4d463e']);

    this.daylight(
      ['#ffffff', '#b8a48f'],
      ['#d8b08a', '#2a1c14'],
      [1.7, 0.2],
      [1.3, 0.02]
    );
    this.lamp('#ffb070', [-40, 120, -250], 60, 8200, true, breathe(0.9, 0.05));
    this.lamp('#ff3b30', [118, 96, BACK + 40], 0, 2600, false, rolling);
    this.halo(
      ['#ffd9c2', '#ff3b30'],
      [118, 104, BACK + 24],
      [170, 110],
      0.05,
      0.42,
      rolling
    );
    this.halo(
      ['#ffe9c2', '#ffb070'],
      [-40, 110, -300],
      [360, 200],
      0.03,
      0.26,
      breathe(0.9)
    );
  }

  /**
   * An attic under the stars, for the harmonics: a round window, wind chimes
   * and paper stars turning on their threads, candles on a low table and a
   * telescope pointed out at the night.
   */
  private buildAttic() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#def0ec');
    this.wash.night.set('#0c1c20');
    this.accent.set('#8fe3d6');
    this.breeze = 0.7;
    this.accentWave = flame(2.1, 0.08);
    this.shell({
      wall: ['#d8eee8', '#17363b'],
      side: ['#c8e3dc', '#122c31'],
      floor: ['#d9c3a0', '#2a2a26'],
      ceiling: ['#eef7f4', '#1a3a3f'],
      skirting: ['#f4f8f4', '#24484d'],
      flooring: 'boards',
    });
    const white = this.matte('#f8faf6', '#3d5a5c');
    const brass = this.matte('#d9b45a', '#6a5a2c');
    const dark = this.matte('#2c3a3c', '#0f1719');

    // The round window: sky by day; after dark the stars come out in it
    const wx = -178;
    const wy = 62;
    this.disc(white, 70, [wx, wy, BACK + 0.6]);
    this.disc(this.glow('#eaf6ff', 3, '#16245a', 0.8), 62, [
      wx,
      wy,
      BACK + 1.2,
    ]);
    const starry = seeded(5);
    for (let i = 0; i < 16; i++) {
      const turn = starry() * Math.PI * 2;
      const out = Math.sqrt(starry()) * 54;
      this.ball(
        this.glow('#eaf6ff', 3, '#ffffff', 10, twinkle(i * 1.3)),
        0.9 + starry() * 0.8,
        [wx + Math.cos(turn) * out, wy + Math.sin(turn) * out, BACK + 2]
      );
    }
    this.ball(this.glow('#fff4d0', 7, '#f1f4ff', 6), 9, [
      wx + 24,
      wy + 26,
      BACK + 2.4,
    ]);
    this.box(white, [124, 4, 3], [wx, wy, BACK + 3]);
    this.box(white, [4, 124, 3], [wx, wy, BACK + 3]);
    this.shafts(wx, wy, 110, 110, [80, 150], [0.14, 0.05]);

    // Wind chimes: tubes of different lengths, each swinging on its thread
    const chimes: [number, number][] = [
      [-70, 34],
      [-58, 48],
      [-46, 28],
      [-34, 56],
      [-22, 40],
    ];
    this.place(this.unitDrum, brass, [30, 2, 8], [-46, 118, BACK + 70]);
    chimes.forEach(([x, length], index) => {
      const hung = this.pivot([x, 117, BACK + 70], () => {
        this.box(dark, [0.5, 12, 0.5], [x, 111, BACK + 70]);
        this.place(
          this.unitDrum,
          brass,
          [2.3, length, 2.3],
          [x, 105 - length / 2, BACK + 70]
        );
      });
      this.swing(hung, 0.07, index * 1.9);
    });
    // Paper stars on a mobile, turning slowly
    const stars: [number, number, string][] = [
      [34, 92, '#f6c453'],
      [58, 74, '#f8faf6'],
      [84, 98, '#8fe3d6'],
      [108, 80, '#f29bb2'],
    ];
    stars.forEach(([x, y, color], index) => {
      const hung = this.pivot([x, 122, BACK + 60], () => {
        this.box(dark, [0.5, 122 - y, 0.5], [x, (122 + y) / 2, BACK + 60]);
        const star = this.place(
          this.unitCone,
          this.matte(color, '#4a6466'),
          [9, 9, 9],
          [x, y, BACK + 60]
        );
        star.rotation.x = 0.3;
        this.movers.push((t) => {
          star.rotation.y = t * 0.5 + index;
        });
      });
      this.swing(hung, 0.05, index * 2.3 + 1);
    });
    // A shelf of jars catching the light
    this.box(white, [110, 4, 20], [70, 28, BACK + 11]);
    for (const [index, x] of [28, 46, 66, 88, 108].entries()) {
      this.place(
        this.unitDrum,
        this.glow(
          '#e9fbff',
          1.25,
          ['#8fe3d6', '#f6c453', '#f29bb2'][index % 3],
          2.6,
          twinkle(index * 2.2)
        ),
        [5 + (index % 2) * 2, 14 + (index % 3) * 4, 5 + (index % 2) * 2],
        [x, 37 + (index % 3) * 2, BACK + 11]
      );
    }

    // Down on the floor: cushions, a low table with candles, the telescope
    this.rug(this.matte('#3aa6a0', '#12383a'), 124, -40, -214);
    this.ball(
      this.matte('#f29bb2', '#4a2a38'),
      [44, 14, 40],
      [-150, FLOOR + 14, BACK + 110]
    );
    this.ball(
      this.matte('#f6c453', '#4a3d1c'),
      [38, 12, 36],
      [-96, FLOOR + 12, BACK + 60]
    );
    this.ball(white, [40, 13, 38], [40, FLOOR + 13, BACK + 96]);
    this.place(
      this.unitDrum,
      this.matte('#d9c3a0', '#3a3228'),
      [40, 5, 40],
      [-30, FLOOR + 34, BACK + 110]
    );
    this.place(
      this.unitDrum,
      this.matte('#d9c3a0', '#3a3228'),
      [5, 32, 5],
      [-30, FLOOR + 16, BACK + 110]
    );
    for (const [index, dx] of [-16, 2, 18].entries()) {
      this.place(
        this.unitDrum,
        white,
        [3, 8 + index * 4, 3],
        [-30 + dx, FLOOR + 40.5 + index * 2, BACK + 112]
      );
      this.ball(
        this.glow('#fff1c9', 2, '#ffb347', 14, flame(index * 2.9)),
        [1.8, 3.4, 1.8],
        [-30 + dx, FLOOR + 48 + index * 4, BACK + 112]
      );
    }
    for (const lean of [-0.3, 0, 0.3]) {
      this.box(
        dark,
        [2.4, 92, 2.4],
        [-216 + lean * 60, FLOOR + 44, BACK + 96]
      ).rotation.z = lean;
    }
    const scope = this.place(
      this.unitDrum,
      brass,
      [7, 70, 7],
      [-216, FLOOR + 96, BACK + 92]
    );
    scope.rotation.z = 0.9;
    scope.rotation.y = 0.4;
    this.sprig([92, FLOOR, BACK + 54], 70, 9, ['#f8faf6', '#3d5a5c']);

    this.daylight(
      ['#ffffff', '#7fa2d8'],
      ['#cfe1d8', '#12272b'],
      [1.8, 0.34],
      [1.9, 0.1]
    );
    this.lamp(
      '#ffb766',
      [-30, FLOOR + 60, BACK + 130],
      40,
      5200,
      true,
      flame(1.4, 0.16)
    );
    this.lamp(
      '#8fe3d6',
      [70, 60, BACK + 40],
      0,
      1500,
      false,
      breathe(1.9, 0.1)
    );
    this.halo(
      ['#fff1c9', '#ffb347'],
      [-30, FLOOR + 56, BACK + 130],
      170,
      0.05,
      0.4,
      flame(1.4, 0.12)
    );
    this.halo(
      ['#eaf6ff', '#9db4ff'],
      [wx, wy, BACK + 20],
      240,
      0.1,
      0.2,
      cloud
    );
    // Glints drifting in the air, like the notes themselves
    this.motes({
      count: 20,
      min: [-270, FLOOR + 20, BACK + 30],
      max: [120, 116, BACK + 220],
      color: ['#ffffff', '#b8fff2'],
      gain: [2.4, 5],
      size: [1, 1.8],
      rise: 0.7,
      wander: 20,
      pulse: 1,
      seed: 131,
    });
  }

  /**
   * A record shop, for the bass: sleeves across the wall, a record turning
   * on the wall player, crates to flick through, a jukebox glowing in the
   * corner and lamps hanging over it all.
   */
  private buildShop() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#ebe5c9');
    this.wash.night.set('#131a14');
    this.accent.set('#ffd166');
    this.breeze = 0.25;
    const sign = neon(0.6);
    this.accentWave = (t) => 0.9 + 0.1 * sign(t);
    this.shell({
      wall: ['#ede6c8', '#243020'],
      side: ['#ddd5b3', '#1d281a'],
      floor: ['#e6dcc0', '#1b221a'],
      ceiling: ['#f6f2df', '#1f2a1d'],
      skirting: ['#3d6b57', '#14261f'],
      flooring: 'tiles',
    });
    const green = this.matte('#3d6b57', '#152820');
    const wood = this.matte('#b98755', '#33241a');
    const black = this.matte('#1c1c1f', '#0b0b0d');

    // The shop window, and "open" lit in it
    const wx = -186;
    this.window(
      wx,
      58,
      130,
      112,
      this.glow('#f3f6ea', 3, '#1a2a4a', 0.7),
      this.matte('#3d6b57', '#1c3a30')
    );
    this.box(
      this.glow('#ffd9a8', 2.2, '#ff8a3d', 12, sign),
      [34, 4, 2],
      [wx + 34, 22, BACK + 6]
    );
    this.box(
      this.glow('#ffd9a8', 2.2, '#ff8a3d', 12, sign),
      [4, 16, 2],
      [wx + 12, 26, BACK + 6]
    );
    this.shafts(wx, 58, 130, 112, [60, 130], [0.13, 0.03]);

    // A record going round on the wall player
    const px = -56;
    const py = 72;
    this.box(wood, [64, 70, 5], [px, py, BACK + 3]);
    const record = this.pivot([px, py + 4, BACK + 7], () => {
      this.disc(black, 25, [px, py + 4, BACK + 7]);
      this.disc(this.matte('#e0503a', '#5a211a'), 8.5, [
        px,
        py + 4,
        BACK + 7.4,
      ]);
      // The light running across the grooves is what shows it turning
      this.box(
        this.matte('#5a5a62', '#26262b'),
        [1.6, 15, 0.4],
        [px, py + 21, BACK + 7.5]
      );
      this.box(
        this.matte('#f4efe4', '#6a665e'),
        [5, 1.6, 0.4],
        [px + 3, py + 4, BACK + 7.8]
      );
    });
    this.movers.push((t) => {
      record.rotation.z = -t * 3.45;
    });
    this.box(
      this.matte('#c9c6bf', '#4a4a4c'),
      [3, 30, 3],
      [px + 27, py + 16, BACK + 9]
    ).rotation.z = 0.35;

    // Sleeves across the wall, face out
    for (let row = 0; row < 2; row++) {
      for (let column = 0; column < 7; column++) {
        this.poster(
          140 + row * 31 + column * 7,
          2 + column * 40,
          96 - row * 42,
          34,
          1
        );
      }
    }
    for (const row of [0, 1]) {
      this.box(wood, [290, 2.5, 6], [122, 77 - row * 42, BACK + 3]);
    }
    // Lamps hanging low over the crates, never quite still
    for (const [index, x] of [-110, 10, 130].entries()) {
      const hung = this.pivot([x, CEILING, -250], () => {
        this.box(black, [0.8, 46, 0.8], [x, CEILING - 23, -250]);
        this.place(this.unitCone, green, [16, 12, 16], [x, CEILING - 50, -250]);
        this.ball(this.glow('#fff4de', 1.3, '#ffc27a', 9), 4.5, [
          x,
          CEILING - 57,
          -250,
        ]);
      });
      this.swing(hung, 0.025, index * 2.4);
    }

    // Crates to flick through, sleeves standing in them
    const spines = [
      '#c8452f',
      '#f1e9da',
      '#e3b23c',
      '#2a3a6b',
      '#1f4b46',
      '#d98ba8',
      '#16181d',
    ];
    for (const [index, x] of [-118, -52, 14, 80].entries()) {
      this.box(wood, [58, 40, 46], [x, FLOOR + 20, BACK + 56]);
      for (let i = 0; i < 7; i++) {
        this.box(
          this.matte(spines[(i + index * 2) % 7], '#2b2f2a'),
          [50, 15, 2.6],
          [x, FLOOR + 44, BACK + 38 + i * 6]
        ).rotation.x = -0.14;
      }
    }
    // The jukebox, its lights climbing
    const jx = -224;
    this.box(wood, [70, 110, 42], [jx, FLOOR + 55, BACK + 30]);
    this.box(
      this.matte('#d9b45a', '#5a4a24', this.keep(grilleTexture())),
      [46, 36, 1],
      [jx, FLOOR + 28, BACK + 51.4]
    );
    for (const [index, dx] of [-28, 28].entries()) {
      this.box(
        this.glow(
          '#ffe9a8',
          1.4,
          index === 0 ? '#ff8a3d' : '#7dffb0',
          9,
          breathe(index * 3, 0.3)
        ),
        [6, 86, 2],
        [jx + dx, FLOOR + 46, BACK + 51.6]
      );
    }
    this.box(
      this.glow('#fff4de', 1.3, '#ffd166', 8, twinkle(1.2)),
      [44, 16, 1],
      [jx, FLOOR + 62, BACK + 51.4]
    );
    this.sprig([150, FLOOR, BACK + 50], 76, 10, ['#3d6b57', '#152820']);

    this.daylight(
      ['#ffffff', '#a8b890'],
      ['#d9cfa8', '#141c14'],
      [1.75, 0.2],
      [1.8, 0.03]
    );
    this.lamp(
      '#ffc27a',
      [10, CEILING - 62, -250],
      80,
      8600,
      true,
      breathe(0.4, 0.04)
    );
    this.lamp('#ff8a3d', [wx + 30, 26, BACK + 40], 0, 2200, false, sign);
    this.lamp(
      '#ffd166',
      [jx, FLOOR + 60, BACK + 80],
      0,
      1800,
      false,
      breathe(1.2, 0.2)
    );
    this.halo(
      ['#fff4de', '#ffc27a'],
      [10, CEILING - 60, -240],
      [420, 150],
      0.05,
      0.36,
      breathe(0.4)
    );
    this.halo(
      ['#ffd9a8', '#ff8a3d'],
      [wx + 26, 24, BACK + 20],
      120,
      0.04,
      0.4,
      sign
    );
    this.motes({
      count: 12,
      min: [-270, FLOOR + 12, BACK + 30],
      max: [-80, 110, BACK + 220],
      color: ['#fff6dc', '#ffd9a0'],
      gain: [2.4, 1.2],
      size: [1, 1.8],
      rise: 1.1,
      wander: 14,
      pulse: 0.7,
      seed: 151,
    });
  }

  /**
   * A loft high over the city, for the five-string bass: one long window
   * with the skyline in it, cloud drifting past by day and the windows
   * across the way coming on at night, a beacon blinking on the tallest roof.
   */
  private buildLoft() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#f5dfe4');
    this.wash.night.set('#1a1022');
    this.accent.set('#ff8fb1');
    this.accentWave = breathe(1.6, 0.06);
    this.shell({
      wall: ['#f2dde2', '#2a1a33'],
      side: ['#e6ccd3', '#22152b'],
      floor: ['#8a6a5c', '#1c141c'],
      ceiling: ['#f8ecee', '#241729'],
      skirting: ['#3a2a3a', '#120c16'],
      flooring: 'boards',
    });
    const frame = this.matte('#3a2f3d', '#141018');
    const black = this.matte('#1f1d24', '#0c0b0f');

    // The window: sky from one end of the wall almost to the other
    const left = -300;
    const right = 110;
    const mid = (left + right) / 2;
    const wide = right - left;
    this.box(
      this.glow('#fdeef1', 2.9, '#2a1a52', 0.75),
      [wide, 118, 2],
      [mid, 62, BACK + 1]
    );
    // Cloud going over; after dark only a little paler than the sky
    for (const [index, y] of [96, 78, 104].entries()) {
      const drift = this.ball(
        this.glow('#ffffff', 3.3, '#3a2a66', 0.8),
        [46 + index * 10, 9, 1],
        [left, y, BACK + 2.4]
      );
      this.movers.push((t) => {
        drift.position.x =
          left - 60 + ((t * (3 + index) + index * 170) % (wide + 120));
      });
    }
    // The skyline: low on the left, where the chord's name is read
    const towers: [number, number, number][] = [
      [-282, 34, 22],
      [-244, 30, 30],
      [-206, 40, 26],
      [-170, 28, 34],
      [-128, 50, 30],
      [-90, 76, 26],
      [-56, 58, 32],
      [-18, 96, 24],
      [14, 66, 30],
      [50, 84, 28],
      [86, 52, 34],
    ];
    // By day the towers stand in haze, a shade deeper than the sky
    const far = this.glow('#c3a3c4', 1.55, '#150f26', 0.6);
    const lit = seeded(9);
    towers.forEach(([x, height, width], index) => {
      this.box(far, [width, height, 1], [x, 3 + height / 2, BACK + 3]);
      // A few windows lit in each, coming and going
      for (let i = 0; i < 5; i++) {
        this.box(
          this.glow(
            '#c3a3c4',
            1.55,
            lit() > 0.4 ? '#ffd27a' : '#9fd8ff',
            6,
            twinkle(index * 1.9 + i * 0.7)
          ),
          [2.6, 3.4, 0.4],
          [
            x - width * 0.3 + lit() * width * 0.6,
            8 + lit() * (height - 10),
            BACK + 3.8,
          ]
        );
      }
    });
    // The beacon on the tallest roof
    this.ball(
      this.glow('#ffb3b3', 2.4, '#ff3b30', 16, (t) =>
        t % 2.4 < 0.5 ? 1 : 0.12
      ),
      1.8,
      [-18, 101, BACK + 4]
    );
    this.box(frame, [wide + 10, 5, 6], [mid, 122, BACK + 5]);
    this.box(frame, [wide + 10, 6, 14], [mid, 2, BACK + 8]);
    for (let x = left; x <= right; x += wide / 5) {
      this.box(frame, [4, 120, 5], [x, 62, BACK + 5]);
    }
    this.shafts(mid, 62, wide, 118, [40, 150], [0.11, 0.04]);
    // A strip of light under the sill
    this.box(
      this.glow('#ffe1ea', 1.5, '#ff8fb1', 9, breathe(1.6, 0.1)),
      [wide, 1.6, 1.6],
      [mid, -3, BACK + 3]
    );

    // A lamp hanging in front of the glass
    const hung = this.pivot([40, CEILING, -260], () => {
      this.box(black, [0.8, 52, 0.8], [40, CEILING - 26, -260]);
      this.ball(
        this.glow('#fff4de', 1.3, '#ffc27a', 7),
        [15, 11, 15],
        [40, CEILING - 62, -260]
      );
    });
    this.swing(hung, 0.02, 1.1);

    // Below the sill: a long sofa, a low table, the bass rig
    const velvet = this.matte('#d9728f', '#3d1c2c');
    this.box(velvet, [170, 26, 62], [-170, FLOOR + 22, BACK + 44]);
    this.box(velvet, [170, 40, 16], [-170, FLOOR + 50, BACK + 20]);
    this.box(velvet, [16, 44, 62], [-262, FLOOR + 30, BACK + 44]);
    this.box(velvet, [16, 44, 62], [-78, FLOOR + 30, BACK + 44]);
    this.box(
      this.matte('#f8ecee', '#4a3a48'),
      [40, 26, 12],
      [-214, FLOOR + 48, BACK + 34]
    ).rotation.z = 0.2;
    this.box(
      this.matte('#f6c453', '#4a3d1c'),
      [34, 24, 12],
      [-126, FLOOR + 47, BACK + 34]
    ).rotation.z = -0.16;
    this.place(
      this.unitDrum,
      this.matte('#e2c08a', '#3a2d1f'),
      [34, 4, 34],
      [-150, FLOOR + 30, -260]
    );
    this.place(this.unitDrum, black, [3, 28, 3], [-150, FLOOR + 14, -260]);
    this.box(black, [84, 112, 44], [8, FLOOR + 56, BACK + 40]);
    this.box(
      this.matte('#4a4750', '#17161b', this.keep(grilleTexture())),
      [74, 100, 1],
      [8, FLOOR + 56, BACK + 62.4]
    );
    this.box(black, [78, 22, 34], [8, FLOOR + 124, BACK + 40]);
    this.ball(this.glow('#7dffb0', 1.6, '#7dffb0', 10), 1.6, [
      36,
      FLOOR + 126,
      BACK + 57.4,
    ]);
    this.rug(this.matte('#f1e3d3', '#3a2f3a'), 126, -110, -212);
    this.sprig([92, FLOOR, BACK + 58], 96, 12, ['#3a2f3d', '#141018']);

    this.daylight(
      ['#ffffff', '#c9a6c8'],
      ['#d8b8b0', '#1a1020'],
      [1.75, 0.24],
      [1.7, 0.03]
    );
    this.lamp(
      '#ffc27a',
      [40, CEILING - 66, -250],
      40,
      7600,
      true,
      breathe(0.8, 0.04)
    );
    this.lamp(
      '#ff8fb1',
      [mid, 6, BACK + 40],
      0,
      2800,
      false,
      breathe(1.6, 0.1)
    );
    this.halo(
      ['#fff4de', '#ffc27a'],
      [40, CEILING - 62, -240],
      190,
      0.05,
      0.42,
      breathe(0.8)
    );
    this.halo(
      ['#ffe1ea', '#ff8fb1'],
      [mid, 0, BACK + 20],
      [wide, 90],
      0.03,
      0.3,
      breathe(1.6, 0.1)
    );
  }

  /**
   * A cabin in the snow, for the steel-string: plank walls, a stone hearth
   * with the fire going, snow coming down past the pines outside, a clock
   * ticking over the mantel and a chair still rocking by the fire.
   */
  private buildCabin() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#ecd9b8');
    this.wash.night.set('#1c120b');
    this.accent.set('#ff8c3a');
    this.breeze = 0.2;
    this.accentWave = flame(0.7, 0.2);
    this.shell({
      wall: ['#e9d2aa', '#3a2414'],
      side: ['#dcc296', '#2f1d10'],
      floor: ['#a8743f', '#2a1a0e'],
      ceiling: ['#caa56f', '#2a1a0e'],
      skirting: ['#8a5a30', '#20140a'],
      flooring: 'boards',
    });
    const timber = this.matte('#b98a52', '#2e1c0f');
    const dark = this.matte('#3a2a1c', '#120b06');
    const seam = this.matte('#cdb07f', '#2a190c');
    for (let y = -108; y < 150; y += 24) {
      this.box(seam, [760, 1.6, 1], [0, y, BACK + 0.6]).castShadow = false;
    }

    // The window: pines under snow, and more of it coming down
    const wx = -186;
    const wy = 60;
    this.window(
      wx,
      wy,
      124,
      110,
      this.glow('#eef6ff', 3, '#16224a', 0.7),
      timber
    );
    const pine = this.glow('#86b394', 1.6, '#0f1e33', 0.5);
    const pines: [number, number][] = [
      [-44, 60],
      [-14, 82],
      [22, 56],
      [46, 72],
    ];
    pines.forEach(([dx, height], index) => {
      const tree = this.place(
        this.unitCone,
        pine,
        [17, height, 1],
        [wx + dx, wy - 55 + height / 2, BACK + 3]
      );
      this.rustle(tree, 1.2, index * 1.7);
    });
    this.box(
      this.glow('#ffffff', 3.2, '#2a3a6a', 0.8),
      [124, 14, 1],
      [wx, wy - 49, BACK + 3.4]
    );
    this.motes({
      count: 26,
      min: [wx - 58, wy - 50, BACK + 4],
      max: [wx + 58, wy + 52, BACK + 6],
      color: ['#ffffff', '#dfe8ff'],
      gain: [3.4, 2.4],
      size: [0.9, 1.6],
      rise: -7,
      wander: 5,
      pulse: 0,
      seed: 211,
    });
    // Oatmeal wool: pale, since the chord's name is read across them
    this.curtain(
      wx - 73,
      wy + 64,
      wy - 62,
      20,
      ['#eddcc0', '#3f2e1e'],
      ['#dfcba9', '#33251a']
    );
    this.curtain(
      wx + 73,
      wy + 64,
      wy - 62,
      20,
      ['#eddcc0', '#3f2e1e'],
      ['#dfcba9', '#33251a']
    );
    this.shafts(wx, wy, 124, 110, [70, 140], [0.12, 0.04]);

    // The hearth: a chimney breast in stone, logs burning in it
    const hx = 26;
    const stone = this.matte(
      '#bdb4a6',
      '#3a332c',
      this.keep(concreteTexture(31))
    );
    this.box(stone, [156, 300, 28], [hx, 15, BACK + 14]);
    this.box(dark, [88, 72, 4], [hx, FLOOR + 36, BACK + 27]);
    this.box(timber, [176, 8, 36], [hx, FLOOR + 84, BACK + 30]);
    for (const [index, lean] of [-0.12, 0.1].entries()) {
      const piece = this.place(
        this.unitDrum,
        dark,
        [6, 62, 6],
        [hx, FLOOR + 8 + index * 9, BACK + 36]
      );
      piece.rotation.z = Math.PI / 2 + lean;
    }
    for (let i = 0; i < 5; i++) {
      const wave = flame(i * 2.3, 0.3);
      const tall = 16 + (i % 3) * 7;
      const tongue = this.ball(
        this.glow(
          i % 2 ? '#ffd27a' : '#ff9a4a',
          1.75,
          i % 2 ? '#ffd27a' : '#ff8c3a',
          15,
          wave
        ),
        [6 + (i % 2) * 2, tall, 4],
        [hx - 24 + i * 12, FLOOR + 18 + tall, BACK + 38]
      );
      this.movers.push((t) => {
        tongue.scale.y = tall * (0.75 + 0.3 * wave(t));
      });
    }
    this.motes({
      count: 9,
      min: [hx - 30, FLOOR + 30, BACK + 34],
      max: [hx + 30, FLOOR + 74, BACK + 44],
      color: ['#ffd27a', '#ff9a4a'],
      gain: [3, 8],
      size: [0.7, 1.2],
      rise: 9,
      wander: 6,
      pulse: 0.6,
      seed: 212,
    });
    // The clock over the mantel, its pendulum going
    this.disc(dark, 19, [hx, 78, BACK + 28.4]);
    this.disc(this.matte('#f6efdf', '#6a6252'), 16, [hx, 78, BACK + 28.8]);
    this.box(dark, [1.6, 12, 0.6], [hx, 83, BACK + 29.4]);
    this.box(dark, [1.6, 9, 0.6], [hx + 4, 76, BACK + 29.4]).rotation.z = 1.2;
    const pendulum = this.pivot([hx, 60, BACK + 29], () => {
      this.box(dark, [1.2, 22, 0.8], [hx, 49, BACK + 29]);
      this.disc(this.matte('#d9b45a', '#6a5a2c'), 4.5, [hx, 38, BACK + 29.6]);
    });
    this.movers.push((t) => {
      pendulum.rotation.z = 0.32 * Math.sin(t * 3.1);
    });
    // Skis crossed on the wall, and a quilt on a rail
    this.box(
      this.matte('#c8452f', '#4a1a12'),
      [5, 118, 2],
      [-84, 66, BACK + 3]
    ).rotation.z = 0.42;
    this.box(
      this.matte('#2a5a8a', '#12243a'),
      [5, 118, 2],
      [-84, 66, BACK + 3.6]
    ).rotation.z = -0.42;
    const quilt = this.keep(plaidTexture());
    quilt.repeat.set(2, 2);
    this.box(timber, [92, 3, 3], [158, 112, BACK + 5]);
    this.box(
      this.matte('#c9584a', '#3d1a16', quilt),
      [84, 78, 2],
      [158, 72, BACK + 4]
    );
    // A lantern on its hook
    const lantern = this.pivot([-36, 124, BACK + 40], () => {
      this.box(dark, [0.8, 18, 0.8], [-36, 115, BACK + 40]);
      this.box(dark, [10, 2, 10], [-36, 106, BACK + 40]);
      this.ball(
        this.glow('#fff1c9', 1.6, '#ffb347', 12, flame(3.3, 0.14)),
        [4.4, 7, 4.4],
        [-36, 98, BACK + 40]
      );
      this.box(dark, [10, 2, 10], [-36, 90, BACK + 40]);
    });
    this.swing(lantern, 0.04, 0.6);

    // By the fire: split logs, a rag rug and the rocking chair
    for (let i = 0; i < 9; i++) {
      this.disc(this.matte(i % 2 ? '#e2c08a' : '#caa26a', '#3a2a1a'), 8, [
        -66 + (i % 3) * 17,
        FLOOR + 9 + Math.floor(i / 3) * 16,
        BACK + 46,
      ]);
    }
    this.box(timber, [56, 52, 40], [-49, FLOOR + 26, BACK + 24]);
    this.rug(this.matte('#b5533c', '#3d1e18'), 112, 30, -214);
    this.rug(this.matte('#e8d7b5', '#4a4034'), 84, 30, -214).position.y += 0.2;
    const chair = this.pivot([-150, FLOOR, -250], () => {
      this.box(timber, [50, 5, 46], [-150, FLOOR + 42, -250]);
      this.box(timber, [50, 62, 5], [-150, FLOOR + 74, -272]).rotation.x = -0.2;
      this.box(
        this.matte('#c9584a', '#3d1a16', quilt),
        [44, 40, 3],
        [-150, FLOOR + 70, -268]
      ).rotation.x = -0.2;
      for (const side of [-24, 24]) {
        this.box(timber, [4, 42, 4], [-150 + side, FLOOR + 22, -232]);
        this.box(timber, [4, 42, 4], [-150 + side, FLOOR + 22, -268]);
        this.box(timber, [4, 4, 74], [-150 + side, FLOOR + 3, -250]);
      }
    });
    this.movers.push((t) => {
      chair.rotation.x = 0.07 * Math.sin(t * 1.3);
    });

    this.daylight(
      ['#ffffff', '#9db4d8'],
      ['#d8b48c', '#24160c'],
      [1.7, 0.2],
      [1.7, 0.04]
    );
    this.lamp(
      '#ff9a4a',
      [hx, FLOOR + 50, BACK + 70],
      260,
      10500,
      true,
      flame(0.7, 0.2)
    );
    this.lamp(
      '#ffb347',
      [-36, 96, BACK + 50],
      0,
      2200,
      false,
      flame(3.3, 0.14)
    );
    this.halo(
      ['#ffd9a8', '#ff8c3a'],
      [hx, FLOOR + 46, BACK + 60],
      [260, 190],
      0.1,
      0.55,
      flame(0.7, 0.16)
    );
  }

  /**
   * A surf shack, for the clean electric: the sea in the window, boards
   * leaning on a wall the colour of the guitar's first finish, a blind and
   * a line of flags lifting in the wind off the water.
   */
  private buildShack() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#c9ebdf');
    this.wash.night.set('#0d241f');
    this.accent.set('#ffb37a');
    this.breeze = 1;
    this.accentWave = breathe(0.4, 0.05);
    this.shell({
      wall: ['#c3e8da', '#1c4638'],
      side: ['#b1dccb', '#173b2f'],
      floor: ['#e3cfa3', '#3a3022'],
      ceiling: ['#f4f8f3', '#22483b'],
      skirting: ['#f7f4ec', '#2c5546'],
      flooring: 'boards',
    });
    const white = this.matte('#fbf8f1', '#3d5a50');
    const wood = this.matte('#d2a873', '#3a2c1e');
    const dark = this.matte('#2f3a36', '#141917');

    // The window: sky, then the sea, with the swell coming in
    const wx = -182;
    const wy = 62;
    this.window(
      wx,
      wy,
      150,
      108,
      this.glow('#e9f6ff', 3, '#1a2a5a', 0.75),
      white
    );
    this.box(
      this.glow('#7fd6d2', 2.3, '#0f2a4a', 0.6),
      [150, 46, 1],
      [wx, wy - 31, BACK + 2.4]
    );
    this.ball(this.glow('#fff1c9', 8, '#eef2ff', 5), 9, [
      wx + 44,
      wy + 28,
      BACK + 2.6,
    ]);
    for (let i = 0; i < 4; i++) {
      const crest = this.box(
        this.glow('#ffffff', 3.2, '#5a7ab0', 0.9),
        [44 - i * 6, 1.5, 1],
        [wx, wy - 14 - i * 10, BACK + 3]
      );
      this.movers.push((t) => {
        crest.position.x = wx + 44 * Math.sin(t * (0.25 + i * 0.06) + i * 1.8);
        crest.position.y = wy - 14 - i * 10 + 1.2 * Math.sin(t * 0.9 + i);
      });
    }
    // A bamboo blind let half down, tapping in the wind
    const blind = this.pivot([wx, wy + 58, BACK + 10], () => {
      for (let i = 0; i < 9; i++) {
        this.box(
          this.matte(i % 2 ? '#d9b97f' : '#c9a66a', '#3a2c1c'),
          [158, 3.2, 1.6],
          [wx, wy + 55 - i * 4.2, BACK + 10]
        );
      }
    });
    this.movers.push((t) => {
      blind.rotation.x = 0.05 + wind(t, 0.9) * 0.05;
    });
    this.shafts(wx, wy, 150, 108, [80, 150], [0.15, 0.04]);

    // Boards leaning on the wall
    const boards: [number, string, string, number][] = [
      [-44, '#ff7f66', '#fbf8f1', -0.05],
      [-6, '#f6c453', '#3f8f74', 0.03],
      [34, '#fbf8f1', '#2a6f97', -0.02],
    ];
    for (const [x, color, stripe, lean] of boards) {
      const board = this.ball(
        this.matte(color, '#3d4a46'),
        [17, 112, 3],
        [x, FLOOR + 114, BACK + 8]
      );
      board.rotation.z = lean;
      this.box(
        this.matte(stripe, '#2a3330'),
        [2.6, 196, 0.6],
        [x, FLOOR + 114, BACK + 11.2]
      ).rotation.z = lean;
    }
    // Flags on a line, lifting
    const flags = ['#ff7f66', '#f6c453', '#fbf8f1', '#3f8f74', '#2a6f97'];
    for (let i = 0; i < 13; i++) {
      const along = i / 12;
      const x = 70 + along * 240;
      const y = 122 - 14 * Math.sin(along * Math.PI);
      const flag = this.pivot([x, y, BACK + 8], () => {
        const cloth = this.place(
          this.unitCone,
          this.matte(flags[i % 5], '#33443f'),
          [8, 13, 1],
          [x, y - 7, BACK + 8]
        );
        cloth.rotation.z = Math.PI;
      });
      this.movers.push((t) => {
        flag.rotation.x = 0.25 + wind(t, i * 0.9) * 0.3;
      });
    }
    this.poster(301, 96, 62, 40);
    this.poster(322, 146, 58, 34);
    // A shelf: a radio, shells in a bowl, a plant
    this.box(wood, [120, 4, 22], [128, 24, BACK + 12]);
    this.box(
      this.matte('#ff7f66', '#5a2f2a'),
      [38, 22, 14],
      [96, 37, BACK + 12]
    );
    this.disc(dark, 7, [88, 37, BACK + 19.4]);
    this.ball(this.glow('#ffffff', 1.1, '#ffd27a', 7), 1.2, [
      108,
      42,
      BACK + 19.4,
    ]);
    this.sprig([160, 26, BACK + 12], 30, 7, ['#fbf8f1', '#3d5a50']);

    // On the sand-coloured floor: a small amp, a deck chair, a palm
    this.box(
      this.matte('#e8dcc0', '#4a4436'),
      [70, 56, 30],
      [70, FLOOR + 28, BACK + 34]
    );
    this.box(
      this.matte('#c9a66a', '#3a2c1c', this.keep(grilleTexture())),
      [60, 36, 1],
      [70, FLOOR + 24, BACK + 49.4]
    );
    this.ball(this.glow('#ff5a4d', 2, '#ff4a3d', 12), 2, [
      96,
      FLOOR + 50,
      BACK + 49.4,
    ]);
    const stripes = this.keep(plaidTexture());
    stripes.repeat.set(3, 1);
    this.box(wood, [4, 84, 4], [-176, FLOOR + 40, -250]).rotation.x = 0.5;
    this.box(wood, [4, 84, 4], [-120, FLOOR + 40, -250]).rotation.x = 0.5;
    this.box(
      this.matte('#ff7f66', '#5a2f2a', stripes),
      [54, 76, 2],
      [-148, FLOOR + 40, -248]
    ).rotation.x = 0.5;
    this.rug(this.matte('#e9d9b0', '#4a4232'), 110, -30, -214);
    this.sprig([-246, FLOOR, BACK + 60], 120, 13, ['#d98a5f', '#4a2a1e']);
    this.sprig([150, FLOOR, BACK + 60], 80, 10, ['#fbf8f1', '#3d5a50']);
    const bulb = this.bulbs('#fff0c9', 1.6, '#ffc46b', 15);
    this.drape(bulb, -90, 60, 126, 14, 12);

    this.daylight(
      ['#ffffff', '#8fc4d8'],
      ['#e3cfa3', '#1b3a30'],
      [1.85, 0.3],
      [2.2, 0.08]
    );
    this.lamp(
      '#ffc27a',
      [-10, 110, BACK + 60],
      60,
      7800,
      true,
      breathe(0.4, 0.04)
    );
    this.halo(
      ['#fff4de', '#ffc27a'],
      [-14, 118, BACK + 30],
      [300, 110],
      0.04,
      0.4,
      breathe(0.4)
    );
    this.motes({
      count: 14,
      min: [-280, FLOOR + 12, BACK + 30],
      max: [-60, 110, BACK + 220],
      color: ['#fff6dc', '#ffd9a0'],
      gain: [2.4, 1.2],
      size: [1, 1.8],
      rise: 1.3,
      wander: 16,
      pulse: 0.7,
      seed: 221,
    });
  }

  /**
   * A garage, for the overdriven guitar: the door down, tools on the board,
   * a half stack in orange, a box fan going, a bare bulb on its flex and a
   * neon bolt that stutters after dark.
   */
  private buildGarage() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#dfe3e6');
    this.wash.night.set('#120f1c');
    this.accent.set('#ff3d9a');
    this.breeze = 0.3;
    const tubes = [neon(0.3), neon(1.7), neon(3.1)];
    this.accentWave = (t) => 0.88 + 0.12 * tubes[0](t);
    this.shell({
      wall: ['#d9dde0', '#1b1a26'],
      side: ['#c9ced2', '#16151f'],
      floor: ['#b9bcc0', '#16151d'],
      ceiling: ['#e6e9eb', '#14131b'],
      skirting: ['#8a8f96', '#101016'],
      flooring: 'concrete',
      isRough: true,
    });
    const black = this.matte('#26262b', '#0d0d10');
    const steel = this.matte('#a9adb3', '#34343c');
    const orange = this.matte('#f08a2c', '#4a2a10');

    // The door, down: ribbed white, a row of small panes across the top
    const dx = -188;
    this.box(
      this.matte('#f1f3f4', '#2b2b38'),
      [206, 196, 3],
      [dx, FLOOR + 98, BACK + 2]
    );
    const rib = this.matte('#d6dadd', '#22222d');
    for (let y = FLOOR + 14; y < FLOOR + 190; y += 15) {
      this.box(rib, [206, 1.6, 1], [dx, y, BACK + 4]).castShadow = false;
    }
    for (let i = 0; i < 4; i++) {
      this.box(
        this.glow('#eef5ff', 2.9, '#1c2550', 0.8),
        [38, 18, 1],
        [dx - 72 + i * 48, 118, BACK + 4.2]
      );
    }
    // The tool board
    const bx = 14;
    this.box(
      this.matte('#c9a878', '#3a2e22'),
      [156, 84, 2],
      [bx, 70, BACK + 2]
    );
    this.box(steel, [4, 44, 2], [bx - 60, 74, BACK + 4]);
    this.box(steel, [14, 8, 2], [bx - 60, 98, BACK + 4]);
    this.box(orange, [5, 40, 2], [bx - 36, 68, BACK + 4]);
    this.box(steel, [20, 10, 3], [bx - 36, 92, BACK + 4]);
    this.box(steel, [44, 12, 1.5], [bx + 4, 86, BACK + 4]).rotation.z = 0.1;
    this.box(orange, [14, 14, 2.4], [bx + 28, 88, BACK + 4]);
    this.box(steel, [3, 38, 2], [bx + 50, 72, BACK + 4]).rotation.z = 0.2;
    this.box(steel, [3, 38, 2], [bx + 56, 72, BACK + 4]).rotation.z = -0.2;
    this.disc(black, 12, [bx - 6, 52, BACK + 4]);
    this.disc(this.matte('#c9a878', '#3a2e22'), 7, [bx - 6, 52, BACK + 4.6]);
    // The bolt, in neon
    const magenta = this.glow('#ffd6ea', 2.2, '#ff3d9a', 16, tubes[0]);
    const cyan = this.glow('#d6f6ff', 2.2, '#2fd8ff', 15, tubes[1]);
    const nx = 142;
    this.box(magenta, [5, 40, 2], [nx + 8, 96, BACK + 4]).rotation.z = 0.5;
    this.box(magenta, [30, 5, 2], [nx, 78, BACK + 4]);
    this.box(magenta, [5, 44, 2], [nx - 8, 58, BACK + 4]).rotation.z = 0.5;
    for (const [w, h, y] of [
      [78, 4, 122],
      [78, 4, 30],
    ] as const) {
      this.box(cyan, [w, h, 2], [nx, y, BACK + 4]);
    }
    this.poster(402, 214, 84, 36);
    this.poster(431, 256, 78, 30).rotation.z = 0.06;
    // A bare bulb on its flex, swinging a little
    const bulb = this.pivot([-40, CEILING, -256], () => {
      this.box(black, [0.8, 44, 0.8], [-40, CEILING - 22, -256]);
      this.ball(
        this.glow('#fff4de', 1.6, '#ffc27a', 12, breathe(0.5, 0.05)),
        5,
        [-40, CEILING - 49, -256]
      );
    });
    this.swing(bulb, 0.06, 1.4);

    // The half stack, in the guitar's own orange
    this.box(orange, [86, 80, 38], [44, FLOOR + 40, BACK + 42]);
    this.box(
      this.matte('#3a3a40', '#141418', this.keep(grilleTexture())),
      [76, 68, 1],
      [44, FLOOR + 40, BACK + 61.4]
    );
    this.box(orange, [80, 26, 32], [44, FLOOR + 93, BACK + 42]);
    this.box(black, [70, 10, 1], [44, FLOOR + 90, BACK + 58.4]);
    this.ball(this.glow('#ff5a4d', 2, '#ff4a3d', 13), 2, [
      72,
      FLOOR + 98,
      BACK + 58.6,
    ]);
    // The box fan, going flat out
    const fx = -66;
    const fy = FLOOR + 64;
    const fz = BACK + 62;
    this.box(
      this.matte('#c9a878', '#3a2e22'),
      [62, 34, 40],
      [fx, FLOOR + 17, fz]
    );
    for (const [w, h, ox, oy] of [
      [56, 5, 0, 26],
      [56, 5, 0, -26],
      [5, 56, 26, 0],
      [5, 56, -26, 0],
    ] as const) {
      this.box(steel, [w, h, 14], [fx + ox, fy + oy, fz]);
    }
    const hub = this.pivot([fx, fy, fz], () => {
      for (const turn of [0, 2.094, 4.189]) {
        const blade = this.box(
          black,
          [9, 22, 1.5],
          [fx + Math.cos(turn) * 11, fy + Math.sin(turn) * 11, fz]
        );
        blade.rotation.z = turn - Math.PI / 2;
      }
      this.disc(steel, 5, [fx, fy, fz + 2]);
    });
    this.movers.push((t) => {
      hub.rotation.z = t * 11;
    });
    // Tyres, an oil drum, a board
    for (let i = 0; i < 3; i++) {
      this.place(
        this.unitDrum,
        black,
        [30, 17, 30],
        [-238, FLOOR + 9 + i * 18, BACK + 50]
      );
    }
    this.place(
      this.unitDrum,
      this.matte('#2a6f97', '#12283a'),
      [24, 74, 24],
      [140, FLOOR + 37, BACK + 40]
    );
    this.ball(
      this.matte('#f6c453', '#4a3d1c'),
      [10, 40, 2],
      [196, FLOOR + 42, BACK + 12]
    ).rotation.z = 0.2;

    this.daylight(
      ['#ffffff', '#9aa8c8'],
      ['#b9bcc0', '#14131b'],
      [1.75, 0.14],
      [1.6, 0.02]
    );
    this.lamp(
      '#ffc27a',
      [-40, CEILING - 52, -250],
      80,
      6400,
      true,
      breathe(0.5, 0.05)
    );
    this.lamp('#ff3d9a', [nx, 76, BACK + 44], 0, 5200, false, tubes[0]);
    this.lamp('#2fd8ff', [nx, 40, BACK + 44], 0, 2600, false, tubes[1]);
    this.halo(
      ['#ffd6ea', '#ff3d9a'],
      [nx, 78, BACK + 24],
      [220, 170],
      0.05,
      0.42,
      tubes[0]
    );
    this.halo(
      ['#fff4de', '#ffc27a'],
      [-40, CEILING - 50, -240],
      170,
      0.05,
      0.36,
      breathe(0.5)
    );
    this.motes({
      count: 14,
      min: [-200, FLOOR + 14, BACK + 30],
      max: [200, 118, -190],
      color: ['#ffffff', '#ff8ac0'],
      gain: [1.6, 3.2],
      size: [1, 1.8],
      rise: 1.1,
      wander: 18,
      pulse: 0.7,
      seed: 231,
    });
  }

  /**
   * A jazz club before the doors open, for the hollow-body: sconces on a
   * cream wall, photographs of the players, a double bass waiting, candles
   * on the tables, a metronome left ticking and a neon note over the bar.
   */
  private buildLounge() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#efe2cf');
    this.wash.night.set('#1a0f14');
    this.accent.set('#ff6f91');
    this.breeze = 0.25;
    const sign = neon(0.9);
    this.accentWave = (t) => 0.88 + 0.12 * sign(t);
    this.shell({
      wall: ['#efe3d0', '#2a1620'],
      side: ['#e2d3bc', '#22121a'],
      floor: ['#6b3f2a', '#1a0f0c'],
      ceiling: ['#f4ecdf', '#1f1218'],
      skirting: ['#4a2a1c', '#140b08'],
      flooring: 'boards',
    });
    const panel = this.matte('#7a4a30', '#22130d');
    const dark = this.matte('#2a1c1a', '#0e0908');
    const brass = this.matte('#d9b45a', '#6a5a2c');
    // Wood to waist height all the way round
    this.box(panel, [760, 92, 2], [0, FLOOR + 46, BACK + 1]);
    this.box(
      this.matte('#5a3421', '#1a0e09'),
      [760, 5, 4],
      [0, FLOOR + 94, BACK + 2]
    );

    // Sconces on the plain wall, where the chord's name is read
    for (const [index, x] of [-232, -128].entries()) {
      this.box(brass, [5, 22, 4], [x, 56, BACK + 3]);
      this.ball(
        this.glow('#fff6e2', 1.3, '#ffc27a', 9, breathe(index * 2 + 0.3, 0.05)),
        [11, 16, 5],
        [x, 76, BACK + 6]
      );
      this.halo(
        ['#fff4de', '#ffc27a'],
        [x, 78, BACK + 16],
        120,
        0.03,
        0.36,
        breathe(index * 2 + 0.3)
      );
    }
    // The players, framed
    const frames: [number, number, number][] = [
      [-62, 92, 30],
      [-24, 60, 26],
      [18, 96, 28],
      [-60, 44, 24],
      [22, 54, 30],
    ];
    frames.forEach(([x, y, width], index) => {
      this.box(
        dark,
        [width + 6, width * 1.33 + 6, 1.4],
        [x, y, BACK + 0.9]
      ).castShadow = false;
      this.poster(503 + index * 10, x, y, width).position.z = BACK + 2;
    });
    // The note, in neon, over the bar
    const pink = this.glow('#ffd9e2', 2.2, '#ff6f91', 16, sign);
    const nx = 96;
    this.box(pink, [5, 62, 2], [nx + 14, 84, BACK + 4]);
    this.ball(pink, [13, 10, 2], [nx + 3, 54, BACK + 4]).rotation.z = 0.4;
    this.box(pink, [26, 5, 2], [nx + 26, 110, BACK + 4]).rotation.z = -0.35;
    // Bottles on the bar shelf, catching the light
    this.box(panel, [150, 4, 18], [176, 26, BACK + 10]);
    for (let i = 0; i < 9; i++) {
      this.place(
        this.unitDrum,
        this.glow(
          '#f1e6c8',
          1.15,
          ['#ffb347', '#7dd6a8', '#ff8a6a'][i % 3],
          2.2,
          twinkle(i * 1.3)
        ),
        [3.4, 18 + (i % 3) * 5, 3.4],
        [112 + i * 15, 37 + (i % 3) * 2.5, BACK + 10]
      );
    }
    // A metronome left going on its shelf
    this.box(panel, [40, 3, 16], [-24, 26, BACK + 9]);
    this.place(
      this.unitCone,
      panel,
      [10, 26, 10],
      [-24, 40.5, BACK + 9]
    ).rotation.y = Math.PI / 4;
    const tick = this.pivot([-24, 30, BACK + 16], () => {
      this.box(brass, [1.2, 24, 0.8], [-24, 42, BACK + 16]);
      this.box(brass, [4, 4, 1.2], [-24, 48, BACK + 16]);
    });
    this.movers.push((t) => {
      tick.rotation.z = 0.45 * Math.sin(t * 4.2);
    });
    // Velvet, drawn back at the side of the stand
    this.curtain(
      268,
      CEILING - 4,
      FLOOR + 2,
      90,
      ['#8a1f3a', '#2a0a14'],
      ['#6f1830', '#20080f']
    );

    // The double bass, leaning in its corner
    const bassX = -92;
    const amber = this.matte('#a8581f', '#2e170a');
    this.ball(amber, [36, 44, 9], [bassX, FLOOR + 50, BACK + 14]);
    this.ball(amber, [27, 32, 9], [bassX, FLOOR + 104, BACK + 13]);
    this.box(dark, [8, 96, 4], [bassX, FLOOR + 150, BACK + 16]);
    this.ball(amber, [6, 9, 5], [bassX, FLOOR + 202, BACK + 14]);
    this.box(dark, [2, 16, 4], [bassX, FLOOR + 3, BACK + 14]);
    // Tables with their candles lit
    const cloth = this.matte('#f6efe2', '#4a3f3c');
    const tables: [number, number][] = [
      [-190, -238],
      [-20, -214],
      [118, -246],
    ];
    tables.forEach(([x, z], index) => {
      this.place(this.unitDrum, cloth, [34, 4, 34], [x, FLOOR + 64, z]);
      this.place(this.unitDrum, dark, [3, 62, 3], [x, FLOOR + 31, z]);
      this.place(this.unitDrum, dark, [18, 2, 18], [x, FLOOR + 1, z]);
      this.place(
        this.unitDrum,
        this.glow('#ffe1c9', 1.3, '#ff8a4a', 5, flame(index * 3.1, 0.16)),
        [5, 9, 5],
        [x, FLOOR + 70.5, z]
      );
      this.halo(
        ['#ffe9c2', '#ffb45c'],
        [x, FLOOR + 74, z + 10],
        90,
        0.03,
        0.4,
        flame(index * 3.1, 0.14)
      );
      for (const side of [-46, 46]) {
        this.box(dark, [26, 4, 26], [x + side, FLOOR + 44, z + 8]);
        this.box(
          dark,
          [26, 34, 4],
          [x + side + Math.sign(side) * 11, FLOOR + 62, z + 8]
        ).rotation.z = Math.sign(side) * -0.12;
        this.box(dark, [3, 42, 3], [x + side, FLOOR + 21, z + 8]);
      }
    });

    this.daylight(
      ['#ffffff', '#c9a48f'],
      ['#e6cfae', '#1a0f0c'],
      [2.05, 0.1],
      [1.9, 0.01]
    );
    this.lamp('#ffb766', [-20, 96, -240], 60, 7600, true, breathe(0.3, 0.05));
    this.lamp('#ff6f91', [nx + 10, 80, BACK + 44], 0, 4600, false, sign);
    this.halo(
      ['#ffd9e2', '#ff6f91'],
      [nx + 12, 82, BACK + 24],
      [190, 170],
      0.05,
      0.42,
      sign
    );
    // Last night's smoke, still hanging
    this.motes({
      count: 16,
      min: [-260, FLOOR + 30, BACK + 30],
      max: [200, 118, -190],
      color: ['#fff6dc', '#ffc9a0'],
      gain: [1.8, 2.4],
      size: [1, 1.9],
      rise: 0.6,
      wander: 24,
      pulse: 0.5,
      seed: 241,
    });
  }

  /**
   * A glasshouse, for the twelve-string: a wall of panes with the garden
   * pressing against it, baskets swinging from the roof, pots across a
   * terracotta floor and something small on the wing in the warm air.
   */
  private buildSunroom() {
    this.blur = SOFT_FOCUS;
    this.wash.day.set('#f1ead6');
    this.wash.night.set('#141c16');
    this.accent.set('#ffd27a');
    this.breeze = 1;
    this.accentWave = flame(1.3, 0.1);
    this.shell({
      wall: ['#f3ecd9', '#26301f'],
      side: ['#e6dcc4', '#1f281a'],
      floor: ['#d98a5f', '#3a2218'],
      ceiling: ['#fbf7ec', '#222b1d'],
      skirting: ['#f7f3e6', '#2c3626'],
      flooring: 'tiles',
    });
    const white = this.matte('#fbf8f0', '#3f4a3a');
    const clay = this.matte('#d98a5f', '#4a2a1e');
    const dark = this.matte('#2f3a30', '#131a14');

    // The glass: sky above, the garden up against it below
    const left = -306;
    const right = 130;
    const mid = (left + right) / 2;
    const wide = right - left;
    this.box(
      this.glow('#eef8ff', 3, '#16264a', 0.75),
      [wide, 124, 2],
      [mid, 62, BACK + 1]
    );
    const greens = [
      this.glow('#a9d59a', 1.7, '#12244a', 0.5),
      this.glow('#8cc487', 1.5, '#0f1f3d', 0.45),
    ];
    const grown = seeded(77);
    for (let i = 0; i < 12; i++) {
      const x = left + 14 + i * 37;
      const height = 26 + grown() * 30;
      const bush = this.ball(
        greens[i % 2],
        [26 + grown() * 12, height, 1],
        [x, 2 + height * 0.6, BACK + 2.6]
      );
      this.rustle(bush, 2.4, i * 1.3);
    }
    this.ball(this.glow('#fff1c9', 8, '#eef2ff', 5), 9, [
      left + 96,
      104,
      BACK + 2.4,
    ]);
    for (let x = left; x <= right + 1; x += wide / 6) {
      this.box(white, [4, 126, 5], [x, 62, BACK + 5]);
    }
    for (const y of [1, 70, 124])
      this.box(white, [wide + 8, 4, 5], [mid, y, BACK + 5]);
    this.shafts(mid, 62, wide, 124, [50, 160], [0.13, 0.04]);

    // Baskets hung from the roof, trailing
    const baskets: [number, number][] = [
      [-70, 96],
      [14, 104],
      [92, 92],
    ];
    const leaf = [
      this.matte('#4c9a5f', '#1b3d2b'),
      this.matte('#377c50', '#143021'),
    ];
    baskets.forEach(([x, y], index) => {
      const hung = this.pivot([x, CEILING, BACK + 64], () => {
        this.box(
          dark,
          [0.7, CEILING - y, 0.7],
          [x, (CEILING + y) / 2, BACK + 64]
        );
        this.place(this.unitDrum, clay, [12, 10, 12], [x, y - 5, BACK + 64]);
        this.ball(leaf[0], [17, 9, 15], [x, y + 3, BACK + 64]);
        for (let i = 0; i < 5; i++) {
          const fall = 16 + ((i * 7 + index * 5) % 18);
          this.ball(
            leaf[i % 2],
            [2.6, fall / 2, 2.2],
            [x - 12 + i * 6, y - 6 - fall / 2, BACK + 66]
          );
        }
      });
      this.swing(hung, 0.045, index * 2.2);
    });
    // Fairy lights along the glazing bar, for the evening
    const bulb = this.bulbs('#fff0c9', 1.5, '#ffd27a', 16);
    this.drape(bulb, left + 10, mid, 126, 10, 14);
    this.drape(bulb, mid, right, 126, 10, 14);

    // Pots across the floor, big and small
    this.sprig([-250, FLOOR, BACK + 50], 104, 12, ['#d98a5f', '#4a2a1e']);
    this.sprig([-196, FLOOR, BACK + 76], 60, 9, ['#f7f3e6', '#3f4a3a']);
    this.sprig([-108, FLOOR, BACK + 46], 82, 11, ['#d98a5f', '#4a2a1e']);
    this.sprig([60, FLOOR, BACK + 56], 96, 12, ['#b9623c', '#3a1e14']);
    this.sprig([116, FLOOR, BACK + 90], 52, 8, ['#f7f3e6', '#3f4a3a']);
    // A cane chair, a little table, the watering can
    const cane = this.matte('#d9b97f', '#3a2c1c');
    this.disc(cane, 40, [-30, FLOOR + 92, BACK + 30]);
    this.box(cane, [62, 8, 54], [-30, FLOOR + 46, BACK + 56]);
    this.box(
      this.matte('#f1e6d2', '#4a4a44'),
      [56, 8, 48],
      [-30, FLOOR + 53, BACK + 58]
    );
    for (const side of [-26, 26])
      this.box(cane, [4, 44, 4], [-30 + side, FLOOR + 22, BACK + 78]);
    this.place(this.unitDrum, white, [22, 3, 22], [-150, FLOOR + 52, -240]);
    this.place(this.unitDrum, white, [2.5, 50, 2.5], [-150, FLOOR + 25, -240]);
    this.place(
      this.unitDrum,
      this.matte('#3f8f74', '#16332a'),
      [9, 16, 9],
      [-150, FLOOR + 62, -240]
    );
    this.box(
      this.matte('#3f8f74', '#16332a'),
      [18, 2.4, 2.4],
      [-136, FLOOR + 66, -240]
    ).rotation.z = 0.5;
    // Lanterns on the tiles for after dark
    for (const [index, x] of [-78, 30].entries()) {
      this.box(dark, [12, 20, 12], [x, FLOOR + 10, -226]);
      this.ball(
        this.glow('#fff1c9', 1.4, '#ffb347', 13, flame(index * 2.7, 0.18)),
        [3, 6, 3],
        [x, FLOOR + 11, -226]
      );
      this.halo(
        ['#ffe9c2', '#ffb45c'],
        [x, FLOOR + 14, -214],
        110,
        0.02,
        0.45,
        flame(index * 2.7, 0.14)
      );
    }

    this.daylight(
      ['#ffffff', '#9cc0d8'],
      ['#e6c9a0', '#18201a'],
      [1.9, 0.26],
      [2.3, 0.07]
    );
    this.lamp(
      '#ffc27a',
      [mid, 118, BACK + 60],
      0,
      6200,
      true,
      breathe(0.6, 0.04)
    );
    this.lamp(
      '#ffb347',
      [-24, FLOOR + 30, -220],
      0,
      3600,
      false,
      flame(1.3, 0.16)
    );
    // Something small on the wing
    this.motes({
      count: 9,
      min: [-270, FLOOR + 40, BACK + 30],
      max: [130, 116, BACK + 210],
      color: ['#fff3b0', '#d6ffb0'],
      gain: [3, 5],
      size: [1.2, 2],
      rise: 0.4,
      wander: 46,
      pulse: 0.8,
      seed: 251,
    });
  }

  // ---- Running ------------------------------------------------------------

  /** 0 is day, 1 is night; anything between is the fade from one to the other */
  setNight(amount: number) {
    this.night = amount;
    this.shadowsAreStale = true;
    for (const { color, day, night } of this.tints) {
      color.lerpColors(day, night, amount);
    }
    for (const { light, day, night } of this.dimmers) {
      light.intensity = day + (night - day) * amount;
    }
    // Whatever wavers picks up from the new levels
    this.animate(this.time);
  }

  /**
   * Move everything on to `time`, in seconds. Nothing here is expensive: a
   * few dozen sines. Shadows are left as they were, since nothing that moves
   * moves far enough to show in them once the room is out of focus.
   */
  animate(time: number) {
    this.time = time;
    const amount = this.night;
    for (const { color, day, night, wave } of this.tints) {
      if (wave) color.lerpColors(day, night, amount).multiplyScalar(wave(time));
    }
    for (const { light, day, night, wave } of this.dimmers) {
      if (wave) light.intensity = (day + (night - day) * amount) * wave(time);
    }
    for (const move of this.movers) move(time);
    this.accentGain = this.accentWave ? this.accentWave(time) : 1;
  }

  dispose() {
    for (const item of this.disposables) item.dispose();
  }
}
