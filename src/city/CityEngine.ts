import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { CitySnapshot, CityTheme, DistrictType } from '../../shared/types.ts';
import { CITY_THEMES } from './themes.ts';
import { createGroundTexture, getGlowSpriteTexture } from './textures.ts';
import { createCityBuilding, type CityBuildingInstance } from './BuildingFactory.ts';
import { TrafficSystem } from './TrafficSystem.ts';

export interface HoverInfo {
  buildingId: string;
  district: DistrictType;
  screenX: number;
  screenY: number;
}

export interface CityEngineCallbacks {
  onSelect: (buildingId: string | null, district: DistrictType | null) => void;
  onHover: (info: HoverInfo | null) => void;
}

const NETWORK_SLOTS: [number, number][] = [
  // Block grid on the left side of the central boulevard (x < 1.5)
  [-11.8, -11.4], [-7.2, -11.4], [-2.5, -11.4],
  [-11.8, -7.2],  [-7.2, -7.2],  [-2.5, -7.2],
  [-11.8, -2.4],  [-7.2, -2.4],  [-2.5, -2.4],
  [-11.8, 2.4],   [-7.2, 2.4],   [-2.5, 2.4],
  [-11.8, 7.2],   [-7.2, 7.2],   [-2.5, 7.2],
  [-11.8, 11.4],  [-7.2, 11.4],  [-2.5, 11.4],
];

const STORAGE_SLOTS: [number, number][] = [
  // Monumental skyline avenue on the right side (x > 4.0)
  [5.4, -10.8],  [10.8, -10.8],
  [5.4, -6.2],   [10.8, -6.2],
  [5.4, -1.8],   [10.8, -1.8],
  [5.4, 2.6],    [10.8, 2.6],
  [5.4, 7.0],    [10.8, 7.0],
  [5.4, 11.2],   [10.8, 11.2],
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export class CityEngine {
  private container: HTMLElement;
  private callbacks: CityEngineCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private controls: OrbitControls;

  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private islandGroup = new THREE.Group();
  private islandTopMesh!: THREE.Mesh;
  private islandBaseMesh!: THREE.Mesh;
  private underGlowMesh!: THREE.Mesh;
  private particles!: THREE.Points;

  private buildingsGroup = new THREE.Group();
  private buildings = new Map<string, CityBuildingInstance>();
  private trafficSystem: TrafficSystem;

  private selectionRing: THREE.Mesh;
  private hoverRing: THREE.Mesh;
  private selectedId: string | null = null;
  private hoveredId: string | null = null;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-99, -99);
  private pointerClient = { x: 0, y: 0 };
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };

  private currentTheme: CityTheme = 'cyber-night';
  private lastSnapshot: CitySnapshot | null = null;
  private clock = new THREE.Clock();
  private rafId = 0;
  private autoRotate = false;

  // Smooth camera transition
  private cameraTargetGoal: THREE.Vector3 | null = null;
  private cameraPosGoal: THREE.Vector3 | null = null;

  constructor(container: HTMLElement, callbacks: CityEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();

    // Crisp low-FOV isometric-style perspective camera
    this.camera = new THREE.PerspectiveCamera(30, width / height, 0.5, 220);
    this.camera.position.set(29, 25, 29);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Post-processing with selective bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.72, 0.55, 0.32);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2.15;
    this.controls.minPolarAngle = 0.25;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 78;
    this.controls.target.set(0, 2.2, 0);
    this.controls.autoRotateSpeed = 0.45;

    // Lights
    this.ambientLight = new THREE.AmbientLight(0x1e2c4a, 0.9);
    this.hemiLight = new THREE.HemisphereLight(0x4cc9f0, 0x0b1021, 0.65);

    this.keyLight = new THREE.DirectionalLight(0xcce8ff, 1.9);
    this.keyLight.position.set(24, 38, 18);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 110;
    const d = 22;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;

    this.rimLight = new THREE.DirectionalLight(0x9b5de5, 1.25);
    this.rimLight.position.set(-28, 18, -22);

    this.scene.add(this.ambientLight, this.hemiLight, this.keyLight, this.rimLight);

    // Island foundation, buildings, traffic, atmospheric dust
    this.buildIsland();
    this.buildAmbientParticles();
    this.scene.add(this.islandGroup);
    this.scene.add(this.buildingsGroup);

    this.trafficSystem = new TrafficSystem();
    this.scene.add(this.trafficSystem.root);

    // Selection & hover floor rings
    const ringGeo = new THREE.RingGeometry(1.55, 1.8, 4);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.rotateY(Math.PI / 4);

    this.selectionRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      }),
    );
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.hoverRing = new THREE.Mesh(
      ringGeo.clone(),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      }),
    );
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);

    this.setTheme('cyber-night');
    this.bindEvents();
    this.animate();
  }

  private buildIsland(): void {
    const palette = CITY_THEMES[this.currentTheme];
    const groundTex = createGroundTexture(palette);

    // Top city deck
    const topGeo = new THREE.BoxGeometry(30, 0.5, 30);
    const sideMat = new THREE.MeshStandardMaterial({
      color: palette.islandSide,
      roughness: 0.5,
      metalness: 0.65,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: groundTex.map,
      emissiveMap: groundTex.emissiveMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.15,
      roughness: 0.55,
      metalness: 0.35,
    });

    this.islandTopMesh = new THREE.Mesh(topGeo, [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    this.islandTopMesh.position.y = -0.25;
    this.islandTopMesh.receiveShadow = true;
    this.islandGroup.add(this.islandTopMesh);

    // Stepped metallic underside chassis (floating diorama plinth)
    const baseGeo = new THREE.CylinderGeometry(20.2, 16.5, 2.2, 4);
    baseGeo.rotateY(Math.PI / 4);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0b1224,
      roughness: 0.45,
      metalness: 0.72,
    });
    this.islandBaseMesh = new THREE.Mesh(baseGeo, baseMat);
    this.islandBaseMesh.position.y = -1.6;
    this.islandGroup.add(this.islandBaseMesh);

    // Luminous cyan rim rail around the floating island
    const railGeo = new THREE.BoxGeometry(30.35, 0.14, 30.35);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.6,
    });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.y = -0.42;
    this.islandGroup.add(rail);

    // Subtle plasma halo underneath the floating island
    const glowPlane = new THREE.PlaneGeometry(42, 42);
    glowPlane.rotateX(-Math.PI / 2);
    const glowMat = new THREE.MeshBasicMaterial({
      map: getGlowSpriteTexture(),
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.underGlowMesh = new THREE.Mesh(glowPlane, glowMat);
    this.underGlowMesh.position.y = -3.1;
    this.islandGroup.add(this.underGlowMesh);

    // District glowing ground beacons (subtle corner signs)
    const addZoneSign = (text: string, color: string, pos: THREE.Vector3) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 96;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = 'rgba(5, 10, 24, 0.75)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(8, 12, 496, 72, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = '700 28px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 50);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.92 }),
      );
      sprite.scale.set(6.2, 1.15, 1);
      sprite.position.copy(pos);
      this.islandGroup.add(sprite);
    };

    addZoneSign('AĞ ÇEKİRDEĞİ BÖLGESİ', '#22d3ee', new THREE.Vector3(-7.0, 0.95, 14.3));
    addZoneSign('DEPOLAMA GÖKDELENLERİ', '#f59e0b', new THREE.Vector3(8.2, 0.95, 14.3));
  }

  private buildAmbientParticles(): void {
    const count = 240;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 68;
      positions[i * 3 + 1] = -2 + Math.random() * 28;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 68;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: getGlowSpriteTexture(),
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particles = new THREE.Points(geo, mat);
    this.scene.add(this.particles);
  }

  public setTheme(themeId: CityTheme): void {
    this.currentTheme = themeId;
    const p = CITY_THEMES[themeId];

    this.scene.background = new THREE.Color(p.background);
    this.scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);

    this.ambientLight.color.setHex(p.ambientColor);
    this.ambientLight.intensity = p.ambientIntensity;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.keyLight.color.setHex(p.keyLightColor);
    this.keyLight.intensity = p.keyLightIntensity;
    this.rimLight.color.setHex(p.rimLightColor);
    this.rimLight.intensity = p.rimLightIntensity;

    this.bloomPass.strength = p.bloomStrength;
    this.bloomPass.radius = p.bloomRadius;
    this.bloomPass.threshold = p.bloomThreshold;

    // Refresh ground texture for theme
    const groundTex = createGroundTexture(p);
    const mats = this.islandTopMesh.material as THREE.MeshStandardMaterial[];
    mats[2].map?.dispose();
    mats[2].emissiveMap?.dispose();
    mats[2].map = groundTex.map;
    mats[2].emissiveMap = groundTex.emissiveMap;
    mats[2].emissiveIntensity = p.isLight ? 0.15 : 1.15;
    mats[2].needsUpdate = true;

    for (const idx of [0, 1, 3, 4, 5]) {
      mats[idx].color.setHex(p.islandSide);
    }
    (this.islandBaseMesh.material as THREE.MeshStandardMaterial).color.setHex(
      p.isLight ? 0x9eb4cb : 0x0b1224,
    );
    (this.underGlowMesh.material as THREE.MeshBasicMaterial).opacity = p.isLight ? 0.05 : 0.22;
    (this.particles.material as THREE.PointsMaterial).opacity = p.isLight ? 0.12 : 0.48;

    // Rebuild buildings to apply light/dark facade textures if snapshot exists
    if (this.lastSnapshot) {
      this.clearAllBuildings();
      this.updateSnapshot(this.lastSnapshot);
    }
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled;
  }

  public resetCamera(): void {
    this.cameraPosGoal = new THREE.Vector3(29, 25, 29);
    this.cameraTargetGoal = new THREE.Vector3(0, 2.2, 0);
  }

  public focusBuilding(buildingId: string): void {
    const b = this.buildings.get(buildingId);
    if (!b) return;
    this.selectedId = buildingId;
    const focusY = Math.min(8, b.currentHeight * 0.6 + 1.2);
    this.cameraTargetGoal = new THREE.Vector3(b.position.x, focusY, b.position.z);
    this.cameraPosGoal = new THREE.Vector3(
      b.position.x + 13.5,
      focusY + 11.5,
      b.position.z + 13.5,
    );
  }

  public setSelected(buildingId: string | null): void {
    this.selectedId = buildingId;
  }

  private clearAllBuildings(): void {
    for (const b of this.buildings.values()) {
      this.buildingsGroup.remove(b.group);
    }
    this.buildings.clear();
  }

  public updateSnapshot(snapshot: CitySnapshot): void {
    this.lastSnapshot = snapshot;
    const isLight = CITY_THEMES[this.currentTheme].isLight;
    const activeIds = new Set<string>();

    // 1. Sync Network App Buildings
    snapshot.apps.slice(0, NETWORK_SLOTS.length).forEach((app, idx) => {
      activeIds.add(app.id);
      const [x, z] = NETWORK_SLOTS[idx];
      const targetHeight = Math.min(
        10.5,
        Math.max(1.5, 1.55 + Math.log2(app.connectionCount + 1) * 1.35 + Math.log10(app.estimatedTrafficKbps + 2) * 1.05),
      );
      const activity = Math.min(1, 0.25 + app.estimatedTrafficKbps / 1800);

      let b = this.buildings.get(app.id);
      if (!b) {
        const footprint = 1.65 + (hashString(app.id) % 5) * 0.14;
        b = createCityBuilding({
          id: app.id,
          district: 'network',
          category: app.category,
          position: new THREE.Vector3(x, 0, z),
          footprint,
          initialHeight: 0.35,
          variant: hashString(app.id) % 6,
          isLightTheme: isLight,
        });
        this.buildings.set(app.id, b);
        this.buildingsGroup.add(b.group);
      }

      b.targetHeight = targetHeight;
      b.hasAlert = app.hasAlert;
      b.activity = activity;
      b.alarmGroup.visible = app.hasAlert;
      if (!app.hasAlert) {
        b.alarmLight.intensity = 0;
      }
    });

    // 2. Sync Storage Skyscrapers
    const maxFolderSize = Math.max(...snapshot.folders.map((f) => f.sizeBytes), 1024 * 1024);
    snapshot.folders.slice(0, STORAGE_SLOTS.length).forEach((folder, idx) => {
      activeIds.add(folder.id);
      const [x, z] = STORAGE_SLOTS[idx];
      const ratio = Math.pow(folder.sizeBytes / maxFolderSize, 0.42);
      const targetHeight = Math.min(12.8, Math.max(1.8, 1.8 + ratio * 10.6));

      let b = this.buildings.get(folder.id);
      if (!b) {
        const footprint = 2.05 + ratio * 0.7;
        b = createCityBuilding({
          id: folder.id,
          district: 'storage',
          category: 'storage',
          position: new THREE.Vector3(x, 0, z),
          footprint,
          initialHeight: 0.4,
          variant: hashString(folder.id) % 6,
          isLightTheme: isLight,
        });
        this.buildings.set(folder.id, b);
        this.buildingsGroup.add(b.group);
      }

      b.targetHeight = targetHeight;
      b.hasAlert = false;
      b.activity = folder.isScanning ? 0.95 : 0.4 + ratio * 0.5;
    });

    // Remove buildings no longer present
    for (const [id, b] of this.buildings.entries()) {
      if (!activeIds.has(id)) {
        this.buildingsGroup.remove(b.group);
        this.buildings.delete(id);
      }
    }

    // Update anchor heights & sync sky traffic routes
    for (const b of this.buildings.values()) {
      b.anchorWorld.set(b.position.x, 0.36 + b.targetHeight + 1.0, b.position.z);
    }
    this.trafficSystem.syncRoutes(snapshot.apps, this.buildings, isLight);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerClient = { x: e.clientX, y: e.clientY };

    if (
      Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 5
    ) {
      this.isDragging = true;
    }

    this.performHoverRaycast();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.isDragging = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    // Cancel camera tween if user manually interacts
    this.cameraPosGoal = null;
    this.cameraTargetGoal = null;
  };

  private handlePointerUp = (): void => {
    if (this.isDragging) return;
    const hit = this.raycastBuilding();
    if (hit) {
      this.selectedId = hit.buildingId;
      this.callbacks.onSelect(hit.buildingId, hit.district);
    } else {
      this.selectedId = null;
      this.callbacks.onSelect(null, null);
    }
  };

  private handlePointerLeave = (): void => {
    this.hoveredId = null;
    this.hoverRing.visible = false;
    this.callbacks.onHover(null);
  };

  private raycastBuilding(): { buildingId: string; district: DistrictType } | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.buildingsGroup.children, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        if (obj.userData?.buildingId) {
          return {
            buildingId: obj.userData.buildingId as string,
            district: obj.userData.district as DistrictType,
          };
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  private performHoverRaycast(): void {
    const hit = this.raycastBuilding();
    if (hit) {
      this.hoveredId = hit.buildingId;
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onHover({
        buildingId: hit.buildingId,
        district: hit.district,
        screenX: this.pointerClient.x,
        screenY: this.pointerClient.y,
      });
    } else {
      if (this.hoveredId !== null) {
        this.hoveredId = null;
        this.renderer.domElement.style.cursor = 'grab';
        this.callbacks.onHover(null);
      }
    }
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const isLight = CITY_THEMES[this.currentTheme].isLight;

    // Smooth camera focus tween
    if (this.cameraPosGoal && this.cameraTargetGoal) {
      this.camera.position.lerp(this.cameraPosGoal, 1 - Math.exp(-5 * dt));
      this.controls.target.lerp(this.cameraTargetGoal, 1 - Math.exp(-5 * dt));
      if (
        this.camera.position.distanceTo(this.cameraPosGoal) < 0.08 &&
        this.controls.target.distanceTo(this.cameraTargetGoal) < 0.08
      ) {
        this.cameraPosGoal = null;
        this.cameraTargetGoal = null;
      }
    }

    this.controls.update();

    // Animate buildings smoothly
    for (const b of this.buildings.values()) {
      b.currentHeight += (b.targetHeight - b.currentHeight) * (1 - Math.exp(-4.5 * dt));
      b.towerPivot.scale.y = Math.max(0.2, b.currentHeight);
      b.rooftopGroup.position.y = 0.36 + b.currentHeight;
      b.anchorWorld.set(b.position.x, 0.36 + b.currentHeight + 1.0, b.position.z);

      // Living rooftop halo ring
      const pulse = 1 + Math.sin(elapsed * (2.2 + b.activity * 2.5) + b.position.x) * 0.08;
      b.haloRing.scale.set(pulse, pulse, 1);
      b.haloRing.rotation.z = elapsed * 0.4;

      // Subtle living window shimmer
      if (!isLight) {
        b.towerMat.emissiveIntensity =
          1.0 + b.activity * 0.45 + Math.sin(elapsed * 2.0 + b.position.z) * 0.08;
      }

      // Red Siren Alarm animation!
      if (b.hasAlert) {
        b.alarmBeamGroup.rotation.y = elapsed * 5.2;
        const sirenFlash = 0.5 + 0.5 * Math.sin(elapsed * 12);
        b.alarmDomeMat.emissiveIntensity = 1.8 + sirenFlash * 3.2;
        b.alarmLight.intensity = 3.5 + sirenFlash * 6.5;

        const waveCycle = (elapsed * 1.15) % 1;
        const scale = 1 + waveCycle * 4.2;
        b.alarmWave.scale.set(scale, scale, 1);
        b.alarmWaveMat.opacity = (1 - waveCycle) * 0.85;

        b.trimMat.emissive.setHex(sirenFlash > 0.5 ? 0xff2a4b : 0xff758f);
        b.trimMat.emissiveIntensity = 2.4;
      }
    }

    // Update selection & hover indicator rings
    const sel = this.selectedId ? this.buildings.get(this.selectedId) : null;
    if (sel) {
      this.selectionRing.visible = true;
      this.selectionRing.position.set(sel.position.x, 0.08, sel.position.z);
      const s = (sel.baseFootprint * 0.78) * (1 + Math.sin(elapsed * 4) * 0.04);
      this.selectionRing.scale.set(s, s, 1);
    } else {
      this.selectionRing.visible = false;
    }

    const hov = this.hoveredId && this.hoveredId !== this.selectedId
      ? this.buildings.get(this.hoveredId)
      : null;
    if (hov) {
      this.hoverRing.visible = true;
      this.hoverRing.position.set(hov.position.x, 0.07, hov.position.z);
      const s = hov.baseFootprint * 0.76;
      this.hoverRing.scale.set(s, s, 1);
    } else {
      this.hoverRing.visible = false;
    }

    // Drift ambient dust particles gently
    this.particles.rotation.y = elapsed * 0.025;

    // Update sky traffic & street lights
    this.trafficSystem.update(dt, elapsed);

    this.composer.render();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    this.controls.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
