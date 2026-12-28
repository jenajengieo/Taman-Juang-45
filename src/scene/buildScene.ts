import * as THREE from 'three';
import { createRng } from './prng';
import { createTextureFactory } from './textures';
import { buildExtrudedSignText } from './lettering';

export type LightingMode = 'pagi' | 'siang' | 'sore' | 'malam';

export interface CameraPreset {
  id: string;
  label: string;
  keyHint: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Atas',
    keyHint: '1',
    position: [0, 56, 78],
    target: [0, 2, -6],
  },
  {
    id: 'front',
    label: 'Depan',
    keyHint: '2',
    position: [0, 3.6, 30],
    target: [0, 7.5, -14],
  },
  {
    id: 'statue',
    label: 'Patung',
    keyHint: '3',
    position: [5.5, 4.6, 8.2],
    target: [0, 4.8, -1.5],
  },
  {
    id: 'lettering',
    label: 'Tulisan 3D',
    keyHint: '4',
    position: [-31, 3.2, 29],
    target: [-31, 3.1, 13],
  },
  {
    id: 'left-garden',
    label: 'Taman Kiri',
    keyHint: '5',
    position: [-20, 4.5, 11],
    target: [-33, 2.2, -4],
  },
  {
    id: 'right-garden',
    label: 'Taman Kanan',
    keyHint: '6',
    position: [22, 4.5, 10],
    target: [39, 2.0, -6],
  },
];

// Color palette faithful to the Blender Python script
const RED = 0xc0302a;
const GREY = 0x8d8f94;
const GREEN = 0x2c8a55;
const ORANGE = 0xe8942e;
const YELLOW = 0xe7b73a;

interface AnimatedTree {
  crown: THREE.Group;
  phase: number;
  speed: number;
  amp: number;
}

interface MovingCar {
  group: THREE.Group;
  dir: number;
  speed: number;
  xLimit: number;
  headlightMats: THREE.MeshStandardMaterial[];
}

interface WalkingVisitor {
  group: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  phase: number;
  speed: number;
  mode: 'ring' | 'line-x' | 'line-z';
  // ring params
  cx?: number;
  cz?: number;
  radius?: number;
  angle?: number;
  dir: number;
  // line params
  fixedCoord?: number;
  min?: number;
  max?: number;
  pos?: number;
  baseY: number;
}

export interface MonumentSceneHandle {
  scene: THREE.Scene;
  setLightingMode: (mode: LightingMode) => void;
  update: (elapsed: number, delta: number, animate: boolean) => void;
  dispose: () => void;
  stats: {
    trees: number;
    bushes: number;
    pillars: number;
    visitors: number;
  };
}

export function buildMonumentScene(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): MonumentSceneHandle {
  const scene = new THREE.Scene();
  const rng = createRng(11);
  const texFactory = createTextureFactory(maxAnisotropy);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const getMat = (
    color: number,
    roughness = 0.8,
    metalness = 0.0,
    extra?: Partial<THREE.MeshStandardMaterialParameters>,
  ): THREE.MeshStandardMaterial => {
    if (!extra) {
      const key = `${color}_${roughness}_${metalness}`;
      const existing = matCache.get(key);
      if (existing) return existing;
      const m = trackMat(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
      matCache.set(key, m);
      return m;
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        ...extra,
      }),
    );
  };

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    parent: THREE.Object3D = scene,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  };

  const boxGeo = (w: number, h: number, d: number) => trackGeo(new THREE.BoxGeometry(w, h, d));

  const addBox = (
    w: number,
    h: number,
    d: number,
    matOrColor: number | THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = scene,
    castShadow = true,
    receiveShadow = true,
  ) => {
    const mat = typeof matOrColor === 'number' ? getMat(matOrColor) : matOrColor;
    const mesh = addMesh(boxGeo(w, h, d), mat, parent, castShadow, receiveShadow);
    mesh.position.set(x, y, z);
    return mesh;
  };

  const addCone = (
    rb: number,
    rt: number,
    h: number,
    matOrColor: number | THREE.Material,
    x: number,
    y: number,
    z: number,
    n = 16,
    ry = 0,
    parent: THREE.Object3D = scene,
  ) => {
    const mat = typeof matOrColor === 'number' ? getMat(matOrColor) : matOrColor;
    const mesh = addMesh(
      trackGeo(new THREE.CylinderGeometry(rt, rb, h, n)),
      mat,
      parent,
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    return mesh;
  };

  const addPlane = (
    w: number,
    d: number,
    x: number,
    y: number,
    z: number,
    matOrColor: number | THREE.Material,
    polyOffset = false,
  ) => {
    const mat = typeof matOrColor === 'number' ? getMat(matOrColor, 0.9, 0.0) : matOrColor;
    if (polyOffset && mat instanceof THREE.MeshStandardMaterial) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -1;
    }
    const geo = trackGeo(new THREE.PlaneGeometry(w, d));
    geo.rotateX(-Math.PI / 2);
    const mesh = addMesh(geo, mat, scene, false, true);
    mesh.position.set(x, y, z);
    return mesh;
  };

  const addDisc = (
    r: number,
    matOrColor: number | THREE.Material,
    x: number,
    y: number,
    z: number,
    n = 48,
    parent: THREE.Object3D = scene,
  ) => {
    const mat = typeof matOrColor === 'number' ? getMat(matOrColor, 0.85, 0.0) : matOrColor;
    const geo = trackGeo(new THREE.CircleGeometry(r, n));
    geo.rotateX(-Math.PI / 2);
    const mesh = addMesh(geo, mat, parent, false, true);
    mesh.position.set(x, y, z);
    return mesh;
  };

  const _up = new THREE.Vector3(0, 1, 0);
  const addBeam = (
    a: [number, number, number],
    b: [number, number, number],
    r: number,
    matOrColor: number | THREE.Material,
    parent: THREE.Object3D = scene,
    segments = 10,
  ) => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const dir = new THREE.Vector3().subVectors(B, A);
    const len = dir.length();
    const mat = typeof matOrColor === 'number' ? getMat(matOrColor, 0.65, 0.2) : matOrColor;
    const mesh = addMesh(
      trackGeo(new THREE.CylinderGeometry(r, r, len, segments)),
      mat,
      parent,
    );
    mesh.position.copy(A).add(B).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(_up, dir.normalize());
    return mesh;
  };

  // ---------- Sky textures & lighting rig ----------
  const skyPagi = texFactory.createSkyTexture('#6898d4', '#a8cceb', '#f7dec8', false);
  const skySiang = texFactory.createSkyTexture('#3b7ec7', '#7fb8ec', '#cce4f7', false);
  const skySore = texFactory.createSkyTexture('#2f3b6e', '#c86a4c', '#f2b880', false);
  const skyMalam = texFactory.createSkyTexture('#090f20', '#111d38', '#1d2d4e', true);

  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.8);
  sunLight.position.set(42, 66, 48);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 200;
  sunLight.shadow.camera.left = -70;
  sunLight.shadow.camera.right = 70;
  sunLight.shadow.camera.top = 70;
  sunLight.shadow.camera.bottom = -70;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);
  sunLight.target.position.set(0, 0, -4);

  const hemiLight = new THREE.HemisphereLight(0xaad2ff, 0x5c6943, 0.95);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0xc2dcff, 0.55);
  fillLight.position.set(-40, 28, -32);
  scene.add(fillLight);

  // Night architectural accent lights (off in daytime, softly lit at sunset, vibrant at night)
  const nightLights: THREE.PointLight[] = [];
  const addNightLight = (color: number, x: number, y: number, z: number, distance: number) => {
    const pl = new THREE.PointLight(color, 0, distance, 1.8);
    pl.position.set(x, y, z);
    scene.add(pl);
    nightLights.push(pl);
    return pl;
  };
  addNightLight(0xffcf87, 0, 8.5, -21, 36); // Bamboo base warm uplight
  addNightLight(0x88f5c8, 0, 14, -24, 30); // Bamboo spire tint uplight
  addNightLight(0xffdfb0, -31, 4.5, 16, 22); // Sign wall wash
  addNightLight(0xffc978, -8, 4.5, 14.5, 16); // Entrance gate lamp
  addNightLight(0xffebd0, 0, 5.5, 2, 24); // Gentle central plaza glow at night

  const statueNightLight = new THREE.SpotLight(0xffebd0, 0, 26, Math.PI / 5, 0.6, 1.5);
  statueNightLight.position.set(2, 10, 6.5);
  statueNightLight.target.position.set(0, 4.2, -1.5);
  scene.add(statueNightLight);
  scene.add(statueNightLight.target);

  // ---------- Ground, grass, soil, road ----------
  const outerGroundMat = getMat(0x6d6148, 0.95, 0.0);
  addPlane(520, 440, 0, -0.08, -10, outerGroundMat); // extended perimeter blends into fog

  const soilTex = texFactory.createGrassTexture(0x7a6a4a, 24, 18);
  addPlane(260, 200, 0, -0.05, -10, getMat(0xffffff, 0.95, 0.0, { map: soilTex }));

  const grassMat = getMat(0xffffff, 0.92, 0.0, {
    map: texFactory.createGrassTexture(0x5d8a38, 6, 7),
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const grassZones: [number, number, number, number][] = [
    [-33, -8, 28, 34],
    [33, -10, 28, 36],
    [-33, -30, 30, 10],
    [33, -30, 30, 10],
    // Subtle outer park lawns behind perimeter so no harsh horizon cut
    [0, -68, 240, 62],
    [-92, -10, 90, 90],
    [92, -10, 90, 90],
  ];
  for (const [x, z, w, d] of grassZones) {
    addPlane(w, d, x, 0.0, z, grassMat);
  }

  const dirtMat = getMat(0x5a4a34, 0.96, 0.0, {
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const [x, z, w, d] of [
    [-42, 2, 10, 8],
    [44, 5, 8, 7],
    [24, -26, 9, 6],
    [-24, -26, 9, 6],
  ]) {
    addPlane(w, d, x, 0.015, z, dirtMat);
  }

  // Street & dashed lines
  const asphaltTex = texFactory.createAsphaltTexture(28, 2);
  addPlane(340, 14, 0, 0.02, 29, getMat(0xffffff, 0.88, 0.0, { map: asphaltTex }), true);
  addBox(340, 0.3, 0.7, getMat(0xcfcfcf, 0.82, 0.0), 0, 0.15, 21.6, scene, false, true);
  addBox(340, 0.3, 0.7, getMat(0xcfcfcf, 0.82, 0.0), 0, 0.15, 36.2, scene, false, true);
  const laneMarkMat = getMat(0xe8e8e8, 0.75, 0.0);
  for (let x = -80; x <= 80; x += 10) {
    addPlane(4, 0.25, x, 0.035, 29, laneMarkMat, true);
  }

  // ---------- Street lamps (for evening/night realism) ----------
  const lampBulbMats: THREE.MeshStandardMaterial[] = [];
  const poleMat = getMat(0x283038, 0.45, 0.75);
  const lampXs = [-46, -24, -2, 20, 42];
  for (const lx of lampXs) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, 20.6);
    addCone(0.18, 0.12, 0.6, poleMat, 0, 0.3, 0, 10, 0, lamp);
    addCone(0.09, 0.06, 5.2, poleMat, 0, 3.0, 0, 10, 0, lamp);
    addBeam([0, 5.4, 0], [0, 5.9, 1.5], 0.06, poleMat, lamp, 8);
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff5d8,
        emissive: 0xffc970,
        emissiveIntensity: 0.0,
        roughness: 0.2,
      }),
    );
    lampBulbMats.push(bulbMat);
    const bulb = addMesh(trackGeo(new THREE.BoxGeometry(0.45, 0.14, 0.75)), bulbMat, lamp, false, false);
    bulb.position.set(0, 5.82, 1.65);
    scene.add(lamp);
  }

  // ---------- Central plaza ----------
  const plazaCheckerTex = texFactory.createCheckerTexture(0x8c8388, 0xb7968f, 32 / 1.2, 17 / 1.2);
  addPlane(32, 17, 0, 0.05, 4.5, getMat(0xffffff, 0.78, 0.02, { map: plazaCheckerTex }), true);
  // Subtle plaza border trim
  addBox(32.4, 0.08, 0.4, getMat(0x6d686c, 0.85, 0.0), 0, 0.04, 13.0, scene, false, true);
  addDisc(5, getMat(0x85817a, 0.82, 0.0), 0, 0.068, 8.5, 48);
  const curbRingGeo = trackGeo(new THREE.RingGeometry(4.85, 5.18, 48));
  curbRingGeo.rotateX(-Math.PI / 2);
  const curbRing = addMesh(curbRingGeo, getMat(0xc4bfb6, 0.75, 0.0), scene, false, true);
  curbRing.position.set(0, 0.075, 8.5);

  // Polished black marble slab under statue (STATUE_POS = 0.0, -1.5)
  const marbleSlabMat = getMat(0x1c1c20, 0.22, 0.25);
  addPlane(10, 9, 0, 0.085, -1.5, marbleSlabMat, true);
  addBox(10.3, 0.09, 9.3, getMat(0x3a383e, 0.55, 0.15), 0, 0.04, -1.5, scene, false, true);

  const contactShadowTex = texFactory.createContactShadowTexture();
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  const statueShadowGeo = trackGeo(new THREE.PlaneGeometry(7.2, 6.2));
  statueShadowGeo.rotateX(-Math.PI / 2);
  const statueShadow = new THREE.Mesh(statueShadowGeo, contactShadowMat);
  statueShadow.position.set(0, 0.092, -1.5);
  scene.add(statueShadow);

  const walkerShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.35,
    }),
  );

  // ---------- Monument: stairs, red wings, platform, bamboo spires ----------
  const stepMat = getMat(0x75757a, 0.84, 0.04);
  const redMat = getMat(RED, 0.72, 0.05);
  const greyMat = getMat(GREY, 0.8, 0.04);
  const orangeRoofMat = getMat(0xe08a3a, 0.65, 0.08);

  for (let i = 0; i < 10; i++) {
    const h = 0.38 * (i + 1);
    addBox(12, h, 0.9, stepMat, 0, h / 2, -7.5 - i * 0.9);
    // Subtle light nosing trim on each step for legibility
    addBox(12.02, 0.04, 0.08, getMat(0x9a9aa0, 0.72, 0.05), 0, h - 0.02, -7.08 - i * 0.9, scene, false, true);
  }
  addBox(0.6, 3.4, 9, redMat, -6.3, 1.7, -12);
  addBox(0.6, 3.4, 9, redMat, 6.3, 1.7, -12);
  addBox(1.2, 2.6, 9, greyMat, -7, 1.3, -12);
  addBox(1.2, 2.6, 9, greyMat, 7, 1.3, -12);

  for (const x of [-11.5, 11.5]) {
    addBox(7, 4.3, 11, redMat, x, 2.15, -20.5);
    addBox(1.6, 2.6, 0.25, getMat(0x24201f, 0.88, 0.1), x, 1.3, -14.96);
    // Door frame accent
    addBox(1.9, 0.18, 0.36, orangeRoofMat, x, 2.68, -14.96);
    addBox(7.4, 0.3, 11.4, orangeRoofMat, x, 4.4, -20.5);
    // Subtle parapet trim
    addBox(7.1, 0.22, 11.1, getMat(0x6e2420, 0.78, 0.05), x, 0.11, -20.5);
  }

  addBox(40, 0.6, 16, greyMat, 0, 3.5, -27);
  // Support plinth walls under upper platform so nothing looks thin from rear/side angles
  addBox(39.4, 3.2, 15.2, getMat(0x6a6c72, 0.86, 0.02), 0, 1.6, -27.2);

  addCone(8.4, 8.2, 0.5, greyMat, 0, 3.55, -24, 48);
  const terraCheckerTex = texFactory.createCheckerTexture(0xc9654b, 0xa84a38, 6, 6, 0x6b2f23);
  addDisc(7.8, getMat(0xffffff, 0.76, 0.04, { map: terraCheckerTex }), 0, 3.83, -24, 48);
  addCone(8.3, 8.3, 0.6, getMat(0xd23a2e, 0.68, 0.08), 0, 4.1, -24, 48);
  // Cutout look via raised inner ring
  addDisc(7.72, getMat(0xffffff, 0.76, 0.04, { map: terraCheckerTex }), 0, 4.41, -24, 48);
  addCone(4.8, 4.8, 2.4, getMat(0x9a9c9f, 0.72, 0.08), 0, 5.0, -24, 32);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    const rib = addBox(0.9, 2.4, 0.45, redMat, Math.sin(a) * 4.8, 5.0, -24 + Math.cos(a) * 4.8);
    rib.rotation.y = a;
  }

  // Three iconic green bamboo spires (Bambu Runcing)
  const bambooTex = texFactory.createBambooTexture(0x4d7a3a);
  const bambooMat = getMat(0xffffff, 0.56, 0.06, { map: bambooTex });
  const bambooNodeMat = getMat(0x6b9a4a, 0.5, 0.08);
  const bambooTipMat = getMat(0x76a256, 0.48, 0.08);

  const bambooSpecs: [number, number][] = [
    [-1.6, 17],
    [0, 21],
    [1.9, 13],
  ];
  for (const [bx, bh] of bambooSpecs) {
    addCone(0.95, 0.85, bh, bambooMat, bx, 6.2 + bh / 2, -24.5, 18);
    for (let y = 3; y < bh; y += 4) {
      addCone(1.06, 1.06, 0.3, bambooNodeMat, bx, 6.2 + y, -24.5, 18);
    }
    // Sharpened Bambu Runcing bevel cap
    const tip = addCone(0.84, 0.08, 2.1, bambooTipMat, bx, 6.2 + bh + 1.02, -24.5, 18);
    tip.rotation.z = bx < 0 ? 0.06 : bx > 0 ? -0.06 : 0;
  }

  // 18 radiating teal-green fan beams at base of bamboo
  const fanMat = getMat(0x2aa58c, 0.42, 0.38);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const cx = Math.sin(a) * 3.2;
    const cz = -24.5 + Math.cos(a) * 3.2;
    addBeam(
      [cx, 6.1, cz],
      [cx * 1.45, 8.4, -24.5 + (cz + 24.5) * 1.45],
      0.075,
      fanMat,
      scene,
      8,
    );
  }

  // ---------- Composite Bronze Statue of Ir. Soekarno ----------
  const statueGroup = new THREE.Group();
  statueGroup.position.set(0, 0, -1.5);
  scene.add(statueGroup);

  const bronzeMat = getMat(0x9b6a2f, 0.32, 0.78);
  const bronzeDarkMat = getMat(0x6c481f, 0.38, 0.75);
  const graniteMat = getMat(0x1b1b1f, 0.28, 0.22);
  const graniteTrimMat = getMat(0x2f2f36, 0.42, 0.18);
  const capMat = getMat(0x231b12, 0.65, 0.08);

  // Pedestal (stepped black granite with trim)
  addBox(4.7, 0.3, 3.7, graniteTrimMat, 0, 0.15, 0, statueGroup);
  addBox(4.2, 2.0, 3.2, graniteMat, 0, 1.1, 0, statueGroup);
  addBox(4.45, 0.18, 3.45, graniteTrimMat, 0, 2.08, 0, statueGroup);

  // Engraved gold nameplate & red relief panel
  const nameplateTex = texFactory.createNameplateTexture();
  const plaqueMat = getMat(0xffffff, 0.28, 0.68, { map: nameplateTex });
  addBox(1.42, 0.9, 0.1, plaqueMat, -0.82, 1.62, 1.64, statueGroup);
  const reliefTex = texFactory.createReliefTexture();
  const reliefMat = getMat(0xffffff, 0.52, 0.25, { map: reliefTex });
  addBox(1.22, 0.82, 0.1, reliefMat, 0.82, 1.05, 1.64, statueGroup);

  // Sculpted Soekarno figure
  const fig = new THREE.Group();
  const S = 1.15;
  fig.position.set(0, 2.17, 0);
  statueGroup.add(fig);

  addBox(2.2 * S, 0.16 * S, 1.45 * S, bronzeDarkMat, 0, 0.08 * S, 0, fig);

  for (const side of [-1, 1]) {
    addBox(0.58 * S, 2.55 * S, 0.56 * S, bronzeMat, side * 0.4 * S, 1.38 * S, 0, fig);
    addBox(0.52 * S, 0.24 * S, 0.86 * S, bronzeDarkMat, side * 0.4 * S, 0.2 * S, 0.18 * S, fig);
  }
  addBox(1.66 * S, 0.24 * S, 0.94 * S, bronzeDarkMat, 0, 2.7 * S, 0, fig);
  addBox(0.32 * S, 0.26 * S, 0.08 * S, getMat(0xd4a44d, 0.25, 0.85), 0, 2.7 * S, 0.48 * S, fig);

  addBox(1.7 * S, 1.98 * S, 0.9 * S, bronzeMat, 0, 3.72 * S, 0, fig);
  addBox(1.94 * S, 0.42 * S, 0.92 * S, bronzeMat, 0, 4.52 * S, 0, fig);
  addBox(0.32 * S, 0.72 * S, 0.1 * S, bronzeDarkMat, 0, 4.24 * S, 0.46 * S, fig);
  for (const side of [-1, 1]) {
    addBox(0.38 * S, 0.28 * S, 0.08 * S, bronzeDarkMat, side * 0.48 * S, 4.02 * S, 0.45 * S, fig);
  }

  // Left arm lowered slightly bent
  addBeam([-0.96 * S, 4.5 * S, 0], [-1.14 * S, 3.65 * S, 0.08 * S], 0.21 * S, bronzeMat, fig, 12);
  addBeam([-1.14 * S, 3.65 * S, 0.08 * S], [-1.12 * S, 2.86 * S, 0.16 * S], 0.18 * S, bronzeMat, fig, 12);
  const leftHand = addMesh(trackGeo(new THREE.SphereGeometry(0.18 * S, 12, 10)), bronzeMat, fig);
  leftHand.position.set(-1.12 * S, 2.72 * S, 0.18 * S);

  // Right arm raised in waving / proclamation gesture
  addBeam([0.92 * S, 4.5 * S, 0], [1.34 * S, 5.25 * S, 0.14 * S], 0.21 * S, bronzeMat, fig, 12);
  addBeam([1.34 * S, 5.25 * S, 0.14 * S], [1.56 * S, 6.08 * S, 0.22 * S], 0.18 * S, bronzeMat, fig, 12);
  const rightHand = addMesh(trackGeo(new THREE.BoxGeometry(0.28 * S, 0.42 * S, 0.14 * S)), bronzeMat, fig);
  rightHand.position.set(1.59 * S, 6.26 * S, 0.23 * S);
  rightHand.rotation.z = -0.18;

  // Neck, head & iconic black peci cap
  addCone(0.24 * S, 0.22 * S, 0.34 * S, bronzeMat, 0, 4.78 * S, 0, 14, 0, fig);
  const head = addMesh(trackGeo(new THREE.SphereGeometry(0.47 * S, 24, 20)), bronzeMat, fig);
  head.position.set(0, 5.18 * S, 0.02 * S);
  head.scale.set(0.92, 1.06, 0.98);
  addBox(0.12 * S, 0.2 * S, 0.16 * S, bronzeMat, 0, 5.16 * S, 0.43 * S, fig);
  const cap = addCone(0.49 * S, 0.43 * S, 0.44 * S, capMat, 0, 5.62 * S, -0.02 * S, 24, 0, fig);
  cap.rotation.x = -0.1;

  // ---------- 3D Lettering Wall "MONUMEN JUANG 45" ----------
  addBox(32, 1.3, 0.9, getMat(0x7d786f, 0.85, 0.02), -31, 0.65, 13);
  addBox(32.4, 0.22, 1.12, getMat(0x2b2a28, 0.72, 0.08), -31, 1.36, 13);
  addBox(30.4, 3.4, 0.5, getMat(0x23262b, 0.78, 0.1), -31, 3.1, 12.9);

  const letterMat = getMat(0xf4f4f0, 0.42, 0.08);
  const signGroup = buildExtrudedSignText('MONUMEN JUANG 45', 28.2, 2.25, 0.24, letterMat);
  signGroup.position.set(-31, 3.1, 13.26);
  scene.add(signGroup);

  // Right front low stone wall
  addBox(32, 0.9, 0.7, getMat(0x7d786f, 0.86, 0.02), 32, 0.45, 13);

  // ---------- Pagar Keliling Taman (Perimeter Fence) ----------
  const fenceWallMat = getMat(0x9a958c, 0.85, 0.02);
  const fenceCapMat = getMat(0x52504c, 0.76, 0.06);
  const fencePillarMat = getMat(0xc4bfb5, 0.78, 0.04);
  const fenceTrimMat = getMat(RED, 0.68, 0.06);
  const fenceIronMat = getMat(0x262d32, 0.42, 0.72);

  const fencePillarPos: [number, number][] = [];
  const fencePicketTransforms: { x: number; z: number; yBase: number; h: number }[] = [];

  const addFenceRun = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    hasBaseWall: boolean,
    pillarStep = 6.5,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    const isHorizontal = Math.abs(dx) >= Math.abs(dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;

    if (hasBaseWall) {
      addBox(
        isHorizontal ? len : 0.56,
        0.9,
        isHorizontal ? 0.56 : len,
        fenceWallMat,
        mx,
        0.45,
        mz,
      );
      addBox(
        isHorizontal ? len + 0.08 : 0.68,
        0.12,
        isHorizontal ? 0.68 : len + 0.08,
        fenceCapMat,
        mx,
        0.94,
        mz,
      );
    } else {
      // Coping strip atop existing right-front stone wall
      addBox(
        isHorizontal ? len + 0.08 : 0.82,
        0.12,
        isHorizontal ? 0.82 : len + 0.08,
        fenceCapMat,
        mx,
        0.94,
        mz,
      );
    }

    // Top and bottom wrought-iron horizontal rails
    for (const ry of [1.18, 2.02]) {
      addBox(
        isHorizontal ? len : 0.09,
        0.09,
        isHorizontal ? 0.09 : len,
        fenceIronMat,
        mx,
        ry,
        mz,
      );
    }

    // Evenly spaced masonry pillars
    const numBays = Math.max(1, Math.round(len / pillarStep));
    for (let i = 0; i <= numBays; i++) {
      const t = i / numBays;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      // Avoid stacking duplicate corner pillars
      if (!fencePillarPos.some(([ex, ez]) => Math.hypot(ex - px, ez - pz) < 0.5)) {
        fencePillarPos.push([px, pz]);
      }
      // Vertical iron pickets inside each bay
      if (i < numBays) {
        const nx = x1 + dx * ((i + 1) / numBays);
        const nz = z1 + dz * ((i + 1) / numBays);
        const bayLen = Math.hypot(nx - px, nz - pz);
        const numPickets = Math.max(2, Math.floor((bayLen - 0.8) / 0.52));
        for (let k = 1; k <= numPickets; k++) {
          const u = k / (numPickets + 1);
          fencePicketTransforms.push({
            x: px + (nx - px) * u,
            z: pz + (nz - pz) * u,
            yBase: 1.0,
            h: 1.16,
          });
        }
      }
    }
  };

  // Enclose entire park perimeter (-52..52 on X, -40..13 on Z)
  addFenceRun(-52, 13, -47, 13, true, 5);    // Front-left corner linking to sign wall
  addFenceRun(16, 13, 48, 13, false, 6.4);   // Front-right atop existing stone wall
  addFenceRun(48, 13, 52, 13, true, 4);      // Front-right corner extension
  addFenceRun(52, 13, 52, -40, true, 6.6);   // Right side
  addFenceRun(52, -40, -52, -40, true, 6.5); // Rear side
  addFenceRun(-52, -40, -52, 13, true, 6.6); // Left side

  // Instanced fence pillars (body + red accent band + dark pyramid cap)
  const fpBodyGeo = boxGeo(0.76, 2.28, 0.76);
  const fpTrimGeo = boxGeo(0.84, 0.16, 0.84);
  const fpCapGeo = trackGeo(new THREE.ConeGeometry(0.64, 0.34, 4));
  const fpBodyInst = new THREE.InstancedMesh(fpBodyGeo, fencePillarMat, fencePillarPos.length);
  const fpTrimInst = new THREE.InstancedMesh(fpTrimGeo, fenceTrimMat, fencePillarPos.length);
  const fpCapInst = new THREE.InstancedMesh(fpCapGeo, fenceCapMat, fencePillarPos.length);
  fpBodyInst.castShadow = true;
  fpBodyInst.receiveShadow = true;
  fpTrimInst.castShadow = true;
  fpCapInst.castShadow = true;

  const fenceDummy = new THREE.Object3D();
  for (let i = 0; i < fencePillarPos.length; i++) {
    const [fx, fz] = fencePillarPos[i];
    fenceDummy.position.set(fx, 1.14, fz);
    fenceDummy.rotation.set(0, 0, 0);
    fenceDummy.scale.set(1, 1, 1);
    fenceDummy.updateMatrix();
    fpBodyInst.setMatrixAt(i, fenceDummy.matrix);

    fenceDummy.position.set(fx, 2.08, fz);
    fenceDummy.updateMatrix();
    fpTrimInst.setMatrixAt(i, fenceDummy.matrix);

    fenceDummy.position.set(fx, 2.42, fz);
    fenceDummy.rotation.set(0, Math.PI / 4, 0);
    fenceDummy.updateMatrix();
    fpCapInst.setMatrixAt(i, fenceDummy.matrix);
  }
  fpBodyInst.instanceMatrix.needsUpdate = true;
  fpTrimInst.instanceMatrix.needsUpdate = true;
  fpCapInst.instanceMatrix.needsUpdate = true;
  fpBodyInst.computeBoundingSphere();
  fpTrimInst.computeBoundingSphere();
  fpCapInst.computeBoundingSphere();
  scene.add(fpBodyInst, fpTrimInst, fpCapInst);

  // Instanced wrought-iron vertical pickets
  const picketGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 1, 6));
  const picketInst = new THREE.InstancedMesh(picketGeo, fenceIronMat, fencePicketTransforms.length);
  picketInst.castShadow = true;
  for (let i = 0; i < fencePicketTransforms.length; i++) {
    const p = fencePicketTransforms[i];
    fenceDummy.position.set(p.x, p.yBase + p.h / 2, p.z);
    fenceDummy.rotation.set(0, 0, 0);
    fenceDummy.scale.set(1, p.h, 1);
    fenceDummy.updateMatrix();
    picketInst.setMatrixAt(i, fenceDummy.matrix);
  }
  picketInst.instanceMatrix.needsUpdate = true;
  picketInst.computeBoundingSphere();
  scene.add(picketInst);

  // ---------- Helper builders for pillars, rails, benches ----------
  const pillarBaseMat = getMat(ORANGE, 0.68, 0.05);
  const pillarCapMat = getMat(GREEN, 0.64, 0.05);
  const railMat = getMat(GREEN, 0.58, 0.15);

  const pillarPositions: [number, number][] = [];
  const addPillar = (x: number, z: number) => {
    pillarPositions.push([x, z]);
  };
  const addRail = (x1: number, z1: number, x2: number, z2: number) => {
    addBeam([x1, 1.05, z1], [x2, 1.05, z2], 0.09, railMat, scene, 8);
  };

  const addBench = (x: number, z: number, colorHex: number, yBase = 0, ry = 0) => {
    const bench = new THREE.Group();
    bench.position.set(x, yBase, z);
    bench.rotation.y = ry;
    const seatMat = getMat(colorHex, 0.68, 0.05);
    const legMat = getMat(0x2d3238, 0.45, 0.65);
    addBox(1.8, 0.12, 0.58, seatMat, 0, 0.44, 0, bench);
    addBox(1.8, 0.28, 0.08, seatMat, 0, 0.68, -0.26, bench);
    for (const sx of [-0.72, 0.72]) {
      addBox(0.1, 0.42, 0.48, legMat, sx, 0.21, 0, bench);
    }
    scene.add(bench);
  };

  // ---------- Left garden: ring path, water tank, benches ----------
  const LC: [number, number] = [-32, -4];
  const ringPaverTex = texFactory.createBrickTexture(0x7b7980, 0x6d6b73, 14, 14);
  const ringGeo = trackGeo(new THREE.RingGeometry(9.4, 13.6, 64, 2));
  ringGeo.rotateX(-Math.PI / 2);
  // Planar UV mapping matching Blender script
  const posAttr = ringGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    uvArr[i * 2] = posAttr.getX(i) / (2 * 13.6) + 0.5;
    uvArr[i * 2 + 1] = posAttr.getZ(i) / (2 * 13.6) + 0.5;
  }
  ringGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  const ringMat = getMat(0xffffff, 0.88, 0.0, {
    map: ringPaverTex,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const ringMesh = addMesh(ringGeo, ringMat, scene, false, true);
  ringMesh.position.set(LC[0], 0.06, LC[1]);

  addPlane(
    5,
    4,
    -17,
    0.06,
    -4,
    getMat(0xffffff, 0.88, 0.0, { map: texFactory.createBrickTexture(0x7b7980, 0x6d6b73, 5 / 1.6, 4 / 0.9) }),
    true,
  );

  for (const R of [9, 14]) {
    const pts: [number, number][] = [];
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      pts.push([LC[0] + R * Math.cos(ang), LC[1] + R * Math.sin(ang)]);
    }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const gap = R === 14 && i === 0;
      if (!gap) addPillar(p[0], p[1]);
      const q = pts[(i + 1) % 24];
      if (!(R === 14 && (i === 0 || i === 23))) {
        addRail(p[0], p[1], q[0], q[1]);
      }
    }
  }

  // Water tank on red steel stand (left garden center)
  const standMat = getMat(0xc2553a, 0.55, 0.45);
  addCone(0.92, 0.92, 1.6, getMat(0x1c1d22, 0.38, 0.28), -34, 2.36, -2, 24);
  addCone(0.95, 0.88, 0.16, getMat(0x282a30, 0.35, 0.3), -34, 3.22, -2, 24);
  for (const [ox, oz] of [
    [-0.7, -0.7],
    [0.7, -0.7],
    [-0.7, 0.7],
    [0.7, 0.7],
  ]) {
    addCone(0.065, 0.065, 1.5, standMat, -34 + ox, 0.75, -2 + oz, 8);
  }
  addBox(1.85, 0.12, 1.85, standMat, -34, 1.52, -2);

  addBench(-30, -7, GREEN, 0, Math.PI / 2);
  addBench(-30, -1, 0xd3523e, 0, Math.PI / 2);
  addBench(-36, -8, GREEN, 0, 0.25);

  // ---------- Right garden: crossing paths, terraces, playground ----------
  addPlane(
    30,
    4,
    33,
    0.06,
    0,
    getMat(0xffffff, 0.88, 0.0, { map: texFactory.createBrickTexture(0x7b7980, 0x6d6b73, 30 / 1.6, 4 / 0.9) }),
    true,
  );
  addPlane(
    4,
    32,
    36,
    0.062,
    -4,
    getMat(0xffffff, 0.88, 0.0, { map: texFactory.createBrickTexture(0x7b7980, 0x6d6b73, 4 / 1.6, 32 / 0.9) }),
    true,
  );

  for (const s of [-2.4, 2.4]) {
    const a: [number, number][] = [];
    for (let x = 18; x < 48; x += 3) a.push([x, s]);
    const b: [number, number][] = [];
    for (let z = -19; z < 13; z += 3) b.push([36 + s, z]);

    const paths: [[number, number][], (p: [number, number]) => boolean][] = [
      [a, (p) => Math.abs(p[0] - 36) < 3.2],
      [b, (p) => Math.abs(p[1]) < 3.2],
    ];
    for (const [pts, skip] of paths) {
      const okp = pts.map((p) => !skip(p));
      for (let i = 0; i < pts.length; i++) {
        if (okp[i]) addPillar(pts[i][0], pts[i][1]);
        if (i > 0 && okp[i] && okp[i - 1]) {
          addRail(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
        }
      }
    }
  }

  // Stepped green terraces & red benches
  for (let i = 0; i < 3; i++) {
    const ty = 0.2 + i * 0.35;
    addBox(8, 0.35, 2, pillarCapMat, 24, ty, -14 - i * 2);
    addBench(21 + i * 2, -13.2 - i * 2, 0xd3523e, ty + 0.175, 0);
  }

  // Playground geodesic wireframe domes (yellow & pink)
  const addGeoDome = (x: number, y: number, z: number, colorHex: number) => {
    const domeGeo = trackGeo(new THREE.IcosahedronGeometry(2.1, 1));
    const wireGeo = trackGeo(new THREE.EdgesGeometry(domeGeo));
    const wireMat = trackMat(new THREE.LineBasicMaterial({ color: colorHex }));
    const wire = new THREE.LineSegments(wireGeo, wireMat);
    wire.position.set(x, y, z);
    scene.add(wire);
    // Solid inner translucent tinted mesh for visual weight and shadow catch
    const solidMat = getMat(colorHex, 0.4, 0.45, { wireframe: true });
    const cage = addMesh(domeGeo, solidMat, scene, true, false);
    cage.position.set(x, y, z);
    // Ground base ring
    const ringBase = addMesh(
      trackGeo(new THREE.TorusGeometry(1.9, 0.08, 8, 24)),
      getMat(colorHex, 0.45, 0.4),
      scene,
    );
    ringBase.rotation.x = Math.PI / 2;
    ringBase.position.set(x, 0.08, z);
  };
  addGeoDome(41, 2.2, -11, 0xf2c230);
  addGeoDome(45, 2.2, -8, 0xe77ab0);

  // Slide & pink platform (with grounded support legs)
  const slideMesh = addBox(1.2, 4.0, 0.16, getMat(0x3aa8d8, 0.35, 0.2), 41, 1.6, -6.5);
  slideMesh.rotation.x = THREE.MathUtils.degToRad(25);
  addBox(0.12, 4.0, 0.36, getMat(0x2884ad, 0.4, 0.25), 40.42, 1.65, -6.5).rotation.x = THREE.MathUtils.degToRad(25);
  addBox(0.12, 4.0, 0.36, getMat(0x2884ad, 0.4, 0.25), 41.58, 1.65, -6.5).rotation.x = THREE.MathUtils.degToRad(25);
  // Pink platform + legs
  addBox(2.4, 0.3, 2.4, getMat(0xe77ab0, 0.55, 0.12), 39.5, 2.6, -15);
  for (const [ox, oz] of [
    [-1.0, -1.0],
    [1.0, -1.0],
    [-1.0, 1.0],
    [1.0, 1.0],
  ]) {
    addCone(0.08, 0.08, 2.55, getMat(0xc4588c, 0.5, 0.3), 39.5 + ox, 1.27, -15 + oz, 8);
  }

  // ---------- Instanced Pillars & Caps ----------
  const pBaseGeo = boxGeo(0.9, 1.3, 0.9);
  const pCapGeo = trackGeo(new THREE.ConeGeometry(0.8, 0.7, 4));
  const pBaseInst = new THREE.InstancedMesh(pBaseGeo, pillarBaseMat, pillarPositions.length);
  const pCapInst = new THREE.InstancedMesh(pCapGeo, pillarCapMat, pillarPositions.length);
  pBaseInst.castShadow = true;
  pBaseInst.receiveShadow = true;
  pCapInst.castShadow = true;
  pCapInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < pillarPositions.length; i++) {
    const [px, pz] = pillarPositions[i];
    dummy.position.set(px, 0.65, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pBaseInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, 1.65, pz);
    dummy.rotation.set(0, Math.PI / 4, 0);
    dummy.updateMatrix();
    pCapInst.setMatrixAt(i, dummy.matrix);
  }
  pBaseInst.instanceMatrix.needsUpdate = true;
  pCapInst.instanceMatrix.needsUpdate = true;
  pBaseInst.computeBoundingSphere();
  pCapInst.computeBoundingSphere();
  scene.add(pBaseInst);
  scene.add(pCapInst);

  // ---------- Trees & Bushes (deterministic seed 11) ----------
  const trunkMat = getMat(0x7a6a58, 0.92, 0.0);
  const stripeRedMat = getMat(0xd13030, 0.72, 0.0);
  const stripeWhiteMat = getMat(0xe9e9e3, 0.72, 0.0);
  const stripeGreenMat = getMat(0x39b35a, 0.72, 0.0);
  const crownGeo = trackGeo(new THREE.IcosahedronGeometry(1, 1));
  const bushGeo = trackGeo(new THREE.IcosahedronGeometry(1, 1));

  const leafMat1 = getMat(0x5c9a32, 0.86, 0.0);
  const leafMat2 = getMat(0x7fbb3a, 0.86, 0.0);
  const bushMat1 = getMat(0x2f7a35, 0.9, 0.0);
  const bushMat2 = getMat(0x4e9a3a, 0.9, 0.0);

  const animatedTrees: AnimatedTree[] = [];
  let treeCount = 0;
  let bushCount = 0;

  const addTree = (x: number, z: number, s: number, stripe: boolean) => {
    treeCount++;
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const h = 3.6 * s;
    addCone(0.34 * s, 0.22 * s, h, trunkMat, 0, h / 2, 0, 8, 0, g);
    if (stripe) {
      addCone(0.375 * s, 0.375 * s, 0.5, stripeRedMat, 0, 1.0, 0, 8, 0, g);
      addCone(0.375 * s, 0.375 * s, 0.5, stripeWhiteMat, 0, 1.5, 0, 8, 0, g);
      addCone(0.375 * s, 0.375 * s, 0.5, stripeGreenMat, 0, 2.0, 0, 8, 0, g);
    }

    const crown = new THREE.Group();
    crown.position.set(0, h, 0);
    for (let i = 0; i < 4; i++) {
      const r = (2 + rng() * 1.2) * s;
      const mat = rng() < 0.5 ? leafMat1 : leafMat2;
      const ox = (rng() - 0.5) * 3.4 * s;
      const oy = 0.4 * s + rng() * s;
      const oz = (rng() - 0.5) * 3.4 * s;
      const lobe = addMesh(crownGeo, mat, crown, true, false);
      lobe.position.set(ox, oy, oz);
      lobe.scale.set(r, r * 0.6, r);
      lobe.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
    }
    g.add(crown);
    scene.add(g);

    animatedTrees.push({
      crown,
      phase: rng() * Math.PI * 2,
      speed: 0.6 + rng() * 0.5,
      amp: 0.015 + rng() * 0.015,
    });
  };

  const isFree = (x: number, z: number, zone: number): boolean => {
    if (zone < 0) {
      const d = Math.hypot(x - LC[0], z - LC[1]);
      return !(d > 7 && d < 15.5) && d > 2.5;
    }
    return !(
      Math.abs(z) < 3.5 ||
      (Math.abs(x - 36) < 3.5 && z > -21) ||
      Math.hypot(x - 42, z + 9) < 6 ||
      Math.hypot(x - 24, z + 14) < 6
    );
  };

  for (const [zone, want] of [
    [-1, 24],
    [1, 28],
  ] as [number, number][]) {
    let n = 0;
    let tries = 0;
    while (n < want && tries < 400) {
      tries++;
      const x = zone * (19 + rng() * 29);
      const z = -36 + rng() * 46;
      if (!isFree(x, z, zone)) continue;
      if (zone < 0 && Math.hypot(x - LC[0], z - LC[1]) < 7 && rng() < 0.7) continue;
      addTree(x, z, 0.9 + rng() * 0.5, rng() < 0.35);
      n++;
    }
  }
  for (let x = -52; x <= 52; x += 7) {
    addTree(x + rng() * 2, 17.5, 0.9 + rng() * 0.3, true);
  }
  for (let x = -40; x <= 40; x += 13) {
    addTree(x, -36, 1.2, false);
  }

  for (let i = 0; i < 46; i++) {
    const x = (rng() < 0.5 ? -1 : 1) * (18 + rng() * 30);
    const z = -30 + rng() * 40;
    if (isFree(x, z, x < 0 ? -1 : 1)) {
      bushCount++;
      const r = 0.7 + rng() * 0.5;
      const mat = rng() < 0.5 ? bushMat1 : bushMat2;
      const b = addMesh(bushGeo, mat, scene, true, true);
      b.position.set(x, 0.36 * r, z);
      b.scale.set(r, r * 0.7, r);
    }
  }

  // ---------- Subtle passing traffic on front street (z=29) ----------
  const movingCars: MovingCar[] = [];
  const createCar = (color: number, x: number, zLane: number, dir: number, speed: number) => {
    const car = new THREE.Group();
    car.position.set(x, 0.04, zLane);
    car.rotation.y = dir > 0 ? 0 : Math.PI;

    const bodyMat = getMat(color, 0.28, 0.55);
    const glassMat = getMat(0x233447, 0.12, 0.85);
    const wheelMat = getMat(0x1b1d20, 0.88, 0.05);
    const rimMat = getMat(0xcfd4dc, 0.32, 0.8);
    const hlMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff8dc,
        emissive: 0xffe4a0,
        emissiveIntensity: 0.0,
        roughness: 0.2,
      }),
    );

    // Lower chassis & upper cabin
    addBox(4.0, 0.78, 1.8, bodyMat, 0, 0.68, 0, car);
    addBox(2.15, 0.68, 1.56, bodyMat, -0.25, 1.32, 0, car);
    addBox(2.2, 0.5, 1.48, glassMat, -0.25, 1.3, 0, car);
    // Wheels
    for (const [wx, wz] of [
      [-1.25, -0.88],
      [1.25, -0.88],
      [-1.25, 0.88],
      [1.25, 0.88],
    ]) {
      const wheel = addMesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14)), wheelMat, car);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.36, wz);
      const rim = addMesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10)), rimMat, car, false, false);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(wx, 0.36, wz);
    }
    // Headlights & taillights
    addBox(0.1, 0.2, 0.42, hlMat, 2.0, 0.72, -0.58, car, false, false);
    addBox(0.1, 0.2, 0.42, hlMat, 2.0, 0.72, 0.58, car, false, false);
    addBox(0.08, 0.18, 0.42, getMat(0xc92a2a, 0.4, 0.2, { emissive: 0x991b1b, emissiveIntensity: 0.4 }), -2.0, 0.74, -0.58, car, false, false);
    addBox(0.08, 0.18, 0.42, getMat(0xc92a2a, 0.4, 0.2, { emissive: 0x991b1b, emissiveIntensity: 0.4 }), -2.0, 0.74, 0.58, car, false, false);

    scene.add(car);
    movingCars.push({ group: car, dir, speed, xLimit: 110, headlightMats: [hlMat] });
  };
  createCar(0xd9383a, -36, 32.0, 1, 9.2);
  createCar(0xeceff2, 22, 26.0, -1, 10.6);
  createCar(0x2f6aa6, -8, 32.0, 1, 7.8);

  // ---------- 5 Animated Walking Visitors (Pengunjung Taman) ----------
  const visitors: WalkingVisitor[] = [];
  const walkerShadowGeo = trackGeo(new THREE.PlaneGeometry(1.15, 1.15));
  walkerShadowGeo.rotateX(-Math.PI / 2);

  const createVisitor = (
    shirtColor: number,
    pantsColor: number,
    skinColor: number,
    hairColor: number,
    hatColor: number | null,
    opts: Omit<WalkingVisitor, 'group' | 'body' | 'leftLeg' | 'rightLeg' | 'leftArm' | 'rightArm'>,
  ) => {
    const group = new THREE.Group();
    group.position.y = opts.baseY;

    const shadow = new THREE.Mesh(walkerShadowGeo, walkerShadowMat);
    shadow.position.y = 0.02;
    group.add(shadow);

    const body = new THREE.Group();
    group.add(body);

    const shirtMat = getMat(shirtColor, 0.78, 0.02);
    const pantsMat = getMat(pantsColor, 0.84, 0.02);
    const skinMat = getMat(skinColor, 0.65, 0.0);
    const hairMat = getMat(hairColor, 0.85, 0.02);
    const shoeMat = getMat(0x25272b, 0.75, 0.05);

    // Legs pivoted at hip (y=0.92)
    const makeLeg = (offsetX: number) => {
      const leg = new THREE.Group();
      leg.position.set(offsetX, 0.92, 0);
      addBox(0.22, 0.78, 0.24, pantsMat, 0, -0.4, 0, leg);
      addBox(0.23, 0.16, 0.34, shoeMat, 0, -0.84, 0.06, leg);
      body.add(leg);
      return leg;
    };
    const leftLeg = makeLeg(-0.15);
    const rightLeg = makeLeg(0.15);

    // Torso
    addBox(0.56, 0.7, 0.3, shirtMat, 0, 1.27, 0, body);
    // Collar / backpack detail on some visitors
    addBox(0.28, 0.12, 0.22, skinMat, 0, 1.66, 0, body);

    // Arms pivoted at shoulder (y=1.55)
    const makeArm = (offsetX: number) => {
      const arm = new THREE.Group();
      arm.position.set(offsetX, 1.55, 0);
      addBox(0.16, 0.56, 0.17, shirtMat, 0, -0.22, 0, arm);
      const hand = addMesh(trackGeo(new THREE.SphereGeometry(0.085, 8, 8)), skinMat, arm);
      hand.position.set(0, -0.54, 0);
      body.add(arm);
      return arm;
    };
    const leftArm = makeArm(-0.37);
    const rightArm = makeArm(0.37);

    // Head & hair / cap
    const head = addMesh(trackGeo(new THREE.SphereGeometry(0.23, 14, 12)), skinMat, body);
    head.position.set(0, 1.9, 0);
    const hair = addMesh(
      trackGeo(new THREE.SphereGeometry(0.235, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      hairMat,
      body,
    );
    hair.position.set(0, 1.92, -0.02);
    if (hatColor !== null) {
      const hatMat = getMat(hatColor, 0.65, 0.05);
      addCone(0.28, 0.21, 0.12, hatMat, 0, 2.08, 0, 14, 0, body);
      addBox(0.28, 0.04, 0.22, hatMat, 0, 2.03, 0.22, body);
    }

    scene.add(group);
    visitors.push({
      group,
      body,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      ...opts,
    });
  };

  // Visitor 1 & 2: strolling on Left Garden ring path (clockwise & counter-clockwise)
  createVisitor(0xe0483e, 0x28364a, 0xd9a780, 0x1e1815, 0xf2c94c, {
    mode: 'ring',
    cx: LC[0],
    cz: LC[1],
    radius: 11.7,
    angle: 0.4,
    dir: 1,
    speed: 0.19,
    phase: 0,
    baseY: 0.06,
  });
  createVisitor(0x2d8a68, 0x3b3530, 0xcf9a73, 0x261c17, null, {
    mode: 'ring',
    cx: LC[0],
    cz: LC[1],
    radius: 10.6,
    angle: 3.1,
    dir: -1,
    speed: 0.16,
    phase: 1.7,
    baseY: 0.06,
  });
  // Visitor 3: walking across the Central Plaza in front of the statue
  createVisitor(0x3a7bd5, 0x2b303a, 0xe0b28e, 0x211915, 0xffffff, {
    mode: 'line-x',
    fixedCoord: 4.2,
    min: -12,
    max: 12,
    pos: -6,
    dir: 1,
    speed: 2.35,
    phase: 0.9,
    baseY: 0.05,
  });
  // Visitor 4: walking along Right Garden horizontal walkway
  createVisitor(0xf0932b, 0x2f3640, 0xd4a07a, 0x1a1410, null, {
    mode: 'line-x',
    fixedCoord: 0,
    min: 20,
    max: 45,
    pos: 30,
    dir: -1,
    speed: 2.1,
    phase: 2.5,
    baseY: 0.06,
  });
  // Visitor 5: walking along Right Garden vertical walkway
  createVisitor(0x8e44ad, 0x2c3e50, 0xddb08a, 0x241a14, 0xf8fafc, {
    mode: 'line-z',
    fixedCoord: 36,
    min: -17,
    max: 9.5,
    pos: -2,
    dir: 1,
    speed: 2.2,
    phase: 4.1,
    baseY: 0.062,
  });

  // ---------- Lighting preset controller ----------
  const setLightingMode = (mode: LightingMode) => {
    if (mode === 'pagi') {
      scene.background = skyPagi;
      scene.fog = new THREE.Fog('#ebd8c9', 95, 250);
      sunLight.color.set(0xffe1bd);
      sunLight.intensity = 2.35;
      sunLight.position.set(62, 34, 42);
      hemiLight.color.set(0xbcd8ff);
      hemiLight.groundColor.set(0x636e4b);
      hemiLight.intensity = 0.88;
      fillLight.color.set(0x9ec0f0);
      fillLight.intensity = 0.48;
      nightLights.forEach((l) => (l.intensity = 0));
      statueNightLight.intensity = 0;
      lampBulbMats.forEach((m) => (m.emissiveIntensity = 0));
      movingCars.forEach((c) => c.headlightMats.forEach((m) => (m.emissiveIntensity = 0.25)));
    } else if (mode === 'siang') {
      scene.background = skySiang;
      scene.fog = new THREE.Fog('#c8e1f5', 95, 255);
      sunLight.color.set(0xfff5e0);
      sunLight.intensity = 2.8;
      sunLight.position.set(42, 66, 48);
      hemiLight.color.set(0xaad2ff);
      hemiLight.groundColor.set(0x5c6943);
      hemiLight.intensity = 0.95;
      fillLight.color.set(0xc2dcff);
      fillLight.intensity = 0.55;
      nightLights.forEach((l) => (l.intensity = 0));
      statueNightLight.intensity = 0;
      lampBulbMats.forEach((m) => (m.emissiveIntensity = 0));
      movingCars.forEach((c) => c.headlightMats.forEach((m) => (m.emissiveIntensity = 0)));
    } else if (mode === 'sore') {
      scene.background = skySore;
      scene.fog = new THREE.Fog('#dfa47b', 85, 235);
      sunLight.color.set(0xffb46b);
      sunLight.intensity = 2.6;
      sunLight.position.set(-68, 22, 36);
      hemiLight.color.set(0xf5b384);
      hemiLight.groundColor.set(0x47382e);
      hemiLight.intensity = 0.72;
      fillLight.color.set(0x7c97c7);
      fillLight.intensity = 0.4;
      nightLights.forEach((l) => (l.intensity = 20));
      statueNightLight.intensity = 28;
      lampBulbMats.forEach((m) => (m.emissiveIntensity = 1.6));
      movingCars.forEach((c) => c.headlightMats.forEach((m) => (m.emissiveIntensity = 1.8)));
    } else {
      scene.background = skyMalam;
      scene.fog = new THREE.Fog('#111d36', 75, 220);
      sunLight.color.set(0x6d8ec4);
      sunLight.intensity = 0.55;
      sunLight.position.set(35, 58, 42);
      hemiLight.color.set(0x28406e);
      hemiLight.groundColor.set(0x161a18);
      hemiLight.intensity = 0.42;
      fillLight.color.set(0x3a548a);
      fillLight.intensity = 0.25;
      nightLights.forEach((l) => (l.intensity = 85));
      statueNightLight.intensity = 95;
      lampBulbMats.forEach((m) => (m.emissiveIntensity = 3.2));
      movingCars.forEach((c) => c.headlightMats.forEach((m) => (m.emissiveIntensity = 3.5)));
    }
  };

  setLightingMode('siang');

  const update = (elapsed: number, delta: number, animate: boolean) => {
    // Initialize visitor positions on first frame even if paused
    const dt = animate ? Math.min(delta, 0.05) : 0;

    for (let i = 0; i < visitors.length; i++) {
      const v = visitors[i];
      if (v.mode === 'ring' && v.cx !== undefined && v.cz !== undefined && v.radius !== undefined) {
        v.angle = (v.angle ?? 0) + v.dir * v.speed * dt;
        const x = v.cx + Math.cos(v.angle) * v.radius;
        const z = v.cz + Math.sin(v.angle) * v.radius;
        v.group.position.set(x, v.baseY, z);
        // Tangent heading angle (character faces +Z)
        const tx = -Math.sin(v.angle) * v.dir;
        const tz = Math.cos(v.angle) * v.dir;
        v.group.rotation.y = Math.atan2(tx, tz);
      } else if (v.mode === 'line-x' && v.min !== undefined && v.max !== undefined) {
        v.pos = (v.pos ?? 0) + v.dir * v.speed * dt;
        if (v.pos >= v.max) {
          v.pos = v.max;
          v.dir = -1;
        } else if (v.pos <= v.min) {
          v.pos = v.min;
          v.dir = 1;
        }
        v.group.position.set(v.pos, v.baseY, v.fixedCoord ?? 0);
        v.group.rotation.y = v.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (v.mode === 'line-z' && v.min !== undefined && v.max !== undefined) {
        v.pos = (v.pos ?? 0) + v.dir * v.speed * dt;
        if (v.pos >= v.max) {
          v.pos = v.max;
          v.dir = -1;
        } else if (v.pos <= v.min) {
          v.pos = v.min;
          v.dir = 1;
        }
        v.group.position.set(v.fixedCoord ?? 0, v.baseY, v.pos);
        v.group.rotation.y = v.dir > 0 ? 0 : Math.PI;
      }

      if (animate) {
        const freq = v.mode === 'ring' ? 6.2 : 6.6;
        const stride = Math.sin(elapsed * freq + v.phase);
        v.leftLeg.rotation.x = stride * 0.52;
        v.rightLeg.rotation.x = -stride * 0.52;
        v.leftArm.rotation.x = -stride * 0.42;
        v.rightArm.rotation.x = stride * 0.42;
        v.body.position.y = Math.abs(Math.sin(elapsed * freq + v.phase)) * 0.06;
      }
    }

    if (!animate) return;
    // Gentle breeze sway on tree canopies
    for (let i = 0; i < animatedTrees.length; i++) {
      const t = animatedTrees[i];
      t.crown.rotation.z = Math.sin(elapsed * t.speed + t.phase) * t.amp;
      t.crown.rotation.x = Math.cos(elapsed * t.speed * 0.8 + t.phase) * (t.amp * 0.65);
    }
    // Gentle passing street traffic
    for (let i = 0; i < movingCars.length; i++) {
      const c = movingCars[i];
      c.group.position.x += c.dir * c.speed * dt;
      if (c.dir > 0 && c.group.position.x > c.xLimit) c.group.position.x = -c.xLimit;
      if (c.dir < 0 && c.group.position.x < -c.xLimit) c.group.position.x = c.xLimit;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    texFactory.dispose();
  };

  return {
    scene,
    setLightingMode,
    update,
    dispose,
    stats: {
      trees: treeCount,
      bushes: bushCount,
      pillars: pillarPositions.length,
      visitors: visitors.length,
    },
  };
}
