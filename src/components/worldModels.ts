import * as THREE from 'three';
import {
  FISH_SPECIES,
  type StrangeFishId,
  type TechEra,
  type WildBeastId,
} from '../gameData';
import type { CaveId, WorldPond } from '../utils/worldMath';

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

let cachedBarkTex: THREE.CanvasTexture | null = null;
function getBarkTexture(): THREE.CanvasTexture {
  if (cachedBarkTex) return cachedBarkTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4c3523';
  ctx.fillRect(0, 0, 128, 256);

  // Serat kulit kayu vertikal & celah alami
  for (let i = 0; i < 160; i += 1) {
    const x = (i * 19) % 128;
    const y = (i * 43) % 256;
    const h = 24 + (i % 6) * 14;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(34, 22, 14, 0.45)' : i % 3 === 1 ? 'rgba(104, 76, 52, 0.32)' : 'rgba(60, 86, 44, 0.16)';
    ctx.fillRect(x, y, 2 + (i % 2), h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  cachedBarkTex = tex;
  return tex;
}

export function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#366734';
  ctx.fillRect(0, 0, 512, 512);

  // Bercak lumut & humus hutan berlapis
  for (let i = 0; i < 110; i += 1) {
    const px = (i * 79 + 23) % 512;
    const py = (i * 131 + 41) % 512;
    const r = 12 + (i % 6) * 7;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(36, 74, 36, 0.34)'
        : i % 4 === 1
          ? 'rgba(84, 65, 42, 0.18)'
          : i % 4 === 2
            ? 'rgba(72, 122, 54, 0.24)'
            : 'rgba(28, 60, 32, 0.22)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Serasah ranting kecil & daun kering hutan
  for (let i = 0; i < 220; i += 1) {
    const x = (i * 113 + 19) % 512;
    const y = (i * 197 + 37) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116, 86, 52, 0.26)' : 'rgba(138, 114, 62, 0.18)';
    ctx.fillRect(x, y, 5, 1.5);
  }

  // Helai rumput halus & semanggi mikro
  for (let i = 0; i < 7200; i += 1) {
    const x = (i * 97) % 512;
    const y = (i * 173) % 512;
    const shade = (i % 8) * 6;
    ctx.fillStyle = `rgb(${40 + shade}, ${84 + shade}, ${38 + Math.floor(shade / 2)})`;
    ctx.fillRect(x, y, 2, i % 4 === 0 ? 5 : 3);
  }

  // Kerikil halus & bintik bunga tanah mikro
  for (let i = 0; i < 240; i += 1) {
    const x = (i * 149 + 11) % 512;
    const y = (i * 89 + 29) % 512;
    ctx.fillStyle = i % 9 === 0 ? 'rgba(235, 224, 175, 0.42)' : 'rgba(116, 122, 118, 0.34)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

export function createBroadleafTree(variant = 0): THREE.Group {
  const tree = new THREE.Group();
  const barkTex = getBarkTexture();
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: variant % 2 === 0 ? 0x624631 : 0x6e4f37,
    roughness: 0.94,
  });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x356834, roughness: 0.92 });
  const underColors = [0x1e5128, 0x245d31, 0x1a4725, 0x296233];
  const leafColors = [0x2a6c37, 0x357d40, 0x255f32, 0x3f8543];
  const highlightColors = [0x4f9a4b, 0x5da854, 0x3f8847, 0x6ab35d];
  const underLeafMat = new THREE.MeshStandardMaterial({
    color: underColors[variant % underColors.length],
    roughness: 0.9,
  });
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
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.27, 1.05, 6), barkMat);
    root.position.set(Math.cos(angle) * 0.3, 0.38, Math.sin(angle) * 0.3);
    root.rotation.z = Math.cos(angle) * 0.48;
    root.rotation.x = -Math.sin(angle) * 0.48;
    root.castShadow = true;
    tree.add(root);
  }

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.41, 3.45, 9), barkMat);
  trunk.position.y = 1.7;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const mossCollar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.085, 6, 10), mossMat);
  mossCollar.rotation.x = Math.PI / 2;
  mossCollar.position.y = 0.28;
  tree.add(mossCollar);

  const canopyPivot = new THREE.Group();
  const crownOffsets = [
    { x: 0, y: 3.75, z: 0, r: 1.62, layer: 1 },
    { x: 1.02, y: 3.12, z: 0.58, r: 1.12, layer: 0 },
    { x: -0.95, y: 3.05, z: -0.48, r: 1.14, layer: 0 },
    { x: -0.34, y: 3.45, z: 0.92, r: 1.0, layer: 2 },
    { x: 0.48, y: 4.28, z: -0.36, r: 0.9, layer: 2 },
    { x: 0.15, y: 2.85, z: -0.95, r: 0.95, layer: 0 },
  ];

  crownOffsets.forEach((c, idx) => {
    if (idx > 0 && idx < 4) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.14, 1.4, 6), barkMat);
      branch.position.set(c.x * 0.45, 2.55, c.z * 0.45);
      branch.lookAt(c.x, c.y, c.z);
      branch.rotateX(Math.PI / 2);
      branch.castShadow = true;
      tree.add(branch);
    }
    const mat = c.layer === 2 ? topLeafMat : c.layer === 1 ? leafMat : underLeafMat;
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r, 1), mat);
    canopy.position.set(c.x, c.y, c.z);
    canopy.scale.set(1.16, 0.76, 1.08);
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

export function createRainforestGiantTree(variant = 0): THREE.Group {
  const tree = new THREE.Group();
  const barkTex = getBarkTexture();
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: variant % 2 === 0 ? 0x523b29 : 0x483424,
    roughness: 0.95,
  });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x2f6833, roughness: 0.92 });
  const deepMat = new THREE.MeshStandardMaterial({ color: 0x1b4b27, roughness: 0.88 });
  const midMat = new THREE.MeshStandardMaterial({ color: 0x296a35, roughness: 0.82 });
  const sunMat = new THREE.MeshStandardMaterial({ color: 0x459247, roughness: 0.76 });

  // Akar banir besar khas pohon hutan hujan tropis Nusantara
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + variant * 0.35;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.85), barkMat);
    fin.position.set(Math.cos(a) * 0.45, 0.68, Math.sin(a) * 0.45);
    fin.rotation.y = -a + Math.PI / 2;
    fin.rotation.x = 0.25;
    fin.castShadow = true;
    tree.add(fin);
  }

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 5.1, 10), barkMat);
  trunk.position.y = 2.55;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const mossBand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.49, 0.9, 9), mossMat);
  mossBand.position.y = 0.9;
  tree.add(mossBand);

  const canopyPivot = new THREE.Group();
  const tiers = [
    { x: 0, y: 5.55, z: 0, r: 2.05, mat: midMat },
    { x: 1.35, y: 4.85, z: 0.72, r: 1.38, mat: deepMat },
    { x: -1.25, y: 4.95, z: -0.68, r: 1.42, mat: deepMat },
    { x: -0.55, y: 5.25, z: 1.25, r: 1.25, mat: midMat },
    { x: 0.72, y: 6.15, z: -0.42, r: 1.18, mat: sunMat },
    { x: -0.45, y: 6.25, z: 0.38, r: 1.05, mat: sunMat },
  ];
  tiers.forEach((c, idx) => {
    if (idx > 0 && idx < 4) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, 1.85, 6), barkMat);
      b.position.set(c.x * 0.48, 3.85, c.z * 0.48);
      b.lookAt(c.x, c.y, c.z);
      b.rotateX(Math.PI / 2);
      b.castShadow = true;
      tree.add(b);
    }
    const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r, 1), c.mat);
    blob.position.set(c.x, c.y, c.z);
    blob.scale.set(1.22, 0.72, 1.12);
    blob.rotation.y = idx * 0.75 + variant;
    blob.castShadow = true;
    blob.receiveShadow = true;
    canopyPivot.add(blob);
  });

  tree.add(canopyPivot);
  tree.userData.canopyPivot = canopyPivot;
  tree.userData.swayPhase = variant * 0.7;
  return tree;
}

export function createForestFernCluster(variant = 0): THREE.Group {
  const fern = new THREE.Group();
  const frondMat = new THREE.MeshStandardMaterial({
    color: variant % 2 === 0 ? 0x2d7a3c : 0x3b8b45,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const count = 6;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + variant * 0.4;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.95, 4), frondMat);
    frond.position.set(Math.cos(a) * 0.24, 0.22, Math.sin(a) * 0.24);
    frond.rotation.y = -a + Math.PI / 2;
    frond.rotation.x = 1.05 + (i % 2) * 0.16;
    frond.scale.set(1.1, 1, 0.35);
    fern.add(frond);
  }
  return fern;
}

export function createMossyLog(variant = 0): THREE.Group {
  const grp = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture(), color: 0x513928, roughness: 0.96 });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x346f35, roughness: 0.9 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xe6d2a2, roughness: 0.75 });

  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 2.1, 8), barkMat);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = variant * 0.8;
  log.position.y = 0.16;
  log.castShadow = true;
  log.receiveShadow = true;
  grp.add(log);

  const moss = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.34), mossMat);
  moss.position.set(0, 0.32, 0);
  moss.rotation.y = variant * 0.8;
  grp.add(moss);

  for (let m = 0; m < 3; m += 1) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.03, 0.06, 6), capMat);
    cap.position.set((m - 1) * 0.28, 0.38, 0.14);
    grp.add(cap);
  }
  return grp;
}

export function createPineTree(variant = 0): THREE.Group {
  const tree = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture(), color: 0x4f3524, roughness: 0.96 });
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
  const trunkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture(), color: 0x7b5e42, roughness: 0.94 });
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

export function createVillageLandmark(era: TechEra = 'kegelapan'): THREE.Group {
  const village = new THREE.Group();
  const isEarly = era === 'kegelapan' || era === 'batu';
  const isAgraria = era === 'pertanian' || era === 'logam';
  const isIndustri = era === 'industri';
  const isListrik = era === 'listrik';
  const isDigital = era === 'digital';
  const isMutakhir = era === 'mutakhir';

  const wood = new THREE.MeshStandardMaterial({ map: getBarkTexture(), color: 0x6b4426, roughness: 0.9 });
  const thatch = new THREE.MeshStandardMaterial({ color: era === 'kegelapan' ? 0x705b38 : 0x9b7a42, roughness: 0.92 });
  const tileRoofMat = new THREE.MeshStandardMaterial({
    color: isIndustri ? 0x993d2c : isListrik ? 0x3b6380 : isDigital ? 0x334155 : 0x0f766e,
    roughness: isDigital || isMutakhir ? 0.35 : 0.72,
    metalness: isDigital || isMutakhir ? 0.55 : 0.12,
  });
  const stone = new THREE.MeshStandardMaterial({
    color: isDigital || isMutakhir ? 0x94a3b8 : isIndustri || isListrik ? 0x7c7b78 : 0x6c7571,
    roughness: isDigital || isMutakhir ? 0.45 : 0.9,
    metalness: isDigital || isMutakhir ? 0.3 : 0.05,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: era === 'logam' ? 0xd97706 : isIndustri ? 0x52525b : isListrik ? 0x94a3b8 : 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.28,
  });
  const lampColor = isMutakhir
    ? 0x34d399
    : isDigital
      ? 0x38bdf8
      : isListrik
        ? 0xfef08a
        : 0xffd584;
  const lampEmissive = isMutakhir
    ? 0x10b981
    : isDigital
      ? 0x0ea5e9
      : isListrik
        ? 0xfacc15
        : 0xff9f2e;
  const lanternGlow = new THREE.MeshStandardMaterial({
    color: lampColor,
    emissive: lampEmissive,
    emissiveIntensity: era === 'kegelapan' ? 0.5 : isListrik || isDigital || isMutakhir ? 2.1 : 1.5,
  });

  // 1. Lantai Plaza Pusat Desa sesuai Era
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(isEarly ? 2.4 : 2.95, isEarly ? 2.6 : 3.15, 0.26, isDigital || isMutakhir ? 16 : 8),
    stone,
  );
  floor.position.set(0, 0.13, -5.2);
  floor.receiveShadow = true;
  village.add(floor);

  if (era === 'kegelapan') {
    // Era Kegelapan: Pondasi tenda kayu sederhana & pasak perintis
    for (const px of [-1.45, 1.45]) {
      for (const pz of [-6.4, -4.0]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 6), wood);
        post.position.set(px, 1.0, pz);
        post.castShadow = true;
        village.add(post);
      }
    }
    const shelterRoof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.25, 4), thatch);
    shelterRoof.position.set(0, 2.38, -5.2);
    shelterRoof.rotation.y = Math.PI / 4;
    shelterRoof.castShadow = true;
    village.add(shelterRoof);
  } else {
    // Era Batu ke atas: Pendopo Nusantara / Balai Inovasi sesuai era
    const pillarMat = isDigital || isMutakhir || isListrik ? metalMat : wood;
    for (const px of [-1.85, 1.85]) {
      for (const pz of [-7.0, -3.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.55, 8), pillarMat);
        post.position.set(px, 1.38, pz);
        post.castShadow = true;
        village.add(post);
      }
    }
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.35, 1.5, isMutakhir ? 8 : 4),
      isAgraria || era === 'batu' ? thatch : tileRoofMat,
    );
    roof.position.set(0, 3.25, -5.2);
    roof.rotation.y = isMutakhir ? 0 : Math.PI / 4;
    roof.castShadow = true;
    village.add(roof);

    if (era === 'logam' || isIndustri) {
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), metalMat);
      finial.position.set(0, 4.18, -5.2);
      village.add(finial);
    }

    if (isIndustri) {
      // Cerobong bata pabrik mini di samping balai
      const brickMat = new THREE.MeshStandardMaterial({ color: 0x8b3a2b, roughness: 0.9 });
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 3.8, 10), brickMat);
      stack.position.set(3.2, 1.9, -6.2);
      stack.castShadow = true;
      village.add(stack);
    }

    if (isListrik) {
      // Menara koil tembaga listrik
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 3.4, 8), metalMat);
      pylon.position.set(3.2, 1.7, -5.8);
      pylon.castShadow = true;
      village.add(pylon);
      const coilOrb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), lanternGlow);
      coilOrb.position.set(3.2, 3.55, -5.8);
      village.add(coilOrb);
    }

    if (isDigital) {
      // Menara antena & kristal data digital
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.28, 3.8, 10), metalMat);
      spire.position.set(3.2, 1.9, -5.8);
      village.add(spire);
      const dish = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.45, 14), stone);
      dish.position.set(3.2, 3.7, -5.8);
      dish.rotation.x = Math.PI / 3;
      village.add(dish);
      const nodeOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), lanternGlow);
      nodeOrb.position.set(0, 4.3, -5.2);
      village.add(nodeOrb);
    }

    if (isMutakhir) {
      // Kubah kaca ekologi & panel sayap surya
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 16, 12),
        new THREE.MeshPhysicalMaterial({
          color: 0xa7f3d0,
          transparent: true,
          opacity: 0.46,
          roughness: 0.1,
          clearcoat: 0.9,
        }),
      );
      dome.position.set(3.2, 1.25, -5.6);
      village.add(dome);
      const ecoCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), lanternGlow);
      ecoCore.position.set(0, 4.35, -5.2);
      village.add(ecoCore);
    }

    if (era === 'pertanian') {
      // Lumbung padi kecil di sisi kanan pendopo
      const barnBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 1.3), wood);
      barnBody.position.set(3.15, 0.8, -5.5);
      barnBody.castShadow = true;
      village.add(barnBody);
      const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.85, 4), thatch);
      barnRoof.position.set(3.15, 1.8, -5.5);
      barnRoof.rotation.y = Math.PI / 4;
      village.add(barnRoof);
    }

    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.55), wood);
    bench.position.set(0, 0.52, -5.8);
    bench.castShadow = true;
    village.add(bench);
  }

  // 2. Perapian / Monumen Energi Pusat di (-4.2, -2.4)
  const fireRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.14, 7, 12), stone);
  fireRing.rotation.x = Math.PI / 2;
  fireRing.position.set(-4.2, 0.1, -2.4);
  village.add(fireRing);

  if (isDigital || isMutakhir) {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 0.8, 8), metalMat);
    pedestal.position.set(-4.2, 0.42, -2.4);
    village.add(pedestal);
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), lanternGlow);
    beacon.position.set(-4.2, 1.15, -2.4);
    village.add(beacon);
  } else {
    for (let i = 0; i < 4; i += 1) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.85, 6), wood);
      log.position.set(-4.2, 0.18, -2.4);
      log.rotation.z = Math.PI / 2.2;
      log.rotation.y = (i / 4) * Math.PI;
      village.add(log);
    }
    const flameCore = new THREE.Mesh(
      new THREE.ConeGeometry(era === 'kegelapan' ? 0.18 : 0.28, era === 'kegelapan' ? 0.42 : 0.65, 7),
      new THREE.MeshStandardMaterial({
        color: 0xffb74d,
        emissive: 0xff6b1a,
        emissiveIntensity: era === 'kegelapan' ? 1.1 : 2.1,
      }),
    );
    flameCore.position.set(-4.2, 0.42, -2.4);
    village.add(flameCore);
  }

  // 3. 4 Tiang Penerangan Desa berevolusi (Obor Kayu -> Lentera Besi -> Lampu Listrik -> Tiang Surya)
  const lanternCoords = [
    { x: -4.8, z: 3.4 },
    { x: 4.8, z: 3.4 },
    { x: -4.8, z: -4.2 },
    { x: 4.8, z: -4.2 },
  ];
  for (const l of lanternCoords) {
    const poleMat = isIndustri || isListrik || isDigital || isMutakhir ? metalMat : wood;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 2.45, 7), poleMat);
    pole.position.set(l.x, 1.22, l.z);
    pole.castShadow = true;
    village.add(pole);

    const lampGeo = isListrik || isDigital || isMutakhir ? new THREE.SphereGeometry(0.2, 10, 8) : new THREE.BoxGeometry(0.28, 0.34, 0.28);
    const lamp = new THREE.Mesh(lampGeo, lanternGlow);
    lamp.position.set(l.x, 2.45, l.z);
    village.add(lamp);

    if (!isListrik && !isDigital && !isMutakhir) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 4), isIndustri ? metalMat : thatch);
      cap.position.set(l.x, 2.71, l.z);
      cap.rotation.y = Math.PI / 4;
      village.add(cap);
    }
  }

  return village;
}

export function createCaveDungeonLandmark(accentHex = 0x38bdf8): THREE.Group {
  const cave = new THREE.Group();
  const darkRock = new THREE.MeshStandardMaterial({ color: 0x444b54, roughness: 0.96 });
  const slateRock = new THREE.MeshStandardMaterial({ color: 0x5c6470, roughness: 0.92 });
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x05070a });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.92 });
  const railMetal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3 });
  const portalMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.55,
    roughness: 0.15,
    metalness: 0.25,
  });
  const portalVeilMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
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
  const dome = new THREE.Mesh(new THREE.DodecahedronGeometry(4.4, 1), darkRock);
  dome.position.set(0, 2.05, -1.7);
  dome.scale.set(1.32, 0.95, 1.12);
  dome.castShadow = true;
  dome.receiveShadow = true;
  cave.add(dome);

  const sideClusters = [
    { x: -3.5, y: 1.45, z: 0.35, s: 1.9 },
    { x: 3.5, y: 1.4, z: 0.3, s: 1.85 },
    { x: -2.4, y: 3.0, z: -0.55, s: 1.7 },
    { x: 2.4, y: 2.95, z: -0.55, s: 1.7 },
    { x: 0, y: 3.85, z: -0.2, s: 1.9 },
  ];
  for (const c of sideClusters) {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(c.s, 1), slateRock);
    boulder.position.set(c.x, c.y, c.z);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    cave.add(boulder);
  }

  // Mulut gua gelap menjorok ke dalam
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.15, 4.0, 12, 1, false, 0, Math.PI), voidMat);
  tunnel.rotation.z = Math.PI / 2;
  tunnel.rotation.y = Math.PI / 2;
  tunnel.position.set(0, 0.2, 0.85);
  cave.add(tunnel);

  const backingWall = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.0), voidMat);
  backingWall.position.set(0, 1.45, 0.82);
  cave.add(backingWall);

  // Portal energi masuk ke dalam gua
  const portalRing = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.14, 10, 28), portalMat);
  portalRing.position.set(0, 1.65, 2.18);
  cave.add(portalRing);

  const portalVeil = new THREE.Mesh(new THREE.CircleGeometry(1.48, 24), portalVeilMat);
  portalVeil.position.set(0, 1.65, 2.15);
  cave.add(portalVeil);

  // Kusen balok kayu tambang di mulut gua
  for (const px of [-1.95, 1.95]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.1, 0.34), wood);
    post.position.set(px, 1.55, 2.1);
    post.castShadow = true;
    cave.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.36, 0.42), wood);
  lintel.position.set(0, 3.1, 2.1);
  lintel.castShadow = true;
  cave.add(lintel);

  // Lentera gantung tambang
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 8), lanternMat);
  lamp.position.set(-1.35, 2.72, 2.25);
  cave.add(lamp);

  // Rel lori menuju mulut portal
  for (const rx of [-0.55, 0.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.8), railMetal);
    rail.position.set(rx, 0.05, 3.2);
    cave.add(rail);
  }
  for (let tz = 1.6; tz <= 4.8; tz += 0.75) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.16), wood);
    tie.position.set(0, 0.03, tz);
    cave.add(tie);
  }

  // Urat kristal penanda tipe gua
  const crystalPositions = [
    { x: -2.3, y: 2.05, z: 1.85, mat: portalMat },
    { x: 2.3, y: 1.9, z: 1.92, mat: portalMat },
    { x: -1.65, y: 3.2, z: 1.45, mat: silverMat },
    { x: 1.75, y: 3.1, z: 1.48, mat: goldMat },
  ];
  for (let i = 0; i < crystalPositions.length; i += 1) {
    const cp = crystalPositions[i];
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), cp.mat);
    crystal.position.set(cp.x, cp.y, cp.z);
    crystal.rotation.set(i * 0.4, i * 0.7, i * 0.3);
    cave.add(crystal);
  }

  cave.userData.portalRing = portalRing;
  return cave;
}

export function createDungeonInteriorRoom(caveId: CaveId, accentHex: number): THREE.Group {
  const room = new THREE.Group();
  const floorMat = new THREE.MeshStandardMaterial({
    color: caveId === 'gua_pawon' ? 0x2a2422 : caveId === 'gua_atap' ? 0x242032 : 0x262b33,
    roughness: 0.94,
  });
  const wallRock = new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.96 });
  const darkRock = new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.98 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    metalness: 0.25,
  });
  const torchFlame = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf97316,
    emissiveIntensity: 1.9,
  });

  // Lantai batu gua bundar radius 19m
  const floor = new THREE.Mesh(new THREE.CircleGeometry(19.5, 36), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  // Cincin lantai arena pusat
  const arenaRing = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 4.48, 36),
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.26, side: THREE.DoubleSide }),
  );
  arenaRing.rotation.x = -Math.PI / 2;
  arenaRing.position.y = 0.02;
  room.add(arenaRing);

  // Dinding batu & stalagmit keliling batas gua (r ~ 18.2m)
  const pillarCount = 20;
  for (let i = 0; i < pillarCount; i += 1) {
    const a = (i / pillarCount) * Math.PI * 2;
    const r = 18.4;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const pillar = new THREE.Mesh(
      new THREE.DodecahedronGeometry(2.6 + (i % 3) * 0.5, 1),
      i % 2 === 0 ? wallRock : darkRock,
    );
    pillar.position.set(px, 2.2 + (i % 2) * 0.6, pz);
    pillar.scale.set(1.2, 1.9, 1.2);
    pillar.receiveShadow = true;
    room.add(pillar);

    if (i % 2 === 0) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), crystalMat);
      crystal.position.set(Math.cos(a) * 16.2, 1.45, Math.sin(a) * 16.2);
      crystal.rotation.set(a, i * 0.5, 0.3);
      room.add(crystal);
    }

    if (i % 4 === 0) {
      const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.4, 6), darkRock);
      sconce.position.set(Math.cos(a) * 15.2, 0.7, Math.sin(a) * 15.2);
      room.add(sconce);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), torchFlame);
      flame.position.set(Math.cos(a) * 15.2, 1.55, Math.sin(a) * 15.2);
      room.add(flame);
    }
  }

  // Portal Keluar ke Alam Bebas di sisi selatan ruangan (0, 0, 14)
  const exitGroup = new THREE.Group();
  exitGroup.position.set(0, 0, 14.0);
  const exitBase = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 0.25, 16), wallRock);
  exitBase.position.y = 0.12;
  exitGroup.add(exitBase);

  const returnMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.7,
    roughness: 0.15,
  });
  const returnRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.15, 10, 28), returnMat);
  returnRing.position.y = 1.75;
  exitGroup.add(returnRing);

  const returnVeil = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 24),
    new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
  );
  returnVeil.position.y = 1.75;
  exitGroup.add(returnVeil);

  room.add(exitGroup);
  room.userData.returnRing = returnRing;
  return room;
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
  equippedAccessory?: string;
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

  const skin = new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.75 });
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4 });
  const shirt = new THREE.MeshStandardMaterial({
    color: style.torso,
    roughness: style.roughness,
    metalness: style.metalness,
  });
  const trousers = new THREE.MeshStandardMaterial({ color: style.pants, roughness: 0.84 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.82 });
  const trim = new THREE.MeshStandardMaterial({
    color: style.trim,
    roughness: 0.45,
    metalness: style.metalness > 0.3 ? 0.6 : 0.1,
  });
  const hair = new THREE.MeshStandardMaterial({ color: 0x2c1b12, roughness: 0.92 });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: appearance.isLocal ? 0xf43f5e : 0x38bdf8,
    roughness: 0.75,
  });

  const riderGroup = new THREE.Group();

  // Badan chibi proporsional & menggemaskan
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.56, 8, 14), shirt);
  torso.position.y = 1.24;
  torso.castShadow = true;
  riderGroup.add(torso);

  // Syal petualang lucu di leher
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 8, 16), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.66;
  riderGroup.add(scarf);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.06), scarfMat);
  scarfTail.position.set(0.14, 1.48, -0.32);
  scarfTail.rotation.x = 0.25;
  riderGroup.add(scarfTail);

  // Ransel petualang mini di punggung
  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.48, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.88 }),
  );
  backpack.position.set(0, 1.28, -0.36);
  backpack.castShadow = true;
  riderGroup.add(backpack);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.11, 16), trim);
  belt.position.y = 0.98;
  riderGroup.add(belt);

  // Tampilan jimat/asesoris bersinar di dada jika dipakai
  if (appearance.equippedAccessory && appearance.equippedAccessory !== 'tanpa-asesoris') {
    const accColor =
      appearance.equippedAccessory === 'inti_nusantara'
        ? 0x34d399
        : appearance.equippedAccessory === 'sabuk_kristal'
          ? 0xf43f5e
          : appearance.equippedAccessory === 'cincin_perak_gua'
            ? 0x38bdf8
            : appearance.equippedAccessory === 'gelang_vitalitas'
              ? 0x10b981
              : appearance.equippedAccessory === 'perisai_bros_baja'
                ? 0x94a3b8
                : appearance.equippedAccessory === 'cincin_bara_serang'
                  ? 0xf97316
                  : 0xfacc15;
    const charm = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({
        color: accColor,
        emissive: accColor,
        emissiveIntensity: 1.4,
      }),
    );
    charm.position.set(0, 1.42, 0.36);
    riderGroup.add(charm);
  }

  if (style.hasPauldrons) {
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), trim);
      pauldron.position.set(side * 0.44, 1.56, 0);
      pauldron.scale.set(1.15, 0.78, 1.15);
      pauldron.castShadow = true;
      riderGroup.add(pauldron);
    }
  }

  // Kepala chibi bundar lucu
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 16), skin);
  head.position.y = 2.08;
  head.scale.set(1.04, 0.98, 0.98);
  head.castShadow = true;
  riderGroup.add(head);

  // Pipi merona lucu
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), blushMat);
    cheek.position.set(side * 0.21, 1.98, 0.28);
    cheek.scale.set(1.3, 0.65, 0.4);
    riderGroup.add(cheek);
  }

  if (style.hasHelmet) {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      new THREE.MeshStandardMaterial({ color: style.helmetColor, metalness: 0.72, roughness: 0.28 }),
    );
    helm.position.y = 2.13;
    helm.castShadow = true;
    riderGroup.add(helm);
    if (style.visorColor) {
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.11, 0.2),
        new THREE.MeshStandardMaterial({
          color: style.visorColor,
          emissive: style.visorColor,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        }),
      );
      visor.position.set(0, 2.09, 0.29);
      riderGroup.add(visor);
    }
  } else {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.375, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hair,
    );
    hairCap.position.y = 2.18;
    riderGroup.add(hairCap);
    // Poni rambut & jambul imut
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 7), hair);
    tuft.position.set(0.06, 2.55, 0.04);
    tuft.rotation.z = -0.35;
    riderGroup.add(tuft);
  }

  // Mata besar berkilau (pupil hitam + kilau putih)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x161816 });
  const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), eyeMat);
    eye.position.set(side * 0.13, 2.09, 0.33);
    eye.scale.set(0.9, 1.18, 0.6);
    riderGroup.add(eye);
    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), sparkleMat);
    sparkle.position.set(side * 0.13 + 0.015, 2.12, 0.365);
    riderGroup.add(sparkle);
  }

  const armLeft = new THREE.Group();
  armLeft.position.set(-0.45, 1.52, 0);
  const armLeftMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.44, 6, 10), skin);
  armLeftMesh.position.y = -0.25;
  armLeftMesh.castShadow = true;
  armLeft.add(armLeftMesh);

  if (appearance.torchLit) {
    const torchStick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.03, 0.75, 6),
      new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.95 }),
    );
    torchStick.rotation.x = Math.PI / 3;
    torchStick.position.set(0, -0.45, 0.3);
    armLeft.add(torchStick);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffaa3b, emissive: 0xff6b1a, emissiveIntensity: 2.0 }),
    );
    ember.position.set(0, -0.28, 0.62);
    armLeft.add(ember);
  }
  riderGroup.add(armLeft);

  const armRight = new THREE.Group();
  armRight.position.set(0.45, 1.52, 0);
  const armRightMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.44, 6, 10), skin);
  armRightMesh.position.y = -0.25;
  armRightMesh.castShadow = true;
  armRight.add(armRightMesh);

  const heldGear = buildHeldGear(appearance.equippedWeapon, appearance.equippedTool);
  heldGear.position.set(0, -0.48, 0.08);
  armRight.add(heldGear);
  riderGroup.add(armRight);

  const legLeft = new THREE.Group();
  legLeft.position.set(-0.18, 0.48, 0);
  const legLeftMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.52, 6, 10), trousers);
  legLeftMesh.castShadow = true;
  const bootLeft = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), bootMat);
  bootLeft.position.set(0, -0.34, 0.05);
  bootLeft.scale.set(1.0, 0.72, 1.25);
  legLeft.add(legLeftMesh, bootLeft);

  const legRight = new THREE.Group();
  legRight.position.set(0.18, 0.48, 0);
  const legRightMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.52, 6, 10), trousers);
  legRightMesh.castShadow = true;
  const bootRight = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), bootMat);
  bootRight.position.set(0, -0.34, 0.05);
  bootRight.scale.set(1.0, 0.72, 1.25);
  legRight.add(legRightMesh, bootRight);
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

  const furColor = isBear ? 0x6b472f : isTiger ? 0xd98a36 : isWolf ? 0x7b8999 : 0x744d38;
  const bellyColor = isBear ? 0x9c7250 : isTiger ? 0xf7dfc2 : isWolf ? 0xd5dfe8 : 0xa3785d;
  const fur = new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.86 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: bellyColor, roughness: 0.88 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.9 });
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4 });
  const stoneArmor = new THREE.MeshStandardMaterial({ color: 0x7b8885, roughness: 0.85 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.45 });

  const bodyRadius = isBear ? 0.6 : isTiger ? 0.44 : isWolf ? 0.42 : 0.52;
  const bodyLength = isBear ? 0.95 : isTiger ? 0.9 : 0.76;
  const bodyY = isBear ? 0.86 : 0.66;

  // Tubuh bundar imut
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(bodyRadius, bodyLength, 8, 12), fur);
  body.rotation.z = Math.PI / 2;
  body.position.y = bodyY;
  body.castShadow = true;
  animal.add(body);

  // Perut berwarna lembut
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(bodyRadius * 0.72, bodyLength * 0.75, 6, 10), bellyMat);
  belly.rotation.z = Math.PI / 2;
  belly.position.set(0, bodyY - 0.14, 0);
  animal.add(belly);

  // Kepala lebih besar & proporsi imut
  const headRadius = isBear ? 0.5 : isTiger ? 0.42 : isWolf ? 0.39 : 0.44;
  const headX = isBear ? 0.84 : 0.68;
  const headY = isBear ? 1.12 : 0.86;
  const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 14, 12), fur);
  head.position.set(headX, headY, 0);
  head.scale.set(1.06, 0.96, 1.04);
  head.castShadow = true;
  animal.add(head);

  // Moncong imut bundar + hidung
  const snout = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius * 0.44, 10, 8),
    isWolf || isTiger || isBear ? bellyMat : new THREE.MeshStandardMaterial({ color: 0xf4a8b8, roughness: 0.7 }),
  );
  snout.position.set(headX + headRadius * 0.78, headY - 0.08, 0);
  snout.scale.set(0.85, 0.72, 0.95);
  animal.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), dark);
  nose.position.set(headX + headRadius * 1.12, headY - 0.02, 0);
  animal.add(nose);

  // Telinga imut dengan bagian dalam hangat
  for (const side of [-1, 1]) {
    const earGeo = isBear
      ? new THREE.SphereGeometry(0.16, 10, 8)
      : new THREE.ConeGeometry(0.12, 0.28, 7);
    const ear = new THREE.Mesh(earGeo, fur);
    ear.position.set(headX - 0.12, headY + headRadius * 0.78, side * (headRadius * 0.62));
    animal.add(ear);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), blushMat);
    cheek.position.set(headX + headRadius * 0.58, headY - 0.12, side * (headRadius * 0.68));
    cheek.scale.set(0.7, 0.65, 1.1);
    animal.add(cheek);
  }

  // Mata besar berkilau lucu
  const eyeIrisMat = new THREE.MeshBasicMaterial({ color: 0x161816 });
  const eyeSparkleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 8), eyeIrisMat);
    eye.position.set(headX + headRadius * 0.72, headY + 0.1, side * (headRadius * 0.48));
    animal.add(eye);
    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeSparkleMat);
    sparkle.position.set(headX + headRadius * 0.8, headY + 0.13, side * (headRadius * 0.5) + 0.015);
    animal.add(sparkle);
  }

  const legGeometry = new THREE.CapsuleGeometry(isBear ? 0.14 : 0.095, isBear ? 0.44 : 0.34, 6, 8);
  const legs: THREE.Mesh[] = [];
  for (const x of [isBear ? -0.48 : -0.38, isBear ? 0.48 : 0.36]) {
    for (const z of [isBear ? -0.32 : -0.24, isBear ? 0.32 : 0.24]) {
      const leg = new THREE.Mesh(legGeometry, fur);
      leg.position.set(x, isBear ? 0.32 : 0.25, z);
      leg.castShadow = true;
      animal.add(leg);
      legs.push(leg);
    }
  }

  if (isBear) {
    for (let i = 0; i < 3; i += 1) {
      const plate = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 - i * 0.03, 0), stoneArmor);
      plate.position.set(0.22 - i * 0.34, 1.42 - i * 0.04, 0);
      plate.scale.set(1.15, 0.65, 1.3);
      animal.add(plate);
    }
    const bobTail = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), bellyMat);
    bobTail.position.set(-0.82, 0.92, 0);
    animal.add(bobTail);
  } else if (isTiger) {
    for (let i = 0; i < 3; i += 1) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 6, 14), dark);
      stripe.rotation.y = Math.PI / 2;
      stripe.position.set(-0.2 + i * 0.25, bodyY, 0);
      animal.add(stripe);
    }
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.82, 6, 8), fur);
    tail.position.set(-0.84, 0.84, 0);
    tail.rotation.z = -Math.PI / 3;
    animal.add(tail);
  } else if (isWolf) {
    const collar = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), bellyMat);
    collar.position.set(0.32, 0.78, 0);
    collar.scale.set(0.65, 0.95, 1.05);
    animal.add(collar);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 8), bellyMat);
    tail.position.set(-0.78, 0.78, 0);
    tail.rotation.z = -Math.PI / 2.8;
    animal.add(tail);
  } else {
    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 6), hornMat);
      tusk.position.set(headX + 0.36, headY - 0.16, side * 0.22);
      tusk.rotation.z = -Math.PI / 3.2;
      animal.add(tusk);
    }
    const curlyTail = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 10), fur);
    curlyTail.position.set(-0.72, 0.76, 0);
    animal.add(curlyTail);
  }

  animal.userData = { type, legs };
  return animal;
}

export function createDungeonBossModel(bossLevel = 1, accentHex = 0xa855f7): THREE.Group {
  const boss = new THREE.Group();
  const scaleFactor = 1 + Math.min(0.55, Math.max(0, bossLevel - 1) * 0.055);

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x2a2438,
    roughness: 0.48,
    metalness: 0.55,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.35,
    roughness: 0.16,
    metalness: 0.3,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: accentHex,
    emissiveIntensity: 0.35,
    roughness: 0.28,
  });

  // Tubuh raksasa kristal berpelindung batu
  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), shellMat);
  torso.position.y = 1.95;
  torso.scale.set(1.15, 1.25, 0.95);
  torso.castShadow = true;
  boss.add(torso);

  // Inti kristal bersinar di dada bos
  const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), crystalMat);
  crystalCore.position.set(0, 2.0, 0.75);
  boss.add(crystalCore);

  // Kepala bertanduk mahkota bos
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), shellMat);
  head.position.set(0, 3.35, 0.2);
  head.castShadow = true;
  boss.add(head);

  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 7), hornMat);
    horn.position.set(side * 0.42, 3.88, 0.15);
    horn.rotation.z = -side * 0.35;
    boss.add(horn);

    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    eye.position.set(side * 0.22, 3.4, 0.72);
    boss.add(eye);

    const shoulderSpike = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crystalMat);
    shoulderSpike.position.set(side * 1.12, 2.65, 0);
    boss.add(shoulderSpike);
  }

  // Lengan cakar bos
  const armLeft = new THREE.Group();
  armLeft.position.set(-1.18, 2.42, 0);
  const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.05, 6, 8), shellMat);
  armLMesh.position.y = -0.58;
  armLMesh.castShadow = true;
  const clawL = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), crystalMat);
  clawL.position.set(0, -1.18, 0.18);
  armLeft.add(armLMesh, clawL);
  boss.add(armLeft);

  const armRight = new THREE.Group();
  armRight.position.set(1.18, 2.42, 0);
  const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.05, 6, 8), shellMat);
  armRMesh.position.y = -0.58;
  armRMesh.castShadow = true;
  const clawR = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), crystalMat);
  clawR.position.set(0, -1.18, 0.18);
  armRight.add(armRMesh, clawR);
  boss.add(armRight);

  const legs: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.1, 8), shellMat);
    leg.position.set(side * 0.48, 0.55, 0);
    leg.castShadow = true;
    boss.add(leg);
    legs.push(leg);
  }

  boss.scale.setScalar(scaleFactor);
  boss.userData = { type: 'boss', legs, armLeft, armRight, crystalCore };
  return boss;
}
