import * as THREE from 'three';
import { BaseVehicleSpec, BodyArchetype } from './VehicleConfig';
import { StaticMeshBatcher } from '../utils/StaticMeshMerger';
import type { VehicleDetailMaps } from './Vehicle';

export interface CarShellResult {
  bodyGroup: THREE.Group;
  hoodMesh: THREE.Mesh;
  frontBumper: THREE.Mesh;
  rearBumper: THREE.Mesh;
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  headGlowPositions: THREE.Vector3[];
  tailGlowPositions: THREE.Vector3[];
  /** Custom wheel center Y (for raised trucks/vans where wheelCY > spec.wheelRadius) */
  sillY: number;
}

interface CoupeProfile {
  frontOverhang: number;
  noseY: number;
  hoodFrontY: number;
  hoodZ: number;
  hoodY: number;
  windshieldTopZ: number;
  roofPeakZ: number;
  roofY: number;
  cPillarEndZ: number;
  deckY: number;
  rearTopZ: number;
  rearTopY: number;
  rearBotY: number;
  sideWinFrontZ: number;
  sideWinRearZ: number;
  sideWinBotY: number;
  sideWinTopY: number;
  sideWinPeakZ: number;
  archRadius: number;
  sillY: number;
  cabWidthRatio: number;
  tumblehome: number;
  isWagon?: boolean;
  isMidEngine?: boolean;
  isNotchback?: boolean;
}

function getCoupeProfile(spec: BaseVehicleSpec): CoupeProfile {
  const H = spec.height;
  const r = spec.wheelRadius;
  const arch = spec.bodyArchetype;

  switch (arch) {
    case 'hatchback':
      return {
        frontOverhang: 0.49,
        noseY: 0.19,
        hoodFrontY: 0.58,
        hoodZ: 0.17,
        hoodY: H * 0.61,
        windshieldTopZ: 0.0,
        roofPeakZ: -0.22,
        roofY: H * 0.99,
        cPillarEndZ: -0.44,
        deckY: H * 0.65,
        rearTopZ: -0.49,
        rearTopY: H * 0.64,
        rearBotY: 0.24,
        sideWinFrontZ: 0.14,
        sideWinRearZ: -0.35,
        sideWinBotY: H * 0.63,
        sideWinTopY: H * 0.92,
        sideWinPeakZ: -0.14,
        archRadius: r + 0.055,
        sillY: 0.17,
        cabWidthRatio: 0.78,
        tumblehome: 0.11,
        isWagon: true,
      };
    case 'wagon':
      return {
        frontOverhang: 0.49,
        noseY: 0.21,
        hoodFrontY: 0.66,
        hoodZ: 0.14,
        hoodY: H * 0.59,
        windshieldTopZ: -0.01,
        roofPeakZ: -0.24,
        roofY: H * 0.98,
        cPillarEndZ: -0.46,
        deckY: H * 0.64,
        rearTopZ: -0.49,
        rearTopY: H * 0.63,
        rearBotY: 0.24,
        sideWinFrontZ: 0.11,
        sideWinRearZ: -0.39,
        sideWinBotY: H * 0.62,
        sideWinTopY: H * 0.91,
        sideWinPeakZ: -0.2,
        archRadius: r + 0.055,
        sillY: 0.18,
        cabWidthRatio: 0.8,
        tumblehome: 0.08,
        isWagon: true,
      };
    case 'sedan':
    case 'towncar':
    case 'policeSedan': {
      const formal = arch === 'towncar';
      return {
        frontOverhang: 0.49,
        noseY: 0.2,
        hoodFrontY: formal ? 0.64 : 0.6,
        hoodZ: formal ? 0.13 : 0.15,
        hoodY: H * 0.6,
        windshieldTopZ: formal ? -0.01 : -0.03,
        roofPeakZ: -0.16,
        roofY: H * 0.98,
        cPillarEndZ: formal ? -0.31 : -0.33,
        deckY: H * 0.64,
        rearTopZ: -0.49,
        rearTopY: H * 0.63,
        rearBotY: 0.24,
        sideWinFrontZ: 0.11,
        sideWinRearZ: -0.26,
        sideWinBotY: H * 0.62,
        sideWinTopY: H * 0.91,
        sideWinPeakZ: -0.11,
        archRadius: r + 0.055,
        sillY: 0.175,
        cabWidthRatio: 0.77,
        tumblehome: formal ? 0.09 : 0.12,
        isNotchback: true,
      };
    }
    case 'rally':
      return {
        frontOverhang: 0.49,
        noseY: 0.23,
        hoodFrontY: 0.64,
        hoodZ: 0.15,
        hoodY: H * 0.6,
        windshieldTopZ: -0.01,
        roofPeakZ: -0.18,
        roofY: H * 0.98,
        cPillarEndZ: -0.35,
        deckY: H * 0.65,
        rearTopZ: -0.49,
        rearTopY: H * 0.64,
        rearBotY: 0.26,
        sideWinFrontZ: 0.12,
        sideWinRearZ: -0.28,
        sideWinBotY: H * 0.63,
        sideWinTopY: H * 0.91,
        sideWinPeakZ: -0.11,
        archRadius: r + 0.068,
        sillY: 0.21,
        cabWidthRatio: 0.76,
        tumblehome: 0.12,
        isNotchback: true,
      };
    case 'muscle69':
    case 'hellcat':
    case 'chevelle':
      return {
        frontOverhang: 0.49,
        noseY: 0.2,
        hoodFrontY: arch === 'hellcat' ? 0.68 : 0.65,
        hoodZ: 0.06,
        hoodY: H * 0.62,
        windshieldTopZ: -0.08,
        roofPeakZ: -0.19,
        roofY: H * 0.97,
        cPillarEndZ: -0.38,
        deckY: H * 0.65,
        rearTopZ: -0.49,
        rearTopY: H * 0.64,
        rearBotY: 0.24,
        sideWinFrontZ: 0.04,
        sideWinRearZ: -0.29,
        sideWinBotY: H * 0.64,
        sideWinTopY: H * 0.9,
        sideWinPeakZ: -0.13,
        archRadius: r + 0.055,
        sillY: 0.18,
        cabWidthRatio: 0.74,
        tumblehome: 0.12,
      };
    case 'exotic488':
    case 'wedge80s':
    case 'chiron':
      return {
        frontOverhang: 0.49,
        noseY: 0.15,
        hoodFrontY: arch === 'wedge80s' ? 0.36 : 0.42,
        hoodZ: arch === 'wedge80s' ? 0.21 : 0.19,
        hoodY: H * 0.56,
        windshieldTopZ: -0.02,
        roofPeakZ: -0.14,
        roofY: H * 0.95,
        cPillarEndZ: -0.37,
        deckY: H * 0.63,
        rearTopZ: -0.49,
        rearTopY: H * 0.6,
        rearBotY: 0.19,
        sideWinFrontZ: 0.16,
        sideWinRearZ: -0.23,
        sideWinBotY: H * 0.59,
        sideWinTopY: H * 0.88,
        sideWinPeakZ: -0.04,
        archRadius: r + 0.052,
        sillY: 0.15,
        cabWidthRatio: 0.72,
        tumblehome: 0.16,
        isMidEngine: true,
      };
    case 'luxsuv':
      return {
        frontOverhang: 0.49,
        noseY: 0.32,
        hoodFrontY: H * 0.62,
        hoodZ: 0.17,
        hoodY: H * 0.64,
        windshieldTopZ: 0.04,
        roofPeakZ: -0.22,
        roofY: H * 0.99,
        cPillarEndZ: -0.46,
        deckY: H * 0.65,
        rearTopZ: -0.49,
        rearTopY: H * 0.64,
        rearBotY: 0.34,
        sideWinFrontZ: 0.13,
        sideWinRearZ: -0.39,
        sideWinBotY: H * 0.66,
        sideWinTopY: H * 0.93,
        sideWinPeakZ: -0.18,
        archRadius: r + 0.075,
        sillY: 0.28,
        cabWidthRatio: 0.82,
        tumblehome: 0.06,
        isWagon: true,
      };
    case 'r34':
    case 'supra':
    case 'rx7':
    case 'm4':
    case 'policeCoupe':
    default:
      return {
        frontOverhang: 0.49,
        noseY: 0.18,
        hoodFrontY: arch === 'r34' || arch === 'm4' ? 0.57 : 0.52,
        hoodZ: arch === 'rx7' ? 0.1 : 0.12,
        hoodY: H * 0.58,
        windshieldTopZ: -0.05,
        roofPeakZ: -0.16,
        roofY: H * 0.96,
        cPillarEndZ: -0.37,
        deckY: H * 0.64,
        rearTopZ: -0.49,
        rearTopY: H * 0.62,
        rearBotY: 0.22,
        sideWinFrontZ: 0.1,
        sideWinRearZ: -0.28,
        sideWinBotY: H * 0.61,
        sideWinTopY: H * 0.89,
        sideWinPeakZ: -0.1,
        archRadius: r + 0.055,
        sillY: 0.165,
        cabWidthRatio: 0.72,
        tumblehome: 0.14,
      };
  }
}

/**
 * Traces the bottom edge of a side profile with semicircular wheel-arch cutouts.
 * Supports multiple rear axles (e.g. 6x6 tandem rear wheels).
 */
function traceBottomWithArches(
  shape: THREE.Shape,
  axlesZ: number[], // sorted rear -> front
  archR: number,
  wheelCenterY: number,
  sillY: number,
  noseZ: number,
  noseBotY: number,
  rearZEnd: number,
  rearBotY: number
): void {
  shape.moveTo(rearZEnd, rearBotY);
  const dy = sillY - wheelCenterY;
  const dx = Math.sqrt(Math.max(0.01, archR * archR - dy * dy));

  for (const wz of axlesZ) {
    const startZ = wz - dx;
    const endZ = wz + dx;
    const aStart = Math.atan2(dy, startZ - wz);
    const aEnd = Math.atan2(dy, endZ - wz);
    shape.lineTo(startZ, sillY);
    shape.absarc(wz, wheelCenterY, archR, aStart, aEnd, true);
  }
  shape.lineTo(noseZ, noseBotY);
}

/** Helper to queue a temporary BoxGeometry into a StaticMeshBatcher and dispose temp geo immediately */
function batchBox(
  batcher: StaticMeshBatcher,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  pos: { x: number; y: number; z: number },
  rot?: { x?: number; y?: number; z?: number; order?: THREE.EulerOrder },
  castShadow = false,
  receiveShadow = true
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  batcher.add(g, mat, pos, rot, undefined, { castShadow, receiveShadow });
  g.dispose();
}

function batchCyl(
  batcher: StaticMeshBatcher,
  rt: number,
  rb: number,
  h: number,
  segs: number,
  mat: THREE.Material,
  pos: { x: number; y: number; z: number },
  rot?: { x?: number; y?: number; z?: number },
  castShadow = false
): void {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  batcher.add(g, mat, pos, rot, undefined, { castShadow, receiveShadow: true });
  g.dispose();
}

function buildExtrudedSideProfile(
  shape: THREE.Shape,
  width: number,
  bevelSize = 0.045,
  bevelThick = 0.09,
  curveSegments = 16,
  bevelSegments = 3,
  steps = 1
): THREE.BufferGeometry {
  const coreW = Math.max(0.4, width - bevelThick * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreW,
    bevelEnabled: true,
    bevelSegments,
    steps,
    bevelSize,
    bevelThickness: bevelThick,
    curveSegments,
  });
  geo.translate(0, 0, -coreW * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Deforms a flat extruded profile into a real compound-curved automotive body shell:
 * - Plan-view front/rear bumper corner taper (no 90-degree box corners)
 * - Coke-bottle door pinch & muscled wheel-arch haunches
 * - Beltline tumblehome roll & crowned hood/deck camber
 */
function sculptAutomotiveHull(
  geo: THREE.BufferGeometry,
  L: number,
  W: number,
  halfWB: number,
  sillY: number,
  hoodY: number,
  taperStrength = 1.0
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const hw = W * 0.5;
  const halfL = L * 0.5;
  const spanY = Math.max(0.25, hoodY - sillY);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);

    const nx = x / hw; // -1..+1
    const absX = Math.abs(nx);
    const frontT = Math.max(0, (z - halfL * 0.62) / (halfL * 0.38));
    const rearT = Math.max(0, (-z - halfL * 0.66) / (halfL * 0.34));

    // Plan-view corner wrap-around taper (cars don't have brick corners!)
    const cornerFactor = frontT * frontT * 0.135 + rearT * rearT * 0.105;
    let widthScale = 1.0 - cornerFactor * taperStrength;

    // Slight muscular haunch flare centered above front/rear wheel wells & subtle door pinch
    const frontWheelProx = Math.exp(-Math.pow((z - halfWB) / (L * 0.13), 2));
    const rearWheelProx = Math.exp(-Math.pow((z + halfWB) / (L * 0.14), 2));
    const waistDip = Math.exp(-Math.pow(z / (L * 0.19), 2)) * 0.026;
    widthScale += (frontWheelProx * 0.026 + rearWheelProx * 0.034 - waistDip) * taperStrength;

    // Subtle tumblehome side-wall curvature above the lower sill
    const heightNorm = THREE.MathUtils.clamp((y - sillY) / spanY, 0, 1.3);
    if (heightNorm > 0.32 && absX > 0.58) {
      widthScale *= 1.0 - Math.pow((heightNorm - 0.32) * 0.9, 1.6) * 0.055 * taperStrength;
    }

    x *= widthScale;

    // Gently crown the upper deck / hood toward center so reflections roll naturally
    if (y > sillY + spanY * 0.55) {
      const crown = Math.max(0, 1 - absX * absX) * 0.032 * taperStrength;
      const tipDrop = (frontT * frontT * 0.035 + rearT * rearT * 0.02) * absX;
      y += crown - tipDrop;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/** Build a sculpted crowned hood with chamfered plan-view taper */
function buildSculptedHoodGeo(width: number, len: number, curveSegs = 8): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  const hl = len * 0.5;
  shape.moveTo(-hw * 0.98, -hl);
  shape.lineTo(hw * 0.98, -hl);
  shape.quadraticCurveTo(hw * 0.96, 0, hw * 0.84, hl * 0.92);
  shape.quadraticCurveTo(0, hl * 1.04, -hw * 0.84, hl * 0.92);
  shape.quadraticCurveTo(-hw * 0.96, 0, -hw * 0.98, -hl);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.015,
    bevelThickness: 0.016,
    curveSegments: curveSegs,
  });
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const nx = px / hw;
    // Gentle center power-dome camber
    const crown = Math.max(0, 1 - nx * nx) * 0.028;
    pos.setY(i, py + crown);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Build contoured wrap-around front splitter or rear diffuser bumper blade */
function buildContouredBumperGeo(width: number, depth: number, height: number, curveFront = true): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const shape = new THREE.Shape();
  if (curveFront) {
    shape.moveTo(-hw * 0.96, -hd);
    shape.lineTo(hw * 0.96, -hd);
    shape.quadraticCurveTo(hw, hd * 0.45, hw * 0.84, hd * 0.9);
    shape.quadraticCurveTo(0, hd * 1.18, -hw * 0.84, hd * 0.9);
    shape.quadraticCurveTo(-hw, hd * 0.45, -hw * 0.96, -hd);
  } else {
    shape.moveTo(-hw * 0.96, hd);
    shape.lineTo(hw * 0.96, hd);
    shape.quadraticCurveTo(hw, -hd * 0.45, hw * 0.86, -hd * 0.92);
    shape.quadraticCurveTo(0, -hd * 1.12, -hw * 0.86, -hd * 0.92);
    shape.quadraticCurveTo(-hw, -hd * 0.45, -hw * 0.96, hd);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.03, height - 0.02),
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.015,
    bevelThickness: 0.014,
    curveSegments: 10,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, height * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

export function buildRealCarShell(
  spec: BaseVehicleSpec,
  bodyPaintMat: THREE.Material,
  glassMat: THREE.Material,
  trimMat: THREE.Material,
  carbonMat: THREE.Material,
  chromeMat: THREE.Material,
  castShadow: boolean,
  isHero = true,
  detailMaps?: VehicleDetailMaps
): CarShellResult {
  const group = new THREE.Group();
  const batcher = new StaticMeshBatcher();
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const taillightMats: THREE.MeshStandardMaterial[] = [];
  const headGlowPositions: THREE.Vector3[] = [];
  const tailGlowPositions: THREE.Vector3[] = [];

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    map: isHero ? detailMaps?.headlightLensMap : undefined,
    emissive: 0xfff7e6,
    emissiveMap: isHero ? detailMaps?.headlightLensMap : undefined,
    emissiveIntensity: 0.92,
    roughness: 0.08,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    map: isHero ? detailMaps?.taillightLensMap : undefined,
    emissive: 0xef4444,
    emissiveMap: isHero ? detailMaps?.taillightLensMap : undefined,
    emissiveIntensity: 1.0,
    roughness: 0.14,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });
  const darkInnerMat = new THREE.MeshStandardMaterial({
    color: 0x090b10,
    roughness: 0.85,
    metalness: 0.1,
  });
  const grilleMeshMat = detailMaps?.hexGrilleMap
    ? new THREE.MeshStandardMaterial({
        map: detailMaps.hexGrilleMap,
        bumpMap: detailMaps.hexGrilleBump,
        bumpScale: 0.014,
        metalness: 0.45,
        roughness: 0.42,
      })
    : darkInnerMat;
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3af,
    metalness: 0.86,
    roughness: 0.3,
  });
  const whitePaintMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.25,
    metalness: 0.25,
  });
  const redEmblemMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  const blueTintMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.3,
    metalness: 0.2,
  });

  headlightMats.push(headMat);
  taillightMats.push(tailMat);

  const arch = spec.bodyArchetype;
  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const r = spec.wheelRadius;
  const halfWB = spec.wheelbase * 0.5;
  const wheelCY = r + 0.01;

  // Dispatch to specialized non-car architectures where needed
  if (arch === 'bulldozer') {
    const res = buildBulldozerShell(
      spec,
      batcher,
      group,
      bodyPaintMat,
      trimMat,
      carbonMat,
      chromeMat,
      darkInnerMat,
      alloyMat,
      headMat,
      tailMat,
      amberMat,
      headGlowPositions,
      tailGlowPositions,
      castShadow
    );
    batcher.buildInto(group);
    return { ...res, headlightMats, taillightMats };
  }

  if (arch === 'semitruck') {
    const res = buildSemiTruckShell(
      spec,
      batcher,
      group,
      bodyPaintMat,
      glassMat,
      trimMat,
      carbonMat,
      chromeMat,
      darkInnerMat,
      alloyMat,
      headMat,
      tailMat,
      amberMat,
      headGlowPositions,
      tailGlowPositions,
      castShadow
    );
    batcher.buildInto(group);
    return { ...res, headlightMats, taillightMats };
  }

  if (arch === 'bus') {
    const res = buildTransitBusShell(
      spec,
      batcher,
      group,
      bodyPaintMat,
      glassMat,
      trimMat,
      chromeMat,
      darkInnerMat,
      whitePaintMat,
      headMat,
      tailMat,
      amberMat,
      headGlowPositions,
      tailGlowPositions,
      castShadow
    );
    batcher.buildInto(group);
    return { ...res, headlightMats, taillightMats };
  }

  if (arch === 'cargovan' || arch === 'ambulance' || arch === 'swat') {
    const res = buildVanBoxShell(
      spec,
      batcher,
      group,
      bodyPaintMat,
      glassMat,
      trimMat,
      carbonMat,
      chromeMat,
      darkInnerMat,
      whitePaintMat,
      redEmblemMat,
      headMat,
      tailMat,
      amberMat,
      headGlowPositions,
      tailGlowPositions,
      castShadow
    );
    batcher.buildInto(group);
    return { ...res, headlightMats, taillightMats };
  }

  if (arch === 'elcamino' || arch === 'baja' || arch === 'dually' || arch === 'truck6x6' || arch === 'wrangler') {
    const res = buildPickupOr4x4Shell(
      spec,
      batcher,
      group,
      bodyPaintMat,
      glassMat,
      trimMat,
      carbonMat,
      chromeMat,
      darkInnerMat,
      alloyMat,
      headMat,
      tailMat,
      amberMat,
      headGlowPositions,
      tailGlowPositions,
      castShadow
    );
    batcher.buildInto(group);
    return { ...res, headlightMats, taillightMats };
  }

  // =========================================================================
  // SCULPTED PASSENGER CARS / MUSCLE / TUNERS / SUPERCARS / POLICE INTERCEPTORS
  // =========================================================================
  const p = getCoupeProfile(spec);
  const noseZ = p.frontOverhang * L;
  const rearZEnd = -0.5 * L;
  const axlesZ = [-halfWB, halfWB];

  // 1. Lower Monocoque Body
  const lowerShape = new THREE.Shape();
  traceBottomWithArches(
    lowerShape,
    axlesZ,
    p.archRadius,
    wheelCY,
    p.sillY,
    noseZ,
    p.noseY,
    rearZEnd,
    p.rearBotY
  );
  lowerShape.quadraticCurveTo(
    noseZ + 0.03,
    (p.noseY + p.hoodFrontY) * 0.52,
    noseZ - 0.16,
    p.hoodFrontY
  );
  lowerShape.quadraticCurveTo(L * 0.33, p.hoodY * 0.99, p.hoodZ * L, p.hoodY);
  lowerShape.lineTo(p.cPillarEndZ * L, p.deckY);
  lowerShape.lineTo(p.rearTopZ * L, p.rearTopY);
  lowerShape.quadraticCurveTo(rearZEnd - 0.03, (p.rearTopY + p.rearBotY) * 0.52, rearZEnd, p.rearBotY);

  const lowerGeo = buildExtrudedSideProfile(
    lowerShape,
    W,
    0.056,
    0.115,
    isHero ? 20 : 8,
    isHero ? 4 : 1,
    isHero ? 5 : 2
  );
  sculptAutomotiveHull(
    lowerGeo,
    L,
    W,
    halfWB,
    p.sillY,
    p.hoodY,
    arch === 'towncar' ? 0.58 : arch === 'luxsuv' || arch === 'wagon' ? 0.65 : 1.0
  );
  batcher.add(lowerGeo, bodyPaintMat, { x: 0, y: 0, z: 0 }, undefined, undefined, {
    castShadow,
    receiveShadow: true,
  });
  lowerGeo.dispose();

  // Separate damageable crowned & tapered hood panel
  const hoodLen = Math.max(0.5, (p.frontOverhang - p.hoodZ - 0.12) * L);
  const hoodGeo = isHero
    ? buildSculptedHoodGeo(W * 0.58, hoodLen, 10)
    : new THREE.BoxGeometry(W * 0.58, 0.036, hoodLen);
  const hoodMesh = new THREE.Mesh(hoodGeo, bodyPaintMat);
  const hoodCenterZ = ((p.frontOverhang - 0.12) * 0.5 + p.hoodZ * 0.5) * L;
  hoodMesh.position.set(0, (p.hoodFrontY + p.hoodY) * 0.5 + 0.028, hoodCenterZ);
  hoodMesh.rotation.x = Math.atan2(p.hoodY - p.hoodFrontY, hoodLen) * 0.92;
  hoodMesh.castShadow = castShadow;
  hoodMesh.receiveShadow = true;
  group.add(hoodMesh);

  // Police black/white two-tone door skins & roof on pursuit units
  if (arch === 'policeSedan' || arch === 'policeCoupe') {
    for (const s of [-1, 1]) {
      batchBox(
        batcher,
        0.04,
        (p.deckY - p.sillY) * 0.72,
        L * 0.34,
        whitePaintMat,
        { x: s * (W * 0.49), y: (p.deckY + p.sillY) * 0.52, z: -L * 0.02 },
        undefined,
        false
      );
      batchBox(
        batcher,
        0.045,
        0.055,
        L * 0.28,
        blueTintMat,
        { x: s * (W * 0.495), y: p.deckY * 0.85, z: -L * 0.02 },
        undefined,
        false
      );
    }
    // Steel Wrap-Around Police Pushbar Ram
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.055, 0.36, 0.12, trimMat, { x: s * 0.34, y: p.sillY + 0.24, z: noseZ + 0.08 });
      batchBox(batcher, 0.045, 0.28, 0.1, trimMat, { x: s * 0.62, y: p.sillY + 0.22, z: noseZ + 0.04 });
    }
    batchBox(batcher, 0.76, 0.05, 0.06, trimMat, { x: 0, y: p.sillY + 0.38, z: noseZ + 0.09 });
    batchBox(batcher, 1.28, 0.055, 0.07, trimMat, { x: 0, y: p.sillY + 0.22, z: noseZ + 0.08 });
  }

  // 2. Sculpted Cabin Frame & Roof
  const cabCoreW = W * p.cabWidthRatio;
  const pillarThick = 0.09;
  const roofFrameShape = new THREE.Shape();
  roofFrameShape.moveTo(p.cPillarEndZ * L, p.deckY - 0.02);
  roofFrameShape.lineTo(p.hoodZ * L, p.hoodY - 0.02);
  roofFrameShape.lineTo(p.windshieldTopZ * L, p.roofY);
  if (p.isWagon) {
    roofFrameShape.lineTo((p.cPillarEndZ + 0.06) * L, p.roofY - 0.02);
  } else {
    roofFrameShape.quadraticCurveTo(
      p.roofPeakZ * L,
      p.roofY + 0.045,
      (p.cPillarEndZ + (p.isNotchback ? 0.08 : 0.12)) * L,
      p.roofY - 0.055
    );
  }
  roofFrameShape.lineTo(p.cPillarEndZ * L, p.deckY - 0.02);

  const winHole = new THREE.Path();
  winHole.moveTo(p.sideWinFrontZ * L, p.sideWinBotY);
  winHole.lineTo((p.windshieldTopZ + 0.015) * L, p.sideWinTopY);
  winHole.quadraticCurveTo(
    p.sideWinPeakZ * L,
    p.sideWinTopY + 0.025,
    (p.sideWinRearZ + 0.035) * L,
    p.sideWinTopY - (p.isWagon ? 0.015 : 0.045)
  );
  winHole.quadraticCurveTo(
    p.sideWinRearZ * L,
    p.sideWinBotY + 0.05,
    (p.sideWinRearZ + 0.05) * L,
    p.sideWinBotY
  );
  winHole.closePath();
  roofFrameShape.holes.push(winHole);

  const sideArchGeo = buildExtrudedSideProfile(
    roofFrameShape,
    pillarThick,
    0.02,
    0.02,
    isHero ? 14 : 7,
    isHero ? 2 : 1
  );
  for (const s of [-1, 1]) {
    batcher.add(
      sideArchGeo,
      bodyPaintMat,
      { x: s * (cabCoreW * 0.5), y: 0, z: 0 },
      { x: 0, y: 0, z: s * p.tumblehome },
      undefined,
      { castShadow, receiveShadow: true }
    );
  }
  sideArchGeo.dispose();

  // Roof Skin
  const roofCurve = new THREE.Shape();
  const rStartZ = p.windshieldTopZ * L + 0.04;
  const rEndZ = (p.cPillarEndZ + (p.isWagon ? 0.06 : 0.12)) * L;
  roofCurve.moveTo(rEndZ, p.roofY - (p.isWagon ? 0.03 : 0.08));
  roofCurve.quadraticCurveTo(p.roofPeakZ * L, p.roofY + 0.045, rStartZ, p.roofY - 0.02);
  roofCurve.lineTo(rStartZ, p.roofY - 0.065);
  roofCurve.quadraticCurveTo(p.roofPeakZ * L, p.roofY - 0.005, rEndZ, p.roofY - (p.isWagon ? 0.075 : 0.12));
  roofCurve.closePath();
  const roofSpan = cabCoreW * 0.94;
  const roofSkinGeo = buildExtrudedSideProfile(roofCurve, roofSpan, 0.015, 0.02, 12);
  const roofMat =
    arch === 'policeSedan' || arch === 'policeCoupe'
      ? whitePaintMat
      : arch === 'm4' || arch === 'chiron'
      ? carbonMat
      : bodyPaintMat;
  batcher.add(roofSkinGeo, roofMat, { x: 0, y: 0, z: 0 }, undefined, undefined, {
    castShadow,
    receiveShadow: true,
  });
  roofSkinGeo.dispose();

  // Wagon / Luxury SUV Chrome Roof Rails
  if (arch === 'wagon' || arch === 'luxsuv') {
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.045, 0.045, L * 0.38, chromeMat, {
        x: s * (cabCoreW * 0.42),
        y: p.roofY + 0.03,
        z: -L * 0.17,
      });
    }
  }

  // B-pillars (+ C-pillar louvers on '69 Mustang)
  const bPillarLen = p.sideWinTopY - p.sideWinBotY + 0.02;
  for (const s of [-1, 1]) {
    batchBox(
      batcher,
      0.034,
      bPillarLen,
      0.055,
      trimMat,
      { x: s * (cabCoreW * 0.5 - 0.02), y: (p.sideWinBotY + p.sideWinTopY) * 0.5, z: -L * 0.06 },
      { x: 0.06, y: 0, z: s * p.tumblehome }
    );
    if (arch === 'muscle69') {
      for (let k = 0; k < 3; k++) {
        batchBox(batcher, 0.04, 0.025, 0.18, trimMat, {
          x: s * (cabCoreW * 0.5 + 0.01),
          y: p.sideWinBotY + 0.08 + k * 0.055,
          z: p.sideWinRearZ * L + 0.08,
        });
      }
    }
  }

  // 3. Flush Glass Panes (Windshield, Rear Glass, Side Windows)
  const wsLen = Math.hypot((p.hoodZ - p.windshieldTopZ) * L, p.roofY - p.hoodY);
  const wsAngle = Math.atan2((p.hoodZ - p.windshieldTopZ) * L, p.roofY - p.hoodY);
  const wsGeo = new THREE.PlaneGeometry(cabCoreW * 0.92, wsLen * 0.98);
  batcher.add(
    wsGeo,
    glassMat,
    { x: 0, y: (p.hoodY + p.roofY) * 0.5, z: ((p.hoodZ + p.windshieldTopZ) * 0.5) * L },
    { x: -wsAngle, y: 0, z: 0 }
  );
  wsGeo.dispose();

  const rwTopZ = rEndZ;
  const rwTopY = p.roofY - (p.isWagon ? 0.03 : 0.07);
  const rwBotZ = p.cPillarEndZ * L;
  const rwBotY = p.deckY;
  const rwLen = Math.hypot(rwTopZ - rwBotZ, rwTopY - rwBotY);
  const rwAngle = Math.atan2(rwTopZ - rwBotZ, rwTopY - rwBotY);
  const rwGeo = new THREE.PlaneGeometry(cabCoreW * 0.9, rwLen * 0.98);
  batcher.add(
    rwGeo,
    glassMat,
    { x: 0, y: (rwTopY + rwBotY) * 0.5, z: (rwTopZ + rwBotZ) * 0.5 },
    { x: -rwAngle, y: Math.PI, z: 0, order: 'YXZ' }
  );
  rwGeo.dispose();

  const sideWinGlassShape = new THREE.Shape();
  sideWinGlassShape.moveTo((p.sideWinFrontZ - 0.01) * L, p.sideWinBotY - 0.01);
  sideWinGlassShape.lineTo((p.windshieldTopZ + 0.02) * L, p.sideWinTopY + 0.01);
  sideWinGlassShape.quadraticCurveTo(
    p.sideWinPeakZ * L,
    p.sideWinTopY + 0.03,
    (p.sideWinRearZ + 0.03) * L,
    p.sideWinTopY - (p.isWagon ? 0.01 : 0.04)
  );
  sideWinGlassShape.quadraticCurveTo(
    p.sideWinRearZ * L,
    p.sideWinBotY + 0.04,
    (p.sideWinRearZ + 0.05) * L,
    p.sideWinBotY - 0.01
  );
  sideWinGlassShape.closePath();
  const sideWinGeo = new THREE.ShapeGeometry(sideWinGlassShape, 12);
  sideWinGeo.rotateY(-Math.PI / 2);
  for (const s of [-1, 1]) {
    batcher.add(
      sideWinGeo,
      glassMat,
      { x: s * (cabCoreW * 0.5 - 0.028), y: 0, z: 0 },
      { x: 0, y: 0, z: s * p.tumblehome }
    );
  }
  sideWinGeo.dispose();

  // 4. Underbody, Side Skirts, Arched Fender Lips, Aero Mirrors, Door Handles & Wipers
  const underW = Math.max(0.8, W - spec.wheelWidth * 2.25);
  batchBox(batcher, underW, 0.12, L * 0.88, trimMat, { x: 0, y: p.sillY + 0.08, z: 0 });

  // Sculpted Torus wheel-well lip flares framing all 4 tires
  if (isHero) {
    const lipGeo = new THREE.TorusGeometry(p.archRadius + 0.014, 0.024, 6, 18, Math.PI * 0.92);
    lipGeo.rotateY(Math.PI / 2);
    const lipMat = arch === 'luxsuv' || arch === 'rally' ? trimMat : bodyPaintMat;
    for (const s of [-1, 1]) {
      for (const wz of axlesZ) {
        batcher.add(lipGeo, lipMat, {
          x: s * (W * 0.492),
          y: wheelCY + 0.01,
          z: wz,
        });
      }
    }
    lipGeo.dispose();

    // Twin aerodynamic windshield wipers at base of windshield
    for (const wx of [-cabCoreW * 0.18, cabCoreW * 0.16]) {
      batchBox(
        batcher,
        cabCoreW * 0.34,
        0.018,
        0.024,
        trimMat,
        { x: wx, y: p.hoodY + 0.032, z: p.hoodZ * L - 0.05 },
        { x: 0, y: 0.14, z: 0.06 }
      );
    }

    // Shark-fin roof antenna on modern coupes/sedans
    if (arch !== 'muscle69' && arch !== 'chevelle' && arch !== 'wedge80s') {
      const finGeo = new THREE.ConeGeometry(0.032, 0.11, 4);
      batcher.add(
        finGeo,
        arch === 'm4' || arch === 'chiron' ? carbonMat : bodyPaintMat,
        { x: 0, y: p.roofY + 0.02, z: rEndZ + 0.14 },
        { x: -0.42, y: 0, z: 0 }
      );
      finGeo.dispose();
    }
  }

  for (const s of [-1, 1]) {
    batchBox(batcher, 0.11, 0.085, spec.wheelbase - p.archRadius * 1.9, trimMat, {
      x: s * (W * 0.49),
      y: p.sillY + 0.03,
      z: 0,
    });
    // Flush metallic/carbon door handles
    batchBox(batcher, 0.03, 0.026, 0.16, arch === 'towncar' || arch === 'chevelle' ? chromeMat : trimMat, {
      x: s * (W * 0.488),
      y: p.sideWinBotY - 0.075,
      z: -L * 0.04,
    });
    // Aerodynamic Wing Mirrors (angled stalks + tapered ellipsoid housings)
    batchBox(
      batcher,
      0.12,
      0.026,
      0.042,
      trimMat,
      {
        x: s * (cabCoreW * 0.5 + 0.065),
        y: p.sideWinBotY + 0.035,
        z: p.sideWinFrontZ * L - 0.16,
      },
      { x: 0, y: s * -0.15, z: s * 0.28 }
    );
    const mirrorGeo = new THREE.SphereGeometry(0.068, 10, 8);
    mirrorGeo.scale(1.45, 0.68, 0.92);
    batcher.add(
      mirrorGeo,
      arch === 'm4' || arch === 'exotic488' || arch === 'chiron' ? carbonMat : bodyPaintMat,
      {
        x: s * (cabCoreW * 0.5 + 0.145),
        y: p.sideWinBotY + 0.062,
        z: p.sideWinFrontZ * L - 0.18,
      },
      { x: 0, y: s * -0.18, z: 0 }
    );
    mirrorGeo.dispose();

    // Archetype signature side details
    if (arch === 'chiron') {
      // Bugatti signature swept C-curve side aero hoop!
      const cArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.032, 8, 18, Math.PI * 1.15),
        chromeMat
      );
      cArc.rotation.y = Math.PI / 2;
      cArc.rotation.z = -Math.PI * 0.58;
      cArc.updateMatrix();
      batcher.addMatrix(
        cArc.geometry,
        chromeMat,
        new THREE.Matrix4().compose(
          new THREE.Vector3(s * (W * 0.505), p.sideWinBotY - 0.06, -0.15),
          cArc.quaternion,
          cArc.scale
        )
      );
      cArc.geometry.dispose();
    } else if (arch === 'exotic488' || arch === 'wedge80s') {
      // Mid-engine scalloped side cooling scoops with honeycomb backing
      batchBox(batcher, 0.09, 0.24, 0.42, grilleMeshMat, {
        x: s * (W * 0.478),
        y: p.sillY + 0.28,
        z: -halfWB + p.archRadius + 0.26,
      });
    } else if (arch === 'rally') {
      // Rally mudflaps behind all 4 wheels
      for (const wz of [-halfWB - r * 0.85, halfWB - r * 0.85]) {
        batchBox(batcher, spec.wheelWidth * 1.15, 0.22, 0.025, redEmblemMat, {
          x: s * (spec.trackWidth * 0.5),
          y: 0.16,
          z: wz,
        });
      }
    }
  }

  // Dark wheel arch backing discs
  const backingGeo = new THREE.CylinderGeometry(p.archRadius - 0.01, p.archRadius - 0.01, 0.08, 16);
  backingGeo.rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    for (const wz of axlesZ) {
      batcher.add(backingGeo, darkInnerMat, {
        x: s * (spec.trackWidth * 0.5 - spec.wheelWidth * 0.65),
        y: wheelCY,
        z: wz,
      });
    }
  }
  backingGeo.dispose();

  // 5. Damageable Contoured Front & Rear Splitters/Bumpers + Honeycomb Grilles
  const bumperMat =
    arch === 'chevelle' || arch === 'wagon' || arch === 'towncar' ? chromeMat : carbonMat;
  const fBumpGeo = isHero
    ? buildContouredBumperGeo(W * 0.94, 0.28, 0.085, true)
    : new THREE.BoxGeometry(W * 0.94, 0.095, 0.28);
  const frontBumper = new THREE.Mesh(fBumpGeo, bumperMat);
  frontBumper.position.set(0, p.sillY + 0.015, noseZ - 0.02);
  group.add(frontBumper);

  const rBumpGeo = isHero
    ? buildContouredBumperGeo(W * 0.9, 0.24, 0.125, false)
    : new THREE.BoxGeometry(W * 0.9, 0.14, 0.22);
  const rearBumper = new THREE.Mesh(rBumpGeo, bumperMat);
  rearBumper.position.set(0, p.sillY + 0.035, rearZEnd + 0.04);
  group.add(rearBumper);

  // Vertical rear diffuser fins on performance cars
  if (isHero && arch !== 'towncar' && arch !== 'wagon') {
    for (const fx of [-0.36, -0.18, 0, 0.18, 0.36]) {
      batchBox(batcher, 0.024, 0.1, 0.18, carbonMat, {
        x: fx,
        y: p.sillY + 0.06,
        z: rearZEnd + 0.03,
      });
    }
  }

  // Grilles & Intercoolers tailored per car using honeycomb mesh!
  if (arch === 'chiron') {
    const shoeGeo = new THREE.TorusGeometry(0.18, 0.028, 8, 16, Math.PI * 1.15);
    batcher.add(shoeGeo, chromeMat, { x: 0, y: p.sillY + 0.18, z: noseZ + 0.01 });
    shoeGeo.dispose();
    batchBox(batcher, 0.35, 0.22, 0.08, grilleMeshMat, { x: 0, y: p.sillY + 0.18, z: noseZ });
  } else if (arch === 'towncar' || arch === 'wagon') {
    batchBox(batcher, W * 0.46, 0.22, 0.07, chromeMat, { x: 0, y: p.hoodFrontY - 0.12, z: noseZ });
    for (let i = -3; i <= 3; i++) {
      batchBox(batcher, 0.025, 0.19, 0.08, darkInnerMat, {
        x: i * 0.09,
        y: p.hoodFrontY - 0.12,
        z: noseZ + 0.005,
      });
    }
  } else if (arch !== 'm4') {
    batchBox(batcher, W * 0.48, 0.2, 0.07, grilleMeshMat, { x: 0, y: p.sillY + 0.14, z: noseZ - 0.02 });
    batchBox(batcher, W * 0.4, 0.14, 0.03, alloyMat, { x: 0, y: p.sillY + 0.14, z: noseZ - 0.045 });
  }

  for (const s of [-1, 1]) {
    batchBox(batcher, 0.24, 0.14, 0.07, grilleMeshMat, {
      x: s * (W * 0.35),
      y: p.sillY + 0.14,
      z: noseZ - 0.05,
    });
  }

  // Hood Scoops / Bulges / Vents / Mid-Engine Louvers
  if (arch === 'rally') {
    batchBox(batcher, 0.56, 0.1, 0.46, bodyPaintMat, { x: 0, y: hoodMesh.position.y + 0.05, z: hoodCenterZ });
    batchBox(batcher, 0.46, 0.065, 0.06, darkInnerMat, {
      x: 0,
      y: hoodMesh.position.y + 0.05,
      z: hoodCenterZ + 0.21,
    });
    // Quad front rally fog-light pod!
    for (let f = -1.5; f <= 1.5; f += 1) {
      batchCyl(
        batcher,
        0.075,
        0.075,
        0.08,
        12,
        headMat,
        { x: f * 0.19, y: p.sillY + 0.26, z: noseZ + 0.03 },
        { x: Math.PI / 2, y: 0, z: 0 }
      );
    }
  } else if (arch === 'hellcat') {
    // Dual-snorkel / Shaker supercharger hood scoop
    batchBox(batcher, 0.62, 0.09, 0.52, bodyPaintMat, { x: 0, y: hoodMesh.position.y + 0.05, z: hoodCenterZ + 0.08 });
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.2, 0.055, 0.08, darkInnerMat, {
        x: s * 0.16,
        y: hoodMesh.position.y + 0.06,
        z: hoodCenterZ + 0.34,
      });
    }
  } else if (arch === 'chevelle') {
    // Classic 1970 Cowl-Induction raised hood bulge
    batchBox(batcher, 0.68, 0.085, hoodLen * 0.72, bodyPaintMat, {
      x: 0,
      y: hoodMesh.position.y + 0.045,
      z: hoodCenterZ - 0.08,
    });
  } else if (arch === 'supra' || arch === 'r34' || arch === 'm4' || arch === 'rx7') {
    for (const s of [-1, 1]) {
      batchBox(
        batcher,
        0.22,
        0.024,
        0.32,
        trimMat,
        { x: s * 0.32, y: hoodMesh.position.y + 0.02, z: hoodCenterZ + 0.1 },
        { x: hoodMesh.rotation.x, y: 0, z: 0 }
      );
    }
  } else if (arch === 'wedge80s') {
    // F40 / Countach rear engine cooling louvers + iconic flat box-strut rear wing!
    for (let i = 0; i < 4; i++) {
      batchBox(batcher, cabCoreW * 0.76, 0.025, 0.08, darkInnerMat, {
        x: 0,
        y: p.deckY + 0.02,
        z: p.cPillarEndZ * L - 0.06 - i * 0.11,
      });
    }
  } else if (arch === 'exotic488') {
    // Clear V8 mid-engine deck window
    const engWin = new THREE.PlaneGeometry(cabCoreW * 0.65, L * 0.16);
    batcher.add(
      engWin,
      glassMat,
      { x: 0, y: p.deckY + 0.03, z: (p.cPillarEndZ + p.rearTopZ) * 0.5 * L },
      { x: -Math.PI / 2 + 0.06, y: 0, z: 0 }
    );
    engWin.dispose();
  }

  // Luxury SUV rear spare tire case
  if (arch === 'luxsuv') {
    batchCyl(
      batcher,
      r * 0.78,
      r * 0.78,
      0.24,
      18,
      trimMat,
      { x: 0, y: p.deckY * 0.85, z: rearZEnd - 0.09 },
      { x: Math.PI / 2, y: 0, z: 0 },
      castShadow
    );
    batchCyl(
      batcher,
      r * 0.68,
      r * 0.68,
      0.25,
      18,
      bodyPaintMat,
      { x: 0, y: p.deckY * 0.85, z: rearZEnd - 0.09 },
      { x: Math.PI / 2, y: 0, z: 0 }
    );
  }

  // Brand Lights
  buildBrandLights(
    batcher,
    arch,
    spec.designId,
    W,
    p.hoodFrontY,
    p.rearTopY,
    noseZ,
    rearZEnd,
    p.sillY,
    trimMat,
    chromeMat,
    darkInnerMat,
    headMat,
    tailMat,
    amberMat,
    headGlowPositions,
    tailGlowPositions
  );

  // Batch everything static!
  batcher.buildInto(group);

  return {
    bodyGroup: group,
    hoodMesh,
    frontBumper,
    rearBumper,
    headlightMats,
    taillightMats,
    headGlowPositions,
    tailGlowPositions,
    sillY: p.sillY,
  };
}

// =========================================================================
// PICKUP TRUCKS, EL CAMINO & OPEN-TOP 4X4s (OPEN CARGO BEDS + DUAL REAR ARCHES)
// =========================================================================
function buildPickupOr4x4Shell(
  spec: BaseVehicleSpec,
  batcher: StaticMeshBatcher,
  group: THREE.Group,
  bodyPaintMat: THREE.Material,
  glassMat: THREE.Material,
  trimMat: THREE.Material,
  carbonMat: THREE.Material,
  chromeMat: THREE.Material,
  darkInnerMat: THREE.Material,
  alloyMat: THREE.Material,
  headMat: THREE.MeshStandardMaterial,
  tailMat: THREE.MeshStandardMaterial,
  amberMat: THREE.MeshStandardMaterial,
  headGlowPositions: THREE.Vector3[],
  tailGlowPositions: THREE.Vector3[],
  castShadow: boolean
): CarShellResult {
  const arch = spec.bodyArchetype;
  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const r = spec.wheelRadius;
  const halfWB = spec.wheelbase * 0.5;
  const noseZ = 0.49 * L;
  const rearZEnd = -0.5 * L;
  const isElCamino = arch === 'elcamino';
  const isWrangler = arch === 'wrangler';
  const is6x6 = arch === 'truck6x6';
  const isDually = arch === 'dually';
  const isBaja = arch === 'baja';

  const sillY = isElCamino ? 0.18 : r * 0.62;
  const wheelCY = r + 0.01;
  const archR = r + (isElCamino ? 0.055 : 0.09);

  const hoodFrontY = isElCamino ? 0.64 : H * 0.56;
  const hoodY = isElCamino ? H * 0.62 : H * 0.6;
  const hoodZ = isElCamino ? 0.08 : isWrangler ? 0.16 : 0.15;
  const wsTopZ = isElCamino ? -0.05 : isWrangler ? 0.03 : 0.03;
  const cabBackZ = isElCamino ? -0.17 : isWrangler ? -0.45 : isDually || is6x6 ? -0.14 : -0.11;
  const beltY = isElCamino ? H * 0.63 : H * 0.58;
  const roofY = H * 0.98;

  // Axle positions for arch cutouts
  const axlesZ = is6x6
    ? [-halfWB - r * 1.18, -halfWB + r * 1.18, halfWB]
    : [-halfWB, halfWB];

  // Lower body shell (extends rear to front along full length, leaving top open behind cabBackZ!)
  const lowerShape = new THREE.Shape();
  traceBottomWithArches(
    lowerShape,
    axlesZ,
    archR,
    wheelCY,
    sillY,
    noseZ,
    isElCamino ? 0.2 : sillY + 0.08,
    rearZEnd,
    isElCamino ? 0.23 : sillY + 0.1
  );
  lowerShape.quadraticCurveTo(noseZ + 0.02, hoodFrontY * 0.72, noseZ - 0.1, hoodFrontY);
  lowerShape.lineTo(hoodZ * L, hoodY);
  lowerShape.lineTo(cabBackZ * L, beltY);
  lowerShape.lineTo(rearZEnd, beltY - 0.02);
  lowerShape.lineTo(rearZEnd, isElCamino ? 0.23 : sillY + 0.1);

  // Extrude outer side walls if pickup bed OR full lower body up to beltline + bed recess!
  if (isWrangler) {
    const lowerGeo = buildExtrudedSideProfile(lowerShape, W * 0.94, 0.035, 0.06, 14);
    batcher.add(lowerGeo, bodyPaintMat, { x: 0, y: 0, z: 0 }, undefined, undefined, {
      castShadow,
      receiveShadow: true,
    });
    lowerGeo.dispose();
  } else {
    // Front engine + cab solid section (from nose to cabBackZ), then left/right open cargo bed side walls!
    const frontGeo = buildExtrudedSideProfile(
      (() => {
        const s = new THREE.Shape();
        const frontOnly = axlesZ.filter((z) => z > cabBackZ * L - 0.1);
        traceBottomWithArches(
          s,
          frontOnly,
          archR,
          wheelCY,
          sillY,
          noseZ,
          isElCamino ? 0.2 : sillY + 0.08,
          cabBackZ * L,
          sillY
        );
        s.quadraticCurveTo(noseZ + 0.02, hoodFrontY * 0.72, noseZ - 0.1, hoodFrontY);
        s.lineTo(hoodZ * L, hoodY);
        s.lineTo(cabBackZ * L, beltY);
        s.closePath();
        return s;
      })(),
      W * (isElCamino ? 0.98 : 0.94),
      0.04,
      0.07,
      14
    );
    batcher.add(frontGeo, bodyPaintMat, { x: 0, y: 0, z: 0 }, undefined, undefined, {
      castShadow,
      receiveShadow: true,
    });
    frontGeo.dispose();

    // Open pickup cargo bed side walls (left & right outer bed rails + wheel cutouts!)
    const bedWallShape = new THREE.Shape();
    const rearOnly = axlesZ.filter((z) => z <= cabBackZ * L + 0.2);
    traceBottomWithArches(
      bedWallShape,
      rearOnly,
      archR,
      wheelCY,
      sillY,
      cabBackZ * L + 0.04,
      sillY,
      rearZEnd,
      isElCamino ? 0.23 : sillY + 0.1
    );
    bedWallShape.lineTo(cabBackZ * L + 0.04, beltY);
    bedWallShape.lineTo(rearZEnd, beltY - 0.02);
    bedWallShape.closePath();

    const bedWallW = 0.22;
    const bedWallGeo = buildExtrudedSideProfile(bedWallShape, bedWallW, 0.025, 0.03, 12);
    for (const s of [-1, 1]) {
      batcher.add(
        bedWallGeo,
        bodyPaintMat,
        { x: s * (W * 0.5 - bedWallW * 0.55), y: 0, z: 0 },
        undefined,
        undefined,
        { castShadow, receiveShadow: true }
      );
    }
    bedWallGeo.dispose();

    // Dark ribbed open bed floor + tailgate
    const bedLen = (cabBackZ - -0.5) * L - 0.06;
    const bedCenterZ = (cabBackZ * L + rearZEnd) * 0.5;
    batchBox(batcher, W * 0.82, 0.14, bedLen, darkInnerMat, {
      x: 0,
      y: sillY + 0.22,
      z: bedCenterZ + 0.04,
    });
    batchBox(batcher, W * 0.92, beltY - sillY - 0.12, 0.12, bodyPaintMat, {
      x: 0,
      y: (beltY + sillY + 0.12) * 0.5,
      z: rearZEnd + 0.06,
    });
    // Chrome El Camino bed top rails
    if (isElCamino) {
      for (const s of [-1, 1]) {
        batchBox(batcher, 0.04, 0.03, bedLen * 0.9, chromeMat, {
          x: s * (W * 0.44),
          y: beltY + 0.02,
          z: bedCenterZ,
        });
      }
    }
  }

  // Wide flared Dually rear fenders on Titan Dually
  if (isDually) {
    for (const s of [-1, 1]) {
      batchBox(
        batcher,
        0.28,
        0.36,
        r * 2.4,
        bodyPaintMat,
        { x: s * (W * 0.54), y: wheelCY + 0.18, z: -halfWB },
        undefined,
        castShadow
      );
    }
  }

  // Flat Jeep Wrangler side fender flares
  if (isWrangler) {
    for (const s of [-1, 1]) {
      for (const wz of axlesZ) {
        batchBox(batcher, 0.16, 0.065, archR * 2.1, trimMat, {
          x: s * (W * 0.51),
          y: wheelCY + archR * 0.82,
          z: wz,
        });
      }
    }
  }

  // Baja Trophy Truck tubular chase rack & dual angled spare tires in open bed!
  if (isBaja) {
    const bedZ = (cabBackZ * L + rearZEnd) * 0.5;
    for (const s of [-1, 1]) {
      batchCyl(
        batcher,
        0.045,
        0.045,
        0.72,
        8,
        trimMat,
        { x: s * (W * 0.34), y: beltY + 0.28, z: bedZ + 0.12 },
        { x: 0.48, y: 0, z: 0 }
      );
    }
    for (const sx of [-0.42, 0.42]) {
      batchCyl(
        batcher,
        r * 0.86,
        r * 0.86,
        0.32,
        16,
        darkInnerMat,
        { x: sx, y: beltY + 0.06, z: bedZ - 0.15 },
        { x: 0.65, y: 0, z: 0 },
        castShadow
      );
      batchCyl(
        batcher,
        r * 0.55,
        r * 0.55,
        0.34,
        14,
        alloyMat,
        { x: sx, y: beltY + 0.06, z: bedZ - 0.15 },
        { x: 0.65, y: 0, z: 0 }
      );
    }
  }

  // Mudrunner 6x6 roof LED bar + snorkel + heavy steel front bullbar
  if (is6x6) {
    batchBox(batcher, W * 0.68, 0.075, 0.12, trimMat, { x: 0, y: roofY + 0.06, z: wsTopZ * L - 0.04 });
    batchBox(batcher, W * 0.62, 0.045, 0.04, headMat, { x: 0, y: roofY + 0.06, z: wsTopZ * L + 0.03 });
    // Air snorkel on right A-pillar
    batchBox(batcher, 0.09, H * 0.42, 0.09, trimMat, {
      x: -(W * 0.46),
      y: (beltY + roofY) * 0.5,
      z: hoodZ * L - 0.06,
    });
  }

  // Separate damageable hood
  const hoodLen = Math.max(0.5, (0.46 - hoodZ) * L);
  const hoodCenterZ = (0.46 + hoodZ) * 0.5 * L;
  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.045, hoodLen), bodyPaintMat);
  hoodMesh.position.set(0, (hoodFrontY + hoodY) * 0.5 + 0.025, hoodCenterZ);
  hoodMesh.rotation.x = Math.atan2(hoodY - hoodFrontY, hoodLen) * 0.9;
  hoodMesh.castShadow = castShadow;
  group.add(hoodMesh);

  // Cab Greenhouse
  const cabW = W * (isElCamino ? 0.74 : 0.8);
  const cabSideShape = new THREE.Shape();
  cabSideShape.moveTo(cabBackZ * L, beltY - 0.02);
  cabSideShape.lineTo(hoodZ * L, hoodY - 0.02);
  cabSideShape.lineTo(wsTopZ * L, roofY);
  cabSideShape.lineTo((cabBackZ + 0.06) * L, roofY - 0.01);
  cabSideShape.closePath();

  if (!isWrangler) {
    const cHole = new THREE.Path();
    cHole.moveTo((hoodZ - 0.03) * L, beltY + 0.04);
    cHole.lineTo((wsTopZ + 0.02) * L, roofY - 0.08);
    cHole.lineTo((cabBackZ + 0.1) * L, roofY - 0.08);
    cHole.lineTo((cabBackZ + 0.06) * L, beltY + 0.04);
    cHole.closePath();
    cabSideShape.holes.push(cHole);
    const cabArchGeo = buildExtrudedSideProfile(cabSideShape, 0.09, 0.018, 0.02, 10);
    for (const s of [-1, 1]) {
      batcher.add(
        cabArchGeo,
        bodyPaintMat,
        { x: s * (cabW * 0.5), y: 0, z: 0 },
        { x: 0, y: 0, z: s * (isElCamino ? 0.12 : 0.06) },
        undefined,
        { castShadow, receiveShadow: true }
      );
    }
    cabArchGeo.dispose();

    // Cab roof panel
    const roofZ0 = wsTopZ * L + 0.03;
    const roofZ1 = (cabBackZ + 0.06) * L;
    batchBox(
      batcher,
      cabW * 0.94,
      0.065,
      Math.abs(roofZ0 - roofZ1),
      bodyPaintMat,
      { x: 0, y: roofY - 0.03, z: (roofZ0 + roofZ1) * 0.5 },
      undefined,
      castShadow
    );
    // Cab rear glass
    const backWinGeo = new THREE.PlaneGeometry(cabW * 0.82, roofY - beltY - 0.1);
    batcher.add(
      backWinGeo,
      glassMat,
      { x: 0, y: (roofY + beltY) * 0.5, z: cabBackZ * L + 0.03 },
      { x: 0, y: Math.PI, z: 0 }
    );
    backWinGeo.dispose();
  } else {
    // Open-top Wrangler Sport Rollbar Cage + Spare tire on tailgate!
    for (const s of [-1, 1]) {
      // Exposed front A-pillars framing upright windshield
      batchBox(batcher, 0.075, roofY - beltY + 0.04, 0.08, bodyPaintMat, {
        x: s * (cabW * 0.46),
        y: (beltY + roofY) * 0.5,
        z: ((hoodZ + wsTopZ) * 0.5) * L,
      }, { x: -0.36, y: 0, z: 0 });
      // Side rollbars
      batchCyl(batcher, 0.038, 0.038, Math.abs(wsTopZ - cabBackZ) * L, 8, trimMat, {
        x: s * (cabW * 0.44),
        y: roofY - 0.04,
        z: (wsTopZ + cabBackZ) * 0.5 * L,
      }, { x: Math.PI / 2, y: 0, z: 0 });
      // Rear vertical rollbar posts
      batchCyl(batcher, 0.04, 0.04, roofY - beltY, 8, trimMat, {
        x: s * (cabW * 0.44),
        y: (beltY + roofY) * 0.5,
        z: cabBackZ * L,
      });
    }
    batchBox(batcher, cabW * 0.94, 0.06, 0.08, bodyPaintMat, {
      x: 0,
      y: roofY - 0.02,
      z: wsTopZ * L,
    });
    batchCyl(batcher, 0.038, 0.038, cabW * 0.88, 8, trimMat, {
      x: 0,
      y: roofY - 0.04,
      z: cabBackZ * L,
    }, { x: 0, y: 0, z: Math.PI / 2 });
    // Rear tailgate spare tire
    batchCyl(
      batcher,
      r * 0.88,
      r * 0.88,
      spec.wheelWidth * 0.9,
      18,
      darkInnerMat,
      { x: 0, y: beltY - 0.06, z: rearZEnd - spec.wheelWidth * 0.46 },
      { x: Math.PI / 2, y: 0, z: 0 },
      castShadow
    );
    batchCyl(
      batcher,
      r * 0.56,
      r * 0.56,
      spec.wheelWidth * 0.92,
      14,
      alloyMat,
      { x: 0, y: beltY - 0.06, z: rearZEnd - spec.wheelWidth * 0.46 },
      { x: Math.PI / 2, y: 0, z: 0 }
    );
  }

  // Front windshield glass
  const wsLen = Math.hypot((hoodZ - wsTopZ) * L, roofY - hoodY);
  const wsAng = Math.atan2((hoodZ - wsTopZ) * L, roofY - hoodY);
  const wsGeo = new THREE.PlaneGeometry(cabW * 0.88, wsLen * 0.96);
  batcher.add(
    wsGeo,
    glassMat,
    { x: 0, y: (hoodY + roofY) * 0.5, z: (hoodZ + wsTopZ) * 0.5 * L },
    { x: -wsAng, y: 0, z: 0 }
  );
  wsGeo.dispose();

  // Mirrors & Running board side steps
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.17, 0.1, 0.13, trimMat, {
      x: s * (cabW * 0.54),
      y: beltY + 0.09,
      z: hoodZ * L - 0.18,
    });
    if (!isElCamino) {
      batchBox(batcher, 0.16, 0.055, spec.wheelbase - archR * 1.9, trimMat, {
        x: s * (W * 0.48),
        y: sillY + 0.05,
        z: 0,
      });
    }
  }

  // Dually / Heavy truck 5 amber cab roof marker lights
  if (isDually) {
    for (let i = -2; i <= 2; i++) {
      batchBox(batcher, 0.09, 0.035, 0.06, amberMat, { x: i * 0.24, y: roofY + 0.015, z: wsTopZ * L - 0.06 });
    }
  }

  // Front & Rear Heavy Bumpers / Skid Plate
  const fBumpMat = isElCamino || isDually ? chromeMat : isBaja ? alloyMat : trimMat;
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.18, 0.26), fBumpMat);
  frontBumper.position.set(0, sillY + 0.06, noseZ + 0.02);
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, 0.16, 0.2), fBumpMat);
  rearBumper.position.set(0, sillY + 0.08, rearZEnd - 0.02);
  group.add(rearBumper);

  // Grilles & Headlights / Taillights
  if (isWrangler) {
    // Signature 7-slot Wrangler vertical grille + round headlamps!
    batchBox(batcher, W * 0.88, 0.38, 0.08, bodyPaintMat, { x: 0, y: hoodFrontY - 0.18, z: noseZ });
    for (let i = -3; i <= 3; i++) {
      batchBox(batcher, 0.065, 0.28, 0.095, darkInnerMat, {
        x: i * 0.12,
        y: hoodFrontY - 0.18,
        z: noseZ + 0.005,
      });
    }
    for (const s of [-1, 1]) {
      batchCyl(
        batcher,
        0.13,
        0.13,
        0.08,
        14,
        headMat,
        { x: s * W * 0.33, y: hoodFrontY - 0.16, z: noseZ + 0.02 },
        { x: Math.PI / 2, y: 0, z: 0 }
      );
      headGlowPositions.push(new THREE.Vector3(s * W * 0.33, hoodFrontY - 0.16, noseZ + 0.1));
    }
  } else {
    // Heavy truck grille + large dual headlamps
    const gMat = isDually ? chromeMat : trimMat;
    batchBox(batcher, W * 0.52, 0.36, 0.09, gMat, { x: 0, y: hoodFrontY - 0.22, z: noseZ });
    batchBox(batcher, W * 0.45, 0.29, 0.1, darkInnerMat, { x: 0, y: hoodFrontY - 0.22, z: noseZ + 0.005 });
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.28, 0.22, 0.09, headMat, {
        x: s * (W * 0.35),
        y: hoodFrontY - 0.2,
        z: noseZ + 0.01,
      });
      headGlowPositions.push(new THREE.Vector3(s * (W * 0.35), hoodFrontY - 0.2, noseZ + 0.1));
    }
  }

  // Tall vertical truck taillights on tailgate flanks
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.12, 0.32, 0.06, tailMat, {
      x: s * (W * 0.44),
      y: beltY - 0.22,
      z: rearZEnd,
    });
    tailGlowPositions.push(new THREE.Vector3(s * (W * 0.44), beltY - 0.22, rearZEnd - 0.08));
  }

  return {
    bodyGroup: group,
    hoodMesh,
    frontBumper,
    rearBumper,
    headlightMats: [headMat],
    taillightMats: [tailMat],
    headGlowPositions,
    tailGlowPositions,
    sillY,
  };
}

// =========================================================================
// CARGO VAN / MEDEVAC AMBULANCE / SWAT ARMORED JUGGERNAUT
// =========================================================================
function buildVanBoxShell(
  spec: BaseVehicleSpec,
  batcher: StaticMeshBatcher,
  group: THREE.Group,
  bodyPaintMat: THREE.Material,
  glassMat: THREE.Material,
  trimMat: THREE.Material,
  carbonMat: THREE.Material,
  chromeMat: THREE.Material,
  darkInnerMat: THREE.Material,
  whitePaintMat: THREE.Material,
  redEmblemMat: THREE.Material,
  headMat: THREE.MeshStandardMaterial,
  tailMat: THREE.MeshStandardMaterial,
  amberMat: THREE.MeshStandardMaterial,
  headGlowPositions: THREE.Vector3[],
  tailGlowPositions: THREE.Vector3[],
  castShadow: boolean
): CarShellResult {
  const arch = spec.bodyArchetype;
  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const r = spec.wheelRadius;
  const halfWB = spec.wheelbase * 0.5;
  const wheelCY = r + 0.01;
  const sillY = r * 0.56;
  const noseZ = 0.49 * L;
  const rearZEnd = -0.5 * L;
  const hoodZ = 0.32 * L;
  const wsTopZ = 0.21 * L;
  const hoodY = H * 0.46;

  // Main extruded cab + cargo box / armored hull
  const shape = new THREE.Shape();
  traceBottomWithArches(shape, [-halfWB, halfWB], r + 0.08, wheelCY, sillY, noseZ, sillY + 0.08, rearZEnd, sillY + 0.08);
  if (arch === 'swat') {
    // Sloped faceted armored SWAT BearCat profile!
    shape.lineTo(noseZ - 0.08, hoodY * 1.05);
    shape.lineTo(hoodZ, hoodY * 1.15);
    shape.lineTo(wsTopZ - 0.1, H);
    shape.lineTo(rearZEnd + 0.18, H);
    shape.lineTo(rearZEnd, H * 0.85);
    shape.closePath();
  } else {
    shape.quadraticCurveTo(noseZ + 0.02, hoodY * 0.65, noseZ - 0.12, hoodY * 0.86);
    shape.lineTo(hoodZ, hoodY);
    shape.lineTo(wsTopZ, H);
    if (arch === 'ambulance') {
      // Forward van cab step-up into tall ambulance box module
      shape.lineTo(0.11 * L, H * 0.84);
      shape.lineTo(0.11 * L, H);
    }
    shape.lineTo(rearZEnd + 0.05, H);
    shape.lineTo(rearZEnd, H - 0.08);
    shape.closePath();
  }

  const hullGeo = buildExtrudedSideProfile(shape, W, 0.04, 0.06, 12);
  batcher.add(hullGeo, bodyPaintMat, { x: 0, y: 0, z: 0 }, undefined, undefined, {
    castShadow,
    receiveShadow: true,
  });
  hullGeo.dispose();

  // Hood mesh
  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, 0.04, 0.68), bodyPaintMat);
  hoodMesh.position.set(0, hoodY * 0.94, (noseZ + hoodZ) * 0.5);
  hoodMesh.rotation.x = 0.22;
  group.add(hoodMesh);

  // Windshield glass (split narrow armored slits on SWAT, wide panorama on van/ambulance)
  const wsLen = Math.hypot(hoodZ - wsTopZ, H - hoodY);
  const wsAng = Math.atan2(hoodZ - wsTopZ, H - hoodY);
  if (arch === 'swat') {
    for (const s of [-1, 1]) {
      const slit = new THREE.PlaneGeometry(W * 0.26, 0.24);
      batcher.add(
        slit,
        glassMat,
        { x: s * W * 0.22, y: (hoodY * 1.15 + H) * 0.5, z: (hoodZ + wsTopZ) * 0.5 },
        { x: -wsAng, y: 0, z: 0 }
      );
      slit.dispose();
    }
    // Armored turret roof hatch + small ballistic side gun ports
    batchCyl(batcher, 0.42, 0.45, 0.14, 10, trimMat, { x: 0, y: H + 0.05, z: -0.2 }, undefined, castShadow);
    for (const s of [-1, 1]) {
      for (const sz of [0.1 * L, -0.08 * L, -0.28 * L]) {
        batchBox(batcher, 0.04, 0.16, 0.28, darkInnerMat, { x: s * (W * 0.495), y: H * 0.74, z: sz });
      }
    }
  } else {
    const wsGeo = new THREE.PlaneGeometry(W * 0.82, wsLen * 0.84);
    batcher.add(
      wsGeo,
      glassMat,
      { x: 0, y: (hoodY + H * (arch === 'ambulance' ? 0.84 : 0.96)) * 0.5, z: (hoodZ + wsTopZ) * 0.5 + 0.02 },
      { x: -wsAng, y: 0, z: 0 }
    );
    wsGeo.dispose();

    // Cab door side windows
    const sideCabWin = new THREE.PlaneGeometry(0.65, 0.46);
    for (const s of [-1, 1]) {
      batcher.add(
        sideCabWin,
        glassMat,
        { x: s * (W * 0.495), y: H * 0.66, z: wsTopZ - 0.18 },
        { x: 0, y: s * (Math.PI / 2), z: 0 }
      );
    }
    sideCabWin.dispose();
  }

  // MedEvac Ambulance emergency crimson stripe & 3D red cross emblems!
  if (arch === 'ambulance') {
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.03, 0.22, L * 0.58, redEmblemMat, {
        x: s * (W * 0.502),
        y: H * 0.48,
        z: -0.18 * L,
      });
      // Red cross badge
      batchBox(batcher, 0.035, 0.44, 0.14, redEmblemMat, { x: s * (W * 0.506), y: H * 0.74, z: -0.16 * L });
      batchBox(batcher, 0.035, 0.14, 0.44, redEmblemMat, { x: s * (W * 0.506), y: H * 0.74, z: -0.16 * L });
    }
    // Front brow red cross above cab
    batchBox(batcher, 0.14, 0.34, 0.04, redEmblemMat, { x: 0, y: H * 0.91, z: 0.11 * L + 0.02 });
    batchBox(batcher, 0.34, 0.12, 0.04, redEmblemMat, { x: 0, y: H * 0.91, z: 0.11 * L + 0.02 });
    // Red perimeter box corner strobes
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.18, 0.09, 0.09, redEmblemMat, { x: s * (W * 0.4), y: H * 0.94, z: 0.11 * L + 0.03 });
      batchBox(batcher, 0.18, 0.09, 0.09, redEmblemMat, { x: s * (W * 0.4), y: H * 0.94, z: rearZEnd - 0.02 });
    }
  } else if (arch === 'cargovan') {
    // Clean stamped side cargo panel trim + rear vertical barn-door seam
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.03, 0.1, L * 0.56, trimMat, { x: s * (W * 0.5), y: H * 0.4, z: -0.14 * L });
    }
    batchBox(batcher, 0.03, H * 0.68, 0.03, trimMat, { x: 0, y: H * 0.56, z: rearZEnd - 0.01 });
  }

  // Heavy Bumpers
  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.98, arch === 'swat' ? 0.32 : 0.2, arch === 'swat' ? 0.36 : 0.24),
    arch === 'swat' ? carbonMat : trimMat
  );
  frontBumper.position.set(0, sillY + 0.08, noseZ + (arch === 'swat' ? 0.08 : 0.01));
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.18, 0.2), trimMat);
  rearBumper.position.set(0, sillY + 0.08, rearZEnd - 0.01);
  group.add(rearBumper);

  // Grille & Headlights / Taillights
  batchBox(batcher, W * 0.5, 0.28, 0.08, arch === 'swat' ? trimMat : chromeMat, {
    x: 0,
    y: hoodY * 0.62,
    z: noseZ,
  });
  batchBox(batcher, W * 0.44, 0.22, 0.09, darkInnerMat, {
    x: 0,
    y: hoodY * 0.62,
    z: noseZ + 0.005,
  });

  for (const s of [-1, 1]) {
    batchBox(batcher, 0.28, 0.2, 0.07, headMat, {
      x: s * (W * 0.36),
      y: hoodY * 0.62,
      z: noseZ + 0.005,
    });
    headGlowPositions.push(new THREE.Vector3(s * (W * 0.36), hoodY * 0.62, noseZ + 0.1));

    batchBox(batcher, 0.14, 0.42, 0.06, tailMat, {
      x: s * (W * 0.43),
      y: sillY + 0.48,
      z: rearZEnd,
    });
    tailGlowPositions.push(new THREE.Vector3(s * (W * 0.43), sillY + 0.48, rearZEnd - 0.08));
  }

  return {
    bodyGroup: group,
    hoodMesh,
    frontBumper,
    rearBumper,
    headlightMats: [headMat],
    taillightMats: [tailMat],
    headGlowPositions,
    tailGlowPositions,
    sillY,
  };
}

// =========================================================================
// METRO TRANSIT BUS (9.4m SINGLE-DECK COACH)
// =========================================================================
function buildTransitBusShell(
  spec: BaseVehicleSpec,
  batcher: StaticMeshBatcher,
  group: THREE.Group,
  bodyPaintMat: THREE.Material,
  glassMat: THREE.Material,
  trimMat: THREE.Material,
  chromeMat: THREE.Material,
  darkInnerMat: THREE.Material,
  whitePaintMat: THREE.Material,
  headMat: THREE.MeshStandardMaterial,
  tailMat: THREE.MeshStandardMaterial,
  amberMat: THREE.MeshStandardMaterial,
  headGlowPositions: THREE.Vector3[],
  tailGlowPositions: THREE.Vector3[],
  castShadow: boolean
): CarShellResult {
  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const r = spec.wheelRadius;
  const halfWB = spec.wheelbase * 0.5;
  const sillY = r * 0.46;
  const noseZ = 0.495 * L;
  const rearZEnd = -0.5 * L;

  const shape = new THREE.Shape();
  traceBottomWithArches(shape, [-halfWB, halfWB], r + 0.09, r + 0.01, sillY, noseZ, sillY + 0.05, rearZEnd, sillY + 0.05);
  shape.lineTo(noseZ, H - 0.16);
  shape.quadraticCurveTo(noseZ - 0.02, H, noseZ - 0.25, H);
  shape.lineTo(rearZEnd + 0.2, H);
  shape.lineTo(rearZEnd, H - 0.15);
  shape.closePath();

  const busGeo = buildExtrudedSideProfile(shape, W, 0.035, 0.05, 10);
  batcher.add(busGeo, bodyPaintMat, { x: 0, y: 0, z: 0 }, undefined, undefined, {
    castShadow,
    receiveShadow: true,
  });
  busGeo.dispose();

  // White transit upper livery stripe + roof A/C pod
  batchBox(batcher, W * 1.005, 0.18, L * 0.92, whitePaintMat, { x: 0, y: H * 0.46, z: 0 });
  batchBox(batcher, W * 0.62, 0.2, L * 0.34, whitePaintMat, { x: 0, y: H + 0.08, z: -0.4 }, undefined, castShadow);

  // Huge panoramic front windshield & glowing amber destination LED marquee!
  const wsGeo = new THREE.PlaneGeometry(W * 0.88, H * 0.4);
  batcher.add(wsGeo, glassMat, { x: 0, y: H * 0.66, z: noseZ + 0.01 });
  wsGeo.dispose();
  batchBox(batcher, W * 0.56, 0.18, 0.05, darkInnerMat, { x: 0, y: H * 0.89, z: noseZ + 0.01 });
  batchBox(batcher, W * 0.48, 0.09, 0.06, amberMat, { x: 0, y: H * 0.89, z: noseZ + 0.015 });

  // Continuous passenger window strip along left & right sides (6 window bays!)
  const winBandGeo = new THREE.PlaneGeometry(L * 0.82, H * 0.36);
  for (const s of [-1, 1]) {
    batcher.add(
      winBandGeo,
      glassMat,
      { x: s * (W * 0.503), y: H * 0.66, z: 0.04 },
      { x: 0, y: s * (Math.PI / 2), z: 0 }
    );
    // Window frame vertical mullions
    for (let i = -3; i <= 3; i++) {
      batchBox(batcher, 0.04, H * 0.38, 0.08, trimMat, {
        x: s * (W * 0.504),
        y: H * 0.66,
        z: i * (L * 0.13),
      });
    }
  }
  winBandGeo.dispose();

  // Front transit doors on right side (-X)
  batchBox(batcher, 0.05, H * 0.68, 0.95, darkInnerMat, { x: -(W * 0.502), y: H * 0.48, z: noseZ - 0.85 });

  // Rear engine vent grille
  batchBox(batcher, W * 0.72, 0.55, 0.05, darkInnerMat, { x: 0, y: H * 0.35, z: rearZEnd - 0.01 });

  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.06, 0.3), bodyPaintMat);
  hoodMesh.position.set(0, H * 0.4, noseZ - 0.1);
  group.add(hoodMesh);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.2, 0.22), trimMat);
  frontBumper.position.set(0, sillY + 0.06, noseZ + 0.02);
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.2, 0.2), trimMat);
  rearBumper.position.set(0, sillY + 0.06, rearZEnd - 0.01);
  group.add(rearBumper);

  for (const s of [-1, 1]) {
    batchBox(batcher, 0.34, 0.16, 0.07, headMat, { x: s * (W * 0.36), y: sillY + 0.34, z: noseZ + 0.01 });
    headGlowPositions.push(new THREE.Vector3(s * (W * 0.36), sillY + 0.34, noseZ + 0.1));

    batchBox(batcher, 0.16, 0.46, 0.06, tailMat, { x: s * (W * 0.43), y: sillY + 0.52, z: rearZEnd });
    tailGlowPositions.push(new THREE.Vector3(s * (W * 0.43), sillY + 0.52, rearZEnd - 0.08));
  }

  return {
    bodyGroup: group,
    hoodMesh,
    frontBumper,
    rearBumper,
    headlightMats: [headMat],
    taillightMats: [tailMat],
    headGlowPositions,
    tailGlowPositions,
    sillY,
  };
}

// =========================================================================
// GOLIATH SEMI-TRUCK (PETERBILT 379 LONG-NOSE + SLEEPER + DUAL CHROME STACKS + 6 WHEELS)
// =========================================================================
function buildSemiTruckShell(
  spec: BaseVehicleSpec,
  batcher: StaticMeshBatcher,
  group: THREE.Group,
  bodyPaintMat: THREE.Material,
  glassMat: THREE.Material,
  trimMat: THREE.Material,
  carbonMat: THREE.Material,
  chromeMat: THREE.Material,
  darkInnerMat: THREE.Material,
  alloyMat: THREE.Material,
  headMat: THREE.MeshStandardMaterial,
  tailMat: THREE.MeshStandardMaterial,
  amberMat: THREE.MeshStandardMaterial,
  headGlowPositions: THREE.Vector3[],
  tailGlowPositions: THREE.Vector3[],
  castShadow: boolean
): CarShellResult {
  const L = spec.length; // 7.4m
  const W = spec.width; // 2.48m
  const H = spec.height; // 2.85m
  const r = spec.wheelRadius;
  const halfWB = spec.wheelbase * 0.5;
  const sillY = r * 0.62;
  const noseZ = 0.49 * L;
  const rearZEnd = -0.5 * L;

  // Exposed heavy steel tractor chassis frame rails running full length
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.2, 0.24, L * 0.94, trimMat, {
      x: s * (W * 0.22),
      y: r + 0.06,
      z: 0,
    });
  }
  // Fifth-wheel tractor coupling hitch over tandem rear axles!
  batchCyl(batcher, 0.55, 0.55, 0.09, 14, carbonMat, {
    x: 0,
    y: r + 0.22,
    z: -halfWB,
  });

  // Heavy cylindrical chrome diesel fuel tanks & entry steps under the cab
  for (const s of [-1, 1]) {
    batchCyl(
      batcher,
      0.34,
      0.34,
      1.65,
      14,
      chromeMat,
      { x: s * (W * 0.42), y: r + 0.02, z: 0.15 },
      { x: Math.PI / 2, y: 0, z: 0 },
      castShadow
    );
  }

  // Long rectangular Peterbilt nose hood (`z` from +1.2 to +noseZ)
  const hoodBackZ = 0.16 * L;
  const hoodLen = noseZ - hoodBackZ;
  const hoodH = H * 0.52;
  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(W * 0.66, hoodH, hoodLen), bodyPaintMat);
  hoodMesh.position.set(0, r + hoodH * 0.45, (noseZ + hoodBackZ) * 0.5);
  hoodMesh.castShadow = castShadow;
  group.add(hoodMesh);

  // Flared front steer-axle fenders
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.4, 0.14, r * 2.35, bodyPaintMat, {
      x: s * (W * 0.42),
      y: r * 2.02,
      z: halfWB,
    }, undefined, castShadow);
    // Chrome external air cleaner cans flanking firewall
    batchCyl(batcher, 0.19, 0.19, 0.62, 12, chromeMat, {
      x: s * (W * 0.4),
      y: r + hoodH * 0.58,
      z: hoodBackZ + 0.18,
    });
  }

  // Tall Cab + Raised Sleeper Berth (`z` from -0.6 to hoodBackZ)
  const sleeperRearZ = -0.09 * L;
  const cabLen = hoodBackZ - sleeperRearZ;
  batchBox(
    batcher,
    W * 0.88,
    H - (r + 0.18),
    cabLen,
    bodyPaintMat,
    { x: 0, y: (H + r + 0.18) * 0.5, z: (hoodBackZ + sleeperRearZ) * 0.5 },
    undefined,
    castShadow
  );
  // Sleeper roof aero spoiler fairing
  batchBox(
    batcher,
    W * 0.84,
    0.26,
    cabLen * 0.55,
    bodyPaintMat,
    { x: 0, y: H + 0.08, z: sleeperRearZ + cabLen * 0.3 },
    { x: 0.25, y: 0, z: 0 },
    castShadow
  );

  // Twin split flat windshield + chrome drop sun visor + 5 amber cab lights
  for (const s of [-1, 1]) {
    const ws = new THREE.PlaneGeometry(W * 0.38, 0.62);
    batcher.add(ws, glassMat, { x: s * (W * 0.21), y: H * 0.78, z: hoodBackZ + 0.01 });
    ws.dispose();
    // Cab door glass
    const dw = new THREE.PlaneGeometry(0.75, 0.54);
    batcher.add(
      dw,
      glassMat,
      { x: s * (W * 0.445), y: H * 0.76, z: hoodBackZ - 0.52 },
      { x: 0, y: s * (Math.PI / 2), z: 0 }
    );
    dw.dispose();
    // Chrome semi-mirrors
    batchBox(batcher, 0.16, 0.46, 0.09, chromeMat, {
      x: s * (W * 0.53),
      y: H * 0.74,
      z: hoodBackZ - 0.12,
    });
  }
  batchBox(batcher, W * 0.9, 0.14, 0.22, chromeMat, {
    x: 0,
    y: H * 0.94,
    z: hoodBackZ + 0.09,
  }, { x: 0.32, y: 0, z: 0 });
  for (let i = -2; i <= 2; i++) {
    batchBox(batcher, 0.1, 0.05, 0.07, amberMat, { x: i * 0.32, y: H + 0.02, z: hoodBackZ + 0.02 });
  }

  // ICONIC DUAL VERTICAL CHROME EXHAUST STACKS rising cleanly behind the cab!
  for (const s of [-1, 1]) {
    batchCyl(
      batcher,
      0.085,
      0.085,
      H * 0.95,
      12,
      chromeMat,
      { x: s * (W * 0.46), y: H * 0.66, z: sleeperRearZ + 0.12 },
      undefined,
      castShadow
    );
  }

  // Tandem rear axle quarter mudguards
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.68, 0.05, 0.75, trimMat, {
      x: s * (W * 0.36),
      y: r * 2.04,
      z: -halfWB + r * 1.18,
    });
    batchBox(batcher, 0.52, 0.46, 0.04, trimMat, {
      x: s * (W * 0.36),
      y: r * 0.9,
      z: rearZEnd + 0.05,
    });
  }

  // Massive chrome rectangular front bumper + vertical slatted Peterbilt grille
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.34, 0.26), chromeMat);
  frontBumper.position.set(0, r * 0.85, noseZ + 0.06);
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.16, 0.14), trimMat);
  rearBumper.position.set(0, r * 0.85, rearZEnd + 0.02);
  group.add(rearBumper);

  batchBox(batcher, W * 0.54, hoodH * 0.88, 0.09, chromeMat, { x: 0, y: r + hoodH * 0.45, z: noseZ });
  for (let i = -3; i <= 3; i++) {
    batchBox(batcher, 0.035, hoodH * 0.76, 0.1, darkInnerMat, {
      x: i * 0.14,
      y: r + hoodH * 0.45,
      z: noseZ + 0.01,
    });
  }

  // Pod headlights on front fenders + rear frame taillights
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.24, 0.18, 0.18, chromeMat, { x: s * (W * 0.41), y: r * 1.98, z: noseZ - 0.14 });
    batchBox(batcher, 0.2, 0.14, 0.05, headMat, { x: s * (W * 0.41), y: r * 1.98, z: noseZ - 0.04 });
    headGlowPositions.push(new THREE.Vector3(s * (W * 0.41), r * 1.98, noseZ + 0.04));

    batchBox(batcher, 0.22, 0.1, 0.06, tailMat, { x: s * (W * 0.26), y: r * 0.92, z: rearZEnd });
    tailGlowPositions.push(new THREE.Vector3(s * (W * 0.26), r * 0.92, rearZEnd - 0.08));
  }

  return {
    bodyGroup: group,
    hoodMesh,
    frontBumper,
    rearBumper,
    headlightMats: [headMat],
    taillightMats: [tailMat],
    headGlowPositions,
    tailGlowPositions,
    sillY,
  };
}

// =========================================================================
// DOZER X-10 (HEAVY TRACKED BULLDOZER WITH CURVED STEEL BLADE & TRACKS)
// =========================================================================
function buildBulldozerShell(
  spec: BaseVehicleSpec,
  batcher: StaticMeshBatcher,
  group: THREE.Group,
  bodyPaintMat: THREE.Material,
  trimMat: THREE.Material,
  carbonMat: THREE.Material,
  chromeMat: THREE.Material,
  darkInnerMat: THREE.Material,
  alloyMat: THREE.Material,
  headMat: THREE.MeshStandardMaterial,
  tailMat: THREE.MeshStandardMaterial,
  amberMat: THREE.MeshStandardMaterial,
  headGlowPositions: THREE.Vector3[],
  tailGlowPositions: THREE.Vector3[],
  castShadow: boolean
): CarShellResult {
  const L = spec.length; // 5.4m
  const W = spec.width; // 2.9m
  const H = spec.height; // 2.65m
  const r = spec.wheelRadius; // 0.58m

  // 1. Armored Tracked Side Crawler Pods (Left & Right continuous tank treads!)
  const trackLen = L * 0.68;
  const trackH = r * 1.65;
  const trackW = 0.56;
  const trackCenterZ = -0.18;
  const trackY = trackH * 0.5;
  for (const s of [-1, 1]) {
    const tx = s * (W * 0.36);
    // Steel track roller frame beam
    batchBox(batcher, trackW * 0.72, trackH * 0.48, trackLen * 0.85, bodyPaintMat, {
      x: tx,
      y: trackY,
      z: trackCenterZ,
    }, undefined, castShadow);
    // Top & bottom continuous track tread belt
    batchBox(batcher, trackW, trackH * 0.96, trackLen * 0.82, darkInnerMat, {
      x: tx,
      y: trackY,
      z: trackCenterZ,
    }, undefined, castShadow);
    // Front & rear sprocket drums + cleats
    for (const endZ of [-trackLen * 0.42, trackLen * 0.42]) {
      batchCyl(
        batcher,
        trackH * 0.48,
        trackH * 0.48,
        trackW * 1.02,
        16,
        darkInnerMat,
        { x: tx, y: trackY, z: trackCenterZ + endZ },
        { x: 0, y: 0, z: Math.PI / 2 },
        castShadow
      );
      batchCyl(
        batcher,
        trackH * 0.32,
        trackH * 0.32,
        trackW * 1.06,
        12,
        bodyPaintMat,
        { x: tx, y: trackY, z: trackCenterZ + endZ },
        { x: 0, y: 0, z: Math.PI / 2 }
      );
    }
    // Steel grouser tread bars along top/front/rear of tracks
    for (let t = -5; t <= 5; t++) {
      batchBox(batcher, trackW * 1.05, 0.045, 0.09, alloyMat, {
        x: tx,
        y: trackH + 0.01,
        z: trackCenterZ + t * (trackLen * 0.075),
      });
    }
    // Heavy hydraulic push-arms linking track frames to massive front steel dozer blade!
    batchBox(
      batcher,
      0.16,
      0.2,
      L * 0.44,
      bodyPaintMat,
      { x: s * (W * 0.42), y: 0.48, z: L * 0.16 },
      { x: 0.08, y: 0, z: 0 },
      castShadow
    );
  }

  // 2. Massive Curved Steel Front Bulldozer Blade (also serves as frontBumper!)
  const bladeCurve = new THREE.Shape();
  bladeCurve.moveTo(0, 0);
  bladeCurve.lineTo(0.28, 0);
  bladeCurve.quadraticCurveTo(0.05, 0.65, 0.32, 1.28);
  bladeCurve.lineTo(0.18, 1.34);
  bladeCurve.quadraticCurveTo(-0.14, 0.65, 0, 0);
  const bladeGeo = buildExtrudedSideProfile(bladeCurve, W * 1.02, 0.02, 0.03, 12);
  const frontBumper = new THREE.Mesh(bladeGeo, alloyMat);
  frontBumper.position.set(0, 0.1, L * 0.38);
  frontBumper.castShadow = castShadow;
  frontBumper.receiveShadow = true;
  group.add(frontBumper);

  // Diagonal hydraulic tilt cylinders driving the blade
  for (const s of [-1, 1]) {
    batchCyl(
      batcher,
      0.07,
      0.08,
      1.15,
      10,
      chromeMat,
      { x: s * (W * 0.24), y: 1.08, z: L * 0.28 },
      { x: 1.05, y: 0, z: 0 }
    );
  }

  // 3. Diesel Engine Hood (damageable) + Louvers + Tall Exhaust Stack
  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(W * 0.46, 0.92, L * 0.34), bodyPaintMat);
  hoodMesh.position.set(0, 1.22, 0.52);
  hoodMesh.castShadow = castShadow;
  group.add(hoodMesh);

  // Front radiator grille + dark engine side louvers
  batchBox(batcher, W * 0.42, 0.78, 0.06, darkInnerMat, { x: 0, y: 1.22, z: 0.52 + L * 0.17 });
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.04, 0.54, L * 0.24, darkInnerMat, { x: s * (W * 0.232), y: 1.26, z: 0.52 });
  }
  // Vertical diesel exhaust stack + rain cap
  batchCyl(batcher, 0.085, 0.095, 1.05, 12, trimMat, { x: W * 0.12, y: 2.05, z: 0.65 }, undefined, castShadow);
  batchCyl(batcher, 0.15, 0.12, 0.12, 12, trimMat, { x: W * 0.12, y: 2.58, z: 0.65 });

  // 4. Heavy Open-Framed Steel ROPS Operator Cab + Rear Counterweight
  const cabZ = -0.95;
  batchBox(batcher, W * 0.56, 0.65, 1.35, carbonMat, { x: 0, y: 1.08, z: cabZ }, undefined, castShadow);
  // 4 heavy ROPS pillars + armored steel canopy roof
  for (const sx of [-1, 1]) {
    for (const sz of [-0.55, 0.55]) {
      batchBox(batcher, 0.11, H - 1.35, 0.11, trimMat, {
        x: sx * (W * 0.25),
        y: (H + 1.35) * 0.5,
        z: cabZ + sz,
      }, undefined, castShadow);
    }
  }
  batchBox(batcher, W * 0.58, 0.12, 1.38, bodyPaintMat, { x: 0, y: H - 0.04, z: cabZ }, undefined, castShadow);
  // Rotating amber construction roof beacon
  batchCyl(batcher, 0.09, 0.1, 0.16, 12, amberMat, { x: 0, y: H + 0.1, z: cabZ - 0.2 });

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.62, 0.45), trimMat);
  rearBumper.position.set(0, 1.02, -L * 0.42);
  rearBumper.castShadow = castShadow;
  group.add(rearBumper);

  // Work headlights mounted high on hood & cab + rear work tails
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.18, 0.14, 0.12, headMat, { x: s * (W * 0.22), y: 1.72, z: 1.32 });
    headGlowPositions.push(new THREE.Vector3(s * (W * 0.22), 1.72, 1.44));

    batchBox(batcher, 0.16, 0.1, 0.06, tailMat, { x: s * (W * 0.22), y: 1.36, z: -L * 0.47 });
    tailGlowPositions.push(new THREE.Vector3(s * (W * 0.22), 1.36, -L * 0.54));
  }

  return {
    bodyGroup: group,
    hoodMesh,
    frontBumper,
    rearBumper,
    headlightMats: [headMat],
    taillightMats: [tailMat],
    headGlowPositions,
    tailGlowPositions,
    sillY: r,
  };
}

// =========================================================================
// BRAND-SPECIFIC HEADLIGHTS & TAILLIGHTS FOR ALL PASSENGER CARS
// =========================================================================
function buildBrandLights(
  batcher: StaticMeshBatcher,
  arch: BodyArchetype,
  design: string,
  W: number,
  hoodFrontY: number,
  rearTopY: number,
  noseZ: number,
  rearZEnd: number,
  sillY: number,
  trimMat: THREE.Material,
  chromeMat: THREE.Material,
  darkInnerMat: THREE.Material,
  headMat: THREE.MeshStandardMaterial,
  tailMat: THREE.MeshStandardMaterial,
  amberMat: THREE.MeshStandardMaterial,
  headGlowPositions: THREE.Vector3[],
  tailGlowPositions: THREE.Vector3[]
): void {
  const hlY = hoodFrontY - 0.04;
  const hlZ = noseZ - 0.15;

  if (arch === 'm4' || design === 'bmw') {
    // Twin-kidney grille + Angel Eye twin rings
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.28, 0.24, 0.06, chromeMat, { x: s * 0.175, y: sillY + 0.22, z: noseZ + 0.01 });
      batchBox(batcher, 0.23, 0.19, 0.065, darkInnerMat, { x: s * 0.175, y: sillY + 0.22, z: noseZ + 0.015 });
      for (const ox of [-0.075, 0.075]) {
        const ringGeo = new THREE.TorusGeometry(0.05, 0.011, 6, 14);
        batcher.add(
          ringGeo,
          headMat,
          { x: s * (W * 0.31) + ox, y: hlY, z: hlZ + 0.06 },
          { x: 0, y: s * -0.22, z: 0 }
        );
        ringGeo.dispose();
      }
      headGlowPositions.push(new THREE.Vector3(s * (W * 0.31), hlY, hlZ + 0.12));
    }
  } else if (arch === 'muscle69' || arch === 'chevelle' || arch === 'wagon') {
    // Quad classic round muscle/80s headlights!
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.38, 0.14, 0.08, trimMat, {
        x: s * (W * 0.31),
        y: hlY - 0.02,
        z: noseZ - 0.05,
      });
      for (const ox of [-0.095, 0.095]) {
        batchCyl(
          batcher,
          0.055,
          0.055,
          0.06,
          12,
          headMat,
          { x: s * (W * 0.31) + ox, y: hlY - 0.02, z: noseZ - 0.01 },
          { x: Math.PI / 2, y: 0, z: 0 }
        );
      }
      headGlowPositions.push(new THREE.Vector3(s * (W * 0.31), hlY, noseZ + 0.06));
    }
  } else {
    // Multi-projector optical crystal enclosures + outer glass cover + sharp DRL lightguide!
    const lensPane = new THREE.PlaneGeometry(0.36, 0.1);
    for (const s of [-1, 1]) {
      batchBox(
        batcher,
        0.4,
        0.105,
        0.16,
        darkInnerMat,
        { x: s * (W * 0.31), y: hlY, z: hlZ - 0.02 },
        { x: 0, y: s * -0.22, z: 0 }
      );
      batcher.add(
        lensPane,
        headMat,
        { x: s * (W * 0.31), y: hlY, z: hlZ + 0.055 },
        { x: 0, y: s * -0.22, z: 0 }
      );
      const lampGeo = new THREE.SphereGeometry(0.034, 10, 8);
      for (const ox of [-0.085, 0.085]) {
        batcher.add(lampGeo, headMat, { x: s * (W * 0.31) + ox, y: hlY, z: hlZ + 0.042 });
      }
      lampGeo.dispose();
      headGlowPositions.push(new THREE.Vector3(s * (W * 0.31), hlY, hlZ + 0.14));
    }
    lensPane.dispose();
  }

  // Front amber side marker lights
  for (const s of [-1, 1]) {
    batchBox(batcher, 0.03, 0.055, 0.16, amberMat, {
      x: s * (W * 0.48),
      y: sillY + 0.24,
      z: noseZ - 0.34,
    });
  }

  // TAILLIGHTS — Model-authentic LED/OLED optical signatures!
  const tlY = rearTopY - 0.15;
  const tlZ = rearZEnd - 0.01;
  batchBox(batcher, W * 0.8, 0.15, 0.06, darkInnerMat, { x: 0, y: tlY, z: tlZ + 0.02 });

  if (arch === 'r34' || arch === 'exotic488' || arch === 'policeCoupe') {
    for (const s of [-1, 1]) {
      const ringGeo = new THREE.TorusGeometry(0.056, 0.016, 8, 16);
      for (const ox of [-0.1, 0.1]) {
        batcher.add(ringGeo, tailMat, { x: s * (W * 0.3) + ox, y: tlY, z: tlZ - 0.012 });
      }
      ringGeo.dispose();
      tailGlowPositions.push(new THREE.Vector3(s * (W * 0.3), tlY, tlZ - 0.07));
    }
  } else if (arch === 'supra') {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        batchCyl(
          batcher,
          0.034,
          0.034,
          0.03,
          12,
          tailMat,
          { x: s * (W * 0.16 + i * 0.095), y: tlY, z: tlZ - 0.01 },
          { x: Math.PI / 2, y: 0, z: 0 }
        );
      }
      tailGlowPositions.push(new THREE.Vector3(s * (W * 0.3), tlY, tlZ - 0.07));
    }
  } else if (arch === 'muscle69' || arch === 'chevelle') {
    for (const s of [-1, 1]) {
      for (let b = 0; b < 3; b++) {
        batchBox(batcher, 0.042, 0.125, 0.035, tailMat, {
          x: s * (W * 0.22 + b * 0.085),
          y: tlY,
          z: tlZ - 0.012,
        });
      }
      tailGlowPositions.push(new THREE.Vector3(s * (W * 0.3), tlY, tlZ - 0.07));
    }
  } else if (arch === 'hellcat' || arch === 'chiron' || arch === 'policeSedan') {
    // Full-width uninterrupted glowing OLED tailbar
    batchBox(batcher, W * 0.78, 0.068, 0.035, tailMat, { x: 0, y: tlY, z: tlZ - 0.012 });
    tailGlowPositions.push(new THREE.Vector3(-W * 0.28, tlY, tlZ - 0.07));
    tailGlowPositions.push(new THREE.Vector3(W * 0.28, tlY, tlZ - 0.07));
  } else {
    for (const s of [-1, 1]) {
      batchBox(batcher, 0.4, 0.075, 0.035, tailMat, { x: s * (W * 0.28), y: tlY, z: tlZ - 0.012 });
      tailGlowPositions.push(new THREE.Vector3(s * (W * 0.28), tlY, tlZ - 0.07));
    }
  }
}
