import * as THREE from 'three';
import {
  FISH_SPECIES,
  type StrangeFishId,
  type WildBeastId,
} from '../gameData';
import type { WorldPond } from '../utils/worldMath';

export type ResourceType =
  | 'kayu'
  | 'batu'
  | 'serat'
  | 'tanah_liat'
  | 'bibit'
  | 'bijih_besi'
  | 'bijih_tembaga'
  | 'batu_bara'
  | 'pasir_silika'
  | 'kuarsa'
  | 'bijih_emas'
  | 'perak'
  | 'berlian';

export const RESOURCE_NAMES: Record<ResourceType, string> = {
  kayu: 'Kayu Gelondong',
  batu: 'Batu Rijang',
  serat: 'Serat Tumbuhan',
  tanah_liat: 'Tanah Liat',
  bibit: 'Bibit Padi Liar',
  bijih_besi: 'Bijih Besi',
  bijih_tembaga: 'Bijih Tembaga',
  batu_bara: 'Batu Bara',
  pasir_silika: 'Pasir Silika',
  kuarsa: 'Kristal Kuarsa',
  bijih_emas: 'Bijih Emas',
  perak: 'Bijih Perak Murni',
  berlian: 'Berlian Kristal',
};

export {
  groundHeightAt,
  isInRiver,
  riverCenterZ,
} from '../utils/worldMath';

export function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#386a35';
  ctx.fillRect(0, 0, 256, 256);

  // Bercak lumut & tanah humus organik agar tanah terlihat berlapis dan natural
  for (let i = 0; i < 48; i += 1) {
    const px = (i * 53 + 17) % 256;
    const py = (i * 97 + 29) % 256;
    const r = 8 + (i % 5) * 4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 84, 42, 0.32)' : i % 3 === 1 ? 'rgba(92, 74, 48, 0.16)' : 'rgba(78, 126, 56, 0.24)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helai rumput halus & daun semanggi kecil
  for (let i = 0; i < 3200; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const shade = (i % 7) * 6;
    ctx.fillStyle = `rgb(${44 + shade}, ${88 + shade}, ${42 + Math.floor(shade / 2)})`;
    ctx.fillRect(x, y, 2, i % 4 === 0 ? 4 : 2);
  }

  // Kerikil halus & bintik bunga tanah mikro
  for (let i = 0; i < 120; i += 1) {
    const x = (i * 109 + 11) % 256;
    const y = (i * 67 + 23) % 256;
    ctx.fillStyle = i % 9 === 0 ? 'rgba(235, 224, 175, 0.45)' : 'rgba(116, 122, 118, 0.35)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

export function createBroadleafTree(variant = 0): THREE.Group {
  const tree = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({
    color: variant % 2 === 0 ? 0x4b3423 : 0x573d29,
    roughness: 0.94,
  });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x3b6e39, roughness: 0.92 });
  const leafColors = [0x2a6936, 0x357b40, 0x245d31, 0x428744];
  const highlightColors = [0x4f9a4b, 0x5aa653, 0x3c8345, 0x67b25a];
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColors[variant % leafColors.length],
    roughness: 0.84,
  });
  const topLeafMat = new THREE.MeshStandardMaterial({
    color: highlightColors[variant % highlightColors.length],
    roughness: 0.78,
  });

  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + variant * 0.4;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.25, 0.95, 6), barkMat);
    root.position.set(Math.cos(angle) * 0.28, 0.36, Math.sin(angle) * 0.28);
    root.rotation.z = Math.cos(angle) * 0.45;
    root.rotation.x = -Math.sin(angle) * 0.45;
    root.castShadow = true;
    tree.add(root);
  }

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.39, 3.35, 9), barkMat);
  trunk.position.y = 1.65;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Lumut pangkal batang
  const mossCollar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 10), mossMat);
  mossCollar.rotation.x = Math.PI / 2;
  mossCollar.position.y = 0.28;
  tree.add(mossCollar);

  const canopyPivot = new THREE.Group();
  const crownOffsets = [
    { x: 0, y: 3.7, z: 0, r: 1.55, top: true },
    { x: 0.95, y: 3.15, z: 0.55, r: 1.05, top: false },
    { x: -0.9, y: 3.05, z: -0.45, r: 1.1, top: false },
    { x: -0.3, y: 3.35, z: 0.85, r: 0.95, top: true },
    { x: 0.45, y: 4.15, z: -0.35, r: 0.85, top: true },
  ];

  crownOffsets.forEach((c, idx) => {
    if (idx > 0 && idx < 4) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.14, 1.35, 6), barkMat);
      branch.position.set(c.x * 0.45, 2.55, c.z * 0.45);
      branch.lookAt(c.x, c.y, c.z);
      branch.rotateX(Math.PI / 2);
      branch.castShadow = true;
      tree.add(branch);
    }
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r, 1), c.top ? topLeafMat : leafMat);
    canopy.position.set(c.x, c.y, c.z);
    canopy.scale.set(1.12, 0.78, 1.05);
    canopy.rotation.y = idx * 0.8 + variant;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    canopyPivot.add(canopy);
  });
  tree.add(canopyPivot);
  tree.userData.canopyPivot = canopyPivot;
  tree.userData.swayPhase = variant * 0.9;

  return tree;
}

export function createPineTree(variant = 0): THREE.Group {
  const tree = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x452d1d, roughness: 0.96 });
  const needleMat = new THREE.MeshStandardMaterial({
    color: variant % 2 === 0 ? 0x1e4d34 : 0x265c3c,
    roughness: 0.88,
  });
  const tipNeedleMat = new THREE.MeshStandardMaterial({
    color: variant % 2 === 0 ? 0x2b6b47 : 0x337b50,
    roughness: 0.84,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 3.6, 8), barkMat);
  trunk.position.y = 1.8;
  trunk.castShadow = true;
  tree.add(trunk);

  const canopyPivot = new THREE.Group();
  const tiers = [
    { y: 1.75, r: 1.38, h: 1.55, top: false },
    { y: 2.65, r: 1.1, h: 1.45, top: false },
    { y: 3.5, r: 0.82, h: 1.25, top: true },
    { y: 4.25, r: 0.52, h: 1.02, top: true },
  ];
  tiers.forEach((tier, idx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), tier.top ? tipNeedleMat : needleMat);
    cone.position.y = tier.y;
    cone.rotation.y = idx * 0.45;
    cone.castShadow = true;
    cone.receiveShadow = true;
    canopyPivot.add(cone);
  });
  tree.add(canopyPivot);
  tree.userData.canopyPivot = canopyPivot;
  tree.userData.swayPhase = variant * 1.1;

  return tree;
}

export function createPalmTree(variant = 0): THREE.Group {
  const palm = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x73563a, roughness: 0.94 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x45863d,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const coconutMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.85 });

  let curY = 0;
  let curX = 0;
  for (let i = 0; i < 6; i += 1) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 - i * 0.015, 0.21 - i * 0.015, 0.65, 7),
      trunkMat,
    );
    curY += 0.56;
    curX += (variant % 2 === 0 ? 1 : -1) * 0.06 * i;
    seg.position.set(curX, curY - 0.28, 0);
    seg.rotation.z = (variant % 2 === 0 ? -1 : 1) * 0.05 * i;
    seg.castShadow = true;
    palm.add(seg);
  }

  const canopyPivot = new THREE.Group();
  canopyPivot.position.set(curX, curY, 0);
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 1.95), frondMat);
    frond.position.set(Math.sin(angle) * 0.88, 0.08, Math.cos(angle) * 0.88);
    frond.rotation.y = angle;
    frond.rotation.x = 0.34;
    frond.castShadow = true;
    canopyPivot.add(frond);
  }
  for (let c = 0; c < 3; c += 1) {
    const ca = (c / 3) * Math.PI * 2 + 0.3;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), coconutMat);
    nut.position.set(Math.cos(ca) * 0.22, -0.14, Math.sin(ca) * 0.22);
    canopyPivot.add(nut);
  }
  palm.add(canopyPivot);
  palm.userData.canopyPivot = canopyPivot;
  palm.userData.swayPhase = variant * 1.3;

  return palm;
}

export function createWildflowerCluster(variant = 0): THREE.Group {
  const group = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b7a3c, roughness: 0.9 });
  const palette = [0xfde047, 0xf472b6, 0x38bdf8, 0xfb923c, 0xc084fc];
  const petalMat = new THREE.MeshStandardMaterial({
    color: palette[variant % palette.length],
    roughness: 0.55,
  });

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + variant * 0.5;
    const dist = 0.16 + (i % 2) * 0.12;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.34, 5), stemMat);
    stem.position.set(Math.cos(a) * dist, 0.17, Math.sin(a) * dist);
    group.add(stem);
    const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), petalMat);
    bloom.position.set(Math.cos(a) * dist, 0.35, Math.sin(a) * dist);
    bloom.scale.set(1.2, 0.65, 1.2);
    group.add(bloom);
  }
  return group;
}

export function createVillageLandmark(): THREE.Group {
  const village = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.9 });
  const thatch = new THREE.MeshStandardMaterial({ color: 0x9b7a42, roughness: 0.92 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x76807c, roughness: 0.9 });
  const lanternGlow = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xff9f2e,
    emissiveIntensity: 1.5,
  });

  // Cozy village pavilion (Pendopo Damai) at (0, -5.2)
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.85, 0.24, 8), stone);
  floor.position.set(0, 0.12, -5.2);
  floor.receiveShadow = true;
  village.add(floor);

  for (const px of [-1.75, 1.75]) {
    for (const pz of [-6.95, -3.45]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.4, 8), wood);
      post.position.set(px, 1.3, pz);
      post.castShadow = true;
      village.add(post);
    }
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.45, 4), thatch);
  roof.position.set(0, 3.1, -5.2);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  village.add(roof);

  // Wooden bench inside pavilion
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.55), wood);
  bench.position.set(0, 0.52, -5.8);
  bench.castShadow = true;
  village.add(bench);

  // Warm communal hearth fire in front of pavilion at (-3.8, -2.5)
  const fireRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.14, 7, 12), stone);
  fireRing.rotation.x = Math.PI / 2;
  fireRing.position.set(-4.2, 0.1, -2.4);
  village.add(fireRing);

  for (let i = 0; i < 4; i += 1) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.85, 6), wood);
    log.position.set(-4.2, 0.18, -2.4);
    log.rotation.z = Math.PI / 2.2;
    log.rotation.y = (i / 4) * Math.PI;
    village.add(log);
  }
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.65, 7),
    new THREE.MeshStandardMaterial({
      color: 0xffb74d,
      emissive: 0xff6b1a,
      emissiveIntensity: 2.1,
    }),
  );
  flameCore.position.set(-4.2, 0.44, -2.4);
  village.add(flameCore);

  // 4 Warm Village Lantern Posts framing the safe plaza
  const lanternCoords = [
    { x: -4.8, z: 3.4 },
    { x: 4.8, z: 3.4 },
    { x: -4.8, z: -4.2 },
    { x: 4.8, z: -4.2 },
  ];
  for (const l of lanternCoords) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.35, 7), wood);
    pole.position.set(l.x, 1.18, l.z);
    pole.castShadow = true;
    village.add(pole);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), lanternGlow);
    lamp.position.set(l.x, 2.4, l.z);
    village.add(lamp);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 4), thatch);
    cap.position.set(l.x, 2.66, l.z);
    cap.rotation.y = Math.PI / 4;
    village.add(cap);
  }

  return village;
}

export function createCaveDungeonLandmark(): THREE.Group {
  const cave = new THREE.Group();
  const darkRock = new THREE.MeshStandardMaterial({ color: 0x444b54, roughness: 0.96 });
  const slateRock = new THREE.MeshStandardMaterial({ color: 0x5c6470, roughness: 0.92 });
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x05070a });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.92 });
  const railMetal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3 });
  const diamondMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.12,
    metalness: 0.3,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.18,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.85,
    roughness: 0.22,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xff9f2e,
    emissiveIntensity: 2.0,
  });

  // Formasi gunung batu melengkung Gua Tambang
  const dome = new THREE.Mesh(new THREE.DodecahedronGeometry(4.8, 1), darkRock);
  dome.position.set(0, 2.2, -1.8);
  dome.scale.set(1.38, 0.98, 1.15);
  dome.castShadow = true;
  dome.receiveShadow = true;
  cave.add(dome);

  const sideClusters = [
    { x: -3.9, y: 1.6, z: 0.4, s: 2.1 },
    { x: 3.9, y: 1.5, z: 0.3, s: 2.0 },
    { x: -2.6, y: 3.2, z: -0.6, s: 1.85 },
    { x: 2.6, y: 3.1, z: -0.6, s: 1.8 },
    { x: 0, y: 4.1, z: -0.2, s: 2.05 },
  ];
  for (const c of sideClusters) {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(c.s, 1), slateRock);
    boulder.position.set(c.x, c.y, c.z);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    cave.add(boulder);
  }

  // Mulut gua gelap menjorok ke dalam
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.25, 4.4, 12, 1, false, 0, Math.PI), voidMat);
  tunnel.rotation.z = Math.PI / 2;
  tunnel.rotation.y = Math.PI / 2;
  tunnel.position.set(0, 0.2, 0.9);
  cave.add(tunnel);

  const backingWall = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.2), voidMat);
  backingWall.position.set(0, 1.5, 0.85);
  cave.add(backingWall);

  // Kusen balok kayu tambang di mulut gua
  for (const px of [-1.95, 1.95]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.1, 0.34), wood);
    post.position.set(px, 1.55, 2.15);
    post.castShadow = true;
    cave.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.36, 0.42), wood);
  lintel.position.set(0, 3.1, 2.15);
  lintel.castShadow = true;
  cave.add(lintel);

  // Lentera gantung tambang
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 8), lanternMat);
  lamp.position.set(-1.35, 2.72, 2.25);
  cave.add(lamp);

  // Rel lori & gerobak tambang di mulut gua
  for (const rx of [-0.55, 0.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 5.2), railMetal);
    rail.position.set(rx, 0.05, 3.1);
    cave.add(rail);
  }
  for (let tz = 0.8; tz <= 5.4; tz += 0.75) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.16), wood);
    tie.position.set(0, 0.03, tz);
    cave.add(tie);
  }

  // Kereta lori mini berisi batu bara & permata
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.65, 1.45), slateRock);
  cartBody.position.set(0, 0.48, 3.6);
  cartBody.castShadow = true;
  cave.add(cartBody);

  // Urat kristal berlian, perak, dan emas berkilau di dinding gua
  const crystalPositions = [
    { x: -2.4, y: 2.1, z: 1.85, mat: diamondMat },
    { x: 2.35, y: 1.9, z: 1.95, mat: diamondMat },
    { x: -1.7, y: 3.3, z: 1.45, mat: silverMat },
    { x: 1.85, y: 3.15, z: 1.5, mat: goldMat },
  ];
  for (let i = 0; i < crystalPositions.length; i += 1) {
    const cp = crystalPositions[i];
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), cp.mat);
    crystal.position.set(cp.x, cp.y, cp.z);
    crystal.rotation.set(i * 0.4, i * 0.7, i * 0.3);
    cave.add(crystal);
  }

  return cave;
}

export function createStrangeFishModel(speciesId: StrangeFishId): THREE.Group {
  const spec = FISH_SPECIES.find((f) => f.id === speciesId) || FISH_SPECIES[0];
  const fish = new THREE.Group();

  const bodyMat =
    speciesId === 'lele_kaca'
      ? new THREE.MeshPhysicalMaterial({
          color: spec.colorHex,
          roughness: 0.12,
          transparent: true,
          opacity: 0.58,
          clearcoat: 0.9,
        })
      : new THREE.MeshStandardMaterial({
          color: spec.colorHex,
          roughness: speciesId === 'koi_kristal' ? 0.25 : 0.45,
          metalness: speciesId === 'koi_kristal' ? 0.35 : 0.1,
        });

  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    emissive: spec.accentHex,
    emissiveIntensity: speciesId === 'ikan_lentera' || speciesId === 'belut_listrik' ? 1.2 : 0.35,
    roughness: 0.3,
  });

  if (speciesId === 'nautilus_pelangi') {
    const shell = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.1, 8, 16), bodyMat);
    fish.add(shell);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), accentMat);
    core.position.set(0.14, -0.02, 0);
    fish.add(core);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0.22, -0.04, 0);
    for (let t = -1; t <= 1; t += 1) {
      const tentacle = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.2, 5), accentMat);
      tentacle.rotation.z = -Math.PI / 2;
      tentacle.position.set(0.08, t * 0.04, 0);
      tailPivot.add(tentacle);
    }
    fish.add(tailPivot);
    fish.userData.tailPivot = tailPivot;
    return fish;
  }

  const lengthScale = speciesId === 'belut_listrik' ? 1.55 : speciesId === 'ikan_gergaji' ? 1.3 : 1.0;
  const bodyRadius = speciesId === 'belut_listrik' ? 0.095 : 0.14;

  const body = new THREE.Mesh(new THREE.SphereGeometry(bodyRadius, 12, 10), bodyMat);
  body.scale.set(2.1 * lengthScale, 0.85, 0.68);
  fish.add(body);

  if (speciesId === 'lele_kaca') {
    const spine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.36, 6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.3 }),
    );
    spine.rotation.z = Math.PI / 2;
    fish.add(spine);
    for (const side of [-1, 1]) {
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.24, 5), accentMat);
      whisker.rotation.z = -Math.PI / 3;
      whisker.position.set(0.28, -0.03, side * 0.07);
      fish.add(whisker);
    }
  }

  if (speciesId === 'ikan_lentera') {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.24, 6), accentMat);
    stalk.rotation.z = -Math.PI / 4;
    stalk.position.set(0.26, 0.14, 0);
    fish.add(stalk);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), accentMat);
    bulb.position.set(0.36, 0.21, 0);
    fish.add(bulb);
  }

  if (speciesId === 'ikan_gergaji') {
    const saw = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.025, 0.06), accentMat);
    saw.position.set(0.45, 0, 0);
    fish.add(saw);
  }

  if (speciesId === 'belut_listrik' || speciesId === 'koi_kristal') {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, 0.025), accentMat);
    ridge.position.set(-0.04, 0.11, 0);
    fish.add(ridge);
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
    eye.position.set(0.2 * lengthScale, 0.04, side * 0.075);
    fish.add(eye);
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.27 * lengthScale, 0, 0);
  const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 4), accentMat);
  tailFin.rotation.z = -Math.PI / 2;
  tailFin.scale.set(1.1, 1, 0.35);
  tailFin.position.x = -0.1;
  tailPivot.add(tailFin);
  fish.add(tailPivot);

  fish.userData.tailPivot = tailPivot;
  return fish;
}

export function createPondDecor(pond: WorldPond): THREE.Group {
  const decor = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6f7b77, roughness: 0.92 });
  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x3b8a48, roughness: 0.65 });
  const lotusMat = new THREE.MeshStandardMaterial({
    color: pond.biome === 'lembah' ? 0xe879f9 : 0xf9a8d4,
    emissive: 0x701a75,
    emissiveIntensity: 0.15,
    roughness: 0.45,
  });
  const reedStem = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.88 });
  const reedTop = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.94 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2b, roughness: 0.9 });

  // Shore stones ringing the pond
  const stoneCount = 16;
  for (let i = 0; i < stoneCount; i += 1) {
    const a = (i / stoneCount) * Math.PI * 2;
    const r = pond.radius + 0.15 + ((i % 3) - 1) * 0.25;
    const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 3) * 0.1, 0), stoneMat);
    pebble.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
    pebble.scale.set(1.25, 0.55, 1.0);
    pebble.rotation.y = a;
    pebble.receiveShadow = true;
    decor.add(pebble);
  }

  // Lily pads & lotus blooms floating gently on the water
  for (let i = 0; i < 6; i += 1) {
    const a = i * 1.15 + 0.4;
    const r = pond.radius * (0.42 + (i % 3) * 0.15);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34 + (i % 2) * 0.1, 0.34, 0.03, 10, 1, false, 0.25, Math.PI * 1.8),
      lilyMat,
    );
    pad.position.set(Math.cos(a) * r, 0.03, Math.sin(a) * r);
    pad.rotation.y = a;
    decor.add(pad);

    if (i % 2 === 0) {
      const lotus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), lotusMat);
      lotus.position.set(Math.cos(a) * r, 0.09, Math.sin(a) * r);
      lotus.scale.set(1.1, 0.7, 1.1);
      decor.add(lotus);
    }
  }

  // Reeds along one side
  for (let i = 0; i < 8; i += 1) {
    const a = 0.35 + i * 0.22;
    const r = pond.radius - 0.1;
    const rx = Math.cos(a) * r;
    const rz = Math.sin(a) * r;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.1, 5), reedStem);
    stalk.position.set(rx, 0.48, rz);
    stalk.rotation.z = ((i % 2) - 0.5) * 0.15;
    decor.add(stalk);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 6), reedTop);
    head.position.set(rx, 0.92, rz);
    decor.add(head);
  }

  // Small wooden fishing pier on the near side
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 2.4), woodMat);
  pierDeck.position.set(0, 0.22, pond.radius - 0.45);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  decor.add(pierDeck);
  for (const px of [-0.6, 0.6]) {
    for (const pz of [pond.radius - 1.35, pond.radius + 0.45]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.95, 7), woodMat);
      post.position.set(px, -0.1, pz);
      decor.add(post);
    }
  }

  return decor;
}

export interface AvatarAppearance {
  era: string;
  equippedWeapon: string;
  equippedArmor: string;
  equippedTool: string;
  activeVehicle: string | null;
  torchLit: boolean;
  isLocal?: boolean;
}

function getClothingColors(era: string, armor: string): {
  torso: number;
  pants: number;
  trim: number;
  metalness: number;
  roughness: number;
  hasPauldrons: boolean;
  hasHelmet: boolean;
  helmetColor: number;
  visorColor?: number;
} {
  if (armor === 'exo-armor' || era === 'mutakhir') {
    return {
      torso: 0xe6f2ef,
      pants: 0x1d2b30,
      trim: 0x22d399,
      metalness: 0.62,
      roughness: 0.26,
      hasPauldrons: true,
      hasHelmet: true,
      helmetColor: 0xdbe9e5,
      visorColor: 0x22d399,
    };
  }
  if (armor === 'armor-plasma' || era === 'listrik' || era === 'digital') {
    return {
      torso: 0x1f3a52,
      pants: 0x19242e,
      trim: 0x38bdf8,
      metalness: 0.45,
      roughness: 0.36,
      hasPauldrons: true,
      hasHelmet: true,
      helmetColor: 0x2b4a64,
      visorColor: 0x5eead4,
    };
  }
  if (armor === 'zirah-baja' || era === 'industri' || era === 'logam') {
    return {
      torso: 0x7b858d,
      pants: 0x363a3f,
      trim: 0xb78846,
      metalness: 0.82,
      roughness: 0.28,
      hasPauldrons: true,
      hasHelmet: true,
      helmetColor: 0x89949d,
    };
  }
  if (armor === 'jubah-kulit' || era === 'pertanian') {
    return {
      torso: 0x7b4c2d,
      pants: 0x3d2f24,
      trim: 0xb78b54,
      metalness: 0.08,
      roughness: 0.85,
      hasPauldrons: false,
      hasHelmet: false,
      helmetColor: 0x7b4c2d,
    };
  }
  if (armor === 'pakaian-rami' || era === 'batu') {
    return {
      torso: 0x998562,
      pants: 0x4b4232,
      trim: 0x5c7f4b,
      metalness: 0,
      roughness: 0.94,
      hasPauldrons: false,
      hasHelmet: false,
      helmetColor: 0x998562,
    };
  }
  return {
    torso: 0x625a4f,
    pants: 0x38342e,
    trim: 0x463d33,
    metalness: 0,
    roughness: 0.98,
    hasPauldrons: false,
    hasHelmet: false,
    helmetColor: 0x625a4f,
  };
}

function buildHeldGear(weaponId: string, toolId: string): THREE.Group {
  const gear = new THREE.Group();
  const isRodEquipped = toolId === 'pancing_bambu' || toolId === 'pancing_logam';
  const activeId = isRodEquipped
    ? toolId
    : weaponId !== 'tangan-kosong'
      ? weaponId
      : toolId;
  if (!activeId || activeId === 'tangan' || activeId === 'tangan-kosong') {
    return gear;
  }

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6a4425, roughness: 0.92 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0xa3b95c, roughness: 0.72 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x848e8a, roughness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb9c5cc, metalness: 0.88, roughness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd09b48, metalness: 0.85, roughness: 0.28 });

  if (activeId === 'pancing_bambu' || activeId === 'pancing_logam') {
    const isMetal = activeId === 'pancing_logam';
    const rodMat = isMetal ? steelMat : bambooMat;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.036, 1.85, 8), rodMat);
    pole.rotation.x = Math.PI / 2.6;
    pole.position.set(0, 0.34, 0.72);
    gear.add(pole);

    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), isMetal ? brassMat : woodMat);
    reel.rotation.z = Math.PI / 2;
    reel.position.set(0.05, 0.05, 0.26);
    gear.add(reel);

    const line = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.8, 4),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
    );
    line.position.set(0, 0.26, 1.48);
    gear.add(line);

    const bobber = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshStandardMaterial({
        color: isMetal ? 0x38bdf8 : 0xef4444,
        emissive: isMetal ? 0x0ea5e9 : 0x991b1b,
        emissiveIntensity: 0.35,
      }),
    );
    bobber.position.set(0, -0.14, 1.48);
    gear.add(bobber);
  } else if (activeId === 'tongkat-batu' || activeId === 'kapak_batu') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.25, 8), woodMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.4;
    gear.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 6), stoneMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 1.08;
    gear.add(tip);
  } else if (activeId === 'cangkul') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.3, 8), woodMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.42;
    gear.add(shaft);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.22), steelMat);
    blade.position.set(0, -0.14, 1.0);
    gear.add(blade);
  } else if (activeId === 'pedang-tajam' || activeId === 'beliung_besi') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 8), woodMat);
    hilt.rotation.x = Math.PI / 2;
    hilt.position.z = 0.08;
    gear.add(hilt);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), brassMat);
    guard.position.z = 0.22;
    gear.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.95), steelMat);
    blade.position.z = 0.7;
    gear.add(blade);
  } else if (activeId === 'senapan-uap' || activeId === 'bor_uap') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.72), woodMat);
    body.position.z = 0.3;
    gear.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.85, 10), brassMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, 0.65);
    gear.add(barrel);
  } else if (activeId === 'blaster-plasma') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.78), steelMat);
    body.position.z = 0.36;
    gear.add(body);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.45, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.4 }),
    );
    core.rotation.x = Math.PI / 2;
    core.position.z = 0.56;
    gear.add(core);
  } else if (activeId === 'senjata-laser' || activeId === 'pemindai_kuantum') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.88), steelMat);
    body.position.z = 0.42;
    gear.add(body);
    const emitter = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.8 }),
    );
    emitter.position.z = 0.92;
    gear.add(emitter);
  }

  gear.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.castShadow = true;
  });
  return gear;
}

function buildVehicleMesh(vehicleId: string | null): THREE.Group | null {
  if (!vehicleId) return null;
  const v = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x7b8994, metalness: 0.78, roughness: 0.3 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x1b1e20, roughness: 0.9 });

  if (vehicleId === 'sepeda') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 1.35), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 }));
    frame.position.set(0, 0.55, 0);
    v.add(frame);
    for (const z of [-0.62, 0.62]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 18), tire);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(0, 0.34, z);
      v.add(wheel);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 8), metal);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.95, 0.55);
    v.add(bar);
  } else if (vehicleId === 'kereta') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 2.2), new THREE.MeshStandardMaterial({ color: 0x4b2e23, roughness: 0.7 }));
    chassis.position.y = 0.45;
    v.add(chassis);
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.35, 12), new THREE.MeshStandardMaterial({ color: 0x26292c, metalness: 0.7, roughness: 0.38 }));
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 0.92, 0.3);
    v.add(boiler);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.55, 10), new THREE.MeshStandardMaterial({ color: 0xd09b48, metalness: 0.85, roughness: 0.25 }));
    stack.position.set(0, 1.38, 0.75);
    v.add(stack);
    for (const x of [-0.55, 0.55]) {
      for (const z of [-0.7, 0.7]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 12), metal);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.28, z);
        v.add(w);
      }
    }
  } else if (vehicleId === 'mobil') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.46, 2.55), new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.55, roughness: 0.25 }));
    body.position.y = 0.48;
    v.add(body);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.14, 0.44, 1.3),
      new THREE.MeshPhysicalMaterial({ color: 0x99d6ea, roughness: 0.15, metalness: 0.1, clearcoat: 1 }),
    );
    cabin.position.set(0, 0.9, -0.1);
    v.add(cabin);
    for (const x of [-0.68, 0.68]) {
      for (const z of [-0.82, 0.82]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12), tire);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.28, z);
        v.add(w);
      }
    }
  } else if (vehicleId === 'pesawat') {
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.18, 2.6, 12),
      new THREE.MeshStandardMaterial({ color: 0xeaf4f2, metalness: 0.45, roughness: 0.25 }),
    );
    hull.rotation.x = Math.PI / 2;
    hull.position.y = 0.78;
    v.add(hull);
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.07, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.65, roughness: 0.28 }),
    );
    wing.position.set(0, 0.8, 0.15);
    v.add(wing);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.36), metal);
    tail.position.set(0, 0.86, -1.08);
    v.add(tail);
  }

  v.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.castShadow = true;
  });
  return v;
}

export function createPlayerAvatar(appearance: AvatarAppearance): THREE.Group {
  const root = new THREE.Group();
  const style = getClothingColors(appearance.era, appearance.equippedArmor);

  const skin = new THREE.MeshStandardMaterial({ color: 0xc58e63, roughness: 0.82 });
  const shirt = new THREE.MeshStandardMaterial({
    color: style.torso,
    roughness: style.roughness,
    metalness: style.metalness,
  });
  const trousers = new THREE.MeshStandardMaterial({ color: style.pants, roughness: 0.86 });
  const trim = new THREE.MeshStandardMaterial({
    color: style.trim,
    roughness: 0.45,
    metalness: style.metalness > 0.3 ? 0.6 : 0.1,
  });
  const hair = new THREE.MeshStandardMaterial({ color: 0x22160f, roughness: 0.96 });

  const riderGroup = new THREE.Group();

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.7, 6, 12), shirt);
  torso.position.y = 1.35;
  torso.castShadow = true;
  riderGroup.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 14), trim);
  belt.position.y = 1.05;
  riderGroup.add(belt);

  if (style.hasPauldrons) {
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), trim);
      pauldron.position.set(side * 0.46, 1.66, 0);
      pauldron.scale.set(1.15, 0.78, 1.15);
      pauldron.castShadow = true;
      riderGroup.add(pauldron);
    }
  }

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 14), skin);
  head.position.y = 2.22;
  head.scale.set(0.9, 1.05, 0.92);
  head.castShadow = true;
  riderGroup.add(head);

  if (style.hasHelmet) {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.33, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new THREE.MeshStandardMaterial({ color: style.helmetColor, metalness: 0.72, roughness: 0.28 }),
    );
    helm.position.y = 2.26;
    helm.castShadow = true;
    riderGroup.add(helm);
    if (style.visorColor) {
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.1, 0.18),
        new THREE.MeshStandardMaterial({
          color: style.visorColor,
          emissive: style.visorColor,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        }),
      );
      visor.position.set(0, 2.22, 0.24);
      riderGroup.add(visor);
    }
  } else {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.315, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hair,
    );
    hairCap.position.y = 2.34;
    riderGroup.add(hairCap);
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x161816 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
    eye.position.set(side * 0.1, 2.25, 0.27);
    riderGroup.add(eye);
  }

  const armLeft = new THREE.Group();
  armLeft.position.set(-0.47, 1.65, 0);
  const armLeftMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.52, 5, 8), skin);
  armLeftMesh.position.y = -0.3;
  armLeftMesh.castShadow = true;
  armLeft.add(armLeftMesh);

  if (appearance.torchLit) {
    const torchStick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.03, 0.75, 6),
      new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.95 }),
    );
    torchStick.rotation.x = Math.PI / 3;
    torchStick.position.set(0, -0.52, 0.3);
    armLeft.add(torchStick);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffaa3b, emissive: 0xff6b1a, emissiveIntensity: 2.0 }),
    );
    ember.position.set(0, -0.34, 0.62);
    armLeft.add(ember);
  }
  riderGroup.add(armLeft);

  const armRight = new THREE.Group();
  armRight.position.set(0.47, 1.65, 0);
  const armRightMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.52, 5, 8), skin);
  armRightMesh.position.y = -0.3;
  armRightMesh.castShadow = true;
  armRight.add(armRightMesh);

  const heldGear = buildHeldGear(appearance.equippedWeapon, appearance.equippedTool);
  heldGear.position.set(0, -0.56, 0.08);
  armRight.add(heldGear);
  riderGroup.add(armRight);

  const legLeft = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.65, 5, 8), trousers);
  legLeft.position.set(-0.18, 0.52, 0);
  legLeft.castShadow = true;
  const legRight = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.65, 5, 8), trousers);
  legRight.position.set(0.18, 0.52, 0);
  legRight.castShadow = true;
  riderGroup.add(legLeft, legRight);

  const vehicleMesh = buildVehicleMesh(appearance.activeVehicle);
  if (vehicleMesh) {
    root.add(vehicleMesh);
    riderGroup.position.y = appearance.activeVehicle === 'sepeda' ? 0.35 : 0.48;
  }

  root.add(riderGroup);
  root.userData = { armLeft, armRight, legLeft, legRight, riderGroup };
  return root;
}

export function createPlayerHouse(tier: number): THREE.Group {
  const house = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6f4a2b, roughness: 0.92 });
  const bamboo = new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.88 });
  const thatch = new THREE.MeshStandardMaterial({ color: 0x9b824d, roughness: 0.96 });
  const awningCloth = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78 });
  const brick = new THREE.MeshStandardMaterial({ color: 0x9e513e, roughness: 0.88 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x7b8280, roughness: 0.92 });
  const modernWall = new THREE.MeshStandardMaterial({ color: 0xe2e8e4, roughness: 0.48 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x9be2f5,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1,
    transparent: true,
    opacity: 0.72,
  });
  const solar = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.75, roughness: 0.2 });

  if (tier <= 1) {
    // Tier 1: Lapak Tikar & Vending Sederhana
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.2, 0.12, 8), stone);
    base.position.y = 0.06;
    base.receiveShadow = true;
    house.add(base);
    // Tikar anyaman bambu terbentang di depan
    const matCarpet = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 1.8), bamboo);
    matCarpet.position.set(0, 0.14, 0.45);
    matCarpet.receiveShadow = true;
    house.add(matCarpet);
    // Rak vending kayu & kotak dagangan
    const stallCounter = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 0.65), wood);
    stallCounter.position.set(0, 0.48, -0.65);
    stallCounter.castShadow = true;
    house.add(stallCounter);
    // Atap kanopi rumbai sederhana
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 1.55), thatch);
    canopy.position.set(0, 1.85, -0.2);
    canopy.rotation.x = 0.16;
    canopy.castShadow = true;
    house.add(canopy);
    for (const px of [-1.0, 1.0]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.95, 6), wood);
      pole.position.set(px, 0.95, -0.75);
      house.add(pole);
    }
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.3 }),
    );
    lamp.position.set(0.85, 1.05, -0.55);
    house.add(lamp);
  } else if (tier === 2) {
    // Tier 2: Pondok Kayu & Kios Desa
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 2.9), wood);
    body.position.y = 1.05;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.5, 4), brick);
    roof.position.y = 2.85;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.8, 0.55), brick);
    chimney.position.set(1.15, 1.9, -0.85);
    chimney.castShadow = true;
    house.add(chimney);
    // Kanopi & meja kios depan
    const kioskAwning = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 1.05), awningCloth);
    kioskAwning.position.set(0, 1.78, 1.95);
    kioskAwning.rotation.x = 0.26;
    kioskAwning.castShadow = true;
    house.add(kioskAwning);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 0.55), bamboo);
    counter.position.set(0, 0.36, 1.75);
    counter.castShadow = true;
    house.add(counter);
  } else if (tier === 3) {
    // Tier 3: Warung Niaga & Bengkel Batu
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, 3.4), stone);
    body.position.y = 1.3;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.35, 3.7), new THREE.MeshStandardMaterial({ color: 0x454d52, metalness: 0.6, roughness: 0.35 }));
    roof.position.y = 2.75;
    roof.castShadow = true;
    house.add(roof);
    const furnaceStack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 4.4, 10), brick);
    furnaceStack.position.set(-1.55, 2.2, -1.1);
    furnaceStack.castShadow = true;
    house.add(furnaceStack);
    const windowGlow = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.9, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xffb74d, emissive: 0xff9800, emissiveIntensity: 0.95 }),
    );
    windowGlow.position.set(0.85, 1.45, 1.72);
    house.add(windowGlow);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 0.14), wood);
    signBoard.position.set(0, 2.38, 1.76);
    house.add(signBoard);
  } else if (tier === 4) {
    // Tier 4: Ruko Modern 2 Lantai
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 3.8), modernWall);
    floor1.position.y = 1.2;
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    house.add(floor1);
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, 3.2), modernWall);
    floor2.position.set(0, 3.4, -0.2);
    floor2.castShadow = true;
    house.add(floor2);
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.45, 0.14), glass);
    win1.position.set(0.45, 1.25, 1.9);
    house.add(win1);
    const win2 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.05, 0.14), glass);
    win2.position.set(0, 3.45, 1.42);
    house.add(win2);
    const neonSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.34, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.6 }),
    );
    neonSign.position.set(0, 2.35, 1.98);
    house.add(neonSign);
  } else {
    // Tier 5: Toko Online & Pusat E-Commerce
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.35, 12), stone);
    base.position.y = 0.18;
    base.receiveShadow = true;
    house.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.75, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), glass);
    dome.position.y = 0.35;
    dome.castShadow = true;
    house.add(dome);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.95, 2.4), modernWall);
    wing.position.set(0, 1.25, -1.2);
    wing.castShadow = true;
    house.add(wing);
    for (const x of [-1.2, 1.2]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 1.2), solar);
      panel.position.set(x, 2.45, -1.2);
      panel.rotation.x = 0.32;
      panel.castShadow = true;
      house.add(panel);
    }
    const dispatchPad = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.05, 16),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.2, side: THREE.DoubleSide }),
    );
    dispatchPad.rotation.x = -Math.PI / 2;
    dispatchPad.position.set(0, 0.38, 2.25);
    house.add(dispatchPad);
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.6 }),
    );
    core.position.set(0, 3.3, 0);
    house.add(core);
  }

  return house;
}

export function createResourceNodeModel(type: ResourceType): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x767f7c, roughness: 0.92 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4b2c, roughness: 0.94 });

  if (type === 'kayu') {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.65, 8), woodMat);
    log.rotation.z = Math.PI / 2.2;
    log.position.y = 0.34;
    group.add(log);
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.65, 8), woodMat);
    stump.position.set(-0.65, 0.32, 0.25);
    group.add(stump);
  } else if (type === 'batu') {
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), stoneMat);
    main.position.y = 0.48;
    main.scale.set(1.2, 0.78, 0.95);
    group.add(main);
    const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), new THREE.MeshStandardMaterial({ color: 0x5c6662, roughness: 0.75 }));
    chip.position.set(0.48, 0.28, 0.3);
    group.add(chip);
  } else if (type === 'serat') {
    const fiberMat = new THREE.MeshStandardMaterial({ color: 0x599f4c, roughness: 0.88 });
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.05, 5), fiberMat);
      blade.position.set(Math.cos(a) * 0.22, 0.48, Math.sin(a) * 0.22);
      blade.rotation.z = Math.cos(a) * 0.35;
      blade.rotation.x = -Math.sin(a) * 0.35;
      group.add(blade);
    }
  } else if (type === 'tanah_liat') {
    const clayMat = new THREE.MeshStandardMaterial({ color: 0xa46244, roughness: 0.84 });
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.66, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), clayMat);
    mound.scale.set(1.3, 0.75, 1.15);
    group.add(mound);
  } else if (type === 'bibit') {
    const riceMat = new THREE.MeshStandardMaterial({ color: 0xc2b247, roughness: 0.82 });
    for (let i = 0; i < 7; i += 1) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.95, 5), riceMat);
      const a = (i / 7) * Math.PI * 2;
      stalk.position.set(Math.cos(a) * 0.22, 0.45, Math.sin(a) * 0.22);
      stalk.rotation.z = Math.cos(a) * 0.22;
      group.add(stalk);
    }
  } else if (type === 'bijih_besi' || type === 'bijih_tembaga' || type === 'bijih_emas' || type === 'perak') {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 1), stoneMat);
    rock.position.y = 0.5;
    rock.scale.set(1.15, 0.85, 1.05);
    group.add(rock);
    const oreColor =
      type === 'bijih_besi'
        ? 0xb5643c
        : type === 'bijih_tembaga'
          ? 0x3ba88d
          : type === 'perak'
            ? 0xe2e8f0
            : 0xf6c343;
    const oreMat = new THREE.MeshStandardMaterial({
      color: oreColor,
      metalness: type === 'perak' ? 0.94 : 0.85,
      roughness: type === 'perak' ? 0.16 : 0.25,
    });
    for (let i = 0; i < 4; i += 1) {
      const nugget = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), oreMat);
      const a = (i / 4) * Math.PI * 2;
      nugget.position.set(Math.cos(a) * 0.48, 0.52 + (i % 2) * 0.16, Math.sin(a) * 0.48);
      group.add(nugget);
    }
  } else if (type === 'batu_bara') {
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x1b1f24, metalness: 0.35, roughness: 0.48 });
    const seam = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), coalMat);
    seam.position.y = 0.45;
    seam.scale.set(1.25, 0.72, 1.0);
    group.add(seam);
  } else if (type === 'pasir_silika') {
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xddd4bc, roughness: 0.72 });
    const dune = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.75, 12), sandMat);
    dune.position.y = 0.37;
    group.add(dune);
  } else if (type === 'kuarsa' || type === 'berlian') {
    const isDiamond = type === 'berlian';
    const crystalMat = new THREE.MeshStandardMaterial({
      color: isDiamond ? 0x7dd3fc : 0x8be4ff,
      emissive: isDiamond ? 0x0284c7 : 0x1e6091,
      emissiveIntensity: isDiamond ? 0.85 : 0.45,
      metalness: isDiamond ? 0.4 : 0.25,
      roughness: isDiamond ? 0.08 : 0.15,
    });
    for (let i = 0; i < (isDiamond ? 5 : 4); i += 1) {
      const spire = isDiamond
        ? new THREE.Mesh(new THREE.OctahedronGeometry(0.24 + (i % 2) * 0.08, 0), crystalMat)
        : new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85 + (i % 2) * 0.35, 6), crystalMat);
      const a = (i / (isDiamond ? 5 : 4)) * Math.PI * 2;
      spire.position.set(Math.cos(a) * 0.22, 0.48, Math.sin(a) * 0.22);
      spire.rotation.z = Math.cos(a) * 0.28;
      group.add(spire);
    }
  }

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.castShadow = true;
  });
  return group;
}

export function createWildAnimal(type: WildBeastId): THREE.Group {
  const animal = new THREE.Group();
  const isBear = type === 'beruang_cadas';
  const isTiger = type === 'macan_kabut';
  const isWolf = type === 'serigala_gunung';

  const furColor = isBear ? 0x4e3524 : isTiger ? 0x9a6e38 : isWolf ? 0x5c6670 : 0x4b3326;
  const fur = new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.92 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d1b18, roughness: 0.95 });
  const stoneArmor = new THREE.MeshStandardMaterial({ color: 0x6b7270, roughness: 0.9 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.55 });

  const bodyRadius = isBear ? 0.62 : isTiger ? 0.44 : isWolf ? 0.4 : 0.52;
  const bodyLength = isBear ? 1.05 : isTiger ? 1.0 : 0.84;
  const bodyY = isBear ? 0.88 : 0.68;

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(bodyRadius, bodyLength, 6, 10), fur);
  body.rotation.z = Math.PI / 2;
  body.position.y = bodyY;
  body.castShadow = true;
  animal.add(body);

  const headRadius = isBear ? 0.48 : isTiger ? 0.38 : isWolf ? 0.35 : 0.42;
  const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 12, 10), fur);
  head.position.set(isBear ? 0.88 : 0.7, isBear ? 1.08 : 0.8, 0);
  head.scale.set(1.16, 0.88, 0.96);
  head.castShadow = true;
  animal.add(head);

  // Snout
  const snout = new THREE.Mesh(new THREE.ConeGeometry(headRadius * 0.55, 0.42, 7), dark);
  snout.rotation.z = -Math.PI / 2;
  snout.position.set(isBear ? 1.24 : 0.98, isBear ? 1.0 : 0.76, 0);
  animal.add(snout);

  // Pointed ears for wolf/tiger/bear
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 5), fur);
    ear.position.set(isBear ? 0.72 : 0.56, isBear ? 1.48 : 1.08, side * (headRadius * 0.55));
    animal.add(ear);
  }

  const eyeMaterial = new THREE.MeshBasicMaterial({ color: isBear || isTiger ? 0xff453a : 0xffb347 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 6), eyeMaterial);
    eye.position.set(isBear ? 1.15 : 0.9, isBear ? 1.16 : 0.88, side * 0.19);
    animal.add(eye);
  }

  const legGeometry = new THREE.CylinderGeometry(isBear ? 0.14 : 0.085, isBear ? 0.16 : 0.105, isBear ? 0.68 : 0.54, 7);
  const legs: THREE.Mesh[] = [];
  for (const x of [isBear ? -0.52 : -0.42, isBear ? 0.52 : 0.4]) {
    for (const z of [isBear ? -0.34 : -0.26, isBear ? 0.34 : 0.26]) {
      const leg = new THREE.Mesh(legGeometry, dark);
      leg.position.set(x, isBear ? 0.34 : 0.27, z);
      leg.castShadow = true;
      animal.add(leg);
      legs.push(leg);
    }
  }

  if (isBear) {
    // Mineral rock-plate dorsal hump
    for (let i = 0; i < 3; i += 1) {
      const plate = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 - i * 0.04, 0), stoneArmor);
      plate.position.set(0.25 - i * 0.36, 1.45 - i * 0.05, 0);
      plate.scale.set(1.2, 0.7, 1.35);
      animal.add(plate);
    }
  } else if (isTiger) {
    // Clouded leopard stripes & sleek long tail
    for (let i = 0; i < 3; i += 1) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 6, 14), dark);
      stripe.rotation.y = Math.PI / 2;
      stripe.position.set(-0.22 + i * 0.28, bodyY, 0);
      animal.add(stripe);
    }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.05, 6), fur);
    tail.position.set(-0.92, 0.82, 0);
    tail.rotation.z = -Math.PI / 2.6;
    animal.add(tail);
  } else if (isWolf) {
    const collar = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), stoneArmor);
    collar.position.set(0.35, 0.8, 0);
    collar.scale.set(0.6, 0.95, 0.95);
    animal.add(collar);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.78, 7), fur);
    tail.position.set(-0.82, 0.74, 0);
    tail.rotation.z = -Math.PI / 2.8;
    animal.add(tail);
  } else {
    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34, 6), hornMat);
      tusk.position.set(0.94, 0.56, side * 0.21);
      tusk.rotation.z = -Math.PI / 2.4;
      animal.add(tusk);
    }
  }

  animal.userData = { type, legs };
  return animal;
}
