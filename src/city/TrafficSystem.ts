import * as THREE from 'three';
import type { ExternalHubId, LanDeviceNode, NetworkAppNode } from '../../shared/types.ts';
import type { CityBuildingInstance } from './BuildingFactory.ts';
import { createLabelSprite } from './textures.ts';

interface ExternalHub {
  id: ExternalHubId;
  title: string;
  subtitle: string;
  color: number;
  hex: string;
  group: THREE.Group;
  position: THREE.Vector3;
  label: THREE.Sprite;
}

interface ConnectionLink {
  sourceId: string;
  targetId: string;
  curve: THREE.QuadraticBezierCurve3;
  line: THREE.Line;
  lineMat: THREE.LineBasicMaterial;
  baseColor: number;
  baseOpacity: number;
  packets: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    progress: number;
    speed: number;
    dir: 1 | -1;
  }[];
}

interface CityCar {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  fixedCoord: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  min: number;
  max: number;
}

export class TrafficSystem {
  public readonly root = new THREE.Group();
  private hubsGroup = new THREE.Group();
  private linksGroup = new THREE.Group();
  private carsGroup = new THREE.Group();

  private hubs = new Map<ExternalHubId, ExternalHub>();
  private links: ConnectionLink[] = [];
  private cars: CityCar[] = [];

  private packetGeo = new THREE.SphereGeometry(0.11, 8, 8);
  private focusedBuildingId: string | null = null;
  private isNight = false;

  constructor() {
    this.root.add(this.hubsGroup, this.linksGroup, this.carsGroup);
    this.buildExternalHubs(false);
    this.buildMiniatureCars();
  }

  public rebuildTheme(isNight: boolean): void {
    this.isNight = isNight;
    while (this.hubsGroup.children.length > 0) {
      this.hubsGroup.remove(this.hubsGroup.children[0]);
    }
    this.hubs.clear();
    this.buildExternalHubs(isNight);
  }

  private buildExternalHubs(isNight: boolean): void {
    // Clean, realistic architectural floating cloud/satellite relay markers on the northern horizon
    const configs: {
      id: ExternalHubId;
      title: string;
      subtitle: string;
      color: number;
      hex: string;
      pos: THREE.Vector3;
    }[] = [
      {
        id: 'web',
        title: 'İnternet · Web',
        subtitle: 'Google, HTTPS',
        color: 0x2563eb,
        hex: '#2563eb',
        pos: new THREE.Vector3(-10.5, 9.6, -15.4),
      },
      {
        id: 'cloud',
        title: 'Bulut & CDN',
        subtitle: 'Cloudflare, GitHub, AWS',
        color: 0x0d9488,
        hex: '#0d9488',
        pos: new THREE.Vector3(-3.2, 10.4, -16.2),
      },
      {
        id: 'gaming',
        title: 'Oyun & Medya',
        subtitle: 'Steam, Riot, Discord',
        color: 0x7c3aed,
        hex: '#7c3aed',
        pos: new THREE.Vector3(3.8, 9.8, -15.6),
      },
      {
        id: 'dns',
        title: 'DNS & Yerel',
        subtitle: 'İsim Çözümleme',
        color: 0x475569,
        hex: '#475569',
        pos: new THREE.Vector3(-14.6, 8.6, -6.5),
      },
    ];

    for (const cfg of configs) {
      const group = new THREE.Group();
      group.position.copy(cfg.pos);

      // Clean architectural sphere + subtle metal ring (NO neon bloom!)
      const sphereMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        roughness: 0.35,
        metalness: 0.25,
      });
      const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), sphereMat);
      sphere.castShadow = true;

      const ringMat = new THREE.MeshStandardMaterial({
        color: isNight ? 0x94a3b8 : 0xffffff,
        roughness: 0.4,
        metalness: 0.5,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.04, 8, 28), ringMat);
      ring.rotation.x = Math.PI / 2.5;

      const label = createLabelSprite(cfg.title, cfg.subtitle, cfg.hex, isNight);
      label.position.set(0, 1.15, 0);

      group.add(sphere, ring, label);
      this.hubsGroup.add(group);

      this.hubs.set(cfg.id, {
        id: cfg.id,
        title: cfg.title,
        subtitle: cfg.subtitle,
        color: cfg.color,
        hex: cfg.hex,
        group,
        position: cfg.pos.clone(),
        label,
      });
    }
  }

  private buildMiniatureCars(): void {
    // Realistic miniature painted cars cruising calmly along the asphalt streets
    const islandSize = 32;
    const toWorld = (px: number) => (px / 1024 - 0.5) * islandSize;
    const roadX = [226, 412, 838].map(toWorld);
    const roadZ = [260, 510, 764].map(toWorld);
    const carColors = [0xd9534f, 0x3b82f6, 0xf59e0b, 0x2f855a, 0xf8fafc, 0x64748b];

    const createCarMesh = (color: number) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.14, 0.52),
        new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2 }),
      );
      body.position.y = 0.09;
      body.castShadow = true;

      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.11, 0.28),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }),
      );
      cabin.position.set(0, 0.2, -0.02);
      cabin.castShadow = true;

      g.add(body, cabin);
      return g;
    };

    let idx = 0;
    const spawn = (axis: 'x' | 'z', fixedCoord: number) => {
      const dir: 1 | -1 = idx % 2 === 0 ? 1 : -1;
      const laneOffset = dir * 0.22;
      const mesh = createCarMesh(carColors[idx % carColors.length]);
      if (axis === 'x') mesh.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      else mesh.rotation.y = dir === 1 ? 0 : Math.PI;
      mesh.position.y = 0.02;
      this.carsGroup.add(mesh);

      this.cars.push({
        mesh,
        axis,
        fixedCoord: fixedCoord + laneOffset,
        pos: -14 + ((idx * 6.3) % 28),
        dir,
        speed: 1.7 + (idx % 3) * 0.55,
        min: -14.8,
        max: 14.8,
      });
      idx++;
    };

    for (const x of roadX) {
      spawn('z', x);
      spawn('z', x);
    }
    for (const z of roadZ) {
      spawn('x', z);
      spawn('x', z);
    }
  }

  public setFocus(buildingId: string | null): void {
    this.focusedBuildingId = buildingId;
    this.applyFocusStyles();
  }

  private applyFocusStyles(): void {
    const focus = this.focusedBuildingId;
    for (const link of this.links) {
      const isRelated =
        !focus || link.sourceId === focus || link.targetId === focus;

      if (focus) {
        link.line.visible = isRelated;
        link.lineMat.opacity = isRelated ? 0.88 : 0.04;
      } else {
        // Default calm view: hide noisy secondary arcs unless hovered/selected
        link.line.visible = link.baseOpacity > 0.05;
        link.lineMat.opacity = link.baseOpacity;
      }

      for (const p of link.packets) {
        p.mesh.visible = focus ? isRelated : link.baseOpacity > 0.14;
      }
    }
  }

  public syncTopology(params: {
    apps: NetworkAppNode[];
    lanDevices: LanDeviceNode[];
    buildings: Map<string, CityBuildingInstance>;
  }): void {
    const { apps, lanDevices, buildings } = params;

    // Dispose old links cleanly
    while (this.linksGroup.children.length > 0) {
      this.linksGroup.remove(this.linksGroup.children[0]);
    }
    for (const link of this.links) {
      link.line.geometry.dispose();
      link.lineMat.dispose();
      for (const p of link.packets) p.mat.dispose();
    }
    this.links = [];

    // Locate the Modem / Router building as the central network bridge
    const routerDevice = lanDevices.find((d) => d.isGateway);
    const routerBuilding = routerDevice ? buildings.get(routerDevice.id) : undefined;

    const addLink = (
      sourceId: string,
      targetId: string,
      start: THREE.Vector3,
      end: THREE.Vector3,
      arcLift: number,
      color: number,
      baseOpacity: number,
      packetCount: number,
      speed: number,
    ) => {
      const mid = start.clone().lerp(end, 0.5);
      mid.y = Math.max(start.y, end.y) + arcLift;
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(28));
      const lineMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: baseOpacity,
      });
      const line = new THREE.Line(geo, lineMat);
      this.linksGroup.add(line);

      const packets: ConnectionLink['packets'] = [];
      for (let i = 0; i < packetCount; i++) {
        const mat = new THREE.MeshBasicMaterial({ color });
        const mesh = new THREE.Mesh(this.packetGeo, mat);
        this.linksGroup.add(mesh);
        packets.push({
          mesh,
          mat,
          progress: (i / Math.max(1, packetCount) + Math.random() * 0.15) % 1,
          speed: speed * (0.9 + Math.random() * 0.2),
          dir: i % 2 === 0 ? 1 : -1,
        });
      }

      this.links.push({
        sourceId,
        targetId,
        curve,
        line,
        lineMat,
        baseColor: color,
        baseOpacity,
        packets,
      });
    };

    // 1. LAN Devices -> Modem / Router (clear green neighborhood connection links!)
    if (routerBuilding) {
      for (const dev of lanDevices) {
        if (dev.isGateway) continue;
        const devBuilding = buildings.get(dev.id);
        if (!devBuilding) continue;
        const color = dev.isSelf ? 0x2563eb : 0x16a34a;
        addLink(
          dev.id,
          routerBuilding.id,
          devBuilding.anchorWorld.clone(),
          routerBuilding.anchorWorld.clone(),
          1.4,
          color,
          this.isNight ? 0.48 : 0.42,
          dev.isSelf ? 2 : 1,
          0.22,
        );
      }
    }

    // 2. Active Apps -> Modem / Router AND Apps -> External Service Hubs
    // Keep default scene super calm: only top 3 active apps show subtle arcs by default;
    // clicking or hovering ANY app immediately reveals its full connection chain!
    const usedHubs = new Set<ExternalHubId>();
    apps.forEach((app, idx) => {
      const appBuilding = buildings.get(app.id);
      if (!appBuilding) return;

      const isTopApp = idx < 3 || app.hasAlert;
      const hubsForApp = new Set<ExternalHubId>();
      for (const ep of app.endpoints) {
        hubsForApp.add(ep.hub);
        usedHubs.add(ep.hub);
        if (hubsForApp.size >= 2) break;
      }

      if (routerBuilding && app.externalCount > 0) {
        addLink(
          app.id,
          routerBuilding.id,
          appBuilding.anchorWorld.clone(),
          routerBuilding.anchorWorld.clone(),
          1.5,
          app.hasAlert ? 0xdc2626 : 0x64748b,
          isTopApp ? 0.22 : 0.0,
          1,
          0.22,
        );
      }

      for (const hubId of hubsForApp) {
        const hub = this.hubs.get(hubId);
        if (!hub) continue;
        const color = app.hasAlert ? 0xdc2626 : hub.color;
        const speed = Math.min(0.36, 0.15 + Math.log10(app.estimatedTrafficKbps + 3) * 0.06);
        addLink(
          app.id,
          `hub-${hubId}`,
          appBuilding.anchorWorld.clone(),
          hub.position.clone(),
          2.0,
          color,
          isTopApp ? 0.22 : 0.0,
          1,
          speed,
        );
      }
    });

    // 3. Modem / Router -> Active External Hubs (calm backbone lines)
    if (routerBuilding) {
      for (const hubId of usedHubs) {
        const hub = this.hubs.get(hubId);
        if (!hub) continue;
        addLink(
          routerBuilding.id,
          `hub-${hubId}`,
          routerBuilding.anchorWorld.clone(),
          hub.position.clone(),
          2.5,
          hub.color,
          0.26,
          1,
          0.22,
        );
      }
    }

    this.applyFocusStyles();
  }

  public update(dt: number, elapsed: number): void {
    // Gentle hover bob for external hubs
    let idx = 0;
    for (const hub of this.hubs.values()) {
      hub.group.position.y = hub.position.y + Math.sin(elapsed * 1.1 + idx * 1.4) * 0.14;
      idx++;
    }

    // Animate calm data packets along links
    const pPos = new THREE.Vector3();
    for (const link of this.links) {
      for (const p of link.packets) {
        if (!p.mesh.visible) continue;
        p.progress += dt * p.speed * p.dir;
        if (p.progress > 1) p.progress -= 1;
        if (p.progress < 0) p.progress += 1;
        link.curve.getPoint(p.progress, pPos);
        p.mesh.position.copy(pPos);
      }
    }

    // Animate miniature street cars
    for (const c of this.cars) {
      c.pos += dt * c.speed * c.dir;
      if (c.pos > c.max) c.pos = c.min;
      if (c.pos < c.min) c.pos = c.max;
      if (c.axis === 'x') {
        c.mesh.position.set(c.pos, 0.03, c.fixedCoord);
      } else {
        c.mesh.position.set(c.fixedCoord, 0.03, c.pos);
      }
    }
  }
}
