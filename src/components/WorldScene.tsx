import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createBroadleafTree,
  createGrassTexture,
  createPalmTree,
  createPineTree,
  createPlayerAvatar,
  createPlayerHouse,
  createResourceNodeModel,
  createWildAnimal,
  groundHeightAt,
  isInRiver,
  RESOURCE_NAMES,
  riverCenterZ,
  type AvatarAppearance,
  type ResourceType,
} from './worldModels';
import { ERA_COLORS, ERA_LABELS, type TechEra } from '../gameData';

export type { ResourceType } from './worldModels';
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
  equippedTool?: string;
  activeVehicle?: string | null;
  homeTier?: number;
  homePos?: { x: number; z: number } | null;
  torchLit?: boolean;
  resourceScore?: number;
}

export interface FarmPlotState {
  id: string;
  stage: FarmStage;
}

export interface WorldHudSnapshot {
  playerX: number;
  playerZ: number;
  biomeName: string;
  nearestLabel: string | null;
  nearbyNodes: Array<{ x: number; z: number; type: ResourceType }>;
}

export interface WorldSceneHandle {
  gatherNearest: () => void;
  attackNearest: () => void;
  moveToHome: (homePos: { x: number; z: number }) => void;
}

interface WorldSceneProps {
  currentPlayerId: string;
  currentPlayerName: string;
  currentEra: TechEra;
  hasFireTech: boolean;
  localAppearance: AvatarAppearance;
  localHomeTier: number;
  localHomePos: { x: number; z: number } | null;
  speedMultiplier: number;
  remotePlayers: WorldPlayer[];
  farmPlots: FarmPlotState[];
  weaponDamage: number;
  armorDefense: number;
  timeMode: 'auto' | 'day' | 'dusk' | 'night';
  onCollect: (type: ResourceType, worldPos: { x: number; z: number }) => void;
  onMove: (x: number, y: number) => void;
  onFarmPlot: (plotId: string) => void;
  onDamage: (damage: number) => void;
  onDefeat: (type: 'serigala' | 'babi_hutan') => void;
  onSelectRemotePlayer?: (player: WorldPlayer) => void;
  onHudUpdate?: (snapshot: WorldHudSnapshot) => void;
}

interface ResourceNode {
  id: string;
  type: ResourceType;
  position: THREE.Vector3;
  collected: boolean;
  respawnAt: number;
  group: THREE.Group;
}

interface WildAnimal {
  id: string;
  type: 'serigala' | 'babi_hutan';
  group: THREE.Group;
  health: number;
  maxHealth: number;
  respawnAt: number;
  lastAttackAt: number;
  home: THREE.Vector3;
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
  worldPos: THREE.Vector3;
  text: string;
  color: string;
  createdAt: number;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _dummy = new THREE.Object3D();

function detectBiome(x: number, z: number): string {
  const rz = riverCenterZ(x);
  if (Math.abs(z - rz) < 7.5) return 'Tepian Sungai Jernih';
  if (Math.hypot(x, z) < 18) return 'Lembah Pemukiman';
  if (x > 16 && z < -8) return 'Pegunungan Mineral';
  if (x < -14 || z > 24) return 'Hutan Tropis Nusantara';
  return 'Padang Rumput Bumi';
}

export const WorldScene = forwardRef<WorldSceneHandle, WorldSceneProps>(function WorldScene(
  {
    currentPlayerId,
    currentPlayerName,
    currentEra,
    hasFireTech,
    localAppearance,
    localHomeTier,
    localHomePos,
    speedMultiplier,
    remotePlayers,
    farmPlots,
    weaponDamage,
    armorDefense,
    timeMode,
    onCollect,
    onMove,
    onFarmPlot,
    onDamage,
    onDefeat,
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
  const appearanceRef = useRef(localAppearance);
  const localHomeTierRef = useRef(localHomeTier);
  const localHomePosRef = useRef(localHomePos);
  const speedMultiplierRef = useRef(speedMultiplier);
  const remotePlayersRef = useRef(remotePlayers);
  const farmPlotsRef = useRef(farmPlots);
  const weaponDamageRef = useRef(weaponDamage);
  const armorDefenseRef = useRef(armorDefense);
  const timeModeRef = useRef(timeMode);
  const onCollectRef = useRef(onCollect);
  const onMoveRef = useRef(onMove);
  const onFarmPlotRef = useRef(onFarmPlot);
  const onDamageRef = useRef(onDamage);
  const onDefeatRef = useRef(onDefeat);
  const onSelectRemoteRef = useRef(onSelectRemotePlayer);
  const onHudUpdateRef = useRef(onHudUpdate);

  useEffect(() => { eraRef.current = currentEra; }, [currentEra]);
  useEffect(() => { hasFireRef.current = hasFireTech; }, [hasFireTech]);
  useEffect(() => { appearanceRef.current = localAppearance; }, [localAppearance]);
  useEffect(() => { localHomeTierRef.current = localHomeTier; }, [localHomeTier]);
  useEffect(() => { localHomePosRef.current = localHomePos; }, [localHomePos]);
  useEffect(() => { speedMultiplierRef.current = speedMultiplier; }, [speedMultiplier]);
  useEffect(() => { remotePlayersRef.current = remotePlayers; }, [remotePlayers]);
  useEffect(() => { farmPlotsRef.current = farmPlots; }, [farmPlots]);
  useEffect(() => { weaponDamageRef.current = weaponDamage; }, [weaponDamage]);
  useEffect(() => { armorDefenseRef.current = armorDefense; }, [armorDefense]);
  useEffect(() => { timeModeRef.current = timeMode; }, [timeMode]);
  useEffect(() => { onCollectRef.current = onCollect; }, [onCollect]);
  useEffect(() => { onMoveRef.current = onMove; }, [onMove]);
  useEffect(() => { onFarmPlotRef.current = onFarmPlot; }, [onFarmPlot]);
  useEffect(() => { onDamageRef.current = onDamage; }, [onDamage]);
  useEffect(() => { onDefeatRef.current = onDefeat; }, [onDefeat]);
  useEffect(() => { onSelectRemoteRef.current = onSelectRemotePlayer; }, [onSelectRemotePlayer]);
  useEffect(() => { onHudUpdateRef.current = onHudUpdate; }, [onHudUpdate]);

  const actionsRef = useRef<WorldSceneHandle>({
    gatherNearest: () => {},
    attackNearest: () => {},
    moveToHome: () => {},
  });

  useImperativeHandle(ref, () => ({
    gatherNearest: () => actionsRef.current.gatherNearest(),
    attackNearest: () => actionsRef.current.attackNearest(),
    moveToHome: (pos) => actionsRef.current.moveToHome(pos),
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
    scene.background = new THREE.Color(0x060a0e);
    scene.fog = new THREE.FogExp2(0x060a0e, 0.04);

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

    // Mandatory studio environment map for metallic & glass PBR surfaces
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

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

    // Vast Earth Terrain (160x160 with vertex colors & procedural grass texture)
    const grassTexture = createGrassTexture();
    grassTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const terrainGeo = new THREE.PlaneGeometry(164, 164, 110, 110);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);

    for (let i = 0; i < posAttr.count; i += 1) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = groundHeightAt(vx, vz);
      posAttr.setY(i, vy);

      const rz = riverCenterZ(vx);
      const rDist = Math.abs(vz - rz);
      if (rDist < 5.2) {
        // Sandy/clay riverbank
        _colorA.setHex(0xb8a378);
      } else if (vy > 2.8) {
        // Rocky highland granite
        _colorA.setHex(0x6b706b);
      } else if (vy > 1.2) {
        // Forest olive green
        _colorA.setHex(0x47733c);
      } else {
        // Lush meadow green
        _colorA.setHex(0x5b8f48);
      }
      colors[i * 3] = _colorA.r;
      colors[i * 3 + 1] = _colorA.g;
      colors[i * 3 + 2] = _colorA.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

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

    // Winding Clear Earth River + Bridge
    const riverMat = new THREE.MeshPhysicalMaterial({
      color: 0x26758f,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.86,
    });
    const riverSegments: THREE.Mesh[] = [];
    for (let rx = -76; rx <= 76; rx += 6) {
      const rz = riverCenterZ(rx);
      const nextZ = riverCenterZ(rx + 6);
      const angle = Math.atan2(nextZ - rz, 6);
      const waterSeg = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 8.2), riverMat);
      waterSeg.rotation.x = -Math.PI / 2;
      waterSeg.rotation.z = -angle;
      waterSeg.position.set(rx + 3, -0.38, (rz + nextZ) * 0.5);
      waterSeg.receiveShadow = true;
      scene.add(waterSeg);
      riverSegments.push(waterSeg);
    }

    // Wooden & Stone Bridge at x = 0 across river
    const bridgeZ = riverCenterZ(0);
    const bridgeGroup = new THREE.Group();
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x6f4b2b, roughness: 0.9 });
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 11.4), plankMat);
    bridgeDeck.position.set(0, 0.22, bridgeZ);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;
    bridgeGroup.add(bridgeDeck);
    for (const bx of [-2.0, 2.0]) {
      for (let bz = -5; bz <= 5; bz += 2.5) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.35, 8), plankMat);
        post.position.set(bx, 0.65, bridgeZ + bz);
        post.castShadow = true;
        bridgeGroup.add(post);
      }
    }
    scene.add(bridgeGroup);

    // Central Discovery Stone Ring (Zero-NPC natural gathering landmark)
    const plazaRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.25, 48),
      new THREE.MeshStandardMaterial({ color: 0x737b77, roughness: 0.92 }),
    );
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.set(0, groundHeightAt(0, 0) + 0.03, 0);
    plazaRing.receiveShadow = true;
    scene.add(plazaRing);

    // Natural Earth Flora: Trees across biomes (avoiding river & settlement core)
    const floraGroup = new THREE.Group();
    const treePlacements: Array<{ x: number; z: number; kind: number }> = [];
    for (let i = 0; i < 115; i += 1) {
      const angle = i * 2.39996; // Golden angle distribution
      const radius = 14 + Math.sqrt(i / 115) * 58;
      const tx = Math.cos(angle) * radius;
      const tz = Math.sin(angle) * radius;
      if (isInRiver(tx, tz) || Math.hypot(tx, tz) < 13) continue;
      if (Math.abs(tx) < 7 && Math.abs(tz - 2) < 9) continue; // Keep farm & bridge clear
      treePlacements.push({ x: tx, z: tz, kind: i });
    }

    treePlacements.forEach(({ x, z, kind }) => {
      const y = groundHeightAt(x, z);
      let tree: THREE.Group;
      if (y > 2.0 || Math.hypot(x, z) > 54) {
        tree = createPineTree(kind);
      } else if (Math.abs(z - riverCenterZ(x)) < 11) {
        tree = createPalmTree(kind);
      } else {
        tree = createBroadleafTree(kind);
      }
      tree.position.set(x, y - 0.05, z);
      tree.rotation.y = kind * 0.9;
      tree.scale.setScalar(0.85 + (kind % 5) * 0.1);
      floraGroup.add(tree);
    });
    scene.add(floraGroup);

    // Instanced Wild Grass Tufts & Ferns (Performance: 1 draw call for hundreds of plants!)
    const grassBladeGeo = new THREE.ConeGeometry(0.14, 0.72, 4);
    grassBladeGeo.translate(0, 0.36, 0);
    const grassBladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    const grassCount = 460;
    const grassInstances = new THREE.InstancedMesh(grassBladeGeo, grassBladeMat, grassCount);
    let placedGrass = 0;
    for (let i = 0; i < 700 && placedGrass < grassCount; i += 1) {
      const a = i * 1.91;
      const r = 4 + ((i * 17) % 62);
      const gx = Math.cos(a) * r;
      const gz = Math.sin(a) * r;
      if (isInRiver(gx, gz)) continue;
      const gy = groundHeightAt(gx, gz);
      if (gy > 3.2) continue;
      _dummy.position.set(gx, gy, gz);
      _dummy.rotation.set((i % 3 - 1) * 0.12, a, (i % 2 - 0.5) * 0.1);
      _dummy.scale.setScalar(0.75 + (i % 5) * 0.18);
      _dummy.updateMatrix();
      grassInstances.setMatrixAt(placedGrass, _dummy.matrix);
      _colorA.setHex(i % 4 === 0 ? 0x5da449 : i % 3 === 0 ? 0x45853d : 0x6ea84b);
      grassInstances.setColorAt(placedGrass, _colorA);
      placedGrass += 1;
    }
    grassInstances.count = placedGrass;
    grassInstances.instanceMatrix.needsUpdate = true;
    if (grassInstances.instanceColor) grassInstances.instanceColor.needsUpdate = true;
    grassInstances.computeBoundingSphere();
    scene.add(grassInstances);

    // Natural Mountain Boulders
    const boulderGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x676f6c, roughness: 0.94 });
    const boulderInstances = new THREE.InstancedMesh(boulderGeo, boulderMat, 36);
    for (let i = 0; i < 36; i += 1) {
      const a = i * 2.13;
      const r = 24 + (i % 6) * 7.5;
      const bx = Math.cos(a) * r;
      const bz = Math.sin(a) * r;
      const by = groundHeightAt(bx, bz);
      _dummy.position.set(bx, by + 0.35, bz);
      _dummy.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      _dummy.scale.set(1.1 + (i % 3) * 0.45, 0.75 + (i % 2) * 0.3, 0.95 + (i % 4) * 0.35);
      _dummy.updateMatrix();
      boulderInstances.setMatrixAt(i, _dummy.matrix);
    }
    boulderInstances.instanceMatrix.needsUpdate = true;
    boulderInstances.computeBoundingSphere();
    boulderInstances.castShadow = true;
    boulderInstances.receiveShadow = true;
    scene.add(boulderInstances);

    // Local Player Avatar (dynamically rebuilt when gear/era/vehicle/torch changes)
    let playerKey = '';
    let playerGroup = createPlayerAvatar(appearanceRef.current);
    playerGroup.position.set(0, groundHeightAt(0, 0), 0);
    scene.add(playerGroup);

    // Personal Torch / Awareness Light
    const playerLight = new THREE.PointLight(0xff9f45, 3.2, 24, 1.6);
    playerLight.position.set(0, 2.5, 0);
    scene.add(playerLight);

    // Click-to-Move Ground Ring Target Indicator
    const moveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 24),
      new THREE.MeshBasicMaterial({ color: 0x25e0a1, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    moveRing.rotation.x = -Math.PI / 2;
    moveRing.visible = false;
    scene.add(moveRing);

    // Resource Nodes scattered logically across Earth biomes
    const nodeSpecs: Array<{ type: ResourceType; x: number; z: number }> = [
      // Starter ring around origin (accessible in Era Kegelapan!)
      { type: 'kayu', x: -5.5, z: -4.2 },
      { type: 'kayu', x: 6.2, z: -3.5 },
      { type: 'batu', x: 4.8, z: 4.2 },
      { type: 'batu', x: -6.4, z: 3.4 },
      { type: 'serat', x: -3.5, z: -7.5 },
      { type: 'serat', x: 3.2, z: -8.2 },
      // Forest Zone (West & South)
      { type: 'kayu', x: -18, z: -6 },
      { type: 'kayu', x: -24, z: 8 },
      { type: 'kayu', x: -16, z: 28 },
      { type: 'serat', x: -21, z: -15 },
      { type: 'serat', x: -28, z: 3 },
      { type: 'bibit', x: -12, z: 8 },
      { type: 'bibit', x: -19, z: 32 },
      { type: 'bibit', x: 14, z: 30 },
      // Riverbank (Clay & Silica Sand)
      { type: 'tanah_liat', x: -9, z: riverCenterZ(-9) - 5.2 },
      { type: 'tanah_liat', x: 11, z: riverCenterZ(11) - 5.0 },
      { type: 'tanah_liat', x: -20, z: riverCenterZ(-20) + 5.2 },
      { type: 'pasir_silika', x: 18, z: riverCenterZ(18) + 5.2 },
      { type: 'pasir_silika', x: -15, z: riverCenterZ(-15) - 5.2 },
      { type: 'pasir_silika', x: 27, z: riverCenterZ(27) - 5.0 },
      // Rocky Highlands & Mineral Veins (North & East)
      { type: 'batu', x: 18, z: -12 },
      { type: 'batu', x: 25, z: -22 },
      { type: 'bijih_besi', x: 14, z: -14 },
      { type: 'bijih_besi', x: 24, z: -16 },
      { type: 'bijih_besi', x: 32, z: -24 },
      { type: 'bijih_besi', x: -14, z: -24 },
      { type: 'bijih_tembaga', x: 20, z: -28 },
      { type: 'bijih_tembaga', x: 29, z: -10 },
      { type: 'bijih_tembaga', x: -24, z: -22 },
      { type: 'batu_bara', x: 26, z: -29 },
      { type: 'batu_bara', x: 16, z: -26 },
      { type: 'batu_bara', x: 35, z: -14 },
      { type: 'kuarsa', x: 38, z: -28 },
      { type: 'kuarsa', x: 34, z: -36 },
      { type: 'bijih_emas', x: 42, z: -32 },
      { type: 'bijih_emas', x: -32, z: -30 },
    ];

    const resourceNodes: ResourceNode[] = nodeSpecs.map((spec, idx) => {
      const group = createResourceNodeModel(spec.type);
      const y = groundHeightAt(spec.x, spec.z);
      group.position.set(spec.x, y, spec.z);
      group.userData.nodeIndex = idx;
      scene.add(group);
      return {
        id: `${spec.type}-${idx}`,
        type: spec.type,
        position: new THREE.Vector3(spec.x, y, spec.z),
        collected: false,
        respawnAt: 0,
        group,
      };
    });

    // Farm Plots near settlement
    const farmPlotMeshes = new Map<string, THREE.Mesh>();
    const farmCoords = [
      { x: -3.2, z: 5.5 },
      { x: -1.1, z: 5.5 },
      { x: 1.1, z: 5.5 },
      { x: 3.2, z: 5.5 },
    ];
    farmPlotsRef.current.forEach((plot, idx) => {
      const c = farmCoords[idx] || farmCoords[0];
      const y = groundHeightAt(c.x, c.z);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.18, 1.65),
        new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.96 }),
      );
      mesh.position.set(c.x, y + 0.06, c.z);
      mesh.receiveShadow = true;
      mesh.userData.plotId = plot.id;

      const stalks: THREE.Mesh[] = [];
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0x5ea847, roughness: 0.85 });
      for (let s = 0; s < 6; s += 1) {
        const stalk = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 5), stalkMat);
        stalk.position.set(c.x + ((s % 3) - 1) * 0.42, y + 0.42, c.z + (s < 3 ? -0.35 : 0.35));
        stalk.visible = false;
        stalk.castShadow = true;
        scene.add(stalk);
        stalks.push(stalk);
      }
      mesh.userData.stalks = stalks;
      scene.add(mesh);
      farmPlotMeshes.set(plot.id, mesh);
    });

    // Wildlife across forests & plains
    const animals: WildAnimal[] = [
      { id: 'wolf-1', type: 'serigala', group: createWildAnimal('serigala'), health: 58, maxHealth: 58, respawnAt: 0, lastAttackAt: 0, home: new THREE.Vector3(-19, 0, -12) },
      { id: 'boar-1', type: 'babi_hutan', group: createWildAnimal('babi_hutan'), health: 80, maxHealth: 80, respawnAt: 0, lastAttackAt: 0, home: new THREE.Vector3(-22, 0, 26) },
      { id: 'wolf-2', type: 'serigala', group: createWildAnimal('serigala'), health: 58, maxHealth: 58, respawnAt: 0, lastAttackAt: 0, home: new THREE.Vector3(24, 0, -18) },
      { id: 'boar-2', type: 'babi_hutan', group: createWildAnimal('babi_hutan'), health: 80, maxHealth: 80, respawnAt: 0, lastAttackAt: 0, home: new THREE.Vector3(16, 0, 32) },
    ];
    animals.forEach((animal) => {
      animal.home.y = groundHeightAt(animal.home.x, animal.home.z);
      animal.group.position.copy(animal.home);
      scene.add(animal.group);
    });

    // Remote Players & Player Houses maps
    const remoteAvatars = new Map<string, { group: THREE.Group; key: string; target: THREE.Vector3 }>();
    const houseMeshes = new Map<string, { group: THREE.Group; tier: number; x: number; z: number; ownerName: string }>();

    const popups: FloatingPopup[] = [];
    const spawnPopup = (pos: THREE.Vector3, text: string, color: string) => {
      popups.push({
        id: `${Date.now()}-${Math.random()}`,
        worldPos: pos.clone().add(new THREE.Vector3(0, 2.5, 0)),
        text,
        color,
        createdAt: performance.now(),
      });
    };

    // Interaction & Camera Controls (Ragnarok-style orbit + zoom + click-to-move + WASD)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const moveTarget = new THREE.Vector3();
    let pendingNode: ResourceNode | null = null;
    let pendingPlotId: string | null = null;
    let pendingAnimal: WildAnimal | null = null;
    let isClickMoving = false;
    let swingTimer = 0;
    let lastMoveSent = 0;

    let cameraYaw = 0.65;
    let cameraPitch = 0.68;
    let cameraDist = 15.5;
    let isOrbiting = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    const keys: Record<string, boolean> = {};
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      keys[event.code] = true;
      if (event.code === 'Space') {
        event.preventDefault();
        actionsRef.current.gatherNearest();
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

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button === 2) {
        isOrbiting = true;
        lastPointerX = event.clientX;
        lastPointerY = event.clientY;
        return;
      }
      setPointer(event);
      raycaster.setFromCamera(pointer, camera);

      // 1. Check Remote Players
      const remoteEntries = Array.from(remoteAvatars.entries());
      for (const [personalId, entry] of remoteEntries) {
        if (raycaster.intersectObject(entry.group, true).length > 0) {
          const found = remotePlayersRef.current.find((p) => p.personalId === personalId);
          if (found) onSelectRemoteRef.current?.(found);
          return;
        }
      }

      // 2. Check Resource Nodes
      const activeNodes = resourceNodes.filter((n) => !n.collected);
      const nodeHit = raycaster.intersectObjects(activeNodes.map((n) => n.group), true)[0];
      if (nodeHit) {
        let obj: THREE.Object3D | null = nodeHit.object;
        while (obj && obj.userData.nodeIndex === undefined) obj = obj.parent;
        const node = obj ? resourceNodes[obj.userData.nodeIndex as number] : null;
        if (node && !node.collected) {
          pendingNode = node;
          pendingPlotId = null;
          pendingAnimal = null;
          moveTarget.copy(node.position);
          isClickMoving = true;
          moveRing.position.set(node.position.x, node.position.y + 0.08, node.position.z);
          moveRing.visible = true;
          return;
        }
      }

      // 3. Check Farm Plots
      const plotHit = raycaster.intersectObjects(Array.from(farmPlotMeshes.values()), false)[0];
      if (plotHit) {
        pendingNode = null;
        pendingPlotId = String(plotHit.object.userData.plotId);
        pendingAnimal = null;
        moveTarget.copy(plotHit.object.position);
        isClickMoving = true;
        moveRing.position.set(moveTarget.x, moveTarget.y + 0.14, moveTarget.z);
        moveRing.visible = true;
        return;
      }

      // 4. Check Wild Animals
      const aliveAnimals = animals.filter((a) => a.health > 0);
      const animalHit = raycaster.intersectObjects(aliveAnimals.map((a) => a.group), true)[0];
      if (animalHit) {
        const animal = aliveAnimals.find(
          (a) => animalHit.object === a.group || animalHit.object.parent === a.group,
        );
        if (animal) {
          pendingNode = null;
          pendingPlotId = null;
          pendingAnimal = animal;
          moveTarget.copy(animal.group.position);
          isClickMoving = true;
          moveRing.position.set(moveTarget.x, moveTarget.y + 0.08, moveTarget.z);
          moveRing.visible = true;
          return;
        }
      }

      // 5. Click Terrain to Walk
      const groundHit = raycaster.intersectObject(terrainMesh, false)[0];
      if (groundHit) {
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        moveTarget.set(
          THREE.MathUtils.clamp(groundHit.point.x, -70, 70),
          groundHit.point.y,
          THREE.MathUtils.clamp(groundHit.point.z, -70, 70),
        );
        isClickMoving = true;
        moveRing.position.set(moveTarget.x, moveTarget.y + 0.08, moveTarget.z);
        moveRing.visible = true;
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!isOrbiting) return;
      const dx = event.clientX - lastPointerX;
      const dy = event.clientY - lastPointerY;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      cameraYaw -= dx * 0.008;
      cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.006, 0.35, 1.18);
    };

    const handlePointerUp = () => {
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

    // Expose hotbar actions to React HUD
    actionsRef.current = {
      gatherNearest: () => {
        let bestNode: ResourceNode | null = null;
        let bestDist = Infinity;
        for (const node of resourceNodes) {
          if (node.collected) continue;
          const d = node.position.distanceTo(playerGroup.position);
          if (d < bestDist) {
            bestDist = d;
            bestNode = node;
          }
        }
        if (bestNode) {
          pendingNode = bestNode;
          pendingPlotId = null;
          pendingAnimal = null;
          moveTarget.copy(bestNode.position);
          isClickMoving = true;
          moveRing.position.set(bestNode.position.x, bestNode.position.y + 0.08, bestNode.position.z);
          moveRing.visible = true;
        }
      },
      attackNearest: () => {
        let bestAnimal: WildAnimal | null = null;
        let bestDist = Infinity;
        for (const animal of animals) {
          if (animal.health <= 0) continue;
          const d = animal.group.position.distanceTo(playerGroup.position);
          if (d < bestDist) {
            bestDist = d;
            bestAnimal = animal;
          }
        }
        if (bestAnimal) {
          pendingNode = null;
          pendingPlotId = null;
          pendingAnimal = bestAnimal;
          moveTarget.copy(bestAnimal.group.position);
          isClickMoving = true;
        }
      },
      moveToHome: (homePos) => {
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        const hy = groundHeightAt(homePos.x, homePos.z);
        playerGroup.position.set(homePos.x, hy, homePos.z + 3.2);
        isClickMoving = false;
        moveRing.visible = false;
        onMoveRef.current(playerGroup.position.x, playerGroup.position.z);
        spawnPopup(playerGroup.position, 'Pulang ke Rumah', '#25e0a1');
      },
    };

    const resize = () => {
      const width = mount.clientWidth;
      const height = Math.max(mount.clientHeight, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let lastOverlayPush = 0;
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

    const syncHouse = (ownerId: string, ownerName: string, tier: number, pos: { x: number; z: number } | null) => {
      const existing = houseMeshes.get(ownerId);
      if (!pos || tier <= 0) {
        if (existing) {
          scene.remove(existing.group);
          houseMeshes.delete(ownerId);
        }
        return;
      }
      if (!existing || existing.tier !== tier || Math.abs(existing.x - pos.x) > 0.1 || Math.abs(existing.z - pos.z) > 0.1) {
        if (existing) scene.remove(existing.group);
        const mesh = createPlayerHouse(tier);
        mesh.position.set(pos.x, groundHeightAt(pos.x, pos.z), pos.z);
        scene.add(mesh);
        houseMeshes.set(ownerId, { group: mesh, tier, x: pos.x, z: pos.z, ownerName });
      }
    };

    const animate = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const nowMs = performance.now();

      // Rebuild local avatar if equipment/era/vehicle/torch changed
      const ap = appearanceRef.current;
      const nextKey = `${ap.era}|${ap.equippedWeapon}|${ap.equippedArmor}|${ap.equippedTool}|${ap.activeVehicle || ''}|${ap.torchLit}`;
      if (nextKey !== playerKey) {
        const savedPos = playerGroup.position.clone();
        const savedRot = playerGroup.rotation.y;
        scene.remove(playerGroup);
        playerGroup = createPlayerAvatar(ap);
        playerGroup.position.copy(savedPos);
        playerGroup.rotation.y = savedRot;
        scene.add(playerGroup);
        playerKey = nextKey;
      }

      // Sync local & remote player houses in 3D
      syncHouse(currentPlayerId, currentPlayerName, localHomeTierRef.current, localHomePosRef.current);

      // Update Lighting based on Player's Era of Darkness vs Fire Discovery / TimeMode
      const mode = timeModeRef.current;
      const inDarkness = eraRef.current === 'kegelapan' && !hasFireRef.current && mode === 'auto';
      const isNight = inDarkness || mode === 'night';
      const isDusk = mode === 'dusk';

      if (isNight) {
        _colorA.setHex(0x05090e);
        _colorB.setHex(0x162230);
        hemisphere.color.setHex(0x283a4d);
        hemisphere.groundColor.setHex(0x09110d);
        hemisphere.intensity = ap.torchLit ? 0.45 : 0.24;
        sun.color.setHex(0x7aa2d4);
        sun.intensity = 0.22;
        (scene.fog as THREE.FogExp2).density = ap.torchLit ? 0.028 : 0.048;
      } else if (isDusk) {
        _colorA.setHex(0x3b2c35);
        hemisphere.color.setHex(0xfdba74);
        hemisphere.groundColor.setHex(0x1f2d22);
        hemisphere.intensity = 0.65;
        sun.color.setHex(0xfb923c);
        sun.intensity = 1.1;
        (scene.fog as THREE.FogExp2).density = 0.015;
      } else {
        _colorA.setHex(0x8bc3df);
        hemisphere.color.setHex(0xbae6fd);
        hemisphere.groundColor.setHex(0x2f4d2d);
        hemisphere.intensity = 0.85;
        sun.color.setHex(0xfff4dc);
        sun.intensity = 1.65;
        (scene.fog as THREE.FogExp2).density = 0.0085;
      }
      scene.background = _colorA.clone();
      scene.fog?.color.copy(_colorA);

      playerLight.position.set(playerGroup.position.x, playerGroup.position.y + 2.4, playerGroup.position.z);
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

      if (moveX !== 0 || moveZ !== 0) {
        isClickMoving = false;
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        moveRing.visible = false;
        const len = Math.hypot(moveX, moveZ);
        const nx = THREE.MathUtils.clamp(playerGroup.position.x + (moveX / len) * moveSpeed * delta, -70, 70);
        const nz = THREE.MathUtils.clamp(playerGroup.position.z + (moveZ / len) * moveSpeed * delta, -70, 70);
        playerGroup.position.set(nx, groundHeightAt(nx, nz), nz);
        playerGroup.rotation.y = Math.atan2(moveX, moveZ);
        playerIsMoving = true;
      } else if (isClickMoving) {
        if (pendingAnimal && pendingAnimal.health > 0) {
          moveTarget.copy(pendingAnimal.group.position);
        }
        const dx = moveTarget.x - playerGroup.position.x;
        const dz = moveTarget.z - playerGroup.position.z;
        const dist = Math.hypot(dx, dz);
        const arriveRadius = pendingAnimal || pendingNode || pendingPlotId ? 1.85 : 0.28;

        if (dist > arriveRadius) {
          const step = Math.min(dist, moveSpeed * delta);
          const nx = playerGroup.position.x + (dx / dist) * step;
          const nz = playerGroup.position.z + (dz / dist) * step;
          playerGroup.position.set(nx, groundHeightAt(nx, nz), nz);
          playerGroup.rotation.y = Math.atan2(dx, dz);
          playerIsMoving = true;
        } else {
          isClickMoving = false;
          moveRing.visible = false;
          if (pendingNode && !pendingNode.collected) {
            pendingNode.collected = true;
            pendingNode.respawnAt = elapsed + 18;
            pendingNode.group.visible = false;
            swingTimer = 0.35;
            spawnPopup(pendingNode.position, `+ ${RESOURCE_NAMES[pendingNode.type]}`, '#34d399');
            onCollectRef.current(pendingNode.type, { x: pendingNode.position.x, z: pendingNode.position.z });
            pendingNode = null;
          }
          if (pendingPlotId) {
            swingTimer = 0.3;
            onFarmPlotRef.current(pendingPlotId);
            pendingPlotId = null;
          }
          if (pendingAnimal && pendingAnimal.health > 0) {
            swingTimer = 0.35;
            const dmg = weaponDamageRef.current;
            pendingAnimal.health -= dmg;
            spawnPopup(pendingAnimal.group.position, `-${dmg}`, '#f87171');
            if (pendingAnimal.health <= 0) {
              pendingAnimal.group.visible = false;
              pendingAnimal.respawnAt = elapsed + 20;
              spawnPopup(pendingAnimal.group.position, 'Buruan Didapat!', '#fbbf24');
              onDefeatRef.current(pendingAnimal.type);
            } else {
              _vec3A.copy(pendingAnimal.group.position).sub(playerGroup.position).setY(0).normalize();
              pendingAnimal.group.position.addScaledVector(_vec3A, 0.55);
            }
            pendingAnimal = null;
          }
        }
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
          onMoveRef.current(playerGroup.position.x, playerGroup.position.z);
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

      if (moveRing.visible) {
        const pulse = 1 + Math.sin(elapsed * 6) * 0.12;
        moveRing.scale.setScalar(pulse);
      }

      // Respawn resources & gentle highlight hover
      resourceNodes.forEach((node) => {
        if (node.collected && node.respawnAt && elapsed >= node.respawnAt) {
          node.collected = false;
          node.respawnAt = 0;
          node.group.visible = true;
        }
      });

      // Update farm plots
      farmPlotMeshes.forEach((mesh) => {
        const plot = farmPlotsRef.current.find((item) => item.id === mesh.userData.plotId);
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(
          plot?.stage === 'ready'
            ? 0x6f9e3d
            : plot?.stage === 'watered'
              ? 0x425638
              : plot?.stage === 'planted'
                ? 0x5c462b
                : 0x67462b,
        );
        const stalks = mesh.userData.stalks as THREE.Mesh[];
        stalks.forEach((stalk, idx) => {
          stalk.visible = Boolean(plot && plot.stage !== 'empty');
          stalk.scale.setScalar(plot?.stage === 'ready' ? 1.35 : plot?.stage === 'watered' ? 0.9 : 0.48);
          stalk.rotation.z = Math.sin(elapsed * 2 + idx) * 0.06;
        });
      });

      // Wildlife AI
      animals.forEach((animal) => {
        if (animal.health <= 0) {
          if (animal.respawnAt && elapsed >= animal.respawnAt) {
            animal.health = animal.maxHealth;
            animal.respawnAt = 0;
            animal.group.visible = true;
            animal.group.position.copy(animal.home);
          }
          return;
        }
        const dPlayer = animal.group.position.distanceTo(playerGroup.position);
        if (dPlayer < 7.5) {
          _vec3A.copy(playerGroup.position).sub(animal.group.position).setY(0);
          if (dPlayer > 1.5) {
            _vec3A.normalize();
            const nx = animal.group.position.x + _vec3A.x * delta * (animal.type === 'serigala' ? 1.8 : 1.3);
            const nz = animal.group.position.z + _vec3A.z * delta * (animal.type === 'serigala' ? 1.8 : 1.3);
            animal.group.position.set(nx, groundHeightAt(nx, nz), nz);
            animal.group.rotation.y = Math.atan2(_vec3A.x, _vec3A.z) - Math.PI / 2;
            animal.group.userData.legs.forEach((leg: THREE.Mesh, idx: number) => {
              leg.rotation.x = Math.sin(elapsed * 8 + idx * Math.PI) * 0.45;
            });
          } else if (elapsed - animal.lastAttackAt > 1.4) {
            animal.lastAttackAt = elapsed;
            const dmg = Math.max(3, Math.round((animal.type === 'serigala' ? 14 : 20) - armorDefenseRef.current * 0.25));
            spawnPopup(playerGroup.position, `-${dmg} HP`, '#ef4444');
            onDamageRef.current(dmg);
          }
        } else {
          _vec3A.copy(animal.home).sub(animal.group.position).setY(0);
          if (_vec3A.length() > 0.5) {
            _vec3A.normalize();
            const nx = animal.group.position.x + _vec3A.x * delta * 0.6;
            const nz = animal.group.position.z + _vec3A.z * delta * 0.6;
            animal.group.position.set(nx, groundHeightAt(nx, nz), nz);
            animal.group.rotation.y = Math.atan2(_vec3A.x, _vec3A.z) - Math.PI / 2;
          }
          animal.group.userData.legs.forEach((leg: THREE.Mesh) => { leg.rotation.x *= 0.85; });
        }
      });

      // Remote Multiplayer Players (Era, Gear, Vehicle, House all visible!)
      const activeRemoteIds = new Set<string>();
      remotePlayersRef.current.forEach((remote) => {
        if (remote.personalId === currentPlayerId) return;
        activeRemoteIds.add(remote.personalId);

        const rKey = `${remote.era || 'kegelapan'}|${remote.equippedWeapon || ''}|${remote.equippedArmor || ''}|${remote.equippedTool || ''}|${remote.activeVehicle || ''}|${Boolean(remote.torchLit)}`;
        let entry = remoteAvatars.get(remote.personalId);
        if (!entry || entry.key !== rKey) {
          const prevPos = entry
            ? entry.group.position.clone()
            : new THREE.Vector3(remote.x, groundHeightAt(remote.x, remote.y), remote.y);
          if (entry) scene.remove(entry.group);
          const group = createPlayerAvatar({
            era: remote.era || 'kegelapan',
            equippedWeapon: remote.equippedWeapon || 'tangan-kosong',
            equippedArmor: remote.equippedArmor || 'kain-lusuh',
            equippedTool: remote.equippedTool || 'tangan',
            activeVehicle: remote.activeVehicle || null,
            torchLit: Boolean(remote.torchLit),
          });
          group.position.copy(prevPos);
          scene.add(group);
          entry = { group, key: rKey, target: new THREE.Vector3(remote.x, groundHeightAt(remote.x, remote.y), remote.y) };
          remoteAvatars.set(remote.personalId, entry);
        }

        entry.target.set(remote.x, groundHeightAt(remote.x, remote.y), remote.y);
        _vec3A.copy(entry.target).sub(entry.group.position);
        const dist = Math.hypot(_vec3A.x, _vec3A.z);
        if (dist > 0.08) {
          entry.group.rotation.y = Math.atan2(_vec3A.x, _vec3A.z);
          entry.group.userData.legLeft.rotation.x = Math.sin(elapsed * 9) * 0.48;
          entry.group.userData.legRight.rotation.x = -Math.sin(elapsed * 9) * 0.48;
        } else {
          entry.group.userData.legLeft.rotation.x *= 0.8;
          entry.group.userData.legRight.rotation.x *= 0.8;
        }
        entry.group.position.lerp(entry.target, 1 - Math.exp(-8 * delta));

        syncHouse(
          remote.personalId,
          remote.playerName,
          remote.homeTier || 0,
          remote.homePos || null,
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

      // Smooth exponential camera follow (Ragnarok-style angled third-person)
      const camOffsetX = Math.sin(cameraYaw) * Math.cos(cameraPitch) * cameraDist;
      const camOffsetY = Math.sin(cameraPitch) * cameraDist + 1.4;
      const camOffsetZ = Math.cos(cameraYaw) * Math.cos(cameraPitch) * cameraDist;
      _vec3B.set(
        playerGroup.position.x + camOffsetX,
        playerGroup.position.y + camOffsetY,
        playerGroup.position.z + camOffsetZ,
      );
      const dampAlpha = 1 - Math.exp(-9 * delta);
      camera.position.lerp(_vec3B, dampAlpha);
      camera.lookAt(playerGroup.position.x, playerGroup.position.y + 1.35, playerGroup.position.z);

      renderer.render(scene, camera);

      // Update projected HTML tags & HUD snapshot at ~12fps to keep React lightweight
      if (nowMs - lastOverlayPush > 85) {
        lastOverlayPush = nowMs;
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        const nextTags: FloatingTag[] = [];

        const projectToTag = (
          id: string,
          worldPos: THREE.Vector3,
          yOffset: number,
          label: string,
          sublabel?: string,
          color?: string,
        ) => {
          _vec3C.set(worldPos.x, worldPos.y + yOffset, worldPos.z).project(camera);
          if (_vec3C.z > 1) return;
          const sx = ((_vec3C.x + 1) / 2) * w;
          const sy = ((-_vec3C.y + 1) / 2) * h;
          if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) return;
          nextTags.push({ id, x: sx, y: sy, label, sublabel, color });
        };

        // Remote player overhead nameplates showing their Era & Level
        remotePlayersRef.current.forEach((remote) => {
          if (remote.personalId === currentPlayerId) return;
          const entry = remoteAvatars.get(remote.personalId);
          if (!entry) return;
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

        // Houses nameplates
        houseMeshes.forEach((house, ownerId) => {
          if (house.group.position.distanceTo(playerGroup.position) < 28) {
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

        // Nearest resource label
        let nearestLabel: string | null = null;
        let nearestDist = 5.5;
        const nearbyNodes: Array<{ x: number; z: number; type: ResourceType }> = [];
        for (const node of resourceNodes) {
          if (node.collected) continue;
          const d = node.position.distanceTo(playerGroup.position);
          if (d < 36) nearbyNodes.push({ x: node.position.x, z: node.position.z, type: node.type });
          if (d < nearestDist) {
            nearestDist = d;
            nearestLabel = RESOURCE_NAMES[node.type];
          }
        }

        setProjectedTags(nextTags);

        // Floating combat / gather popups
        const nextPopups: Array<{ id: string; x: number; y: number; text: string; color: string; opacity: number }> = [];
        for (let i = popups.length - 1; i >= 0; i -= 1) {
          const p = popups[i];
          const age = (nowMs - p.createdAt) / 1000;
          if (age > 1.35) {
            popups.splice(i, 1);
            continue;
          }
          _vec3C.set(p.worldPos.x, p.worldPos.y + age * 1.4, p.worldPos.z).project(camera);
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
          playerX: Math.round(playerGroup.position.x),
          playerZ: Math.round(playerGroup.position.z),
          biomeName: detectBiome(playerGroup.position.x, playerGroup.position.z),
          nearestLabel,
          nearbyNodes,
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

      {/* Projected Overhead Nameplates & House Signs */}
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
