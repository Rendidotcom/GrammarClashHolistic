import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import {
  createVisualEffectsSystem,
  type SkillType,
  type WeatherMode,
} from './worldEffects';
import {
  createBroadleafTree,
  createCaveDungeonLandmark,
  createDungeonBossModel,
  createDungeonInteriorRoom,
  createForestFernCluster,
  createGrassTexture,
  createMossyLog,
  createPalmTree,
  createPineTree,
  createPlayerAvatar,
  createPlayerHouse,
  createPondDecor,
  createRainforestGiantTree,
  createResourceNodeModel,
  createStrangeFishModel,
  createVillageLandmark,
  createWildAnimal,
  createWildflowerCluster,
  type AvatarAppearance,
  type ResourceType,
} from './worldModels';
import {
  ERA_COLORS,
  ERA_LABELS,
  FISH_SPECIES,
  getCaveBossSpec,
  getCaveDefinition,
  isRangedWeapon,
  WILD_BEAST_SPECIES,
  type StrangeFishId,
  type TechEra,
  type WildBeastId,
} from '../gameData';
import { RESOURCE_NAMES } from './worldModels';
import {
  CAVE_PORTALS,
  earthCurvatureDrop,
  findNearestCavePortal,
  findNearestPond,
  getCavePortalById,
  getPondAt,
  getWorldPonds,
  getZoneSafety,
  groundHeightAt,
  isDangerMountainZone,
  isInRiver,
  isNearCavePortal,
  isPeacefulVillageZone,
  pondWaterSurfaceY,
  riverCenterZ,
  selectNextAutoTarget,
  selectNextCaveAutoTarget,
  WORLD_BASE_SIZE,
  wrapCoord,
  wrapDelta,
  wrappedDistance,
  type AutoActionMode,
  type CaveId,
  type WorldPond,
  type ZoneSafety,
} from '../utils/worldMath';

export type { ResourceType } from './worldModels';
export type { SkillType, WeatherMode } from './worldEffects';
export type { AutoActionMode } from '../utils/worldMath';
export type FarmStage = 'empty' | 'planted' | 'watered' | 'ready';

export interface WorldPlayer {
  socketId: string;
  personalId: string;
  playerName: string;
  x: number;
  y: number;
  status: 'idle' | 'dueling';
  era?: string;
  level?: number;
  equippedWeapon?: string;
  equippedArmor?: string;
  equippedAccessory?: string;
  equippedTool?: string;
  activeVehicle?: string | null;
  activeCaveId?: CaveId | null;
  homeTier?: number;
  homePos?: { x: number; z: number } | null;
  torchLit?: boolean;
  resourceScore?: number;
  coins?: number;
  inventory?: Record<string, number>;
}

export interface FarmPlotState {
  id: string;
  stage: FarmStage;
}

export interface WorldHudSnapshot {
  playerX: number;
  playerZ: number;
  biomeName: string;
  zoneSafety: ZoneSafety;
  zoneLabel: string;
  nearestLabel: string | null;
  nearestPondName: string | null;
  nearestPondDist: number;
  nearCave: boolean;
  caveDist: number;
  activeCaveId: CaveId | null;
  activeCaveName: string | null;
  nearPortalId: CaveId | null;
  nearPortalName: string | null;
  nearExitPortal: boolean;
  bossInfo: { name: string; level: number; hp: number; maxHp: number } | null;
  nearbyNodes: Array<{ x: number; z: number; type: ResourceType }>;
  pondCoords: Array<{ id: string; x: number; z: number; name: string }>;
}

export interface WorldSceneHandle {
  gatherNearest: () => void;
  attackNearest: () => void;
  castFishingNearest: () => void;
  mineNearest: () => void;
  enterNearestPortal: () => void;
  exitCave: () => void;
  navigateToPortal: (caveId: CaveId) => void;
  moveToHome: (homePos: { x: number; z: number }) => void;
  respawnToSafePoint: (savePos: { x: number; z: number }, label?: string) => void;
  castSkill: (skill: SkillType) => void;
}

interface WorldSceneProps {
  currentPlayerId: string;
  currentPlayerName: string;
  currentEra: TechEra;
  hasFireTech: boolean;
  worldSize: number;
  localAppearance: AvatarAppearance;
  localHomeTier: number;
  localHomePos: { x: number; z: number } | null;
  speedMultiplier: number;
  remotePlayers: WorldPlayer[];
  farmPlots: FarmPlotState[];
  weaponDamage: number;
  armorDefense: number;
  fishingRod: 'pancing_bambu' | 'pancing_logam' | null;
  timeMode: 'auto' | 'day' | 'dusk' | 'night';
  weatherMode?: WeatherMode;
  bloomEnabled?: boolean;
  autoMode?: AutoActionMode;
  activeCaveId: CaveId | null;
  activeRaidBossLevel?: number;
  raidBossHpOverride?: { hp: number; maxHp: number; defeated?: boolean } | null;
  onEnterCave?: (caveId: CaveId) => void;
  onExitCave?: () => void;
  onDefeatBoss?: (caveId: CaveId, bossLevel: number) => void;
  onDamageBoss?: (caveId: CaveId, bossLevel: number, damage: number) => void;
  onCaveBlocked?: (reason: string) => void;
  onCollect: (type: ResourceType, worldPos: { x: number; z: number }) => void;
  onMineAction?: (nearCave: boolean, nodeType?: ResourceType) => void;
  onMove: (x: number, y: number) => void;
  onFarmPlot: (plotId: string) => void;
  onDamage: (damage: number) => void;
  onDefeat: (type: WildBeastId) => void;
  onCatchFish: (fishId: StrangeFishId, pondName: string) => void;
  onFishingBlocked: (reason: string) => void;
  onMeleeHit?: (isCritical: boolean) => void;
  onGatherSfx?: () => void;
  onBeastSound?: (beastId: WildBeastId, mood: 'aggro' | 'attack' | 'hurt' | 'defeat') => void;
  onSelectRemotePlayer?: (player: WorldPlayer) => void;
  onHudUpdate?: (snapshot: WorldHudSnapshot) => void;
}

interface ResourceNode {
  id: string;
  type: ResourceType;
  wx: number;
  wz: number;
  baseY: number;
  collected: boolean;
  respawnAt: number;
  group: THREE.Group;
}

interface WildAnimal {
  id: string;
  type: WildBeastId;
  name: string;
  group: THREE.Group;
  health: number;
  maxHealth: number;
  attackDamage: number;
  moveSpeed: number;
  aggroRange?: number;
  respawnAt: number;
  lastAttackAt: number;
  isAggro: boolean;
  lastSoundAt: number;
  homeWX: number;
  homeWZ: number;
  wx: number;
  wz: number;
}

interface DungeonBossState {
  id: string;
  caveId: CaveId;
  name: string;
  level: number;
  group: THREE.Group;
  health: number;
  maxHealth: number;
  attackDamage: number;
  moveSpeed: number;
  respawnAt: number;
  lastAttackAt: number;
  wx: number;
  wz: number;
  homeWX: number;
  homeWZ: number;
}

interface SwimmingFish {
  speciesId: StrangeFishId;
  mesh: THREE.Group;
  angle: number;
  orbitRadius: number;
  speed: number;
  depthOffset: number;
}

interface PondSceneEntry {
  pond: WorldPond;
  waterMesh: THREE.Mesh;
  rippleRing: THREE.Mesh;
  decorGroup: THREE.Group;
  waterY: number;
  fishes: SwimmingFish[];
}

interface FlowerPlacement {
  group: THREE.Group;
  wx: number;
  wz: number;
  baseY: number;
}

interface TreePlacement {
  group: THREE.Group;
  wx: number;
  wz: number;
  baseY: number;
}

interface GrassSpec {
  wx: number;
  wz: number;
  baseY: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  colorHex: number;
}

interface BoulderSpec {
  wx: number;
  wz: number;
  baseY: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  sx: number;
  sy: number;
  sz: number;
}

interface FloatingTag {
  id: string;
  x: number;
  y: number;
  label: string;
  sublabel?: string;
  color?: string;
}

interface FloatingPopup {
  id: string;
  wx: number;
  wz: number;
  baseY: number;
  text: string;
  color: string;
  createdAt: number;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _colorA = new THREE.Color();
const _dummy = new THREE.Object3D();

const TERRAIN_SPAN = 188;
const TERRAIN_SEGMENTS = 94;
const GRASS_TILE_SPAN = TERRAIN_SPAN / 24;
const HORIZON_VISIBLE_RADIUS = 88;
const SAFE_BEAST_EXCLUSION_RADIUS = 36;

function detectBiome(wx: number, wz: number, worldSize: number, activeCaveId: CaveId | null): string {
  if (activeCaveId) {
    return getCaveDefinition(activeCaveId).name;
  }
  const nearPortal = isNearCavePortal(wx, wz, worldSize, 1.5);
  if (nearPortal) return `Portal ${nearPortal.name} (${nearPortal.levelLabel})`;
  const pond = getPondAt(wx, wz, worldSize);
  if (pond) return pond.name;
  const rz = riverCenterZ(wx, worldSize);
  if (Math.abs(wrapDelta(wz, rz, worldSize)) < 7.5) return 'Tepian Sungai Jernih';
  if (isPeacefulVillageZone(wx, wz, worldSize)) return 'Desa Damai Nusantara';
  if (isDangerMountainZone(wx, wz, worldSize)) return 'Pegunungan Berbahaya';
  if (wx < -14 || wz > 24) return 'Hutan Tropis Nusantara';
  return 'Padang Rumput Bumi';
}

function pickStrangeFish(
  pond: WorldPond,
  rod: 'pancing_bambu' | 'pancing_logam',
): StrangeFishId {
  const metalBonus = rod === 'pancing_logam' ? 2.2 : 1.0;
  const rareBonus = 1 + pond.rarityBonus * 0.7;
  const weights: Array<{ id: StrangeFishId; w: number }> = [
    { id: 'ikan_lentera', w: 28 },
    { id: 'lele_kaca', w: 26 },
    { id: 'ikan_gergaji', w: 18 * (pond.biome === 'desa' ? 0.7 : 1.25) },
    { id: 'nautilus_pelangi', w: 11 * rareBonus * metalBonus },
    { id: 'belut_listrik', w: 9 * (pond.biome === 'lembah' ? 1.8 : 0.9) * metalBonus },
    { id: 'koi_kristal', w: 5 * rareBonus * metalBonus },
  ];
  const total = weights.reduce((acc, item) => acc + item.w, 0);
  let roll = Math.random() * total;
  for (const item of weights) {
    roll -= item.w;
    if (roll <= 0) return item.id;
  }
  return 'ikan_lentera';
}

function buildResourceSpecsForWorld(worldSize: number): Array<{ id: string; type: ResourceType; wx: number; wz: number }> {
  const base: Array<{ id: string; type: ResourceType; wx: number; wz: number }> = [
    // Starter ring around origin (accessible immediately in Era Kegelapan)
    { id: 'start-kayu-1', type: 'kayu', wx: -5.5, wz: -4.2 },
    { id: 'start-kayu-2', type: 'kayu', wx: 6.2, wz: -3.5 },
    { id: 'start-batu-1', type: 'batu', wx: 4.8, wz: 4.2 },
    { id: 'start-batu-2', type: 'batu', wx: -6.4, wz: 3.4 },
    { id: 'start-serat-1', type: 'serat', wx: -3.5, wz: -7.5 },
    { id: 'start-serat-2', type: 'serat', wx: 3.2, wz: -8.2 },
    // Forest Zone
    { id: 'core-kayu-3', type: 'kayu', wx: -18, wz: -6 },
    { id: 'core-kayu-4', type: 'kayu', wx: -24, wz: 8 },
    { id: 'core-kayu-5', type: 'kayu', wx: -16, wz: 28 },
    { id: 'core-serat-3', type: 'serat', wx: -21, wz: -15 },
    { id: 'core-serat-4', type: 'serat', wx: -28, wz: 3 },
    { id: 'core-bibit-1', type: 'bibit', wx: -12, wz: 8 },
    { id: 'core-bibit-2', type: 'bibit', wx: -19, wz: 32 },
    { id: 'core-bibit-3', type: 'bibit', wx: 14, wz: 30 },
    // Riverbank (Clay & Silica Sand)
    { id: 'core-clay-1', type: 'tanah_liat', wx: -9, wz: riverCenterZ(-9, worldSize) - 5.2 },
    { id: 'core-clay-2', type: 'tanah_liat', wx: 11, wz: riverCenterZ(11, worldSize) - 5.0 },
    { id: 'core-clay-3', type: 'tanah_liat', wx: -20, wz: riverCenterZ(-20, worldSize) + 5.2 },
    { id: 'core-sand-1', type: 'pasir_silika', wx: 18, wz: riverCenterZ(18, worldSize) + 5.2 },
    { id: 'core-sand-2', type: 'pasir_silika', wx: -15, wz: riverCenterZ(-15, worldSize) - 5.2 },
    { id: 'core-sand-3', type: 'pasir_silika', wx: 27, wz: riverCenterZ(27, worldSize) - 5.0 },
    // Permukaan Alam Bebas hanya berisi bahan Kumpul permukaan (penambangan mineral dilakukan lewat portal 5 Gua!)
    { id: 'core-batu-3', type: 'batu', wx: 18, wz: -12 },
    { id: 'core-batu-4', type: 'batu', wx: 25, wz: -22 },
  ];

  // Add planetary outer-ring gatherable resource veins dynamically as Earth expands
  const extraCount = Math.max(24, Math.min(90, Math.round(24 * Math.pow(worldSize / WORLD_BASE_SIZE, 1.45))));
  const outerTypes: ResourceType[] = [
    'kayu',
    'batu',
    'serat',
    'bibit',
    'tanah_liat',
    'pasir_silika',
  ];
  const half = worldSize / 2;
  for (let i = 0; i < extraCount; i += 1) {
    const type = outerTypes[i % outerTypes.length];
    const angle = i * 2.39996 + 0.5;
    const dist = 46 + ((i * 19.3) % Math.max(28, half - 50));
    const wx = wrapCoord(Math.cos(angle) * dist, worldSize);
    const wz =
      type === 'tanah_liat' || type === 'pasir_silika'
        ? wrapCoord(riverCenterZ(wx, worldSize) + (i % 2 === 0 ? 5.2 : -5.2), worldSize)
        : wrapCoord(Math.sin(angle) * dist, worldSize);
    base.push({ id: `outer-${i}`, type, wx, wz });
  }

  return base;
}

export const WorldScene = forwardRef<WorldSceneHandle, WorldSceneProps>(function WorldScene(
  {
    currentPlayerId,
    currentPlayerName,
    currentEra,
    hasFireTech,
    worldSize,
    localAppearance,
    localHomeTier,
    localHomePos,
    speedMultiplier,
    remotePlayers,
    farmPlots,
    weaponDamage,
    armorDefense,
    fishingRod,
    timeMode,
    weatherMode = 'auto',
    bloomEnabled = true,
    autoMode = 'manual',
    activeCaveId = null,
    activeRaidBossLevel = 1,
    raidBossHpOverride = null,
    onEnterCave,
    onExitCave,
    onDefeatBoss,
    onDamageBoss,
    onCaveBlocked,
    onCollect,
    onMineAction,
    onMove,
    onFarmPlot,
    onDamage,
    onDefeat,
    onCatchFish,
    onFishingBlocked,
    onMeleeHit,
    onGatherSfx,
    onBeastSound,
    onSelectRemotePlayer,
    onHudUpdate,
  },
  ref,
) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);
  const [projectedTags, setProjectedTags] = useState<FloatingTag[]>([]);
  const [projectedPopups, setProjectedPopups] = useState<Array<{ id: string; x: number; y: number; text: string; color: string; opacity: number }>>([]);

  // Mutable refs so React UI updates never tear down WebGL
  const eraRef = useRef(currentEra);
  const hasFireRef = useRef(hasFireTech);
  const worldSizeRef = useRef(worldSize || WORLD_BASE_SIZE);
  const appearanceRef = useRef(localAppearance);
  const localHomeTierRef = useRef(localHomeTier);
  const localHomePosRef = useRef(localHomePos);
  const speedMultiplierRef = useRef(speedMultiplier);
  const remotePlayersRef = useRef(remotePlayers);
  const farmPlotsRef = useRef(farmPlots);
  const weaponDamageRef = useRef(weaponDamage);
  const armorDefenseRef = useRef(armorDefense);
  const fishingRodRef = useRef(fishingRod);
  const timeModeRef = useRef(timeMode);
  const weatherModeRef = useRef<WeatherMode>(weatherMode);
  const bloomEnabledRef = useRef<boolean>(bloomEnabled);
  const autoModeRef = useRef<AutoActionMode>(autoMode);
  const activeCaveIdRef = useRef<CaveId | null>(activeCaveId);
  const activeRaidBossLevelRef = useRef<number>(activeRaidBossLevel);
  const raidBossHpOverrideRef = useRef(raidBossHpOverride);
  const onEnterCaveRef = useRef(onEnterCave);
  const onExitCaveRef = useRef(onExitCave);
  const onDefeatBossRef = useRef(onDefeatBoss);
  const onDamageBossRef = useRef(onDamageBoss);
  const onCaveBlockedRef = useRef(onCaveBlocked);
  const onCollectRef = useRef(onCollect);
  const onMineActionRef = useRef(onMineAction);
  const onMoveRef = useRef(onMove);
  const onFarmPlotRef = useRef(onFarmPlot);
  const onDamageRef = useRef(onDamage);
  const onDefeatRef = useRef(onDefeat);
  const onCatchFishRef = useRef(onCatchFish);
  const onFishingBlockedRef = useRef(onFishingBlocked);
  const onMeleeHitRef = useRef(onMeleeHit);
  const onGatherSfxRef = useRef(onGatherSfx);
  const onBeastSoundRef = useRef(onBeastSound);
  const onSelectRemoteRef = useRef(onSelectRemotePlayer);
  const onHudUpdateRef = useRef(onHudUpdate);

  useEffect(() => { eraRef.current = currentEra; }, [currentEra]);
  useEffect(() => { hasFireRef.current = hasFireTech; }, [hasFireTech]);
  useEffect(() => { worldSizeRef.current = Math.max(WORLD_BASE_SIZE, worldSize || WORLD_BASE_SIZE); }, [worldSize]);
  useEffect(() => { appearanceRef.current = localAppearance; }, [localAppearance]);
  useEffect(() => { localHomeTierRef.current = localHomeTier; }, [localHomeTier]);
  useEffect(() => { localHomePosRef.current = localHomePos; }, [localHomePos]);
  useEffect(() => { speedMultiplierRef.current = speedMultiplier; }, [speedMultiplier]);
  useEffect(() => { remotePlayersRef.current = remotePlayers; }, [remotePlayers]);
  useEffect(() => { farmPlotsRef.current = farmPlots; }, [farmPlots]);
  useEffect(() => { weaponDamageRef.current = weaponDamage; }, [weaponDamage]);
  useEffect(() => { armorDefenseRef.current = armorDefense; }, [armorDefense]);
  useEffect(() => { fishingRodRef.current = fishingRod; }, [fishingRod]);
  useEffect(() => { timeModeRef.current = timeMode; }, [timeMode]);
  useEffect(() => { weatherModeRef.current = weatherMode; }, [weatherMode]);
  useEffect(() => { bloomEnabledRef.current = bloomEnabled; }, [bloomEnabled]);
  useEffect(() => { autoModeRef.current = autoMode; }, [autoMode]);
  useEffect(() => { activeCaveIdRef.current = activeCaveId; }, [activeCaveId]);
  useEffect(() => { activeRaidBossLevelRef.current = activeRaidBossLevel; }, [activeRaidBossLevel]);
  useEffect(() => { raidBossHpOverrideRef.current = raidBossHpOverride; }, [raidBossHpOverride]);
  useEffect(() => { onEnterCaveRef.current = onEnterCave; }, [onEnterCave]);
  useEffect(() => { onExitCaveRef.current = onExitCave; }, [onExitCave]);
  useEffect(() => { onDefeatBossRef.current = onDefeatBoss; }, [onDefeatBoss]);
  useEffect(() => { onDamageBossRef.current = onDamageBoss; }, [onDamageBoss]);
  useEffect(() => { onCaveBlockedRef.current = onCaveBlocked; }, [onCaveBlocked]);
  useEffect(() => { onCollectRef.current = onCollect; }, [onCollect]);
  useEffect(() => { onMineActionRef.current = onMineAction; }, [onMineAction]);
  useEffect(() => { onMoveRef.current = onMove; }, [onMove]);
  useEffect(() => { onFarmPlotRef.current = onFarmPlot; }, [onFarmPlot]);
  useEffect(() => { onDamageRef.current = onDamage; }, [onDamage]);
  useEffect(() => { onDefeatRef.current = onDefeat; }, [onDefeat]);
  useEffect(() => { onCatchFishRef.current = onCatchFish; }, [onCatchFish]);
  useEffect(() => { onFishingBlockedRef.current = onFishingBlocked; }, [onFishingBlocked]);
  useEffect(() => { onMeleeHitRef.current = onMeleeHit; }, [onMeleeHit]);
  useEffect(() => { onGatherSfxRef.current = onGatherSfx; }, [onGatherSfx]);
  useEffect(() => { onBeastSoundRef.current = onBeastSound; }, [onBeastSound]);
  useEffect(() => { onSelectRemoteRef.current = onSelectRemotePlayer; }, [onSelectRemotePlayer]);
  useEffect(() => { onHudUpdateRef.current = onHudUpdate; }, [onHudUpdate]);

  const actionsRef = useRef<WorldSceneHandle>({
    gatherNearest: () => {},
    attackNearest: () => {},
    castFishingNearest: () => {},
    mineNearest: () => {},
    enterNearestPortal: () => {},
    exitCave: () => {},
    navigateToPortal: () => {},
    moveToHome: () => {},
    respawnToSafePoint: () => {},
    castSkill: () => {},
  });

  useImperativeHandle(ref, () => ({
    gatherNearest: () => actionsRef.current.gatherNearest(),
    attackNearest: () => actionsRef.current.attackNearest(),
    castFishingNearest: () => actionsRef.current.castFishingNearest(),
    mineNearest: () => actionsRef.current.mineNearest(),
    enterNearestPortal: () => actionsRef.current.enterNearestPortal(),
    exitCave: () => actionsRef.current.exitCave(),
    navigateToPortal: (caveId) => actionsRef.current.navigateToPortal(caveId),
    moveToHome: (pos) => actionsRef.current.moveToHome(pos),
    respawnToSafePoint: (pos, label) => actionsRef.current.respawnToSafePoint(pos, label),
    castSkill: (skill) => actionsRef.current.castSkill(skill),
  }));

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1218);
    scene.fog = new THREE.FogExp2(0x0b1218, 0.028);

    const camera = new THREE.PerspectiveCamera(48, 1, 0.2, 220);
    camera.position.set(11, 11, 13);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      pmremGenerator.dispose();
    } catch {
      // Fallback to 3-point lighting rig when PMREM environment is unsupported
    }

    // 3-point outdoor Earth lighting rig
    const hemisphere = new THREE.HemisphereLight(0x9bd2f5, 0x263f28, 0.7);
    scene.add(hemisphere);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.5);
    sun.position.set(28, 42, 22);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 110;
    sun.shadow.camera.left = -36;
    sun.shadow.camera.right = 36;
    sun.shadow.camera.top = 36;
    sun.shadow.camera.bottom = -36;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.35);
    rimLight.position.set(-24, 18, -28);
    scene.add(rimLight);

    // Tahap 2: Sistem Efek Visual Prosedural (Sky Dome, Parallax, Partikel, Skill VFX)
    const visualEffects = createVisualEffectsSystem(scene);

    // Post-processing GPU (Bloom halus + Vignette + Tone Mapping) — dilewati otomatis di software WebGL
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        bloomPass = new UnrealBloomPass(new THREE.Vector2(320, 180), 0.24, 0.38, 0.88);
        composer.addPass(bloomPass);
        const vignettePass = new ShaderPass(VignetteShader);
        vignettePass.uniforms['offset'].value = 0.86;
        vignettePass.uniforms['darkness'].value = 0.98;
        composer.addPass(vignettePass);
        composer.addPass(new OutputPass());
      } catch {
        composer = null;
        bloomPass = null;
      }
    }

    // Sliding Curved-Horizon Planetary Terrain Mesh (seamless wrap-around Earth!)
    const grassTexture = createGrassTexture();
    grassTexture.repeat.set(24, 24);
    grassTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SPAN, TERRAIN_SPAN, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const baseLocalX = new Float32Array(posAttr.count);
    const baseLocalZ = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i += 1) {
      baseLocalX[i] = posAttr.getX(i);
      baseLocalZ[i] = posAttr.getZ(i);
    }
    const colors = new Float32Array(posAttr.count * 3);
    const colorAttr = new THREE.BufferAttribute(colors, 3);
    terrainGeo.setAttribute('color', colorAttr);

    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        map: grassTexture,
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
      }),
    );
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // Endless Winding River Segment Pool around the player
    const riverMat = new THREE.MeshPhysicalMaterial({
      color: 0x26758f,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.86,
    });
    const riverPool: THREE.Mesh[] = [];
    const RIVER_SEG_COUNT = 36;
    const riverSegGeo = new THREE.PlaneGeometry(6.8, 8.4);
    for (let i = 0; i < RIVER_SEG_COUNT; i += 1) {
      const seg = new THREE.Mesh(riverSegGeo, riverMat);
      seg.rotation.x = -Math.PI / 2;
      seg.receiveShadow = true;
      scene.add(seg);
      riverPool.push(seg);
    }

    // Wooden & Stone Bridge at canonical world x = 0 across the river
    const bridgeGroup = new THREE.Group();
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x6f4b2b, roughness: 0.9 });
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 11.4), plankMat);
    bridgeDeck.position.set(0, 0.22, 0);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;
    bridgeGroup.add(bridgeDeck);
    for (const bx of [-2.0, 2.0]) {
      for (let bz = -5; bz <= 5; bz += 2.5) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.35, 8), plankMat);
        post.position.set(bx, 0.65, bz);
        post.castShadow = true;
        bridgeGroup.add(post);
      }
    }
    scene.add(bridgeGroup);

    // Central Discovery Stone Ring & Peaceful Village Landmark at (0, 0)
    const plazaRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.25, 48),
      new THREE.MeshStandardMaterial({ color: 0x737b77, roughness: 0.92 }),
    );
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.receiveShadow = true;
    scene.add(plazaRing);

    let builtVillageEra: TechEra = eraRef.current;
    const villageLandmarkHost = new THREE.Group();
    villageLandmarkHost.add(createVillageLandmark(builtVillageEra));
    scene.add(villageLandmarkHost);

    const hearthColorForEra = (era: TechEra): number =>
      era === 'mutakhir'
        ? 0x34d399
        : era === 'digital'
          ? 0x38bdf8
          : era === 'listrik'
            ? 0xfef08a
            : 0xff9f45;
    const villageHearthLight = new THREE.PointLight(hearthColorForEra(builtVillageEra), 2.6, 22, 1.6);
    scene.add(villageHearthLight);

    // 5 Portal Gua Dungeon Nusantara (Teras, Pintu, Pawon, Pindul, Atap)
    const cavePortalsGroup = new THREE.Group();
    scene.add(cavePortalsGroup);
    const portalEntries = CAVE_PORTALS.map((portal) => {
      const accentHex = Number.parseInt(portal.accentColor.replace('#', ''), 16) || 0x38bdf8;
      const mesh = createCaveDungeonLandmark(accentHex);
      mesh.userData.cavePortalId = portal.id;
      cavePortalsGroup.add(mesh);
      return { portal, mesh };
    });
    const caveLanternLight = new THREE.PointLight(0x38bdf8, 1.8, 20, 1.5);
    scene.add(caveLanternLight);

    // Wadah Interior Gua/Dungeon Aktif (hanya tampak saat pemain masuk portal gua)
    const dungeonGroup = new THREE.Group();
    dungeonGroup.visible = false;
    scene.add(dungeonGroup);
    const caveInteriorLight = new THREE.PointLight(0x93c5fd, 0, 38, 1.2);
    caveInteriorLight.position.set(0, 7, 0);
    scene.add(caveInteriorLight);
    let dungeonFloorMesh: THREE.Mesh | null = null;
    let dungeonRoomGroup: THREE.Group | null = null;
    let dungeonOreNodes: ResourceNode[] = [];
    let dungeonBeasts: WildAnimal[] = [];
    let dungeonBoss: DungeonBossState | null = null;
    let pendingEnterCaveId: CaveId | null = null;
    let pendingCaveOre: ResourceNode | null = null;
    let pendingCaveBossTarget = false;
    let pendingExitCave = false;

    // Scenic Ponds & Strange Fish Containers
    const pondsGroup = new THREE.Group();
    scene.add(pondsGroup);
    let pondEntries: PondSceneEntry[] = [];

    const fishingBobber = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.6 }),
    );
    fishingBobber.visible = false;
    scene.add(fishingBobber);
    let bobberState: { active: boolean; wx: number; wz: number; y: number; until: number } = {
      active: false,
      wx: 0,
      wz: 0,
      y: 0,
      until: 0,
    };

    // Dynamic Ecosystem Containers (scaled automatically per 10 players!)
    const floraGroup = new THREE.Group();
    scene.add(floraGroup);
    let trees: TreePlacement[] = [];

    const wildflowersGroup = new THREE.Group();
    scene.add(wildflowersGroup);
    let wildflowers: FlowerPlacement[] = [];

    const grassBladeGeo = new THREE.ConeGeometry(0.14, 0.72, 4);
    grassBladeGeo.translate(0, 0.36, 0);
    const grassBladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    const MAX_GRASS = 720;
    const grassInstances = new THREE.InstancedMesh(grassBladeGeo, grassBladeMat, MAX_GRASS);
    grassInstances.frustumCulled = false;
    scene.add(grassInstances);
    let grassSpecs: GrassSpec[] = [];

    const boulderGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x676f6c, roughness: 0.94 });
    const MAX_BOULDERS = 72;
    const boulderInstances = new THREE.InstancedMesh(boulderGeo, boulderMat, MAX_BOULDERS);
    boulderInstances.frustumCulled = false;
    boulderInstances.castShadow = true;
    boulderInstances.receiveShadow = true;
    scene.add(boulderInstances);
    let boulderSpecs: BoulderSpec[] = [];

    const nodeRespawnMemory = new Map<string, number>();
    const resourceGroup = new THREE.Group();
    scene.add(resourceGroup);
    let resourceNodes: ResourceNode[] = [];

    const animalsGroup = new THREE.Group();
    scene.add(animalsGroup);
    let animals: WildAnimal[] = [];

    const disposeGroupChildren = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        grp.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      }
    };

    let builtWorldSize = 0;
    const rebuildEcosystemForWorldSize = (wSize: number) => {
      builtWorldSize = wSize;
      const scaleFactor = wSize / WORLD_BASE_SIZE;
      const half = wSize / 2;

      // 0. Scenic Ponds with Shimmering Water, Lotuses, Piers & Swimming Strange Fish
      disposeGroupChildren(pondsGroup);
      const pondsList = getWorldPonds(wSize);
      pondEntries = pondsList.map((pond, pIdx) => {
        const waterY = pondWaterSurfaceY(pond, wSize);
        const waterMat = new THREE.MeshPhysicalMaterial({
          color: pond.biome === 'desa' ? 0x1e8fa8 : pond.biome === 'hutan' ? 0x0f9b8e : 0x1a759f,
          roughness: 0.1,
          metalness: 0.08,
          clearcoat: 0.92,
          transparent: true,
          opacity: 0.86,
        });
        const waterMesh = new THREE.Mesh(new THREE.CircleGeometry(pond.radius + 0.15, 36), waterMat);
        waterMesh.rotation.x = -Math.PI / 2;
        waterMesh.receiveShadow = true;
        waterMesh.userData.pondId = pond.id;
        pondsGroup.add(waterMesh);

        // Cincin riak gemericik air telaga yang melebar lembut di permukaan kolam
        const rippleRing = new THREE.Mesh(
          new THREE.RingGeometry(pond.radius * 0.24, pond.radius * 0.28, 32),
          new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
          }),
        );
        rippleRing.rotation.x = -Math.PI / 2;
        pondsGroup.add(rippleRing);

        const decorGroup = createPondDecor(pond);
        decorGroup.userData.pondId = pond.id;
        pondsGroup.add(decorGroup);

        const fishes: SwimmingFish[] = FISH_SPECIES.map((spec, fIdx) => {
          const mesh = createStrangeFishModel(spec.id);
          mesh.userData.pondId = pond.id;
          pondsGroup.add(mesh);
          return {
            speciesId: spec.id,
            mesh,
            angle: (fIdx / FISH_SPECIES.length) * Math.PI * 2 + pIdx,
            orbitRadius: pond.radius * (0.28 + (fIdx % 3) * 0.2),
            speed: (0.45 + (fIdx % 4) * 0.16) * (fIdx % 2 === 0 ? 1 : -1),
            depthOffset: -0.22 - (fIdx % 3) * 0.08,
          };
        });

        return { pond, waterMesh, rippleRing, decorGroup, waterY, fishes };
      });

      // 1. Trees proportional to planet area (never inside ponds or center plaza)
      disposeGroupChildren(floraGroup);
      trees = [];
      const treeTargetCount = Math.min(280, Math.round(115 * Math.pow(scaleFactor, 1.35)));
      for (let i = 0; i < treeTargetCount; i += 1) {
        const angle = i * 2.39996;
        const radius = 14 + Math.sqrt(i / treeTargetCount) * Math.max(58, half - 6);
        const tx = wrapCoord(Math.cos(angle) * radius, wSize);
        const tz = wrapCoord(Math.sin(angle) * radius, wSize);
        if (isInRiver(tx, tz, wSize) || wrappedDistance(tx, tz, 0, 0, wSize) < 13) continue;
        if (pondsList.some((p) => wrappedDistance(tx, tz, p.wx, p.wz, wSize) < p.radius + 2.8)) continue;
        if (Math.abs(wrapDelta(tx, 0, wSize)) < 7 && Math.abs(wrapDelta(tz, 2, wSize)) < 9) continue;

        const baseY = groundHeightAt(tx, tz, wSize);
        const isForest = tx < -14 || tz > 24;
        let tree: THREE.Group;
        if (baseY > 2.0) tree = createPineTree(i);
        else if (Math.abs(wrapDelta(tz, riverCenterZ(tx, wSize), wSize)) < 11) tree = createPalmTree(i);
        else if (isForest && i % 9 < 4) tree = createRainforestGiantTree(i);
        else tree = createBroadleafTree(i);
        tree.rotation.y = i * 0.9;
        tree.scale.setScalar(isForest && i % 9 < 4 ? 0.98 + (i % 4) * 0.11 : 0.85 + (i % 5) * 0.1);
        floraGroup.add(tree);
        trees.push({ group: tree, wx: tx, wz: tz, baseY });
      }

      // 1b. Wildflower clusters brightening the Peaceful Village & Pond Rims + Forest Ferns & Mossy Logs
      disposeGroupChildren(wildflowersGroup);
      wildflowers = [];
      for (let i = 0; i < 42; i += 1) {
        const a = i * 2.39996 + 0.3;
        const r = i < 18 ? 5.5 + (i % 6) * 3.8 : 7.0 + (i % 10) * 1.9;
        const anchor = i >= 30 && pondsList[0] ? pondsList[0] : { wx: 0, wz: 0 };
        const fx = wrapCoord(anchor.wx + Math.cos(a) * r, wSize);
        const fz = wrapCoord(anchor.wz + Math.sin(a) * r, wSize);
        if (isInRiver(fx, fz, wSize) || getPondAt(fx, fz, wSize)) continue;
        const fy = groundHeightAt(fx, fz, wSize);
        const cluster = createWildflowerCluster(i);
        cluster.rotation.y = a;
        wildflowersGroup.add(cluster);
        wildflowers.push({ group: cluster, wx: fx, wz: fz, baseY: fy });
      }

      // Lush tropical rainforest undergrowth (ferns & fallen mossy logs)
      const undergrowthCount = Math.min(72, Math.round(44 * scaleFactor));
      for (let i = 0; i < undergrowthCount; i += 1) {
        const angle = i * 2.39996 + 1.1;
        const radius = 18 + ((i * 13.7) % Math.max(46, half - 8));
        const ux = wrapCoord(Math.cos(angle) * radius, wSize);
        const uz = wrapCoord(Math.sin(angle) * radius, wSize);
        if (ux >= -14 && uz <= 24) continue;
        if (isInRiver(ux, uz, wSize) || getPondAt(ux, uz, wSize)) continue;
        const uy = groundHeightAt(ux, uz, wSize);
        if (uy > 2.3) continue;
        const prop = i % 5 === 0 ? createMossyLog(i) : createForestFernCluster(i);
        prop.rotation.y = angle;
        prop.scale.setScalar(i % 5 === 0 ? 0.9 + (i % 3) * 0.14 : 0.85 + (i % 4) * 0.16);
        wildflowersGroup.add(prop);
        wildflowers.push({ group: prop, wx: ux, wz: uz, baseY: uy });
      }

      // 2. Wild Grass Specs
      grassSpecs = [];
      const grassTarget = Math.min(MAX_GRASS, Math.round(460 * scaleFactor));
      for (let i = 0; i < grassTarget * 2 && grassSpecs.length < grassTarget; i += 1) {
        const a = i * 1.91;
        const r = 4 + ((i * 17.7) % Math.max(62, half - 6));
        const gx = wrapCoord(Math.cos(a) * r, wSize);
        const gz = wrapCoord(Math.sin(a) * r, wSize);
        if (isInRiver(gx, gz, wSize) || getPondAt(gx, gz, wSize)) continue;
        const gy = groundHeightAt(gx, gz, wSize);
        if (gy > 3.2) continue;
        grassSpecs.push({
          wx: gx,
          wz: gz,
          baseY: gy,
          rotX: (i % 3 - 1) * 0.12,
          rotY: a,
          rotZ: (i % 2 - 0.5) * 0.1,
          scale: 0.75 + (i % 5) * 0.18,
          colorHex: i % 4 === 0 ? 0x5da449 : i % 3 === 0 ? 0x45853d : 0x6ea84b,
        });
      }

      // 3. Mountain Boulders
      boulderSpecs = [];
      const boulderTarget = Math.min(MAX_BOULDERS, Math.round(36 * scaleFactor));
      for (let i = 0; i < boulderTarget; i += 1) {
        const a = i * 2.13;
        const r = 24 + ((i * 11.3) % Math.max(46, half - 8));
        const bx = wrapCoord(Math.cos(a) * r, wSize);
        const bz = wrapCoord(Math.sin(a) * r, wSize);
        if (isInRiver(bx, bz, wSize) || getPondAt(bx, bz, wSize)) continue;
        boulderSpecs.push({
          wx: bx,
          wz: bz,
          baseY: groundHeightAt(bx, bz, wSize),
          rotX: i * 0.4,
          rotY: i * 0.7,
          rotZ: i * 0.2,
          sx: 1.1 + (i % 3) * 0.45,
          sy: 0.75 + (i % 2) * 0.3,
          sz: 0.95 + (i % 4) * 0.35,
        });
      }

      // 4. Resource Nodes across the whole Earth (pushed clear of pond centers)
      disposeGroupChildren(resourceGroup);
      resourceNodes = buildResourceSpecsForWorld(wSize)
        .filter((spec) => !pondsList.some((p) => wrappedDistance(spec.wx, spec.wz, p.wx, p.wz, wSize) < p.radius + 1.2))
        .map((spec, idx) => {
          const group = createResourceNodeModel(spec.type);
          const baseY = groundHeightAt(spec.wx, spec.wz, wSize);
          group.userData.nodeIndex = idx;
          const rememberedRespawn = nodeRespawnMemory.get(spec.id) || 0;
          const isCollected = rememberedRespawn > 0;
          group.visible = !isCollected;
          resourceGroup.add(group);
          return {
            id: spec.id,
            type: spec.type,
            wx: spec.wx,
            wz: spec.wz,
            baseY,
            collected: isCollected,
            respawnAt: rememberedRespawn,
            group,
          };
        });

      // 5. Wild Beasts strictly inside Distant Mountain Highlands (>= 48m from Peaceful Village!)
      disposeGroupChildren(animalsGroup);
      const animalCount = Math.min(14, 6 + Math.floor((wSize - WORLD_BASE_SIZE) / 64) * 2);
      animals = [];

      // Collect genuine mountain peak coordinates >= 48m from Desa Damai
      const mountainSpawns: Array<{ wx: number; wz: number }> = [];
      for (let i = 0; i < 64 && mountainSpawns.length < animalCount; i += 1) {
        const angle = -Math.PI * 0.72 + ((i % 16) / 16) * Math.PI * 2;
        const dist = 48 + Math.floor(i / 16) * 14;
        if (dist > half - 8) continue;
        const mx = wrapCoord(Math.cos(angle) * dist, wSize);
        const mz = wrapCoord(Math.sin(angle) * dist, wSize);
        if (isInRiver(mx, mz, wSize) || getPondAt(mx, mz, wSize)) continue;
        if (wrappedDistance(mx, mz, 0, 0, wSize) < 46) continue;
        if (groundHeightAt(mx, mz, wSize) >= 2.0) {
          mountainSpawns.push({ wx: mx, wz: mz });
        }
      }

      // Deterministic mountain ridge fallbacks if scale expands
      const fallbackSpawns = [
        { wx: 44, wz: -44 },
        { wx: 52, wz: -34 },
        { wx: -46, wz: 46 },
        { wx: 36, wz: -56 },
        { wx: -56, wz: 36 },
        { wx: 58, wz: -48 },
        { wx: -48, wz: 56 },
        { wx: 64, wz: -38 },
      ];
      while (mountainSpawns.length < animalCount) {
        const fb = fallbackSpawns[mountainSpawns.length % fallbackSpawns.length];
        mountainSpawns.push({
          wx: wrapCoord(fb.wx, wSize),
          wz: wrapCoord(fb.wz, wSize),
        });
      }

      for (let i = 0; i < animalCount; i += 1) {
        const species = WILD_BEAST_SPECIES[i % WILD_BEAST_SPECIES.length];
        const spawn = mountainSpawns[i];
        const group = createWildAnimal(species.id);
        animalsGroup.add(group);
        animals.push({
          id: `${species.id}-${i}`,
          type: species.id,
          name: species.name,
          group,
          health: species.maxHealth,
          maxHealth: species.maxHealth,
          attackDamage: species.attackDamage,
          moveSpeed: species.moveSpeed,
          respawnAt: 0,
          lastAttackAt: 0,
          isAggro: false,
          lastSoundAt: -10,
          homeWX: spawn.wx,
          homeWZ: spawn.wz,
          wx: spawn.wx,
          wz: spawn.wz,
        });
      }
    };

    rebuildEcosystemForWorldSize(worldSizeRef.current);

    // Farm Plots near settlement (0, 0)
    const farmPlotMeshes = new Map<string, { mesh: THREE.Mesh; wx: number; wz: number; stalks: THREE.Mesh[] }>();
    const farmCoords = [
      { x: -3.2, z: 5.5 },
      { x: -1.1, z: 5.5 },
      { x: 1.1, z: 5.5 },
      { x: 3.2, z: 5.5 },
    ];
    farmPlotsRef.current.forEach((plot, idx) => {
      const c = farmCoords[idx] || farmCoords[0];
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.18, 1.65),
        new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.96 }),
      );
      mesh.receiveShadow = true;
      mesh.userData.plotId = plot.id;

      const stalks: THREE.Mesh[] = [];
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0x5ea847, roughness: 0.85 });
      for (let s = 0; s < 6; s += 1) {
        const stalk = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 5), stalkMat);
        stalk.visible = false;
        stalk.castShadow = true;
        scene.add(stalk);
        stalks.push(stalk);
      }
      mesh.userData.stalks = stalks;
      scene.add(mesh);
      farmPlotMeshes.set(plot.id, { mesh, wx: c.x, wz: c.z, stalks });
    });

    // Local Player Avatar (stays centered horizontally at (0, y, 0) in render space)
    let playerWX = 0;
    let playerWZ = 0;
    let savedOutdoorWX = 0;
    let savedOutdoorWZ = 0;
    let caveLocalX = 0;
    let caveLocalZ = 10.2;
    let builtCaveId: CaveId | null = null;
    let builtRaidBossLevel = 1;
    let playerKey = '';
    let playerGroup = createPlayerAvatar(appearanceRef.current);
    playerGroup.position.set(0, groundHeightAt(playerWX, playerWZ, worldSizeRef.current), 0);
    scene.add(playerGroup);

    const playerLight = new THREE.PointLight(0xff9f45, 3.2, 24, 1.6);
    playerLight.position.set(0, 2.5, 0);
    scene.add(playerLight);

    const moveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 24),
      new THREE.MeshBasicMaterial({ color: 0x25e0a1, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    moveRing.rotation.x = -Math.PI / 2;
    moveRing.visible = false;
    scene.add(moveRing);

    const remoteAvatars = new Map<string, { group: THREE.Group; key: string; wx: number; wz: number }>();
    const houseMeshes = new Map<string, { group: THREE.Group; tier: number; wx: number; wz: number; ownerName: string }>();

    const popups: FloatingPopup[] = [];
    const spawnPopup = (wx: number, wz: number, text: string, color: string) => {
      const baseY = activeCaveIdRef.current !== null ? 2.5 : groundHeightAt(wx, wz, worldSizeRef.current) + 2.5;
      popups.push({
        id: `${Date.now()}-${Math.random()}`,
        wx,
        wz,
        baseY,
        text,
        color,
        createdAt: performance.now(),
      });
    };

    const clearCaveInterior = () => {
      disposeGroupChildren(dungeonGroup);
      dungeonFloorMesh = null;
      dungeonRoomGroup = null;
      dungeonOreNodes = [];
      dungeonBeasts = [];
      dungeonBoss = null;
      pendingCaveOre = null;
      pendingCaveBossTarget = false;
      pendingExitCave = false;
      builtCaveId = null;
    };

    const rebuildCaveInterior = (caveId: CaveId, raidLevel: number) => {
      clearCaveInterior();
      builtCaveId = caveId;
      builtRaidBossLevel = raidLevel;
      const spec = getCaveDefinition(caveId);

      dungeonRoomGroup = createDungeonInteriorRoom(caveId, spec.ambientGlowHex);
      dungeonGroup.add(dungeonRoomGroup);

      // Invisible circular floor for raycasting click-to-move inside dungeon
      dungeonFloorMesh = new THREE.Mesh(
        new THREE.CircleGeometry(17.5, 32),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      dungeonFloorMesh.rotation.x = -Math.PI / 2;
      dungeonFloorMesh.position.y = 0.01;
      dungeonGroup.add(dungeonFloorMesh);

      // Spawn mineral veins matching this cave's allowed ores (10 veins)
      const veinCount = 10;
      for (let i = 0; i < veinCount; i += 1) {
        const oreType = spec.allowedOres[i % spec.allowedOres.length] as ResourceType;
        const a = (i / veinCount) * Math.PI * 1.65 - Math.PI * 0.82;
        const dist = 7.2 + (i % 3) * 3.1;
        const vx = Math.sin(a) * dist;
        const vz = -Math.cos(a) * dist;
        const mesh = createResourceNodeModel(oreType);
        mesh.position.set(vx, 0, vz);
        mesh.userData.caveOreIndex = i;
        dungeonGroup.add(mesh);
        dungeonOreNodes.push({
          id: `cave-ore-${caveId}-${i}`,
          type: oreType,
          wx: vx,
          wz: vz,
          baseY: 0,
          collected: false,
          respawnAt: 0,
          group: mesh,
        });
      }

      // Spawn cave monsters inside chamber
      const monsterCount = caveId === 'gua_atap' ? 2 : 4;
      for (let i = 0; i < monsterCount; i += 1) {
        const tpl = spec.monsters[i % spec.monsters.length];
        const a = i * 1.55 + 0.65;
        const dist = 6.2 + (i % 2) * 3.4;
        const mx = Math.cos(a) * dist;
        const mz = Math.sin(a) * dist - 2.2;
        const mesh = createWildAnimal(tpl.speciesId);
        mesh.position.set(mx, 0, mz);
        dungeonGroup.add(mesh);
        dungeonBeasts.push({
          id: `cave-mob-${caveId}-${i}`,
          type: tpl.speciesId,
          name: tpl.name,
          group: mesh,
          health: tpl.maxHealth,
          maxHealth: tpl.maxHealth,
          attackDamage: tpl.attackDamage,
          moveSpeed: tpl.moveSpeed,
          aggroRange: tpl.aggroRange,
          respawnAt: 0,
          lastAttackAt: 0,
          isAggro: false,
          lastSoundAt: -10,
          homeWX: mx,
          homeWZ: mz,
          wx: mx,
          wz: mz,
        });
      }

      // Spawn Dungeon Boss for Gua Pindul or Gua Atap (Lv.1-10)
      const bossSpec = getCaveBossSpec(caveId, raidLevel);
      if (bossSpec) {
        const bossMesh = createDungeonBossModel(bossSpec.level, spec.ambientGlowHex);
        bossMesh.position.set(0, 0, -6.5);
        dungeonGroup.add(bossMesh);
        const override = raidBossHpOverrideRef.current;
        const initHp =
          caveId === 'gua_atap' && override && override.maxHp > 0
            ? Math.max(0, Math.min(override.maxHp, override.hp))
            : bossSpec.maxHealth;
        dungeonBoss = {
          id: bossSpec.id,
          caveId,
          name: bossSpec.name,
          level: bossSpec.level,
          group: bossMesh,
          health: initHp,
          maxHealth: bossSpec.maxHealth,
          attackDamage: bossSpec.attackDamage,
          moveSpeed: bossSpec.moveSpeed,
          respawnAt: initHp <= 0 ? 15 : 0,
          lastAttackAt: 0,
          wx: 0,
          wz: -6.5,
          homeWX: 0,
          homeWZ: -6.5,
        };
        bossMesh.visible = initHp > 0;
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let moveTargetWX = 0;
    let moveTargetWZ = 0;
    let pendingNode: ResourceNode | null = null;
    let pendingPlotId: string | null = null;
    let pendingAnimal: WildAnimal | null = null;
    let pendingPond: PondSceneEntry | null = null;
    let lastFishAt = -10;
    let lastMeleeSwingAt = -10;
    let lastAutoSearchAt = -10;
    let prevAutoMode: AutoActionMode = autoModeRef.current;
    let isClickMoving = false;
    let swingTimer = 0;
    let lastMoveSent = 0;

    let cameraYaw = 0.65;
    let cameraPitch = 0.68;
    let cameraDist = 15.5;
    let isOrbiting = false;
    let isTouchDragCandidate = false;
    let touchMoved = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;

    onMoveRef.current(playerWX, playerWZ);

    const keys: Record<string, boolean> = {};
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      keys[event.code] = true;
      if (event.code === 'Space') {
        event.preventDefault();
        actionsRef.current.gatherNearest();
      } else if (event.code === 'KeyF') {
        event.preventDefault();
        actionsRef.current.castFishingNearest();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keys[event.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const setPointer = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const setPondFishingDestination = (entry: PondSceneEntry) => {
      const wSize = worldSizeRef.current;
      const dx = wrapDelta(playerWX, entry.pond.wx, wSize);
      const dz = wrapDelta(playerWZ, entry.pond.wz, wSize);
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const bankRadius = entry.pond.radius + 1.05;
      pendingNode = null;
      pendingPlotId = null;
      pendingAnimal = null;
      pendingPond = entry;
      moveTargetWX = wrapCoord(entry.pond.wx + (dx / len) * bankRadius, wSize);
      moveTargetWZ = wrapCoord(entry.pond.wz + (dz / len) * bankRadius, wSize);
      isClickMoving = true;
      moveRing.visible = true;
    };

    const triggerTapAction = (clientX: number, clientY: number) => {
      const wSize = worldSizeRef.current;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const curCaveId = activeCaveIdRef.current;

      // 1. Check Remote Players (works in both open world and inside cave)
      for (const [personalId, entry] of Array.from(remoteAvatars.entries())) {
        if (entry.group.visible && raycaster.intersectObject(entry.group, true).length > 0) {
          const found = remotePlayersRef.current.find((p) => p.personalId === personalId);
          if (found) onSelectRemoteRef.current?.(found);
          return;
        }
      }

      // === MODE DALAM GUA DUNGEON ===
      if (curCaveId !== null) {
        pendingNode = null;
        pendingPlotId = null;
        pendingPond = null;
        pendingEnterCaveId = null;

        // Check Dungeon Boss
        if (dungeonBoss && dungeonBoss.health > 0 && dungeonBoss.group.visible && raycaster.intersectObject(dungeonBoss.group, true).length > 0) {
          pendingAnimal = null;
          pendingCaveOre = null;
          pendingExitCave = false;
          pendingCaveBossTarget = true;
          moveTargetWX = dungeonBoss.wx;
          moveTargetWZ = dungeonBoss.wz;
          isClickMoving = true;
          moveRing.visible = true;
          return;
        }

        // Check Cave Monsters
        const aliveCaveBeasts = dungeonBeasts.filter((a) => a.health > 0 && a.group.visible);
        const cBeastHit = raycaster.intersectObjects(aliveCaveBeasts.map((a) => a.group), true)[0];
        if (cBeastHit) {
          let obj: THREE.Object3D | null = cBeastHit.object;
          while (obj && !aliveCaveBeasts.some((a) => a.group === obj)) obj = obj.parent;
          const beast = aliveCaveBeasts.find((a) => a.group === obj);
          if (beast) {
            pendingAnimal = beast;
            pendingCaveOre = null;
            pendingCaveBossTarget = false;
            pendingExitCave = false;
            moveTargetWX = beast.wx;
            moveTargetWZ = beast.wz;
            isClickMoving = true;
            moveRing.visible = true;
            return;
          }
        }

        // Check Cave Mineral Veins
        const activeOres = dungeonOreNodes.filter((n) => !n.collected && n.group.visible);
        const oreHit = raycaster.intersectObjects(activeOres.map((n) => n.group), true)[0];
        if (oreHit) {
          let obj: THREE.Object3D | null = oreHit.object;
          while (obj && obj.userData.caveOreIndex === undefined) obj = obj.parent;
          const ore = obj ? dungeonOreNodes[obj.userData.caveOreIndex as number] : null;
          if (ore && !ore.collected) {
            pendingCaveOre = ore;
            pendingAnimal = null;
            pendingCaveBossTarget = false;
            pendingExitCave = false;
            moveTargetWX = ore.wx;
            moveTargetWZ = ore.wz;
            isClickMoving = true;
            moveRing.visible = true;
            return;
          }
        }

        // Check Cave Floor Click (including Exit Portal area at (0, 14))
        if (dungeonFloorMesh) {
          const floorHit = raycaster.intersectObject(dungeonFloorMesh, false)[0];
          if (floorHit) {
            const targetX = caveLocalX + floorHit.point.x;
            const targetZ = caveLocalZ + floorHit.point.z;
            const r = Math.hypot(targetX, targetZ);
            const clampedScale = r > 16.2 ? 16.2 / r : 1;
            const fx = targetX * clampedScale;
            const fz = targetZ * clampedScale;
            pendingAnimal = null;
            pendingCaveOre = null;
            pendingCaveBossTarget = false;
            pendingExitCave = Math.hypot(fx, fz - 14.0) <= 2.7;
            moveTargetWX = pendingExitCave ? 0 : fx;
            moveTargetWZ = pendingExitCave ? 13.6 : fz;
            isClickMoving = true;
            moveRing.visible = true;
          }
        }
        return;
      }

      // === MODE ALAM BEBAS ===
      // 2. Check Scenic Ponds
      const visiblePondObjects = pondEntries
        .filter((e) => e.waterMesh.visible)
        .flatMap((e) => [e.waterMesh, e.decorGroup, ...e.fishes.map((f) => f.mesh)]);
      const pondHit = raycaster.intersectObjects(visiblePondObjects, true)[0];
      if (pondHit) {
        let obj: THREE.Object3D | null = pondHit.object;
        while (obj && !obj.userData.pondId) obj = obj.parent;
        const pondEntry = obj ? pondEntries.find((e) => e.pond.id === obj?.userData.pondId) : null;
        if (pondEntry) {
          setPondFishingDestination(pondEntry);
          return;
        }
      }

      // 2b. Check 5 Cave Portals (walk to portal mouth & enter cave!)
      const visiblePortals = portalEntries.filter((e) => e.mesh.visible).map((e) => e.mesh);
      const portalHit = raycaster.intersectObjects(visiblePortals, true)[0];
      if (portalHit) {
        let obj: THREE.Object3D | null = portalHit.object;
        while (obj && !obj.userData.cavePortalId) obj = obj.parent;
        const portalId = obj?.userData.cavePortalId as CaveId | undefined;
        if (portalId) {
          const portal = getCavePortalById(portalId);
          pendingNode = null;
          pendingPlotId = null;
          pendingAnimal = null;
          pendingPond = null;
          pendingEnterCaveId = portal.id;
          moveTargetWX = portal.wx;
          moveTargetWZ = wrapCoord(portal.wz + 3.1, wSize);
          isClickMoving = true;
          moveRing.visible = true;
          return;
        }
      }

      // 3. Check Visible Open-World Gatherable Resource Nodes
      const activeNodes = resourceNodes.filter((n) => !n.collected && n.group.visible);
      const nodeHit = raycaster.intersectObjects(activeNodes.map((n) => n.group), true)[0];
      if (nodeHit) {
        let obj: THREE.Object3D | null = nodeHit.object;
        while (obj && obj.userData.nodeIndex === undefined) obj = obj.parent;
        const node = obj ? resourceNodes[obj.userData.nodeIndex as number] : null;
        if (node && !node.collected) {
          pendingNode = node;
          pendingPlotId = null;
          pendingAnimal = null;
          pendingPond = null;
          pendingEnterCaveId = null;
          moveTargetWX = node.wx;
          moveTargetWZ = node.wz;
          isClickMoving = true;
          moveRing.visible = true;
          return;
        }
      }

      // 4. Check Farm Plots
      const plotHit = raycaster.intersectObjects(
        Array.from(farmPlotMeshes.values()).filter((p) => p.mesh.visible).map((p) => p.mesh),
        false,
      )[0];
      if (plotHit) {
        const entry = farmPlotMeshes.get(String(plotHit.object.userData.plotId));
        if (entry) {
          pendingNode = null;
          pendingPlotId = String(plotHit.object.userData.plotId);
          pendingAnimal = null;
          pendingPond = null;
          pendingEnterCaveId = null;
          moveTargetWX = entry.wx;
          moveTargetWZ = entry.wz;
          isClickMoving = true;
          moveRing.visible = true;
          return;
        }
      }

      // 5. Check Wild Animals
      const aliveAnimals = animals.filter((a) => a.health > 0 && a.group.visible);
      const animalHit = raycaster.intersectObjects(aliveAnimals.map((a) => a.group), true)[0];
      if (animalHit) {
        let obj: THREE.Object3D | null = animalHit.object;
        while (obj && !aliveAnimals.some((a) => a.group === obj)) obj = obj.parent;
        const animal = aliveAnimals.find((a) => a.group === obj);
        if (animal) {
          pendingNode = null;
          pendingPlotId = null;
          pendingAnimal = animal;
          pendingPond = null;
          pendingEnterCaveId = null;
          moveTargetWX = animal.wx;
          moveTargetWZ = animal.wz;
          isClickMoving = true;
          moveRing.visible = true;
          return;
        }
      }

      // 6. Click Terrain to Walk Anywhere on the Globe
      const groundHit = raycaster.intersectObject(terrainMesh, false)[0];
      if (groundHit) {
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        pendingPond = null;
        pendingEnterCaveId = null;
        moveTargetWX = wrapCoord(playerWX + groundHit.point.x, wSize);
        moveTargetWZ = wrapCoord(playerWZ + groundHit.point.z, wSize);
        isClickMoving = true;
        moveRing.visible = true;
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button === 2) {
        isOrbiting = true;
        lastPointerX = event.clientX;
        lastPointerY = event.clientY;
        return;
      }
      if (event.pointerType === 'touch') {
        isTouchDragCandidate = true;
        touchMoved = false;
        pointerDownX = event.clientX;
        pointerDownY = event.clientY;
        lastPointerX = event.clientX;
        lastPointerY = event.clientY;
        return;
      }
      setPointer(event);
      triggerTapAction(event.clientX, event.clientY);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (isTouchDragCandidate && event.pointerType === 'touch') {
        if (Math.hypot(event.clientX - pointerDownX, event.clientY - pointerDownY) > 10) {
          touchMoved = true;
          isOrbiting = true;
        }
      }
      if (!isOrbiting) return;
      const dx = event.clientX - lastPointerX;
      const dy = event.clientY - lastPointerY;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      cameraYaw -= dx * 0.008;
      cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.006, 0.35, 1.18);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (isTouchDragCandidate && event.pointerType === 'touch') {
        const wasTap = !touchMoved;
        isTouchDragCandidate = false;
        touchMoved = false;
        isOrbiting = false;
        if (wasTap) {
          triggerTapAction(event.clientX, event.clientY);
        }
        return;
      }
      isOrbiting = false;
    };

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      cameraDist = THREE.MathUtils.clamp(cameraDist + event.deltaY * 0.012, 8.5, 28);
    };

    const handleContextMenu = (event: MouseEvent) => event.preventDefault();

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });
    renderer.domElement.addEventListener('contextmenu', handleContextMenu);

    actionsRef.current = {
      gatherNearest: () => {
        if (activeCaveIdRef.current !== null) {
          // Inside cave, Kumpul delegates to mining ore or warns cleanly
          actionsRef.current.mineNearest();
          return;
        }
        const wSize = worldSizeRef.current;
        let bestNode: ResourceNode | null = null;
        let bestDist = Infinity;
        for (const node of resourceNodes) {
          if (node.collected) continue;
          const d = wrappedDistance(node.wx, node.wz, playerWX, playerWZ, wSize);
          if (d < bestDist) {
            bestDist = d;
            bestNode = node;
          }
        }
        if (bestNode) {
          pendingNode = bestNode;
          pendingPlotId = null;
          pendingAnimal = null;
          pendingPond = null;
          pendingEnterCaveId = null;
          moveTargetWX = bestNode.wx;
          moveTargetWZ = bestNode.wz;
          isClickMoving = true;
          moveRing.visible = true;
        }
      },
      attackNearest: () => {
        if (activeCaveIdRef.current !== null) {
          if (dungeonBoss && dungeonBoss.health > 0) {
            pendingCaveBossTarget = true;
            pendingAnimal = null;
            pendingCaveOre = null;
            moveTargetWX = dungeonBoss.wx;
            moveTargetWZ = dungeonBoss.wz;
            isClickMoving = true;
            moveRing.visible = true;
            return;
          }
          let bestMob: WildAnimal | null = null;
          let bestDist = Infinity;
          for (const mob of dungeonBeasts) {
            if (mob.health <= 0) continue;
            const d = Math.hypot(mob.wx - caveLocalX, mob.wz - caveLocalZ);
            if (d < bestDist) {
              bestDist = d;
              bestMob = mob;
            }
          }
          if (bestMob) {
            pendingAnimal = bestMob;
            pendingCaveOre = null;
            pendingCaveBossTarget = false;
            moveTargetWX = bestMob.wx;
            moveTargetWZ = bestMob.wz;
            isClickMoving = true;
            moveRing.visible = true;
          }
          return;
        }
        const wSize = worldSizeRef.current;
        let bestAnimal: WildAnimal | null = null;
        let bestDist = Infinity;
        for (const animal of animals) {
          if (animal.health <= 0) continue;
          const d = wrappedDistance(animal.wx, animal.wz, playerWX, playerWZ, wSize);
          if (d < bestDist) {
            bestDist = d;
            bestAnimal = animal;
          }
        }
        if (bestAnimal) {
          pendingNode = null;
          pendingPlotId = null;
          pendingAnimal = bestAnimal;
          pendingPond = null;
          pendingEnterCaveId = null;
          moveTargetWX = bestAnimal.wx;
          moveTargetWZ = bestAnimal.wz;
          isClickMoving = true;
          moveRing.visible = true;
        }
      },
      castFishingNearest: () => {
        if (activeCaveIdRef.current !== null) {
          onFishingBlockedRef.current('Kolam ikan ada di Alam Bebas! Keluar lewat Portal Hijau terlebih dahulu.');
          return;
        }
        const wSize = worldSizeRef.current;
        let bestPond: PondSceneEntry | null = null;
        let bestDist = Infinity;
        for (const entry of pondEntries) {
          const d = wrappedDistance(entry.pond.wx, entry.pond.wz, playerWX, playerWZ, wSize);
          if (d < bestDist) {
            bestDist = d;
            bestPond = entry;
          }
        }
        if (bestPond) {
          setPondFishingDestination(bestPond);
        }
      },
      mineNearest: () => {
        const wSize = worldSizeRef.current;
        const curCave = activeCaveIdRef.current;
        if (curCave === null) {
          // STRICT RULE: Outdoor mining is NOT allowed! Must enter one of the 5 cave portals.
          const nearPortal = isNearCavePortal(playerWX, playerWZ, wSize, 2.5);
          if (nearPortal) {
            onEnterCaveRef.current?.(nearPortal.id);
            return;
          }
          onCaveBlockedRef.current?.(
            'Tidak bisa menggali di alam bebas! Berjalanlah masuk melalui salah satu Portal Gua untuk menambang mineral.',
          );
          const nearest = findNearestCavePortal(playerWX, playerWZ, wSize);
          pendingNode = null;
          pendingPlotId = null;
          pendingAnimal = null;
          pendingPond = null;
          pendingEnterCaveId = nearest.portal.id;
          moveTargetWX = nearest.portal.wx;
          moveTargetWZ = wrapCoord(nearest.portal.wz + 3.1, wSize);
          isClickMoving = true;
          moveRing.visible = true;
          spawnPopup(playerWX, playerWZ, `Menuju Portal ${nearest.portal.name}...`, nearest.portal.accentColor);
          return;
        }

        // Inside Cave Dungeon: Mine nearest mineral vein
        let bestOre: ResourceNode | null = null;
        let bestDist = Infinity;
        for (const ore of dungeonOreNodes) {
          if (ore.collected) continue;
          const d = Math.hypot(ore.wx - caveLocalX, ore.wz - caveLocalZ);
          if (d < bestDist) {
            bestDist = d;
            bestOre = ore;
          }
        }
        if (!bestOre) {
          swingTimer = 0.4;
          spawnPopup(caveLocalX, caveLocalZ, '⛏️ Menggali Urat Dinding Gua...', '#38bdf8');
          onMineActionRef.current?.(true);
          return;
        }
        if (bestDist <= 3.6) {
          bestOre.collected = true;
          bestOre.respawnAt = clock.elapsedTime + 12;
          bestOre.group.visible = false;
          swingTimer = 0.4;
          spawnPopup(bestOre.wx, bestOre.wz, `⛏️ Gali ${RESOURCE_NAMES[bestOre.type]}`, '#38bdf8');
          onMineActionRef.current?.(true, bestOre.type);
          return;
        }
        pendingCaveOre = bestOre;
        pendingAnimal = null;
        pendingCaveBossTarget = false;
        moveTargetWX = bestOre.wx;
        moveTargetWZ = bestOre.wz;
        isClickMoving = true;
        moveRing.visible = true;
      },
      enterNearestPortal: () => {
        if (activeCaveIdRef.current !== null) return;
        const wSize = worldSizeRef.current;
        const nearPortal = isNearCavePortal(playerWX, playerWZ, wSize, 2.5);
        if (nearPortal) {
          onEnterCaveRef.current?.(nearPortal.id);
          return;
        }
        const nearest = findNearestCavePortal(playerWX, playerWZ, wSize);
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        pendingPond = null;
        pendingEnterCaveId = nearest.portal.id;
        moveTargetWX = nearest.portal.wx;
        moveTargetWZ = wrapCoord(nearest.portal.wz + 3.1, wSize);
        isClickMoving = true;
        moveRing.visible = true;
      },
      exitCave: () => {
        if (activeCaveIdRef.current === null) return;
        onExitCaveRef.current?.();
      },
      navigateToPortal: (caveId) => {
        if (activeCaveIdRef.current !== null) {
          onExitCaveRef.current?.();
        }
        const wSize = worldSizeRef.current;
        const portal = getCavePortalById(caveId);
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        pendingPond = null;
        pendingEnterCaveId = portal.id;
        moveTargetWX = portal.wx;
        moveTargetWZ = wrapCoord(portal.wz + 3.1, wSize);
        isClickMoving = true;
        moveRing.visible = true;
        spawnPopup(playerWX, playerWZ, `Menuju ${portal.name}`, portal.accentColor);
      },
      moveToHome: (homePos) => {
        if (activeCaveIdRef.current !== null) {
          onExitCaveRef.current?.();
        }
        const wSize = worldSizeRef.current;
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        pendingPond = null;
        pendingEnterCaveId = null;
        playerWX = wrapCoord(homePos.x, wSize);
        playerWZ = wrapCoord(homePos.z + 3.2, wSize);
        isClickMoving = false;
        moveRing.visible = false;
        onMoveRef.current(playerWX, playerWZ);
        spawnPopup(playerWX, playerWZ, 'Pulang ke Rumah', '#25e0a1');
      },
      respawnToSafePoint: (savePos, label) => {
        if (activeCaveIdRef.current !== null) {
          onExitCaveRef.current?.();
        }
        const wSize = worldSizeRef.current;
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        pendingPond = null;
        pendingEnterCaveId = null;
        isClickMoving = false;
        moveRing.visible = false;
        for (const beast of animals) {
          beast.isAggro = false;
          beast.lastAttackAt = clock.elapsedTime;
        }
        const isOrigin = savePos.x === 0 && savePos.z === 0;
        playerWX = wrapCoord(savePos.x, wSize);
        playerWZ = wrapCoord(isOrigin ? 0 : savePos.z + 3.2, wSize);
        onMoveRef.current(playerWX, playerWZ);
        spawnPopup(playerWX, playerWZ, label || 'Pulih di Titik Aman', '#34d399');
      },
      castSkill: (skill) => {
        const wSize = worldSizeRef.current;
        const curCave = activeCaveIdRef.current;
        swingTimer = 0.35;
        if (curCave !== null) {
          // Cast skill inside Cave Dungeon
          let tx = caveLocalX;
          let tz = caveLocalZ;
          if (skill === 'heal') {
            visualEffects.castSkill(skill, tx, tz, 0);
            spawnPopup(tx, tz, '+ Pemulihan Gua', '#34d399');
            return;
          }
          const skillDmg = Math.round(weaponDamageRef.current * (skill === 'lightning' ? 1.45 : skill === 'fire' ? 1.3 : 1.15) + 10);
          const color = skill === 'fire' ? '#fb923c' : skill === 'ice' ? '#38bdf8' : '#c084fc';
          if (dungeonBoss && dungeonBoss.health > 0 && Math.hypot(dungeonBoss.wx - caveLocalX, dungeonBoss.wz - caveLocalZ) <= 10.5) {
            tx = dungeonBoss.wx;
            tz = dungeonBoss.wz;
            playerGroup.rotation.y = Math.atan2(tx - caveLocalX, tz - caveLocalZ);
            visualEffects.castSkill(skill, tx, tz, 0);
            dungeonBoss.health -= skillDmg;
            spawnPopup(tx, tz, `-${skillDmg} (${skill.toUpperCase()})`, color);
            onMeleeHitRef.current?.(skill === 'lightning');
            onDamageBossRef.current?.(dungeonBoss.caveId, dungeonBoss.level, skillDmg);
            if (dungeonBoss.health <= 0) {
              dungeonBoss.health = 0;
              dungeonBoss.group.visible = false;
              dungeonBoss.respawnAt = clock.elapsedTime + 25;
              spawnPopup(tx, tz, `Bos ${dungeonBoss.name} Kalah!`, '#fbbf24');
              onDefeatBossRef.current?.(dungeonBoss.caveId, dungeonBoss.level);
            }
            return;
          }
          let targetMob: WildAnimal | null = null;
          let bestDist = 10.5;
          for (const mob of dungeonBeasts) {
            if (mob.health <= 0) continue;
            const d = Math.hypot(mob.wx - caveLocalX, mob.wz - caveLocalZ);
            if (d < bestDist) {
              bestDist = d;
              targetMob = mob;
            }
          }
          if (targetMob) {
            tx = targetMob.wx;
            tz = targetMob.wz;
            playerGroup.rotation.y = Math.atan2(tx - caveLocalX, tz - caveLocalZ);
            visualEffects.castSkill(skill, tx, tz, 0);
            targetMob.health -= skillDmg;
            spawnPopup(tx, tz, `-${skillDmg} (${skill.toUpperCase()})`, color);
            onMeleeHitRef.current?.(skill === 'lightning');
            if (targetMob.health <= 0) {
              targetMob.group.visible = false;
              targetMob.respawnAt = clock.elapsedTime + 18;
              targetMob.isAggro = false;
              spawnPopup(tx, tz, 'Monster Gua Kalah!', '#fbbf24');
              onBeastSoundRef.current?.(targetMob.type, 'defeat');
              onDefeatRef.current(targetMob.type);
            } else {
              onBeastSoundRef.current?.(targetMob.type, 'hurt');
            }
          } else {
            const ang = playerGroup.rotation.y;
            visualEffects.castSkill(skill, caveLocalX + Math.sin(ang) * 3.0, caveLocalZ + Math.cos(ang) * 3.0, 0);
          }
          return;
        }

        let targetWX = playerWX;
        let targetWZ = playerWZ;
        let targetBeast: WildAnimal | null = null;
        if (skill !== 'heal') {
          let bestDist = 9.5;
          for (const animal of animals) {
            if (animal.health <= 0) continue;
            const d = wrappedDistance(animal.wx, animal.wz, playerWX, playerWZ, wSize);
            if (d < bestDist) {
              bestDist = d;
              targetBeast = animal;
            }
          }
          if (targetBeast) {
            targetWX = targetBeast.wx;
            targetWZ = targetBeast.wz;
            const faceX = wrapDelta(targetWX, playerWX, wSize);
            const faceZ = wrapDelta(targetWZ, playerWZ, wSize);
            playerGroup.rotation.y = Math.atan2(faceX, faceZ);
          } else {
            const forwardAngle = playerGroup.rotation.y;
            targetWX = wrapCoord(playerWX + Math.sin(forwardAngle) * 3.2, wSize);
            targetWZ = wrapCoord(playerWZ + Math.cos(forwardAngle) * 3.2, wSize);
          }
        }
        const gy = groundHeightAt(targetWX, targetWZ, wSize);
        visualEffects.castSkill(skill, targetWX, targetWZ, gy);

        if (skill === 'heal') {
          spawnPopup(playerWX, playerWZ, '+ Pemulihan Alam', '#34d399');
        } else if (targetBeast) {
          const skillDmg = Math.round(weaponDamageRef.current * (skill === 'lightning' ? 1.45 : skill === 'fire' ? 1.3 : 1.15) + 8);
          targetBeast.health -= skillDmg;
          const color = skill === 'fire' ? '#fb923c' : skill === 'ice' ? '#38bdf8' : '#c084fc';
          spawnPopup(targetBeast.wx, targetBeast.wz, `-${skillDmg} (${skill.toUpperCase()})`, color);
          onMeleeHitRef.current?.(skill === 'lightning');
          if (targetBeast.health <= 0) {
            targetBeast.group.visible = false;
            targetBeast.respawnAt = clock.elapsedTime + 22;
            targetBeast.isAggro = false;
            spawnPopup(targetBeast.wx, targetBeast.wz, 'Buruan Didapat!', '#fbbf24');
            onBeastSoundRef.current?.(targetBeast.type, 'defeat');
            onDefeatRef.current(targetBeast.type);
          } else {
            onBeastSoundRef.current?.(targetBeast.type, 'hurt');
          }
        } else {
          const label = skill === 'fire' ? 'Bola Api!' : skill === 'ice' ? 'Embun Beku!' : 'Halilintar!';
          const color = skill === 'fire' ? '#fb923c' : skill === 'ice' ? '#38bdf8' : '#c084fc';
          spawnPopup(targetWX, targetWZ, label, color);
        }
      },
    };

    const resize = () => {
      const width = mount.clientWidth;
      const height = Math.max(mount.clientHeight, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      if (composer && bloomPass) {
        composer.setSize(width, height);
        bloomPass.resolution.set(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
      }
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Ignore non-fatal precompile failures
      }
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let lastOverlayPush = 0;
    let lastSnapX = Infinity;
    let lastSnapZ = Infinity;
    let lastTerrainWorldSize = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const syncHouse = (ownerId: string, ownerName: string, tier: number, pos: { x: number; z: number } | null, wSize: number) => {
      const existing = houseMeshes.get(ownerId);
      if (!pos || tier <= 0) {
        if (existing) {
          scene.remove(existing.group);
          houseMeshes.delete(ownerId);
        }
        return;
      }
      const hWX = wrapCoord(pos.x, wSize);
      const hWZ = wrapCoord(pos.z, wSize);
      if (!existing || existing.tier !== tier || Math.abs(wrapDelta(existing.wx, hWX, wSize)) > 0.1 || Math.abs(wrapDelta(existing.wz, hWZ, wSize)) > 0.1) {
        if (existing) scene.remove(existing.group);
        const mesh = createPlayerHouse(tier);
        scene.add(mesh);
        houseMeshes.set(ownerId, { group: mesh, tier, wx: hWX, wz: hWZ, ownerName });
      }
    };

    let caveEnteredAt = -10;
    const outdoorSceneObjects: THREE.Object3D[] = [
      terrainMesh,
      bridgeGroup,
      plazaRing,
      villageLandmarkHost,
      cavePortalsGroup,
      pondsGroup,
      floraGroup,
      wildflowersGroup,
      grassInstances,
      boulderInstances,
      resourceGroup,
      animalsGroup,
    ];

    const updateTerrainGeometry = (snapX: number, snapZ: number, wSize: number) => {
      const pondsList = getWorldPonds(wSize);
      for (let i = 0; i < posAttr.count; i += 1) {
        const lx = baseLocalX[i];
        const lz = baseLocalZ[i];
        const wx = wrapCoord(snapX + lx, wSize);
        const wz = wrapCoord(snapZ + lz, wSize);
        const rawY = groundHeightAt(wx, wz, wSize);
        const drop = earthCurvatureDrop(lx, lz, wSize);
        posAttr.setY(i, rawY - drop);

        const rz = riverCenterZ(wx, wSize);
        const rDist = Math.abs(wrapDelta(wz, rz, wSize));
        const nearPond = pondsList.some((p) => wrappedDistance(wx, wz, p.wx, p.wz, wSize) < p.radius + 1.8);
        const nearCave = CAVE_PORTALS.some((p) => wrappedDistance(wx, wz, p.wx, p.wz, wSize) < 8.5);
        const plazaPath =
          wrappedDistance(wx, wz, 0, 0, wSize) < 10.5 ||
          (Math.abs(wrapDelta(wx, 0, wSize)) < 2.2 && wrapDelta(wz, 0, wSize) > -2 && wz < riverCenterZ(0, wSize));
        if (rDist < 5.2 || nearPond) {
          _colorA.setHex(0xb8a378);
        } else if (nearCave) {
          _colorA.setHex(0x525b66);
        } else if (plazaPath) {
          _colorA.setHex(0x88816d);
        } else if (rawY > 2.8) {
          _colorA.setHex(0x6b706b);
        } else if (wx < -14 || wz > 24) {
          const dapple = Math.sin(wx * 0.34) * Math.cos(wz * 0.31);
          _colorA.setHex(dapple > 0.3 ? 0x3b6e37 : dapple < -0.25 ? 0x26522e : 0x2e6134);
        } else if (rawY > 1.2) {
          _colorA.setHex(0x47733c);
        } else {
          const wave = Math.sin(wx * 0.25) * Math.cos(wz * 0.25);
          _colorA.setHex(wave > 0.25 ? 0x4f8440 : 0x5c9149);
        }
        colors[i * 3] = _colorA.r;
        colors[i * 3 + 1] = _colorA.g;
        colors[i * 3 + 2] = _colorA.b;
      }
      posAttr.needsUpdate = true;
      colorAttr.needsUpdate = true;
      terrainGeo.computeVertexNormals();
      grassTexture.offset.set(snapX / GRASS_TILE_SPAN, -snapZ / GRASS_TILE_SPAN);
    };

    const animate = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const nowMs = performance.now();
      const wSize = worldSizeRef.current;

      if (wSize !== builtWorldSize) {
        rebuildEcosystemForWorldSize(wSize);
        playerWX = wrapCoord(playerWX, wSize);
        playerWZ = wrapCoord(playerWZ, wSize);
      }

      // Sync transition between Alam Bebas and 5 Gua Dungeons
      const curCaveId = activeCaveIdRef.current;
      const curRaidLevel = Math.max(1, Math.min(10, Math.round(activeRaidBossLevelRef.current || 1)));
      if (curCaveId !== null && (curCaveId !== builtCaveId || (curCaveId === 'gua_atap' && curRaidLevel !== builtRaidBossLevel))) {
        if (builtCaveId === null) {
          savedOutdoorWX = playerWX;
          savedOutdoorWZ = playerWZ;
          caveLocalX = 0;
          caveLocalZ = 10.5;
          caveEnteredAt = elapsed;
        }
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        pendingPond = null;
        pendingEnterCaveId = null;
        isClickMoving = false;
        moveRing.visible = false;
        rebuildCaveInterior(curCaveId, curRaidLevel);
        const cDef = getCaveDefinition(curCaveId);
        spawnPopup(caveLocalX, caveLocalZ, `Masuk ${cDef.name}`, cDef.accentColor);
      } else if (curCaveId === null && builtCaveId !== null) {
        const exitedPortal = getCavePortalById(builtCaveId);
        playerWX = savedOutdoorWX;
        playerWZ = savedOutdoorWZ;
        if (isNearCavePortal(playerWX, playerWZ, wSize, 2.5)) {
          playerWX = exitedPortal.wx;
          playerWZ = wrapCoord(exitedPortal.wz + 3.6, wSize);
        }
        clearCaveInterior();
        pendingAnimal = null;
        pendingNode = null;
        pendingPond = null;
        pendingPlotId = null;
        isClickMoving = false;
        moveRing.visible = false;
        onMoveRef.current(playerWX, playerWZ);
        spawnPopup(playerWX, playerWZ, 'Kembali ke Alam Bebas', '#34d399');
      }

      const inCave = curCaveId !== null;

      // Toggle scene layers cleanly between Outdoor Earth and Underground Cave Dungeon
      outdoorSceneObjects.forEach((obj) => {
        obj.visible = !inCave;
      });
      dungeonGroup.visible = inCave;
      if (inCave) {
        riverPool.forEach((seg) => { seg.visible = false; });
        fishingBobber.visible = false;
        farmPlotMeshes.forEach((entry) => {
          entry.mesh.visible = false;
          entry.stalks.forEach((s) => { s.visible = false; });
        });
        houseMeshes.forEach((h) => { h.group.visible = false; });
        villageHearthLight.intensity = 0;
        caveLanternLight.intensity = 0;
      }

      // Rebuild local avatar if equipment/era/accessory/vehicle/torch changed
      const ap = appearanceRef.current;
      const nextKey = `${ap.era}|${ap.equippedWeapon}|${ap.equippedArmor}|${ap.equippedAccessory || 'tanpa-asesoris'}|${ap.equippedTool}|${ap.activeVehicle || ''}|${ap.torchLit}`;
      if (nextKey !== playerKey) {
        const savedRot = playerGroup.rotation.y;
        scene.remove(playerGroup);
        playerGroup = createPlayerAvatar(ap);
        playerGroup.rotation.y = savedRot;
        scene.add(playerGroup);
        playerKey = nextKey;
      }

      // Dynamic Lighting & Atmosphere Mode
      const mode = timeModeRef.current;
      const inDarkness = eraRef.current === 'kegelapan' && !hasFireRef.current && mode === 'auto';
      const isNight = inDarkness || mode === 'night';
      const isDusk = mode === 'dusk';
      const resolvedTimePhase = isNight ? 'night' : isDusk ? 'dusk' : 'day';

      // Camera rotation via Q/E
      if (keys.KeyQ) cameraYaw += delta * 1.8;
      if (keys.KeyE) cameraYaw -= delta * 1.8;

      // WASD / Arrow movement
      let moveX = 0;
      let moveZ = 0;
      const forwardX = -Math.sin(cameraYaw);
      const forwardZ = -Math.cos(cameraYaw);
      const rightX = Math.cos(cameraYaw);
      const rightZ = -Math.sin(cameraYaw);

      if (keys.KeyW || keys.ArrowUp) { moveX += forwardX; moveZ += forwardZ; }
      if (keys.KeyS || keys.ArrowDown) { moveX -= forwardX; moveZ -= forwardZ; }
      if (keys.KeyD || keys.ArrowRight) { moveX += rightX; moveZ += rightZ; }
      if (keys.KeyA || keys.ArrowLeft) { moveX -= rightX; moveZ -= rightZ; }

      const moveSpeed = 4.6 * speedMultiplierRef.current;
      let playerIsMoving = false;
      const curAutoMode = autoModeRef.current;
      const hasManualAxis = moveX !== 0 || moveZ !== 0;

      if (inCave) {
        // ============================================================
        // CAVE DUNGEON MOVEMENT, AUTO-MODE, MINING & MONSTER / BOSS COMBAT
        // ============================================================
        if (curAutoMode !== prevAutoMode) {
          lastAutoSearchAt = -10;
          if (curAutoMode === 'manual') {
            pendingCaveOre = null;
            pendingAnimal = null;
            pendingCaveBossTarget = false;
            pendingExitCave = false;
            isClickMoving = false;
            moveRing.visible = false;
          } else if (curAutoMode === 'mine') {
            pendingAnimal = null;
            pendingCaveBossTarget = false;
            isClickMoving = false;
            moveRing.visible = false;
          } else if (curAutoMode === 'hunt') {
            pendingCaveOre = null;
            isClickMoving = false;
            moveRing.visible = false;
          } else if (curAutoMode === 'gather') {
            pendingCaveOre = null;
            pendingAnimal = null;
            pendingCaveBossTarget = false;
            isClickMoving = false;
            moveRing.visible = false;
          }
          prevAutoMode = curAutoMode;
        }

        if (pendingCaveOre && pendingCaveOre.collected) {
          pendingCaveOre = null;
          isClickMoving = false;
          moveRing.visible = false;
        }
        if (pendingAnimal && pendingAnimal.health <= 0) {
          pendingAnimal = null;
          isClickMoving = false;
          moveRing.visible = false;
        }
        if (pendingCaveBossTarget && (!dungeonBoss || dungeonBoss.health <= 0)) {
          pendingCaveBossTarget = false;
          isClickMoving = false;
          moveRing.visible = false;
        }

        if (!hasManualAxis && curAutoMode !== 'manual' && curAutoMode !== 'gather' && !pendingExitCave) {
          // Saat mode Auto Semua dan sedang menambang, langsung bela diri bila monster gua aggro mendekat
          if (curAutoMode === 'all' && pendingCaveOre) {
            let closeCaveMob: WildAnimal | null = null;
            let closeCaveDist = 4.8;
            for (const mob of dungeonBeasts) {
              if (mob.health <= 0 || !mob.isAggro) continue;
              const d = Math.hypot(mob.wx - caveLocalX, mob.wz - caveLocalZ);
              if (d < closeCaveDist) {
                closeCaveDist = d;
                closeCaveMob = mob;
              }
            }
            if (closeCaveMob) {
              pendingCaveOre = null;
              pendingCaveBossTarget = false;
              pendingAnimal = closeCaveMob;
              moveTargetWX = closeCaveMob.wx;
              moveTargetWZ = closeCaveMob.wz;
              isClickMoving = true;
              moveRing.visible = true;
            }
          }

          if (
            !pendingCaveOre &&
            !pendingAnimal &&
            !pendingCaveBossTarget &&
            (!isClickMoving || elapsed - lastAutoSearchAt >= 0.25)
          ) {
            lastAutoSearchAt = elapsed;
            const nextCave = selectNextCaveAutoTarget(
              curAutoMode,
              caveLocalX,
              caveLocalZ,
              dungeonOreNodes,
              dungeonBeasts,
              dungeonBoss,
            );
            if (nextCave?.kind === 'ore') {
              const matchedOre = dungeonOreNodes.find((o) => o.id === nextCave.id && !o.collected);
              if (matchedOre) {
                pendingCaveOre = matchedOre;
                pendingAnimal = null;
                pendingCaveBossTarget = false;
                moveTargetWX = matchedOre.wx;
                moveTargetWZ = matchedOre.wz;
                isClickMoving = true;
                moveRing.visible = true;
              }
            } else if (nextCave?.kind === 'beast') {
              const matchedBeast = dungeonBeasts.find((m) => m.id === nextCave.id && m.health > 0);
              if (matchedBeast) {
                pendingAnimal = matchedBeast;
                pendingCaveOre = null;
                pendingCaveBossTarget = false;
                moveTargetWX = matchedBeast.wx;
                moveTargetWZ = matchedBeast.wz;
                isClickMoving = true;
                moveRing.visible = true;
              }
            } else if (nextCave?.kind === 'boss' && dungeonBoss && dungeonBoss.health > 0) {
              pendingCaveBossTarget = true;
              pendingCaveOre = null;
              pendingAnimal = null;
              moveTargetWX = dungeonBoss.wx;
              moveTargetWZ = dungeonBoss.wz;
              isClickMoving = true;
              moveRing.visible = true;
            }
          }
        }

        if (hasManualAxis) {
          isClickMoving = false;
          pendingCaveOre = null;
          pendingAnimal = null;
          pendingCaveBossTarget = false;
          pendingExitCave = false;
          moveRing.visible = false;
          const len = Math.hypot(moveX, moveZ);
          let nextX = caveLocalX + (moveX / len) * moveSpeed * delta;
          let nextZ = caveLocalZ + (moveZ / len) * moveSpeed * delta;
          const rad = Math.hypot(nextX, nextZ);
          if (rad > 16.4) {
            nextX = (nextX / rad) * 16.4;
            nextZ = (nextZ / rad) * 16.4;
          }
          caveLocalX = nextX;
          caveLocalZ = nextZ;
          playerGroup.rotation.y = Math.atan2(moveX, moveZ);
          playerIsMoving = true;
        } else if (isClickMoving) {
          if (pendingAnimal && pendingAnimal.health > 0) {
            moveTargetWX = pendingAnimal.wx;
            moveTargetWZ = pendingAnimal.wz;
          } else if (pendingCaveBossTarget && dungeonBoss && dungeonBoss.health > 0) {
            moveTargetWX = dungeonBoss.wx;
            moveTargetWZ = dungeonBoss.wz;
          }
          const dx = moveTargetWX - caveLocalX;
          const dz = moveTargetWZ - caveLocalZ;
          const dist = Math.hypot(dx, dz);
          const weaponMaxRange = isRangedWeapon(ap.equippedWeapon) ? 5.2 : 2.35;
          const arriveRadius =
            pendingAnimal || pendingCaveBossTarget
              ? weaponMaxRange
              : pendingCaveOre
                ? 2.15
                : pendingExitCave
                  ? 1.75
                  : 0.28;

          if (dist > arriveRadius) {
            const step = Math.min(dist, moveSpeed * delta);
            caveLocalX += (dx / dist) * step;
            caveLocalZ += (dz / dist) * step;
            playerGroup.rotation.y = Math.atan2(dx, dz);
            playerIsMoving = true;
          } else {
            let keepFighting = false;
            if (pendingExitCave) {
              pendingExitCave = false;
              onExitCaveRef.current?.();
            } else if (pendingCaveOre && !pendingCaveOre.collected) {
              pendingCaveOre.collected = true;
              pendingCaveOre.respawnAt = elapsed + 12;
              pendingCaveOre.group.visible = false;
              swingTimer = 0.4;
              spawnPopup(pendingCaveOre.wx, pendingCaveOre.wz, `⛏️ Gali ${RESOURCE_NAMES[pendingCaveOre.type]}`, '#38bdf8');
              onMineActionRef.current?.(true, pendingCaveOre.type);
              pendingCaveOre = null;
            } else if (pendingCaveBossTarget && dungeonBoss && dungeonBoss.health > 0) {
              const isAutoCaveCombat = curAutoMode === 'hunt' || curAutoMode === 'all';
              playerGroup.rotation.y = Math.atan2(dx, dz);
              if (elapsed - lastMeleeSwingAt >= (isAutoCaveCombat ? 0.56 : 0.62)) {
                lastMeleeSwingAt = elapsed;
                swingTimer = 0.35;
                const baseDmg = weaponDamageRef.current;
                const isCrit = Math.random() < 0.24;
                const dmg = isCrit ? Math.round(baseDmg * 1.45) : baseDmg;
                dungeonBoss.health = Math.max(0, dungeonBoss.health - dmg);
                spawnPopup(dungeonBoss.wx, dungeonBoss.wz, isCrit ? `-${dmg}!` : `-${dmg}`, isCrit ? '#fbbf24' : '#f87171');
                onMeleeHitRef.current?.(isCrit);
                onDamageBossRef.current?.(dungeonBoss.caveId, dungeonBoss.level, dmg);
                if (dungeonBoss.health <= 0) {
                  dungeonBoss.group.visible = false;
                  dungeonBoss.respawnAt = elapsed + 22;
                  spawnPopup(dungeonBoss.wx, dungeonBoss.wz, `Bos ${dungeonBoss.name} Kalah!`, '#fbbf24');
                  onDefeatBossRef.current?.(dungeonBoss.caveId, dungeonBoss.level);
                  pendingCaveBossTarget = false;
                } else {
                  keepFighting = true;
                }
              } else {
                keepFighting = true;
              }
            } else if (pendingAnimal && pendingAnimal.health > 0) {
              const isAutoCaveCombat = curAutoMode === 'hunt' || curAutoMode === 'all';
              playerGroup.rotation.y = Math.atan2(dx, dz);
              if (elapsed - lastMeleeSwingAt >= (isAutoCaveCombat ? 0.52 : 0.58)) {
                lastMeleeSwingAt = elapsed;
                swingTimer = 0.35;
                const baseDmg = weaponDamageRef.current;
                const isCrit = Math.random() < 0.22;
                const dmg = isCrit ? Math.round(baseDmg * 1.45) : baseDmg;
                pendingAnimal.health -= dmg;
                spawnPopup(pendingAnimal.wx, pendingAnimal.wz, isCrit ? `-${dmg}!` : `-${dmg}`, isCrit ? '#fbbf24' : '#f87171');
                onMeleeHitRef.current?.(isCrit);
                if (pendingAnimal.health <= 0) {
                  pendingAnimal.group.visible = false;
                  pendingAnimal.respawnAt = elapsed + 16;
                  pendingAnimal.isAggro = false;
                  spawnPopup(pendingAnimal.wx, pendingAnimal.wz, 'Monster Gua Kalah!', '#fbbf24');
                  onBeastSoundRef.current?.(pendingAnimal.type, 'defeat');
                  onDefeatRef.current(pendingAnimal.type);
                  pendingAnimal = null;
                } else {
                  onBeastSoundRef.current?.(pendingAnimal.type, 'hurt');
                  keepFighting = true;
                }
              } else {
                keepFighting = true;
              }
            }

            if (!keepFighting) {
              isClickMoving = false;
              moveRing.visible = false;
            } else {
              isClickMoving = true;
              moveRing.visible = true;
            }
          }
        }

        // Auto-Exit hanya saat Mode Manual agar Mode Auto tidak tidak sengaja keluar saat bertarung
        if (curAutoMode === 'manual' && Math.hypot(caveLocalX, caveLocalZ - 14.0) < 1.65 && elapsed - caveEnteredAt > 1.8) {
          onExitCaveRef.current?.();
        }

        // Weapon Auto-Attack inside Cave when steering/approaching monsters or boss
        const hasArmedWeapon = Boolean(ap.equippedWeapon && ap.equippedWeapon !== 'tangan-kosong');
        const autoStrikeRange = hasArmedWeapon
          ? (isRangedWeapon(ap.equippedWeapon) ? 5.6 : 2.9)
          : 2.0;
        if (
          (hasArmedWeapon || hasManualAxis) &&
          (playerIsMoving || hasManualAxis) &&
          elapsed - lastMeleeSwingAt >= (hasArmedWeapon ? 0.66 : 0.9)
        ) {
          const faceX = Math.sin(playerGroup.rotation.y);
          const faceZ = Math.cos(playerGroup.rotation.y);
          let hitTarget = false;

          if (dungeonBoss && dungeonBoss.health > 0) {
            const bx = dungeonBoss.wx - caveLocalX;
            const bz = dungeonBoss.wz - caveLocalZ;
            const bd = Math.hypot(bx, bz);
            const dot = bd > 0.01 ? (bx * faceX + bz * faceZ) / bd : 1;
            if (bd <= autoStrikeRange && (dot >= 0.12 || bd <= 2.3)) {
              lastMeleeSwingAt = elapsed;
              swingTimer = 0.35;
              playerGroup.rotation.y = Math.atan2(bx, bz);
              const baseDmg = weaponDamageRef.current;
              const isCrit = Math.random() < 0.24;
              const dmg = isCrit ? Math.round(baseDmg * 1.45) : baseDmg;
              dungeonBoss.health = Math.max(0, dungeonBoss.health - dmg);
              spawnPopup(dungeonBoss.wx, dungeonBoss.wz, isCrit ? `-${dmg}!` : `-${dmg}`, isCrit ? '#fbbf24' : '#f87171');
              onMeleeHitRef.current?.(isCrit);
              onDamageBossRef.current?.(dungeonBoss.caveId, dungeonBoss.level, dmg);
              if (dungeonBoss.health <= 0) {
                dungeonBoss.group.visible = false;
                dungeonBoss.respawnAt = elapsed + 22;
                spawnPopup(dungeonBoss.wx, dungeonBoss.wz, `Bos ${dungeonBoss.name} Kalah!`, '#fbbf24');
                onDefeatBossRef.current?.(dungeonBoss.caveId, dungeonBoss.level);
              }
              hitTarget = true;
            }
          }

          if (!hitTarget) {
            for (const mob of dungeonBeasts) {
              if (mob.health <= 0) continue;
              const mx = mob.wx - caveLocalX;
              const mz = mob.wz - caveLocalZ;
              const md = Math.hypot(mx, mz);
              const dot = md > 0.01 ? (mx * faceX + mz * faceZ) / md : 1;
              if (md <= autoStrikeRange && (dot >= 0.12 || md <= 2.15)) {
                lastMeleeSwingAt = elapsed;
                swingTimer = 0.35;
                playerGroup.rotation.y = Math.atan2(mx, mz);
                const baseDmg = weaponDamageRef.current;
                const isCrit = Math.random() < 0.22;
                const dmg = isCrit ? Math.round(baseDmg * 1.45) : baseDmg;
                mob.health -= dmg;
                spawnPopup(mob.wx, mob.wz, isCrit ? `-${dmg}!` : `-${dmg}`, isCrit ? '#fbbf24' : '#f87171');
                onMeleeHitRef.current?.(isCrit);
                if (mob.health <= 0) {
                  mob.group.visible = false;
                  mob.respawnAt = elapsed + 16;
                  mob.isAggro = false;
                  spawnPopup(mob.wx, mob.wz, 'Monster Gua Kalah!', '#fbbf24');
                  onBeastSoundRef.current?.(mob.type, 'defeat');
                  onDefeatRef.current(mob.type);
                } else {
                  onBeastSoundRef.current?.(mob.type, 'hurt');
                }
                break;
              }
            }
          }
        }

        // Cave Scene Positioning & Lighting
        playerGroup.position.set(0, 0, 0);
        dungeonGroup.position.set(-caveLocalX, 0, -caveLocalZ);

        const cSpec = getCaveDefinition(curCaveId!);
        scene.background = new THREE.Color(0x090d16);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(0x090d16);
          scene.fog.density = 0.028;
        }
        hemisphere.intensity = 0.65;
        sun.intensity = 0.4;
        rimLight.intensity = 0.45;
        caveInteriorLight.color.setHex(cSpec.ambientGlowHex);
        caveInteriorLight.intensity = 2.6 + Math.sin(elapsed * 4.5) * 0.22;
        caveInteriorLight.position.set(-caveLocalX, 7.2, -caveLocalZ - 2.0);
        playerLight.position.set(0, 2.3, 0);
        playerLight.intensity = ap.torchLit ? 3.2 : 1.7;
        playerLight.distance = ap.torchLit ? 22 : 14;
        playerLight.color.setHex(ap.torchLit ? 0xff9f45 : 0xbae6fd);

        if (dungeonRoomGroup?.userData.returnRing) {
          (dungeonRoomGroup.userData.returnRing as THREE.Mesh).rotation.z = elapsed * 1.4;
        }

        // Cave Mineral Veins Respawn
        for (const ore of dungeonOreNodes) {
          if (ore.collected && ore.respawnAt && elapsed >= ore.respawnAt) {
            ore.collected = false;
            ore.respawnAt = 0;
            ore.group.visible = true;
          }
        }

        // Cave Monsters AI (aggressive in Gua Pawon & Pindul)
        for (const mob of dungeonBeasts) {
          if (mob.health <= 0) {
            if (mob.respawnAt && elapsed >= mob.respawnAt) {
              mob.health = mob.maxHealth;
              mob.respawnAt = 0;
              mob.wx = mob.homeWX;
              mob.wz = mob.homeWZ;
              mob.group.visible = true;
            } else {
              mob.group.visible = false;
              continue;
            }
          }
          const dxP = caveLocalX - mob.wx;
          const dzP = caveLocalZ - mob.wz;
          const dP = Math.hypot(dxP, dzP);
          const aggroRange = mob.aggroRange ?? 9.5;
          if (dP < aggroRange) {
            if (!mob.isAggro) {
              mob.isAggro = true;
              if (elapsed - mob.lastSoundAt > 5.5) {
                mob.lastSoundAt = elapsed;
                onBeastSoundRef.current?.(mob.type, 'aggro');
              }
            }
            if (dP > 1.55) {
              const step = delta * mob.moveSpeed;
              mob.wx += (dxP / dP) * step;
              mob.wz += (dzP / dP) * step;
              mob.group.rotation.y = Math.atan2(dxP, dzP) - Math.PI / 2;
              mob.group.userData.legs?.forEach((leg: THREE.Mesh, idx: number) => {
                leg.rotation.x = Math.sin(elapsed * 8 + idx * Math.PI) * 0.45;
              });
            } else if (elapsed - mob.lastAttackAt > 1.45) {
              mob.lastAttackAt = elapsed;
              const dmg = Math.max(4, Math.round(mob.attackDamage - armorDefenseRef.current * 0.25));
              spawnPopup(caveLocalX, caveLocalZ, `-${dmg} HP`, '#ef4444');
              onBeastSoundRef.current?.(mob.type, 'attack');
              onDamageRef.current(dmg);
            }
          } else {
            mob.isAggro = false;
            const dxH = mob.homeWX - mob.wx;
            const dzH = mob.homeWZ - mob.wz;
            const dH = Math.hypot(dxH, dzH);
            if (dH > 0.5) {
              mob.wx += (dxH / dH) * delta * 0.85;
              mob.wz += (dzH / dH) * delta * 0.85;
              mob.group.rotation.y = Math.atan2(dxH, dzH) - Math.PI / 2;
            }
            mob.group.userData.legs?.forEach((leg: THREE.Mesh) => { leg.rotation.x *= 0.85; });
          }
          mob.group.position.set(mob.wx, 0, mob.wz);
        }

        // Dungeon Boss AI + Real-Time Party HP Sync (Gua Pindul & Gua Atap Lv.1-10)
        if (dungeonBoss) {
          const override = raidBossHpOverrideRef.current;
          if (curCaveId === 'gua_atap' && override && override.maxHp > 0) {
            const clampedHp = Math.max(0, Math.min(dungeonBoss.maxHealth, override.hp));
            if (Math.abs(clampedHp - dungeonBoss.health) >= 1) {
              dungeonBoss.health = clampedHp;
            }
            dungeonBoss.group.visible = dungeonBoss.health > 0;
          }
          if (dungeonBoss.health <= 0) {
            if (curCaveId !== 'gua_atap' && dungeonBoss.respawnAt && elapsed >= dungeonBoss.respawnAt) {
              dungeonBoss.health = dungeonBoss.maxHealth;
              dungeonBoss.respawnAt = 0;
              dungeonBoss.wx = dungeonBoss.homeWX;
              dungeonBoss.wz = dungeonBoss.homeWZ;
              dungeonBoss.group.visible = true;
            } else {
              dungeonBoss.group.visible = false;
            }
          } else {
            dungeonBoss.group.visible = true;
            const dxP = caveLocalX - dungeonBoss.wx;
            const dzP = caveLocalZ - dungeonBoss.wz;
            const dP = Math.hypot(dxP, dzP);
            if (dP < 13.5 && caveLocalZ < 11.5) {
              if (dP > 2.15) {
                const step = delta * dungeonBoss.moveSpeed;
                dungeonBoss.wx += (dxP / dP) * step;
                dungeonBoss.wz += (dzP / dP) * step;
                dungeonBoss.group.rotation.y = Math.atan2(dxP, dzP);
              } else if (elapsed - dungeonBoss.lastAttackAt > 1.7) {
                dungeonBoss.lastAttackAt = elapsed;
                const dmg = Math.max(6, Math.round(dungeonBoss.attackDamage - armorDefenseRef.current * 0.25));
                spawnPopup(caveLocalX, caveLocalZ, `-${dmg} HP (BOS!)`, '#ef4444');
                onDamageRef.current(dmg);
              }
            } else {
              const dxH = dungeonBoss.homeWX - dungeonBoss.wx;
              const dzH = dungeonBoss.homeWZ - dungeonBoss.wz;
              const dH = Math.hypot(dxH, dzH);
              if (dH > 0.5) {
                dungeonBoss.wx += (dxH / dH) * delta * 1.1;
                dungeonBoss.wz += (dzH / dH) * delta * 1.1;
                dungeonBoss.group.rotation.y = Math.atan2(dxH, dzH);
              }
            }
            dungeonBoss.group.position.set(dungeonBoss.wx, Math.sin(elapsed * 2.4) * 0.08, dungeonBoss.wz);
            if (dungeonBoss.group.userData.core) {
              (dungeonBoss.group.userData.core as THREE.Mesh).rotation.y = elapsed * 2.2;
            }
          }
        }

        if (moveRing.visible) {
          moveRing.position.set(moveTargetWX - caveLocalX, 0.08, moveTargetWZ - caveLocalZ);
          moveRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.12);
        }

        const u = playerGroup.userData;
        if (playerIsMoving) {
          const walk = Math.sin(elapsed * 11);
          if (u.legLeft) u.legLeft.rotation.x = walk * 0.52;
          if (u.legRight) u.legRight.rotation.x = -walk * 0.52;
          if (u.armLeft) u.armLeft.rotation.x = ap.torchLit ? -0.45 : -walk * 0.35;
          if (u.armRight && swingTimer <= 0) u.armRight.rotation.x = walk * 0.35;
          if (elapsed - lastMoveSent > 0.14) {
            onMoveRef.current(caveLocalX, caveLocalZ);
            lastMoveSent = elapsed;
          }
        } else {
          if (u.legLeft) u.legLeft.rotation.x *= 0.8;
          if (u.legRight) u.legRight.rotation.x *= 0.8;
          if (u.armLeft) u.armLeft.rotation.x = ap.torchLit ? -0.45 : u.armLeft.rotation.x * 0.8;
          if (u.armRight && swingTimer <= 0) u.armRight.rotation.x *= 0.8;
        }
        if (swingTimer > 0) {
          swingTimer -= delta;
          if (u.armRight) {
            u.armRight.rotation.x = -Math.sin((swingTimer / 0.35) * Math.PI) * 1.45;
          }
        }

        // Sync remote co-op players inside the SAME cave
        const activeRemoteIds = new Set<string>();
        remotePlayersRef.current.forEach((remote) => {
          if (remote.personalId === currentPlayerId) return;
          activeRemoteIds.add(remote.personalId);

          const rKey = `${remote.era || 'kegelapan'}|${remote.equippedWeapon || ''}|${remote.equippedArmor || ''}|${remote.equippedAccessory || 'tanpa-asesoris'}|${remote.equippedTool || ''}|${remote.activeVehicle || ''}|${Boolean(remote.torchLit)}`;
          let entry = remoteAvatars.get(remote.personalId);
          if (!entry || entry.key !== rKey) {
            if (entry) scene.remove(entry.group);
            const group = createPlayerAvatar({
              era: remote.era || 'kegelapan',
              equippedWeapon: remote.equippedWeapon || 'tangan-kosong',
              equippedArmor: remote.equippedArmor || 'kain-lusuh',
              equippedAccessory: remote.equippedAccessory || 'tanpa-asesoris',
              equippedTool: remote.equippedTool || 'tangan',
              activeVehicle: remote.activeVehicle || null,
              torchLit: Boolean(remote.torchLit),
            });
            scene.add(group);
            entry = { group, key: rKey, wx: remote.x, wz: remote.y };
            remoteAvatars.set(remote.personalId, entry);
          }

          if (remote.activeCaveId !== curCaveId) {
            entry.group.visible = false;
            return;
          }
          const dx = remote.x - entry.wx;
          const dz = remote.y - entry.wz;
          const dist = Math.hypot(dx, dz);
          const alpha = 1 - Math.exp(-8 * delta);
          entry.wx += dx * alpha;
          entry.wz += dz * alpha;
          if (dist > 0.08) {
            entry.group.rotation.y = Math.atan2(dx, dz);
            entry.group.userData.legLeft.rotation.x = Math.sin(elapsed * 9) * 0.48;
            entry.group.userData.legRight.rotation.x = -Math.sin(elapsed * 9) * 0.48;
          } else {
            entry.group.userData.legLeft.rotation.x *= 0.8;
            entry.group.userData.legRight.rotation.x *= 0.8;
          }
          entry.group.visible = true;
          entry.group.position.set(entry.wx - caveLocalX, 0, entry.wz - caveLocalZ);
        });

        remoteAvatars.forEach((entry, pid) => {
          if (!activeRemoteIds.has(pid)) {
            scene.remove(entry.group);
            remoteAvatars.delete(pid);
          }
        });

        const camOffsetX = Math.sin(cameraYaw) * Math.cos(cameraPitch) * cameraDist;
        const camOffsetY = Math.sin(cameraPitch) * cameraDist + 1.4;
        const camOffsetZ = Math.cos(cameraYaw) * Math.cos(cameraPitch) * cameraDist;
        _vec3B.set(camOffsetX, camOffsetY, camOffsetZ);
        camera.position.lerp(_vec3B, 1 - Math.exp(-9 * delta));
        camera.lookAt(0, 1.35, 0);

        if (composer && bloomEnabledRef.current) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }

        if (nowMs - lastOverlayPush > 85) {
          lastOverlayPush = nowMs;
          const w = mount.clientWidth;
          const h = mount.clientHeight;
          const nextTags: FloatingTag[] = [];
          const projectToTag = (
            id: string,
            pos: THREE.Vector3,
            yOffset: number,
            label: string,
            sublabel?: string,
            color?: string,
          ) => {
            _vec3C.set(pos.x, pos.y + yOffset, pos.z).project(camera);
            if (_vec3C.z > 1) return;
            const sx = ((_vec3C.x + 1) / 2) * w;
            const sy = ((-_vec3C.y + 1) / 2) * h;
            if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) return;
            nextTags.push({ id, x: sx, y: sy, label, sublabel, color });
          };

          // Tag Return Portal
          _vec3A.set(0 - caveLocalX, 0, 14.0 - caveLocalZ);
          projectToTag('cave-exit-portal', _vec3A, 2.3, 'Portal Keluar Gua', 'Kembali ke Alam Bebas', '#34d399');

          // Tag Mineral Veins
          let nearestOreLabel: string | null = null;
          let nearestOreDist = 4.2;
          for (const ore of dungeonOreNodes) {
            if (ore.collected) continue;
            const d = Math.hypot(ore.wx - caveLocalX, ore.wz - caveLocalZ);
            if (d < nearestOreDist) {
              nearestOreDist = d;
              nearestOreLabel = RESOURCE_NAMES[ore.type];
            }
            if (d < 16) {
              _vec3A.set(ore.wx - caveLocalX, 0, ore.wz - caveLocalZ);
              projectToTag(ore.id, _vec3A, 1.5, RESOURCE_NAMES[ore.type], 'Klik / Gali Mineral', cSpec.accentColor);
            }
          }

          // Tag Cave Monsters
          for (const mob of dungeonBeasts) {
            if (mob.health <= 0) continue;
            _vec3A.set(mob.wx - caveLocalX, 0, mob.wz - caveLocalZ);
            projectToTag(mob.id, _vec3A, 2.1, mob.name, `HP ${mob.health}/${mob.maxHealth}`, '#fda4af');
          }

          // Tag Dungeon Boss
          if (dungeonBoss && dungeonBoss.health > 0) {
            _vec3A.set(dungeonBoss.wx - caveLocalX, 0, dungeonBoss.wz - caveLocalZ);
            projectToTag(
              dungeonBoss.id,
              _vec3A,
              3.2,
              `👑 ${dungeonBoss.name} (Lv.${dungeonBoss.level})`,
              `HP ${dungeonBoss.health}/${dungeonBoss.maxHealth}`,
              '#fbbf24',
            );
          }

          // Tag Co-op Friends inside same cave
          remotePlayersRef.current.forEach((remote) => {
            if (remote.personalId === currentPlayerId || remote.activeCaveId !== curCaveId) return;
            const entry = remoteAvatars.get(remote.personalId);
            if (!entry || !entry.group.visible) return;
            projectToTag(
              `plr-${remote.personalId}`,
              entry.group.position,
              2.8,
              `${remote.playerName} · Lv.${remote.level || 1}`,
              'Rekan Satu Gua',
              '#38bdf8',
            );
          });

          setProjectedTags(nextTags);

          const nextPopups: Array<{ id: string; x: number; y: number; text: string; color: string; opacity: number }> = [];
          for (let i = popups.length - 1; i >= 0; i -= 1) {
            const p = popups[i];
            const age = (nowMs - p.createdAt) / 1000;
            if (age > 1.35) {
              popups.splice(i, 1);
              continue;
            }
            const prx = p.wx - caveLocalX;
            const prz = p.wz - caveLocalZ;
            const pry = p.baseY + age * 1.4;
            _vec3C.set(prx, pry, prz).project(camera);
            if (_vec3C.z <= 1) {
              nextPopups.push({
                id: p.id,
                x: ((_vec3C.x + 1) / 2) * w,
                y: ((-_vec3C.y + 1) / 2) * h,
                text: p.text,
                color: p.color,
                opacity: Math.max(0, 1 - age / 1.35),
              });
            }
          }
          setProjectedPopups(nextPopups);

          onHudUpdateRef.current?.({
            playerX: Math.round(caveLocalX),
            playerZ: Math.round(caveLocalZ),
            biomeName: cSpec.name,
            zoneSafety: 'danger',
            zoneLabel: `${cSpec.name} (${cSpec.levelRange})`,
            nearestLabel: nearestOreLabel,
            nearestPondName: null,
            nearestPondDist: 999,
            nearCave: true,
            caveDist: 0,
            activeCaveId: curCaveId,
            activeCaveName: cSpec.name,
            nearPortalId: null,
            nearPortalName: null,
            nearExitPortal: Math.hypot(caveLocalX, caveLocalZ - 14.0) < 3.0,
            bossInfo: dungeonBoss
              ? {
                  name: dungeonBoss.name,
                  level: dungeonBoss.level,
                  hp: dungeonBoss.health,
                  maxHp: dungeonBoss.maxHealth,
                }
              : null,
            nearbyNodes: [],
            pondCoords: [],
          });
        }

        if (isSoftwareGl) afterDraw(animate);
        else frameId = window.requestAnimationFrame(animate);
        return;
      }

      // ============================================================
      // ALAM BEBAS (OPEN WORLD) MODE
      // ============================================================
      caveInteriorLight.intensity = 0;

      if (curAutoMode !== prevAutoMode) {
        lastAutoSearchAt = -10;
        if (curAutoMode === 'manual') {
          pendingNode = null;
          pendingPlotId = null;
          pendingAnimal = null;
          pendingPond = null;
          pendingEnterCaveId = null;
          isClickMoving = false;
          moveRing.visible = false;
        } else {
          if (curAutoMode === 'gather') {
            pendingAnimal = null;
            pendingEnterCaveId = null;
            isClickMoving = false;
            moveRing.visible = false;
          } else if (curAutoMode === 'hunt') {
            pendingNode = null;
            pendingEnterCaveId = null;
            isClickMoving = false;
            moveRing.visible = false;
          } else if (curAutoMode === 'mine') {
            pendingNode = null;
            pendingAnimal = null;
            isClickMoving = false;
            moveRing.visible = false;
          } else if (curAutoMode === 'all') {
            pendingEnterCaveId = null;
          }
        }
        prevAutoMode = curAutoMode;
      }

      if (pendingNode && pendingNode.collected) {
        pendingNode = null;
        isClickMoving = false;
        moveRing.visible = false;
      }
      if (pendingAnimal && pendingAnimal.health <= 0) {
        pendingAnimal = null;
        isClickMoving = false;
        moveRing.visible = false;
      }

      if (!hasManualAxis && curAutoMode !== 'manual' && !pendingPlotId && !pendingPond && !pendingEnterCaveId) {
        if (curAutoMode === 'mine') {
          const nearestPortal = findNearestCavePortal(playerWX, playerWZ, wSize);
          if (nearestPortal) {
            pendingEnterCaveId = nearestPortal.portal.id;
            pendingNode = null;
            pendingAnimal = null;
            moveTargetWX = nearestPortal.portal.wx;
            moveTargetWZ = nearestPortal.portal.wz;
            isClickMoving = true;
            moveRing.visible = true;
          }
        } else {
          if (curAutoMode === 'all' && pendingNode) {
            let closeAggro: WildAnimal | null = null;
            let closeAggroDist = 4.5;
            for (const animal of animals) {
              if (animal.health <= 0 || !animal.isAggro) continue;
              const d = wrappedDistance(animal.wx, animal.wz, playerWX, playerWZ, wSize);
              if (d < closeAggroDist) {
                closeAggroDist = d;
                closeAggro = animal;
              }
            }
            if (closeAggro) {
              pendingNode = null;
              pendingAnimal = closeAggro;
              moveTargetWX = closeAggro.wx;
              moveTargetWZ = closeAggro.wz;
              isClickMoving = true;
              moveRing.visible = true;
            }
          }

          if (!pendingNode && !pendingAnimal && (!isClickMoving || elapsed - lastAutoSearchAt >= 0.25)) {
            lastAutoSearchAt = elapsed;
            const nextAuto = selectNextAutoTarget(curAutoMode, playerWX, playerWZ, wSize, resourceNodes, animals);
            if (nextAuto?.kind === 'node') {
              const matchedNode = resourceNodes.find((n) => n.id === nextAuto.id && !n.collected);
              if (matchedNode) {
                pendingNode = matchedNode;
                pendingAnimal = null;
                moveTargetWX = matchedNode.wx;
                moveTargetWZ = matchedNode.wz;
                isClickMoving = true;
                moveRing.visible = true;
              }
            } else if (nextAuto?.kind === 'animal') {
              const matchedAnimal = animals.find((a) => a.id === nextAuto.id && a.health > 0);
              if (matchedAnimal) {
                pendingAnimal = matchedAnimal;
                pendingNode = null;
                moveTargetWX = matchedAnimal.wx;
                moveTargetWZ = matchedAnimal.wz;
                isClickMoving = true;
                moveRing.visible = true;
              }
            }
          }
        }
      }

      if (hasManualAxis) {
        isClickMoving = false;
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        pendingPond = null;
        pendingEnterCaveId = null;
        moveRing.visible = false;
        const len = Math.hypot(moveX, moveZ);
        playerWX = wrapCoord(playerWX + (moveX / len) * moveSpeed * delta, wSize);
        playerWZ = wrapCoord(playerWZ + (moveZ / len) * moveSpeed * delta, wSize);
        playerGroup.rotation.y = Math.atan2(moveX, moveZ);
        playerIsMoving = true;
      } else if (isClickMoving) {
        if (pendingAnimal && pendingAnimal.health > 0) {
          moveTargetWX = pendingAnimal.wx;
          moveTargetWZ = pendingAnimal.wz;
        }
        const dx = wrapDelta(moveTargetWX, playerWX, wSize);
        const dz = wrapDelta(moveTargetWZ, playerWZ, wSize);
        const dist = Math.hypot(dx, dz);
        const weaponMaxRange = isRangedWeapon(ap.equippedWeapon) ? 5.2 : 1.95;
        const arriveRadius =
          pendingAnimal
            ? weaponMaxRange
            : pendingNode || pendingPlotId
              ? 1.85
              : pendingEnterCaveId
                ? 2.2
                : pendingPond
                  ? 1.45
                  : 0.28;

        if (dist > arriveRadius) {
          const step = Math.min(dist, moveSpeed * delta);
          playerWX = wrapCoord(playerWX + (dx / dist) * step, wSize);
          playerWZ = wrapCoord(playerWZ + (dz / dist) * step, wSize);
          playerGroup.rotation.y = Math.atan2(dx, dz);
          playerIsMoving = true;
        } else {
          let keepChasingBeast = false;

          if (pendingEnterCaveId) {
            const targetPortalId = pendingEnterCaveId;
            pendingEnterCaveId = null;
            onEnterCaveRef.current?.(targetPortalId);
          } else if (pendingNode && !pendingNode.collected) {
            pendingNode.collected = true;
            pendingNode.respawnAt = elapsed + 18;
            nodeRespawnMemory.set(pendingNode.id, pendingNode.respawnAt);
            pendingNode.group.visible = false;
            swingTimer = 0.35;
            spawnPopup(pendingNode.wx, pendingNode.wz, `+ ${RESOURCE_NAMES[pendingNode.type]}`, '#34d399');
            onGatherSfxRef.current?.();
            onCollectRef.current(pendingNode.type, { x: pendingNode.wx, z: pendingNode.wz });
            pendingNode = null;
          }
          if (pendingPlotId) {
            swingTimer = 0.3;
            onFarmPlotRef.current(pendingPlotId);
            pendingPlotId = null;
          }
          if (pendingPond) {
            const pondTarget = pendingPond;
            pendingPond = null;
            const faceX = wrapDelta(pondTarget.pond.wx, playerWX, wSize);
            const faceZ = wrapDelta(pondTarget.pond.wz, playerWZ, wSize);
            playerGroup.rotation.y = Math.atan2(faceX, faceZ);
            const activeRod = fishingRodRef.current;
            if (!activeRod) {
              onFishingBlockedRef.current(
                'Kamu belum punya Alat Pancing! Buat Joran Pancing Bambu (2 Kayu + 2 Serat) di tab Tempa & Lab.',
              );
              spawnPopup(playerWX, playerWZ, 'Butuh Joran Pancing!', '#fbbf24');
            } else if (elapsed - lastFishAt < 1.35) {
              spawnPopup(playerWX, playerWZ, 'Tarik umpan...', '#38bdf8');
            } else {
              lastFishAt = elapsed;
              swingTimer = 0.45;
              const fishId = pickStrangeFish(pondTarget.pond, activeRod);
              const fishMeta = FISH_SPECIES.find((f) => f.id === fishId) || FISH_SPECIES[0];
              bobberState = {
                active: true,
                wx: wrapCoord(pondTarget.pond.wx + (Math.random() - 0.5) * pondTarget.pond.radius * 0.7, wSize),
                wz: wrapCoord(pondTarget.pond.wz + (Math.random() - 0.5) * pondTarget.pond.radius * 0.7, wSize),
                y: pondTarget.waterY + 0.06,
                until: elapsed + 1.15,
              };
              spawnPopup(pondTarget.pond.wx, pondTarget.pond.wz, `+ ${fishMeta.name}`, '#38bdf8');
              onCatchFishRef.current(fishId, pondTarget.pond.name);
            }
          }
          if (pendingAnimal && pendingAnimal.health > 0) {
            const isAutoHunting = curAutoMode === 'hunt' || curAutoMode === 'all';
            const swingCooldown = isAutoHunting ? 0.55 : 0.35;
            playerGroup.rotation.y = Math.atan2(dx, dz);

            if (elapsed - lastMeleeSwingAt >= swingCooldown) {
              lastMeleeSwingAt = elapsed;
              swingTimer = 0.35;
              const baseDmg = weaponDamageRef.current;
              const isCrit = Math.random() < 0.22;
              const dmg = isCrit ? Math.round(baseDmg * 1.45) : baseDmg;
              pendingAnimal.health -= dmg;
              spawnPopup(pendingAnimal.wx, pendingAnimal.wz, isCrit ? `-${dmg}!` : `-${dmg}`, isCrit ? '#fbbf24' : '#f87171');
              onMeleeHitRef.current?.(isCrit);
              if (pendingAnimal.health <= 0) {
                pendingAnimal.group.visible = false;
                pendingAnimal.respawnAt = elapsed + 22;
                pendingAnimal.isAggro = false;
                spawnPopup(pendingAnimal.wx, pendingAnimal.wz, 'Buruan Didapat!', '#fbbf24');
                onBeastSoundRef.current?.(pendingAnimal.type, 'defeat');
                onDefeatRef.current(pendingAnimal.type);
                pendingAnimal = null;
              } else {
                onBeastSoundRef.current?.(pendingAnimal.type, 'hurt');
                const pushX = wrapDelta(pendingAnimal.wx, playerWX, wSize);
                const pushZ = wrapDelta(pendingAnimal.wz, playerWZ, wSize);
                const pLen = Math.max(0.01, Math.hypot(pushX, pushZ));
                const nextBeastX = wrapCoord(pendingAnimal.wx + (pushX / pLen) * 0.55, wSize);
                const nextBeastZ = wrapCoord(pendingAnimal.wz + (pushZ / pLen) * 0.55, wSize);
                if (wrappedDistance(nextBeastX, nextBeastZ, 0, 0, wSize) >= SAFE_BEAST_EXCLUSION_RADIUS) {
                  pendingAnimal.wx = nextBeastX;
                  pendingAnimal.wz = nextBeastZ;
                }
                if (isAutoHunting) {
                  keepChasingBeast = true;
                } else {
                  pendingAnimal = null;
                }
              }
            } else if (isAutoHunting) {
              keepChasingBeast = true;
            }
          }

          if (!keepChasingBeast) {
            isClickMoving = false;
            moveRing.visible = false;
          } else {
            isClickMoving = true;
            moveRing.visible = true;
          }
        }
      }

      // Weapon Auto-Attack in Alam Bebas when steering/approaching wild beasts!
      const hasArmedOutdoorWeapon = Boolean(ap.equippedWeapon && ap.equippedWeapon !== 'tangan-kosong');
      const outdoorStrikeRange = hasArmedOutdoorWeapon
        ? (isRangedWeapon(ap.equippedWeapon) ? 5.6 : 2.9)
        : 2.05;
      if (
        (hasArmedOutdoorWeapon || hasManualAxis) &&
        (playerIsMoving || hasManualAxis) &&
        elapsed - lastMeleeSwingAt >= (hasArmedOutdoorWeapon ? 0.66 : 0.9)
      ) {
        const faceX = Math.sin(playerGroup.rotation.y);
        const faceZ = Math.cos(playerGroup.rotation.y);
        for (const animal of animals) {
          if (animal.health <= 0) continue;
          const ax = wrapDelta(animal.wx, playerWX, wSize);
          const az = wrapDelta(animal.wz, playerWZ, wSize);
          const ad = Math.hypot(ax, az);
          const dot = ad > 0.01 ? (ax * faceX + az * faceZ) / ad : 1;
          if (ad <= outdoorStrikeRange && (dot >= 0.12 || ad <= 2.15)) {
            lastMeleeSwingAt = elapsed;
            swingTimer = 0.35;
            playerGroup.rotation.y = Math.atan2(ax, az);
            const baseDmg = weaponDamageRef.current;
            const isCrit = Math.random() < 0.22;
            const dmg = isCrit ? Math.round(baseDmg * 1.45) : baseDmg;
            animal.health -= dmg;
            spawnPopup(animal.wx, animal.wz, isCrit ? `-${dmg}!` : `-${dmg}`, isCrit ? '#fbbf24' : '#f87171');
            onMeleeHitRef.current?.(isCrit);
            if (animal.health <= 0) {
              animal.group.visible = false;
              animal.respawnAt = elapsed + 22;
              animal.isAggro = false;
              spawnPopup(animal.wx, animal.wz, 'Buruan Didapat!', '#fbbf24');
              onBeastSoundRef.current?.(animal.type, 'defeat');
              onDefeatRef.current(animal.type);
            } else {
              onBeastSoundRef.current?.(animal.type, 'hurt');
            }
            break;
          }
        }
      }

      // Position player avatar at local center (0, groundY, 0)
      const playerGroundY = groundHeightAt(playerWX, playerWZ, wSize);
      playerGroup.position.set(0, playerGroundY, 0);

      playerLight.position.set(0, playerGroundY + 2.4, 0);
      if (ap.torchLit) {
        playerLight.intensity = 3.8 + Math.sin(elapsed * 14) * 0.45;
        playerLight.distance = 26;
        playerLight.color.setHex(0xff9f45);
      } else if (isNight) {
        playerLight.intensity = 1.15;
        playerLight.distance = 11;
        playerLight.color.setHex(0x88b4cc);
      } else {
        playerLight.intensity = 0;
      }

      // Slide curved terrain smoothly under the player (re-sample every 2.0m step)
      const snapX = Math.floor(playerWX / 2) * 2;
      const snapZ = Math.floor(playerWZ / 2) * 2;
      if (snapX !== lastSnapX || snapZ !== lastSnapZ || wSize !== lastTerrainWorldSize) {
        lastSnapX = snapX;
        lastSnapZ = snapZ;
        lastTerrainWorldSize = wSize;
        updateTerrainGeometry(snapX, snapZ, wSize);
      }
      terrainMesh.position.set(snapX - playerWX, 0, snapZ - playerWZ);

      // Update continuous endless river & bridge
      const baseRiverX = Math.floor(playerWX / 5) * 5;
      for (let i = 0; i < RIVER_SEG_COUNT; i += 1) {
        const k = i - RIVER_SEG_COUNT / 2;
        const wx = wrapCoord(baseRiverX + k * 5, wSize);
        const wz = riverCenterZ(wx, wSize);
        const nextWX = wrapCoord(wx + 5, wSize);
        const nextWZ = riverCenterZ(nextWX, wSize);
        const dzMid = wrapDelta(nextWZ, wz, wSize);
        const rx = wrapDelta(wx + 2.5, playerWX, wSize);
        const rz = wrapDelta(wz + dzMid * 0.5, playerWZ, wSize);
        const seg = riverPool[i];
        if (Math.hypot(rx, rz) > HORIZON_VISIBLE_RADIUS) {
          seg.visible = false;
        } else {
          seg.visible = true;
          seg.rotation.z = -Math.atan2(dzMid, 5);
          seg.position.set(rx, -0.38 - earthCurvatureDrop(rx, rz, wSize), rz);
        }
      }

      const bridgeWX = 0;
      const bridgeWZ = riverCenterZ(0, wSize);
      const brX = wrapDelta(bridgeWX, playerWX, wSize);
      const brZ = wrapDelta(bridgeWZ, playerWZ, wSize);
      if (Math.hypot(brX, brZ) < HORIZON_VISIBLE_RADIUS) {
        bridgeGroup.visible = true;
        bridgeGroup.position.set(brX, -earthCurvatureDrop(brX, brZ, wSize), brZ);
      } else {
        bridgeGroup.visible = false;
      }

      if (eraRef.current !== builtVillageEra) {
        builtVillageEra = eraRef.current;
        disposeGroupChildren(villageLandmarkHost);
        villageLandmarkHost.add(createVillageLandmark(builtVillageEra));
        villageHearthLight.color.setHex(hearthColorForEra(builtVillageEra));
      }

      const ringX = wrapDelta(0, playerWX, wSize);
      const ringZ = wrapDelta(0, playerWZ, wSize);
      if (Math.hypot(ringX, ringZ) < HORIZON_VISIBLE_RADIUS) {
        const originGroundY = groundHeightAt(0, 0, wSize);
        const drop0 = earthCurvatureDrop(ringX, ringZ, wSize);
        plazaRing.visible = true;
        plazaRing.position.set(ringX, originGroundY + 0.03 - drop0, ringZ);
        villageLandmarkHost.visible = true;
        villageLandmarkHost.position.set(ringX, originGroundY - drop0, ringZ);
        villageHearthLight.intensity = 2.2 + Math.sin(elapsed * 9) * 0.35;
        villageHearthLight.position.set(ringX - 4.2, originGroundY + 1.35 - drop0, ringZ - 2.4);
      } else {
        plazaRing.visible = false;
        villageLandmarkHost.visible = false;
        villageHearthLight.intensity = 0;
      }

      // Position all 5 Cave Portals & flickering portal lantern
      let closestVisiblePortalDist = Infinity;
      let closestVisiblePortalPos: { rx: number; ry: number; rz: number; hex: number } | null = null;
      for (const entry of portalEntries) {
        const rx = wrapDelta(entry.portal.wx, playerWX, wSize);
        const rz = wrapDelta(entry.portal.wz, playerWZ, wSize);
        const d = Math.hypot(rx, rz);
        if (d < HORIZON_VISIBLE_RADIUS) {
          const py = groundHeightAt(entry.portal.wx, entry.portal.wz, wSize);
          const pDrop = earthCurvatureDrop(rx, rz, wSize);
          entry.mesh.visible = true;
          entry.mesh.position.set(rx, py - pDrop, rz);
          if (entry.mesh.userData.portalRing) {
            (entry.mesh.userData.portalRing as THREE.Mesh).rotation.z = elapsed * 1.2;
          }
          if (d < closestVisiblePortalDist) {
            closestVisiblePortalDist = d;
            closestVisiblePortalPos = {
              rx,
              ry: py - pDrop,
              rz,
              hex: Number.parseInt(entry.portal.accentColor.replace('#', ''), 16) || 0x38bdf8,
            };
          }
        } else {
          entry.mesh.visible = false;
        }
      }
      if (closestVisiblePortalPos && closestVisiblePortalDist < 28) {
        caveLanternLight.color.setHex(closestVisiblePortalPos.hex);
        caveLanternLight.intensity = 2.1 + Math.sin(elapsed * 7.5) * 0.35;
        caveLanternLight.position.set(
          closestVisiblePortalPos.rx,
          closestVisiblePortalPos.ry + 2.6,
          closestVisiblePortalPos.rz + 2.2,
        );
      } else {
        caveLanternLight.intensity = 0;
      }

      // Position Scenic Ponds, animated gemericik water ripples & Swimming Strange Fish
      for (const entry of pondEntries) {
        const rx = wrapDelta(entry.pond.wx, playerWX, wSize);
        const rz = wrapDelta(entry.pond.wz, playerWZ, wSize);
        const vis = Math.hypot(rx, rz) < HORIZON_VISIBLE_RADIUS;
        entry.waterMesh.visible = vis;
        entry.rippleRing.visible = vis;
        entry.decorGroup.visible = vis;
        if (!vis) {
          for (const f of entry.fishes) f.mesh.visible = false;
          continue;
        }
        const drop = earthCurvatureDrop(rx, rz, wSize);
        const surfaceY = entry.waterY - drop;
        entry.waterMesh.position.set(rx, surfaceY + Math.sin(elapsed * 1.4 + entry.pond.wx) * 0.015, rz);
        entry.decorGroup.position.set(rx, surfaceY, rz);
        const ripplePhase = (elapsed * 0.42 + entry.pond.wx * 0.17) % 1;
        entry.rippleRing.position.set(rx, surfaceY + 0.02, rz);
        entry.rippleRing.scale.setScalar(0.75 + ripplePhase * 1.85);
        (entry.rippleRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - ripplePhase) * 0.42);

        for (let fi = 0; fi < entry.fishes.length; fi += 1) {
          const fish = entry.fishes[fi];
          fish.mesh.visible = true;
          const a = fish.angle + elapsed * fish.speed;
          const fx = rx + Math.cos(a) * fish.orbitRadius;
          const fz = rz + Math.sin(a) * fish.orbitRadius;
          const fy = surfaceY + fish.depthOffset + Math.sin(elapsed * 2.5 + fi) * 0.04;
          fish.mesh.position.set(fx, fy, fz);
          const heading = a + (fish.speed >= 0 ? Math.PI / 2 : -Math.PI / 2);
          fish.mesh.rotation.y = -heading;
          const tailPivot = fish.mesh.userData.tailPivot as THREE.Group | undefined;
          if (tailPivot) {
            tailPivot.rotation.y = Math.sin(elapsed * 11 + fi * 1.7) * 0.42;
          }
        }
      }

      // Animated Fishing Bobber
      if (bobberState.active && elapsed < bobberState.until) {
        const brx = wrapDelta(bobberState.wx, playerWX, wSize);
        const brz = wrapDelta(bobberState.wz, playerWZ, wSize);
        fishingBobber.visible = true;
        fishingBobber.position.set(
          brx,
          bobberState.y - earthCurvatureDrop(brx, brz, wSize) + Math.sin(elapsed * 10) * 0.06,
          brz,
        );
      } else {
        bobberState.active = false;
        fishingBobber.visible = false;
      }

      // Sky Dome, Parallax Horizon, Biome Atmosphere & Weather Particles
      const curBiomeName = detectBiome(playerWX, playerWZ, wSize, null);
      const nearMineOrCave = closestVisiblePortalDist < 12;
      visualEffects.update({
        delta,
        elapsed,
        playerWX,
        playerWZ,
        playerGroundY,
        biomeName: curBiomeName,
        timePhase: resolvedTimePhase,
        weatherMode: weatherModeRef.current,
        era: eraRef.current,
        torchLit: Boolean(ap.torchLit),
        nearMineOrCave,
        worldSize: wSize,
        hemisphere,
        sun,
        rimLight,
        scene,
        groundHeightAt,
        wrapDelta,
        earthCurvatureDrop,
      });

      // Position trees & wildflowers relative to player with curvature drop + gentle breeze sway
      for (const t of trees) {
        const rx = wrapDelta(t.wx, playerWX, wSize);
        const rz = wrapDelta(t.wz, playerWZ, wSize);
        if (Math.hypot(rx, rz) > HORIZON_VISIBLE_RADIUS) {
          t.group.visible = false;
        } else {
          t.group.visible = true;
          t.group.position.set(rx, t.baseY - 0.05 - earthCurvatureDrop(rx, rz, wSize), rz);
          const canopyPivot = t.group.userData.canopyPivot as THREE.Group | undefined;
          if (canopyPivot) {
            const phase = Number(t.group.userData.swayPhase || 0);
            canopyPivot.rotation.z = Math.sin(elapsed * 1.35 + phase) * 0.032;
            canopyPivot.rotation.x = Math.cos(elapsed * 1.05 + phase) * 0.022;
          }
        }
      }
      for (const fl of wildflowers) {
        const rx = wrapDelta(fl.wx, playerWX, wSize);
        const rz = wrapDelta(fl.wz, playerWZ, wSize);
        if (Math.hypot(rx, rz) > 64) {
          fl.group.visible = false;
        } else {
          fl.group.visible = true;
          fl.group.position.set(rx, fl.baseY - earthCurvatureDrop(rx, rz, wSize), rz);
        }
      }

      // Position instanced wild grass tufts
      let grassIdx = 0;
      for (let i = 0; i < grassSpecs.length; i += 1) {
        const g = grassSpecs[i];
        const rx = wrapDelta(g.wx, playerWX, wSize);
        const rz = wrapDelta(g.wz, playerWZ, wSize);
        if (Math.hypot(rx, rz) > 74) continue;
        _dummy.position.set(rx, g.baseY - earthCurvatureDrop(rx, rz, wSize), rz);
        _dummy.rotation.set(g.rotX, g.rotY, g.rotZ);
        _dummy.scale.setScalar(g.scale);
        _dummy.updateMatrix();
        grassInstances.setMatrixAt(grassIdx, _dummy.matrix);
        _colorA.setHex(g.colorHex);
        grassInstances.setColorAt(grassIdx, _colorA);
        grassIdx += 1;
      }
      grassInstances.count = grassIdx;
      grassInstances.instanceMatrix.needsUpdate = true;
      if (grassInstances.instanceColor) grassInstances.instanceColor.needsUpdate = true;

      // Position instanced boulders
      let boulderIdx = 0;
      for (let i = 0; i < boulderSpecs.length; i += 1) {
        const b = boulderSpecs[i];
        const rx = wrapDelta(b.wx, playerWX, wSize);
        const rz = wrapDelta(b.wz, playerWZ, wSize);
        if (Math.hypot(rx, rz) > HORIZON_VISIBLE_RADIUS) continue;
        _dummy.position.set(rx, b.baseY + 0.35 - earthCurvatureDrop(rx, rz, wSize), rz);
        _dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
        _dummy.scale.set(b.sx, b.sy, b.sz);
        _dummy.updateMatrix();
        boulderInstances.setMatrixAt(boulderIdx, _dummy.matrix);
        boulderIdx += 1;
      }
      boulderInstances.count = boulderIdx;
      boulderInstances.instanceMatrix.needsUpdate = true;

      // Move ring indicator
      if (moveRing.visible) {
        const mrX = wrapDelta(moveTargetWX, playerWX, wSize);
        const mrZ = wrapDelta(moveTargetWZ, playerWZ, wSize);
        const mrY = groundHeightAt(moveTargetWX, moveTargetWZ, wSize) + 0.08 - earthCurvatureDrop(mrX, mrZ, wSize);
        moveRing.position.set(mrX, mrY, mrZ);
        moveRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.12);
      }

      // Animate walking & tool swing
      const u = playerGroup.userData;
      if (playerIsMoving) {
        const walk = Math.sin(elapsed * 11);
        if (u.legLeft) u.legLeft.rotation.x = walk * 0.52;
        if (u.legRight) u.legRight.rotation.x = -walk * 0.52;
        if (u.armLeft) u.armLeft.rotation.x = ap.torchLit ? -0.45 : -walk * 0.35;
        if (u.armRight && swingTimer <= 0) u.armRight.rotation.x = walk * 0.35;
        if (elapsed - lastMoveSent > 0.14) {
          onMoveRef.current(playerWX, playerWZ);
          lastMoveSent = elapsed;
        }
      } else {
        if (u.legLeft) u.legLeft.rotation.x *= 0.8;
        if (u.legRight) u.legRight.rotation.x *= 0.8;
        if (u.armLeft) u.armLeft.rotation.x = ap.torchLit ? -0.45 : u.armLeft.rotation.x * 0.8;
        if (u.armRight && swingTimer <= 0) u.armRight.rotation.x *= 0.8;
      }

      if (swingTimer > 0) {
        swingTimer -= delta;
        if (u.armRight) {
          u.armRight.rotation.x = -Math.sin((swingTimer / 0.35) * Math.PI) * 1.45;
        }
      }

      // Respawn & position open-world gatherable resource nodes
      for (const node of resourceNodes) {
        if (node.collected && node.respawnAt && elapsed >= node.respawnAt) {
          node.collected = false;
          node.respawnAt = 0;
          nodeRespawnMemory.delete(node.id);
        }
        if (node.collected) {
          node.group.visible = false;
          continue;
        }
        const rx = wrapDelta(node.wx, playerWX, wSize);
        const rz = wrapDelta(node.wz, playerWZ, wSize);
        if (Math.hypot(rx, rz) > HORIZON_VISIBLE_RADIUS) {
          node.group.visible = false;
        } else {
          node.group.visible = true;
          node.group.position.set(rx, node.baseY - earthCurvatureDrop(rx, rz, wSize), rz);
        }
      }

      // Farm plots
      farmPlotMeshes.forEach((entry) => {
        const plot = farmPlotsRef.current.find((item) => item.id === entry.mesh.userData.plotId);
        const rx = wrapDelta(entry.wx, playerWX, wSize);
        const rz = wrapDelta(entry.wz, playerWZ, wSize);
        const vis = Math.hypot(rx, rz) < HORIZON_VISIBLE_RADIUS;
        entry.mesh.visible = vis;
        const baseY = groundHeightAt(entry.wx, entry.wz, wSize) - earthCurvatureDrop(rx, rz, wSize);
        entry.mesh.position.set(rx, baseY + 0.06, rz);
        const mat = entry.mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(
          plot?.stage === 'ready'
            ? 0x6f9e3d
            : plot?.stage === 'watered'
              ? 0x425638
              : plot?.stage === 'planted'
                ? 0x5c462b
                : 0x67462b,
        );
        entry.stalks.forEach((stalk, idx) => {
          stalk.visible = vis && Boolean(plot && plot.stage !== 'empty');
          if (stalk.visible) {
            stalk.position.set(rx + ((idx % 3) - 1) * 0.42, baseY + 0.42, rz + (idx < 3 ? -0.35 : 0.35));
            stalk.scale.setScalar(plot?.stage === 'ready' ? 1.35 : plot?.stage === 'watered' ? 0.9 : 0.48);
            stalk.rotation.z = Math.sin(elapsed * 2 + idx) * 0.06;
          }
        });
      });

      // Mountain Beasts AI (strictly barred from entering Peaceful Village around (0,0)!)
      const playerSafe = isPeacefulVillageZone(playerWX, playerWZ, wSize);
      for (const animal of animals) {
        if (animal.health <= 0) {
          if (animal.respawnAt && elapsed >= animal.respawnAt) {
            animal.health = animal.maxHealth;
            animal.respawnAt = 0;
            animal.wx = animal.homeWX;
            animal.wz = animal.homeWZ;
          }
          animal.group.visible = false;
          continue;
        }
        const dxPlayer = wrapDelta(playerWX, animal.wx, wSize);
        const dzPlayer = wrapDelta(playerWZ, animal.wz, wSize);
        const dPlayer = Math.hypot(dxPlayer, dzPlayer);
        const distFromHome = wrappedDistance(animal.wx, animal.wz, animal.homeWX, animal.homeWZ, wSize);

        if (!playerSafe && dPlayer < 8.5 && distFromHome < 18) {
          if (!animal.isAggro) {
            animal.isAggro = true;
            if (elapsed - animal.lastSoundAt > 5.5) {
              animal.lastSoundAt = elapsed;
              onBeastSoundRef.current?.(animal.type, 'aggro');
            }
          }
          if (dPlayer > 1.55) {
            const speed = delta * animal.moveSpeed;
            const candX = wrapCoord(animal.wx + (dxPlayer / dPlayer) * speed, wSize);
            const candZ = wrapCoord(animal.wz + (dzPlayer / dPlayer) * speed, wSize);
            if (wrappedDistance(candX, candZ, 0, 0, wSize) >= SAFE_BEAST_EXCLUSION_RADIUS) {
              animal.wx = candX;
              animal.wz = candZ;
              animal.group.rotation.y = Math.atan2(dxPlayer, dzPlayer) - Math.PI / 2;
              animal.group.userData.legs.forEach((leg: THREE.Mesh, idx: number) => {
                leg.rotation.x = Math.sin(elapsed * 8 + idx * Math.PI) * 0.45;
              });
            }
          } else if (elapsed - animal.lastAttackAt > 1.45) {
            animal.lastAttackAt = elapsed;
            const dmg = Math.max(4, Math.round(animal.attackDamage - armorDefenseRef.current * 0.25));
            spawnPopup(playerWX, playerWZ, `-${dmg} HP`, '#ef4444');
            onBeastSoundRef.current?.(animal.type, 'attack');
            onDamageRef.current(dmg);
          }
        } else {
          if (playerSafe || dPlayer > 11.5) animal.isAggro = false;
          const dxHome = wrapDelta(animal.homeWX, animal.wx, wSize);
          const dzHome = wrapDelta(animal.homeWZ, animal.wz, wSize);
          const dHome = Math.hypot(dxHome, dzHome);
          if (dHome > 0.6) {
            const speed = delta * 0.75;
            animal.wx = wrapCoord(animal.wx + (dxHome / dHome) * speed, wSize);
            animal.wz = wrapCoord(animal.wz + (dzHome / dHome) * speed, wSize);
            animal.group.rotation.y = Math.atan2(dxHome, dzHome) - Math.PI / 2;
          }
          animal.group.userData.legs.forEach((leg: THREE.Mesh) => { leg.rotation.x *= 0.85; });
        }

        const rx = wrapDelta(animal.wx, playerWX, wSize);
        const rz = wrapDelta(animal.wz, playerWZ, wSize);
        if (Math.hypot(rx, rz) > HORIZON_VISIBLE_RADIUS) {
          animal.group.visible = false;
        } else {
          animal.group.visible = true;
          animal.group.position.set(
            rx,
            groundHeightAt(animal.wx, animal.wz, wSize) - earthCurvatureDrop(rx, rz, wSize),
            rz,
          );
        }
      }

      // Local & remote player houses
      syncHouse(currentPlayerId, currentPlayerName, localHomeTierRef.current, localHomePosRef.current, wSize);

      // Remote Multiplayer Players (wrap-smooth interpolation outdoors)
      const activeRemoteIds = new Set<string>();
      remotePlayersRef.current.forEach((remote) => {
        if (remote.personalId === currentPlayerId) return;
        activeRemoteIds.add(remote.personalId);

        const rKey = `${remote.era || 'kegelapan'}|${remote.equippedWeapon || ''}|${remote.equippedArmor || ''}|${remote.equippedAccessory || 'tanpa-asesoris'}|${remote.equippedTool || ''}|${remote.activeVehicle || ''}|${Boolean(remote.torchLit)}`;
        let entry = remoteAvatars.get(remote.personalId);
        if (!entry || entry.key !== rKey) {
          const initWX = entry ? entry.wx : wrapCoord(remote.x, wSize);
          const initWZ = entry ? entry.wz : wrapCoord(remote.y, wSize);
          if (entry) scene.remove(entry.group);
          const group = createPlayerAvatar({
            era: remote.era || 'kegelapan',
            equippedWeapon: remote.equippedWeapon || 'tangan-kosong',
            equippedArmor: remote.equippedArmor || 'kain-lusuh',
            equippedAccessory: remote.equippedAccessory || 'tanpa-asesoris',
            equippedTool: remote.equippedTool || 'tangan',
            activeVehicle: remote.activeVehicle || null,
            torchLit: Boolean(remote.torchLit),
          });
          scene.add(group);
          entry = { group, key: rKey, wx: initWX, wz: initWZ };
          remoteAvatars.set(remote.personalId, entry);
        }

        if (remote.activeCaveId) {
          entry.group.visible = false;
        } else {
          const dx = wrapDelta(remote.x, entry.wx, wSize);
          const dz = wrapDelta(remote.y, entry.wz, wSize);
          const dist = Math.hypot(dx, dz);
          const alpha = 1 - Math.exp(-8 * delta);
          entry.wx = wrapCoord(entry.wx + dx * alpha, wSize);
          entry.wz = wrapCoord(entry.wz + dz * alpha, wSize);

          if (dist > 0.08) {
            entry.group.rotation.y = Math.atan2(dx, dz);
            entry.group.userData.legLeft.rotation.x = Math.sin(elapsed * 9) * 0.48;
            entry.group.userData.legRight.rotation.x = -Math.sin(elapsed * 9) * 0.48;
          } else {
            entry.group.userData.legLeft.rotation.x *= 0.8;
            entry.group.userData.legRight.rotation.x *= 0.8;
          }

          const rx = wrapDelta(entry.wx, playerWX, wSize);
          const rz = wrapDelta(entry.wz, playerWZ, wSize);
          if (Math.hypot(rx, rz) > HORIZON_VISIBLE_RADIUS) {
            entry.group.visible = false;
          } else {
            entry.group.visible = true;
            entry.group.position.set(
              rx,
              groundHeightAt(entry.wx, entry.wz, wSize) - earthCurvatureDrop(rx, rz, wSize),
              rz,
            );
          }
        }

        syncHouse(
          remote.personalId,
          remote.playerName,
          remote.homeTier || 0,
          remote.homePos || null,
          wSize,
        );
      });

      remoteAvatars.forEach((entry, pid) => {
        if (!activeRemoteIds.has(pid)) {
          scene.remove(entry.group);
          remoteAvatars.delete(pid);
          const h = houseMeshes.get(pid);
          if (h) {
            scene.remove(h.group);
            houseMeshes.delete(pid);
          }
        }
      });

      // Position all active houses relative to player with curvature drop
      houseMeshes.forEach((house) => {
        const rx = wrapDelta(house.wx, playerWX, wSize);
        const rz = wrapDelta(house.wz, playerWZ, wSize);
        if (Math.hypot(rx, rz) > HORIZON_VISIBLE_RADIUS) {
          house.group.visible = false;
        } else {
          house.group.visible = true;
          house.group.position.set(
            rx,
            groundHeightAt(house.wx, house.wz, wSize) - earthCurvatureDrop(rx, rz, wSize),
            rz,
          );
        }
      });

      // Smooth exponential camera follow around centered player
      const camOffsetX = Math.sin(cameraYaw) * Math.cos(cameraPitch) * cameraDist;
      const camOffsetY = Math.sin(cameraPitch) * cameraDist + 1.4;
      const camOffsetZ = Math.cos(cameraYaw) * Math.cos(cameraPitch) * cameraDist;
      _vec3B.set(camOffsetX, playerGroundY + camOffsetY, camOffsetZ);
      const dampAlpha = 1 - Math.exp(-9 * delta);
      camera.position.lerp(_vec3B, dampAlpha);
      camera.lookAt(0, playerGroundY + 1.35, 0);

      if (composer && bloomEnabledRef.current) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      // Update projected HTML tags & HUD snapshot at ~12fps
      if (nowMs - lastOverlayPush > 85) {
        lastOverlayPush = nowMs;
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        const nextTags: FloatingTag[] = [];

        const projectToTag = (
          id: string,
          pos: THREE.Vector3,
          yOffset: number,
          label: string,
          sublabel?: string,
          color?: string,
        ) => {
          _vec3C.set(pos.x, pos.y + yOffset, pos.z).project(camera);
          if (_vec3C.z > 1) return;
          const sx = ((_vec3C.x + 1) / 2) * w;
          const sy = ((-_vec3C.y + 1) / 2) * h;
          if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) return;
          nextTags.push({ id, x: sx, y: sy, label, sublabel, color });
        };

        remotePlayersRef.current.forEach((remote) => {
          if (remote.personalId === currentPlayerId || remote.activeCaveId) return;
          const entry = remoteAvatars.get(remote.personalId);
          if (!entry || !entry.group.visible) return;
          const rEra = (remote.era as TechEra) || 'kegelapan';
          projectToTag(
            `plr-${remote.personalId}`,
            entry.group.position,
            2.95,
            `${remote.playerName} · Lv.${remote.level || 1}`,
            ERA_LABELS[rEra] || 'Era Kegelapan',
            ERA_COLORS[rEra] || '#94a3b8',
          );
        });

        houseMeshes.forEach((house, ownerId) => {
          if (house.group.visible && Math.hypot(house.group.position.x, house.group.position.z) < 28) {
            projectToTag(
              `house-${ownerId}`,
              house.group.position,
              3.9,
              `Rumah ${house.ownerName}`,
              `Tingkat ${house.tier}`,
              '#e2e8f0',
            );
          }
        });

        for (const animal of animals) {
          if (animal.health > 0 && animal.group.visible && Math.hypot(animal.group.position.x, animal.group.position.z) < 22) {
            projectToTag(
              `beast-${animal.id}`,
              animal.group.position,
              2.2,
              animal.name,
              `Hewan Buas · HP ${animal.health}/${animal.maxHealth}`,
              '#fda4af',
            );
          }
        }

        for (const entry of pondEntries) {
          if (entry.waterMesh.visible && Math.hypot(entry.waterMesh.position.x, entry.waterMesh.position.z) < 24) {
            projectToTag(
              `pond-${entry.pond.id}`,
              entry.waterMesh.position,
              1.6,
              entry.pond.name,
              'Klik kolam untuk memancing ikan aneh',
              '#38bdf8',
            );
          }
        }

        for (const entry of portalEntries) {
          if (entry.mesh.visible && Math.hypot(entry.mesh.position.x, entry.mesh.position.z) < 34) {
            projectToTag(
              `portal-${entry.portal.id}`,
              entry.mesh.position,
              4.1,
              entry.portal.name,
              `${entry.portal.levelLabel} · Klik Portal untuk Masuk`,
              entry.portal.accentColor,
            );
          }
        }

        let nearestLabel: string | null = null;
        let nearestDist = 5.5;
        const nearbyNodes: Array<{ x: number; z: number; type: ResourceType }> = [];
        for (const node of resourceNodes) {
          if (node.collected) continue;
          const d = wrappedDistance(node.wx, node.wz, playerWX, playerWZ, wSize);
          if (d < 36) nearbyNodes.push({ x: node.wx, z: node.wz, type: node.type });
          if (d < nearestDist) {
            nearestDist = d;
            nearestLabel = RESOURCE_NAMES[node.type];
          }
        }

        const zone = getZoneSafety(playerWX, playerWZ, wSize);
        const closestPond = findNearestPond(playerWX, playerWZ, wSize);
        const nearestPortalInfo = findNearestCavePortal(playerWX, playerWZ, wSize);
        const nearPortal = isNearCavePortal(playerWX, playerWZ, wSize, 2.5);
        const pondCoords = pondEntries.map((e) => ({
          id: e.pond.id,
          x: e.pond.wx,
          z: e.pond.wz,
          name: e.pond.name,
        }));

        setProjectedTags(nextTags);

        const nextPopups: Array<{ id: string; x: number; y: number; text: string; color: string; opacity: number }> = [];
        for (let i = popups.length - 1; i >= 0; i -= 1) {
          const p = popups[i];
          const age = (nowMs - p.createdAt) / 1000;
          if (age > 1.35) {
            popups.splice(i, 1);
            continue;
          }
          const prx = wrapDelta(p.wx, playerWX, wSize);
          const prz = wrapDelta(p.wz, playerWZ, wSize);
          const pry = p.baseY - earthCurvatureDrop(prx, prz, wSize) + age * 1.4;
          _vec3C.set(prx, pry, prz).project(camera);
          if (_vec3C.z <= 1) {
            nextPopups.push({
              id: p.id,
              x: ((_vec3C.x + 1) / 2) * w,
              y: ((-_vec3C.y + 1) / 2) * h,
              text: p.text,
              color: p.color,
              opacity: Math.max(0, 1 - age / 1.35),
            });
          }
        }
        setProjectedPopups(nextPopups);

        onHudUpdateRef.current?.({
          playerX: Math.round(playerWX),
          playerZ: Math.round(playerWZ),
          biomeName: curBiomeName,
          zoneSafety: zone.level,
          zoneLabel: zone.label,
          nearestLabel,
          nearestPondName: closestPond.pond ? closestPond.pond.name : null,
          nearestPondDist: Math.round(closestPond.distance),
          nearCave: Boolean(nearPortal),
          caveDist: Math.round(nearestPortalInfo.distance),
          activeCaveId: null,
          activeCaveName: null,
          nearPortalId: nearPortal ? nearPortal.id : null,
          nearPortalName: nearPortal ? `${nearPortal.name} (${nearPortal.levelLabel})` : null,
          nearExitPortal: false,
          bossInfo: null,
          nearbyNodes,
          pondCoords,
        });
      }

      if (isSoftwareGl) afterDraw(animate);
      else frameId = window.requestAnimationFrame(animate);
    };
    animate();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      renderer.domElement.removeEventListener('contextmenu', handleContextMenu);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      visualEffects.dispose();
      composer?.dispose();
      renderer.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) object.material.forEach((m) => m.dispose());
          else object.material.dispose();
        }
      });
      grassTexture.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, [currentPlayerId, currentPlayerName]);

  return (
    <div className="world-viewport">
      <div className="world-canvas-mount" ref={mountRef} />
      {contextLost && (
        <div className="webgl-fallback">
          <span>Memulihkan tampilan 3D dunia Bumi Nusantara...</span>
        </div>
      )}

      <div className="world-tags-layer" aria-hidden="true">
        {projectedTags.map((tag) => (
          <div
            key={tag.id}
            className="world-tag"
            style={{ transform: `translate(${tag.x}px, ${tag.y}px) translate(-50%, -100%)` }}
          >
            <strong>{tag.label}</strong>
            {tag.sublabel && <span style={{ color: tag.color }}>{tag.sublabel}</span>}
          </div>
        ))}
        {projectedPopups.map((p) => (
          <div
            key={p.id}
            className="world-popup"
            style={{
              transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`,
              color: p.color,
              opacity: p.opacity,
            }}
          >
            {p.text}
          </div>
        ))}
      </div>
    </div>
  );
});
