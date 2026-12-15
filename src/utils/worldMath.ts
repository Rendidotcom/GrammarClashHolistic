export const WORLD_BASE_SIZE = 160;
export const WORLD_EXPAND_STEP = 64;
export const PLAYERS_PER_EXPANSION = 10;
export const PEACEFUL_VILLAGE_RADIUS = 30;
export const MOUNTAIN_DANGER_MIN_DIST = 44;

export interface WorldMetrics {
  worldTier: number;
  worldSize: number;
  halfSize: number;
  worldPopulation: number;
  nextExpansionAt: number;
}

export interface WorldPond {
  id: string;
  name: string;
  wx: number;
  wz: number;
  radius: number;
  biome: 'desa' | 'hutan' | 'lembah';
  rarityBonus: number;
}

export type ZoneSafety = 'safe' | 'wild' | 'danger';

export function computeWorldMetrics(effectivePlayers: number, activeCount = effectivePlayers): WorldMetrics {
  const safeCount = Math.max(1, Math.floor(effectivePlayers));
  const worldTier = Math.max(1, Math.ceil(safeCount / PLAYERS_PER_EXPANSION));
  const worldSize = WORLD_BASE_SIZE + (worldTier - 1) * WORLD_EXPAND_STEP;
  return {
    worldTier,
    worldSize,
    halfSize: worldSize / 2,
    worldPopulation: Math.max(1, Math.floor(activeCount)),
    nextExpansionAt: worldTier * PLAYERS_PER_EXPANSION + 1,
  };
}

export function wrapCoord(value: number, worldSize = WORLD_BASE_SIZE): number {
  const half = worldSize / 2;
  let v = ((value + half) % worldSize);
  if (v < 0) v += worldSize;
  return v - half;
}

export function wrapDelta(target: number, origin: number, worldSize = WORLD_BASE_SIZE): number {
  let d = target - origin;
  const half = worldSize / 2;
  if (d > half) d -= Math.ceil((d - half) / worldSize) * worldSize;
  if (d < -half) d += Math.ceil((-d - half) / worldSize) * worldSize;
  return d;
}

export function wrappedDistance(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  worldSize = WORLD_BASE_SIZE,
): number {
  return Math.hypot(wrapDelta(x1, x2, worldSize), wrapDelta(z1, z2, worldSize));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function riverCenterZ(x: number, worldSize = WORLD_BASE_SIZE): number {
  const ax = (x / worldSize) * Math.PI * 2;
  return 20 + Math.sin(ax * 2) * 7.5 + Math.cos(ax) * 3.0;
}

export function isInRiver(x: number, z: number, worldSize = WORLD_BASE_SIZE): boolean {
  const rz = riverCenterZ(x, worldSize);
  return Math.abs(wrapDelta(z, rz, worldSize)) < 4.2;
}

/**
 * Scenic fishable ponds scattered across safe & wild regions of the Earth.
 * Each pond lies well clear of the main winding river and offers varied strange fish.
 */
export function getWorldPonds(worldSize = WORLD_BASE_SIZE): WorldPond[] {
  const core: WorldPond[] = [
    {
      id: 'telaga-desa',
      name: 'Telaga Teratai Desa Damai',
      wx: 12.5,
      wz: -8.5,
      radius: 5.8,
      biome: 'desa',
      rarityBonus: 0,
    },
    {
      id: 'kolam-kristal',
      name: 'Kolam Kristal Hutan Tropis',
      wx: -26,
      wz: -15,
      radius: 6.4,
      biome: 'hutan',
      rarityBonus: 1,
    },
    {
      id: 'danau-purba',
      name: 'Danau Lumut Purba',
      wx: 20,
      wz: 42,
      radius: 6.8,
      biome: 'lembah',
      rarityBonus: 2,
    },
  ];

  const extra = Math.max(0, Math.floor((worldSize - WORLD_BASE_SIZE) / 64) * 2);
  const half = worldSize / 2;
  for (let i = 0; i < extra; i += 1) {
    const angle = i * 2.45 + 1.1;
    const dist = Math.min(half - 16, 68 + i * 16);
    const wx = Number(wrapCoord(Math.cos(angle) * dist, worldSize).toFixed(1));
    const wz = Number(wrapCoord(Math.sin(angle) * dist, worldSize).toFixed(1));
    if (isInRiver(wx, wz, worldSize)) continue;
    core.push({
      id: `kolam-ekspansi-${i + 1}`,
      name: `Sendang Aneh Sektor ${i + 1}`,
      wx,
      wz,
      radius: 6.0,
      biome: i % 2 === 0 ? 'hutan' : 'lembah',
      rarityBonus: 1 + (i % 2),
    });
  }

  return core;
}

export function getPondAt(x: number, z: number, worldSize = WORLD_BASE_SIZE): WorldPond | null {
  for (const pond of getWorldPonds(worldSize)) {
    if (wrappedDistance(x, z, pond.wx, pond.wz, worldSize) <= pond.radius + 0.6) {
      return pond;
    }
  }
  return null;
}

export function findNearestPond(
  x: number,
  z: number,
  worldSize = WORLD_BASE_SIZE,
): { pond: WorldPond; distance: number } {
  const ponds = getWorldPonds(worldSize);
  let best = ponds[0];
  let bestDist = Infinity;
  for (const pond of ponds) {
    const d = wrappedDistance(x, z, pond.wx, pond.wz, worldSize);
    if (d < bestDist) {
      bestDist = d;
      best = pond;
    }
  }
  return { pond: best, distance: bestDist };
}

/**
 * Raw elevation before pond basin carving so we can align water surfaces cleanly.
 */
function baseElevationAt(wx: number, wz: number, worldSize: number): number {
  const ax = (wx / worldSize) * Math.PI * 2;
  const az = (wz / worldSize) * Math.PI * 2;
  const distFromCenter = wrappedDistance(wx, wz, 0, 0, worldSize);

  const settlementFlat = smoothstep(16, 30, distFromCenter);

  let hill =
    (Math.sin(ax * 2) * Math.cos(az * 2) * 1.65 +
      Math.sin(ax * 4 + 1.3) * Math.sin(az * 4 + 0.7) * 0.62) *
    settlementFlat;

  // Dramatic rocky mountain highlands kept far outside the peaceful village
  const mountainDistanceMask = smoothstep(34, 48, distFromCenter);
  const highlandWave = Math.max(0, Math.sin(ax) * -Math.sin(az));
  const secondaryRidge = Math.max(0, Math.cos(ax * 1.5 + 0.6) * Math.sin(az * 1.5 - 0.5));
  hill +=
    (Math.pow(highlandWave, 1.3) * 8.2 + Math.pow(secondaryRidge, 1.6) * 4.4) *
    mountainDistanceMask;

  // Riverbed carving
  const rz = riverCenterZ(wx, worldSize);
  const riverDist = Math.abs(wrapDelta(wz, rz, worldSize));
  if (riverDist < 6.8) {
    const t = 1 - smoothstep(1.5, 6.8, riverDist);
    hill -= t * 1.65;
  }

  // Keep central bridge crossing around x = 0 walkable
  if (Math.abs(wrapDelta(wx, 0, worldSize)) < 4.5 && riverDist < 6.5) {
    return Math.max(-1.25, hill);
  }

  return hill;
}

export function pondWaterSurfaceY(pond: WorldPond, worldSize = WORLD_BASE_SIZE): number {
  // Sample gentle rim height around pond center so pond water rests below the grassy bank
  const rim = baseElevationAt(pond.wx, pond.wz, worldSize);
  return rim - 0.14;
}

/**
 * Strictly periodic terrain height across [-worldSize/2, +worldSize/2)
 * so wrapping around the Earth has zero seam or cliff at any meridian.
 */
export function groundHeightAt(x: number, z: number, worldSize = WORLD_BASE_SIZE): number {
  const wx = wrapCoord(x, worldSize);
  const wz = wrapCoord(z, worldSize);
  let hill = baseElevationAt(wx, wz, worldSize);

  // Sculpt tranquil pond basins with smooth walkable shorebanks
  const ponds = getWorldPonds(worldSize);
  for (const pond of ponds) {
    const d = wrappedDistance(wx, wz, pond.wx, pond.wz, worldSize);
    const outerRim = pond.radius + 3.2;
    if (d < outerRim) {
      const targetRimY = baseElevationAt(pond.wx, pond.wz, worldSize);
      const bankBlend = 1 - smoothstep(pond.radius, outerRim, d);
      hill = hill * (1 - bankBlend) + targetRimY * bankBlend;
      if (d < pond.radius + 0.4) {
        const basinDepth = 1 - smoothstep(pond.radius * 0.3, pond.radius + 0.4, d);
        hill -= basinDepth * 1.15;
      }
    }
  }

  return hill;
}

export function isPeacefulVillageZone(wx: number, wz: number, worldSize = WORLD_BASE_SIZE): boolean {
  return wrappedDistance(wx, wz, 0, 0, worldSize) <= PEACEFUL_VILLAGE_RADIUS;
}

export function isDangerMountainZone(wx: number, wz: number, worldSize = WORLD_BASE_SIZE): boolean {
  const dist = wrappedDistance(wx, wz, 0, 0, worldSize);
  if (dist < MOUNTAIN_DANGER_MIN_DIST) return false;
  return groundHeightAt(wx, wz, worldSize) >= 2.15;
}

export type CaveId = 'gua_teras' | 'gua_pintu' | 'gua_pawon' | 'gua_pindul' | 'gua_atap';

export interface CavePortalCoord {
  id: CaveId;
  name: string;
  levelLabel: string;
  summary: string;
  wx: number;
  wz: number;
  portalRadius: number;
  accentColor: string;
}

export const CAVE_PORTALS: CavePortalCoord[] = [
  {
    id: 'gua_teras',
    name: 'Gua Teras',
    levelLabel: 'Lv. 1–10',
    summary: 'Hewan jinak & mineral dasar (Bijih Besi, Batu Bara)',
    wx: 18,
    wz: -20,
    portalRadius: 4.8,
    accentColor: '#34d399',
  },
  {
    id: 'gua_pintu',
    name: 'Gua Pintu',
    levelLabel: 'Lv. 11–20',
    summary: 'Hewan bawah-menengah & tambang Besi, Batu Bara, Perak, Tembaga',
    wx: -26,
    wz: 36,
    portalRadius: 4.8,
    accentColor: '#38bdf8',
  },
  {
    id: 'gua_pawon',
    name: 'Gua Pawon',
    levelLabel: 'Lv. 21–50',
    summary: 'Hewan buas agresif & semua barang tambang termasuk Emas',
    wx: 36,
    wz: -28,
    portalRadius: 4.8,
    accentColor: '#f59e0b',
  },
  {
    id: 'gua_pindul',
    name: 'Gua Pindul',
    levelLabel: 'Hewan Buas + Bos',
    summary: 'Predator gua & Bos Monster berhadiah drop langka',
    wx: -46,
    wz: -32,
    portalRadius: 5.0,
    accentColor: '#f43f5e',
  },
  {
    id: 'gua_atap',
    name: 'Gua Atap',
    levelLabel: 'Co-op Bos Lv. 1–10',
    summary: 'Bos Monster Lv.1–10 kerja sama grup & bagi drop otomatis/setuju',
    wx: 52,
    wz: -44,
    portalRadius: 5.2,
    accentColor: '#a855f7',
  },
];

export const CAVE_DUNGEON_POS = { wx: 36, wz: -28 };
export const CAVE_DUNGEON_RADIUS = 5.2;

export function getCavePortalById(caveId: CaveId): CavePortalCoord {
  return CAVE_PORTALS.find((c) => c.id === caveId) || CAVE_PORTALS[0];
}

export function findNearestCavePortal(
  wx: number,
  wz: number,
  worldSize = WORLD_BASE_SIZE,
): { portal: CavePortalCoord; distance: number } {
  let best = CAVE_PORTALS[0];
  let bestDist = Infinity;
  for (const portal of CAVE_PORTALS) {
    const dist = wrappedDistance(wx, wz, portal.wx, portal.wz, worldSize);
    if (dist < bestDist) {
      bestDist = dist;
      best = portal;
    }
  }
  return { portal: best, distance: bestDist };
}

export function isNearCavePortal(
  wx: number,
  wz: number,
  worldSize = WORLD_BASE_SIZE,
  extraRange = 1.5,
): CavePortalCoord | null {
  const { portal, distance } = findNearestCavePortal(wx, wz, worldSize);
  return distance <= portal.portalRadius + extraRange ? portal : null;
}

export function isNearCaveDungeon(
  wx: number,
  wz: number,
  worldSize = WORLD_BASE_SIZE,
  extraRange = 1.5,
): boolean {
  return isNearCavePortal(wx, wz, worldSize, extraRange) !== null;
}

export function getZoneSafety(wx: number, wz: number, worldSize = WORLD_BASE_SIZE): {
  level: ZoneSafety;
  label: string;
} {
  const nearPortal = isNearCavePortal(wx, wz, worldSize, 1.0);
  if (nearPortal) {
    return { level: 'wild', label: `Portal ${nearPortal.name} (${nearPortal.levelLabel})` };
  }
  if (isPeacefulVillageZone(wx, wz, worldSize)) {
    return { level: 'safe', label: 'Desa Damai · Zona Aman' };
  }
  if (isDangerMountainZone(wx, wz, worldSize)) {
    return { level: 'danger', label: 'Pegunungan Berbahaya · Hewan Buas' };
  }
  return { level: 'wild', label: 'Alam Bebas Nusantara' };
}

/**
 * Real-world planetary curvature drop so distant land, trees, and houses
 * naturally curve down beneath the horizon without any visible flat edge.
 */
export function earthCurvatureDrop(rx: number, rz: number, worldSize = WORLD_BASE_SIZE): number {
  const curveRadius = Math.max(150, worldSize * 0.95);
  return (rx * rx + rz * rz) / (2 * curveRadius);
}

export interface SavePointTarget {
  x: number;
  z: number;
  isHome: boolean;
  label: string;
}

/**
 * Menentukan titik kebangkitan (Save Point) saat HP pemain habis:
 * Jika pemain sudah membangun rumah sendiri (homeTier > 0), kembali ke rumah tersebut;
 * jika belum, kembali ke titik awal Desa Damai Nusantara (0, 0).
 */
export function resolveRespawnSavePoint(
  homeTier: number,
  homePos: { x: number; z: number } | null | undefined,
): SavePointTarget {
  if (homeTier > 0 && homePos && Number.isFinite(homePos.x) && Number.isFinite(homePos.z)) {
    return {
      x: homePos.x,
      z: homePos.z,
      isHome: true,
      label: 'Rumah Pribadi (Save Point)',
    };
  }
  return {
    x: 0,
    z: 0,
    isHome: false,
    label: 'Titik Awal Desa Damai Nusantara',
  };
}

export type AutoActionMode = 'manual' | 'gather' | 'mine' | 'hunt' | 'all';

export interface AutoTargetNodeInput {
  id: string;
  wx: number;
  wz: number;
  collected: boolean;
}

export interface AutoTargetAnimalInput {
  id: string;
  wx: number;
  wz: number;
  health: number;
  isAggro?: boolean;
}

export type AutoTargetSelection =
  | { kind: 'node'; id: string; dist: number }
  | { kind: 'animal'; id: string; dist: number };

export interface CaveAutoOreInput {
  id: string;
  wx: number;
  wz: number;
  collected: boolean;
}

export interface CaveAutoBossInput {
  wx: number;
  wz: number;
  health: number;
}

export type CaveAutoTargetSelection =
  | { kind: 'ore'; id: string; dist: number }
  | { kind: 'beast'; id: string; dist: number }
  | { kind: 'boss'; dist: number };

/**
 * Memilih target otomatis terdekat di Alam Bebas (sumber daya alam atau hewan buas)
 * berdasarkan mode yang dipilih pemain.
 */
export function selectNextAutoTarget(
  mode: AutoActionMode,
  playerX: number,
  playerZ: number,
  worldSize: number,
  nodes: readonly AutoTargetNodeInput[],
  animals: readonly AutoTargetAnimalInput[],
): AutoTargetSelection | null {
  if (mode === 'manual' || mode === 'mine') return null;

  let bestNode: { id: string; dist: number } | null = null;
  if (mode === 'gather' || mode === 'all') {
    for (const node of nodes) {
      if (node.collected) continue;
      const dist = wrappedDistance(node.wx, node.wz, playerX, playerZ, worldSize);
      if (!bestNode || dist < bestNode.dist) {
        bestNode = { id: node.id, dist };
      }
    }
  }

  let bestAnimal: { id: string; dist: number } | null = null;
  let bestAggroAnimal: { id: string; dist: number } | null = null;
  if (mode === 'hunt' || mode === 'all') {
    for (const animal of animals) {
      if (animal.health <= 0) continue;
      const dist = wrappedDistance(animal.wx, animal.wz, playerX, playerZ, worldSize);
      if (!bestAnimal || dist < bestAnimal.dist) {
        bestAnimal = { id: animal.id, dist };
      }
      if (animal.isAggro && dist <= 14 && (!bestAggroAnimal || dist < bestAggroAnimal.dist)) {
        bestAggroAnimal = { id: animal.id, dist };
      }
    }
  }

  if (mode === 'gather') {
    return bestNode ? { kind: 'node', id: bestNode.id, dist: bestNode.dist } : null;
  }

  if (mode === 'hunt') {
    const chosen = bestAggroAnimal || bestAnimal;
    return chosen ? { kind: 'animal', id: chosen.id, dist: chosen.dist } : null;
  }

  // Mode 'all': utamakan hewan buas yang sedang mengejar di jarak dekat (<= 12m),
  // selain itu pilih target terdekat (hewan atau sumber daya).
  if (bestAggroAnimal && bestAggroAnimal.dist <= 12) {
    return { kind: 'animal', id: bestAggroAnimal.id, dist: bestAggroAnimal.dist };
  }
  if (bestAnimal && bestNode) {
    return bestAnimal.dist <= bestNode.dist + 1.5
      ? { kind: 'animal', id: bestAnimal.id, dist: bestAnimal.dist }
      : { kind: 'node', id: bestNode.id, dist: bestNode.dist };
  }
  if (bestNode) return { kind: 'node', id: bestNode.id, dist: bestNode.dist };
  if (bestAnimal) return { kind: 'animal', id: bestAnimal.id, dist: bestAnimal.dist };
  return null;
}

/**
 * Memilih target otomatis di dalam Gua Dungeon (urat tambang mineral, monster gua, atau Bos Gua).
 */
export function selectNextCaveAutoTarget(
  mode: AutoActionMode,
  playerX: number,
  playerZ: number,
  ores: readonly CaveAutoOreInput[],
  beasts: readonly AutoTargetAnimalInput[],
  boss?: CaveAutoBossInput | null,
): CaveAutoTargetSelection | null {
  if (mode === 'manual' || mode === 'gather') return null;

  let bestOre: { id: string; dist: number } | null = null;
  if (mode === 'mine' || mode === 'all') {
    for (const ore of ores) {
      if (ore.collected) continue;
      const dist = Math.hypot(ore.wx - playerX, ore.wz - playerZ);
      if (!bestOre || dist < bestOre.dist) {
        bestOre = { id: ore.id, dist };
      }
    }
  }

  let bestBeast: { id: string; dist: number } | null = null;
  let bestAggroBeast: { id: string; dist: number } | null = null;
  let bossDist: number | null = null;
  if (mode === 'hunt' || mode === 'all') {
    for (const beast of beasts) {
      if (beast.health <= 0) continue;
      const dist = Math.hypot(beast.wx - playerX, beast.wz - playerZ);
      if (!bestBeast || dist < bestBeast.dist) {
        bestBeast = { id: beast.id, dist };
      }
      if (beast.isAggro && dist <= 12 && (!bestAggroBeast || dist < bestAggroBeast.dist)) {
        bestAggroBeast = { id: beast.id, dist };
      }
    }
    if (boss && boss.health > 0) {
      bossDist = Math.hypot(boss.wx - playerX, boss.wz - playerZ);
    }
  }

  if (mode === 'mine') {
    return bestOre ? { kind: 'ore', id: bestOre.id, dist: bestOre.dist } : null;
  }

  if (mode === 'hunt') {
    if (bestAggroBeast) {
      return { kind: 'beast', id: bestAggroBeast.id, dist: bestAggroBeast.dist };
    }
    if (bestBeast && bossDist !== null) {
      return bossDist < bestBeast.dist - 1.5
        ? { kind: 'boss', dist: bossDist }
        : { kind: 'beast', id: bestBeast.id, dist: bestBeast.dist };
    }
    if (bestBeast) return { kind: 'beast', id: bestBeast.id, dist: bestBeast.dist };
    if (bossDist !== null) return { kind: 'boss', dist: bossDist };
    return null;
  }

  // Mode 'all' di dalam gua: hadapi monster aggro jarak dekat terlebih dulu,
  // lalu pilih urat mineral atau monster/bos terdekat secara bergantian.
  if (bestAggroBeast && bestAggroBeast.dist <= 9.5) {
    return { kind: 'beast', id: bestAggroBeast.id, dist: bestAggroBeast.dist };
  }
  const bestEnemy: CaveAutoTargetSelection | null =
    bestBeast && bossDist !== null
      ? bossDist < bestBeast.dist - 1.5
        ? { kind: 'boss', dist: bossDist }
        : { kind: 'beast', id: bestBeast.id, dist: bestBeast.dist }
      : bestBeast
        ? { kind: 'beast', id: bestBeast.id, dist: bestBeast.dist }
        : bossDist !== null
          ? { kind: 'boss', dist: bossDist }
          : null;

  if (bestOre && bestEnemy) {
    return bestEnemy.dist <= bestOre.dist + 1.0 ? bestEnemy : { kind: 'ore', id: bestOre.id, dist: bestOre.dist };
  }
  if (bestOre) return { kind: 'ore', id: bestOre.id, dist: bestOre.dist };
  return bestEnemy;
}
