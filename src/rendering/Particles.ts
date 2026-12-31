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
  private readonly scene: THREE.Scene;
  private smokePoints: THREE.Points;
  private smokeGeo: THREE.BufferGeometry;
  private smokeMat: THREE.PointsMaterial;
  private smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;
  private smokePositions: Float32Array;
  private smokeColors: Float32Array;

  private sparksPoints: THREE.Points;
  private sparkGeo: THREE.BufferGeometry;
  private sparkMat: THREE.PointsMaterial;
  private sparkPool: SmokeParticle[] = [];
  private sparkCursor = 0;
  private sparkPositions: Float32Array;
  private sparkColors: Float32Array;

  private rainLines: THREE.LineSegments;
  private rainGeo: THREE.BufferGeometry;
  private rainMat: THREE.LineBasicMaterial;
  private rainPositions: Float32Array;
  private rainCount: number;
  private rainOffsets: Float32Array;

  constructor(scene: THREE.Scene, smokeSprite: THREE.CanvasTexture, smokeCount = 96, rainCount = 900) {
    this.scene = scene;
    // A 0-sized pool made spawn*() divide by zero / index undefined.
    smokeCount = Math.max(1, Math.floor(smokeCount) || 1);
    rainCount = Math.max(0, Math.floor(rainCount) || 0);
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
      opacity: 0.44,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.smokePoints = new THREE.Points(this.smokeGeo, this.smokeMat);
    this.smokePoints.frustumCulled = false;
    scene.add(this.smokePoints);

    // Pooled sparks / nitro embers / takedown debris
    const sparkCount = 96;
    this.sparkPositions = new Float32Array(sparkCount * 3);
    this.sparkColors = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      this.sparkPool.push({
        active: false,
        pos: new THREE.Vector3(0, -1000, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        size: 0.5,
        color: new THREE.Color(1, 0.7, 0.2),
      });
      this.sparkPositions[i * 3 + 1] = -1000;
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkColors, 3));
    this.sparkMat = new THREE.PointsMaterial({
      size: 0.65,
      map: smokeSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.sparksPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparksPoints.frustumCulled = false;
    scene.add(this.sparksPoints);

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

  public spawnSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    isSpray: boolean,
    darkShade?: number
  ): void {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
    p.active = true;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.life = 0;
    p.maxLife = isSpray ? 0.35 + Math.random() * 0.25 : 0.65 + Math.random() * 0.45;
    if (darkShade !== undefined) {
      p.color.setRGB(darkShade, darkShade * 0.95, darkShade * 0.92);
    } else if (isSpray) {
      p.color.setRGB(0.75, 0.85, 0.96);
    } else {
      const shade = 0.72 + Math.random() * 0.18;
      p.color.setRGB(shade, shade, shade);
    }
  }

  public spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    maxLife = 0.45
  ): void {
    const p = this.sparkPool[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % this.sparkPool.length;
    p.active = true;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.life = 0;
    p.maxLife = maxLife;
    p.color.setRGB(r, g, b);
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    r: number,
    g: number,
    b: number,
    speed = 8
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.spawnSpark(
        x + (Math.random() - 0.5) * 0.6,
        y + Math.random() * 0.4,
        z + (Math.random() - 0.5) * 0.6,
        Math.cos(ang) * spd,
        2.5 + Math.random() * speed * 0.65,
        Math.sin(ang) * spd,
        r,
        g,
        b,
        0.3 + Math.random() * 0.35
      );
    }
  }

  public spawnExplosion(x: number, y: number, z: number): void {
    // Hot orange/yellow/white sparks
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 14;
      const hot = Math.random();
      this.spawnSpark(
        x + (Math.random() - 0.5) * 1.1,
        y + Math.random() * 0.6,
        z + (Math.random() - 0.5) * 1.1,
        Math.cos(ang) * spd,
        4 + Math.random() * 9,
        Math.sin(ang) * spd,
        1.0,
        hot > 0.6 ? 0.92 : 0.48 + hot * 0.3,
        hot > 0.78 ? 0.65 : 0.12,
        0.45 + Math.random() * 0.4
      );
    }
    // Dark billowing impact smoke
    for (let i = 0; i < 10; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 3.8;
      this.spawnSmoke(
        x + (Math.random() - 0.5) * 1.2,
        y + 0.3 + Math.random() * 0.5,
        z + (Math.random() - 0.5) * 1.2,
        Math.cos(ang) * spd,
        2.2 + Math.random() * 2.8,
        Math.sin(ang) * spd,
        false,
        0.22 + Math.random() * 0.25
      );
    }
  }

  public update(dt: number, anchorPos: THREE.Vector3, rainIntensity: number): void {
    // Update smoke
    let smokeMoved = false;
    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      smokeMoved = true;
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
    if (smokeMoved) {
      this.smokeGeo.attributes.position.needsUpdate = true;
      this.smokeGeo.attributes.color.needsUpdate = true;
    }

    // Update sparks / embers
    let sparkMoved = false;
    for (let i = 0; i < this.sparkPool.length; i++) {
      const p = this.sparkPool[i];
      if (!p.active) continue;
      sparkMoved = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.sparkPositions[i * 3 + 1] = -1000;
        continue;
      }
      p.vel.y -= 14 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const fade = 1 - p.life / p.maxLife;
      this.sparkPositions[i * 3] = p.pos.x;
      this.sparkPositions[i * 3 + 1] = p.pos.y;
      this.sparkPositions[i * 3 + 2] = p.pos.z;
      this.sparkColors[i * 3] = p.color.r * fade;
      this.sparkColors[i * 3 + 1] = p.color.g * fade;
      this.sparkColors[i * 3 + 2] = p.color.b * fade;
    }
    if (sparkMoved) {
      this.sparkGeo.attributes.position.needsUpdate = true;
      this.sparkGeo.attributes.color.needsUpdate = true;
    }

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
    this.scene.remove(this.smokePoints, this.sparksPoints, this.rainLines);
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
  }
}
