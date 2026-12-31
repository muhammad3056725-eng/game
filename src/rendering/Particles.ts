import * as THREE from 'three';

interface SmokeParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

export class ParticleSystem {
  private smokePoints: THREE.Points;
  private smokeGeo: THREE.BufferGeometry;
  private smokeMat: THREE.PointsMaterial;
  private smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;
  private smokePositions: Float32Array;
  private smokeColors: Float32Array;

  private rainLines: THREE.LineSegments;
  private rainGeo: THREE.BufferGeometry;
  private rainMat: THREE.LineBasicMaterial;
  private rainPositions: Float32Array;
  private rainCount: number;
  private rainOffsets: Float32Array;

  constructor(scene: THREE.Scene, smokeSprite: THREE.CanvasTexture, smokeCount = 96, rainCount = 900) {
    // Pooled smoke / tire spray
    this.smokePositions = new Float32Array(smokeCount * 3);
    this.smokeColors = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      this.smokePool.push({
        active: false,
        pos: new THREE.Vector3(0, -1000, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color(1, 1, 1),
      });
      this.smokePositions[i * 3 + 1] = -1000;
    }

    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePositions, 3));
    this.smokeGeo.setAttribute('color', new THREE.BufferAttribute(this.smokeColors, 3));

    this.smokeMat = new THREE.PointsMaterial({
      size: 2.3,
      map: smokeSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.smokePoints = new THREE.Points(this.smokeGeo, this.smokeMat);
    this.smokePoints.frustumCulled = false;
    scene.add(this.smokePoints);

    // Rain streak lines
    this.rainCount = rainCount;
    this.rainPositions = new Float32Array(rainCount * 6);
    this.rainOffsets = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 90;
      this.rainOffsets[i * 3 + 1] = Math.random() * 45;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xaec6df,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    scene.add(this.rainLines);
  }

  public spawnSmoke(x: number, y: number, z: number, vx: number, vy: number, vz: number, isSpray: boolean): void {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
    p.active = true;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.life = 0;
    p.maxLife = isSpray ? 0.35 + Math.random() * 0.25 : 0.65 + Math.random() * 0.45;
    if (isSpray) {
      p.color.setRGB(0.75, 0.85, 0.96);
    } else {
      const shade = 0.72 + Math.random() * 0.18;
      p.color.setRGB(shade, shade, shade);
    }
  }

  public update(dt: number, anchorPos: THREE.Vector3, rainIntensity: number): void {
    // Update smoke
    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.smokePositions[i * 3 + 1] = -1000;
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.95);
      p.vel.y += 1.4 * dt;
      const fade = 1 - p.life / p.maxLife;
      this.smokePositions[i * 3] = p.pos.x;
      this.smokePositions[i * 3 + 1] = p.pos.y;
      this.smokePositions[i * 3 + 2] = p.pos.z;
      this.smokeColors[i * 3] = p.color.r * fade;
      this.smokeColors[i * 3 + 1] = p.color.g * fade;
      this.smokeColors[i * 3 + 2] = p.color.b * fade;
    }
    this.smokeGeo.attributes.position.needsUpdate = true;
    this.smokeGeo.attributes.color.needsUpdate = true;

    // Update rain
    if (rainIntensity > 0.02) {
      this.rainLines.visible = true;
      this.rainMat.opacity = Math.min(0.45, rainIntensity * 0.42);
      const activeCount = Math.floor(this.rainCount * rainIntensity);
      const fallSpeed = 38 + rainIntensity * 18;
      const streakLen = 1.1 + rainIntensity * 0.9;
      for (let i = 0; i < this.rainCount; i++) {
        if (i >= activeCount) {
          this.rainPositions[i * 6 + 1] = -1000;
          this.rainPositions[i * 6 + 4] = -1000;
          continue;
        }
        let oy = this.rainOffsets[i * 3 + 1] - fallSpeed * dt;
        if (oy < -2) {
          oy = 36 + Math.random() * 14;
          this.rainOffsets[i * 3] = (Math.random() - 0.5) * 90;
          this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 90;
        }
        this.rainOffsets[i * 3 + 1] = oy;
        const wx = anchorPos.x + this.rainOffsets[i * 3];
        const wy = anchorPos.y + oy;
        const wz = anchorPos.z + this.rainOffsets[i * 3 + 2];
        const idx = i * 6;
        this.rainPositions[idx] = wx;
        this.rainPositions[idx + 1] = wy;
        this.rainPositions[idx + 2] = wz;
        this.rainPositions[idx + 3] = wx - 0.15;
        this.rainPositions[idx + 4] = wy - streakLen;
        this.rainPositions[idx + 5] = wz;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }
  }

  public dispose(): void {
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
  }
}
