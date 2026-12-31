export interface StaticBoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: string;
}

export interface CollisionHit {
  normalX: number;
  normalZ: number;
  penetration: number;
  localHitX: number;
  localHitZ: number;
  kind: string;
}

const CELL_SIZE = 40;

/**
 * Spatial-hashed collision system — O(1) nearby queries instead of scanning every building in the city!
 */
export class CollisionSystem {
  private readonly boxes = new Map<string, StaticBoxCollider>();
  private readonly boxCells = new Map<string, string[]>();
  private readonly grid = new Map<string, StaticBoxCollider[]>();

  private cellKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  public addStaticBox(box: StaticBoxCollider): void {
    // Reject non-finite geometry: an Infinity bound would loop forever
    // filling grid cells; NaN would silently never collide.
    if (![box.minX, box.maxX, box.minZ, box.maxZ].every(Number.isFinite)) return;
    if (box.minX > box.maxX) [box.minX, box.maxX] = [box.maxX, box.minX];
    if (box.minZ > box.maxZ) [box.minZ, box.maxZ] = [box.maxZ, box.minZ];
    if (this.boxes.has(box.id)) {
      this.removeStaticBox(box.id);
    }
    this.boxes.set(box.id, box);
    const minCX = Math.floor(box.minX / CELL_SIZE);
    const maxCX = Math.floor(box.maxX / CELL_SIZE);
    const minCZ = Math.floor(box.minZ / CELL_SIZE);
    const maxCZ = Math.floor(box.maxZ / CELL_SIZE);
    const keys: string[] = [];
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const key = this.cellKey(cx, cz);
        let bucket = this.grid.get(key);
        if (!bucket) {
          bucket = [];
          this.grid.set(key, bucket);
        }
        bucket.push(box);
        keys.push(key);
      }
    }
    this.boxCells.set(box.id, keys);
  }

  public removeStaticBox(id: string): void {
    const keys = this.boxCells.get(id);
    if (keys) {
      for (const k of keys) {
        const bucket = this.grid.get(k);
        if (!bucket) continue;
        const idx = bucket.findIndex((b) => b.id === id);
        if (idx !== -1) bucket.splice(idx, 1);
        if (bucket.length === 0) this.grid.delete(k);
      }
      this.boxCells.delete(id);
    }
    this.boxes.delete(id);
  }

  public resolveCircleVsStatic(
    x: number,
    z: number,
    radius: number,
    yaw: number
  ): CollisionHit | null {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius) || radius <= 0) return null;
    yaw = Number.isFinite(yaw) ? yaw : 0;
    const minCX = Math.floor((x - radius) / CELL_SIZE);
    const maxCX = Math.floor((x + radius) / CELL_SIZE);
    const minCZ = Math.floor((z - radius) / CELL_SIZE);
    const maxCZ = Math.floor((z + radius) / CELL_SIZE);

    let bestHit: CollisionHit | null = null;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const bucket = this.grid.get(this.cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const box = bucket[i];
          if (
            x + radius < box.minX ||
            x - radius > box.maxX ||
            z + radius < box.minZ ||
            z - radius > box.maxZ
          ) {
            continue;
          }

          const closestX = Math.max(box.minX, Math.min(x, box.maxX));
          const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
          const dx = x - closestX;
          const dz = z - closestZ;
          const distSq = dx * dx + dz * dz;

          if (distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            let nx = 0;
            let nz = 1;
            let pen = radius - dist;

            if (dist > 0.0001) {
              nx = dx / dist;
              nz = dz / dist;
            } else {
              const dLeft = x - box.minX;
              const dRight = box.maxX - x;
              const dTop = z - box.minZ;
              const dBot = box.maxZ - z;
              const m = Math.min(dLeft, dRight, dTop, dBot);
              if (m === dLeft) {
                nx = -1;
                nz = 0;
                pen = dLeft + radius;
              } else if (m === dRight) {
                nx = 1;
                nz = 0;
                pen = dRight + radius;
              } else if (m === dTop) {
                nx = 0;
                nz = -1;
                pen = dTop + radius;
              } else {
                nx = 0;
                nz = 1;
                pen = dBot + radius;
              }
            }

            if (!bestHit || pen > bestHit.penetration) {
              const hitWorldX = -nx;
              const hitWorldZ = -nz;
              const localHitX = hitWorldX * cosY - hitWorldZ * sinY;
              const localHitZ = hitWorldX * sinY + hitWorldZ * cosY;
              bestHit = {
                normalX: nx,
                normalZ: nz,
                penetration: pen,
                localHitX,
                localHitZ,
                kind: box.kind,
              };
            }
          }
        }
      }
    }

    return bestHit;
  }

  public isPointBlocked(x: number, z: number, margin = 1.1): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    margin = Number.isFinite(margin) ? Math.max(0, margin) : 0;
    // Scan every cell the margin square touches: a box ending just before a
    // cell boundary must still block a point just past it (camera walls).
    const minCX = Math.floor((x - margin) / CELL_SIZE);
    const maxCX = Math.floor((x + margin) / CELL_SIZE);
    const minCZ = Math.floor((z - margin) / CELL_SIZE);
    const maxCZ = Math.floor((z + margin) / CELL_SIZE);
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const bucket = this.grid.get(this.cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const box = bucket[i];
          if (
            x > box.minX - margin &&
            x < box.maxX + margin &&
            z > box.minZ - margin &&
            z < box.maxZ + margin
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  public clear(): void {
    this.boxes.clear();
    this.boxCells.clear();
    this.grid.clear();
  }
}
