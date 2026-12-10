import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export type ResourceType = 'kayu' | 'batu' | 'serat';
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
  onCollect: (type: ResourceType) => void;
  onMove: (x: number, y: number) => void;
  onFarmPlot: (plotId: string) => void;
}

interface ResourceNode {
  id: string;
  type: ResourceType;
  position: THREE.Vector3;
  collected: boolean;
}

const RESOURCE_COLORS: Record<ResourceType, number> = {
  kayu: 0x8d5b35,
  batu: 0x82908b,
  serat: 0x77c66b,
};

const RESOURCE_NAMES: Record<ResourceType, string> = {
  kayu: 'Kayu',
  batu: 'Batu',
  serat: 'Serat',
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

  const shoeGeometry = new THREE.BoxGeometry(0.25, 0.16, 0.43);
  const shoeMaterial = new THREE.MeshStandardMaterial({ color: 0x161b1a, roughness: 0.9 });
  const shoeLeft = new THREE.Mesh(shoeGeometry, shoeMaterial);
  const shoeRight = new THREE.Mesh(shoeGeometry, shoeMaterial);
  shoeLeft.position.set(-0.19, 0.1, 0.08);
  shoeRight.position.set(0.19, 0.1, 0.08);
  shoeLeft.castShadow = true;
  shoeRight.castShadow = true;
  human.add(shoeLeft, shoeRight);

  human.userData = { armLeft, armRight, legLeft, legRight, name };
  human.scale.setScalar(0.94);
  return human;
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

export function WorldScene({
  collectedResources,
  remotePlayers,
  currentPlayerId,
  farmPlots,
  onCollect,
  onMove,
  onFarmPlot,
}: WorldSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const collectedResourcesRef = useRef(collectedResources);
  const remotePlayersRef = useRef(remotePlayers);
  const farmPlotsRef = useRef(farmPlots);
  const onCollectRef = useRef(onCollect);
  const onMoveRef = useRef(onMove);
  const onFarmPlotRef = useRef(onFarmPlot);

  useEffect(() => { collectedResourcesRef.current = collectedResources; }, [collectedResources]);
  useEffect(() => { remotePlayersRef.current = remotePlayers; }, [remotePlayers]);
  useEffect(() => { farmPlotsRef.current = farmPlots; }, [farmPlots]);
  useEffect(() => { onCollectRef.current = onCollect; }, [onCollect]);
  useEffect(() => { onMoveRef.current = onMove; }, [onMove]);
  useEffect(() => { onFarmPlotRef.current = onFarmPlot; }, [onFarmPlot]);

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

    const remoteGroups = new Map<string, THREE.Group>();
    const resourceNodes: ResourceNode[] = [
      { id: 'kayu-1', type: 'kayu', position: new THREE.Vector3(-5, 0, -4), collected: false },
      { id: 'batu-1', type: 'batu', position: new THREE.Vector3(4, 0, -5), collected: false },
      { id: 'serat-1', type: 'serat', position: new THREE.Vector3(-6, 0, 3), collected: false },
      { id: 'kayu-2', type: 'kayu', position: new THREE.Vector3(6, 0, 2), collected: false },
      { id: 'batu-2', type: 'batu', position: new THREE.Vector3(1, 0, 7), collected: false },
      { id: 'serat-2', type: 'serat', position: new THREE.Vector3(-2, 0, -8), collected: false },
    ];

    const resourceMeshes: THREE.Mesh[] = [];
    const nodeByMesh = new Map<THREE.Mesh, ResourceNode>();
    resourceNodes.forEach((node) => {
      const geometry = node.type === 'kayu'
        ? new THREE.CylinderGeometry(0.22, 0.32, 1.25, 8)
        : node.type === 'batu'
          ? new THREE.DodecahedronGeometry(0.55, 1)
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
      scene.add(mesh);
      farmPlotMeshes.set(plot.id, mesh);
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const target = new THREE.Vector3();
    let pendingNode: ResourceNode | null = null;
    let pendingPlotId: string | null = null;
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
        target.copy(node.position);
        isMoving = true;
        return;
      }

      const plotHit = raycaster.intersectObjects(Array.from(farmPlotMeshes.values()), false)[0];
      if (plotHit) {
        pendingNode = null;
        pendingPlotId = String(plotHit.object.userData.plotId);
        target.copy(plotHit.object.position);
        isMoving = true;
        return;
      }

      const groundHit = raycaster.intersectObject(ground, false)[0];
      if (groundHit) {
        pendingNode = null;
        pendingPlotId = null;
        target.copy(groundHit.point);
        target.y = 0;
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
      <div className="world-instruction">Klik/tap tanah untuk berjalan • Tap pohon, batu, atau plot pertanian</div>
    </div>
  );
}
