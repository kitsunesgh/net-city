import * as THREE from 'three';
import type { BuildingCategory, DistrictType } from '../../shared/types.ts';
import { CATEGORY_STYLES } from './themes.ts';
import { getFacadeTextures } from './textures.ts';

export interface CityBuildingInstance {
  id: string;
  district: DistrictType;
  category: BuildingCategory;
  group: THREE.Group;
  towerPivot: THREE.Group;
  rooftopGroup: THREE.Group;
  trimMat: THREE.MeshStandardMaterial;
  towerMat: THREE.MeshStandardMaterial;
  haloRing: THREE.Mesh;
  alarmGroup: THREE.Group;
  alarmBeamGroup: THREE.Group;
  alarmWave: THREE.Mesh;
  alarmWaveMat: THREE.MeshBasicMaterial;
  alarmDomeMat: THREE.MeshStandardMaterial;
  alarmLight: THREE.PointLight;
  baseFootprint: number;
  currentHeight: number;
  targetHeight: number;
  hasAlert: boolean;
  activity: number; // 0..1
  anchorWorld: THREE.Vector3;
  position: THREE.Vector3;
}

export function createCityBuilding(params: {
  id: string;
  district: DistrictType;
  category: BuildingCategory;
  position: THREE.Vector3;
  footprint: number;
  initialHeight: number;
  variant: number;
  isLightTheme: boolean;
}): CityBuildingInstance {
  const { id, district, category, position, footprint, initialHeight, variant, isLightTheme } = params;
  const style = CATEGORY_STYLES[category];
  const group = new THREE.Group();
  group.position.copy(position);
  group.userData = { buildingId: id, district };

  const podiumHeight = 0.36;

  // 1. Architectural Podium Base
  const podiumMat = new THREE.MeshStandardMaterial({
    color: isLightTheme ? 0xcad6e4 : 0x10182b,
    roughness: 0.45,
    metalness: 0.55,
  });
  const podiumGeo = new THREE.BoxGeometry(footprint * 1.14, podiumHeight, footprint * 1.14);
  const podium = new THREE.Mesh(podiumGeo, podiumMat);
  podium.position.y = podiumHeight / 2;
  podium.castShadow = true;
  podium.receiveShadow = true;
  podium.userData = { buildingId: id, district };
  group.add(podium);

  // Glowing perimeter neon trim around the podium
  const trimMat = new THREE.MeshStandardMaterial({
    color: style.accentNum,
    emissive: style.accentNum,
    emissiveIntensity: isLightTheme ? 0.55 : 1.75,
    roughness: 0.2,
    metalness: 0.2,
  });
  const trimGeo = new THREE.BoxGeometry(footprint * 1.17, 0.075, footprint * 1.17);
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.y = podiumHeight - 0.03;
  group.add(trim);

  // 2. Scalable Tower Body Pivot (scales smoothly on Y)
  const towerPivot = new THREE.Group();
  towerPivot.position.y = podiumHeight;
  group.add(towerPivot);

  const textures = getFacadeTextures(category, variant, isLightTheme);
  const towerMat = new THREE.MeshStandardMaterial({
    map: textures.map,
    emissiveMap: textures.emissiveMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: isLightTheme ? 0.35 : 1.2,
    roughness: 0.32,
    metalness: 0.48,
  });

  const bodyGeo = new THREE.BoxGeometry(footprint, 1, footprint);
  bodyGeo.translate(0, 0.5, 0);
  const mainBody = new THREE.Mesh(bodyGeo, towerMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  mainBody.userData = { buildingId: id, district };
  towerPivot.add(mainBody);

  // Secondary architectural setback wing for skyline variety
  if (category === 'storage') {
    // Vertical corner monolith fins
    const finGeo = new THREE.BoxGeometry(footprint * 0.14, 1.02, footprint * 1.08);
    finGeo.translate(0, 0.5, 0);
    const finMat = new THREE.MeshStandardMaterial({
      color: isLightTheme ? 0x94a3b8 : 0x1b263b,
      roughness: 0.35,
      metalness: 0.72,
    });
    const finL = new THREE.Mesh(finGeo, finMat);
    finL.position.x = -footprint * 0.44;
    const finR = new THREE.Mesh(finGeo, finMat);
    finR.position.x = footprint * 0.44;
    towerPivot.add(finL, finR);
  } else if (variant % 2 === 0) {
    const wingGeo = new THREE.BoxGeometry(footprint * 0.72, 0.62, footprint * 0.72);
    wingGeo.translate(0, 0.31, 0);
    const wing = new THREE.Mesh(wingGeo, towerMat);
    wing.position.set(footprint * 0.22, 0, footprint * 0.16);
    wing.castShadow = true;
    wing.receiveShadow = true;
    wing.userData = { buildingId: id, district };
    towerPivot.add(wing);
  }

  // 3. Rooftop Group (tracks exact top of building without stretching vertically!)
  const rooftopGroup = new THREE.Group();
  group.add(rooftopGroup);

  const roofCapMat = new THREE.MeshStandardMaterial({
    color: isLightTheme ? 0xdbe6f2 : 0x142038,
    roughness: 0.4,
    metalness: 0.65,
  });

  // Stepped crown penthouse
  const crownH = 0.32;
  const crownGeo = new THREE.BoxGeometry(footprint * 0.76, crownH, footprint * 0.76);
  const crown = new THREE.Mesh(crownGeo, roofCapMat);
  crown.position.y = crownH / 2;
  crown.castShadow = true;
  crown.userData = { buildingId: id, district };
  rooftopGroup.add(crown);

  // Glowing cornice collar on roof
  const corniceGeo = new THREE.BoxGeometry(footprint * 1.02, 0.08, footprint * 1.02);
  const cornice = new THREE.Mesh(corniceGeo, trimMat);
  cornice.position.y = 0.04;
  rooftopGroup.add(cornice);

  // Rooftop antennas / data spires
  const mastMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.2,
  });

  if (category === 'storage') {
    // Vault spire + top status crystal
    const spireH = 0.85;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.12, spireH, 6), mastMat);
    spire.position.y = crownH + spireH / 2;
    rooftopGroup.add(spire);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), trimMat);
    crystal.position.y = crownH + spireH + 0.15;
    rooftopGroup.add(crystal);
  } else {
    // Dual communication masts + glowing beacon tip
    const mastH = 0.7 + (variant % 3) * 0.28;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, mastH, 6), mastMat);
    mast.position.set(footprint * 0.16, crownH + mastH / 2, -footprint * 0.14);
    rooftopGroup.add(mast);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), trimMat);
    tip.position.set(footprint * 0.16, crownH + mastH, -footprint * 0.14);
    rooftopGroup.add(tip);

    // Secondary short dish / HVAC box
    const hvac = new THREE.Mesh(
      new THREE.BoxGeometry(footprint * 0.26, 0.18, footprint * 0.22),
      roofCapMat,
    );
    hvac.position.set(-footprint * 0.18, crownH + 0.09, footprint * 0.15);
    rooftopGroup.add(hvac);
  }

  // Floating holographic activity ring above roof
  const haloGeo = new THREE.RingGeometry(footprint * 0.46, footprint * 0.54, 32);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({
    color: style.accentNum,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.position.y = crownH + 0.22;
  rooftopGroup.add(haloRing);

  // 4. Red Siren Alarm Assembly (activates on unknown/suspicious external connections!)
  const alarmGroup = new THREE.Group();
  alarmGroup.visible = false;
  rooftopGroup.add(alarmGroup);

  const alarmDomeMat = new THREE.MeshStandardMaterial({
    color: 0xff2a4b,
    emissive: 0xff1e42,
    emissiveIntensity: 3.4,
    roughness: 0.1,
  });
  const alarmDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), alarmDomeMat);
  alarmDome.position.y = crownH + 0.34;
  alarmGroup.add(alarmDome);

  // Dual rotating volumetric siren light cones
  const alarmBeamGroup = new THREE.Group();
  alarmBeamGroup.position.y = crownH + 0.34;
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xff2a4b,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coneGeo = new THREE.ConeGeometry(0.85, 3.6, 18, 1, true);
  coneGeo.translate(0, -1.8, 0);

  const beam1 = new THREE.Mesh(coneGeo, beamMat);
  beam1.rotation.z = Math.PI / 2 - 0.12;
  const beam2 = new THREE.Mesh(coneGeo, beamMat);
  beam2.rotation.z = -Math.PI / 2 + 0.12;
  alarmBeamGroup.add(beam1, beam2);
  alarmGroup.add(alarmBeamGroup);

  // Expanding radar shockwave ring
  const waveGeo = new THREE.RingGeometry(0.55, 0.78, 36);
  waveGeo.rotateX(-Math.PI / 2);
  const alarmWaveMat = new THREE.MeshBasicMaterial({
    color: 0xff2a4b,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const alarmWave = new THREE.Mesh(waveGeo, alarmWaveMat);
  alarmWave.position.y = crownH + 0.12;
  alarmGroup.add(alarmWave);

  const alarmLight = new THREE.PointLight(0xff2040, 0, 12, 1.5);
  alarmLight.position.y = crownH + 0.65;
  alarmGroup.add(alarmLight);

  // Initialize height
  towerPivot.scale.y = initialHeight;
  rooftopGroup.position.y = podiumHeight + initialHeight;

  const anchorWorld = new THREE.Vector3(position.x, podiumHeight + initialHeight + 1.0, position.z);

  return {
    id,
    district,
    category,
    group,
    towerPivot,
    rooftopGroup,
    trimMat,
    towerMat,
    haloRing,
    alarmGroup,
    alarmBeamGroup,
    alarmWave,
    alarmWaveMat,
    alarmDomeMat,
    alarmLight,
    baseFootprint: footprint,
    currentHeight: initialHeight,
    targetHeight: initialHeight,
    hasAlert: false,
    activity: 0.3,
    anchorWorld,
    position: position.clone(),
  };
}
