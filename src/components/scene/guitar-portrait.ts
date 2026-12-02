import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GuitarLook } from './guitar-looks';
import { GuitarModel } from './guitar-model';

/**
 * Small pictures of the instruments, taken from the same models the scene
 * shows: the whole guitar from the front, head up and to the right, on a
 * see-through ground. They are for the sound menu, where each sits in a
 * coloured circle.
 */

/** Pixels a side. Shown at about a quarter of this, so it stays sharp. */
const SIZE = 224;
/** How far the guitar is turned from lying flat */
const TILT = 0.9;

export interface PortraitJob {
  key: string;
  look: GuitarLook;
}

/**
 * Take the pictures one at a time, leaving the page room to breathe between
 * them. `onReady` gets each as a PNG data URL. Returns a way to stop.
 */
export function takePortraits(
  jobs: PortraitJob[],
  onReady: (key: string, url: string) => void
) {
  let isStopped = false;
  let timer = 0;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  // Throws where WebGL is unavailable: the caller keeps its plain circles
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  const environment = pmrem.fromScene(studio, 0.04).texture;
  studio.dispose();
  pmrem.dispose();
  scene.environment = environment;
  scene.environmentIntensity = 0.95;
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(-40, 70, 90);
  scene.add(key);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  const box = new THREE.Box3();
  const centre = new THREE.Vector3();
  const size = new THREE.Vector3();

  const finish = () => {
    isStopped = true;
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  const next = (index: number) => {
    if (isStopped) return;
    const job = jobs[index];
    if (!job) {
      finish();
      return;
    }
    const model = new GuitarModel(job.look, 'sans-serif', true);
    // Head up and to the right, body down and to the left
    model.group.rotation.z = Math.PI + TILT;
    scene.add(model.group);
    model.group.updateMatrixWorld(true);

    box.setFromObject(model.group);
    box.getCenter(centre);
    box.getSize(size);
    const half = (Math.max(size.x, size.y) / 2) * 1.02;
    camera.left = -half;
    camera.right = half;
    camera.top = half;
    camera.bottom = -half;
    camera.position.set(centre.x, centre.y, 200);
    camera.lookAt(centre.x, centre.y, 0);
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);
    const url = canvas.toDataURL('image/png');
    scene.remove(model.group);
    model.dispose();
    onReady(job.key, url);
    timer = window.setTimeout(() => next(index + 1), 60);
  };
  timer = window.setTimeout(() => next(0), 0);

  return () => {
    if (isStopped) return;
    clearTimeout(timer);
    finish();
  };
}
