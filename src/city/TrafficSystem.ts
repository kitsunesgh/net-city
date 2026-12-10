import * as THREE from 'three';
import type { GatewayType, NetworkAppNode } from '../../shared/types.ts';
import type { CityBuildingInstance } from './BuildingFactory.ts';
import { getGlowSpriteTexture } from './textures.ts';

interface GatewayStation {
  type: GatewayType;
  label: string;
  color: number;
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  core: THREE.Mesh;
  position: THREE.Vector3;
}

interface DataRoute {
  curve: THREE.QuadraticBezierCurve3;
  line: THREE.Line;
  packets: {
    mesh: THREE.Mesh;
    halo: THREE.Sprite;
    progress: number;
    speed: number;
    direction: 1 | -1;
  }[];
  isAlert: boolean;
}

interface StreetPulse {
  mesh: THREE.Mesh;
  axis: 'x' | 'z';
  fixedCoord: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  min: number;
  max: number;
}

function createBadgeSprite(text: string, hexColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(5, 10, 24, 0.78)';
  ctx.strokeStyle = hexColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(8, 10, canvas.width - 16, canvas.height - 20, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 22px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.2, 0.95, 1);
  return sprite;
}

export class TrafficSystem {
  public readonly root = new THREE.Group();
  private gateways = new Map<GatewayType, GatewayStation>();
  private routesGroup = new THREE.Group();
  private streetGroup = new THREE.Group();
  private routes: DataRoute[] = [];
  private streetPulses: StreetPulse[] = [];

  private packetGeo = new THREE.CapsuleGeometry(0.11, 0.36, 4, 8);
  private glowTex = getGlowSpriteTexture();

  constructor() {
    this.packetGeo.rotateX(Math.PI / 2);
    this.root.add(this.routesGroup);
    this.root.add(this.streetGroup);
    this.initGateways();
    this.initStreetTraffic();
  }

  private initGateways(): void {
    const configs: {
      type: GatewayType;
      label: string;
      color: number;
      hex: string;
      pos: THREE.Vector3;
    }[] = [
      {
        type: 'web',
        label: 'WEB / HTTPS',
        color: 0x22d3ee,
        hex: '#22d3ee',
        pos: new THREE.Vector3(-9.5, 13.8, -11.5),
      },
      {
        type: 'cloud',
        label: 'BULUT / API',
        color: 0xc084fc,
        hex: '#c084fc',
        pos: new THREE.Vector3(2.2, 15.2, -13.0),
      },
      {
        type: 'dns',
        label: 'DNS / YEREL',
        color: 0x34d399,
        hex: '#34d399',
        pos: new THREE.Vector3(-13.5, 12.6, 2.0),
      },
      {
        type: 'unknown',
        label: 'HARİCİ / BİLİNMEYEN',
        color: 0xff2a4b,
        hex: '#ff2a4b',
        pos: new THREE.Vector3(11.5, 14.2, -9.0),
      },
    ];

    for (const cfg of configs) {
      const group = new THREE.Group();
      group.position.copy(cfg.pos);

      const ringMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 2.0,
        roughness: 0.2,
        metalness: 0.6,
      });

      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 12, 40), ringMat);
      outerRing.rotation.x = Math.PI / 2.4;

      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 10, 32), ringMat);
      innerRing.rotation.y = Math.PI / 3;

      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), ringMat);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: cfg.color,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      halo.scale.set(4.2, 4.2, 1);

      const badge = createBadgeSprite(cfg.label, cfg.hex);
      badge.position.set(0, 1.65, 0);

      group.add(outerRing, innerRing, core, halo, badge);
      this.root.add(group);

      this.gateways.set(cfg.type, {
        type: cfg.type,
        label: cfg.label,
        color: cfg.color,
        group,
        outerRing,
        innerRing,
        core,
        position: cfg.pos.clone(),
      });
    }
  }

  private initStreetTraffic(): void {
    const islandSize = 30;
    // Map normalized avenue coordinates from ground texture (1024px) into world [-15, 15]
    const toWorld = (px: number) => (px / 1024 - 0.5) * islandSize;
    const avenuesX = [210, 396, 584, 788].map(toWorld);
    const avenuesZ = [260, 512, 764].map(toWorld);

    const pulseGeo = new THREE.BoxGeometry(0.18, 0.08, 0.65);

    const spawnPulse = (axis: 'x' | 'z', fixedCoord: number, color: number, idx: number) => {
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(pulseGeo, mat);
      if (axis === 'x') mesh.rotation.y = Math.PI / 2;
      mesh.position.y = 0.08;
      this.streetGroup.add(mesh);

      const dir: 1 | -1 = idx % 2 === 0 ? 1 : -1;
      const laneOffset = dir * 0.16;
      this.streetPulses.push({
        mesh,
        axis,
        fixedCoord: fixedCoord + laneOffset,
        pos: -13.5 + ((idx * 5.7) % 27),
        dir,
        speed: 2.8 + (idx % 4) * 1.15,
        min: -13.8,
        max: 13.8,
      });
    };

    let idx = 0;
    for (const x of avenuesX) {
      const color = x > 2 ? 0xf59e0b : 0x38bdf8;
      spawnPulse('z', x, color, idx++);
      spawnPulse('z', x, 0xffffff, idx++);
    }
    for (const z of avenuesZ) {
      spawnPulse('x', z, 0x22d3ee, idx++);
      spawnPulse('x', z, 0xc084fc, idx++);
    }
  }

  public syncRoutes(
    apps: NetworkAppNode[],
    buildings: Map<string, CityBuildingInstance>,
    isLightTheme: boolean,
  ): void {
    // Clear previous routes cleanly
    while (this.routesGroup.children.length > 0) {
      const child = this.routesGroup.children[0];
      this.routesGroup.remove(child);
    }
    for (const route of this.routes) {
      route.line.geometry.dispose();
      (route.line.material as THREE.Material).dispose();
      for (const p of route.packets) {
        (p.mesh.material as THREE.Material).dispose();
        (p.halo.material as THREE.Material).dispose();
      }
    }
    this.routes = [];

    for (const app of apps) {
      const building = buildings.get(app.id);
      if (!building) continue;

      // Determine primary gateway(s) for this app
      const gatewayTypes = new Set<GatewayType>();
      if (app.hasAlert) {
        gatewayTypes.add('unknown');
      }
      for (const ep of app.endpoints) {
        gatewayTypes.add(ep.gateway);
        if (gatewayTypes.size >= 2) break;
      }
      if (gatewayTypes.size === 0 && app.connectionCount > 0) {
        gatewayTypes.add(app.externalCount > 0 ? 'web' : 'dns');
      }

      for (const gwType of gatewayTypes) {
        const gw = this.gateways.get(gwType);
        if (!gw) continue;

        const start = building.anchorWorld.clone();
        const end = gw.position.clone();
        const mid = start.clone().lerp(end, 0.5);
        mid.y = Math.max(start.y, end.y) + 2.8 + Math.min(3.5, start.distanceTo(end) * 0.14);

        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const points = curve.getPoints(36);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(points);

        const isAlertRoute = app.hasAlert && gwType === 'unknown';
        const lineColor = isAlertRoute ? 0xff2a4b : gw.color;

        const lineMat = new THREE.LineBasicMaterial({
          color: lineColor,
          transparent: true,
          opacity: isAlertRoute ? 0.72 : isLightTheme ? 0.35 : 0.28,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        this.routesGroup.add(line);

        // Spawn 1..4 animated cargo packets depending on traffic / alert
        const packetCount = isAlertRoute
          ? 3
          : Math.min(4, Math.max(1, Math.ceil(Math.log2(app.estimatedTrafficKbps + 2) / 2.2)));

        const packets: DataRoute['packets'] = [];
        for (let i = 0; i < packetCount; i++) {
          const direction: 1 | -1 = i % 2 === 0 ? 1 : -1;
          const color = isAlertRoute
            ? 0xff3b5c
            : direction === 1
              ? gw.color
              : 0xffffff;

          const mesh = new THREE.Mesh(
            this.packetGeo,
            new THREE.MeshBasicMaterial({ color }),
          );
          const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: this.glowTex,
              color,
              transparent: true,
              opacity: isLightTheme ? 0.45 : 0.85,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          halo.scale.set(0.95, 0.95, 1);

          this.routesGroup.add(mesh, halo);

          const baseSpeed = isAlertRoute
            ? 0.48
            : Math.min(0.55, 0.16 + Math.log10(app.estimatedTrafficKbps + 4) * 0.1);

          packets.push({
            mesh,
            halo,
            progress: (i / packetCount + Math.random() * 0.2) % 1,
            speed: baseSpeed * (0.85 + Math.random() * 0.3),
            direction,
          });
        }

        this.routes.push({ curve, line, packets, isAlert: isAlertRoute });
      }
    }
  }

  public update(dt: number, elapsed: number): void {
    // Animate orbital gateways
    let i = 0;
    for (const gw of this.gateways.values()) {
      gw.outerRing.rotation.z = elapsed * (0.45 + i * 0.08);
      gw.innerRing.rotation.x = -elapsed * (0.72 + i * 0.1);
      gw.core.rotation.y = elapsed * 1.1;
      gw.group.position.y = gw.position.y + Math.sin(elapsed * 1.4 + i * 1.5) * 0.25;
      i++;
    }

    // Animate flying data packets along curved arcs
    const tangent = new THREE.Vector3();
    const nextPos = new THREE.Vector3();
    for (const route of this.routes) {
      for (const p of route.packets) {
        p.progress += dt * p.speed * p.direction;
        if (p.progress > 1) p.progress -= 1;
        if (p.progress < 0) p.progress += 1;

        route.curve.getPoint(p.progress, nextPos);
        route.curve.getTangent(p.progress, tangent);

        p.mesh.position.copy(nextPos);
        p.mesh.lookAt(nextPos.clone().add(tangent));
        p.halo.position.copy(nextPos);
      }
    }

    // Animate street light traffic pulses
    for (const sp of this.streetPulses) {
      sp.pos += dt * sp.speed * sp.dir;
      if (sp.pos > sp.max) sp.pos = sp.min;
      if (sp.pos < sp.min) sp.pos = sp.max;
      if (sp.axis === 'x') {
        sp.mesh.position.set(sp.pos, 0.09, sp.fixedCoord);
      } else {
        sp.mesh.position.set(sp.fixedCoord, 0.09, sp.pos);
      }
    }
  }
}
