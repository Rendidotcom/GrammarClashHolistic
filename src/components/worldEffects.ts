import * as THREE from 'three';
import type { TechEra } from '../gameData';

/**
 * Tahap 2 — Sistem Visual Prosedural Nusantara 3D:
 * 1. Palet warna harmonis per area (desa, hutan, sungai/gurun tepian, gua/tambang, pegunungan)
 * 2. Siklus siang-malam & pencahayaan dinamis dengan lintasan matahari/bulan + nuansa Era Peradaban
 * 3. Sky Dome GLSL prosedural & Parallax Horizon berlapis (bukit jauh, punggung gunung, awan)
 * 4. Lima efek partikel prosedural hemat memori (kelopak bunga, kunang-kunang, debu cahaya, salju, hujan)
 * 5. Empat efek skill & sihir dengan glow aditif (api, es, petir, penyembuhan)
 */

export type WeatherMode = 'auto' | 'clear' | 'petals' | 'rain' | 'snow';
export type SkillType = 'fire' | 'ice' | 'lightning' | 'heal';
export type VisualAreaId = 'desa' | 'hutan' | 'gurun' | 'gua' | 'pegunungan';
export type TimeOfDayPhase = 'day' | 'dusk' | 'night';

export interface AreaVisualPalette {
  id: VisualAreaId;
  label: string;
  skyZenith: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  rimColor: number;
}

const AREA_PALETTES: Record<VisualAreaId, Record<TimeOfDayPhase, AreaVisualPalette>> = {
  desa: {
    day: {
      id: 'desa',
      label: 'Desa Damai Nusantara',
      skyZenith: 0x3b8ec4,
      skyHorizon: 0xb7e4f2,
      fogColor: 0xa4d7e6,
      fogDensity: 0.0072,
      hemiSky: 0xc8ebff,
      hemiGround: 0x375933,
      hemiIntensity: 0.92,
      sunColor: 0xfff3d4,
      sunIntensity: 1.72,
      rimColor: 0x7dd3fc,
    },
    dusk: {
      id: 'desa',
      label: 'Desa Damai Nusantara',
      skyZenith: 0x2c284a,
      skyHorizon: 0xe68c5c,
      fogColor: 0x78494b,
      fogDensity: 0.0115,
      hemiSky: 0xfdba74,
      hemiGround: 0x223026,
      hemiIntensity: 0.72,
      sunColor: 0xfb923c,
      sunIntensity: 1.15,
      rimColor: 0xf9a8d4,
    },
    night: {
      id: 'desa',
      label: 'Desa Damai Nusantara',
      skyZenith: 0x07101f,
      skyHorizon: 0x16293d,
      fogColor: 0x0d1b2a,
      fogDensity: 0.018,
      hemiSky: 0x4b6e94,
      hemiGround: 0x15231a,
      hemiIntensity: 0.56,
      sunColor: 0x9fc4f0,
      sunIntensity: 0.45,
      rimColor: 0x67e8f9,
    },
  },
  hutan: {
    day: {
      id: 'hutan',
      label: 'Hutan Tropis Nusantara',
      skyZenith: 0x2a7a78,
      skyHorizon: 0x99d9c8,
      fogColor: 0x7bc2b2,
      fogDensity: 0.0095,
      hemiSky: 0xa7f3d0,
      hemiGround: 0x1d3f29,
      hemiIntensity: 0.85,
      sunColor: 0xfef3c7,
      sunIntensity: 1.48,
      rimColor: 0x34d399,
    },
    dusk: {
      id: 'hutan',
      label: 'Hutan Tropis Nusantara',
      skyZenith: 0x1c2c38,
      skyHorizon: 0xd98a5f,
      fogColor: 0x4b4744,
      fogDensity: 0.013,
      hemiSky: 0xfcd34d,
      hemiGround: 0x16291e,
      hemiIntensity: 0.65,
      sunColor: 0xf59e0b,
      sunIntensity: 1.0,
      rimColor: 0x6ee7b7,
    },
    night: {
      id: 'hutan',
      label: 'Hutan Tropis Nusantara',
      skyZenith: 0x051316,
      skyHorizon: 0x102a2e,
      fogColor: 0x091c1e,
      fogDensity: 0.022,
      hemiSky: 0x386970,
      hemiGround: 0x0e2116,
      hemiIntensity: 0.48,
      sunColor: 0x7dd3fc,
      sunIntensity: 0.38,
      rimColor: 0x2dd4bf,
    },
  },
  gurun: {
    day: {
      id: 'gurun',
      label: 'Tepian Pasir & Sungai',
      skyZenith: 0x3c8ab5,
      skyHorizon: 0xf2dfc2,
      fogColor: 0xdccbb0,
      fogDensity: 0.008,
      hemiSky: 0xfef08a,
      hemiGround: 0x6b5838,
      hemiIntensity: 0.94,
      sunColor: 0xfff0c2,
      sunIntensity: 1.85,
      rimColor: 0xfbbf24,
    },
    dusk: {
      id: 'gurun',
      label: 'Tepian Pasir & Sungai',
      skyZenith: 0x3d2240,
      skyHorizon: 0xf97316,
      fogColor: 0x874539,
      fogDensity: 0.011,
      hemiSky: 0xfb923c,
      hemiGround: 0x3d2a1b,
      hemiIntensity: 0.72,
      sunColor: 0xf97316,
      sunIntensity: 1.2,
      rimColor: 0xfde68a,
    },
    night: {
      id: 'gurun',
      label: 'Tepian Pasir & Sungai',
      skyZenith: 0x0a1026,
      skyHorizon: 0x1e2b45,
      fogColor: 0x111a2e,
      fogDensity: 0.016,
      hemiSky: 0x5671a6,
      hemiGround: 0x1c1914,
      hemiIntensity: 0.5,
      sunColor: 0xa5b4fc,
      sunIntensity: 0.42,
      rimColor: 0x93c5fd,
    },
  },
  gua: {
    day: {
      id: 'gua',
      label: 'Lembah Mineral & Gua',
      skyZenith: 0x29445c,
      skyHorizon: 0x7d9bb5,
      fogColor: 0x5c7287,
      fogDensity: 0.012,
      hemiSky: 0x93c5fd,
      hemiGround: 0x2b3036,
      hemiIntensity: 0.78,
      sunColor: 0xe0f2fe,
      sunIntensity: 1.32,
      rimColor: 0x38bdf8,
    },
    dusk: {
      id: 'gua',
      label: 'Lembah Mineral & Gua',
      skyZenith: 0x1d243b,
      skyHorizon: 0x8a5b6e,
      fogColor: 0x413c4f,
      fogDensity: 0.0145,
      hemiSky: 0xa5b4fc,
      hemiGround: 0x202229,
      hemiIntensity: 0.62,
      sunColor: 0xfdba74,
      sunIntensity: 0.92,
      rimColor: 0x818cf8,
    },
    night: {
      id: 'gua',
      label: 'Lembah Mineral & Gua',
      skyZenith: 0x060b14,
      skyHorizon: 0x142236,
      fogColor: 0x0b1421,
      fogDensity: 0.023,
      hemiSky: 0x47688a,
      hemiGround: 0x12161c,
      hemiIntensity: 0.48,
      sunColor: 0x7dd3fc,
      sunIntensity: 0.36,
      rimColor: 0x38bdf8,
    },
  },
  pegunungan: {
    day: {
      id: 'pegunungan',
      label: 'Pegunungan Berbahaya',
      skyZenith: 0x2d5885,
      skyHorizon: 0xc2d8eb,
      fogColor: 0x9eb8cf,
      fogDensity: 0.0105,
      hemiSky: 0xdbeafe,
      hemiGround: 0x363d42,
      hemiIntensity: 0.86,
      sunColor: 0xfff8eb,
      sunIntensity: 1.62,
      rimColor: 0x93c5fd,
    },
    dusk: {
      id: 'pegunungan',
      label: 'Pegunungan Berbahaya',
      skyZenith: 0x271e3d,
      skyHorizon: 0xd96b59,
      fogColor: 0x694252,
      fogDensity: 0.014,
      hemiSky: 0xfca5a5,
      hemiGround: 0x26262e,
      hemiIntensity: 0.64,
      sunColor: 0xfb7185,
      sunIntensity: 1.05,
      rimColor: 0xfdba74,
    },
    night: {
      id: 'pegunungan',
      label: 'Pegunungan Berbahaya',
      skyZenith: 0x050914,
      skyHorizon: 0x132038,
      fogColor: 0x091121,
      fogDensity: 0.023,
      hemiSky: 0x4b6a94,
      hemiGround: 0x14171f,
      hemiIntensity: 0.46,
      sunColor: 0x93c5fd,
      sunIntensity: 0.4,
      rimColor: 0x60a5fa,
    },
  },
};

export function resolveVisualArea(biomeName: string, nearMineOrCave = false): VisualAreaId {
  if (nearMineOrCave) return 'gua';
  const lower = biomeName.toLowerCase();
  if (lower.includes('pegunungan') || lower.includes('berbahaya')) return 'pegunungan';
  if (lower.includes('sungai') || lower.includes('pasir') || lower.includes('gurun')) return 'gurun';
  if (lower.includes('hutan')) return 'hutan';
  if (lower.includes('gua') || lower.includes('tambang')) return 'gua';
  return 'desa';
}

export interface EraAtmosphereModifier {
  skyTint: number;
  skyBlend: number;
  horizonTint: number;
  horizonBlend: number;
  fogTint: number;
  fogScale: number;
  sunTint: number;
  sunBlend: number;
  sunBoost: number;
  rimTint: number;
  dustColor: number;
  auroraGlow: number;
}

export const ERA_ATMOSPHERE_MODIFIERS: Record<TechEra, EraAtmosphereModifier> = {
  kegelapan: {
    skyTint: 0x22303c,
    skyBlend: 0.24,
    horizonTint: 0x3b4d54,
    horizonBlend: 0.2,
    fogTint: 0x26353d,
    fogScale: 1.24,
    sunTint: 0xcbd5e1,
    sunBlend: 0.14,
    sunBoost: 0.88,
    rimTint: 0x64748b,
    dustColor: 0x94a3b8,
    auroraGlow: 0,
  },
  batu: {
    skyTint: 0xd99a4e,
    skyBlend: 0.1,
    horizonTint: 0xf4b270,
    horizonBlend: 0.12,
    fogTint: 0xb68a60,
    fogScale: 1.04,
    sunTint: 0xfdba74,
    sunBlend: 0.18,
    sunBoost: 1.02,
    rimTint: 0xfb923c,
    dustColor: 0xfcd34d,
    auroraGlow: 0,
  },
  pertanian: {
    skyTint: 0x5ab88c,
    skyBlend: 0.1,
    horizonTint: 0xbee3a8,
    horizonBlend: 0.14,
    fogTint: 0x97cfa8,
    fogScale: 0.96,
    sunTint: 0xfef08a,
    sunBlend: 0.15,
    sunBoost: 1.06,
    rimTint: 0x4ade80,
    dustColor: 0xd9f99d,
    auroraGlow: 0,
  },
  logam: {
    skyTint: 0xc88855,
    skyBlend: 0.11,
    horizonTint: 0xe6ad7c,
    horizonBlend: 0.13,
    fogTint: 0xb38a66,
    fogScale: 1.02,
    sunTint: 0xfde68a,
    sunBlend: 0.18,
    sunBoost: 1.05,
    rimTint: 0xf59e0b,
    dustColor: 0xfbbf24,
    auroraGlow: 0,
  },
  industri: {
    skyTint: 0x9a7b64,
    skyBlend: 0.18,
    horizonTint: 0xc99c74,
    horizonBlend: 0.22,
    fogTint: 0x8f7766,
    fogScale: 1.16,
    sunTint: 0xfca572,
    sunBlend: 0.2,
    sunBoost: 0.96,
    rimTint: 0xfbbf24,
    dustColor: 0xfdba74,
    auroraGlow: 0,
  },
  listrik: {
    skyTint: 0x38bdf8,
    skyBlend: 0.14,
    horizonTint: 0x93c5fd,
    horizonBlend: 0.14,
    fogTint: 0x7dd3fc,
    fogScale: 0.94,
    sunTint: 0xe0f2fe,
    sunBlend: 0.15,
    sunBoost: 1.08,
    rimTint: 0x38bdf8,
    dustColor: 0x7dd3fc,
    auroraGlow: 0.14,
  },
  digital: {
    skyTint: 0x3b82f6,
    skyBlend: 0.18,
    horizonTint: 0x818cf8,
    horizonBlend: 0.14,
    fogTint: 0x60a5fa,
    fogScale: 0.9,
    sunTint: 0xeff6ff,
    sunBlend: 0.16,
    sunBoost: 1.1,
    rimTint: 0x60a5fa,
    dustColor: 0x93c5fd,
    auroraGlow: 0.28,
  },
  mutakhir: {
    skyTint: 0x14b8a6,
    skyBlend: 0.2,
    horizonTint: 0x6ee7b7,
    horizonBlend: 0.18,
    fogTint: 0x5eead4,
    fogScale: 0.82,
    sunTint: 0xf0fdf4,
    sunBlend: 0.18,
    sunBoost: 1.12,
    rimTint: 0x34d399,
    dustColor: 0x6ee7b7,
    auroraGlow: 0.52,
  },
};

export function getAreaPalette(area: VisualAreaId, phase: TimeOfDayPhase, era?: TechEra): AreaVisualPalette {
  const base = AREA_PALETTES[area][phase];
  if (!era) return base;
  const mod = ERA_ATMOSPHERE_MODIFIERS[era];
  const c1 = new THREE.Color(base.skyZenith).lerp(new THREE.Color(mod.skyTint), mod.skyBlend);
  const c2 = new THREE.Color(base.skyHorizon).lerp(new THREE.Color(mod.horizonTint), mod.horizonBlend);
  const c3 = new THREE.Color(base.fogColor).lerp(new THREE.Color(mod.fogTint), mod.horizonBlend);
  return {
    ...base,
    skyZenith: c1.getHex(),
    skyHorizon: c2.getHex(),
    fogColor: c3.getHex(),
    fogDensity: base.fogDensity * mod.fogScale,
    sunIntensity: base.sunIntensity * mod.sunBoost,
  };
}

/**
 * Membuat tekstur partikel lingkaran lembut prosedural (tanpa aset gambar eksternal).
 */
function createSoftDiscTexture(innerHex: string, outerHex: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0, innerHex);
    grad.addColorStop(0.45, outerHex);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createRainStreakTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(8, 0, 8, 64);
    grad.addColorStop(0, 'rgba(186,230,253,0)');
    grad.addColorStop(0.5, 'rgba(224,242,254,0.85)');
    grad.addColorStop(1, 'rgba(186,230,253,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(5, 0, 6, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface ActiveSkillVfx {
  type: SkillType;
  age: number;
  duration: number;
  wx: number;
  wz: number;
  group: THREE.Group;
  ring: THREE.Mesh;
  core: THREE.Mesh;
  shards: THREE.Mesh[];
}

export interface VisualEffectsSystem {
  update: (params: {
    delta: number;
    elapsed: number;
    playerWX: number;
    playerWZ: number;
    playerGroundY: number;
    biomeName: string;
    timePhase: TimeOfDayPhase;
    weatherMode: WeatherMode;
    era?: TechEra;
    torchLit: boolean;
    nearMineOrCave: boolean;
    worldSize: number;
    hemisphere: THREE.HemisphereLight;
    sun: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    scene: THREE.Scene;
    groundHeightAt: (x: number, z: number, worldSize: number) => number;
    wrapDelta: (target: number, origin: number, worldSize: number) => number;
    earthCurvatureDrop: (lx: number, lz: number, worldSize: number) => number;
  }) => void;
  castSkill: (type: SkillType, wx: number, wz: number, groundY: number) => void;
  dispose: () => void;
}

export function createVisualEffectsSystem(scene: THREE.Scene): VisualEffectsSystem {
  // 1. Sky Dome GLSL Prosedural (gradien langit, cahaya matahari, bintang malam & aurora era modern)
  const skyUniforms = {
    uZenithColor: { value: new THREE.Color(0x3b8ec4) },
    uHorizonColor: { value: new THREE.Color(0xb7e4f2) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1c9) },
    uNightFactor: { value: 0.0 },
    uAuroraFactor: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const skyGeo = new THREE.SphereGeometry(176, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      uniform float uAuroraFactor;
      uniform float uTime;
      varying vec3 vWorldDir;

      float starHash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y * 0.85 + 0.18, 0.0, 1.0);
        vec3 sky = mix(uHorizonColor, uZenithColor, pow(h, 0.62));

        // Halo matahari / bulan
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunColor * pow(sunAmt, 14.0) * 0.42;
        sky += uSunColor * pow(sunAmt, 96.0) * 0.65;

        // Aurora lembut pada era listrik, digital & mutakhir
        if (uAuroraFactor > 0.02 && dir.y > 0.08) {
          float wave = sin(dir.x * 5.2 + uTime * 0.25) * cos(dir.z * 4.4 - uTime * 0.18);
          float band = smoothstep(0.18, 0.56, wave * 0.5 + 0.5) * smoothstep(0.08, 0.42, dir.y) * smoothstep(0.92, 0.36, dir.y);
          vec3 auroraCol = mix(vec3(0.18, 0.85, 0.72), vec3(0.36, 0.65, 0.98), 0.5 + 0.5 * sin(dir.x * 3.0 + uTime * 0.14));
          sky += auroraCol * band * uAuroraFactor * (0.16 + uNightFactor * 0.34);
        }

        // Bintang halus ketika malam
        if (uNightFactor > 0.05 && dir.y > 0.06) {
          vec3 grid = floor(dir * 135.0);
          float star = starHash(grid);
          if (star > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + star * 90.0);
            sky += vec3(0.85, 0.93, 1.0) * twinkle * uNightFactor * smoothstep(0.06, 0.32, dir.y);
          }
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  // Matahari & Bulan prosedural
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false }),
  );
  scene.add(sunDisc);

  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xdbeafe, fog: false }),
  );
  scene.add(moonDisc);

  // 2. Parallax Horizon Layers (Lapisan Pegunungan Jauh & Tengah + Awan Mengambang)
  const parallaxGroup = new THREE.Group();
  scene.add(parallaxGroup);

  const buildRidgeBand = (radius: number, baseHeight: number, amp: number, freq: number, colorHex: number, opacity: number) => {
    const segs = 64;
    const geo = new THREE.CylinderGeometry(radius, radius + 6, baseHeight, segs, 1, true);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      if (y > 0) {
        const angle = Math.atan2(pos.getZ(i), pos.getX(i));
        const crest =
          Math.sin(angle * freq) * amp +
          Math.cos(angle * (freq * 2.1) + 0.8) * (amp * 0.45) +
          Math.abs(Math.sin(angle * 3.0)) * (amp * 0.35);
        pos.setY(i, y + crest);
      }
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.BackSide,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = -4.5;
    return mesh;
  };

  const farRidge = buildRidgeBand(146, 20, 11.5, 7, 0x3b6380, 0.46);
  const midRidge = buildRidgeBand(118, 13, 6.8, 11, 0x2b4f4a, 0.52);
  parallaxGroup.add(farRidge);
  parallaxGroup.add(midRidge);

  // Lapisan awan tipis paralaks
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const cloudGeo = new THREE.SphereGeometry(1, 8, 6);
  const clouds: Array<{ mesh: THREE.Mesh; angle: number; radius: number; height: number; speed: number }> = [];
  for (let i = 0; i < 16; i += 1) {
    const c = new THREE.Mesh(cloudGeo, cloudMat);
    const angle = (i / 16) * Math.PI * 2;
    const radius = 84 + (i % 3) * 22;
    const height = 28 + (i % 4) * 5.5;
    c.scale.set(9 + (i % 4) * 2.5, 2.2, 4.5 + (i % 3) * 1.4);
    c.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    c.rotation.y = -angle;
    cloudGroup.add(c);
    clouds.push({ mesh: c, angle, radius, height, speed: 0.008 + (i % 3) * 0.004 });
  }
  scene.add(cloudGroup);

  // 3. Lima Efek Partikel Prosedural (Pooled BufferGeometry - Zero GC)
  const softGlowTex = createSoftDiscTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.45)');
  const petalTex = createSoftDiscTexture('rgba(255,235,244,1)', 'rgba(249,168,212,0.55)');
  const rainTex = createRainStreakTexture();

  // 3a. Kelopak Bunga (Petals)
  const PETAL_COUNT = 42;
  const petalPositions = new Float32Array(PETAL_COUNT * 3);
  const petalSeeds = Array.from({ length: PETAL_COUNT }, (_, i) => ({
    ox: ((i * 37) % 44) - 22,
    oy: 1.5 + (i % 11) * 1.1,
    oz: ((i * 53) % 44) - 22,
    speed: 0.8 + (i % 5) * 0.22,
    phase: i * 0.65,
  }));
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPositions, 3));
  const petalMat = new THREE.PointsMaterial({
    map: petalTex,
    color: 0xfbcfe8,
    size: 0.52,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const petalPoints = new THREE.Points(petalGeo, petalMat);
  scene.add(petalPoints);

  // 3b. Kunang-Kunang (Fireflies)
  const FF_COUNT = 34;
  const ffPositions = new Float32Array(FF_COUNT * 3);
  const ffSeeds = Array.from({ length: FF_COUNT }, (_, i) => ({
    angle: i * 1.75,
    radius: 3.5 + (i % 9) * 2.8,
    speed: 0.4 + (i % 5) * 0.14,
    phase: i * 0.8,
  }));
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPositions, 3));
  const ffMat = new THREE.PointsMaterial({
    map: softGlowTex,
    color: 0xd9f99d,
    size: 0.56,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ffPoints = new THREE.Points(ffGeo, ffMat);
  scene.add(ffPoints);

  // 3c. Debu Cahaya (Golden Light Dust / Cave Sparkles)
  const DUST_COUNT = 44;
  const dustPositions = new Float32Array(DUST_COUNT * 3);
  const dustSeeds = Array.from({ length: DUST_COUNT }, (_, i) => ({
    ox: ((i * 29) % 36) - 18,
    oy: 0.8 + (i % 8) * 1.15,
    oz: ((i * 41) % 36) - 18,
    phase: i * 0.55,
  }));
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    map: softGlowTex,
    color: 0xfef08a,
    size: 0.34,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // 3d. Salju Halus (Snow)
  const SNOW_COUNT = 75;
  const snowPositions = new Float32Array(SNOW_COUNT * 3);
  const snowSeeds = Array.from({ length: SNOW_COUNT }, (_, i) => ({
    ox: ((i * 31) % 48) - 24,
    oy: (i % 15) * 1.15,
    oz: ((i * 47) % 48) - 24,
    speed: 1.5 + (i % 4) * 0.45,
    phase: i * 0.4,
  }));
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    map: softGlowTex,
    color: 0xf0f9ff,
    size: 0.38,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  scene.add(snowPoints);

  // 3e. Hujan Ringan (Rain)
  const RAIN_COUNT = 95;
  const rainPositions = new Float32Array(RAIN_COUNT * 3);
  const rainSeeds = Array.from({ length: RAIN_COUNT }, (_, i) => ({
    ox: ((i * 23) % 44) - 22,
    oy: (i % 16) * 1.1,
    oz: ((i * 39) % 44) - 22,
    speed: 14 + (i % 5) * 2.2,
  }));
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    map: rainTex,
    color: 0xbae6fd,
    size: 0.85,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  scene.add(rainPoints);

  // 4. Empat Efek Skill & Sihir dengan Glow Aditif
  const vfxGroup = new THREE.Group();
  scene.add(vfxGroup);
  const activeVfx: ActiveSkillVfx[] = [];

  const castSkill = (type: SkillType, wx: number, wz: number, groundY: number) => {
    const group = new THREE.Group();
    const colorMap: Record<SkillType, number> = {
      fire: 0xff6b2b,
      ice: 0x38bdf8,
      lightning: 0xc084fc,
      heal: 0x34d399,
    };
    const accentHex = colorMap[type];

    const ringGeo = new THREE.RingGeometry(0.55, 1.05, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;
    group.add(ring);

    const coreGeo =
      type === 'lightning'
        ? new THREE.CylinderGeometry(0.14, 0.28, 12, 8)
        : type === 'heal'
          ? new THREE.CylinderGeometry(0.85, 1.05, 3.6, 18, 1, true)
          : new THREE.IcosahedronGeometry(0.65, 1);
    const coreMat = new THREE.MeshBasicMaterial({
      color: type === 'lightning' ? 0xe0f2fe : accentHex,
      transparent: true,
      opacity: type === 'heal' ? 0.45 : 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: type === 'heal' ? THREE.DoubleSide : THREE.FrontSide,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.y = type === 'lightning' ? 6.0 : type === 'heal' ? 1.8 : 1.1;
    group.add(core);

    const shards: THREE.Mesh[] = [];
    const shardCount = 8;
    const shardGeo =
      type === 'ice'
        ? new THREE.ConeGeometry(0.16, 0.72, 5)
        : new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < shardCount; i += 1) {
      const shardMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? accentHex : 0xffffff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const shard = new THREE.Mesh(shardGeo, shardMat);
      const a = (i / shardCount) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 1.1, 0.8, Math.sin(a) * 1.1);
      group.add(shard);
      shards.push(shard);
    }

    group.userData = { baseY: groundY };
    vfxGroup.add(group);
    activeVfx.push({
      type,
      age: 0,
      duration: type === 'lightning' ? 0.85 : 1.25,
      wx,
      wz,
      group,
      ring,
      core,
      shards,
    });
  };

  // State untuk transisi palet warna halus antar area
  const curZenith = new THREE.Color(0x3b8ec4);
  const curHorizon = new THREE.Color(0xb7e4f2);
  const curFog = new THREE.Color(0xa4d7e6);
  const curHemiSky = new THREE.Color(0xc8ebff);
  const curHemiGround = new THREE.Color(0x375933);
  const curSun = new THREE.Color(0xfff3d4);
  const curRim = new THREE.Color(0x7dd3fc);
  const curFarRidge = new THREE.Color(0x3b6380);
  const curMidRidge = new THREE.Color(0x2b4f4a);

  const tmpColor = new THREE.Color();
  const tmpEraColor = new THREE.Color();

  const update: VisualEffectsSystem['update'] = ({
    delta,
    elapsed,
    playerWX,
    playerWZ,
    playerGroundY,
    biomeName,
    timePhase,
    weatherMode,
    era = 'kegelapan',
    torchLit,
    nearMineOrCave,
    worldSize,
    hemisphere,
    sun,
    rimLight,
    scene: targetScene,
    groundHeightAt,
    wrapDelta,
    earthCurvatureDrop,
  }) => {
    const areaId = resolveVisualArea(biomeName, nearMineOrCave);
    const pal = getAreaPalette(areaId, timePhase);
    const eraMod = ERA_ATMOSPHERE_MODIFIERS[era] || ERA_ATMOSPHERE_MODIFIERS.kegelapan;
    const lerpSpeed = Math.min(1, delta * 2.2);

    // Transisi warna palet area, siklus siang-malam, dan suasana Era peradaban (zero GC)
    tmpColor.setHex(pal.skyZenith).lerp(tmpEraColor.setHex(eraMod.skyTint), eraMod.skyBlend);
    curZenith.lerp(tmpColor, lerpSpeed);
    tmpColor.setHex(pal.skyHorizon).lerp(tmpEraColor.setHex(eraMod.horizonTint), eraMod.horizonBlend);
    curHorizon.lerp(tmpColor, lerpSpeed);
    tmpColor.setHex(pal.fogColor).lerp(tmpEraColor.setHex(eraMod.fogTint), eraMod.horizonBlend);
    curFog.lerp(tmpColor, lerpSpeed);

    curHemiSky.lerp(tmpColor.setHex(pal.hemiSky), lerpSpeed);
    curHemiGround.lerp(tmpColor.setHex(pal.hemiGround), lerpSpeed);
    tmpColor.setHex(pal.sunColor).lerp(tmpEraColor.setHex(eraMod.sunTint), eraMod.sunBlend);
    curSun.lerp(tmpColor, lerpSpeed);
    tmpColor.setHex(pal.rimColor).lerp(tmpEraColor.setHex(eraMod.rimTint), 0.32);
    curRim.lerp(tmpColor, lerpSpeed);

    hemisphere.color.copy(curHemiSky);
    hemisphere.groundColor.copy(curHemiGround);
    const targetHemiInt = (timePhase === 'night' && torchLit ? pal.hemiIntensity + 0.14 : pal.hemiIntensity) * (era === 'kegelapan' ? 0.94 : 1.02);
    hemisphere.intensity = THREE.MathUtils.lerp(hemisphere.intensity, targetHemiInt, lerpSpeed);

    sun.color.copy(curSun);
    sun.intensity = THREE.MathUtils.lerp(sun.intensity, pal.sunIntensity * eraMod.sunBoost, lerpSpeed);
    rimLight.color.copy(curRim);

    if (targetScene.fog && targetScene.fog instanceof THREE.FogExp2) {
      targetScene.fog.color.copy(curFog);
      const baseDensity = pal.fogDensity * eraMod.fogScale;
      const targetDensity = timePhase === 'night' && torchLit ? baseDensity * 0.85 : baseDensity;
      targetScene.fog.density = THREE.MathUtils.lerp(targetScene.fog.density, targetDensity, lerpSpeed);
    }
    if (targetScene.background instanceof THREE.Color) {
      targetScene.background.copy(curHorizon);
    }

    // Posisi matahari & bulan di lintasan langit
    const sunElev = timePhase === 'day' ? 0.72 : timePhase === 'dusk' ? 0.18 : -0.45;
    const sunAzim = 0.55 + Math.sin(elapsed * 0.025) * 0.15;
    skyUniforms.uSunDir.value.set(Math.cos(sunAzim), Math.max(0.08, sunElev), Math.sin(sunAzim)).normalize();
    skyUniforms.uZenithColor.value.copy(curZenith);
    skyUniforms.uHorizonColor.value.copy(curHorizon);
    skyUniforms.uSunColor.value.copy(curSun);
    skyUniforms.uNightFactor.value = THREE.MathUtils.lerp(
      skyUniforms.uNightFactor.value,
      timePhase === 'night' ? 1.0 : timePhase === 'dusk' ? 0.35 : 0.0,
      lerpSpeed,
    );
    skyUniforms.uAuroraFactor.value = THREE.MathUtils.lerp(
      skyUniforms.uAuroraFactor.value,
      eraMod.auroraGlow,
      lerpSpeed,
    );
    skyUniforms.uTime.value = elapsed;

    sun.position.set(
      Math.cos(sunAzim) * 34,
      timePhase === 'night' ? 28 : timePhase === 'dusk' ? 18 : 42,
      Math.sin(sunAzim) * 34,
    );

    sunDisc.visible = timePhase !== 'night';
    if (sunDisc.visible) {
      sunDisc.position.copy(skyUniforms.uSunDir.value).multiplyScalar(155);
      (sunDisc.material as THREE.MeshBasicMaterial).color.copy(curSun);
    }
    moonDisc.visible = timePhase !== 'day';
    if (moonDisc.visible) {
      moonDisc.position.set(-Math.cos(sunAzim) * 148, timePhase === 'night' ? 62 : 24, -Math.sin(sunAzim) * 148);
    }

    // Parallax horizon mengikuti pergerakan pemain secara proporsional
    const farMat = farRidge.material as THREE.MeshBasicMaterial;
    const midMat = midRidge.material as THREE.MeshBasicMaterial;
    curFarRidge.lerp(curZenith, 0.4).lerp(curHorizon, 0.5);
    curMidRidge.lerp(curHemiGround, 0.5).lerp(curHorizon, 0.35);
    farMat.color.copy(curFarRidge);
    midMat.color.copy(curMidRidge);
    farRidge.position.x = -wrapDelta(playerWX, 0, worldSize) * 0.04;
    farRidge.position.z = -wrapDelta(playerWZ, 0, worldSize) * 0.04;
    midRidge.position.x = -wrapDelta(playerWX, 0, worldSize) * 0.09;
    midRidge.position.z = -wrapDelta(playerWZ, 0, worldSize) * 0.09;

    cloudMat.color.copy(timePhase === 'night' ? curZenith : curHorizon).lerp(tmpColor.setHex(0xffffff), timePhase === 'night' ? 0.25 : 0.72);
    cloudMat.opacity = timePhase === 'night' ? 0.14 : 0.38;
    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      const a = c.angle + elapsed * c.speed;
      c.mesh.position.set(
        Math.cos(a) * c.radius - playerWX * 0.05,
        c.height,
        Math.sin(a) * c.radius - playerWZ * 0.05,
      );
      c.mesh.rotation.y = -a;
    }

    // Tentukan cuaca aktif (auto mengikuti bioma/siklus atau pilihan manual pemain)
    const autoWeather: WeatherMode =
      areaId === 'pegunungan'
        ? 'snow'
        : areaId === 'hutan' && timePhase !== 'day'
          ? 'rain'
          : areaId === 'desa'
            ? 'petals'
            : 'clear';
    const activeWeather = weatherMode === 'auto' ? autoWeather : weatherMode;

    // 3a. Update Kelopak Bunga
    petalPoints.visible = activeWeather === 'petals' && timePhase !== 'night';
    if (petalPoints.visible) {
      for (let i = 0; i < PETAL_COUNT; i += 1) {
        const s = petalSeeds[i];
        const yFall = ((s.oy - elapsed * s.speed * 0.65) % 10 + 10) % 10;
        const px = s.ox + Math.sin(elapsed * 0.9 + s.phase) * 1.4;
        const pz = s.oz + Math.cos(elapsed * 0.75 + s.phase) * 1.4;
        petalPositions[i * 3] = px;
        petalPositions[i * 3 + 1] = playerGroundY + 0.5 + yFall;
        petalPositions[i * 3 + 2] = pz;
      }
      (petalGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 3b. Update Kunang-Kunang (senja/malam/hutan)
    ffPoints.visible = timePhase !== 'day' || areaId === 'hutan';
    if (ffPoints.visible) {
      ffMat.opacity = timePhase === 'night' ? 0.92 : 0.55;
      for (let i = 0; i < FF_COUNT; i += 1) {
        const s = ffSeeds[i];
        const wx = Math.cos(s.angle + elapsed * s.speed * 0.14) * s.radius;
        const wz = Math.sin(s.angle + elapsed * s.speed * 0.14) * s.radius;
        const rx = wrapDelta(wx, playerWX, worldSize);
        const rz = wrapDelta(wz, playerWZ, worldSize);
        const gy = groundHeightAt(wx, wz, worldSize) - earthCurvatureDrop(rx, rz, worldSize);
        ffPositions[i * 3] = rx;
        ffPositions[i * 3 + 1] = gy + 1.05 + Math.sin(elapsed * 2.3 + s.phase) * 0.48;
        ffPositions[i * 3 + 2] = rz;
      }
      (ffGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 3c. Update Debu Cahaya
    dustPoints.visible = activeWeather !== 'rain';
    if (dustPoints.visible) {
      dustMat.color.setHex(areaId === 'gua' ? 0x7dd3fc : areaId === 'hutan' ? 0xa7f3d0 : eraMod.dustColor);
      dustMat.opacity = timePhase === 'day' ? 0.55 : 0.32;
      for (let i = 0; i < DUST_COUNT; i += 1) {
        const s = dustSeeds[i];
        dustPositions[i * 3] = s.ox + Math.sin(elapsed * 0.45 + s.phase) * 0.8;
        dustPositions[i * 3 + 1] = playerGroundY + s.oy + Math.cos(elapsed * 0.65 + s.phase) * 0.35;
        dustPositions[i * 3 + 2] = s.oz + Math.cos(elapsed * 0.4 + s.phase) * 0.8;
      }
      (dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 3d. Update Salju
    snowPoints.visible = activeWeather === 'snow';
    if (snowPoints.visible) {
      for (let i = 0; i < SNOW_COUNT; i += 1) {
        const s = snowSeeds[i];
        const yFall = ((s.oy - elapsed * s.speed) % 16 + 16) % 16;
        snowPositions[i * 3] = s.ox + Math.sin(elapsed * 0.8 + s.phase) * 0.9;
        snowPositions[i * 3 + 1] = playerGroundY + 0.3 + yFall;
        snowPositions[i * 3 + 2] = s.oz + Math.cos(elapsed * 0.7 + s.phase) * 0.9;
      }
      (snowGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 3e. Update Hujan
    rainPoints.visible = activeWeather === 'rain';
    if (rainPoints.visible) {
      for (let i = 0; i < RAIN_COUNT; i += 1) {
        const s = rainSeeds[i];
        const yFall = ((s.oy - elapsed * s.speed) % 16 + 16) % 16;
        rainPositions[i * 3] = s.ox + (16 - yFall) * 0.08;
        rainPositions[i * 3 + 1] = playerGroundY + 0.2 + yFall;
        rainPositions[i * 3 + 2] = s.oz;
      }
      (rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 4. Update Efek Skill & Sihir dengan Glow Aditif
    for (let i = activeVfx.length - 1; i >= 0; i -= 1) {
      const fx = activeVfx[i];
      fx.age += delta;
      const t = fx.age / fx.duration;
      if (t >= 1) {
        vfxGroup.remove(fx.group);
        fx.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
        activeVfx.splice(i, 1);
        continue;
      }

      const rx = wrapDelta(fx.wx, playerWX, worldSize);
      const rz = wrapDelta(fx.wz, playerWZ, worldSize);
      const gy = groundHeightAt(fx.wx, fx.wz, worldSize) - earthCurvatureDrop(rx, rz, worldSize);
      fx.group.position.set(rx, gy, rz);

      const easeOut = 1 - Math.pow(1 - t, 3);
      const fade = Math.max(0, 1 - t);

      fx.ring.scale.setScalar(1 + easeOut * (fx.type === 'heal' ? 2.1 : 3.2));
      (fx.ring.material as THREE.MeshBasicMaterial).opacity = fade * 0.92;

      if (fx.type === 'fire') {
        fx.core.scale.setScalar(1 + Math.sin(t * Math.PI) * 1.65);
        fx.core.rotation.y += delta * 4.5;
        (fx.core.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
      } else if (fx.type === 'ice') {
        fx.core.scale.setScalar(0.8 + easeOut * 1.4);
        fx.core.rotation.y -= delta * 3.5;
        fx.core.rotation.x += delta * 2.1;
        (fx.core.material as THREE.MeshBasicMaterial).opacity = fade * 0.8;
      } else if (fx.type === 'lightning') {
        fx.core.position.x = Math.sin(elapsed * 65) * 0.16 * fade;
        fx.core.scale.set(1 + (1 - t) * 0.6, 1, 1 + (1 - t) * 0.6);
        (fx.core.material as THREE.MeshBasicMaterial).opacity = Math.pow(fade, 0.7);
      } else {
        fx.core.rotation.y += delta * 2.2;
        fx.core.scale.set(1 + easeOut * 0.35, 0.8 + easeOut * 0.55, 1 + easeOut * 0.35);
        (fx.core.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.48;
      }

      for (let sIdx = 0; sIdx < fx.shards.length; sIdx += 1) {
        const shard = fx.shards[sIdx];
        const baseA = (sIdx / fx.shards.length) * Math.PI * 2 + elapsed * (fx.type === 'heal' ? 2.4 : 4.2);
        const rad = fx.type === 'heal' ? 0.9 + t * 0.5 : 0.75 + easeOut * 2.6;
        const height =
          fx.type === 'heal'
            ? 0.4 + easeOut * 2.8 + (sIdx % 3) * 0.25
            : fx.type === 'fire'
              ? 0.5 + Math.sin(t * Math.PI) * 1.8
              : 0.4 + (1 - t) * 1.4;
        shard.position.set(Math.cos(baseA) * rad, height, Math.sin(baseA) * rad);
        shard.rotation.y = -baseA;
        shard.rotation.z += delta * 5;
        (shard.material as THREE.MeshBasicMaterial).opacity = fade * 0.9;
      }
    }
  };

  const dispose = () => {
    softGlowTex.dispose();
    petalTex.dispose();
    rainTex.dispose();
    [skyDome, sunDisc, moonDisc, farRidge, midRidge, petalPoints, ffPoints, dustPoints, snowPoints, rainPoints].forEach(
      (obj) => {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      },
    );
    cloudGeo.dispose();
    cloudMat.dispose();
    scene.remove(skyDome, sunDisc, moonDisc, parallaxGroup, cloudGroup, petalPoints, ffPoints, dustPoints, snowPoints, rainPoints, vfxGroup);
  };

  return { update, castSkill, dispose };
}
