export const WORLD_BASE_SIZE = 160;
export const WORLD_EXPAND_STEP = 64;
export const PLAYERS_PER_EXPANSION = 10;

export interface WorldMetrics {
  worldTier: number;
  worldSize: number;
  halfSize: number;
  worldPopulation: number;
  nextExpansionAt: number;
}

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
  return 18 + Math.sin(ax * 2) * 8.5 + Math.cos(ax) * 3.5;
}

export function isInRiver(x: number, z: number, worldSize = WORLD_BASE_SIZE): boolean {
  const rz = riverCenterZ(x, worldSize);
  return Math.abs(wrapDelta(z, rz, worldSize)) < 4.2;
}

/**
 * Strictly periodic terrain height across [-worldSize/2, +worldSize/2)
 * so wrapping around the Earth has zero seam or cliff at any meridian.
 */
export function groundHeightAt(x: number, z: number, worldSize = WORLD_BASE_SIZE): number {
  const wx = wrapCoord(x, worldSize);
  const wz = wrapCoord(z, worldSize);
  const ax = (wx / worldSize) * Math.PI * 2;
  const az = (wz / worldSize) * Math.PI * 2;
  const distFromCenter = wrappedDistance(wx, wz, 0, 0, worldSize);

  const settlementFlat = smoothstep(10, 26, distFromCenter);

  let hill =
    (Math.sin(ax * 2) * Math.cos(az * 2) * 1.8 +
      Math.sin(ax * 4 + 1.3) * Math.sin(az * 4 + 0.7) * 0.68) *
    settlementFlat;

  // Periodic rocky mineral highlands
  const highlandWave = Math.max(0, Math.sin(ax) * -Math.sin(az));
  hill += Math.pow(highlandWave, 1.45) * 5.4;

  // Riverbed carving (wrapped across Z too)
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

/**
 * Real-world planetary curvature drop so distant land, trees, and houses
 * naturally curve down beneath the horizon without any visible flat edge.
 */
export function earthCurvatureDrop(rx: number, rz: number, worldSize = WORLD_BASE_SIZE): number {
  const curveRadius = Math.max(150, worldSize * 0.95);
  return (rx * rx + rz * rz) / (2 * curveRadius);
}
