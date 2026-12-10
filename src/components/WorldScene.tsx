import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export type ResourceType = 'kayu' | 'batu' | 'serat' | 'bijih_besi' | 'batu_bara' | 'kristal';
export type FarmStage = 'empty' | 'planted' | 'watered' | 'ready';

export interface WorldPlayer {
  socketId: string;
  personalId: string;
  playerName: string;
  x: number;
  y: number;
  status: 'idle' | 'dueling';
}

export interface FarmPlotState {
  id: string;
  stage: FarmStage;
}

interface WorldSceneProps {
  collectedResources: number;
  remotePlayers: WorldPlayer[];
  currentPlayerId: string;
  farmPlots: FarmPlotState[];
  weaponDamage: number;
  armorDefense: number;
  onCollect: (type: ResourceType) => void;
  onMove: (x: number, y: number) => void;
  onFarmPlot: (plotId: string) => void;
  onDamage: (damage: number) => void;
  onDefeat: (type: 'serigala' | 'babi_hutan') => void;
}

interface ResourceNode {
  id: string;
  type: ResourceType;
  position: THREE.Vector3;
  collected: boolean;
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

const RESOURCE_COLORS: Record<ResourceType, number> = {
  kayu: 0x8d5b35,
  batu: 0x82908b,
  serat: 0x77c66b,
  bijih_besi: 0xb6a38f,
  batu_bara: 0x252729,
  kristal: 0x6cdcff,
};

const RESOURCE_NAMES: Record<ResourceType, string> = {
  kayu: 'Kayu',
  batu: 'Batu',
  serat: 'Serat',
  bijih_besi: 'Bijih Besi',
  batu_bara: 'Batu Bara',
  kristal: 'Kristal',
};

function createHuman(color: number, name: string): THREE.Group {
  const human = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc58f65, roughness: 0.82 });
  const shirt = new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0x263b3b, roughness: 0.88 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x24170f, roughness: 1 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.72, 8, 12), shirt);
  torso.position.y = 1.35;
  torso.castShadow = true;
  human.add(torso);

  const tunicEdge = new THREE.Mesh(
    new THREE.TorusGeometry(0.37, 0.035, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x0f4d3d, roughness: 0.8 }),
  );
  tunicEdge.position.y = 1.05;
  tunicEdge.rotation.x = Math.PI / 2;
  human.add(tunicEdge);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 12), skin);
  neck.position.y = 1.92;
  neck.castShadow = true;
  human.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 20, 16), skin);
  head.position.y = 2.24;
  head.scale.set(0.88, 1.08, 0.92);
  head.castShadow = true;
  human.add(head);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair);
  hairCap.position.y = 2.39;
  hairCap.scale.set(0.91, 0.72, 0.95);
  hairCap.castShadow = true;
  human.add(hairCap);

  for (const side of [-1, 1]) {
    const sideHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), hair);
    sideHair.position.set(side * 0.28, 2.27, 0.02);
    sideHair.rotation.z = side * 0.18;
    human.add(sideHair);
  }

  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x191b19 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMaterial);
    eye.position.set(side * 0.105, 2.27, 0.285);
    human.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 8), skin);
  nose.position.set(0, 2.19, 0.32);
  nose.rotation.x = Math.PI / 2;
  human.add(nose);

  const limbGeometry = new THREE.CapsuleGeometry(0.105, 0.58, 5, 10);
  const armLeft = new THREE.Mesh(limbGeometry, skin);
  const armRight = new THREE.Mesh(limbGeometry, skin);
  armLeft.position.set(-0.47, 1.38, 0);
  armRight.position.set(0.47, 1.38, 0);
  armLeft.rotation.z = 0.12;
  armRight.rotation.z = -0.12;
  armLeft.castShadow = true;
  armRight.castShadow = true;
  human.add(armLeft, armRight);

  const legGeometry = new THREE.CapsuleGeometry(0.14, 0.68, 5, 10);
  const legLeft = new THREE.Mesh(legGeometry, trousers);
  const legRight = new THREE.Mesh(legGeometry, trousers);
  legLeft.position.set(-0.19, 0.56, 0);
  legRight.position.set(0.19, 0.56, 0);
  legLeft.castShadow = true;
  legRight.castShadow = true;
  human.add(legLeft, legRight);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.39, 0.12, 16),
    new THREE.MeshStandardMaterial({ color: 0x6d4b2b, roughness: 0.9 }),
  );
  belt.position.y = 1.04;
  human.add(belt);

  const pouch = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.25, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x9b6a35, roughness: 0.95 }),
  );
  pouch.position.set(0.38, 1.02, 0.2);
  human.add(pouch);

  const shoeGeometry = new THREE.BoxGeometry(0.25, 0.16, 0.43);
  const shoeMaterial = new THREE.MeshStandardMaterial({ color: 0x161b1a, roughness: 0.9 });
  const shoeLeft = new THREE.Mesh(shoeGeometry, shoeMaterial);
  const shoeRight = new THREE.Mesh(shoeGeometry, shoeMaterial);
  shoeLeft.position.set(-0.19, 0.1, 0.08);
  shoeRight.position.set(0.19, 0.1, 0.08);
  shoeLeft.castShadow = true;
  shoeRight.castShadow = true;
  human.add(shoeLeft, shoeRight);

  const handGeometry = new THREE.SphereGeometry(0.13, 12, 10);
  for (const x of [-0.47, 0.47]) {
    const hand = new THREE.Mesh(handGeometry, skin);
    hand.position.set(x, 0.99, 0);
    hand.castShadow = true;
    human.add(hand);
  }

  human.userData = { armLeft, armRight, legLeft, legRight, name };
  human.scale.setScalar(0.94);
  return human;
}

function createPlant(seed: number): THREE.Group {
  const plant = new THREE.Group();
  const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x3f7d42, roughness: 0.92 });
  const leafMaterial = new THREE.MeshStandardMaterial({ color: seed > 0.5 ? 0x64a856 : 0x4c9148, roughness: 0.9 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.72, 6), stemMaterial);
  stem.position.y = 0.36;
  stem.castShadow = true;
  plant.add(stem);
  for (let i = 0; i < 4; i += 1) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), leafMaterial);
    leaf.position.set((i % 2 ? 1 : -1) * 0.13, 0.28 + i * 0.11, (i < 2 ? 1 : -1) * 0.08);
    leaf.scale.set(1.45, 0.42, 0.72);
    leaf.rotation.z = (i % 2 ? -1 : 1) * 0.48;
    leaf.castShadow = true;
    plant.add(leaf);
  }
  return plant;
}

function createTree(seed: number): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 + seed * 0.03, 0.32 + seed * 0.04, 2.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x4a3425, roughness: 1 }),
  );
  trunk.position.y = 1.2;
  trunk.castShadow = true;
  tree.add(trunk);

  const leafMaterial = new THREE.MeshStandardMaterial({ color: seed > 0.5 ? 0x2f6a42 : 0x21583a, roughness: 0.95 });
  for (let i = 0; i < 3; i += 1) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05 + seed * 0.22, 1), leafMaterial);
    crown.position.set((i - 1) * 0.45, 2.45 + (i % 2) * 0.45, (i % 2 ? 0.28 : -0.15));
    crown.scale.set(1.1, 0.85, 1);
    crown.castShadow = true;
    tree.add(crown);
  }
  return tree;
}

function createWildAnimal(type: 'serigala' | 'babi_hutan'): THREE.Group {
    const animal = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({
      color: type === 'serigala' ? 0x6d7169 : 0x4f3729,
      roughness: 0.96,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x29251f, roughness: 1 });
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(type === 'serigala' ? 0.42 : 0.55, 0.85, 8, 12),
      fur,
    );
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.68;
    body.castShadow = true;
    animal.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(type === 'serigala' ? 0.36 : 0.44, 16, 12), fur);
    head.position.set(0.68, 0.78, 0);
    head.scale.set(1.1, 0.82, 0.95);
    head.castShadow = true;
    animal.add(head);

    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffb04a });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMaterial);
      eye.position.set(0.91, 0.86, side * 0.19);
      animal.add(eye);
    }

    const legGeometry = new THREE.CylinderGeometry(0.08, 0.11, 0.55, 8);
    const legs: THREE.Mesh[] = [];
    for (const x of [-0.45, 0.42]) {
      for (const z of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(legGeometry, dark);
        leg.position.set(x, 0.28, z);
        leg.castShadow = true;
        animal.add(leg);
        legs.push(leg);
      }
    }

    if (type === 'serigala') {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.75, 8), fur);
      tail.position.set(-0.82, 0.75, 0);
      tail.rotation.z = -Math.PI / 2.8;
      tail.castShadow = true;
      animal.add(tail);
    } else {
      const tuskGeometry = new THREE.ConeGeometry(0.07, 0.32, 8);
      for (const side of [-1, 1]) {
        const tusk = new THREE.Mesh(tuskGeometry, dark);
        tusk.position.set(0.92, 0.56, side * 0.22);
        tusk.rotation.z = -Math.PI / 2.5;
        animal.add(tusk);
      }
    }

  animal.userData = { type, legs };
  return animal;
}

export function WorldScene({
  collectedResources,
  remotePlayers,
  currentPlayerId,
  farmPlots,
  weaponDamage,
  armorDefense,
  onCollect,
  onMove,
  onFarmPlot,
  onDamage,
  onDefeat,
}: WorldSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const collectedResourcesRef = useRef(collectedResources);
  const remotePlayersRef = useRef(remotePlayers);
  const farmPlotsRef = useRef(farmPlots);
  const weaponDamageRef = useRef(weaponDamage);
  const armorDefenseRef = useRef(armorDefense);
  const onCollectRef = useRef(onCollect);
  const onMoveRef = useRef(onMove);
  const onFarmPlotRef = useRef(onFarmPlot);
  const onDamageRef = useRef(onDamage);
  const onDefeatRef = useRef(onDefeat);

  useEffect(() => { collectedResourcesRef.current = collectedResources; }, [collectedResources]);
  useEffect(() => { remotePlayersRef.current = remotePlayers; }, [remotePlayers]);
  useEffect(() => { farmPlotsRef.current = farmPlots; }, [farmPlots]);
  useEffect(() => { weaponDamageRef.current = weaponDamage; }, [weaponDamage]);
  useEffect(() => { armorDefenseRef.current = armorDefense; }, [armorDefense]);
  useEffect(() => { onCollectRef.current = onCollect; }, [onCollect]);
  useEffect(() => { onMoveRef.current = onMove; }, [onMove]);
  useEffect(() => { onFarmPlotRef.current = onFarmPlot; }, [onFarmPlot]);
  useEffect(() => { onDamageRef.current = onDamage; }, [onDamage]);
  useEffect(() => { onDefeatRef.current = onDefeat; }, [onDefeat]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07110f);
    scene.fog = new THREE.FogExp2(0x07110f, 0.032);

    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);
    camera.position.set(9, 8, 11);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
    mount.appendChild(renderer.domElement);

    const hemisphere = new THREE.HemisphereLight(0x314c46, 0x07110f, 0.45);
    scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xffd8a3, 0.25);
    sun.position.set(-8, 14, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -18;
    sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(24, 96),
      new THREE.MeshStandardMaterial({ color: 0x183126, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const path = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 3.1, 64),
      new THREE.MeshStandardMaterial({ color: 0x5a4c39, roughness: 1 }),
    );
    path.rotation.x = -Math.PI / 2;
    path.position.y = 0.015;
    scene.add(path);

    const terrainObjects = new THREE.Group();
    const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x55645f, roughness: 0.96 });
    for (let i = 0; i < 34; i += 1) {
      const angle = (i / 34) * Math.PI * 2 + (i % 4) * 0.13;
      const radius = 8 + (i % 7) * 2.1;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (i % 3 === 0) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + (i % 5) * 0.16, 1), rockMaterial);
        rock.position.set(x, 0.5, z);
        rock.scale.set(1.15, 0.68, 0.88);
        rock.rotation.set(i * 0.17, i * 0.31, i * 0.11);
        rock.castShadow = true;
        terrainObjects.add(rock);
      } else {
        const tree = createTree((i % 8) / 8);
        tree.position.set(x, 0, z);
        tree.rotation.y = i * 0.73;
        tree.scale.setScalar(0.85 + (i % 4) * 0.08);
        terrainObjects.add(tree);
      }
    }
    scene.add(terrainObjects);

    const player = createHuman(0x25e0a1, currentPlayerId);
    scene.add(player);

    const animals: WildAnimal[] = [
      { id: 'wolf-1', type: 'serigala', group: createWildAnimal('serigala'), health: 56, maxHealth: 56, respawnAt: 0, lastAttackAt: 0, home: new THREE.Vector3(-8, 0, -7) },
      { id: 'boar-1', type: 'babi_hutan', group: createWildAnimal('babi_hutan'), health: 74, maxHealth: 74, respawnAt: 0, lastAttackAt: 0, home: new THREE.Vector3(8, 0, 6) },
      { id: 'wolf-2', type: 'serigala', group: createWildAnimal('serigala'), health: 56, maxHealth: 56, respawnAt: 0, lastAttackAt: 0, home: new THREE.Vector3(7, 0, -9) },
    ];
    animals.forEach((animal) => {
      animal.group.position.copy(animal.home);
      animal.group.rotation.y = animal.home.x > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(animal.group);
    });

    const remoteGroups = new Map<string, THREE.Group>();
    const resourceNodes: ResourceNode[] = [
      { id: 'kayu-1', type: 'kayu', position: new THREE.Vector3(-5, 0, -4), collected: false },
      { id: 'batu-1', type: 'batu', position: new THREE.Vector3(4, 0, -5), collected: false },
      { id: 'serat-1', type: 'serat', position: new THREE.Vector3(-6, 0, 3), collected: false },
      { id: 'kayu-2', type: 'kayu', position: new THREE.Vector3(6, 0, 2), collected: false },
      { id: 'batu-2', type: 'batu', position: new THREE.Vector3(1, 0, 7), collected: false },
      { id: 'serat-2', type: 'serat', position: new THREE.Vector3(-2, 0, -8), collected: false },
      { id: 'bijih-1', type: 'bijih_besi', position: new THREE.Vector3(-10, 0, -2), collected: false },
      { id: 'batu-bara-1', type: 'batu_bara', position: new THREE.Vector3(10, 0, -1), collected: false },
      { id: 'kristal-1', type: 'kristal', position: new THREE.Vector3(9, 0, 10), collected: false },
    ];

    const resourceMeshes: THREE.Mesh[] = [];
    const nodeByMesh = new Map<THREE.Mesh, ResourceNode>();
    resourceNodes.forEach((node) => {
      const geometry = node.type === 'kayu'
        ? new THREE.CylinderGeometry(0.22, 0.32, 1.25, 8)
        : node.type === 'batu'
          ? new THREE.DodecahedronGeometry(0.55, 1)
            : node.type === 'bijih_besi'
              ? new THREE.DodecahedronGeometry(0.58, 1)
              : node.type === 'batu_bara'
                ? new THREE.DodecahedronGeometry(0.48, 0)
                : new THREE.OctahedronGeometry(0.55, 1);
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color: RESOURCE_COLORS[node.type], roughness: 0.85 }),
      );
      mesh.position.copy(node.position).add(new THREE.Vector3(0, 0.65, 0));
      mesh.castShadow = true;
      mesh.userData.resourceName = RESOURCE_NAMES[node.type];
      scene.add(mesh);
      resourceMeshes.push(mesh);
      nodeByMesh.set(mesh, node);
    });

    const farmPlotMeshes = new Map<string, THREE.Mesh>();
    const farmPositions = [
      new THREE.Vector3(-2.8, 0.03, 1.3),
      new THREE.Vector3(-1.2, 0.03, 1.3),
      new THREE.Vector3(0.4, 0.03, 1.3),
      new THREE.Vector3(2.0, 0.03, 1.3),
    ];
    farmPlotsRef.current.forEach((plot, index) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 0.12, 1.25),
        new THREE.MeshStandardMaterial({ color: 0x6f4b2d, roughness: 1 }),
      );
      mesh.position.copy(farmPositions[index] || farmPositions[0]);
      mesh.receiveShadow = true;
      mesh.userData.plotId = plot.id;
      mesh.userData.crops = Array.from({ length: 5 }, (_, cropIndex) => {
        const crop = createPlant(cropIndex / 5);
        crop.position.set(
          mesh.position.x + ((cropIndex % 3) - 1) * 0.34,
          0.08,
          mesh.position.z + (cropIndex < 3 ? -0.28 : 0.28),
        );
        crop.visible = false;
        scene.add(crop);
        return crop;
      });
      scene.add(mesh);
      farmPlotMeshes.set(plot.id, mesh);
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const target = new THREE.Vector3();
    let pendingNode: ResourceNode | null = null;
    let pendingPlotId: string | null = null;
    let pendingAnimal: WildAnimal | null = null;
    let isMoving = false;
    let lastMoveSent = 0;

    const setPointer = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (event: PointerEvent) => {
      setPointer(event);
      raycaster.setFromCamera(pointer, camera);
      const resourceHit = raycaster.intersectObjects(resourceMeshes, false)[0];
      if (resourceHit) {
        const node = nodeByMesh.get(resourceHit.object as THREE.Mesh);
        if (!node || node.collected) return;
        pendingNode = node;
        pendingPlotId = null;
        pendingAnimal = null;
        target.copy(node.position);
        isMoving = true;
        return;
      }

      const plotHit = raycaster.intersectObjects(Array.from(farmPlotMeshes.values()), false)[0];
      if (plotHit) {
        pendingNode = null;
        pendingPlotId = String(plotHit.object.userData.plotId);
        pendingAnimal = null;
        target.copy(plotHit.object.position);
        isMoving = true;
        return;
      }

      const groundHit = raycaster.intersectObject(ground, false)[0];
      if (groundHit) {
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = null;
        target.copy(groundHit.point);
        target.y = 0;
        isMoving = true;
      }

      const animalHit = raycaster.intersectObjects(animals.map((animal) => animal.group), true)[0];
      if (animalHit) {
        const animal = animals.find((item) => item.group === animalHit.object.parent || item.group === animalHit.object.parent?.parent);
        if (!animal || animal.health <= 0) return;
        pendingNode = null;
        pendingPlotId = null;
        pendingAnimal = animal;
        target.copy(animal.group.position);
        isMoving = true;
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const resize = () => {
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    const clock = new THREE.Clock();
    let animationFrame = 0;
    const animate = () => {
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const lightProgress = Math.min(1, collectedResourcesRef.current / 6);
      const background = new THREE.Color(0x07110f).lerp(new THREE.Color(0x7ea99a), lightProgress * 0.55);
      scene.background = background;
      scene.fog?.color.copy(background);
      hemisphere.intensity = 0.45 + lightProgress * 1.2;
      sun.intensity = 0.25 + lightProgress * 1.35;

      resourceMeshes.forEach((mesh, index) => {
        const node = nodeByMesh.get(mesh);
        if (!node || node.collected) return;
        mesh.position.y = 0.65 + Math.sin(elapsed * 2 + index) * 0.12;
        mesh.rotation.y += delta * 0.7;
      });

      farmPlotMeshes.forEach((mesh) => {
        const plot = farmPlotsRef.current.find((item) => item.id === mesh.userData.plotId);
        const material = mesh.material as THREE.MeshStandardMaterial;
        material.color.set(plot?.stage === 'ready' ? 0x77aa48 : plot?.stage === 'watered' ? 0x4f6541 : plot?.stage === 'planted' ? 0x5d4b31 : 0x6f4b2d);
        mesh.scale.y = plot?.stage === 'ready' ? 1.3 : 1;
        const crops = mesh.userData.crops as THREE.Group[];
        crops.forEach((crop, index) => {
          crop.visible = Boolean(plot && plot.stage !== 'empty');
          crop.scale.setScalar(plot?.stage === 'ready' ? 1.25 : plot?.stage === 'watered' ? 0.9 : 0.55);
          crop.rotation.y = elapsed * 0.08 + index * 0.37;
        });
      });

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
        const distanceToPlayer = animal.group.position.distanceTo(player.position);
        if (distanceToPlayer < 7) {
          const direction = player.position.clone().sub(animal.group.position);
          direction.y = 0;
          if (distanceToPlayer > 1.35) {
            direction.normalize();
            animal.group.position.addScaledVector(direction, delta * (animal.type === 'serigala' ? 1.45 : 1.05));
            animal.group.rotation.y = Math.atan2(direction.x, direction.z);
            animal.group.userData.legs.forEach((leg: THREE.Mesh, index: number) => {
              leg.rotation.x = Math.sin(elapsed * 7 + index * Math.PI) * 0.42;
            });
          } else if (elapsed - animal.lastAttackAt > 1.25) {
            animal.lastAttackAt = elapsed;
            const incomingDamage = Math.max(4, Math.round((animal.type === 'serigala' ? 15 : 21) - armorDefenseRef.current * 0.22));
            onDamageRef.current(incomingDamage);
          }
        } else {
          const direction = animal.home.clone().sub(animal.group.position);
          if (direction.length() > 0.3) {
            direction.normalize();
            animal.group.position.addScaledVector(direction, delta * 0.35);
          }
          animal.group.userData.legs.forEach((leg: THREE.Mesh) => { leg.rotation.x *= 0.84; });
        }
      });

      const activeRemoteIds = new Set(remotePlayersRef.current.map((item) => item.personalId));
      remoteGroups.forEach((group, id) => {
        if (!activeRemoteIds.has(id)) {
          scene.remove(group);
          remoteGroups.delete(id);
        }
      });
      remotePlayersRef.current.forEach((remote) => {
        if (remote.personalId === currentPlayerId) return;
        let group = remoteGroups.get(remote.personalId);
        if (!group) {
          group = createHuman(0x55d7ff, remote.playerName);
          scene.add(group);
          remoteGroups.set(remote.personalId, group);
        }
        const targetPosition = new THREE.Vector3((remote.x - 50) / 4, 0, (remote.y - 50) / 4);
        group.position.lerp(targetPosition, 0.18);
        const moving = group.position.distanceTo(targetPosition) > 0.08;
        const data = group.userData;
        if (moving) {
          data.legLeft.rotation.x = Math.sin(elapsed * 8) * 0.5;
          data.legRight.rotation.x = -Math.sin(elapsed * 8) * 0.5;
        }
      });

      if (isMoving) {
        const direction = target.clone().sub(player.position);
        direction.y = 0;
        const distance = direction.length();
        if (distance > 0.22) {
          direction.normalize();
          player.position.addScaledVector(direction, delta * 3.2);
          player.rotation.y = Math.atan2(direction.x, direction.z);
          const walk = Math.sin(elapsed * 10);
          player.userData.legLeft.rotation.x = walk * 0.48;
          player.userData.legRight.rotation.x = -walk * 0.48;
          player.userData.armLeft.rotation.x = -walk * 0.32;
          player.userData.armRight.rotation.x = walk * 0.32;
          if (elapsed - lastMoveSent > 0.12) {
            onMoveRef.current(50 + player.position.x * 4, 50 + player.position.z * 4);
            lastMoveSent = elapsed;
          }
        } else {
          isMoving = false;
          player.userData.legLeft.rotation.x = 0;
          player.userData.legRight.rotation.x = 0;
          player.userData.armLeft.rotation.x = 0;
          player.userData.armRight.rotation.x = 0;
          if (pendingNode && !pendingNode.collected) {
            pendingNode.collected = true;
            const mesh = resourceMeshes.find((item) => nodeByMesh.get(item) === pendingNode);
            if (mesh) mesh.visible = false;
            onCollectRef.current(pendingNode.type);
            pendingNode = null;
          }
          if (pendingPlotId) {
            onFarmPlotRef.current(pendingPlotId);
            pendingPlotId = null;
          }
          if (pendingAnimal && pendingAnimal.health > 0) {
            pendingAnimal.health -= weaponDamageRef.current;
            if (pendingAnimal.health <= 0) {
              pendingAnimal.group.visible = false;
              pendingAnimal.respawnAt = elapsed + 18;
              onDefeatRef.current(pendingAnimal.type);
            } else {
              pendingAnimal.group.position.add(new THREE.Vector3(0.35, 0, 0.2));
            }
            pendingAnimal = null;
          }
        }
      }

      const cameraTarget = player.position.clone().add(new THREE.Vector3(9, 8, 11));
      camera.position.lerp(cameraTarget, 0.045);
      camera.lookAt(player.position.x, 1, player.position.z);
      renderer.render(scene, camera);
      animationFrame = window.requestAnimationFrame(animate);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
          else object.material.dispose();
        }
      });
      mount.removeChild(renderer.domElement);
    };
  }, [currentPlayerId]);

  return (
    <div className="world-scene" ref={mountRef}>
      <div className="world-instruction">Klik/tap untuk berjalan • Tap sumber daya, plot, atau hewan buas untuk berinteraksi</div>
    </div>
  );
}
