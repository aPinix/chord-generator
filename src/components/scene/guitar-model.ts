import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StringState } from '@/types/chord';
import type { GuitarLook } from './guitar-looks';
import {
  BRIDGE_X,
  DOUBLE_INLAYS,
  fingerX,
  fretMid,
  fretX,
  type Neck,
  neckFor,
  SINGLE_INLAYS,
  stringZ,
} from './neck';

// The same finger colours as the rest of the app (see globals.css)
const FINGER_COLORS = ['#ef4444', '#0ea5e9', '#eab308', '#22c55e', '#f97316'];

// How far below the fretboard's playing surface each part's face sits
const BODY_TOP = -0.75;
const ACOUSTIC_TOP = -0.52;
const HEAD_TOP = -0.45;
const DOT_RADIUS = 0.345;
const DOT_HEIGHT = 0.3;
/** A finger dot stands this far above the string it holds down */
const DOT_CLEARANCE = 0.045;

/** Small seeded generator, so the wood grain is the same on every visit */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paint(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Long streaks of grain running along the wood */
function woodTexture(from: string, to: string, grain: string, seed: number) {
  return paint(1024, 128, (ctx) => {
    const random = seeded(seed);
    const base = ctx.createLinearGradient(0, 0, 1024, 0);
    base.addColorStop(0, from);
    base.addColorStop(1, to);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, 128);
    for (let i = 0; i < 260; i++) {
      const y = random() * 128;
      const drift = (random() - 0.5) * 10;
      ctx.beginPath();
      ctx.moveTo(-10, y);
      ctx.bezierCurveTo(340, y + drift, 680, y - drift, 1034, y + drift * 0.5);
      ctx.lineWidth = 0.4 + random() * 1.4;
      ctx.globalAlpha = 0.03 + random() * 0.09;
      ctx.strokeStyle = random() > 0.3 ? grain : '#ffffff';
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

/** A closed, smooth outline through `points` */
function outline(points: [number, number][], samples = 220) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    'catmullrom',
    0.5
  );
  return new THREE.Shape(
    curve.getPoints(samples).map((p) => new THREE.Vector2(p.x, p.y))
  );
}

function roundedRect(width: number, height: number, radius: number) {
  const w = width / 2;
  const h = height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w + radius, -h);
  shape.lineTo(w - radius, -h);
  shape.absarc(w - radius, -h + radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(w, h - radius);
  shape.absarc(w - radius, h - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(-w + radius, h);
  shape.absarc(-w + radius, h - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(-w, -h + radius);
  shape.absarc(-w + radius, -h + radius, radius, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/**
 * Extrudes a shape and smooths it, with its front face at `top`. Smoothing
 * matters on the glossy body, where flat facets would catch the light.
 */
function slab(
  shape: THREE.Shape,
  depth: number,
  bevel: number,
  top: number,
  smooth = true
) {
  const extruded = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bevel > 0.3 ? 6 : 3,
    curveSegments: 12,
  });
  extruded.translate(0, 0, top - depth - bevel);
  if (!smooth) return extruded;
  extruded.deleteAttribute('uv');
  extruded.deleteAttribute('normal');
  const merged = mergeVertices(extruded, 1e-4);
  merged.computeVertexNormals();
  extruded.dispose();
  return merged;
}

const BODY_OUTLINE: [number, number][] = [
  [35.0, 3.1],
  [37.2, 5.6],
  [35.6, 9.0],
  [32.8, 11.6],
  [34.6, 14.2],
  [40.0, 15.2],
  [46.5, 13.6],
  [53.0, 14.0],
  [61.0, 16.4],
  [69.5, 15.6],
  [75.5, 10.0],
  [77.6, 1.0],
  [76.0, -8.5],
  [70.5, -15.2],
  [62.0, -16.8],
  [53.5, -14.6],
  [47.0, -14.0],
  [40.5, -16.0],
  [33.5, -15.6],
  [29.4, -12.4],
  [31.2, -9.2],
  [35.4, -6.6],
  [35.0, -3.1],
];

const PICKGUARD_OUTLINE: [number, number][] = [
  [36.4, 4.6],
  [38.6, 9.4],
  [43.5, 11.6],
  [50.5, 10.8],
  [58.0, 12.6],
  [66.0, 13.4],
  [71.8, 9.6],
  [70.6, 5.4],
  [64.6, 5.9],
  [57.8, 5.6],
  [57.0, 0],
  [57.2, -5.6],
  [53.0, -8.8],
  [46.0, -9.6],
  [40.0, -11.0],
  [36.6, -7.2],
  [35.9, -3.6],
];

// Six tuners in a row along the bass edge
const INLINE_HEADSTOCK: [number, number][] = [
  [-0.4, 2.6],
  [-3.0, 2.95],
  [-8.0, 3.6],
  [-13.0, 4.25],
  [-16.6, 4.5],
  [-18.7, 3.1],
  [-18.3, 0.7],
  [-15.6, -0.5],
  [-11.0, -1.95],
  [-6.0, -3.55],
  [-3.2, -4.4],
  [-1.5, -3.7],
  [-0.4, -2.6],
];

// Three a side, on a paddle that widens away from the nut
const PADDLE_HEADSTOCK: [number, number][] = [
  [-0.4, 2.6],
  [-2.4, 3.3],
  [-9.0, 3.9],
  [-16.4, 4.5],
  [-18.4, 3.4],
  [-18.8, 0],
  [-18.4, -3.4],
  [-16.4, -4.5],
  [-9.0, -3.9],
  [-2.4, -3.3],
  [-0.4, -2.6],
];

// A classical head: near-parallel sides and a scalloped crest
const SLOTTED_HEADSTOCK: [number, number][] = [
  [-0.4, 2.6],
  [-2.2, 3.5],
  [-8.0, 3.7],
  [-15.5, 3.9],
  [-18.4, 3.3],
  [-19.6, 1.5],
  [-18.9, 0],
  [-19.6, -1.5],
  [-18.4, -3.3],
  [-15.5, -3.9],
  [-8.0, -3.7],
  [-2.2, -3.5],
  [-0.4, -2.6],
];

interface AcousticShape {
  /** Fret wire the body meets the neck at */
  joint: number;
  /** One side of the body, from the neck round to the tail */
  half: [number, number][];
  soundhole: { x: number; radius: number };
  depth: number;
}

// Small-waisted, with the neck joining at the twelfth fret
const CLASSICAL: AcousticShape = {
  joint: 12,
  half: [
    [25.3, 8.0],
    [27.6, 12.2],
    [32.6, 13.9],
    [38.6, 13.0],
    [44.4, 11.7],
    [50.0, 13.5],
    [56.4, 17.0],
    [62.4, 18.3],
    [68.2, 16.8],
    [72.2, 11.5],
    [73.8, 4.6],
  ],
  soundhole: { x: 43.6, radius: 4.25 },
  depth: 9,
};

// A dreadnought: square shoulders, a broad waist, fourteen frets clear
const DREADNOUGHT: AcousticShape = {
  joint: 14,
  half: [
    [28.5, 9.0],
    [30.4, 13.6],
    [35.4, 15.0],
    [41.4, 14.4],
    [47.0, 13.7],
    [53.0, 15.7],
    [59.6, 18.9],
    [65.6, 19.9],
    [72.0, 18.4],
    [76.4, 13.0],
    [78.0, 5.0],
  ],
  soundhole: { x: 44.4, radius: 4.6 },
  depth: 10.5,
};

/** The whole outline of an acoustic body, both sides */
function acousticOutline(shape: AcousticShape, neck: Neck, inset = 1) {
  const jointX = fretX(shape.joint);
  const shoulder = neck.halfWidthAt(jointX);
  const tail = shape.half[shape.half.length - 1][0] + 0.4;
  const side: [number, number][] = [[jointX, shoulder], ...shape.half];
  const points: [number, number][] = [
    ...side,
    [tail, 0],
    ...side.map(([x, y]): [number, number] => [x, -y]).reverse(),
  ];
  // Shrinking towards the middle leaves a rim for the binding
  const middle = (jointX + tail) / 2;
  return outline(
    points.map(([x, y]) => [middle + (x - middle) * inset, y * inset]),
    260
  );
}

/** A rounded slot, for cutting through the classical headstock */
function slotPath(fromX: number, toX: number, y: number, width: number) {
  const radius = width / 2;
  const path = new THREE.Path();
  path.moveTo(fromX - radius, y - radius);
  path.lineTo(toX + radius, y - radius);
  path.absarc(toX + radius, y, radius, -Math.PI / 2, -Math.PI * 1.5, true);
  path.lineTo(fromX - radius, y + radius);
  path.absarc(fromX - radius, y, radius, Math.PI / 2, -Math.PI / 2, true);
  return path;
}

interface StringPart {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  uniforms: {
    uAmp: { value: number };
    uFrom: { value: number };
    uTime: { value: number };
    uFreq: { value: number };
  };
  /** How solid the string looks when it is not muted */
  opacity: number;
  /** Clear nylon only: the line of light along the string */
  glint: THREE.MeshBasicMaterial | null;
  /** A twelve-string only: the second string of the pair */
  partner: THREE.MeshStandardMaterial | null;
  /** When the current vibration started, in seconds; null when at rest */
  pluckedAt: number | null;
  muted: boolean;
}

interface DotPart {
  group: THREE.Group;
  puck: THREE.Mesh;
  label: THREE.Mesh;
  /** A dashed circle round the dot while a suggestion is being tried on */
  ring: THREE.Mesh;
  fret: number;
  finger: number;
  shown: boolean;
  /** When the dot started appearing or leaving, in seconds */
  changedAt: number;
}

const POP_SECONDS = 0.2;
/** The dashed ring stands this far out from the dot, and turns this fast */
const RING_RADIUS = DOT_RADIUS + 0.17;
const RING_TURN = 0.5;
const LEAVE_SECONDS = 0.1;
const RING_SECONDS = 1.1;

/**
 * A guitar: neck, body, strings, and the finger dots on the fretboard.
 *
 * The neck comes from neck.ts, which the buttons laid over the fretboard
 * read as well, so they fit whatever is built here. The headstock, body,
 * woods and strings are what make it a classical, a steel-string, a
 * twelve-string, an electric or a bass.
 */
export class GuitarModel {
  readonly group = new THREE.Group();

  private readonly look: GuitarLook;
  private readonly neck: Neck;
  private readonly strings: StringPart[] = [];
  private readonly dots: DotPart[] = [];
  /** The tuning posts standing on the face of the head, washers included */
  readonly posts: { x: number; y: number; radius: number }[] = [];
  private readonly dotMaterials: THREE.MeshPhysicalMaterial[];
  private readonly labelMaterials: (THREE.MeshBasicMaterial | null)[];
  private readonly disposables: { dispose: () => void }[] = [];
  private reducedMotion: boolean;

  constructor(look: GuitarLook, fontFamily: string, reducedMotion: boolean) {
    this.look = look;
    this.neck = neckFor(look);
    this.reducedMotion = reducedMotion;
    const neck = this.neck;
    const isElectric = look.kind === 'electric' || look.kind === 'bass';

    // Maple on the electric, mahogany on the acoustics
    const neckWood = this.keep(
      new THREE.MeshPhysicalMaterial({
        color: isElectric ? '#dcb682' : '#8b5636',
        roughness: 0.5,
        clearcoat: 0.5,
        clearcoatRoughness: 0.3,
      })
    );
    const metal = this.keep(
      new THREE.MeshStandardMaterial({
        color: '#b4b5ae',
        metalness: 1,
        roughness: 0.3,
      })
    );
    const bone = this.keep(
      new THREE.MeshStandardMaterial({ color: '#f3eddd', roughness: 0.5 })
    );

    this.buildNeck(neckWood, metal, bone);
    const anchors =
      look.kind === 'classical'
        ? this.buildSlottedHeadstock(neckWood, metal, bone)
        : isElectric
          ? this.buildInlineHeadstock(neckWood, metal)
          : this.buildPaddleHeadstock(metal);
    if (look.kind === 'classical') this.buildAcousticBody(CLASSICAL, bone);
    else if (isElectric) this.buildElectricBody(metal);
    else this.buildAcousticBody(DREADNOUGHT, bone);
    this.buildStrings(anchors);

    // Finger dots: one per string, moved to wherever that string is fretted
    const puckGeometry = this.keep(
      new THREE.LatheGeometry(
        // Profile from the foot up to the centre of the top, so it faces out
        [
          [DOT_RADIUS - 0.015, 0],
          [DOT_RADIUS, 0.03],
          [DOT_RADIUS, DOT_HEIGHT - 0.1],
          [DOT_RADIUS - 0.01, DOT_HEIGHT - 0.05],
          [DOT_RADIUS - 0.045, DOT_HEIGHT - 0.015],
          [DOT_RADIUS - 0.1, DOT_HEIGHT],
          [0, DOT_HEIGHT],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        40
      )
    );
    puckGeometry.rotateX(Math.PI / 2);

    this.dotMaterials = FINGER_COLORS.map((color) =>
      this.keep(
        new THREE.MeshPhysicalMaterial({
          color,
          roughness: 0.38,
          clearcoat: 0.7,
          clearcoatRoughness: 0.25,
          transparent: true,
        })
      )
    );
    this.labelMaterials = FINGER_COLORS.map((_, finger) =>
      finger === 0
        ? null
        : this.keep(
            new THREE.MeshBasicMaterial({
              map: this.keep(numberTexture(finger, fontFamily)),
              transparent: true,
              depthWrite: false,
              toneMapped: false,
            })
          )
    );

    const labelGeometry = this.keep(
      new THREE.CircleGeometry(DOT_RADIUS - 0.03, 32)
    );
    const shadowGeometry = this.keep(new THREE.PlaneGeometry(1.05, 1.05));
    const shadowMaterial = this.keep(
      new THREE.MeshBasicMaterial({
        map: this.keep(shadowTexture()),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      })
    );

    const ringGeometry = this.keep(
      new THREE.PlaneGeometry(RING_RADIUS * 2.2, RING_RADIUS * 2.2)
    );
    const ringMaterial = this.keep(
      new THREE.MeshBasicMaterial({
        map: this.keep(ringTexture()),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      })
    );

    for (let index = 0; index < neck.strings; index++) {
      const group = new THREE.Group();
      group.visible = false;
      const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
      shadow.position.set(0.04, -0.07, 0.03);
      shadow.renderOrder = 1;
      const puck = new THREE.Mesh(puckGeometry, this.dotMaterials[0]);
      puck.renderOrder = 3;
      const label = new THREE.Mesh(labelGeometry, undefined);
      label.position.z = DOT_HEIGHT + 0.012;
      label.renderOrder = 4;
      label.visible = false;
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.renderOrder = 4;
      ring.visible = false;
      group.add(shadow, puck, label, ring);
      this.group.add(group);
      this.dots.push({
        group,
        puck,
        label,
        ring,
        fret: 0,
        finger: 0,
        shown: false,
        changedAt: 0,
      });
    }
  }

  private keep<T extends { dispose: () => void }>(item: T) {
    this.disposables.push(item);
    return item;
  }

  private add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    parent: THREE.Object3D = this.group
  ) {
    const mesh = new THREE.Mesh(this.keep(geometry), material);
    parent.add(mesh);
    return mesh;
  }

  /** A flat detail laid on a surface without flickering against it */
  private decal(color: string, roughness = 0.5) {
    return this.keep(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
  }

  private buildNeck(
    neckWood: THREE.Material,
    metal: THREE.Material,
    bone: THREE.Material
  ) {
    const neck = this.neck;
    const { kind } = this.look;

    // Fretboard: a slab that widens towards the body
    const board = new THREE.Shape();
    const endHalf = neck.halfWidthAt(neck.end);
    const corner = 0.5;
    board.moveTo(0, -neck.halfWidthAt(0));
    board.lineTo(neck.end - corner, -endHalf);
    board.quadraticCurveTo(neck.end, -endHalf, neck.end, -endHalf + corner);
    board.lineTo(neck.end, endHalf - corner);
    board.quadraticCurveTo(neck.end, endHalf, neck.end - corner, endHalf);
    board.lineTo(0, neck.halfWidthAt(0));
    board.closePath();

    // Ebony on the classical, rosewood on the others
    const boardWood = this.keep(
      kind === 'classical'
        ? woodTexture('#2c1d17', '#1c120e', '#0a0605', 7)
        : woodTexture('#4f3023', '#2e1a12', '#160b07', 7)
    );
    // Extruded faces take their UVs from the shape's own coordinates
    boardWood.repeat.set(1 / neck.end, 1 / (endHalf * 2));
    boardWood.offset.set(0, 0.5);
    this.add(
      slab(board, 0.5, 0.04, 0, false),
      this.keep(
        new THREE.MeshStandardMaterial({ map: boardWood, roughness: 0.72 })
      )
    );

    // Back of the neck: half a tapered cylinder under the board. It stops
    // where the body takes over: sooner on an acoustic.
    const neckFrom = -0.5;
    const neckTo =
      kind === 'classical'
        ? fretX(CLASSICAL.joint) + 0.6
        : kind === 'steel' || kind === 'twelve'
          ? fretX(DREADNOUGHT.joint) + 0.6
          : 36;
    const back = new THREE.CylinderGeometry(
      neck.halfWidthAt(neckTo),
      neck.halfWidthAt(neckFrom),
      neckTo - neckFrom,
      28,
      1,
      false,
      Math.PI / 2,
      Math.PI
    );
    back.rotateZ(-Math.PI / 2);
    back.scale(1, 1, 0.62);
    back.translate((neckFrom + neckTo) / 2, 0, -0.5);
    this.add(back, neckWood);

    // Fret wires share one geometry, stretched to the width at each fret
    const wire = this.keep(
      new THREE.CylinderGeometry(
        0.1,
        0.1,
        1,
        10,
        1,
        false,
        -Math.PI / 2,
        Math.PI
      )
    );
    const wires = new THREE.InstancedMesh(wire, metal, neck.frets);
    const matrix = new THREE.Matrix4();
    for (let fret = 1; fret <= neck.frets; fret++) {
      const x = fretX(fret);
      matrix.makeScale(1, neck.halfWidthAt(x) * 2 - 0.02, 0.85);
      matrix.setPosition(x, 0, 0);
      wires.setMatrixAt(fret - 1, matrix);
    }
    this.group.add(wires);

    // A sliver of shade beside each wire and under each string. There are no
    // real shadows in the scene; these are enough to lift both off the wood.
    const shade = this.keep(
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const faintShade = this.keep(shade.clone());
    faintShade.opacity = 0.12;
    const strip = this.keep(new THREE.PlaneGeometry(1, 1));
    const wireShade = new THREE.InstancedMesh(strip, shade, neck.frets);
    for (let fret = 1; fret <= neck.frets; fret++) {
      const x = fretX(fret);
      matrix.makeScale(0.14, neck.halfWidthAt(x) * 2 - 0.04, 1);
      matrix.setPosition(x + 0.13, 0, 0.012);
      wireShade.setMatrixAt(fret - 1, matrix);
    }
    this.group.add(wireShade);
    for (let index = 0; index < neck.strings; index++) {
      // A clear nylon string lets most of the light through
      const isClear = kind === 'classical' && index < neck.woundFrom;
      // One strip for a string; one each for a string and its partner
      const lines: [number, number, number][] = neck.pair
        ? [
            [
              neck.pair.offsetAt(0),
              neck.pair.offsetAt(neck.end),
              neck.radii[index],
            ],
            [
              -neck.pair.offsetAt(0),
              -neck.pair.offsetAt(neck.end),
              neck.pair.radii[index],
            ],
          ]
        : [[0, 0, neck.radii[index]]];
      for (const [atNut, atEnd, radius] of lines) {
        const from = new THREE.Vector2(
          0.05,
          neck.stringY(index, 0) + atNut - 0.07
        );
        const to = new THREE.Vector2(
          neck.end - 0.1,
          neck.stringY(index, neck.end) + atEnd - 0.11
        );
        const stringShade = new THREE.Mesh(strip, isClear ? faintShade : shade);
        stringShade.position.set(
          (from.x + to.x) / 2,
          (from.y + to.y) / 2,
          0.016
        );
        stringShade.rotation.z = Math.atan2(to.y - from.y, to.x - from.x);
        stringShade.scale.set(from.distanceTo(to), radius * 2.6, 1);
        this.group.add(stringShade);
      }
    }

    const nut = new THREE.BoxGeometry(0.5, neck.halfWidthAt(0) * 2, 0.78);
    nut.translate(-0.25, 0, -0.15);
    this.add(nut, bone);

    // Pearl dots mark the frets, on every guitar: a classical is usually
    // left plain, but the dots are how you find your place
    const pearl = this.keep(
      new THREE.MeshPhysicalMaterial({
        color: '#efe8d6',
        roughness: 0.3,
        iridescence: 0.5,
        iridescenceIOR: 1.6,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const inlay = this.keep(new THREE.CircleGeometry(0.29, 28));
    const placeInlay = (fret: number, y: number) => {
      const mesh = new THREE.Mesh(inlay, pearl);
      mesh.position.set(fretMid(fret), y, 0.022);
      this.group.add(mesh);
    };
    for (const fret of SINGLE_INLAYS) {
      if (fret <= neck.frets) placeInlay(fret, 0);
    }
    for (const fret of DOUBLE_INLAYS) {
      const pitch = neck.pitchAt(fretMid(fret));
      placeInlay(fret, pitch);
      placeInlay(fret, -pitch);
    }
  }

  /** A tuning post standing on the face of a headstock. A bass's are fat. */
  private addPost(metal: THREE.Material, x: number, y: number, size = 1) {
    const post = this.keep(
      new THREE.CylinderGeometry(0.28 * size, 0.3 * size, 0.85, 16)
    );
    post.rotateX(Math.PI / 2);
    const washer = this.keep(
      new THREE.CylinderGeometry(0.5 * size, 0.5 * size, 0.07, 20)
    );
    washer.rotateX(Math.PI / 2);
    const postMesh = new THREE.Mesh(post, metal);
    postMesh.position.set(x, y, HEAD_TOP + 0.42);
    const washerMesh = new THREE.Mesh(washer, metal);
    washerMesh.position.set(x, y, HEAD_TOP + 0.04);
    this.group.add(postMesh, washerMesh);
    this.posts.push({ x, y, radius: 0.5 * size });
  }

  /** A tuner key on its shaft, sticking out from `(x, y)` along `outward` */
  private addKey(
    material: THREE.Material,
    metal: THREE.Material,
    x: number,
    y: number,
    outward: THREE.Vector2,
    reach: number,
    size = 1
  ) {
    const turn = Math.atan2(outward.y, outward.x) + Math.PI / 2;
    const key = new THREE.Mesh(
      this.keep(new THREE.SphereGeometry(1, 20, 14)),
      material
    );
    key.scale.set(0.55 * size, 0.85 * size, 0.3);
    key.position.set(
      x + outward.x * reach,
      y + outward.y * reach,
      HEAD_TOP - 0.7
    );
    key.rotation.z = turn;
    const shaft = new THREE.Mesh(
      this.keep(new THREE.CylinderGeometry(0.12, 0.12, 1, 8)),
      metal
    );
    shaft.scale.y = reach - 0.9;
    shaft.position.set(
      x + (outward.x * reach) / 2,
      y + (outward.y * reach) / 2,
      HEAD_TOP - 0.7
    );
    shaft.rotation.z = turn;
    this.group.add(key, shaft);
  }

  /**
   * Each headstock returns where its strings end, high string first, so the
   * strings can be run from the nut to their tuners.
   */
  private buildInlineHeadstock(wood: THREE.Material, metal: THREE.Material) {
    const neck = this.neck;
    const isBass = this.look.kind === 'bass';
    // A bass wears the same head grown large: it meets a narrower neck at
    // the nut and flares out from there to carry its big tuners
    const meets = neck.halfWidthAt(0) / 2.575;
    const warp = ([x, y]: [number, number]): [number, number] =>
      isBass
        ? [
            x * 1.14,
            y * meets * (1 + 0.62 * Math.min(Math.max((-x - 0.4) / 5, 0), 1)),
          ]
        : [x, y];
    this.add(
      slab(outline(INLINE_HEADSTOCK.map(warp), 120), 1.1, 0.14, HEAD_TOP),
      wood
    );

    // The keys stick out past the bass edge, square to the row of posts
    const outward = new THREE.Vector2(-0.314, -0.95);
    const size = isBass ? 1.75 : 1;
    const last = neck.strings - 1;
    return Array.from({ length: neck.strings }, (_, index) => {
      // Low string nearest the nut; the row always runs the same length
      const along = (last - index) / last;
      const [x, y] = warp([-3.4 - 11.25 * along, -2.45 + 3.8 * along]);
      this.addPost(metal, x, y, size);
      this.addKey(metal, metal, x, y, outward, isBass ? 3.5 : 2.75, size);
      return new THREE.Vector3(x, y, HEAD_TOP + 0.5);
    });
  }

  private buildPaddleHeadstock(metal: THREE.Material) {
    const neck = this.neck;
    // A dark face, as on most steel-string guitars
    const veneer = this.keep(
      new THREE.MeshPhysicalMaterial({
        color: '#2a1a13',
        roughness: 0.35,
        clearcoat: 0.8,
        clearcoatRoughness: 0.15,
      })
    );
    // Twelve tuners want a longer head, and the wider neck a wider one
    const isPaired = neck.pair !== null;
    const stretch = isPaired ? 1.26 : 1;
    const broaden = neck.halfWidthAt(0) / 2.575;
    this.add(
      slab(
        outline(
          PADDLE_HEADSTOCK.map(([x, y]): [number, number] => [
            x * stretch,
            y * broaden,
          ]),
          120
        ),
        1.1,
        0.14,
        HEAD_TOP
      ),
      veneer
    );

    // Half the strings a side: the outer ones take the posts nearest the
    // nut. A pair takes two posts, one behind the other.
    const half = neck.strings / 2;
    const perString = isPaired ? 2 : 1;
    const posts = half * perString;
    const anchors: THREE.Vector3[] = [];
    for (let index = 0; index < neck.strings; index++) {
      const isTreble = index < half;
      const step = isTreble ? index : neck.strings - 1 - index;
      const side = isTreble ? 1 : -1;
      for (let which = 0; which < perString; which++) {
        const slot = step * perString + which;
        const along = slot / (posts - 1);
        const x = -4.6 * stretch - 9.2 * stretch * along;
        const y = side * (2.45 + 0.9 * along) * broaden;
        this.addPost(metal, x, y, isPaired ? 0.85 : 1);
        this.addKey(
          metal,
          metal,
          x,
          y,
          new THREE.Vector2(0, side),
          2.6,
          isPaired ? 0.8 : 1
        );
        anchors.push(new THREE.Vector3(x, y, HEAD_TOP + 0.5));
      }
    }
    return anchors;
  }

  private buildSlottedHeadstock(
    wood: THREE.Material,
    metal: THREE.Material,
    bone: THREE.Material
  ) {
    const neck = this.neck;
    // Two slots cut through the head, with the strings wound on rollers
    const slotFrom = -4.4;
    const slotTo = -15.4;
    const slotY = 1.72;
    const slotWidth = 1.3;
    const head = outline(SLOTTED_HEADSTOCK, 140);
    head.holes.push(
      slotPath(slotTo, slotFrom, slotY, slotWidth),
      slotPath(slotTo, slotFrom, -slotY, slotWidth)
    );
    this.add(slab(head, 1.5, 0.12, HEAD_TOP), wood);

    const roller = this.keep(
      new THREE.CylinderGeometry(0.3, 0.3, slotWidth + 0.3, 14)
    );
    return Array.from({ length: neck.strings }, (_, index) => {
      const isTreble = index < 3;
      const step = isTreble ? index : neck.strings - 1 - index;
      const side = isTreble ? 1 : -1;
      const x = -5.6 - 4.1 * step;
      const rollerMesh = new THREE.Mesh(roller, bone);
      rollerMesh.position.set(x, side * slotY, HEAD_TOP - 0.55);
      this.group.add(rollerMesh);
      // Pearly buttons out to the side, on the gear behind the head
      this.addKey(bone, metal, x, side * 3.4, new THREE.Vector2(0, side), 2.3);
      return new THREE.Vector3(
        x,
        side * (slotY - 0.3 + 0.3 * step),
        HEAD_TOP - 0.25
      );
    });
  }

  private buildElectricBody(metal: THREE.Material) {
    const neck = this.neck;
    const lacquer = this.keep(
      new THREE.MeshPhysicalMaterial({
        color: this.look.body ?? '#e8344f',
        roughness: 0.32,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      })
    );
    this.add(slab(outline(BODY_OUTLINE), 3.3, 0.6, BODY_TOP), lacquer);

    const guard = this.keep(
      new THREE.MeshPhysicalMaterial({
        color: this.look.guard ?? '#f5f1e6',
        roughness: 0.35,
        clearcoat: 0.4,
      })
    );
    const plastic = this.keep(
      new THREE.MeshPhysicalMaterial({
        color: '#f5f1e6',
        roughness: 0.35,
        clearcoat: 0.4,
      })
    );
    this.add(
      slab(outline(PICKGUARD_OUTLINE, 160), 0.06, 0.03, BODY_TOP + 0.1),
      guard
    );

    const isBass = this.look.kind === 'bass';
    const pole = this.keep(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12));
    pole.rotateX(Math.PI / 2);
    if (isBass) {
      // One pickup split in two: the half under the low strings sits nearer
      // the neck, the half under the high strings nearer the bridge
      const lows = Math.ceil(neck.strings / 2);
      const halves: [number, number, number][] = [
        [45.6, neck.strings - lows, neck.strings - 1],
        [48.0, 0, neck.strings - lows - 1],
      ];
      const dark = this.keep(
        new THREE.MeshPhysicalMaterial({
          color: '#17171a',
          roughness: 0.4,
          clearcoat: 0.3,
        })
      );
      for (const [x, from, to] of halves) {
        const top = neck.stringY(from, x);
        const foot = neck.stringY(to, x);
        const pickup = new THREE.Group();
        pickup.position.set(x, (top + foot) / 2, BODY_TOP + 0.6);
        pickup.add(
          new THREE.Mesh(
            this.keep(
              slab(roundedRect(2.1, top - foot + 1.7, 0.5), 0.34, 0.1, 0)
            ),
            dark
          )
        );
        for (let index = from; index <= to; index++) {
          for (const dx of [-0.42, 0.42]) {
            const poleMesh = new THREE.Mesh(pole, metal);
            poleMesh.position.set(
              dx,
              neck.stringY(index, x) - (top + foot) / 2,
              0.02
            );
            pickup.add(poleMesh);
          }
        }
        this.group.add(pickup);
      }
    } else {
      const cover = this.keep(slab(roundedRect(1.5, 7.9, 0.74), 0.34, 0.1, 0));
      const pickups: [number, number][] = [
        [42.3, 0],
        [48.1, 0],
        [54.2, -0.16],
      ];
      for (const [x, turn] of pickups) {
        const pickup = new THREE.Group();
        pickup.position.set(x, 0, BODY_TOP + 0.6);
        pickup.rotation.z = turn;
        pickup.add(new THREE.Mesh(cover, plastic));
        for (let index = 0; index < neck.strings; index++) {
          const poleMesh = new THREE.Mesh(pole, metal);
          poleMesh.position.set(0, neck.stringY(index, x), 0.02);
          pickup.add(poleMesh);
        }
        this.group.add(pickup);
      }
    }

    // Bridge plate and one saddle per string: on a bass, a broad plate and
    // saddles like barrels
    const across = neck.halfWidthAt(BRIDGE_X) * 2;
    const plate = slab(
      roundedRect(isBass ? 5.6 : 4.6, isBass ? across + 1.6 : 8.4, 0.3),
      0.2,
      0.05,
      BODY_TOP + 0.3
    );
    plate.translate(BRIDGE_X + (isBass ? 1.5 : 1.1), 0, 0);
    this.add(plate, metal);
    const saddle = this.keep(
      isBass
        ? new THREE.BoxGeometry(2.1, 1.05, 0.9)
        : new THREE.BoxGeometry(1.5, 0.8, 0.8)
    );
    for (let index = 0; index < neck.strings; index++) {
      const saddleMesh = new THREE.Mesh(saddle, metal);
      saddleMesh.position.set(
        BRIDGE_X + (isBass ? 0.7 : 0.4),
        neck.stringY(index, BRIDGE_X),
        stringZ(BRIDGE_X) - (isBass ? 0.5 : 0.42)
      );
      this.group.add(saddleMesh);
    }

    const knob = this.keep(new THREE.CylinderGeometry(0.78, 0.98, 0.95, 28));
    knob.rotateX(Math.PI / 2);
    // Volume and tone on a bass; a third knob on a guitar
    const knobs: [number, number][] = [
      [64.2, 9.5],
      [68.3, 10.9],
      [71.0, 7.4],
    ];
    for (const [x, y] of isBass ? knobs.slice(0, 2) : knobs) {
      const knobMesh = new THREE.Mesh(knob, isBass ? metal : plastic);
      knobMesh.position.set(x, y, BODY_TOP + 0.6);
      this.group.add(knobMesh);
    }
  }

  /** A hollow body with a soundhole: the classical and the dreadnought */
  private buildAcousticBody(shape: AcousticShape, bone: THREE.Material) {
    const neck = this.neck;
    const isClassical = this.look.kind === 'classical';
    const jointX = fretX(shape.joint);
    const tail = shape.half[shape.half.length - 1][0] + 0.4;
    const width = Math.max(...shape.half.map(([, y]) => y)) * 2;

    // Back and sides in a dark wood, lacquered
    const sides = this.keep(
      new THREE.MeshPhysicalMaterial({
        color: isClassical ? '#5a3324' : '#6b3a22',
        roughness: 0.4,
        clearcoat: 0.8,
        clearcoatRoughness: 0.15,
      })
    );
    this.add(
      slab(acousticOutline(shape, neck), shape.depth, 0.35, ACOUSTIC_TOP - 0.1),
      sides
    );

    // A pale binding round the edge, then the soundboard just inside it
    this.add(
      slab(acousticOutline(shape, neck), 0.06, 0, ACOUSTIC_TOP - 0.03),
      this.keep(
        new THREE.MeshStandardMaterial({
          color: isClassical ? '#3a2218' : '#f1e9d6',
          roughness: 0.5,
        })
      )
    );
    // Cedar on the classical, a paler spruce on the steel-string
    const grain = this.keep(
      isClassical
        ? woodTexture('#d9a269', '#cf9459', '#8a5a2c', 21)
        : woodTexture('#efd29a', '#e8c588', '#b98f4c', 22)
    );
    grain.repeat.set(1 / (tail - jointX), 1 / width);
    grain.offset.set(-jointX / (tail - jointX), 0.5);
    this.add(
      slab(acousticOutline(shape, neck, 0.977), 0.05, 0, ACOUSTIC_TOP, false),
      this.keep(
        new THREE.MeshPhysicalMaterial({
          map: grain,
          roughness: 0.45,
          clearcoat: 0.45,
          clearcoatRoughness: 0.3,
        })
      )
    );

    // The soundhole and the rings around it
    const { x: holeX, radius } = shape.soundhole;
    const face = ACOUSTIC_TOP + 0.02;
    const hole = this.add(
      new THREE.CircleGeometry(radius, 56),
      this.keep(
        new THREE.MeshBasicMaterial({
          color: '#0d0806',
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      )
    );
    hole.position.set(holeX, 0, face);
    // `layer` lifts a ring clear of one it lies on. Two rings at the same
    // height fight over which is in front, and break up into dashes.
    const ring = (from: number, to: number, color: string, layer = 0) => {
      const mesh = this.add(
        new THREE.RingGeometry(radius + from, radius + to, 64),
        this.decal(color)
      );
      mesh.position.set(holeX, 0, face + layer * 0.012);
      mesh.renderOrder = layer;
    };
    if (isClassical) {
      // A broad mosaic rosette, in the Spanish way: a red band between two
      // dark lines, with a pale line inlaid along its middle
      ring(0.25, 0.5, '#2a1a12');
      ring(0.5, 1.45, '#9a3f2c');
      ring(0.85, 1.1, '#e9d9b0', 1);
      ring(1.45, 1.7, '#2a1a12');
    } else {
      ring(0.4, 0.52, '#1c1410');
      ring(0.7, 1.0, '#1c1410');
      ring(1.18, 1.3, '#1c1410');
    }

    const bridgeWood = this.keep(
      new THREE.MeshStandardMaterial({ color: '#24160f', roughness: 0.55 })
    );
    const saddleTop = stringZ(BRIDGE_X) - 0.02;
    if (isClassical) {
      // A long flat bridge with a tie block behind the saddle
      const base = new THREE.BoxGeometry(3.1, 18.6, 0.6);
      base.translate(BRIDGE_X + 0.9, 0, ACOUSTIC_TOP + 0.3);
      this.add(base, bridgeWood);
      const block = new THREE.BoxGeometry(1.2, 8.8, 0.34);
      block.translate(BRIDGE_X + 1.75, 0, ACOUSTIC_TOP + 0.77);
      this.add(block, bridgeWood);
      const saddle = new THREE.BoxGeometry(0.28, 8.4, 0.5);
      saddle.translate(BRIDGE_X, 0, saddleTop - 0.25);
      this.add(saddle, bone);
    } else {
      // A belly bridge, a slanted saddle, and a pin for each string
      const base = slab(
        roundedRect(neck.pair ? 4.2 : 3.6, 15.2, 1.3),
        0.5,
        0.08,
        0
      );
      base.translate(
        BRIDGE_X + (neck.pair ? 1.1 : 0.9),
        0,
        ACOUSTIC_TOP + 0.66
      );
      this.add(base, bridgeWood);
      const saddle = new THREE.BoxGeometry(0.28, 8.2, 0.5);
      saddle.rotateZ(0.05);
      saddle.translate(BRIDGE_X, 0, saddleTop - 0.25);
      this.add(saddle, bone);
      const pin = this.keep(new THREE.SphereGeometry(0.27, 14, 10));
      for (let index = 0; index < neck.strings; index++) {
        // A pin for each string: in two rows where the strings come in pairs
        const rows: [number, number][] = neck.pair
          ? [
              [1.5, neck.pair.offsetAt(BRIDGE_X) + 0.14],
              [2.15, -neck.pair.offsetAt(BRIDGE_X) - 0.14],
            ]
          : [[1.75, 0]];
        for (const [back, aside] of rows) {
          const pinMesh = new THREE.Mesh(pin, bone);
          pinMesh.position.set(
            BRIDGE_X + back,
            neck.stringY(index, BRIDGE_X) * 0.94 + aside,
            ACOUSTIC_TOP + 0.72
          );
          this.group.add(pinMesh);
        }
      }

      // A tortoiseshell teardrop on the treble side of the soundhole
      const guard = new THREE.Shape();
      const hug = radius + 1.45;
      guard.moveTo(holeX + hug * Math.cos(2.75), hug * Math.sin(2.75));
      guard.absarc(holeX, 0, hug, 2.75, 0.5, true);
      guard.quadraticCurveTo(holeX + 9.4, 4.4, holeX + 8.6, 7.6);
      guard.quadraticCurveTo(holeX + 6.8, 12.4, holeX - 0.6, 11.9);
      guard.quadraticCurveTo(holeX - 6.4, 10.6, holeX - 5.8, 5.0);
      guard.closePath();
      const guardMesh = this.add(
        new THREE.ShapeGeometry(guard, 24),
        this.keep(
          new THREE.MeshPhysicalMaterial({
            color: '#3a1a10',
            roughness: 0.25,
            clearcoat: 1,
            clearcoatRoughness: 0.1,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          })
        )
      );
      guardMesh.position.z = ACOUSTIC_TOP + 0.03;
    }
  }

  private buildStrings(anchors: THREE.Vector3[]) {
    const neck = this.neck;
    const { kind } = this.look;

    // One unit long along x, so the shader can tell how far along it is
    const lengthwise = (radius: number, segments: number) => {
      const geometry = new THREE.CylinderGeometry(
        radius,
        radius,
        1,
        6,
        segments,
        true
      );
      geometry.rotateZ(-Math.PI / 2);
      geometry.translate(0.5, 0, 0);
      return this.keep(geometry);
    };
    const along = new THREE.Vector3(1, 0, 0);
    const span = (mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
      const direction = to.clone().sub(from);
      mesh.position.copy(from);
      mesh.scale.x = direction.length();
      mesh.quaternion.setFromUnitVectors(along, direction.normalize());
    };

    // What each string is made of. A steel-string set winds the G as well.
    const isSteel = kind === 'steel' || kind === 'twelve';
    const woundFrom = isSteel ? 2 : neck.woundFrom;
    const isNylon = kind === 'classical';
    const plain = isNylon
      ? // Clear nylon: you see the fretboard through it, and it shows up
        // mostly as the light it catches
        { color: '#fffdf6', metalness: 0, roughness: 0.1, opacity: 0.34 }
      : { color: '#eceee9', metalness: 1, roughness: 0.22, opacity: 1 };
    const wound = isNylon
      ? // Silver wire wound on a nylon core
        { color: '#d2d5d8', metalness: 1, roughness: 0.4, opacity: 1 }
      : isSteel
        ? { color: '#c98f4c', metalness: 1, roughness: 0.42, opacity: 1 }
        : { color: '#bdb8a8', metalness: 1, roughness: 0.4, opacity: 1 };
    // Nylon trebles are far fatter than steel ones
    const fatten = isNylon ? [1.6, 1.55, 1.5, 0.95, 0.95, 0.95] : null;

    for (let index = 0; index < neck.strings; index++) {
      const isWound = index >= woundFrom;
      const { opacity, ...surface } = isWound ? wound : plain;
      const isClear = isNylon && !isWound;
      const uniforms = {
        uAmp: { value: 0 },
        uFrom: { value: 0 },
        uTime: { value: 0 },
        // Lower strings swing more slowly, and a bass's slower still
        uFreq: {
          value: kind === 'bass' ? 76 - index * 9 : 118 - index * 9,
        },
      };
      // Every part of a string swings together, between finger and bridge
      const swing = <T extends THREE.Material>(material: T, key: string) => {
        material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, uniforms);
          shader.vertexShader = `
            uniform float uAmp;
            uniform float uFrom;
            uniform float uTime;
            uniform float uFreq;
            ${shader.vertexShader}
          `.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float along = clamp((position.x - uFrom) / (1.0 - uFrom), 0.0, 1.0);
            transformed.y += uAmp * sin(3.14159265 * along) * sin(uTime * uFreq);`
          );
        };
        material.customProgramCacheKey = () => key;
        return this.keep(material);
      };

      const material = swing(
        new THREE.MeshStandardMaterial({
          ...surface,
          opacity,
          // Solid strings are drawn as solid things; only clear nylon and
          // muted strings need blending
          transparent: opacity < 1,
          // A clear string must not hide the frets and dots behind it
          depthWrite: !isClear,
        }),
        'vibrating-string'
      );

      const radius = neck.radii[index] * (fatten ? fatten[index] : 1);
      // In a pair the main string sits to the treble side of the course and
      // its partner to the bass side, where a downstroke meets it first
      const apartAtNut = neck.pair ? neck.pair.offsetAt(0) : 0;
      const apartAtBridge = neck.pair ? neck.pair.offsetAt(BRIDGE_X) : 0;
      const nut = new THREE.Vector3(
        0,
        neck.stringY(index, 0) + apartAtNut,
        stringZ(0)
      );
      const bridge = new THREE.Vector3(
        BRIDGE_X,
        neck.stringY(index, BRIDGE_X) + apartAtBridge,
        stringZ(BRIDGE_X)
      );
      const mesh = new THREE.Mesh(lengthwise(radius, 48), material);
      span(mesh, nut, bridge);
      this.group.add(mesh);

      // The partner: always a plain string, thin where it is an octave up
      let partner: THREE.MeshStandardMaterial | null = null;
      if (neck.pair) {
        partner = swing(
          new THREE.MeshStandardMaterial({
            color: plain.color,
            metalness: plain.metalness,
            roughness: plain.roughness,
          }),
          'vibrating-string'
        );
        const thin = neck.pair.radii[index];
        const partnerNut = nut.clone();
        partnerNut.y -= apartAtNut * 2;
        const partnerBridge = bridge.clone();
        partnerBridge.y -= apartAtBridge * 2;
        const second = new THREE.Mesh(lengthwise(thin, 48), partner);
        span(second, partnerNut, partnerBridge);
        const secondTail = new THREE.Mesh(lengthwise(thin, 1), partner);
        span(secondTail, anchors[index * 2 + 1], partnerNut);
        this.group.add(second, secondTail);
      }

      // Clear nylon is all but invisible except where it catches the light:
      // a fine bright line along the side facing it
      let glint: THREE.MeshBasicMaterial | null = null;
      if (isClear) {
        glint = swing(
          new THREE.MeshBasicMaterial({
            color: '#ffffff',
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
          }),
          'vibrating-glint'
        );
        const towardsLight = new THREE.Vector3(0, radius * 0.42, radius * 0.5);
        const line = new THREE.Mesh(lengthwise(radius * 0.26, 48), glint);
        span(
          line,
          nut.clone().add(towardsLight),
          bridge.clone().add(towardsLight)
        );
        line.renderOrder = 1;
        this.group.add(line);
      }

      // From its tuner to the nut
      const tail = new THREE.Mesh(lengthwise(radius, 1), material);
      span(tail, anchors[neck.pair ? index * 2 : index], nut);
      this.group.add(tail);

      this.strings.push({
        mesh,
        material,
        uniforms,
        opacity,
        glint,
        partner,
        pluckedAt: null,
        muted: false,
      });
    }
  }

  /** Put the chord on the fretboard. `strings` has the high string first. */
  setStrings(strings: StringState[], isPreview: boolean, now: number) {
    const neck = this.neck;
    for (const material of this.dotMaterials) {
      material.opacity = isPreview ? 0.6 : 1;
    }

    strings.forEach((state, index) => {
      const string = this.strings[index];
      const dot = this.dots[index];
      if (!string || !dot) return;

      const isMuted = state.fret === 'X';
      string.muted = isMuted;
      string.material.opacity = isMuted ? 0.3 * string.opacity : string.opacity;
      const isBlended = string.material.opacity < 1;
      if (string.material.transparent !== isBlended) {
        string.material.transparent = isBlended;
        string.material.needsUpdate = true;
      }
      if (string.glint) string.glint.opacity = isMuted ? 0.14 : 0.6;
      if (string.partner && string.partner.transparent !== isMuted) {
        string.partner.opacity = isMuted ? 0.3 : 1;
        string.partner.transparent = isMuted;
        string.partner.needsUpdate = true;
      }

      const fret = typeof state.fret === 'number' ? state.fret : 0;
      const finger = state.finger ?? 0;
      // A string only swings between the finger and the bridge
      string.uniforms.uFrom.value = fret > 0 ? fretX(fret) / BRIDGE_X : 0;

      if (fret > 0) {
        if (!dot.shown || dot.fret !== fret || dot.finger !== finger) {
          dot.changedAt = now;
        }
        dot.shown = true;
        dot.fret = fret;
        dot.finger = finger;
        const x = fingerX(fret);
        dot.group.position.set(x, neck.stringY(index, x), 0);
        // The finger is on the string, not under it. Strings stand higher
        // up the neck and a bass's are fat, so the dot grows to clear them.
        const stringTop = stringZ(x) + neck.radii[index];
        const rise = Math.max(1, (stringTop + DOT_CLEARANCE) / DOT_HEIGHT);
        dot.puck.scale.z = rise;
        dot.label.position.z = DOT_HEIGHT * rise + 0.012;
        // Level with the top of the dot, so it shows all the way round
        dot.ring.position.z = DOT_HEIGHT * rise + 0.006;
        dot.ring.visible = isPreview;
        dot.puck.material = this.dotMaterials[finger] ?? this.dotMaterials[0];
        const label = this.labelMaterials[finger];
        dot.label.visible = Boolean(label);
        if (label) dot.label.material = label;
      } else if (dot.shown) {
        dot.shown = false;
        dot.changedAt = now;
        dot.ring.visible = false;
      }
    });
  }

  /** Set one string swinging, `delay` seconds from `now`. */
  pluck(index: number, now: number, delay = 0) {
    const string = this.strings[index];
    if (!string || string.muted || this.reducedMotion) return;
    string.pluckedAt = now + delay;
  }

  /** Mirrored for a left-handed player: keep the finger digits readable */
  setMirrored(isMirrored: boolean) {
    for (const dot of this.dots) dot.label.scale.x = isMirrored ? -1 : 1;
  }

  /** Advance the animations. Returns true while anything is still moving. */
  update(now: number) {
    let isMoving = false;

    for (const string of this.strings) {
      if (string.pluckedAt === null) continue;
      const elapsed = now - string.pluckedAt;
      if (elapsed < 0) {
        isMoving = true;
        continue;
      }
      if (elapsed > RING_SECONDS) {
        string.pluckedAt = null;
        string.uniforms.uAmp.value = 0;
        continue;
      }
      string.uniforms.uAmp.value = 0.085 * Math.exp(-elapsed * 4.2);
      string.uniforms.uTime.value = elapsed;
      isMoving = true;
    }

    for (const dot of this.dots) {
      const elapsed = now - dot.changedAt;
      // The dashes creep round while the suggestion is being tried on
      if (dot.ring.visible && dot.group.visible && !this.reducedMotion) {
        dot.ring.rotation.z = -now * RING_TURN;
        isMoving = true;
      }
      if (dot.shown) {
        const t = this.reducedMotion ? 1 : Math.min(elapsed / POP_SECONDS, 1);
        // Overshoots a little, like the 2D dots did
        const back = 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
        dot.group.scale.setScalar(0.55 + 0.45 * back);
        dot.group.visible = true;
        if (t < 1) isMoving = true;
      } else if (dot.group.visible) {
        const t = this.reducedMotion ? 1 : Math.min(elapsed / LEAVE_SECONDS, 1);
        dot.group.scale.setScalar(1 - 0.5 * t);
        if (t >= 1) {
          dot.group.visible = false;
          dot.fret = 0;
        } else {
          isMoving = true;
        }
      }
    }

    return isMoving;
  }

  dispose() {
    for (const item of this.disposables) item.dispose();
  }
}

/** A dashed white circle, drawn to sit `RING_RADIUS` out on its plane */
function ringTexture() {
  const size = 256;
  return paint(size, size, (ctx) => {
    const radius = size / 2 / 1.1;
    const dashes = 14;
    const dash = (Math.PI * 2 * radius) / dashes;
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = size * 0.035;
    ctx.lineCap = 'round';
    ctx.setLineDash([dash * 0.52, dash * 0.48]);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/** A white digit for the top of a finger dot */
function numberTexture(finger: number, fontFamily: string) {
  return paint(128, 128, (ctx) => {
    ctx.clearRect(0, 0, 128, 128);
    ctx.font = `800 84px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // Centre on the digit's ink rather than its line box
    const metrics = ctx.measureText(String(finger));
    const y =
      64 +
      (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    // A dark outline keeps the white digit clear on the yellow and green dots
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgb(0 0 0 / 45%)';
    ctx.strokeText(String(finger), 64, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(finger), 64, y);
  });
}

/** A soft round shadow that sits under each dot */
function shadowTexture() {
  return paint(64, 64, (ctx) => {
    const fade = ctx.createRadialGradient(32, 32, 8, 32, 32, 32);
    fade.addColorStop(0, 'rgb(0 0 0 / 50%)');
    fade.addColorStop(0.6, 'rgb(0 0 0 / 30%)');
    fade.addColorStop(1, 'rgb(0 0 0 / 0%)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
  });
}
