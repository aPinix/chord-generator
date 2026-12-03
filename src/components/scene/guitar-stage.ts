import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { StringState } from '@/types/chord';
import { Backdrop } from './backdrop';
import { type GuitarLook, lookKey } from './guitar-looks';
import { GuitarModel } from './guitar-model';
import { BRIDGE_X, fretX, type Neck, neckFor, OPEN_BUTTON_X } from './neck';
import { Room } from './rooms';

export interface StageOptions {
  canvas: HTMLCanvasElement;
  /** Which guitar to show first */
  look: GuitarLook;
  isDark: boolean;
  reducedMotion: boolean;
  /** The interface font, for the digits on the finger dots */
  fontFamily: string;
  /** Called after every frame in which the neck moved on screen */
  onLayout: (stage: GuitarStage) => void;
  /** Called once, as the guitar comes to rest */
  onSettled: () => void;
  /** Called when a newly chosen guitar has taken its place */
  onSwapped: () => void;
  /**
   * Called with true just before the scene draws after a rest, and with
   * false once it has stopped moving. At rest the page shows a still image
   * in place of the canvas.
   */
  onActivity: (isActive: boolean) => void;
  /**
   * Called after each frame is drawn, while that frame is still in the
   * canvas.
   */
  onFrame: () => void;
  /** Called when the pick crosses a string. `string` 0 is the high string. */
  onPluck: (string: number, velocity: number, delay: number) => void;
}

const FOV = 30;
const HALF_FOV_TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

// How the guitar sits once it has arrived. The body end leans away from the
// camera, so the frets used most are the nearest and the largest. On a phone
// it leans much further, which is what lets five frets fit across the screen.
const RECEDE_WIDE = 0.36;
const RECEDE_NARROW = 0.92;
const LEAN = 0.16;

const INTRO_SECONDS = 2.6;
/** The interface starts fading in before the guitar has quite stopped */
const SETTLED_AT = 0.8;
const NIGHT_FADE_SECONDS = 0.7;
/** One guitar spinning out and the next spinning in */
const SWAP_SECONDS = 1.25;
/** How long nothing has to move before the scene counts as at rest */
const REST_MS = 250;
/**
 * The room never stops stirring. With nothing else moving it is drawn no
 * more often than this, in milliseconds: about thirty frames a second.
 */
const AMBIENT_GAP = 28;
/** How far the view of the room shifts as the pointer crosses the screen */
const GAZE_X = 17;
const GAZE_Y = 9;
/** Turning the guitar round for the other hand */
const TURN_SECONDS = 1.5;

// The pick: where its tip rides while held, and where it is kept
const PICK_PLANE = 0.3;
const PICK_LENGTH = 2.1;
const PICK_HALF_WIDTH = (PICK_LENGTH * 37) / 45 / 2;
/** The pick's own red, and the ink its icon is printed in: dark and thin,
 * so the rings read as the same red a shade deeper */
const PICK_COLOR = '#f43f5e';
const PICK_INK = 'rgb(16 37 30 / 38%)';
// Where the pick is kept: the position of its tip, and how it is turned as
// it lies there. It is always held down by the strings. With the whole head
// in view it is tucked under them in the middle of it. Most screens show
// only the first of the head: there it lies on the lower half, tip pushed
// under the low strings, beside the open-string buttons. A phone has no room
// beside them, so it goes straight in under the low strings behind the nut,
// its broad end left out past the edge of the neck.
interface PickRest {
  tip: THREE.Vector3;
  turn: number;
  /** How far short of home a tossed pick comes down, to be slid in */
  tuck: number;
  /** How far along the pick from its tip, as a share, its handle sits */
  grip: number;
}
const PICK_REST_HEAD: PickRest = {
  // Clear of the open-string buttons, which stand just behind the nut
  tip: new THREE.Vector3(-4.9, 0.9, -0.39),
  turn: -2.2,
  // Far enough to be pushed in under the strings
  tuck: 1.2,
  grip: 0.5,
};
// Beside the buttons: the middle of the pick's broad end sits between
// `far`, a comfortable gap from them, and `near`, all but touching, as the
// screen's edge closes in. The tip leans in towards the head.
const PICK_BESIDE = { far: -2.62, lean: 0.15, tipAbove: 0.78, tuck: 0.6 };
// Under the buttons: the tip reaches most of the way to the second string,
// so the lowest lies across the pick. It comes down clear of the neck and is
// pushed in, and it is taken by the broad end, below the lowest button.
const PICK_UNDER = { tipAbove: 0.7, tuck: 1.25, grip: 0.74 };
/** How far from the tip the pick is at its broadest, as a share */
const PICK_BROAD = 0.7;
// Let go, the pick is tossed back: up and over the strings, down beside where
// it is kept, then slid home tip first. This is the share of the time it
// spends in the air.
const PICK_FLIGHT_SHARE = 0.8;

// The middle of the whole instrument, which the camera starts out looking at
const GUITAR_CENTRE = new THREE.Vector3(29.5, 0, -2);
const GUITAR_LENGTH = 106;
/** How far back the camera sits to watch it turn: the guitar fits standing up */
const TURN_DISTANCE = (GUITAR_LENGTH * 1.3) / (2 * HALF_FOV_TAN);

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

/**
 * The 3D scene: a guitar hanging in a room that suits it, and the camera
 * that flies in to its fretboard. The room never stops stirring, so it goes
 * on drawing at an easy pace; for someone who has asked for less motion it
 * draws only when something has changed.
 */
export class GuitarStage {
  private readonly options: StageOptions;
  private readonly renderer: THREE.WebGLRenderer;
  // The near plane sits well out from the lens. Nothing comes that close,
  // and it keeps the depth buffer fine enough that the thin details laid
  // on the guitar (inlays, shade under strings) never flicker against it.
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 8, 3000);
  private readonly scene = new THREE.Scene();
  private room: Room;
  /** The room being left, while it fades out during a swap */
  private oldRoom: Room | null = null;
  private readonly backdrop: Backdrop;
  private model: GuitarModel;
  private look: GuitarLook;
  /**
   * The neck of the instrument on screen. It changes with the model, half
   * way through a swap, so what is laid over the fretboard should read it
   * from here.
   */
  neck: Neck;
  /** Turns the guitar round when it changes hands */
  private readonly mount = new THREE.Group();
  /** Inside the mount: mirrors the guitar for a left-handed player */
  private readonly mirror = new THREE.Group();
  private readonly pick: THREE.Mesh;
  private readonly environment: THREE.Texture;
  private readonly key = new THREE.DirectionalLight('#ffffff', 1);
  private readonly rim = new THREE.DirectionalLight('#ffffff', 1);
  /** How bright the rim light is before the room's own light wavers it */
  private rimLevel = 1;

  // The room is looked at from a point of its own, which leans a little
  // towards the pointer: the things in it slide past one another, and the
  // guitar, with every button laid over it, stays exactly where it is.
  private readonly roomCamera = new THREE.PerspectiveCamera(FOV, 1, 8, 3000);
  private readonly gaze = new THREE.Vector2();
  private readonly gazeTarget = new THREE.Vector2();
  /** The frame that is waiting was asked for by the room's stirring alone */
  private isAmbientFrame = false;
  private drawnAt = 0;

  private width = 1;
  private height = 1;
  /** How far the picture runs on above and below the stage, in CSS pixels */
  private bleed = 0;
  private isCoarse = false;
  /** Pixels per unit of guitar at the point the camera looks at */
  private scale = 36;
  private distance = 45;
  /** How far the body end leans away from the camera, in radians */
  private recede = RECEDE_WIDE;

  // Which part of the neck is in view: the local x at the middle of the screen
  private pan = 0;
  private panTarget = 0;
  private panMin = 0;
  private panMax = 0;
  /** Screen pixels kept clear before the nut and after the last fret */
  private clearBefore = 0;
  private clearAfter = 0;

  private introStartedAt: number | null = null;
  private intro = 0;
  private hasSettled = false;

  private night: number;
  private nightTarget: number;

  // Changing guitar: the old one spins away and the new one spins in.
  // `swap` runs from 0 to 1; the models change places while edge-on.
  private swap = 0;
  private swapStartedAt: number | null = null;
  private nextLook: GuitarLook | null = null;

  // Left-handed: the whole instrument mirrored, nut on the right. To get
  // there the camera backs off and the guitar is twirled: half a turn in the
  // plane of the screen, standing on its body half-way, while it rolls over
  // about its own neck. Half-way it is seen exactly side-on, a thin profile
  // that is the same for either hand, and that is when it changes hands.
  // `isMirrored` is what was asked for, `isShownMirrored` what is on screen;
  // `turn` runs from 0 to 1 while it turns.
  private isMirrored = false;
  private isShownMirrored = false;
  private turn = 0;
  private turnStartedAt: number | null = null;

  // The pick follows the pointer while held, and plays what it crosses
  private isPickHeld = false;
  /** 0 turned the way it is kept, 1 turned the way it is held */
  private pickLift = 0;
  /** 0 lying flat, 1 stood up on its tip, leaning back */
  private pickStand = 0;
  // The way back once let go: where it left from, how it stood, how far
  // along it is (null when it is not in the air) and how long it takes
  private readonly pickFrom = new THREE.Vector3();
  private pickFromLift = 0;
  private pickFromStand = 0;
  private pickFlight: number | null = null;
  private pickFlightSeconds = 0.5;
  private pickRest = PICK_REST_HEAD;
  private readonly pickAt = PICK_REST_HEAD.tip.clone();
  private readonly pickTarget = PICK_REST_HEAD.tip.clone();
  private pickSeen: { x: number; y: number; time: number } | null = null;

  // What is on the fretboard, to put back on a new guitar
  private strings: StringState[] = [];
  private isPreview = false;

  private frame = 0;
  /** True while drawing straight away, outside the browser's own frames */
  private isDrawingNow = false;
  /** True while drawing only to copy the picture out */
  private isCapturing = false;
  /** False while the scene is at rest and the page shows a still image */
  private isActive = false;
  private restTimer = 0;
  /** A dialog is over the scene; drawing waits for it to go */
  private isCovered = false;
  private isHeld = false;
  private lastTime = 0;
  private cameraMoved = true;
  private roomChanged = true;
  private isDisposed = false;

  private readonly finalQuaternion = new THREE.Quaternion();
  /** The same, less whatever lean a turn has taken out of it */
  private readonly poseQuaternion = new THREE.Quaternion();
  private readonly scratch = new THREE.Vector3();
  private readonly scratchB = new THREE.Vector3();
  private readonly scratchMatrix = new THREE.Matrix4();
  private readonly scratchQuaternion = new THREE.Quaternion();
  private readonly scratchColor = new THREE.Color();
  private readonly gradeColor = new THREE.Color();

  constructor(options: StageOptions) {
    this.options = options;
    this.night = this.nightTarget = options.isDark ? 1 : 0;

    // Throws where WebGL is unavailable; the caller falls back to the 2D neck
    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    // Rooms cast real shadows. What moves in a room moves too little to
    // show in them, so they are worked out once, and again only when the
    // light changes.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    // Soft studio reflections for the lacquer and the metal
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const studio = new RoomEnvironment();
    this.environment = pmrem.fromScene(studio, 0.04).texture;
    studio.dispose();
    pmrem.dispose();
    this.scene.environment = this.environment;

    this.key.position.set(-40, 70, 90);
    this.scene.add(this.key, this.rim);

    this.look = options.look;
    this.neck = neckFor(options.look);
    this.room = new Room(options.look.room);
    this.model = new GuitarModel(
      options.look,
      options.fontFamily,
      options.reducedMotion
    );
    this.mirror.add(this.model.group);
    this.mount.add(this.mirror);
    this.scene.add(this.mount);

    // The two faces carry the app's icon; the edge is plain
    const lacquer = { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 };
    this.pick = new THREE.Mesh(pickGeometry(), [
      new THREE.MeshPhysicalMaterial({ map: pickPrint(), ...lacquer }),
      new THREE.MeshPhysicalMaterial({ color: PICK_COLOR, ...lacquer }),
    ]);
    this.model.group.add(this.pick);

    this.backdrop = new Backdrop(this.renderer);
    this.applyNight();

    if (options.reducedMotion) this.intro = 1;

    options.canvas.addEventListener('webglcontextrestored', this.handleRestore);
  }

  private handleRestore = () => {
    this.cameraMoved = true;
    this.roomChanged = true;
    this.requestFrame();
  };

  /**
   * Fit the scene to the element. Sizes are in CSS pixels.
   *
   * `bleed` is how far the canvas reaches past the element, above and below
   * it alike. The guitar is framed for the element alone and lands just
   * where it would without any; the extra is more of the same picture, for
   * a browser that shows the page under its own bars.
   */
  setSize(width: number, height: number, isCoarse: boolean, bleed = 0) {
    if (width < 2 || height < 2) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    // Resizing a canvas wipes it. Never do it for a size it already has.
    if (
      width === this.width &&
      height === this.height &&
      bleed === this.bleed &&
      isCoarse === this.isCoarse &&
      ratio === this.renderer.getPixelRatio()
    ) {
      return;
    }
    this.width = width;
    this.height = height;
    this.bleed = bleed;
    this.isCoarse = isCoarse;

    const tall = height + bleed * 2;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, tall, false);
    this.backdrop.setSize(width, height, bleed);
    this.camera.aspect = width / height;
    // The same view as ever through the middle, carried on above and below
    if (bleed > 0) {
      this.camera.setViewOffset(width, height, 0, -bleed, width, tall);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();

    this.frameNeck();
    this.restPick();
    this.cameraMoved = true;
    // Draw at once rather than on the next frame, so the wiped canvas is
    // never what gets shown
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.isDrawingNow = true;
    this.tick(performance.now());
    this.isDrawingNow = false;
    // Then carry on as usual: the fly-in, if it has yet to run
    this.requestFrame();
  }

  /**
   * Decide how close the camera sits and how far it can travel along the
   * neck. On a wide screen nearly the whole neck fits. On a phone the neck
   * still runs left to right, leaning well away, with the rest a drag away.
   */
  private frameNeck() {
    const { width, height } = this;
    this.recede = lerp(
      RECEDE_NARROW,
      RECEDE_WIDE,
      clamp((width - 420) / 480, 0, 1)
    );

    // Strings no closer than a finger (or a mouse) can tell apart
    const minPitch = this.isCoarse ? 38 : 32;
    const fitWholeNeck = width / (this.neck.end + 12);
    const fitHeight =
      (height * 0.46) / (this.neck.halfWidthAt(this.neck.end) * 2);
    this.scale = Math.min(
      Math.max(fitWholeNeck, minPitch / this.neck.nutPitch),
      fitHeight,
      64
    );
    this.distance = height / (2 * this.scale * HALF_FOV_TAN);

    // Room for the open/mute buttons before the nut
    const before =
      width < 620 ? Math.max(width * 0.2, 76) : clamp(width * 0.13, 124, 210);
    const after = width < 620 ? 20 : 56;
    this.clearBefore = width / 2 - before;
    this.clearAfter = width / 2 - after;

    // Keep the same stretch of neck in view when the screen changes shape
    const range = this.panMax - this.panMin;
    const travelled = range > 0 ? (this.panTarget - this.panMin) / range : 0;
    this.panMin = -this.reach(-this.clearBefore);
    this.panMax = Math.max(
      this.panMin,
      this.neck.end - this.reach(this.clearAfter)
    );
    this.pan = this.panTarget =
      this.panMin + (this.panMax - this.panMin) * clamp(travelled, 0, 1);

    this.finalQuaternion
      .setFromAxisAngle(Y_AXIS, this.recede)
      .multiply(this.scratchQuaternion.setFromAxisAngle(X_AXIS, -LEAN));
  }

  /**
   * Choose where the pick is kept, for this screen and this instrument, and
   * put it there unless it is in the hand.
   */
  private restPick() {
    const { width, neck } = this;
    // The pick lives in the middle of the headstock where that is in view
    const headInView = -(this.panMin + this.reach(-(width / 2 - 20)));
    if (headInView >= 5) {
      this.pickRest = PICK_REST_HEAD;
    } else {
      // As far from the buttons as the edge of the screen allows. They grow
      // with the gap between the strings, up to a point.
      const button = Math.min(neck.nutPitch / 2 - 0.06, 0.48);
      const near = OPEN_BUTTON_X - button - 0.62;
      const edge = -(this.panMin + this.reach(-(width / 2 - 6)));
      const middle = Math.max(PICK_BESIDE.far, PICK_HALF_WIDTH - edge);
      const low = neck.stringY(neck.strings - 1, 0);
      if (middle <= near) {
        const { lean } = PICK_BESIDE;
        const tipY = this.clearOfPosts(
          middle,
          low + PICK_BESIDE.tipAbove,
          lean
        );
        this.pickRest = {
          tip: new THREE.Vector3(
            middle - Math.sin(lean) * PICK_LENGTH * PICK_BROAD,
            tipY,
            -0.39
          ),
          turn: Math.PI + lean,
          tuck: PICK_BESIDE.tuck,
          grip: 0.5,
        };
      } else {
        // A phone has no room beside the buttons: the pick lies under them,
        // pushed in beneath the low strings
        this.pickRest = {
          tip: new THREE.Vector3(
            OPEN_BUTTON_X,
            this.clearOfPosts(OPEN_BUTTON_X, low + PICK_UNDER.tipAbove, 0),
            -0.39
          ),
          turn: Math.PI,
          tuck: PICK_UNDER.tuck,
          grip: PICK_UNDER.grip,
        };
      }
    }
    if (!this.isPickHeld) {
      this.pickTarget.copy(this.pickRest.tip);
      this.pickAt.copy(this.pickRest.tip);
      this.pickFlight = null;
      this.pickLift = this.pickStand = 0;
    }
  }

  /**
   * How high the tip of a pick lying on the lower half of the head has to be
   * for its broad end, at `middle` along the neck, to miss the tuning posts.
   * An electric's first post stands where the broad end would lie: the pick
   * moves up the head until it is clear of it.
   */
  private clearOfPosts(middle: number, tipY: number, lean: number) {
    const drop = Math.cos(lean) * PICK_LENGTH * PICK_BROAD;
    let y = tipY;
    for (const post of this.model.posts) {
      const clear = PICK_HALF_WIDTH + post.radius + 0.06;
      const across = Math.abs(post.x - middle);
      if (across >= clear) continue;
      const rise = Math.sqrt(clear * clear - across * across);
      if (Math.abs(y - drop - post.y) < rise) y = post.y + rise + drop;
    }
    return y;
  }

  /**
   * How far along the neck, from the point the camera looks at, lands
   * `pixels` from the middle of the screen. Accounts for the neck leaning
   * away, which a flat pixels-per-unit figure would not.
   */
  private reach(pixels: number) {
    const angle = this.recede;
    const flat = Math.cos(angle) * this.scale * this.distance;
    return (pixels * this.distance) / (flat - pixels * Math.sin(angle));
  }

  private applyNight() {
    const night = this.night;
    this.room.setNight(night);
    this.oldRoom?.setNight(night);

    this.scene.environmentIntensity = lerp(0.9, 0.42, night);
    this.key.intensity = lerp(2.3, 1.0, night);
    this.key.color.set('#fff5e6').lerp(new THREE.Color('#ffd2a0'), night);
    // By day the rim comes from the window; by night from whatever lights
    // the room: a lamp, a fire, a neon tube
    this.rimLevel = lerp(1.7, 2.6, night);
    this.rim.intensity = this.rimLevel;
    this.rim.color.set('#fffaf0').lerp(this.room.accent, night);
    this.rim.position.set(lerp(90, -70, night), lerp(60, -20, night), -80);
    this.roomChanged = true;
  }

  private freshenShadows(room: Room) {
    if (!room.shadowsAreStale) return;
    room.shadowsAreStale = false;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** How much of the room being left still shows */
  private oldRoomShare() {
    if (!this.oldRoom) return 0;
    const t = clamp((this.swap - 0.08) / 0.7, 0, 1);
    return 1 - t * t * (3 - 2 * t);
  }

  /** Pull the blurred room towards one tone, so text over it stays readable */
  private applyGrade() {
    const night = this.night;
    const wash = this.gradeColor
      .copy(this.room.wash.day)
      .lerp(this.room.wash.night, night);
    if (this.oldRoom) {
      const old = this.scratchColor
        .copy(this.oldRoom.wash.day)
        .lerp(this.oldRoom.wash.night, night);
      wash.lerp(old, this.oldRoomShare());
    }
    this.backdrop.setGrade(
      wash,
      lerp(0.1, 0.2, night),
      lerp(0.16, 0.5, night),
      1
    );
  }

  setDark(isDark: boolean) {
    this.nightTarget = isDark ? 1 : 0;
    if (this.options.reducedMotion) {
      this.night = this.nightTarget;
      this.applyNight();
    }
    this.requestFrame();
  }

  /** `strings` has the high string first, as everywhere else in the app. */
  setStrings(strings: StringState[], isPreview: boolean) {
    this.strings = strings;
    this.isPreview = isPreview;
    this.model.setStrings(strings, isPreview, performance.now() / 1000);
    this.requestFrame();
  }

  /** Change instrument. Once the scene has settled, it spins into place. */
  setGuitar(look: GuitarLook) {
    if (lookKey(look) === lookKey(this.look)) {
      this.nextLook = null;
      return;
    }
    this.nextLook = look;
    const isAnimated = this.hasSettled && !this.options.reducedMotion;
    this.changeRoom(look, isAnimated);
    if (isAnimated) {
      this.swapStartedAt ??= performance.now() / 1000;
    } else {
      this.changeModel();
      this.cameraMoved = true;
      // Before the scene has settled this is the page loading, not a choice
      if (this.hasSettled) this.options.onSwapped();
    }
    this.requestFrame();
  }

  /** Move to the new guitar's room, keeping the old one to fade out from */
  private changeRoom(look: GuitarLook, keepOld: boolean) {
    if (look.room === this.room.setting) return;
    this.oldRoom?.dispose();
    this.oldRoom = keepOld ? this.room : null;
    if (!keepOld) this.room.dispose();
    this.room = new Room(look.room);
    this.applyNight();
  }

  /** True while the guitar is being swapped or turned round */
  get isSwapping() {
    return this.swapStartedAt !== null || this.turnStartedAt !== null;
  }

  /** Left-handed: mirror the guitar, so the nut is on the right. */
  setMirrored(isMirrored: boolean) {
    if (isMirrored === this.isMirrored) return;
    this.isMirrored = isMirrored;
    if (!this.hasSettled || this.options.reducedMotion) {
      this.isShownMirrored = isMirrored;
      this.model.setMirrored(isMirrored);
    } else {
      // Mid-turn already: it finishes, then turns back if it needs to
      this.turnStartedAt ??= performance.now() / 1000;
    }
    this.cameraMoved = true;
    this.requestFrame();
  }

  /** -1 when the guitar on screen is the left-handed one */
  private get side() {
    return this.isShownMirrored ? -1 : 1;
  }

  /** Where the pick is kept, on screen, in CSS pixels. */
  projectPickRest(out: { x: number; y: number }) {
    // The part of the pick that is clear to take hold of
    const { tip, turn, grip } = this.pickRest;
    const along = PICK_LENGTH * grip;
    return this.project(
      tip.x - Math.sin(turn) * along,
      tip.y + Math.cos(turn) * along,
      tip.z,
      out
    );
  }

  /** Take the pick up. It follows `movePick` until `dropPick`. */
  grabPick() {
    this.isPickHeld = true;
    this.pickFlight = null;
    this.pickSeen = null;
    this.requestFrame();
  }

  /**
   * Move the held pick to a point on screen, in CSS pixels, and sound every
   * string its tip crossed on the way there.
   */
  movePick(x: number, y: number) {
    if (!this.isPickHeld) return;
    // Where the pointer's line of sight meets the plane of the strings, in
    // the guitar's own space
    const toLocal = this.scratchMatrix
      .copy(this.model.group.matrixWorld)
      .invert();
    const eye = this.scratch.copy(this.camera.position).applyMatrix4(toLocal);
    const through = this.scratchB
      .set(
        (x / this.width) * 2 - 1,
        1 - ((y + this.bleed) / (this.height + this.bleed * 2)) * 2,
        0.5
      )
      .unproject(this.camera)
      .applyMatrix4(toLocal);
    const fall = through.z - eye.z;
    if (Math.abs(fall) < 1e-6) return;
    const along = (PICK_PLANE - eye.z) / fall;
    const atX = eye.x + (through.x - eye.x) * along;
    const atY = eye.y + (through.y - eye.y) * along;
    this.pickTarget.set(atX, atY, PICK_PLANE);

    const now = performance.now() / 1000;
    const seen = this.pickSeen;
    this.pickSeen = { x: atX, y: atY, time: now };
    if (seen) this.strumBetween(seen, this.pickSeen);
    this.requestFrame();
  }

  /** Let go of the pick. It is tossed back to where it is kept. */
  dropPick() {
    if (!this.isPickHeld) return;
    this.isPickHeld = false;
    this.pickSeen = null;
    this.pickTarget.copy(this.pickRest.tip);
    this.pickFrom.copy(this.pickAt);
    this.pickFromLift = this.pickLift;
    this.pickFromStand = this.pickStand;
    // A longer way home takes longer, within reason
    const far = this.pickAt.distanceTo(this.pickRest.tip);
    this.pickFlightSeconds = clamp(0.36 + far * 0.012, 0.42, 0.85);
    this.pickFlight = this.options.reducedMotion || far < 0.05 ? null : 0;
    if (this.pickFlight === null) {
      this.pickAt.copy(this.pickRest.tip);
      this.pickLift = this.pickStand = 0;
    }
    this.requestFrame();
  }

  private strumBetween(
    from: { x: number; y: number; time: number },
    to: { x: number; y: number; time: number }
  ) {
    // Strings only sound between the nut and the bridge
    if (to.x < 0 || to.x > BRIDGE_X) return;
    const crossed: { string: number; when: number }[] = [];
    for (let string = 0; string < this.neck.strings; string++) {
      const before = from.y - this.neck.stringY(string, from.x);
      const after = to.y - this.neck.stringY(string, to.x);
      if (before === after || before > 0 === after > 0) continue;
      crossed.push({ string, when: before / (before - after) });
    }
    if (!crossed.length) return;
    crossed.sort((a, b) => a.when - b.when);

    // A faster stroke is a louder one
    const seconds = Math.max(to.time - from.time, 0.004);
    const speed = Math.abs(to.y - from.y) / seconds;
    const velocity = clamp(0.32 + speed / 70, 0.32, 1);
    crossed.forEach(({ string }, step) => {
      // A fast sweep crosses several strings between two events: spread them
      const delay = step * 0.012;
      this.model.pluck(string, to.time, delay);
      this.options.onPluck(string, velocity, delay);
    });
  }

  private changeModel() {
    const look = this.nextLook;
    if (!look) return;
    this.nextLook = null;
    this.look = look;
    // Another neck may be wider or narrower, with more strings or fewer:
    // work out again how close the camera sits and how far it can travel
    const neck = neckFor(look);
    if (neck !== this.neck) {
      this.neck = neck;
      this.frameNeck();
      this.cameraMoved = true;
    }

    this.mirror.remove(this.model.group);
    this.model.dispose();
    this.model = new GuitarModel(
      look,
      this.options.fontFamily,
      this.options.reducedMotion
    );
    this.model.setMirrored(this.isShownMirrored);
    this.model.group.add(this.pick);
    this.mirror.add(this.model.group);
    this.model.setStrings(
      this.strings,
      this.isPreview,
      performance.now() / 1000
    );
    // Another head has its tuners elsewhere: find the pick its place on it
    this.restPick();
    this.cameraMoved = true;
  }

  /** Set the strings swinging, low string first, `speed` ms apart. */
  strum(speed: number) {
    const now = performance.now() / 1000;
    for (let index = 0; index < this.neck.strings; index++) {
      this.model.pluck(
        index,
        now,
        ((this.neck.strings - 1 - index) * speed) / 1000
      );
    }
    this.requestFrame();
  }

  /** True when part of the neck is out of view and can be dragged to */
  get canPan() {
    return this.panMax - this.panMin > 0.5;
  }

  /** Slide along the neck by a drag of `pixels`. Follows the finger exactly. */
  panBy(pixels: number) {
    // Mirrored, the neck runs the other way under the finger
    const units = (pixels * this.side) / (this.scale * Math.cos(this.recede));
    this.pan = this.panTarget = clamp(
      this.pan - units,
      this.panMin,
      this.panMax
    );
    this.cameraMoved = true;
    this.requestFrame();
  }

  /** Let go of a drag moving at `velocity` pixels per second, and glide on. */
  fling(velocity: number) {
    const units =
      (velocity * 0.16 * this.side) / (this.scale * Math.cos(this.recede));
    this.panTarget = clamp(this.pan - units, this.panMin, this.panMax);
    this.requestFrame();
  }

  /** Bring a range of frets into view, if it is not there already. */
  showFrets(lowest: number, highest: number) {
    const from = fretX(Math.max(lowest - 1, 0));
    const to = fretX(highest);
    const visibleFrom = this.panTarget + this.reach(-this.clearBefore);
    const visibleTo = this.panTarget + this.reach(this.clearAfter);
    if (from >= visibleFrom - 0.01 && to <= visibleTo + 0.01) return;

    // Centre the shape in the clear part of the screen
    const windowCentre = (visibleFrom + visibleTo) / 2 - this.panTarget;
    this.panTarget = clamp(
      (from + to) / 2 - windowCentre,
      this.panMin,
      this.panMax
    );
    this.requestFrame();
  }

  /** Where a point on the guitar lands on screen, in CSS pixels. */
  project(x: number, y: number, z: number, out: { x: number; y: number }) {
    this.scratch
      .set(x, y, z)
      .applyMatrix4(this.model.group.matrixWorld)
      .project(this.camera);
    out.x = (this.scratch.x * 0.5 + 0.5) * this.width;
    // The camera sees the bleed too: take it off again
    out.y =
      (-this.scratch.y * 0.5 + 0.5) * (this.height + this.bleed * 2) -
      this.bleed;
    return out;
  }

  /**
   * Where the pointer is, from -1 to 1 across and up the screen. The view
   * of the room leans after it.
   */
  setPointer(x: number, y: number) {
    this.gazeTarget.set(clamp(x, -1, 1), clamp(y, -1, 1));
    if (this.isAlive) this.requestFrame();
  }

  /** True when the room is left to stir: not for someone who asked for less motion */
  private get isAlive() {
    return !this.options.reducedMotion;
  }

  /** `isAmbient` marks a frame wanted only for the room's own stirring */
  private requestFrame(isAmbient = false) {
    if (this.isDisposed) return;
    // Something real has changed: the waiting frame is not to be skipped
    if (!isAmbient) this.isAmbientFrame = false;
    if (this.frame) return;
    // Under a dialog nothing is drawn: it waits until the dialog has gone
    if (this.isCovered) {
      this.isHeld = true;
      return;
    }
    // More to draw: not at rest after all
    clearTimeout(this.restTimer);
    this.isAmbientFrame = isAmbient;
    this.frame = requestAnimationFrame(this.tick);
  }

  /** The room's own point of view: the camera's, leaning towards the pointer */
  private roomView(now: number) {
    const view = this.roomCamera;
    view.projectionMatrix.copy(this.camera.projectionMatrix);
    view.projectionMatrixInverse.copy(this.camera.projectionMatrixInverse);
    view.position.copy(this.camera.position);
    if (this.isAlive) {
      // It is never quite still either, as a hand-held camera is not
      view.position.x +=
        this.gaze.x * GAZE_X +
        2.6 * Math.sin(now * 0.13) +
        1.6 * Math.sin(now * 0.071 + 1);
      view.position.y += this.gaze.y * GAZE_Y + 1.3 * Math.sin(now * 0.11 + 2);
    }
    view.updateMatrixWorld(true);
    return view;
  }

  /**
   * A dialog or sheet now covers the scene, or has just gone. While covered
   * the scene holds still and the page shows its still image: there is no
   * point drawing what cannot be seen.
   */
  setCovered(isCovered: boolean) {
    if (isCovered === this.isCovered) return;
    this.isCovered = isCovered;
    if (isCovered) {
      cancelAnimationFrame(this.frame);
      if (this.frame) this.isHeld = true;
      this.frame = 0;
      this.rest();
    } else if (this.isHeld) {
      this.isHeld = false;
      this.requestFrame();
    }
  }

  private rest() {
    clearTimeout(this.restTimer);
    if (!this.isActive) return;
    this.isActive = false;
    this.options.onActivity(false);
  }

  /**
   * The picture as it stands, as a PNG, for the page to show while the
   * scene is at rest. It is drawn afresh first: once a frame has been shown
   * the canvas no longer holds it.
   */
  capture(): Promise<Blob | null> {
    if (this.isDisposed) return Promise.resolve(null);
    this.isCapturing = true;
    this.tick(performance.now());
    this.isCapturing = false;
    return new Promise((resolve) => {
      this.options.canvas.toBlob(resolve, 'image/png');
    });
  }

  private tick = (milliseconds: number) => {
    if (!this.isCapturing) {
      this.frame = 0;
      // Only the room's stirring to show, and it was shown a moment ago
      if (
        this.isAmbientFrame &&
        !this.isDrawingNow &&
        milliseconds - this.drawnAt < AMBIENT_GAP
      ) {
        this.requestFrame(true);
        return;
      }
      this.isAmbientFrame = false;
      this.drawnAt = milliseconds;
      // Coming out of a rest: the page swaps the still image for the canvas
      // before this frame is drawn, so both change in the same instant
      clearTimeout(this.restTimer);
      if (!this.isActive) {
        this.isActive = true;
        this.options.onActivity(true);
      }
    }
    const now = milliseconds / 1000;
    const delta = Math.min(now - this.lastTime, 0.05);
    this.lastTime = now;
    let isMoving = false;

    // The fly-in starts with the first real frame, not with a draw forced by
    // a resize: in a tab opened in the background that could be much later
    if (this.intro < 1 && !this.isDrawingNow && !this.isCapturing) {
      this.introStartedAt ??= now;
      this.intro = Math.min((now - this.introStartedAt) / INTRO_SECONDS, 1);
      this.cameraMoved = true;
      isMoving = true;
    }
    if (!this.hasSettled && this.intro >= SETTLED_AT) {
      this.hasSettled = true;
      // The strings shiver as the guitar comes to rest
      this.strum(45);
      this.options.onSettled();
    }

    if (this.swapStartedAt !== null) {
      const before = this.swap;
      this.swap = Math.min((now - this.swapStartedAt) / SWAP_SECONDS, 1);
      // A quarter of the way round the guitar is edge-on: change it there
      if (easeInOut(before) < 0.25 && easeInOut(this.swap) >= 0.25) {
        this.changeModel();
      }
      if (this.swap >= 1) {
        this.swap = 0;
        // Asked for another guitar meanwhile: go round again
        this.swapStartedAt = this.nextLook ? now : null;
        if (!this.nextLook) {
          this.oldRoom?.dispose();
          this.oldRoom = null;
          // The new guitar is in place: time to hear it
          this.options.onSwapped();
        }
      }
      this.cameraMoved = true;
      isMoving = true;
    }

    if (this.turnStartedAt !== null) {
      const before = easeInOut(this.turn);
      this.turn = Math.min((now - this.turnStartedAt) / TURN_SECONDS, 1);
      // Half-way round it is side-on to the camera, showing neither face:
      // that is when it becomes the other guitar
      if (before < 0.5 && easeInOut(this.turn) >= 0.5) {
        this.isShownMirrored = !this.isShownMirrored;
        this.model.setMirrored(this.isShownMirrored);
      }
      if (this.turn >= 1) {
        this.turn = 0;
        // Switched back while it was turning: go round again
        this.turnStartedAt =
          this.isShownMirrored === this.isMirrored ? null : now;
      }
      this.cameraMoved = true;
      isMoving = true;
    }

    // The pick glides to the pointer while it is held
    if (this.isPickHeld) {
      if (
        this.pickAt.distanceToSquared(this.pickTarget) > 1e-5 ||
        this.pickLift < 0.997 ||
        this.pickStand < 0.997
      ) {
        this.pickAt.lerp(this.pickTarget, 1 - Math.exp(-delta * 40));
        const rise = 1 - Math.exp(-delta * 16);
        this.pickLift = lerp(this.pickLift, 1, rise);
        this.pickStand = lerp(this.pickStand, 1, rise);
        isMoving = true;
      } else {
        this.pickAt.copy(this.pickTarget);
        this.pickLift = this.pickStand = 1;
      }
    } else if (this.pickFlight !== null) {
      this.pickFlight = Math.min(
        this.pickFlight + delta / this.pickFlightSeconds,
        1
      );
      this.flyPick(this.pickFlight);
      if (this.pickFlight >= 1) this.pickFlight = null;
      isMoving = true;
    }
    this.pick.position.copy(this.pickAt);
    // Lying flat where it is kept; held, it stands up and leans back
    this.pick.rotation.set(
      this.pickStand * 0.95,
      0,
      lerp(this.pickRest.turn, -0.12, this.pickLift)
    );

    if (Math.abs(this.panTarget - this.pan) > 0.003) {
      this.pan = lerp(this.pan, this.panTarget, 1 - Math.exp(-delta * 13));
      this.cameraMoved = true;
      isMoving = true;
    } else if (this.pan !== this.panTarget) {
      this.pan = this.panTarget;
      this.cameraMoved = true;
    }

    if (this.night !== this.nightTarget) {
      const step = delta / NIGHT_FADE_SECONDS;
      this.night =
        this.nightTarget > this.night
          ? Math.min(this.night + step, this.nightTarget)
          : Math.max(this.night - step, this.nightTarget);
      this.applyNight();
      isMoving = true;
    }

    if (this.model.update(performance.now() / 1000)) isMoving = true;

    // The room stirs, its light wavers on the guitar's edge, and the view of
    // it leans after the pointer
    let isGazing = false;
    if (this.isAlive) {
      if (this.gaze.distanceToSquared(this.gazeTarget) > 1e-5) {
        this.gaze.lerp(this.gazeTarget, 1 - Math.exp(-delta * 4.5));
        isGazing = true;
      }
      this.room.animate(now);
      this.oldRoom?.animate(now);
      this.rim.intensity =
        this.rimLevel * lerp(1, this.room.accentGain, this.night);
      this.roomChanged = true;
    }

    if (this.cameraMoved) this.placeCamera();
    if (this.cameraMoved || this.roomChanged) {
      // The room starts almost in focus and melts away as the guitar arrives
      const focus = lerp(
        0.2,
        this.room.blur,
        this.cameraEase() - 0.4 * Math.sin(Math.PI * this.turn)
      );
      this.applyGrade();
      this.backdrop.setOld(this.oldRoomShare());
      this.freshenShadows(this.room);
      const view = this.roomView(now);
      this.backdrop.update(this.renderer, this.room.scene, view, focus);
      if (this.oldRoom) {
        this.freshenShadows(this.oldRoom);
        this.backdrop.update(
          this.renderer,
          this.oldRoom.scene,
          view,
          focus,
          true
        );
      }
    }

    this.renderer.setRenderTarget(null);
    this.renderer.clear();
    this.renderer.render(this.backdrop.scene, this.backdrop.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);

    if (this.cameraMoved) this.options.onLayout(this);
    if (!this.isCapturing) this.options.onFrame();
    this.cameraMoved = false;
    this.roomChanged = false;

    if (this.isCapturing) return;
    // Following the pointer is drawn every frame; the room on its own is not
    if (isMoving || isGazing) this.requestFrame();
    else if (this.isAlive) this.requestFrame(true);
    else this.restTimer = window.setTimeout(() => this.rest(), REST_MS);
  };

  /**
   * Where the pick is `t` of the way home after being let go. It never
   * dips below the strings on the way: it rises off them, crosses the guitar
   * in the air, comes down flat beside where it is kept and slides in.
   */
  private flyPick(t: number) {
    const { tip, turn, tuck: short } = this.pickRest;
    const from = this.pickFrom;
    // Just short of home, back along the pick's own length, a hair above
    // the wood
    const landX = tip.x - Math.sin(turn) * short;
    const landY = tip.y + Math.cos(turn) * short;
    const landZ = tip.z + 0.1;

    const air = Math.min(t / PICK_FLIGHT_SHARE, 1);
    const tuck = clamp((t - PICK_FLIGHT_SHARE) / (1 - PICK_FLIGHT_SHARE), 0, 1);
    const across = easeInOut(air);
    // Higher for a longer throw. It only loses height at the end of the
    // flight, once it is past the neck.
    const far = Math.hypot(landX - from.x, landY - from.y);
    const height = clamp(0.9 + far * 0.035, 1, 2.3);
    const slide = tuck * tuck * (3 - 2 * tuck);
    this.pickAt.set(
      lerp(lerp(from.x, landX, across), tip.x, slide),
      lerp(lerp(from.y, landY, across), tip.y, slide),
      lerp(
        lerp(from.z, landZ, air ** 4) + height * Math.sin(Math.PI * air),
        tip.z,
        slide
      )
    );
    // It turns to the way it is kept as it crosses, and lies down late
    this.pickLift = this.pickFromLift * (1 - across);
    const lying = clamp((air - 0.35) / 0.65, 0, 1);
    this.pickStand = this.pickFromStand * (1 - lying * lying * (3 - 2 * lying));
  }

  /** Slow to start, long to land */
  private easedIntro() {
    const t = this.intro;
    const smooth = t * t * (3 - 2 * t);
    return 1 - (1 - smooth) ** 2.4;
  }

  /**
   * How far the camera is along its path from the far view to the fretboard.
   * During a swap it backs off part of the way, to show the new guitar whole.
   */
  private cameraEase() {
    return this.easedIntro() - 0.5 * Math.sin(Math.PI * this.swap);
  }

  private placeCamera() {
    const eased = this.easedIntro();
    const group = this.model.group;

    // Changing hands. `half` climbs to a half, then comes back from minus a
    // half as the other guitar: the same twirl carried on, seen from the
    // front again instead of from behind.
    const turned = easeInOut(this.turn);
    const half = turned < 0.5 ? turned : turned - 1;
    const from = turned < 0.5 ? this.side : -this.side;
    // 1 half-way round. By then the guitar has given up its lean, so that it
    // is square to the camera when it is seen side-on.
    const upright = Math.sin(Math.PI * turned);
    const pose = this.poseQuaternion
      .setFromAxisAngle(Y_AXIS, this.recede * (1 - upright))
      .multiply(
        this.scratchQuaternion.setFromAxisAngle(X_AXIS, -LEAN * (1 - upright))
      );

    // The guitar turns over on its way in, pivoting about its middle. A swap
    // is one more full turn about the neck, changing hands a half turn.
    const remaining = 1 - eased;
    const roll =
      easeInOut(this.swap) * Math.PI * 2 + this.side * Math.PI * Math.abs(half);
    group.quaternion
      .copy(pose)
      .multiply(
        this.scratchQuaternion.setFromAxisAngle(X_AXIS, roll - 2.7 * remaining)
      )
      .multiply(
        this.scratchQuaternion.setFromAxisAngle(Y_AXIS, 0.8 * remaining)
      );
    group.position
      .copy(GUITAR_CENTRE)
      .applyQuaternion(group.quaternion)
      .negate()
      .add(this.scratch.copy(GUITAR_CENTRE).applyQuaternion(pose));
    // Round the nut, body downwards: the nut is where the two mirror images
    // meet, so nothing jumps when one takes over from the other
    this.mount.rotation.set(0, 0, -from * Math.PI * half);
    this.mirror.scale.x = this.side;
    this.mount.updateMatrixWorld(true);

    // Resting place: square on to the screen, at the chosen stretch of neck
    const rest = new THREE.Vector3(this.pan, 0, 0).applyQuaternion(
      this.finalQuaternion
    );
    const restX = rest.x * this.side;
    const restY = rest.y;
    rest.z += this.distance;
    // A touch below centre, under the chord name; on a short screen a touch
    // above, clear of the dock
    const nudge = this.height < 544 ? -0.035 : 0.02;
    rest.y += (this.height * nudge) / this.scale;

    // Starting place: far enough back to take in the whole instrument
    const far = Math.max(
      (GUITAR_LENGTH * 1.25) / (2 * HALF_FOV_TAN * this.camera.aspect),
      this.distance * 2
    );
    const start = GUITAR_CENTRE.clone().applyQuaternion(this.finalQuaternion);
    start.z += far;

    this.camera.position.lerpVectors(start, rest, this.cameraEase());
    this.camera.position.x *= this.side;

    if (this.turn > 0) {
      // The camera keeps hold of the stretch of neck it was on as the guitar
      // swings, and backs off to its middle to take in the whole turn
      const held = group.localToWorld(this.scratch.set(this.pan, 0, 0));
      this.camera.position.x += held.x - restX;
      this.camera.position.y += held.y - restY;
      const whole = group.localToWorld(this.scratch.copy(GUITAR_CENTRE));
      whole.z += TURN_DISTANCE;
      this.camera.position.lerp(whole, upright);
    }
    this.camera.quaternion.identity();
    this.camera.updateMatrixWorld(true);
  }

  dispose() {
    this.isDisposed = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.restTimer);
    this.options.canvas.removeEventListener(
      'webglcontextrestored',
      this.handleRestore
    );
    this.model.dispose();
    this.pick.geometry.dispose();
    for (const material of this.pick.material as THREE.MeshPhysicalMaterial[]) {
      material.map?.dispose();
      material.dispose();
    }
    this.room.dispose();
    this.oldRoom?.dispose();
    this.backdrop.dispose();
    this.environment.dispose();
    this.renderer.dispose();
  }
}

/** A plectrum, with its tip at the origin and its body along +y */
/**
 * The app's icon as it is printed on the pick: rings a shade darker, centred
 * high in the broad end. Drawn to the box the pick's outline fills, which is
 * how its faces are mapped.
 */
function pickPrint() {
  const width = 512;
  const height = Math.round((width * PICK_LENGTH) / (PICK_HALF_WIDTH * 2));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = PICK_COLOR;
    ctx.fillRect(0, 0, width, height);
    // The icon's own measures: a pick 57 by 69.5, rings 7 apart and 3 thick
    const across = width / 57;
    const down = height / 69.5;
    ctx.strokeStyle = PICK_INK;
    ctx.lineWidth = 3 * across;
    for (let ring = 0; ring < 5; ring++) {
      ctx.beginPath();
      ctx.ellipse(
        width / 2,
        29.5 * down,
        (5 + ring * 7) * across,
        (6 + ring * 8) * down,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  // A face's texture coordinates are its own x and y: the tip is at the
  // origin, and the broad end reaches PICK_LENGTH up from it
  texture.repeat.set(1 / (PICK_HALF_WIDTH * 2), 1 / PICK_LENGTH);
  texture.offset.set(0.5, 0);
  return texture;
}

function pickGeometry() {
  // The same outline as the pick in the logo, 40 by 46 units with the tip
  // at the bottom centre
  const k = PICK_LENGTH / 45;
  const at = (x: number, y: number): [number, number] => [
    (x - 20) * k,
    (45.5 - y) * k,
  ];
  const shape = new THREE.Shape();
  shape.moveTo(...at(20, 45.5));
  shape.bezierCurveTo(...at(14.5, 45.5), ...at(1.5, 23), ...at(1.5, 13));
  shape.bezierCurveTo(...at(1.5, 5), ...at(8.5, 0.5), ...at(20, 0.5));
  shape.bezierCurveTo(...at(31.5, 0.5), ...at(38.5, 5), ...at(38.5, 13));
  shape.bezierCurveTo(...at(38.5, 23), ...at(25.5, 45.5), ...at(20, 45.5));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geometry.translate(0, 0, -0.025);
  return geometry;
}
