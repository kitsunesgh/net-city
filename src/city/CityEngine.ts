import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CitySnapshot, CityTheme, DistrictType } from '../../shared/types.ts';
import { CATEGORY_STYLES, CITY_THEMES } from './themes.ts';
import { createCityGroundTexture, createLabelSprite } from './textures.ts';
import { createCityBuilding, type CityBuildingInstance } from './BuildingFactory.ts';
import { TrafficSystem } from './TrafficSystem.ts';
import { formatBytes } from '../utils/format.ts';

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

// 1. Apps District (Top-left downtown office blocks, z < -1.5, x < 2.2)
const APP_SLOTS: [number, number][] = [
  [-12.2, -12.2], [-7.4, -12.2], [-2.2, -12.2], [1.6, -12.2],
  [-12.2, -8.8],  [-7.4, -8.8],  [-2.2, -8.8],  [1.6, -8.8],
  [-12.2, -4.6],  [-7.4, -4.6],  [-2.2, -4.6],  [1.6, -4.6],
  [-12.2, -2.0],  [-7.4, -2.0],  [-2.2, -2.0],
];

// 2. Modem / Router stands right at the central roundabout (x = -3.1, z = 0)
const ROUTER_SLOT: [number, number] = [-3.1, 0.0];

// 3. LAN Devices Neighborhood (Bottom-left residential blocks around the Modem, z > 2.2, x < 2.2)
const LAN_SLOTS: [number, number][] = [
  [-7.2, 3.8],   [-2.2, 3.8],   [1.4, 3.8],
  [-12.2, 5.4],  [-7.2, 6.4],   [-2.2, 6.4],   [1.4, 6.4],
  [-12.2, 9.8],  [-7.2, 9.8],   [-2.2, 9.8],   [1.4, 9.8],
  [-12.2, 13.0], [-7.2, 13.0],  [-2.2, 13.0],
];

// 4. Storage Warehouses across the blue canal (x > 6.8)
const STORAGE_SLOTS: [number, number][] = [
  [7.6, -12.0], [12.4, -12.0],
  [7.6, -6.4],  [12.4, -6.4],
  [7.6, -2.0],  [12.4, -2.0],
  [7.6, 3.4],   [12.4, 3.4],
  [7.6, 9.2],   [12.4, 9.2],
  [7.6, 13.2],  [12.4, 13.2],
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
  private controls: OrbitControls;

  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;

  private islandGroup = new THREE.Group();
  private islandTopMesh!: THREE.Mesh;
  private islandPlinthMesh!: THREE.Mesh;
  private islandSoilMesh!: THREE.Mesh;
  private propsGroup = new THREE.Group();
  private zoneSignsGroup = new THREE.Group();

  private buildingsGroup = new THREE.Group();
  private buildings = new Map<string, CityBuildingInstance>();
  private trafficSystem: TrafficSystem;

  private selectionRing: THREE.Mesh;
  private hoverRing: THREE.Mesh;
  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private showAllLabels = false;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-99, -99);
  private pointerClient = { x: 0, y: 0 };
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };

  private currentTheme: CityTheme = 'daylight';
  private lastSnapshot: CitySnapshot | null = null;
  private clock = new THREE.Clock();
  private rafId = 0;

  private cameraTargetGoal: THREE.Vector3 | null = null;
  private cameraPosGoal: THREE.Vector3 | null = null;

  constructor(container: HTMLElement, callbacks: CityEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();

    // Crisp architectural isometric-vantage camera
    this.camera = new THREE.PerspectiveCamera(28, width / height, 0.5, 220);
    this.camera.position.set(30, 27, 32);

    // Direct clean renderer — NO neon bloom glare!
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2.18;
    this.controls.minPolarAngle = 0.24;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 82;
    this.controls.target.set(-0.5, 1.8, 0.5);
    this.controls.autoRotateSpeed = 0.35;

    // Natural sunlight & architectural sky fill
    this.ambientLight = new THREE.AmbientLight(0xf4f7fb, 0.72);
    this.hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x8fa382, 0.85);

    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 2.15);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 115;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;

    this.fillLight = new THREE.DirectionalLight(0xb7d4f2, 0.55);
    this.fillLight.position.set(-24, 18, -22);

    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight, this.fillLight);

    this.buildIsland();
    this.buildCityParksAndBridges();
    this.scene.add(this.islandGroup);
    this.scene.add(this.propsGroup);
    this.scene.add(this.zoneSignsGroup);
    this.scene.add(this.buildingsGroup);

    this.trafficSystem = new TrafficSystem();
    this.scene.add(this.trafficSystem.root);

    // Subtle crisp architectural ground selection brackets
    const ringGeo = new THREE.RingGeometry(1.5, 1.72, 4);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.rotateY(Math.PI / 4);

    this.selectionRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x2563eb,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.hoverRing = new THREE.Mesh(
      ringGeo.clone(),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      }),
    );
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);

    this.setTheme('daylight');
    this.bindEvents();
    this.animate();
  }

  private buildIsland(): void {
    const palette = CITY_THEMES[this.currentTheme];
    const groundMap = createCityGroundTexture(palette);

    const sideMat = new THREE.MeshStandardMaterial({
      color: palette.plinthSide,
      roughness: 0.85,
      metalness: 0.05,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: groundMap,
      roughness: 0.88,
      metalness: 0.04,
    });

    this.islandTopMesh = new THREE.Mesh(new THREE.BoxGeometry(32, 0.55, 32), [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    this.islandTopMesh.position.y = -0.275;
    this.islandTopMesh.receiveShadow = true;
    this.islandGroup.add(this.islandTopMesh);

    // Physical architectural maquette layered stone/earth base
    this.islandPlinthMesh = new THREE.Mesh(
      new THREE.BoxGeometry(31.8, 0.9, 31.8),
      new THREE.MeshStandardMaterial({ color: palette.plinthSide, roughness: 0.9 }),
    );
    this.islandPlinthMesh.position.y = -1.0;
    this.islandGroup.add(this.islandPlinthMesh);

    this.islandSoilMesh = new THREE.Mesh(
      new THREE.BoxGeometry(31.2, 1.1, 31.2),
      new THREE.MeshStandardMaterial({ color: palette.plinthSoil, roughness: 0.95 }),
    );
    this.islandSoilMesh.position.y = -2.0;
    this.islandGroup.add(this.islandSoilMesh);
  }

  private buildCityParksAndBridges(): void {
    // Low-poly park & street trees!
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.95 });
    const leafMatA = new THREE.MeshStandardMaterial({ color: 0x4f8a4b, roughness: 0.85 });
    const leafMatB = new THREE.MeshStandardMaterial({ color: 0x629e57, roughness: 0.85 });
    const leafMatC = new THREE.MeshStandardMaterial({ color: 0x3f7543, roughness: 0.85 });

    const treeCoords: [number, number, number][] = [
      // Park grove near LAN neighborhood
      [-12.6, 2.2, 1.0], [-11.4, 2.6, 0.85], [-10.3, 2.1, 1.1],
      [-12.2, 3.4, 0.9], [-10.8, 3.5, 0.8],
      // Canal bank promenade trees
      [2.6, -13.4, 0.95], [2.6, -10.0, 0.9], [2.6, -3.4, 1.0],
      [2.6, 2.2, 0.95], [2.6, 5.4, 0.85], [2.6, 11.4, 1.0],
      [5.4, -13.6, 0.9], [5.4, -4.4, 0.95], [5.4, 1.8, 0.85], [5.4, 11.2, 1.0],
      // Roundabout park trees around Modem plaza
      [-4.2, -0.7, 0.72], [-2.0, 0.8, 0.72],
      // City perimeter trees
      [-14.6, -13.8, 1.05], [-14.6, -7.2, 0.9], [-14.6, 1.4, 0.95], [-14.6, 12.6, 1.0],
      [14.6, -13.8, 0.95], [14.6, 0.6, 0.9], [14.6, 13.8, 1.05],
    ];

    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.55, 6);
    const pineGeo = new THREE.ConeGeometry(0.46, 1.15, 7);
    const roundGeo = new THREE.DodecahedronGeometry(0.44, 0);

    treeCoords.forEach(([x, z, scale], i) => {
      const tree = new THREE.Group();
      tree.position.set(x, 0, z);
      tree.scale.setScalar(scale);

      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 0.27;
      trunk.castShadow = true;
      tree.add(trunk);

      const leafMat = i % 3 === 0 ? leafMatA : i % 3 === 1 ? leafMatB : leafMatC;
      const foliage =
        i % 2 === 0
          ? new THREE.Mesh(pineGeo, leafMat)
          : new THREE.Mesh(roundGeo, leafMat);
      foliage.position.y = i % 2 === 0 ? 0.95 : 0.82;
      foliage.castShadow = true;
      foliage.receiveShadow = true;
      tree.add(foliage);

      this.propsGroup.add(tree);
    });

    // Architectural Bridges spanning the blue canal at the 3 horizontal roads
    const bridgeRailMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.7 });
    const canalCenterX = (643 / 1024 - 0.5) * 32; // ~4.09
    const bridgeZ = [260, 510, 764].map((px) => (px / 1024 - 0.5) * 32);

    for (const bz of bridgeZ) {
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.26, 0.12), bridgeRailMat);
        rail.position.set(canalCenterX, 0.14, bz + side * 0.62);
        rail.castShadow = true;
        this.propsGroup.add(rail);
      }
    }
  }

  private rebuildZoneSigns(isNight: boolean): void {
    while (this.zoneSignsGroup.children.length > 0) {
      this.zoneSignsGroup.remove(this.zoneSignsGroup.children[0]);
    }

    const signs: { title: string; sub: string; hex: string; pos: THREE.Vector3 }[] = [
      {
        title: 'Uygulamalar Merkezi',
        sub: 'Bu Bilgisayardaki Açık Programlar',
        hex: '#2563eb',
        pos: new THREE.Vector3(-7.4, 0.85, -14.8),
      },
      {
        title: 'Yerel Ağ Mahallesi',
        sub: 'Modem & Wi-Fi / LAN Cihazları',
        hex: '#16a34a',
        pos: new THREE.Vector3(-7.4, 0.85, 15.1),
      },
      {
        title: 'Depolama Bölgesi',
        sub: 'Disk Klasörleri',
        hex: '#b45309',
        pos: new THREE.Vector3(10.0, 0.85, 15.1),
      },
    ];

    for (const s of signs) {
      const sprite = createLabelSprite(s.title, s.sub, s.hex, isNight);
      sprite.scale.set(5.4, 1.25, 1);
      sprite.position.copy(s.pos);
      this.zoneSignsGroup.add(sprite);
    }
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
    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunLight.position.set(...p.sunPos);
    this.fillLight.color.setHex(p.fillColor);
    this.fillLight.intensity = p.fillIntensity;

    // Refresh ground texture
    const groundMap = createCityGroundTexture(p);
    const mats = this.islandTopMesh.material as THREE.MeshStandardMaterial[];
    mats[2].map?.dispose();
    mats[2].map = groundMap;
    mats[2].needsUpdate = true;

    for (const idx of [0, 1, 3, 4, 5]) {
      mats[idx].color.setHex(p.plinthSide);
    }
    (this.islandPlinthMesh.material as THREE.MeshStandardMaterial).color.setHex(p.plinthSide);
    (this.islandSoilMesh.material as THREE.MeshStandardMaterial).color.setHex(p.plinthSoil);

    this.rebuildZoneSigns(p.isNight);
    this.trafficSystem.rebuildTheme(p.isNight);

    if (this.lastSnapshot) {
      this.clearAllBuildings();
      this.updateSnapshot(this.lastSnapshot);
    }
  }

  public setShowLabels(showAll: boolean): void {
    this.showAllLabels = showAll;
    this.refreshLabelVisibility();
  }

  private refreshLabelVisibility(): void {
    for (const b of this.buildings.values()) {
      const isKeyLandmark = b.district === 'lan'; // Always show LAN device & Modem names!
      const isFocused = b.id === this.selectedId || b.id === this.hoveredId;
      b.labelSprite.visible = this.showAllLabels || isKeyLandmark || isFocused;
      (b.labelSprite.material as THREE.SpriteMaterial).depthTest = !isFocused;
    }
  }

  private syncBuildingLabel(
    b: CityBuildingInstance,
    nextTitle: string,
    nextSub: string,
    isNight: boolean,
  ): void {
    if (b.labelTitle === nextTitle && b.labelSub === nextSub) return;
    const prevY = b.labelSprite.position.y;
    b.rooftopGroup.remove(b.labelSprite);
    (b.labelSprite.material as THREE.SpriteMaterial).map?.dispose();
    (b.labelSprite.material as THREE.SpriteMaterial).dispose();

    const accent = CATEGORY_STYLES[b.category].accentHex;
    const fresh = createLabelSprite(nextTitle, nextSub, accent, isNight);
    fresh.position.y = prevY;
    b.rooftopGroup.add(fresh);
    b.labelSprite = fresh;
    b.labelTitle = nextTitle;
    b.labelSub = nextSub;
  }

  public setAutoRotate(enabled: boolean): void {
    this.controls.autoRotate = enabled;
  }

  public resetCamera(): void {
    this.cameraPosGoal = new THREE.Vector3(30, 27, 32);
    this.cameraTargetGoal = new THREE.Vector3(-0.5, 1.8, 0.5);
  }

  public focusBuilding(buildingId: string): void {
    const b = this.buildings.get(buildingId);
    if (!b) return;
    this.selectedId = buildingId;
    this.trafficSystem.setFocus(buildingId);
    this.refreshLabelVisibility();
    const focusY = Math.min(6.5, b.currentHeight * 0.55 + 1.0);
    this.cameraTargetGoal = new THREE.Vector3(b.position.x, focusY, b.position.z);
    this.cameraPosGoal = new THREE.Vector3(
      b.position.x + 13.5,
      focusY + 11.5,
      b.position.z + 14.0,
    );
  }

  public setSelected(buildingId: string | null): void {
    this.selectedId = buildingId;
    this.trafficSystem.setFocus(buildingId);
    this.refreshLabelVisibility();
  }

  private clearAllBuildings(): void {
    for (const b of this.buildings.values()) {
      this.buildingsGroup.remove(b.group);
    }
    this.buildings.clear();
  }

  public updateSnapshot(snapshot: CitySnapshot): void {
    this.lastSnapshot = snapshot;
    const isNight = CITY_THEMES[this.currentTheme].isNight;
    const activeIds = new Set<string>();

    // 1. Sync Apps District (Active internet programs on this PC)
    snapshot.apps.slice(0, APP_SLOTS.length).forEach((app, idx) => {
      activeIds.add(app.id);
      const [x, z] = APP_SLOTS[idx];
      const targetHeight = Math.min(
        8.6,
        Math.max(1.4, 1.5 + Math.log2(app.connectionCount + 1) * 1.15),
      );
      const labelSub = `${app.connectionCount} bağl.${app.connectedServices[0] ? ` · ${app.connectedServices[0]}` : ''}`;

      let b = this.buildings.get(app.id);
      if (!b) {
        b = createCityBuilding({
          id: app.id,
          district: 'apps',
          category: app.category,
          labelTitle: app.displayName,
          labelSub,
          position: new THREE.Vector3(x, 0, z),
          footprint: 1.6 + (hashString(app.id) % 3) * 0.16,
          initialHeight: 0.4,
          variant: hashString(app.id) % 6,
          isNight,
        });
        this.buildings.set(app.id, b);
        this.buildingsGroup.add(b.group);
      } else {
        this.syncBuildingLabel(b, app.displayName, labelSub, isNight);
      }

      b.targetHeight = targetHeight;
      b.hasAlert = app.hasAlert;
      b.alarmGroup.visible = app.hasAlert;
    });

    // 2. Sync LAN Devices (Router at center roundabout + real Wi-Fi/LAN devices around it)
    let lanSlotIdx = 0;
    for (const dev of snapshot.lanDevices) {
      let coords: [number, number];
      if (dev.isGateway) {
        coords = ROUTER_SLOT;
      } else {
        if (lanSlotIdx >= LAN_SLOTS.length) continue;
        coords = LAN_SLOTS[lanSlotIdx++];
      }

      activeIds.add(dev.id);
      const [x, z] = coords;
      const targetHeight = dev.isGateway ? 3.8 : dev.isSelf ? 2.5 : 1.55 + (hashString(dev.id) % 3) * 0.35;
      const cat = dev.isGateway ? 'router' : 'lan-device';
      const labelTitle = dev.displayName;
      const labelSub = dev.latencyMs !== null ? `${dev.ip} · ${dev.latencyMs}ms` : dev.ip;

      let b = this.buildings.get(dev.id);
      if (!b) {
        b = createCityBuilding({
          id: dev.id,
          district: 'lan',
          category: cat,
          labelTitle,
          labelSub,
          position: new THREE.Vector3(x, 0, z),
          footprint: dev.isGateway ? 1.85 : dev.isSelf ? 1.75 : 1.45,
          initialHeight: 0.35,
          variant: hashString(dev.id) % 6,
          isNight,
          isSelfPc: dev.isSelf,
        });
        this.buildings.set(dev.id, b);
        this.buildingsGroup.add(b.group);
      } else {
        this.syncBuildingLabel(b, labelTitle, labelSub, isNight);
      }

      b.targetHeight = targetHeight;
    }

    // 3. Sync Storage Warehouses (Real Disk Folders)
    const maxFolder = Math.max(...snapshot.folders.map((f) => f.sizeBytes), 1024 * 1024);
    snapshot.folders.slice(0, STORAGE_SLOTS.length).forEach((folder, idx) => {
      activeIds.add(folder.id);
      const [x, z] = STORAGE_SLOTS[idx];
      const ratio = Math.pow(folder.sizeBytes / maxFolder, 0.44);
      const targetHeight = Math.min(9.5, Math.max(1.4, 1.4 + ratio * 7.8));
      const labelSub = formatBytes(folder.sizeBytes);

      let b = this.buildings.get(folder.id);
      if (!b) {
        b = createCityBuilding({
          id: folder.id,
          district: 'storage',
          category: 'storage',
          labelTitle: folder.name,
          labelSub,
          position: new THREE.Vector3(x, 0, z),
          footprint: 1.9 + ratio * 0.55,
          initialHeight: 0.35,
          variant: hashString(folder.id) % 6,
          isNight,
        });
        this.buildings.set(folder.id, b);
        this.buildingsGroup.add(b.group);
      } else {
        this.syncBuildingLabel(b, folder.name, labelSub, isNight);
      }

      b.targetHeight = targetHeight;
    });

    // Remove obsolete buildings
    for (const [id, b] of this.buildings.entries()) {
      if (!activeIds.has(id)) {
        this.buildingsGroup.remove(b.group);
        this.buildings.delete(id);
      }
    }

    // Refresh anchor heights & rebuild connection topology
    for (const b of this.buildings.values()) {
      b.anchorWorld.set(b.position.x, 0.24 + b.targetHeight + 0.55, b.position.z);
    }

    this.trafficSystem.syncTopology({
      apps: snapshot.apps,
      lanDevices: snapshot.lanDevices,
      buildings: this.buildings,
    });
    this.refreshLabelVisibility();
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
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerClient = { x: e.clientX, y: e.clientY };

    if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 5) {
      this.isDragging = true;
    }

    this.performHoverRaycast();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.isDragging = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.cameraPosGoal = null;
    this.cameraTargetGoal = null;
  };

  private handlePointerUp = (): void => {
    if (this.isDragging) return;
    const hit = this.raycastBuilding();
    if (hit) {
      this.selectedId = hit.buildingId;
      this.trafficSystem.setFocus(hit.buildingId);
      this.refreshLabelVisibility();
      this.callbacks.onSelect(hit.buildingId, hit.district);
    } else {
      this.selectedId = null;
      this.trafficSystem.setFocus(null);
      this.refreshLabelVisibility();
      this.callbacks.onSelect(null, null);
    }
  };

  private handlePointerLeave = (): void => {
    this.hoveredId = null;
    this.hoverRing.visible = false;
    if (!this.selectedId) {
      this.trafficSystem.setFocus(null);
    }
    this.refreshLabelVisibility();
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
      if (!this.selectedId) {
        this.trafficSystem.setFocus(hit.buildingId);
      }
      this.refreshLabelVisibility();
      this.callbacks.onHover({
        buildingId: hit.buildingId,
        district: hit.district,
        screenX: this.pointerClient.x,
        screenY: this.pointerClient.y,
      });
    } else if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.renderer.domElement.style.cursor = 'grab';
      if (!this.selectedId) {
        this.trafficSystem.setFocus(null);
      }
      this.refreshLabelVisibility();
      this.callbacks.onHover(null);
    }
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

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

    for (const b of this.buildings.values()) {
      b.currentHeight += (b.targetHeight - b.currentHeight) * (1 - Math.exp(-5 * dt));
      b.towerPivot.scale.y = Math.max(0.2, b.currentHeight);
      b.rooftopGroup.position.y = 0.24 + b.currentHeight;
      b.anchorWorld.set(b.position.x, 0.24 + b.currentHeight + 0.55, b.position.z);

      if (b.hasAlert) {
        const pulse = (elapsed * 1.1) % 1;
        const s = 1 + pulse * 3.0;
        b.alarmRing.scale.set(s, s, 1);
        b.alarmRingMat.opacity = (1 - pulse) * 0.7;
        b.alarmBeaconMat.emissiveIntensity = 0.6 + 0.8 * Math.abs(Math.sin(elapsed * 5));
      }
    }

    const sel = this.selectedId ? this.buildings.get(this.selectedId) : null;
    if (sel) {
      this.selectionRing.visible = true;
      this.selectionRing.position.set(sel.position.x, 0.05, sel.position.z);
      const s = sel.baseFootprint * 0.78;
      this.selectionRing.scale.set(s, s, 1);
    } else {
      this.selectionRing.visible = false;
    }

    const hov = this.hoveredId && this.hoveredId !== this.selectedId ? this.buildings.get(this.hoveredId) : null;
    if (hov) {
      this.hoverRing.visible = true;
      this.hoverRing.position.set(hov.position.x, 0.04, hov.position.z);
      const s = hov.baseFootprint * 0.76;
      this.hoverRing.scale.set(s, s, 1);
    } else {
      this.hoverRing.visible = false;
    }

    this.trafficSystem.update(dt, elapsed);
    this.renderer.render(this.scene, this.camera);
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
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
