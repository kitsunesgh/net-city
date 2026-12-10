import * as THREE from 'three';
import type { BuildingCategory, DistrictType } from '../../shared/types.ts';
import { CATEGORY_STYLES } from './themes.ts';
import { createLabelSprite, getFacadeTextures } from './textures.ts';

export interface CityBuildingInstance {
  id: string;
  district: DistrictType;
  category: BuildingCategory;
  group: THREE.Group;
  towerPivot: THREE.Group;
  rooftopGroup: THREE.Group;
  labelSprite: THREE.Sprite;
  labelTitle: string;
  labelSub: string;
  alarmGroup: THREE.Group;
  alarmBeaconMat: THREE.MeshStandardMaterial;
  alarmRing: THREE.Mesh;
  alarmRingMat: THREE.MeshBasicMaterial;
  baseFootprint: number;
  currentHeight: number;
  targetHeight: number;
  hasAlert: boolean;
  anchorWorld: THREE.Vector3;
  position: THREE.Vector3;
}

export function createCityBuilding(params: {
  id: string;
  district: DistrictType;
  category: BuildingCategory;
  labelTitle: string;
  labelSub: string;
  position: THREE.Vector3;
  footprint: number;
  initialHeight: number;
  variant: number;
  isNight: boolean;
  isSelfPc?: boolean;
}): CityBuildingInstance {
  const {
    id,
    district,
    category,
    labelTitle,
    labelSub,
    position,
    footprint,
    initialHeight,
    variant,
    isNight,
    isSelfPc,
  } = params;

  const style = CATEGORY_STYLES[category];
  const group = new THREE.Group();
  group.position.copy(position);
  group.userData = { buildingId: id, district };

  const podiumHeight = 0.24;

  // 1. Concrete Foundation / Courtyard Base
  const podiumMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x374151 : 0xcbc6bc,
    roughness: 0.85,
    metalness: 0.08,
  });
  const podium = new THREE.Mesh(
    new THREE.BoxGeometry(footprint * 1.12, podiumHeight, footprint * 1.12),
    podiumMat,
  );
  podium.position.y = podiumHeight / 2;
  podium.castShadow = true;
  podium.receiveShadow = true;
  podium.userData = { buildingId: id, district };
  group.add(podium);

  // 2. Main Architectural Building Body
  const towerPivot = new THREE.Group();
  towerPivot.position.y = podiumHeight;
  group.add(towerPivot);

  const textures = getFacadeTextures(category, variant, isNight);
  const bodyMat = new THREE.MeshStandardMaterial({
    map: textures.map,
    emissiveMap: textures.emissiveMap,
    emissive: new THREE.Color(isNight ? 0xffdfa0 : 0x000000),
    emissiveIntensity: isNight ? 0.65 : 0,
    roughness: 0.72,
    metalness: 0.12,
  });

  if (category === 'router') {
    // Civic Telecom / Modem Tower — octagonal concrete tower base
    const baseBody = new THREE.Mesh(
      new THREE.CylinderGeometry(footprint * 0.48, footprint * 0.56, 1, 8),
      bodyMat,
    );
    baseBody.position.y = 0.5;
    baseBody.castShadow = true;
    baseBody.receiveShadow = true;
    baseBody.userData = { buildingId: id, district };
    towerPivot.add(baseBody);
  } else {
    const mainGeo = new THREE.BoxGeometry(footprint, 1, footprint);
    mainGeo.translate(0, 0.5, 0);
    const mainBody = new THREE.Mesh(mainGeo, bodyMat);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    mainBody.userData = { buildingId: id, district };
    towerPivot.add(mainBody);

    // Architectural side wing for office buildings so skyline feels real & organic
    if (district === 'apps' && variant % 2 === 0) {
      const wingGeo = new THREE.BoxGeometry(footprint * 0.68, 0.58, footprint * 0.65);
      wingGeo.translate(0, 0.29, 0);
      const wing = new THREE.Mesh(wingGeo, bodyMat);
      wing.position.set(footprint * 0.24, 0, footprint * 0.18);
      wing.castShadow = true;
      wing.receiveShadow = true;
      wing.userData = { buildingId: id, district };
      towerPivot.add(wing);
    }
  }

  // 3. Rooftop Architectural Details
  const rooftopGroup = new THREE.Group();
  group.add(rooftopGroup);

  const roofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(style.roofHex),
    roughness: 0.78,
    metalness: 0.12,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x64748b : 0x94a3b8,
    roughness: 0.45,
    metalness: 0.6,
  });

  let roofTopY = 0.35;

  if (category === 'router') {
    // Modem / Router Observation Deck + Steel Broadcast Mast + Dish
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(footprint * 0.68, footprint * 0.52, 0.42, 8),
      roofMat,
    );
    deck.position.y = 0.21;
    deck.castShadow = true;
    deck.userData = { buildingId: id, district };
    rooftopGroup.add(deck);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 2.3, 6), metalMat);
    mast.position.y = 0.42 + 1.15;
    mast.castShadow = true;
    rooftopGroup.add(mast);

    // Red-and-white aviation tip
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0xdc2626,
        emissiveIntensity: 0.7,
      }),
    );
    tip.position.y = 0.42 + 2.35;
    rooftopGroup.add(tip);

    // Two microwave relay dishes
    const dishGeo = new THREE.CylinderGeometry(0.28, 0.06, 0.12, 12);
    dishGeo.rotateZ(Math.PI / 2);
    const dish1 = new THREE.Mesh(dishGeo, metalMat);
    dish1.position.set(0.26, 1.4, 0);
    const dish2 = new THREE.Mesh(dishGeo, metalMat);
    dish2.position.set(-0.26, 1.7, 0.12);
    dish2.rotation.y = Math.PI;
    rooftopGroup.add(dish1, dish2);
    roofTopY = 2.9;
  } else if (category === 'lan-device' && !isSelfPc) {
    // Realistic pitched terracotta/slate residential roof!
    const pitchedRoof = new THREE.Mesh(
      new THREE.ConeGeometry(footprint * 0.78, 0.85, 4),
      roofMat,
    );
    pitchedRoof.rotation.y = Math.PI / 4;
    pitchedRoof.position.y = 0.425;
    pitchedRoof.castShadow = true;
    pitchedRoof.userData = { buildingId: id, district };
    rooftopGroup.add(pitchedRoof);

    // Small chimney
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.45, 0.22), podiumMat);
    chimney.position.set(footprint * 0.22, 0.55, -footprint * 0.14);
    chimney.castShadow = true;
    rooftopGroup.add(chimney);
    roofTopY = 1.0;
  } else if (category === 'storage') {
    // Industrial Archive / Warehouse Roof with Skylight Monitors
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(footprint * 1.03, 0.16, footprint * 1.03),
      roofMat,
    );
    parapet.position.y = 0.08;
    rooftopGroup.add(parapet);

    const skylightMat = new THREE.MeshStandardMaterial({
      color: isNight ? 0x475569 : 0x93b5cc,
      roughness: 0.3,
      metalness: 0.25,
    });
    for (let s = -1; s <= 1; s += 2) {
      const bay = new THREE.Mesh(
        new THREE.BoxGeometry(footprint * 0.78, 0.22, footprint * 0.26),
        skylightMat,
      );
      bay.position.set(0, 0.24, s * footprint * 0.22);
      bay.castShadow = true;
      rooftopGroup.add(bay);
    }
    roofTopY = 0.55;
  } else {
    // Office / App Building Roof (parapet + mechanical penthouse + HVAC units + subtle antenna)
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(footprint * 1.03, 0.14, footprint * 1.03),
      roofMat,
    );
    parapet.position.y = 0.07;
    rooftopGroup.add(parapet);

    const penthouse = new THREE.Mesh(
      new THREE.BoxGeometry(footprint * 0.56, 0.34, footprint * 0.56),
      roofMat,
    );
    penthouse.position.set(-footprint * 0.08, 0.24, -footprint * 0.08);
    penthouse.castShadow = true;
    penthouse.userData = { buildingId: id, district };
    rooftopGroup.add(penthouse);

    const hvac = new THREE.Mesh(
      new THREE.BoxGeometry(footprint * 0.26, 0.18, footprint * 0.22),
      metalMat,
    );
    hvac.position.set(footprint * 0.24, 0.18, footprint * 0.22);
    hvac.castShadow = true;
    rooftopGroup.add(hvac);

    if (isSelfPc) {
      // Subtle blue rooftop beacon marking "Bu Bilgisayar"
      const badgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.7, 6), metalMat);
      badgePole.position.set(0, 0.72, 0);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3 }),
      );
      orb.position.set(0, 1.08, 0);
      rooftopGroup.add(badgePole, orb);
      roofTopY = 1.25;
    } else {
      roofTopY = 0.6;
    }
  }

  // 4. Clean Floating Label Pill above Roof
  const labelSprite = createLabelSprite(labelTitle, labelSub, style.accentHex, isNight);
  labelSprite.position.y = roofTopY + 0.72;
  rooftopGroup.add(labelSprite);

  // 5. Tasteful Real Security Alert Marker (red roof beacon + subtle radar ring — NO neon explosion)
  const alarmGroup = new THREE.Group();
  alarmGroup.visible = false;
  rooftopGroup.add(alarmGroup);

  const alarmBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xdc2626,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  const alarmBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), alarmBeaconMat);
  alarmBeacon.position.y = roofTopY + 0.16;
  alarmGroup.add(alarmBeacon);

  const alarmRingGeo = new THREE.RingGeometry(0.55, 0.72, 32);
  alarmRingGeo.rotateX(-Math.PI / 2);
  const alarmRingMat = new THREE.MeshBasicMaterial({
    color: 0xdc2626,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const alarmRing = new THREE.Mesh(alarmRingGeo, alarmRingMat);
  alarmRing.position.y = 0.22;
  alarmGroup.add(alarmRing);

  // Apply initial height
  towerPivot.scale.y = initialHeight;
  rooftopGroup.position.y = podiumHeight + initialHeight;

  const anchorWorld = new THREE.Vector3(
    position.x,
    podiumHeight + initialHeight + roofTopY * 0.65,
    position.z,
  );

  return {
    id,
    district,
    category,
    group,
    towerPivot,
    rooftopGroup,
    labelSprite,
    labelTitle,
    labelSub,
    alarmGroup,
    alarmBeaconMat,
    alarmRing,
    alarmRingMat,
    baseFootprint: footprint,
    currentHeight: initialHeight,
    targetHeight: initialHeight,
    hasAlert: false,
    anchorWorld,
    position: position.clone(),
  };
}
