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

export class CollisionSystem {
  private readonly boxes = new Map<string, StaticBoxCollider>();

  public addStaticBox(box: StaticBoxCollider): void {
    this.boxes.set(box.id, box);
  }

  public removeStaticBox(id: string): void {
    this.boxes.delete(id);
  }

  /**
   * Resolves a dynamic vehicle bounding circle against nearby static AABBs.
   */
  public resolveCircleVsStatic(
    x: number,
    z: number,
    radius: number,
    yaw: number
  ): CollisionHit | null {
    let bestHit: CollisionHit | null = null;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    for (const box of this.boxes.values()) {
      // Quick reject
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
          // Center inside box - push out nearest face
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
          // Convert contact normal to vehicle local space for damage zones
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

    return bestHit;
  }

  /**
   * Checks if a point is inside any building collider (used by chase camera anti-clipping).
   */
  public isPointBlocked(x: number, z: number, margin = 1.1): boolean {
    for (const box of this.boxes.values()) {
      if (
        x > box.minX - margin &&
        x < box.maxX + margin &&
        z > box.minZ - margin &&
        z < box.maxZ + margin
      ) {
        return true;
      }
    }
    return false;
  }

  public clear(): void {
    this.boxes.clear();
  }
}
