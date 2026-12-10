import * as THREE from 'three';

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
  | 'bijih_emas';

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
};

export function riverCenterZ(x: number): number {
  return 18 + Math.sin(x * 0.065) * 8.5 + Math.cos(x * 0.032) * 3.5;
}

export function isInRiver(x: number, z: number): boolean {
  const rz = riverCenterZ(x);
  return Math.abs(z - rz) < 4.2;
}

export function groundHeightAt(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);
  const rz = riverCenterZ(x);
  const riverDist = Math.abs(z - rz);

  // Gentle flat settlement basin near origin
  const settlementFlat = THREE.MathUtils.smoothstep(distFromCenter, 10, 26);

  // Multi-octave natural Earth hills
  let hill =
    (Math.sin(x * 0.055) * Math.cos(z * 0.055) * 1.8 +
      Math.sin(x * 0.12 + 1.3) * Math.sin(z * 0.11 + 0.7) * 0.65) *
    settlementFlat;

  // Northern-eastern rocky highlands
  const highlandFactor =
    THREE.MathUtils.smoothstep(x, 18, 56) * THREE.MathUtils.smoothstep(-z, 8, 52);
  hill += highlandFactor * 5.2;

  // Outer perimeter natural mountain ridge beyond playable radius 62
  const rim = THREE.MathUtils.smoothstep(distFromCenter, 58, 78);
  hill += rim * 7.5;

  // Riverbed carving
  if (riverDist < 6.8) {
    const t = 1 - THREE.MathUtils.smoothstep(riverDist, 1.5, 6.8);
    hill -= t * 1.65;
  }

  // Bridge flattening around x = 0 across the river
  if (Math.abs(x) < 4.5 && riverDist < 6.5) {
    return Math.max(-1.25, hill);
  }

  return hill;
}

export function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#386234';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const shade = (i % 5) * 7;
    ctx.fillStyle = `rgb(${48 + shade}, ${88 + shade}, ${44 + Math.floor(shade / 2)})`;
    ctx.fillRect(x, y, 2, 3);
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
  const leafColors = [0x2a6133, 0x35753d, 0x24562e, 0x3f7f40];
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColors[variant % leafColors.length],
    roughness: 0.86,
  });

  // Root buttresses
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + variant * 0.4;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.24, 0.95, 6), barkMat);
    root.position.set(Math.cos(angle) * 0.28, 0.36, Math.sin(angle) * 0.28);
    root.rotation.z = Math.cos(angle) * 0.45;
    root.rotation.x = -Math.sin(angle) * 0.45;
    root.castShadow = true;
    tree.add(root);
  }

  // Main trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 3.3, 9), barkMat);
  trunk.position.y = 1.65;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Secondary branches + layered organic canopies
  const crownOffsets = [
    { x: 0, y: 3.7, z: 0, r: 1.55 },
    { x: 0.95, y: 3.15, z: 0.55, r: 1.05 },
    { x: -0.9, y: 3.05, z: -0.45, r: 1.1 },
    { x: -0.3, y: 3.35, z: 0.85, r: 0.95 },
  ];

  crownOffsets.forEach((c, idx) => {
    if (idx > 0) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.35, 6), barkMat);
      branch.position.set(c.x * 0.45, 2.55, c.z * 0.45);
      branch.lookAt(c.x, c.y, c.z);
      branch.rotateX(Math.PI / 2);
      branch.castShadow = true;
      tree.add(branch);
    }
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r, 1), leafMat);
    canopy.position.set(c.x, c.y, c.z);
    canopy.scale.set(1.12, 0.78, 1.05);
    canopy.rotation.y = idx * 0.8 + variant;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    tree.add(canopy);
  });

  return tree;
}

export function createPineTree(variant = 0): THREE.Group {
  const tree = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x452d1d, roughness: 0.96 });
  const needleMat = new THREE.MeshStandardMaterial({
    color: variant % 2 === 0 ? 0x1e4d34 : 0x265c3c,
    roughness: 0.9,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 3.6, 8), barkMat);
  trunk.position.y = 1.8;
  trunk.castShadow = true;
  tree.add(trunk);

  const tiers = [
    { y: 1.75, r: 1.35, h: 1.55 },
    { y: 2.65, r: 1.08, h: 1.45 },
    { y: 3.5, r: 0.8, h: 1.25 },
    { y: 4.25, r: 0.5, h: 1.0 },
  ];
  tiers.forEach((tier, idx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 8), needleMat);
    cone.position.y = tier.y;
    cone.rotation.y = idx * 0.45;
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);
  });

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

  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 1.85), frondMat);
    frond.position.set(curX + Math.sin(angle) * 0.85, curY + 0.08, Math.cos(angle) * 0.85);
    frond.rotation.y = angle;
    frond.rotation.x = 0.34;
    frond.castShadow = true;
    palm.add(frond);
  }

  return palm;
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
  const activeId = weaponId !== 'tangan-kosong' ? weaponId : toolId;
  if (!activeId || activeId === 'tangan' || activeId === 'tangan-kosong') {
    return gear;
  }

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6a4425, roughness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x848e8a, roughness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb9c5cc, metalness: 0.88, roughness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd09b48, metalness: 0.85, roughness: 0.28 });

  if (activeId === 'tongkat-batu' || activeId === 'kapak_batu') {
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

  // Arms with pivot at shoulder for swing animation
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
  const thatch = new THREE.MeshStandardMaterial({ color: 0x9b824d, roughness: 0.96 });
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
    // Tier 1: Primitive thatch/leaf shelter
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.14, 8), stone);
    base.position.y = 0.07;
    base.receiveShadow = true;
    house.add(base);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 2.3, 6), thatch);
    roof.position.y = 1.25;
    roof.castShadow = true;
    roof.receiveShadow = true;
    house.add(roof);
    for (let i = 0; i < 4; i += 1) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.5, 6), wood);
      const a = (i / 4) * Math.PI * 2 + 0.4;
      pole.position.set(Math.cos(a) * 1.1, 1.15, Math.sin(a) * 1.1);
      pole.rotation.z = Math.cos(a) * 0.42;
      pole.rotation.x = -Math.sin(a) * 0.42;
      house.add(pole);
    }
  } else if (tier === 2) {
    // Tier 2: Wooden & Brick Settler Cabin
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
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.35, 0.12), new THREE.MeshStandardMaterial({ color: 0x3b2618 }));
    door.position.set(0, 0.68, 1.46);
    house.add(door);
  } else if (tier === 3) {
    // Tier 3: Industrial Metallurgy Stone Workshop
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
      new THREE.BoxGeometry(1.1, 0.8, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xffb74d, emissive: 0xff9800, emissiveIntensity: 0.85 }),
    );
    windowGlow.position.set(0.9, 1.4, 1.71);
    house.add(windowGlow);
  } else if (tier === 4) {
    // Tier 4: Modern Electric House
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 3.8), modernWall);
    floor1.position.y = 1.2;
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    house.add(floor1);
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.9, 2.8), modernWall);
    floor2.position.set(-0.5, 3.35, -0.3);
    floor2.castShadow = true;
    house.add(floor2);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 0.14), glass);
    win.position.set(0.5, 1.3, 1.9);
    house.add(win);
    const porchLight = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.12, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.4 }),
    );
    porchLight.position.set(0.5, 2.25, 1.95);
    house.add(porchLight);
  } else {
    // Tier 5: Smart Eco Solar Villa
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.5, 0.35, 12), stone);
    base.position.y = 0.18;
    base.receiveShadow = true;
    house.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.75, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), glass);
    dome.position.y = 0.35;
    dome.castShadow = true;
    house.add(dome);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.9, 2.4), modernWall);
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
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.5 }),
    );
    core.position.set(0, 3.25, 0);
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
  } else if (type === 'bijih_besi' || type === 'bijih_tembaga' || type === 'bijih_emas') {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 1), stoneMat);
    rock.position.y = 0.5;
    rock.scale.set(1.15, 0.85, 1.05);
    group.add(rock);
    const oreColor = type === 'bijih_besi' ? 0xb5643c : type === 'bijih_tembaga' ? 0x3ba88d : 0xf6c343;
    const oreMat = new THREE.MeshStandardMaterial({
      color: oreColor,
      metalness: 0.85,
      roughness: 0.25,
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
  } else if (type === 'kuarsa') {
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x8be4ff,
      emissive: 0x1e6091,
      emissiveIntensity: 0.45,
      metalness: 0.25,
      roughness: 0.15,
    });
    for (let i = 0; i < 4; i += 1) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85 + (i % 2) * 0.35, 6), crystalMat);
      const a = (i / 4) * Math.PI * 2;
      spire.position.set(Math.cos(a) * 0.2, 0.45, Math.sin(a) * 0.2);
      spire.rotation.z = Math.cos(a) * 0.28;
      group.add(spire);
    }
  }

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.castShadow = true;
  });
  return group;
}

export function createWildAnimal(type: 'serigala' | 'babi_hutan'): THREE.Group {
  const animal = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({
    color: type === 'serigala' ? 0x676b66 : 0x523728,
    roughness: 0.94,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.96 });

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(type === 'serigala' ? 0.38 : 0.52, 0.82, 6, 10),
    fur,
  );
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.65;
  body.castShadow = true;
  animal.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(type === 'serigala' ? 0.34 : 0.42, 12, 10), fur);
  head.position.set(0.65, 0.76, 0);
  head.scale.set(1.12, 0.84, 0.95);
  head.castShadow = true;
  animal.add(head);

  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), eyeMaterial);
    eye.position.set(0.88, 0.84, side * 0.17);
    animal.add(eye);
  }

  const legGeometry = new THREE.CylinderGeometry(0.075, 0.1, 0.52, 7);
  const legs: THREE.Mesh[] = [];
  for (const x of [-0.42, 0.4]) {
    for (const z of [-0.26, 0.26]) {
      const leg = new THREE.Mesh(legGeometry, dark);
      leg.position.set(x, 0.26, z);
      leg.castShadow = true;
      animal.add(leg);
      legs.push(leg);
    }
  }

  if (type === 'serigala') {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.7, 7), fur);
    tail.position.set(-0.78, 0.72, 0);
    tail.rotation.z = -Math.PI / 2.8;
    animal.add(tail);
  } else {
    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0xe6dcc8 }));
      tusk.position.set(0.9, 0.55, side * 0.2);
      tusk.rotation.z = -Math.PI / 2.5;
      animal.add(tusk);
    }
  }

  animal.userData = { type, legs };
  return animal;
}
