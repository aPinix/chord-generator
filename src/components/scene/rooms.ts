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
    if (setting === 'sunroom') this.buildSunroom();
    else if (setting === 'cabin') this.buildCabin();
    else if (setting === 'lounge') this.buildLounge();
    else if (setting === 'garage') this.buildGarage();
    else this.buildBedroom();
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
    const material = this.keep(new THREE.MeshLambertMaterial({ map }));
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
  private bulbs(day: string, dayGain: number, night: string, nightGain: number) {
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
      size:
        options.size[0] + random() * (options.size[1] - options.size[0]),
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
          pulse * Math.max(0, Math.sin(t * speck.pace * 1.3 + speck.a * 3)) ** 2;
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
      this.keep(
        colors.isRough ? concreteTexture(seed) : wallTexture(seed)
      );
    // The gradient towards floor and ceiling is laid over rough walls too
    const wallMap = colors.isRough ? this.keep(wallTexture(3, 0.11)) : surface(3);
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
      this.box(this.matte(...colors.wall, wallMap), [760, 300, 6], [0, 15, BACK - 3]),
      this.box(this.matte(...colors.side, surface(5)), [6, 300, 760], [-323, 15, -20]),
      this.box(this.matte(...colors.side, surface(7)), [6, 300, 760], [323, 15, -20]),
      this.box(this.matte(...colors.floor, flooring), [760, 6, 760], [0, FLOOR - 3, -20]),
      this.box(this.matte(...colors.ceiling), [760, 6, 760], [0, CEILING + 3, -20]),
    ];
    // The room itself catches shadows but does not shut out the sun
    for (const part of parts) part.castShadow = false;
    this.box(this.matte(...colors.skirting), [760, 12, 3], [0, FLOOR + 6, BACK + 2]);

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

  /** A pot with a bushy plant in it */
  private plant(x: number, z: number, height: number, spread: number) {
    const leaf = this.matte('#3f9a72', '#1d4a3a');
    this.box(this.matte('#d98a5f', '#4a2a1e'), [spread * 0.7, 34, spread * 0.7], [
      x,
      FLOOR + 17,
      z,
    ]);
    // The leaves lean from where the stems leave the pot
    const leaves = this.pivot([x, FLOOR + 34, z], () => {
      this.ball(leaf, [spread, height * 0.55, spread * 0.9], [
        x,
        FLOOR + 34 + height * 0.5,
        z,
      ]);
      this.ball(leaf, [spread * 0.6, height * 0.4, spread * 0.6], [
        x - spread * 0.5,
        FLOOR + 34 + height * 0.85,
        z + 8,
      ]);
    });
    const air = this.breeze;
    if (air > 0) {
      const phase = x * 0.37 + z * 0.11;
      this.movers.push((t) => {
        leaves.rotation.z = wind(t, phase) * 0.06 * air;
        leaves.rotation.x = wind(t * 0.83, phase + 2) * 0.035 * air;
      });
    }
  }

  // ---- The rooms ----------------------------------------------------------

  /**
   * A bedroom in surf green, for the clean electrics: a bed, a floor lamp,
   * an amp under the window and fairy lights along the wall.
   */
  private buildBedroom() {
    this.wash.day.set('#c3e5d7');
    this.wash.night.set('#0d241d');
    this.accent.set('#ff9f4a');
    // The window is on the latch: enough air to stir a curtain
    this.breeze = 0.45;
    this.shell({
      wall: ['#bfe3d4', '#1c4638'],
      side: ['#aed7c6', '#173b2f'],
      floor: ['#c79f73', '#3a2a20'],
      ceiling: ['#f1f5f0', '#22483b'],
      skirting: ['#f4f1e9', '#2c5546'],
      flooring: 'boards',
    });
    this.rug(this.matte('#f0846f', '#5a2f33'), 115, 60, -225);

    // Sky above, treetops below: bright by day, deep blue by night
    const x = 112;
    const y = 40;
    this.window(
      x,
      y,
      150,
      132,
      this.glow('#e6f1ff', 3.2, '#1d3266', 0.7),
      this.matte('#fbf8f1', '#31594b')
    );
    const trees = this.glow('#a9d59a', 1.5, '#13254a', 0.5);
    this.rustle(this.ball(trees, [46, 30, 1], [x - 44, y - 58, BACK + 3]), 2.5, 0.4);
    this.rustle(this.ball(trees, [54, 40, 1], [x + 34, y - 62, BACK + 3]), 3, 2.2);
    this.shafts(x, y, 150, 132, [-34, 115]);
    // The sun low in one pane; the moon takes its place after dark
    this.ball(this.glow('#fff1c9', 9, '#e6edff', 5), 10, [x + 38, y + 34, BACK + 3]);
    // Curtains a shade deeper than the wall, to frame the light
    this.curtain(x - 98, y + 82, y - 110, 36, ['#6fa78f', '#16352b'], ['#5b9079', '#102a22']);
    this.curtain(x + 98, y + 82, y - 110, 36, ['#6fa78f', '#16352b'], ['#5b9079', '#102a22']);
    this.box(this.matte('#b8875a', '#33271f'), [250, 4, 4], [x, y + 84, BACK + 14]);
    // Light from the window landing on the floor
    const patch = this.box(this.glow('#ffe7b8', 1.7, '#1b2a4a', 0.3, cloud), [120, 0.5, 150], [
      78,
      FLOOR + 0.9,
      -285,
    ]);
    patch.rotation.y = 0.25;

    // Headboard against the back wall, mattress running out into the room
    const frame = this.matte('#d8b68b', '#3a2c22');
    const linen = this.matte('#fbf7ef', '#51645e');
    const bed = -150;
    this.box(frame, [196, 104, 8], [bed, FLOOR + 52, BACK + 6]);
    this.box(frame, [196, 24, 215], [bed, FLOOR + 12, BACK + 110]);
    this.box(linen, [190, 28, 208], [bed, FLOOR + 38, BACK + 110]);
    this.box(this.matte('#ef6f6c', '#6a2f38'), [194, 30, 92], [bed, FLOOR + 39, BACK + 170]);
    this.box(linen, [78, 18, 44], [bed - 46, FLOOR + 62, BACK + 32]).rotation.x = -0.3;
    this.box(linen, [78, 18, 44], [bed + 46, FLOOR + 62, BACK + 32]).rotation.x = -0.3;
    this.box(this.matte('#f0b63f', '#6a5226'), [46, 16, 40], [bed, FLOOR + 64, BACK + 64]);

    // Bedside table, with a mug and a small clock
    const wood = this.matte('#c99c6b', '#352820');
    const dark = this.matte('#2f3a36', '#141917');
    this.box(wood, [50, 56, 44], [-22, FLOOR + 28, BACK + 26]);
    this.box(this.matte('#f43f5e', '#6b2633'), [9, 11, 9], [-32, FLOOR + 62, BACK + 30]);
    this.ball(this.glow('#ffffff', 0.9, '#8fe3c4', 1.6), 3, [-10, FLOOR + 61, BACK + 30]);

    // A floor lamp beside it: the room's warm light after dark
    this.box(dark, [3, 172, 3], [16, FLOOR + 86, BACK + 34]);
    this.box(dark, [26, 3, 26], [16, FLOOR + 1.5, BACK + 34]);
    const shade = new THREE.Mesh(
      this.keep(new THREE.CylinderGeometry(15, 24, 30, 24, 1, true)),
      this.glow('#ffe9c2', 1.5, '#ffb45c', 8)
    );
    shade.material.side = THREE.DoubleSide;
    shade.position.set(16, FLOOR + 186, BACK + 34);
    this.room.add(shade);

    // A shelf of books and a trailing plant
    this.box(wood, [140, 5, 24], [-170, 58, BACK + 13]);
    const spines = ['#f43f5e', '#f6c453', '#3f8f74', '#f7f3ea', '#2b4c7e', '#ef8354', '#f7f3ea'];
    let spineX = -236;
    spines.forEach((spine, index) => {
      const width = 7 + (index % 3) * 3;
      const height = 26 + ((index * 7) % 12);
      this.box(this.matte(spine, '#3a3f3c'), [width, height, 18], [
        spineX + width / 2,
        60.5 + height / 2,
        BACK + 12,
      ]);
      spineX += width + 1;
    });
    const leaf = this.matte('#3f9a72', '#1d4a3a');
    this.box(this.matte('#f1e6d2', '#4a4a44'), [20, 16, 20], [-122, 68.5, BACK + 13]);
    this.ball(leaf, [22, 16, 16], [-122, 88, BACK + 14]);
    this.ball(leaf, [8, 22, 8], [-104, 54, BACK + 16]);

    // Posters above the bed
    this.box(this.matte('#f43f5e', '#6b2633'), [44, 58, 2], [-62, 76, BACK + 2]);
    this.box(this.matte('#f6c453', '#6b5527'), [36, 36, 2], [-262, 30, BACK + 2]);
    this.box(this.matte('#1f3d33', '#0e2019'), [56, 36, 2], [-185, 10, BACK + 2]);

    // An amp under the window, its pilot light on
    this.box(this.matte('#2b2a2a', '#151515'), [74, 60, 34], [222, FLOOR + 30, BACK + 40]);
    this.box(this.matte('#b9a27b', '#3a3327'), [64, 38, 2], [222, FLOOR + 25, BACK + 58]);
    this.ball(this.glow('#ff5a4d', 2, '#ff4a3d', 12), 2.2, [249, FLOOR + 52, BACK + 58]);

    this.plant(262, -230, 120, 44);

    // A paper lantern hanging from the ceiling, turning in the draught
    const lantern = this.pivot([-225, CEILING, -260], () => {
      this.box(dark, [1, 46, 1], [-225, CEILING - 23, -260]);
      this.ball(this.glow('#fff4de', 1.25, '#ffc27a', 5), 24, [-225, CEILING - 68, -260]);
    });
    this.swing(lantern, 0.03, 0.8);

    // Fairy lights draped along the top of the wall
    const bulb = this.bulbs('#fff0c9', 1.8, '#ffc46b', 18);
    this.drape(bulb, -320, -120, 126, 24, 14);
    this.drape(bulb, -120, 16, 126, 18, 10);
    this.drape(bulb, 208, 320, 126, 20, 8);

    this.daylight(['#ffffff', '#8fb4d8'], ['#d8b48c', '#1b3a30'], [1.7, 0.32], [2.2, 0.08]);
    this.lamp('#ffb766', [16, FLOOR + 180, BACK + 50], 100, 9000, true);
    this.lamp('#ffc27a', [-225, CEILING - 70, -260], 0, 2600);
    this.halo(['#ffe9c2', '#ffb45c'], [16, FLOOR + 186, BACK + 60], 190, 0.1, 0.55, breathe(0.5));
    this.halo(['#fff4de', '#ffc27a'], [-225, CEILING - 68, -240], 170, 0.06, 0.4, breathe(2.4));
    // Dust turning over in the sun; after dark, in the lamplight
    this.motes({
      count: 16,
      min: [0, FLOOR + 12, BACK + 40],
      max: [200, 96, BACK + 230],
      color: ['#fff3d6', '#ffd9a0'],
      gain: [4.5, 1.6],
      size: [2.4, 3.6],
      rise: 1.4,
      wander: 14,
      pulse: 0.7,
      seed: 21,
    });
  }

  /**
   * A sunlit room in terracotta and cream, for the classical guitar: an
   * arched window, plants everywhere, a daybed and candles for the evening.
   */
  private buildSunroom() {
    this.wash.day.set('#f3e0c5');
    this.wash.night.set('#22140e');
    this.accent.set('#ffa24f');
    // The window stands open on the garden
    this.breeze = 1;
    this.accentWave = flame(1.3, 0.1);
    this.shell({
      wall: ['#f1dbbd', '#4b3024'],
      side: ['#e5c7a3', '#3b251c'],
      floor: ['#cf8558', '#3a2118'],
      ceiling: ['#fbf4e8', '#3a2a22'],
      skirting: ['#fbf4e8', '#5a3c2e'],
      flooring: 'tiles',
    });
    this.rug(this.matte('#f6ead4', '#5a4332'), 125, 20, -235);

    // A tall window with a round head, looking onto an orange tree
    const x = 100;
    const y = 22;
    const sky = this.glow('#eaf4ff', 3.2, '#1f2f5c', 0.7);
    const frame = this.matte('#fdf8ee', '#5a3c2e');
    this.window(x, y, 124, 128, sky, frame);
    this.disc(frame, 69, [x, y + 64, BACK + 0.5]);
    this.disc(sky, 62, [x, y + 64, BACK + 1.5]);
    const tree = this.glow('#9ccf8a', 1.5, '#14264a', 0.5);
    this.rustle(this.ball(tree, [50, 44, 1], [x - 20, y - 40, BACK + 3]), 4, 0.4);
    this.rustle(this.ball(tree, [36, 30, 1], [x + 36, y - 52, BACK + 3]), 4.5, 2.2);
    const orange = this.glow('#ffa63d', 2.2, '#1f2f5c', 0.7);
    for (const [dx, dy] of [
      [-38, -30],
      [-12, -52],
      [10, -24],
      [40, -46],
    ]) {
      // The fruit goes with the branch it hangs on
      this.rustle(
        this.ball(orange, [5, 5, 1], [x + dx, y + dy, BACK + 4]),
        dx < 8 ? 4 : 4.5,
        dx < 8 ? 0.4 : 2.2
      );
    }
    this.shafts(x, y + 20, 124, 170, [-40, 120], [0.17, 0.035]);
    this.ball(this.glow('#fff1c9', 9, '#e6edff', 5), 10, [x - 30, y + 78, BACK + 3]);
    // Sheer linen, tied back on one side, lifting as the air comes in
    const linen = this.pivot([x - 88, y + 135, BACK + 14], () => {
      this.box(this.glow('#fff1da', 1.25, '#3a2a22', 0.7), [30, 250, 8], [
        x - 88,
        y + 10,
        BACK + 14,
      ]);
    });
    this.movers.push((t) => {
      const push = wind(t, 5.1);
      linen.rotation.z = push * 0.035;
      linen.scale.x = 1 + Math.max(push, -0.6) * 0.16;
    });
    const patch = this.box(this.glow('#ffe2a8', 1.8, '#1b2a4a', 0.3, cloud), [118, 0.5, 170], [
      60,
      FLOOR + 0.9,
      -280,
    ]);
    patch.rotation.y = 0.3;

    // A low daybed heaped with cushions
    const wood = this.matte('#c8925e', '#3a2618');
    this.box(wood, [200, 30, 90], [-175, FLOOR + 15, BACK + 50]);
    this.box(this.matte('#fbf3e3', '#5a4a3e'), [196, 16, 86], [-175, FLOOR + 38, BACK + 50]);
    const cushions: [string, string][] = [
      ['#d9764f', '#5a2a1c'],
      ['#e8b04a', '#5e4720'],
      ['#3f8f8a', '#173836'],
      ['#f6ead4', '#5a4a3e'],
    ];
    cushions.forEach(([day, night], index) => {
      this.box(this.matte(day, night), [42, 40, 14], [
        -245 + index * 46,
        FLOOR + 66,
        BACK + 16,
      ]).rotation.x = -0.25;
    });

    // Woven plates on the wall above it
    this.disc(this.matte('#e8b04a', '#5e4720'), 26, [-215, 62, BACK + 1]);
    this.disc(this.matte('#f6ead4', '#5a4a3e'), 14, [-215, 62, BACK + 1.5]);
    this.disc(this.matte('#d9764f', '#5a2a1c'), 17, [-165, 30, BACK + 1]);
    this.disc(this.matte('#3f8f8a', '#173836'), 13, [-172, 94, BACK + 1]);
    this.disc(this.matte('#f6ead4', '#5a4a3e'), 20, [-258, 104, BACK + 1]);

    // Plants: a palm by the window, a big one nearer, one hanging
    this.plant(8, BACK + 50, 150, 34);
    this.plant(258, -220, 130, 50);
    this.plant(-300, -180, 100, 40);
    const leaf = this.matte('#4fa672', '#1d4a3a');
    const basket = this.pivot([-70, CEILING, BACK + 40], () => {
      this.box(this.matte('#5a3c2e', '#22140e'), [1, 50, 1], [-70, CEILING - 25, BACK + 40]);
      this.ball(leaf, [24, 16, 24], [-70, CEILING - 58, BACK + 40]);
      this.ball(leaf, [8, 26, 8], [-84, CEILING - 84, BACK + 44]);
      this.ball(leaf, [7, 20, 7], [-58, CEILING - 78, BACK + 44]);
    });
    this.swing(basket, 0.05, 1.7);

    // A side table of candles, and a pierced lantern for the evening
    this.box(wood, [58, 50, 44], [210, FLOOR + 25, BACK + 40]);
    for (const [dx, height] of [
      [-16, 14],
      [0, 22],
      [15, 10],
    ]) {
      this.box(this.matte('#fbf3e3', '#8a7a68'), [7, height, 7], [
        210 + dx,
        FLOOR + 50 + height / 2,
        BACK + 44,
      ]);
      // Each candle gutters to its own time
      this.ball(this.glow('#ffe1ad', 1.2, '#ffb45c', 12, flame(dx, 0.4)), 3.4, [
        210 + dx,
        FLOOR + 54 + height,
        BACK + 44,
      ]);
    }
    const lantern = this.pivot([-120, CEILING, -250], () => {
      this.box(this.matte('#5a3c2e', '#22140e'), [1, 60, 1], [-120, CEILING - 30, -250]);
      this.ball(this.glow('#ffeccb', 1.3, '#ffb866', 7, flame(4.4, 0.12)), [16, 22, 16], [
        -120,
        CEILING - 76,
        -250,
      ]);
    });
    this.swing(lantern, 0.04, 0.3);

    this.daylight(['#fff6e8', '#9aa8c8'], ['#e0a878', '#2a1a14'], [1.75, 0.3], [2.3, 0.08]);
    this.lamp('#ffb766', [-120, CEILING - 76, -250], 60, 5200, true, flame(4.4, 0.1));
    this.lamp('#ff9a4a', [210, FLOOR + 80, BACK + 70], 0, 2600, false, flame(1.3, 0.3));
    this.halo(['#ffeccb', '#ffb866'], [-120, CEILING - 76, -230], 190, 0.08, 0.5, flame(4.4, 0.1));
    this.halo(['#ffe1ad', '#ffb45c'], [210, FLOOR + 72, BACK + 70], 150, 0.04, 0.45, flame(1.3, 0.3));
    // Dust in the sun by day
    this.motes({
      count: 18,
      min: [-20, FLOOR + 12, BACK + 40],
      max: [190, 110, BACK + 240],
      color: ['#fff0c4', '#000000'],
      gain: [4.5, 0],
      size: [2.4, 3.6],
      rise: 1.6,
      wander: 16,
      pulse: 0.7,
      seed: 31,
    });
    // Fireflies in from the garden after dark
    this.motes({
      count: 10,
      min: [-60, FLOOR + 20, BACK + 30],
      max: [290, 90, -190],
      color: ['#000000', '#d9ff7a'],
      gain: [0, 5],
      size: [2.2, 3],
      rise: 0,
      wander: 30,
      pulse: 0.96,
      seed: 32,
    });
  }

  /**
   * A timber cabin, for the steel-string: plank walls, a stone fireplace,
   * pines and a mountain through the window.
   */
  private buildCabin() {
    this.wash.day.set('#ead3ad');
    this.wash.night.set('#1e1209');
    this.accent.set('#ff8a3c');
    // Shut against the cold: only the draught a fire pulls through a room
    this.breeze = 0.18;
    const blaze = flame(0.7, 0.34);
    this.accentWave = flame(0.7, 0.2);
    this.shell({
      wall: ['#dcb98a', '#3b2616'],
      side: ['#cfa873', '#2f1e12'],
      floor: ['#a8794c', '#22150c'],
      ceiling: ['#c9a473', '#2a1b10'],
      skirting: ['#8a5f38', '#1c110a'],
      flooring: 'boards',
    });
    // The gaps between the planks, and beams across the ceiling
    const gap = this.matte('#b58c5a', '#241609');
    for (const y of [-95, -50, -5, 40, 85, 130]) {
      this.box(gap, [760, 1.8, 1], [0, y, BACK + 0.5]);
    }
    const beam = this.matte('#7a5330', '#1c110a');
    for (const z of [-320, -210, -100]) {
      this.box(beam, [760, 16, 18], [0, CEILING - 8, z]);
    }
    this.rug(this.matte('#9c3d36', '#3a1717'), 120, 30, -230);

    // Pines and a snow-capped mountain outside
    const x = 128;
    const y = 42;
    this.window(
      x,
      y,
      150,
      122,
      this.glow('#e8f2fb', 3.1, '#16233f', 0.7),
      this.matte('#8a5f38', '#1c110a')
    );
    const peak = this.place(
      this.unitCone,
      this.glow('#fbfdff', 3.4, '#3a4a6a', 0.7),
      [62, 74, 1],
      [x + 22, y + 2, BACK + 2.5]
    );
    peak.rotation.y = Math.PI / 4;
    const pine = this.glow('#5d9a6a', 1.1, '#0d1a22', 0.5);
    for (const [dx, height] of [
      [-56, 70],
      [-30, 52],
      [50, 62],
      [64, 44],
    ]) {
      this.place(this.unitCone, pine, [15, height, 1], [
        x + dx,
        y - 61 + height / 2,
        BACK + 3.5,
      ]).rotation.y = Math.PI / 4;
    }
    this.ball(this.glow('#fff1c9', 9, '#e6edff', 5), 9, [x - 44, y + 40, BACK + 3]);
    // Snow coming down past the glass
    this.motes({
      count: 22,
      min: [x - 68, y - 56, BACK + 3.6],
      max: [x + 68, y + 56, BACK + 4.6],
      color: ['#ffffff', '#cfdcff'],
      gain: [2.6, 1.7],
      size: [2.2, 3],
      rise: -15,
      wander: 5,
      pulse: 0,
      seed: 41,
    });
    this.shafts(x, y, 150, 122, [-34, 115], [0.13, 0.03]);
    this.curtain(x - 96, y + 76, y - 96, 32, ['#b8473d', '#3a1414'], ['#9c3a32', '#2c0f0f']);
    this.curtain(x + 96, y + 76, y - 96, 32, ['#b8473d', '#3a1414'], ['#9c3a32', '#2c0f0f']);
    const patch = this.box(this.glow('#ffe2a8', 1.6, '#1b2a4a', 0.3, cloud), [120, 0.5, 150], [
      90,
      FLOOR + 0.9,
      -285,
    ]);
    patch.rotation.y = 0.25;

    // A stone fireplace, lit
    const stone = this.matte('#b9b2a6', '#2c2a27');
    const hearth = -60;
    this.box(stone, [136, 120, 34], [hearth, FLOOR + 60, BACK + 17]);
    this.box(stone, [96, 190, 26], [hearth, FLOOR + 185, BACK + 13]);
    this.box(this.matte('#7a5330', '#1c110a'), [150, 9, 42], [hearth, FLOOR + 124, BACK + 21]);
    this.box(this.matte('#2a2320', '#0c0a09'), [76, 66, 4], [hearth, FLOOR + 38, BACK + 35]);
    const fire = this.glow('#ffb04a', 2.4, '#ff9a3c', 8, blaze);
    // Each tongue of flame stands on the logs and licks upwards
    const tongues = [
      this.ball(fire, [20, 22, 4], [hearth - 8, FLOOR + 24, BACK + 38]),
      this.ball(fire, [14, 30, 4], [hearth + 12, FLOOR + 28, BACK + 38]),
      this.ball(this.glow('#fff0b0', 3, '#ffe08a', 10, flame(2.9, 0.3)), [8, 12, 4], [
        hearth + 2,
        FLOOR + 18,
        BACK + 39,
      ]),
    ];
    tongues.forEach((tongue, index) => {
      const tall = tongue.scale.y;
      const foot = tongue.position.y - tall;
      const lean = tongue.position.x;
      this.movers.push((t) => {
        const leap =
          1 +
          0.2 * Math.sin(t * 6.1 + index * 2.3) +
          0.12 * Math.sin(t * 10.7 + index * 4.1);
        tongue.scale.y = tall * leap;
        tongue.position.y = foot + tall * leap;
        tongue.position.x = lean + 1.6 * Math.sin(t * 4.3 + index * 1.9);
      });
    });
    // Sparks going up the chimney
    this.motes({
      count: 9,
      min: [hearth - 26, FLOOR + 30, BACK + 40],
      max: [hearth + 26, FLOOR + 118, BACK + 70],
      color: ['#ffb04a', '#ff8a3c'],
      gain: [3, 9],
      size: [1.8, 2.6],
      rise: 26,
      wander: 5,
      pulse: 0.6,
      seed: 42,
    });
    // A picture and a lantern on the mantel
    this.box(this.matte('#5d9a6a', '#1a3324'), [48, 34, 2], [hearth, FLOOR + 176, BACK + 27]);
    this.ball(this.glow('#ffe9c2', 1.3, '#ffbe6a', 8, flame(5.2, 0.25)), 5, [
      hearth + 52,
      FLOOR + 138,
      BACK + 24,
    ]);

    // An armchair with a plaid throw, and a stack of firewood
    const chair = this.matte('#a8553a', '#3a1c12');
    this.box(chair, [96, 44, 84], [-230, FLOOR + 22, BACK + 90]);
    this.box(chair, [96, 70, 20], [-230, FLOOR + 76, BACK + 52]);
    this.box(this.matte('#2f6b55', '#12261f'), [60, 12, 86], [-244, FLOOR + 50, BACK + 90]);
    const log = this.matte('#8a5f38', '#1c110a');
    const cut = this.matte('#e6c79a', '#4a3320');
    for (let i = 0; i < 6; i++) {
      const at: Triple = [26 + (i % 3) * 19, FLOOR + 9 + Math.floor(i / 3) * 17, BACK + 30];
      this.box(log, [17, 15, 40], at);
      this.disc(cut, 6.5, [at[0], at[1], BACK + 50.5]);
    }

    // An oil lamp on a table, and a row of bulbs along the wall
    this.box(log, [60, 54, 46], [236, FLOOR + 27, BACK + 40]);
    this.ball(this.glow('#ffe9c2', 1.4, '#ffbe6a', 10, flame(3.6, 0.22)), [7, 11, 7], [
      236,
      FLOOR + 68,
      BACK + 44,
    ]);
    const bulb = this.bulbs('#fff0c9', 1.7, '#ffc46b', 16);
    this.drape(bulb, -320, -130, 132, 20, 12);
    this.drape(bulb, 215, 320, 132, 16, 7);
    this.plant(270, -230, 90, 38);

    this.daylight(['#ffffff', '#8fa4c8'], ['#c79a66', '#2a1a0e'], [1.6, 0.24], [2.0, 0.06]);
    this.lamp('#ff8a3c', [hearth, FLOOR + 40, BACK + 80], 400, 11000, true, blaze);
    this.lamp('#ffbe6a', [236, FLOOR + 80, BACK + 70], 0, 2200, false, flame(3.6, 0.2));
    this.halo(['#ffb04a', '#ff8a3c'], [hearth, FLOOR + 34, BACK + 70], 230, 0.12, 0.6, blaze);
    this.halo(['#ffe9c2', '#ffbe6a'], [236, FLOOR + 68, BACK + 60], 130, 0.04, 0.4, flame(3.6, 0.2));
  }

  /**
   * A late-night lounge, for the jazz guitar: a velvet curtain, a neon note,
   * candlelit tables and the city through a tall window.
   */
  private buildLounge() {
    this.wash.day.set('#d3dbe6');
    this.wash.night.set('#0b0f1f');
    this.accent.set('#ff6f9a');
    const sign = neon(1);
    this.accentWave = (t) => 0.88 + 0.12 * sign(t);
    this.shell({
      wall: ['#c9d3e0', '#131b30'],
      side: ['#b7c3d3', '#0f1626'],
      floor: ['#a58463', '#1a120e'],
      ceiling: ['#e9edf2', '#0e1322'],
      skirting: ['#8a6243', '#20140d'],
      flooring: 'boards',
    });
    // Dark panelling along the foot of the wall
    this.box(this.matte('#8a6243', '#20140d'), [760, 72, 3], [0, FLOOR + 36, BACK + 1.5]);

    // A velvet curtain in deep folds, under a gilt pelmet
    const folds: [string, string][] = [
      ['#b9485a', '#5c1526'],
      ['#a23a4c', '#47101d'],
    ];
    for (let i = 0; i < 15; i++) {
      const [day, night] = folds[i % 2];
      this.box(this.matte(day, night), [22, 262, 8 + (i % 2) * 7], [
        -320 + i * 22,
        FLOOR + 131,
        BACK + 8,
      ]);
    }
    this.box(this.matte('#d9b25a', '#6b5220'), [336, 14, 14], [-166, 128, BACK + 10]);

    // A neon quaver, and a line under it
    const pink = this.glow('#ff6f9a', 1.7, '#ff4f8b', 15, sign);
    const note = new THREE.Mesh(
      this.keep(new THREE.RingGeometry(9, 13.5, 32)),
      pink
    );
    note.scale.set(1.25, 0.95, 1);
    note.position.set(52, 46, BACK + 3);
    this.room.add(note);
    this.box(pink, [4.5, 62, 2], [66, 76, BACK + 3]);
    this.box(pink, [24, 4.5, 2], [77, 100, BACK + 3]).rotation.z = -0.5;
    this.box(this.glow('#7fe6ff', 1.7, '#3fdcff', 13, neon(4.2)), [78, 4, 2], [62, 22, BACK + 3]);

    // The city at night, through a tall window
    const x = 172;
    const y = 30;
    this.window(
      x,
      y,
      84,
      176,
      this.glow('#e6f0ff', 3.0, '#16213f', 0.8),
      this.matte('#f4f1ea', '#27304a')
    );
    const lights = ['#ffd27a', '#ffffff', '#ff8a6a', '#ffd27a', '#9fd8ff', '#ffb45c'];
    for (let i = 0; i < 16; i++) {
      // Spread over the pane without needing a random number
      const dx = ((i * 37) % 70) - 35;
      const dy = ((i * 53) % 150) - 80;
      // Windows across the street: by day they are lost in the sky, so
      // only the night side glints
      const glint = twinkle(i * 1.9);
      this.box(
        this.glow('#e6f0ff', 3.0, lights[i % lights.length], 6, (t) =>
          1 + (glint(t) - 1) * this.night
        ),
        [5, 6, 1],
        [x + dx, y + dy, BACK + 3]
      );
    }
    // Something going by down in the street
    const passing = (t: number) => (t * 0.06) % 1;
    const car = this.box(
      this.glow('#e6f0ff', 3.0, '#fff2c4', 9, (t) => {
        const along = passing(t);
        return 1 + (Math.min(along, 1 - along, 0.15) / 0.15 - 1) * this.night;
      }),
      [7, 5, 1],
      [x, y - 82, BACK + 3.2]
    );
    this.movers.push((t) => {
      car.position.x = x - 36 + 72 * passing(t);
    });
    this.shafts(x, y, 84, 176, [-30, 110], [0.12, 0.03]);

    // Round tables, each with a candle, and brass pendants above them
    const cloth = this.matte('#f4efe6', '#3a3440');
    const leg = this.matte('#3a2a22', '#120c0a');
    const pendant = this.glow('#ffe9c2', 1.35, '#ffbe6a', 8, breathe(1.1));
    const tables: [number, number][] = [
      [-110, -270],
      [70, -250],
      [240, -280],
    ];
    for (const [tableX, z] of tables) {
      this.place(this.unitDrum, cloth, [36, 5, 36], [tableX, FLOOR + 72, z]);
      this.box(leg, [6, 70, 6], [tableX, FLOOR + 35, z]);
      this.ball(this.glow('#ffe1ad', 1.2, '#ffb45c', 12, flame(tableX, 0.4)), 3.6, [
        tableX,
        FLOOR + 82,
        z,
      ]);
      const hung = this.pivot([tableX, CEILING, z], () => {
        this.box(leg, [1, 80, 1], [tableX, CEILING - 40, z]);
        this.ball(pendant, [15, 10, 15], [tableX, CEILING - 84, z]);
      });
      this.swing(hung, 0.014, tableX * 0.02);
    }

    // An upright piano against the wall
    this.box(this.matte('#2a211d', '#0c0908'), [118, 104, 44], [-250, FLOOR + 52, -160]);
    this.box(this.matte('#f4f1ea', '#5a5560'), [108, 5, 12], [-250, FLOOR + 66, -134]);

    this.daylight(['#f4f7ff', '#6f7fb8'], ['#b9987a', '#1a1220'], [1.7, 0.22], [1.6, 0.05]);
    // Stage light on the curtain, and the neon's own glow
    this.lamp('#ffcf8a', [-170, 70, BACK + 110], 150, 6000, true, breathe(0.3, 0.04));
    this.lamp('#ff4f8b', [60, 60, BACK + 50], 0, 2600, false, sign);
    this.halo(['#ff6f9a', '#ff4f8b'], [62, 62, BACK + 30], 230, 0.06, 0.4, sign);
    for (const [tableX, z] of tables) {
      this.halo(['#ffe9c2', '#ffbe6a'], [tableX, CEILING - 84, z + 20], 130, 0.05, 0.4, breathe(1.1));
    }
    // Dust in the daylight; at night the haze that hangs in a stage light
    this.motes({
      count: 12,
      min: [60, FLOOR + 12, BACK + 40],
      max: [250, 110, BACK + 220],
      color: ['#f2f6ff', '#000000'],
      gain: [4, 0],
      size: [2.4, 3.4],
      rise: 1.4,
      wander: 14,
      pulse: 0.7,
      seed: 51,
    });
    this.motes({
      count: 9,
      min: [-300, FLOOR + 50, BACK + 40],
      max: [-40, 120, BACK + 170],
      color: ['#000000', '#ffcf8a'],
      gain: [0, 2.2],
      size: [7, 11],
      rise: 2.5,
      wander: 22,
      pulse: 0.35,
      seed: 52,
    });
  }

  /**
   * A rehearsal room, for the driven guitars: bare concrete, amp stacks, a
   * drum kit and neon tubes on the wall.
   */
  private buildGarage() {
    this.wash.day.set('#d6d9dc');
    this.wash.night.set('#0a0b0f');
    this.accent.set('#ff3d8a');
    const tubes = [neon(0.7), neon(2.9), neon(5.1)];
    this.accentWave = (t) => 0.88 + 0.12 * tubes[0](t);
    this.shell({
      wall: ['#cfd3d6', '#191b1f'],
      side: ['#bfc4c8', '#131518'],
      floor: ['#9b9ea1', '#101113'],
      ceiling: ['#e3e5e6', '#0d0e10'],
      skirting: ['#8f9296', '#0d0e10'],
      flooring: 'concrete',
      isRough: true,
    });
    this.rug(this.matte('#8a2f3a', '#2a0f14'), 110, 90, -290);

    // Neon tubes at angles across the wall
    const magenta = this.glow('#ff4f93', 2.1, '#ff2f7d', 17, tubes[0]);
    const cyan = this.glow('#63e6ff', 2.1, '#2fd8ff', 17, tubes[1]);
    const yellow = this.glow('#ffe45c', 2.1, '#ffd93a', 14, tubes[2]);
    this.box(magenta, [170, 5.5, 3], [-150, 88, BACK + 4]).rotation.z = 0.12;
    this.box(cyan, [120, 5.5, 3], [-40, 52, BACK + 4]).rotation.z = -0.2;
    this.box(yellow, [44, 5.5, 3], [44, 96, BACK + 4]).rotation.z = 1.1;
    this.box(yellow, [44, 5.5, 3], [56, 66, BACK + 4]).rotation.z = 1.1;
    this.box(yellow, [30, 5.5, 3], [50, 81, BACK + 4]).rotation.z = -0.25;

    // A wall of gig posters
    const posters: [string, string, number, number, number, number][] = [
      ['#ffd23f', '#5a4a16', 150, 84, 42, 56],
      ['#1b1b1b', '#050505', 200, 92, 44, 44],
      ['#e8344f', '#571420', 252, 80, 46, 62],
      ['#f4f1ea', '#4a4850', 162, 26, 50, 36],
      ['#3d6bff', '#16255a', 222, 30, 52, 44],
    ];
    for (const [day, night, x, y, width, height] of posters) {
      this.box(this.matte(day, night), [width, height, 1.5], [x, y, BACK + 1]);
    }

    // Amp stacks: a cabinet, a head on top, a pilot light
    const tolex = this.matte('#26262a', '#0c0c0e');
    const grille = this.matte('#55555c', '#17171a');
    const gold = this.matte('#d9b25a', '#6b5220');
    const pilot = this.glow('#ff5a4d', 2.2, '#ff4a3d', 13, breathe(0.9, 0.18));
    const stack = (x: number, cabs: number) => {
      for (let i = 0; i < cabs; i++) {
        const y = FLOOR + 46 + i * 92;
        this.box(tolex, [96, 90, 42], [x, y, BACK + 40]);
        this.box(grille, [84, 76, 2], [x, y, BACK + 62]);
      }
      const top = FLOOR + cabs * 92 + 16;
      this.box(tolex, [92, 30, 38], [x, top, BACK + 40]);
      this.box(gold, [78, 9, 1.5], [x, top - 4, BACK + 60]);
      this.ball(pilot, 2.3, [x + 32, top - 4, BACK + 61]);
    };
    stack(-235, 2);
    stack(-125, 1);
    stack(262, 1);

    // A drum kit: bass drum, two toms, a pair of cymbals
    const shell = this.matte('#d93a4a', '#4a1218');
    const head = this.matte('#f4f1ea', '#55535a');
    const chrome = this.matte('#c9ccd0', '#3a3c42');
    const brass = this.matte('#e5c35a', '#6b5220');
    const drum = (x: number, y: number, z: number, radius: number, depth: number) => {
      const mesh = this.place(this.unitDrum, shell, [radius, depth, radius], [x, y, z]);
      mesh.rotation.x = Math.PI / 2;
      this.disc(head, radius - 2, [x, y, z + depth / 2 + 0.5]);
    };
    drum(95, FLOOR + 36, -300, 34, 40);
    drum(70, FLOOR + 86, -300, 15, 20);
    drum(122, FLOOR + 86, -300, 17, 20);
    for (const [x, y] of [
      [22, 44],
      [170, 36],
    ]) {
      this.box(chrome, [2, y - FLOOR, 2], [x, (y + FLOOR) / 2, -300]);
      const cymbal = this.place(this.unitDrum, brass, [27, 1.2, 27], [x, y, -300]);
      cymbal.rotation.x = 0.35;
    }

    // Bare bulbs strung across the top of the wall
    const bulb = this.bulbs('#fff4d6', 1.8, '#ffd27a', 14);
    this.drape(bulb, -320, 0, 134, 16, 9);
    this.drape(bulb, 0, 320, 134, 16, 9);

    this.daylight(['#ffffff', '#8090c0'], ['#a8abae', '#141418'], [1.9, 0.2], [1.4, 0.04]);
    this.lamp('#ff2f7d', [-150, 88, BACK + 60], 0, 5200, true, tubes[0]);
    this.lamp('#2fd8ff', [-40, 52, BACK + 60], 0, 4200, false, tubes[1]);
    this.lamp('#ffd27a', [120, 130, -260], 60, 1800);
    this.halo(['#ff4f93', '#ff2f7d'], [-150, 88, BACK + 30], [330, 150], 0.05, 0.4, tubes[0]);
    this.halo(['#63e6ff', '#2fd8ff'], [-40, 52, BACK + 30], [260, 130], 0.05, 0.36, tubes[1]);
    // Dust kicked up off the concrete, lit by whichever tube it drifts past
    this.motes({
      count: 12,
      min: [-280, FLOOR + 16, BACK + 30],
      max: [20, 120, -190],
      color: ['#ffffff', '#ff6aa8'],
      gain: [3.2, 4.5],
      size: [2.4, 3.6],
      rise: 1.2,
      wander: 18,
      pulse: 0.7,
      seed: 61,
    });
    this.motes({
      count: 10,
      min: [-60, FLOOR + 16, BACK + 30],
      max: [280, 110, -190],
      color: ['#ffffff', '#5fe0ff'],
      gain: [3.2, 4],
      size: [2.4, 3.6],
      rise: 1.2,
      wander: 18,
      pulse: 0.7,
      seed: 62,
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
