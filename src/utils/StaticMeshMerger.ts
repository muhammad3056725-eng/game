import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

interface BucketEntry {
  material: THREE.Material;
  geos: THREE.BufferGeometry[];
  castShadow: boolean;
  receiveShadow: boolean;
}

/**
 * Collects static meshes sharing the same material and bakes each bucket into a single
 * merged BufferGeometry mesh — dramatically reducing draw calls with zero visual loss.
 */
export class StaticMeshBatcher {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly tempObj = new THREE.Object3D();

  public add(
    srcGeo: THREE.BufferGeometry,
    material: THREE.Material,
    position: { x: number; y: number; z: number },
    rotation?: { x?: number; y?: number; z?: number; order?: THREE.EulerOrder },
    scale?: { x?: number; y?: number; z?: number },
    opts?: { castShadow?: boolean; receiveShadow?: boolean }
  ): void {
    this.tempObj.position.set(position.x, position.y, position.z);
    this.tempObj.rotation.set(
      rotation?.x || 0,
      rotation?.y || 0,
      rotation?.z || 0,
      rotation?.order || 'YXZ'
    );
    this.tempObj.scale.set(scale?.x ?? 1, scale?.y ?? 1, scale?.z ?? 1);
    this.tempObj.updateMatrix();
    this.addMatrix(srcGeo, material, this.tempObj.matrix, opts);
  }

  public addMatrix(
    srcGeo: THREE.BufferGeometry,
    material: THREE.Material,
    matrix: THREE.Matrix4,
    opts?: { castShadow?: boolean; receiveShadow?: boolean }
  ): void {
    const castShadow = Boolean(opts?.castShadow);
    const receiveShadow = Boolean(opts?.receiveShadow);
    const key = `${material.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;

    let geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }
    geo.applyMatrix4(matrix);

    const keepAttrs = new Set(['position', 'normal', 'uv']);
    for (const attr of Object.keys(geo.attributes)) {
      if (!keepAttrs.has(attr)) geo.deleteAttribute(attr);
    }

    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { material, geos: [], castShadow, receiveShadow };
      this.buckets.set(key, bucket);
    }
    bucket.geos.push(geo);
  }

  public buildInto(parent: THREE.Group): THREE.Mesh[] {
    const created: THREE.Mesh[] = [];
    for (const bucket of this.buckets.values()) {
      if (bucket.geos.length === 0) continue;

      const allHaveUv = bucket.geos.every((g) => Boolean(g.attributes.uv));
      if (!allHaveUv) {
        for (const g of bucket.geos) {
          if (g.attributes.uv) g.deleteAttribute('uv');
        }
      }

      if (bucket.geos.length === 1) {
        const mesh = new THREE.Mesh(bucket.geos[0], bucket.material);
        mesh.castShadow = bucket.castShadow;
        mesh.receiveShadow = bucket.receiveShadow;
        parent.add(mesh);
        created.push(mesh);
        continue;
      }

      const merged = mergeGeometries(bucket.geos, false);
      for (const g of bucket.geos) g.dispose();
      if (!merged) continue;

      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      parent.add(mesh);
      created.push(mesh);
    }
    this.buckets.clear();
    return created;
  }
}
