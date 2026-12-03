import * as THREE from 'three';

/**
 * Draws the room out of focus behind the guitar, and fades one room into
 * the next when the guitar changes.
 *
 * The room is rendered small, blurred in a few cheap passes and stretched
 * over the screen. That costs far less than a real depth-of-field effect,
 * which matters on a phone, and it only reruns when the camera moves.
 */

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Nine taps in five lookups, leaning on the GPU's own filtering
const BLUR = /* glsl */ `
  uniform sampler2D tMap;
  uniform vec2 uStep;
  varying vec2 vUv;
  // A bulb a pixel wide and twenty times brighter than the wall behind it
  // flashes as the camera moves across it. Capping how bright any one sample
  // can be keeps such lights glowing without the flashing.
  vec3 tap(vec2 uv) {
    return min(texture2D(tMap, uv).rgb, vec3(5.0));
  }
  void main() {
    vec3 sum = tap(vUv) * 0.227027;
    sum += tap(vUv + uStep * 1.384615) * 0.316216;
    sum += tap(vUv - uStep * 1.384615) * 0.316216;
    sum += tap(vUv + uStep * 3.230769) * 0.070270;
    sum += tap(vUv - uStep * 3.230769) * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const FINISH = /* glsl */ `
  uniform sampler2D tMap;
  uniform sampler2D tOld;
  uniform float uOld;
  uniform vec3 uWash;
  uniform float uWashAmount;
  uniform float uVignette;
  uniform float uExposure;
  // The stage within the picture, bottom to top: where it starts, how tall
  uniform vec2 uStage;
  varying vec2 vUv;
  void main() {
    vec3 color = texture2D(tMap, vUv).rgb;
    // One room giving way to another
    if (uOld > 0.0) color = mix(color, texture2D(tOld, vUv).rgb, uOld);
    color *= uExposure;
    // Pull everything towards one tone, so text over it stays readable
    color = mix(color, uWash, uWashAmount);
    // Measured across the stage, so it darkens the same corners whether or
    // not the picture runs on past them
    vec2 onStage = vec2(vUv.x, (vUv.y - uStage.x) / uStage.y);
    float edge = smoothstep(0.25, 0.85, length(onStage - 0.5));
    color *= 1.0 - uVignette * edge;
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // A gentle S-curve: deeper shadows and cleaner highlights, as a camera
    // would give, rather than an even wash of mid-tones
    vec3 graded = gl_FragColor.rgb;
    gl_FragColor.rgb = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.35);
    // A little noise hides the banding that smooth gradients show
    float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor.rgb += (noise - 0.5) / 128.0;
  }
`;

/**
 * Long edge of the room render, in pixels. Small, but large enough that a
 * room shown nearly in focus has edges to show.
 */
const ROOM_SIZE = 960;
/**
 * How far each blur round reaches, in texels of the half-size buffer. The
 * reaches were set for a 576 pixel render, so they grow with it: a room
 * fully out of focus is as soft as it ever was.
 */
const ROUNDS = [0.55, 1.0, 1.5, 2.0].map((reach) => (reach * ROOM_SIZE) / 576);

export class Backdrop {
  /** Draw this first, then the guitar over it */
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  private readonly room: THREE.WebGLRenderTarget;
  private readonly ping: THREE.WebGLRenderTarget;
  private readonly pong: THREE.WebGLRenderTarget;
  /** The room being left, kept while it fades out */
  private readonly old: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh;
  private readonly blurScene = new THREE.Scene();
  private readonly blur: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;

  constructor(renderer: THREE.WebGLRenderer) {
    // Bright lamps should stay bright through the blur, where supported
    const canFloat =
      renderer.capabilities.isWebGL2 &&
      (renderer.extensions.has('EXT_color_buffer_half_float') ||
        renderer.extensions.has('EXT_color_buffer_float'));
    const options: THREE.RenderTargetOptions = {
      type: canFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    };
    this.room = new THREE.WebGLRenderTarget(4, 4, {
      ...options,
      depthBuffer: true,
      samples: 4,
    });
    this.ping = new THREE.WebGLRenderTarget(4, 4, options);
    this.pong = new THREE.WebGLRenderTarget(4, 4, options);
    this.old = new THREE.WebGLRenderTarget(4, 4, options);

    const plane = new THREE.PlaneGeometry(2, 2);
    this.blur = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: BLUR,
      uniforms: {
        tMap: { value: null },
        uStep: { value: new THREE.Vector2() },
      },
      depthTest: false,
      depthWrite: false,
    });
    const blurQuad = new THREE.Mesh(plane, this.blur);
    blurQuad.frustumCulled = false;
    this.blurScene.add(blurQuad);

    this.finish = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FINISH,
      uniforms: {
        tMap: { value: this.pong.texture },
        tOld: { value: this.old.texture },
        uOld: { value: 0 },
        uWash: { value: new THREE.Color() },
        uWashAmount: { value: 0 },
        uVignette: { value: 0 },
        uExposure: { value: 1 },
        uStage: { value: new THREE.Vector2(0, 1) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(plane, this.finish);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /**
   * Size the room render for a stage of `width` by `height`, with `bleed`
   * more picture above and below it. The stage keeps the detail it would
   * have had alone.
   */
  setSize(width: number, height: number, bleed = 0) {
    const tall = height + bleed * 2;
    const scale = ROOM_SIZE / Math.max(width, height);
    const w = Math.max(Math.round(width * scale), 2);
    const h = Math.max(Math.round(tall * scale), 2);
    this.finish.uniforms.uStage.value.set(bleed / tall, height / tall);
    this.room.setSize(w, h);
    this.ping.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.pong.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.old.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }

  /** The tone the room is pulled towards, and how dark the corners go */
  setGrade(
    wash: THREE.Color,
    amount: number,
    vignette: number,
    exposure: number
  ) {
    this.finish.uniforms.uWash.value.copy(wash);
    this.finish.uniforms.uWashAmount.value = amount;
    this.finish.uniforms.uVignette.value = vignette;
    this.finish.uniforms.uExposure.value = exposure;
  }

  /** How much of the room being left still shows, from 1 down to 0 */
  setOld(amount: number) {
    this.finish.uniforms.uOld.value = amount;
  }

  /**
   * Render a room and blur it. `focus` runs from 0, nearly sharp, to 1,
   * fully out of focus. Pass `isOld` for the room being faded out.
   */
  update(
    renderer: THREE.WebGLRenderer,
    room: THREE.Scene,
    camera: THREE.Camera,
    focus: number,
    isOld = false
  ) {
    renderer.setRenderTarget(this.room);
    renderer.clear();
    renderer.render(room, camera);

    const result = isOld ? this.old : this.pong;
    const { width, height } = this.ping;
    let source = this.room.texture;
    for (const reach of ROUNDS) {
      const spread = reach * (0.12 + 0.88 * focus);
      this.blur.uniforms.tMap.value = source;
      this.blur.uniforms.uStep.value.set(spread / width, 0);
      renderer.setRenderTarget(this.ping);
      renderer.render(this.blurScene, this.camera);

      this.blur.uniforms.tMap.value = this.ping.texture;
      this.blur.uniforms.uStep.value.set(0, spread / height);
      renderer.setRenderTarget(result);
      renderer.render(this.blurScene, this.camera);
      source = result.texture;
    }
    renderer.setRenderTarget(null);
  }

  dispose() {
    this.room.dispose();
    this.ping.dispose();
    this.pong.dispose();
    this.old.dispose();
    this.blur.dispose();
    this.finish.dispose();
    this.quad.geometry.dispose();
  }
}
