import * as THREE from 'three';
import { StaticMeshBatcher } from '../utils/StaticMeshMerger';
import { MapModelCatalog } from './GltfMapLoader';
import { RoadNetwork } from './RoadNetwork';
import { WorldMaterials } from './WorldChunk';

export interface RampDef {
  id: string;
  x: number;
  z: number;
  dirX: number; // launch direction unit vector
  dirZ: number;
  width: number;
  length: number;
  height: number;
}

export interface BoostPadDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  yaw: number;
}

/**
 * Driveable jump ramps on the Downtown Grand Loop.
 * Cars driving up the launch direction smoothly climb and launch airborne.
 */
export const DOWNTOWN_RAMPS: RampDef[] = [
  {
    id: 'dt-ramp-east',
    x: 120,
    z: 62,
    dirX: 0,
    dirZ: -1, // Heading north along East Avenue
    width: 6.4,
    length: 13.5,
    height: 2.35,
  },
  {
    id: 'dt-ramp-north',
    x: 56,
    z: -120,
    dirX: -1,
    dirZ: 0, // Heading west along North Boulevard
    width: 6.4,
    length: 13.5,
    height: 2.35,
  },
];

/**
 * Drive-over Nitro Boost Pads placed along the Downtown Shortcut and ramp approaches.
 */
export const DOWNTOWN_BOOST_PADS: BoostPadDef[] = [
  { id: 'pad-ramp-east', x: 120, z: 76, radius: 4.5, yaw: Math.PI },
  { id: 'pad-ramp-north', x: 70, z: -120, radius: 4.5, yaw: -Math.PI / 2 },
  { id: 'pad-shortcut-1', x: 56, z: 0, radius: 4.8, yaw: -Math.PI / 2 },
  { id: 'pad-shortcut-2', x: -34, z: -34, radius: 4.8, yaw: -Math.PI * 0.75 },
  { id: 'pad-shortcut-3', x: -82, z: -82, radius: 4.8, yaw: -Math.PI * 0.75 },
];

export function queryRampAt(
  x: number,
  z: number
): { height: number; normalX: number; normalZ: number; launchFactor: number } | null {
  for (let i = 0; i < DOWNTOWN_RAMPS.length; i++) {
    const r = DOWNTOWN_RAMPS[i];
    const rx = x - r.x;
    const rz = z - r.z;
    const along = rx * r.dirX + rz * r.dirZ;
    const rightX = -r.dirZ;
    const rightZ = r.dirX;
    const side = Math.abs(rx * rightX + rz * rightZ);
    const halfLen = r.length * 0.5;
    if (side <= r.width * 0.5 && along >= -halfLen && along <= halfLen) {
      const t = (along + halfLen) / r.length;
      const slope = r.height / r.length;
      return {
        height: t * r.height,
        normalX: -r.dirX * slope,
        normalZ: -r.dirZ * slope,
        launchFactor: t > 0.85 ? 1.0 : 0.0,
      };
    }
  }
  return null;
}

/**
 * Builds the hero Downtown Grand Loop details with all static geometry merged by material
 * via StaticMeshBatcher — collapses ~180–220 draw calls down to ~12 with zero visual loss.
 */
export function buildDowntownRouteDetail(
  parent: THREE.Group,
  roads: RoadNetwork,
  materials: WorldMaterials,
  catalog?: MapModelCatalog | null
): {
  padMeshes: THREE.Mesh[];
  lampBulbs: THREE.MeshStandardMaterial;
  upgradeTrees: (cat: MapModelCatalog) => void;
} {
  const group = new THREE.Group();
  group.name = 'DowntownRouteDetail';
  const dtTreeGroup = new THREE.Group();
  dtTreeGroup.name = 'DowntownTrees';
  const batcher = new StaticMeshBatcher();
  const padMeshes: THREE.Mesh[] = [];

  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x6b7078,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  const curbRedMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.8,
    metalness: 0.02,
    envMapIntensity: 0.15,
  });
  const curbWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.15,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x262b34,
    roughness: 0.45,
    metalness: 0.72,
    envMapIntensity: 0.5,
  });
  const rampMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.65,
    metalness: 0.12,
    envMapIntensity: 0.28,
  });
  const rampStripeMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.78,
    metalness: 0.05,
    envMapIntensity: 0.2,
  });
  const shortcutStripMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 1.35,
    roughness: 0.35,
    metalness: 0.1,
  });
  const awningColors = [0x1d4ed8, 0xb91c1c, 0x0f766e, 0xd97706];
  const awningMats = awningColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.18,
      })
  );
  const dtLampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff1d6,
    emissive: 0xffd18a,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });

  // Reusable primitive geometries (disposed cleanly after batching)
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const planterGeo = new THREE.BoxGeometry(2.0, 0.55, 2.0);
  const dtTrunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 3.2, 6);
  const dtCanopyGeo = new THREE.DodecahedronGeometry(1.45, 0);
  const lampPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.2, 6);
  const billboardPostGeo = new THREE.CylinderGeometry(0.28, 0.35, 9.5, 8);

  const planterMats: THREE.Matrix4[] = [];
  const dtTrunkMats: THREE.Matrix4[] = [];
  const dtCanopyMats: THREE.Matrix4[] = [];
  const dtGlbTreeMats: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  // Helper to bake a local offset inside a rotated parent frame
  const localObj = new THREE.Object3D();
  const parentObj = new THREE.Object3D();
  const combinedMat = new THREE.Matrix4();
  const addInFrame = (
    px: number,
    py: number,
    pz: number,
    rotY: number,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    lx: number,
    ly: number,
    lz: number,
    sx = 1,
    sy = 1,
    sz = 1,
    opts?: { castShadow?: boolean; receiveShadow?: boolean }
  ) => {
    parentObj.position.set(px, py, pz);
    parentObj.rotation.set(0, rotY, 0);
    parentObj.scale.set(1, 1, 1);
    parentObj.updateMatrix();
    localObj.position.set(lx, ly, lz);
    localObj.rotation.set(0, 0, 0);
    localObj.scale.set(sx, sy, sz);
    localObj.updateMatrix();
    combinedMat.multiplyMatrices(parentObj.matrix, localObj.matrix);
    batcher.addMatrix(geo, mat, combinedMat, opts);
  };

  for (const seg of roads.segments) {
    if (seg.region !== 'downtown') continue;
    const dx = seg.b.x - seg.a.x;
    const dz = seg.b.z - seg.a.z;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const nx = -dz / len;
    const nz = dx / len;
    const mx = (seg.a.x + seg.b.x) * 0.5;
    const mz = (seg.a.z + seg.b.z) * 0.5;
    const curbOff = seg.width * 0.5 + 2.1;

    if (!seg.isShortcut) {
      const swLen = Math.max(8, len - 18);
      for (const side of [-1, 1]) {
        batcher.add(
          unitBox,
          sidewalkMat,
          { x: mx + nx * side * curbOff, y: -0.18, z: mz + nz * side * curbOff },
          { y: yaw },
          { x: 4.0, y: 0.72, z: swLen },
          { receiveShadow: true }
        );

        for (const endT of [0.1, 0.14, 0.18, 0.82, 0.86, 0.9]) {
          const isRed = Math.round(endT * 100) % 8 === 2;
          batcher.add(
            unitBox,
            isRed ? curbRedMat : curbWhiteMat,
            {
              x: seg.a.x + dx * endT + nx * side * (seg.width * 0.5 + 0.18),
              y: 0.05,
              z: seg.a.z + dz * endT + nz * side * (seg.width * 0.5 + 0.18),
            },
            { y: yaw },
            { x: 0.45, y: 0.34, z: 3.6 }
          );
        }

        const count = Math.floor((len - 28) / 28);
        for (let i = 1; i <= count; i++) {
          const t = i / (count + 1);
          const px = seg.a.x + dx * t + nx * side * (seg.width * 0.5 + 2.65);
          const pz = seg.a.z + dz * t + nz * side * (seg.width * 0.5 + 2.65);

          dummy.position.set(px, 0.25, pz);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          planterMats.push(dummy.matrix.clone());

          dummy.position.set(px, 0.35, pz);
          dummy.rotation.set(0, yaw + i * 1.1, 0);
          const treeSc = 0.72 + (i % 2) * 0.12;
          dummy.scale.set(treeSc, treeSc * 1.05, treeSc);
          dummy.updateMatrix();
          dtGlbTreeMats.push(dummy.matrix.clone());

          dummy.position.set(px, 1.9, pz);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dtTrunkMats.push(dummy.matrix.clone());

          dummy.position.set(px, 3.85, pz);
          dummy.scale.set(0.95 + (i % 2) * 0.15, 0.95, 0.95 + (i % 2) * 0.15);
          dummy.updateMatrix();
          dtCanopyMats.push(dummy.matrix.clone());

          if (i % 2 === 0 && seg.hasLights) {
            batcher.add(
              unitBox,
              awningMats[(i + Math.abs(Math.round(mx))) % awningMats.length],
              { x: px + nx * side * 1.45, y: 3.15, z: pz + nz * side * 1.45 },
              { y: yaw },
              { x: 2.6, y: 0.18, z: 6.2 }
            );
          }
        }
      }
    } else {
      const stripLen = Math.max(8, len - 16);
      for (const side of [-1, 1]) {
        batcher.add(
          unitBox,
          shortcutStripMat,
          { x: mx + nx * side * (seg.width * 0.44), y: 0.06, z: mz + nz * side * (seg.width * 0.44) },
          { y: yaw },
          { x: 0.28, y: 0.08, z: stripLen }
        );
      }

      for (const endT of [0.16, 0.84]) {
        const gx = seg.a.x + dx * endT;
        const gz = seg.a.z + dz * endT;
        const span = seg.width + 1.8;
        for (const side of [-1, 1]) {
          addInFrame(gx, 0, gz, yaw, unitBox, steelDarkMat, side * span * 0.5, 3.4, 0, 0.85, 7.6, 0.85);
        }
        addInFrame(gx, 0, gz, yaw, unitBox, shortcutStripMat, 0, 6.9, 0, span + 0.9, 0.95, 1.1);
      }
    }

    if (seg.hasLights && !seg.isShortcut) {
      const lampCount = Math.floor(len / 34);
      for (let i = 1; i < lampCount; i++) {
        const t = i / lampCount;
        const lx = seg.a.x + dx * t;
        const lz = seg.a.z + dz * t;
        const side = i % 2 === 0 ? 1 : -1;
        const bx = lx + nx * side * (seg.width * 0.5 + 1.15);
        const bz = lz + nz * side * (seg.width * 0.5 + 1.15);

        batcher.add(lampPoleGeo, steelDarkMat, { x: bx, y: 3.8, z: bz });
        batcher.add(
          unitBox,
          steelDarkMat,
          { x: bx - nx * side * 1.1, y: 7.75, z: bz - nz * side * 1.1 },
          { y: yaw },
          { x: 2.4, y: 0.16, z: 0.16 }
        );
        batcher.add(
          unitBox,
          dtLampBulbMat,
          { x: bx - nx * side * 2.0, y: 7.62, z: bz - nz * side * 2.0 },
          { y: yaw },
          { x: 1.1, y: 0.16, z: 0.42 }
        );
      }
    }
  }

  if (planterMats.length > 0) {
    const pInst = new THREE.InstancedMesh(planterGeo, materials.concrete, planterMats.length);
    for (let i = 0; i < planterMats.length; i++) {
      pInst.setMatrixAt(i, planterMats[i]);
    }
    pInst.computeBoundingSphere();
    group.add(pInst);

    const populateTrees = (cat?: MapModelCatalog | null) => {
      while (dtTreeGroup.children.length > 0) {
        dtTreeGroup.remove(dtTreeGroup.children[0]);
      }
      if (cat && cat.deciduousTree.length > 0) {
        for (const part of cat.deciduousTree) {
          const inst = new THREE.InstancedMesh(part.geometry, part.material, dtGlbTreeMats.length);
          for (let i = 0; i < dtGlbTreeMats.length; i++) {
            inst.setMatrixAt(i, dtGlbTreeMats[i]);
          }
          inst.computeBoundingSphere();
          dtTreeGroup.add(inst);
        }
      } else {
        const tInst = new THREE.InstancedMesh(dtTrunkGeo, materials.trunk, dtTrunkMats.length);
        const cInst = new THREE.InstancedMesh(dtCanopyGeo, materials.foliage, dtCanopyMats.length);
        const leafTint = new THREE.Color(0x3f7036);
        for (let i = 0; i < planterMats.length; i++) {
          tInst.setMatrixAt(i, dtTrunkMats[i]);
          cInst.setMatrixAt(i, dtCanopyMats[i]);
          cInst.setColorAt(i, leafTint);
        }
        tInst.computeBoundingSphere();
        cInst.computeBoundingSphere();
        dtTreeGroup.add(tInst, cInst);
      }
    };
    populateTrees(catalog);
    group.add(dtTreeGroup);
  }

  // 2. Hero Start/Finish Steel Truss Gantry Arch at DT_S (0, 0, 120)
  const gSpan = 22.5;
  const gYaw = Math.PI / 2;
  for (const s of [-1, 1]) {
    addInFrame(0, 0, 120, gYaw, unitBox, steelDarkMat, s * gSpan * 0.5, 4.5, 0, 1.1, 9.8, 1.4);
    addInFrame(0, 0, 120, gYaw, unitBox, materials.neonAmber, s * gSpan * 0.5, 3.2, 0, 1.18, 1.8, 1.48);
  }
  addInFrame(0, 0, 120, gYaw, unitBox, steelDarkMat, 0, 8.8, 0, gSpan + 1.4, 1.8, 1.6);
  addInFrame(0, 0, 120, gYaw, unitBox, materials.neonAmber, 0, 8.8, 0, gSpan - 1.2, 1.2, 1.72);
  for (let i = -4; i <= 4; i++) {
    addInFrame(
      0,
      0,
      120,
      gYaw,
      unitBox,
      i % 2 === 0 ? curbWhiteMat : rampStripeMat,
      i * 1.9,
      0.04,
      0,
      1.8,
      0.06,
      1.8
    );
  }

  // 3. Corner Apex Chevron Barriers & Neon Billboards at all 4 Downtown Loop corners
  const corners: Array<{ x: number; z: number; rotY: number }> = [
    { x: 133, z: 133, rotY: -Math.PI * 0.75 },
    { x: 133, z: -133, rotY: -Math.PI * 0.25 },
    { x: -133, z: -133, rotY: Math.PI * 0.25 },
    { x: -133, z: 133, rotY: Math.PI * 0.75 },
  ];
  for (let ci = 0; ci < corners.length; ci++) {
    const c = corners[ci];
    addInFrame(c.x, 0, c.z, c.rotY, unitBox, steelDarkMat, 0, 0.65, 0, 14, 1.6, 1.2);
    for (let k = -2; k <= 2; k++) {
      addInFrame(
        c.x,
        0,
        c.z,
        c.rotY,
        unitBox,
        k % 2 === 0 ? materials.neonAmber : curbWhiteMat,
        k * 2.5,
        0.85,
        0,
        1.8,
        1.05,
        1.32
      );
    }
    addInFrame(c.x, 0, c.z, c.rotY, billboardPostGeo, steelDarkMat, 0, 4.4, -2.5);
    addInFrame(
      c.x,
      0,
      c.z,
      c.rotY,
      unitBox,
      ci % 2 === 0 ? materials.neonCyan : materials.neonAmber,
      0,
      9.2,
      -2.5,
      12,
      4.2,
      0.6
    );
  }

  // 4. Driveable Jump Ramps (batched into rampMat and rampStripeMat)
  for (const r of DOWNTOWN_RAMPS) {
    const shape = new THREE.Shape();
    shape.moveTo(-r.length * 0.5, -0.1);
    shape.lineTo(r.length * 0.5, -0.1);
    shape.lineTo(r.length * 0.5, r.height);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
    geo.translate(0, 0, -r.width * 0.5);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();

    const yaw = Math.atan2(r.dirX, r.dirZ);
    batcher.add(geo, rampMat, { x: r.x, y: 0, z: r.z }, { y: yaw }, undefined, {
      castShadow: true,
      receiveShadow: true,
    });
    geo.dispose();

    batcher.add(
      unitBox,
      rampStripeMat,
      {
        x: r.x + r.dirX * (r.length * 0.5 - 0.3),
        y: r.height + 0.04,
        z: r.z + r.dirZ * (r.length * 0.5 - 0.3),
      },
      { y: yaw },
      { x: r.width + 0.3, y: 0.24, z: 0.6 }
    );
  }

  // Commit all static downtown props into ~12 merged draw calls!
  batcher.buildInto(group);

  // Dispose temporary source primitives
  unitBox.dispose();
  lampPoleGeo.dispose();
  billboardPostGeo.dispose();

  // 5. Glowing Nitro Boost Pads (kept separate so opacity pulses cleanly)
  const padGeo = new THREE.PlaneGeometry(4.6, 8.2);
  padGeo.rotateX(-Math.PI / 2);
  for (const pad of DOWNTOWN_BOOST_PADS) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const m = new THREE.Mesh(padGeo, mat);
    m.position.set(pad.x, 0.08, pad.z);
    m.rotation.y = pad.yaw;
    group.add(m);
    padMeshes.push(m);
  }

  parent.add(group);
  const upgradeTrees = (cat: MapModelCatalog) => {
    if (planterMats.length === 0 || cat.deciduousTree.length === 0) return;
    while (dtTreeGroup.children.length > 0) {
      dtTreeGroup.remove(dtTreeGroup.children[0]);
    }
    for (const part of cat.deciduousTree) {
      const inst = new THREE.InstancedMesh(part.geometry, part.material, dtGlbTreeMats.length);
      for (let i = 0; i < dtGlbTreeMats.length; i++) {
        inst.setMatrixAt(i, dtGlbTreeMats[i]);
      }
      inst.computeBoundingSphere();
      dtTreeGroup.add(inst);
    }
  };
  return { padMeshes, lampBulbs: dtLampBulbMat, upgradeTrees };
}
