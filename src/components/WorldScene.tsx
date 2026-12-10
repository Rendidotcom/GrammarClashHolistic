import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export type ResourceType = 'kayu' | 'batu' | 'serat';

interface ResourceNode {
  id: string;
  type: ResourceType;
  position: THREE.Vector3;
  collected: boolean;
}

interface WorldSceneProps {
  collectedResources: number;
  onCollect: (type: ResourceType) => void;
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

export function WorldScene({ collectedResources, onCollect }: WorldSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const collectedResourcesRef = useRef(collectedResources);
  const onCollectRef = useRef(onCollect);

  useEffect(() => {
    collectedResourcesRef.current = collectedResources;
  }, [collectedResources]);

  useEffect(() => {
    onCollectRef.current = onCollect;
  }, [onCollect]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07110f);
    scene.fog = new THREE.FogExp2(0x07110f, 0.035);

    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);
    camera.position.set(9, 8, 11);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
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
      new THREE.CircleGeometry(24, 64),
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
    const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x31423d, roughness: 1 });
    const treeMaterial = new THREE.MeshStandardMaterial({ color: 0x263f31, roughness: 1 });
    for (let i = 0; i < 28; i += 1) {
      const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.18;
      const radius = 8 + (i % 6) * 2.2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (i % 3 === 0) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + (i % 4) * 0.12, 0), rockMaterial);
        rock.position.set(x, 0.55, z);
        rock.scale.y = 0.65;
        rock.castShadow = true;
        terrainObjects.add(rock);
      } else {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 7), rockMaterial);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.7, 8), treeMaterial);
        trunk.position.set(x, 1.1, z);
        crown.position.set(x, 3.1, z);
        trunk.castShadow = true;
        crown.castShadow = true;
        terrainObjects.add(trunk, crown);
      }
    }
    scene.add(terrainObjects);

    const player = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.42, 0.85, 5, 10),
      new THREE.MeshStandardMaterial({ color: 0x25e0a1, roughness: 0.7 }),
    );
    body.position.y = 1.15;
    body.castShadow = true;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xd8a77d, roughness: 0.8 }),
    );
    head.position.y = 2.12;
    head.castShadow = true;
    player.add(body, head);
    scene.add(player);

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
          ? new THREE.DodecahedronGeometry(0.55, 0)
          : new THREE.OctahedronGeometry(0.55, 0);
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

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const target = new THREE.Vector3();
    let pendingNode: ResourceNode | null = null;
    let isMoving = false;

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
        target.copy(node.position);
        isMoving = true;
        return;
      }

      const groundHit = raycaster.intersectObject(ground, false)[0];
      if (groundHit) {
        pendingNode = null;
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

      if (isMoving) {
        const direction = target.clone().sub(player.position);
        direction.y = 0;
        const distance = direction.length();
        if (distance > 0.18) {
          direction.normalize();
          player.position.addScaledVector(direction, delta * 3.2);
          player.rotation.y = Math.atan2(direction.x, direction.z);
          body.rotation.z = Math.sin(elapsed * 10) * 0.05;
        } else {
          isMoving = false;
          body.rotation.z = 0;
          if (pendingNode && !pendingNode.collected) {
            pendingNode.collected = true;
            const mesh = resourceMeshes.find((item) => nodeByMesh.get(item) === pendingNode);
            if (mesh) mesh.visible = false;
            onCollectRef.current(pendingNode.type);
            pendingNode = null;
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
  }, []);

  return (
    <div className="world-scene" ref={mountRef}>
      <div className="world-instruction">Klik atau tap tanah untuk berjalan • Tap sumber daya untuk mengumpulkan</div>
    </div>
  );
}
