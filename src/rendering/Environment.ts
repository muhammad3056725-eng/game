import * as THREE from 'three';
import { TimeOfDayConfig, WeatherConfig } from '../game/GameConfig';

export class EnvironmentSky {
  public readonly skyMesh: THREE.Mesh;
  public readonly waterMesh: THREE.Mesh;
  public readonly vistaRing: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly waterMaterial: THREE.MeshStandardMaterial;
  private readonly waterBumpTex: THREE.CanvasTexture | null;
  private readonly vistaMaterial: THREE.MeshLambertMaterial;
  private readonly _topCol = new THREE.Color();
  private readonly _horCol = new THREE.Color();
  private readonly _overcastTop = new THREE.Color(0x2a313c);
  private readonly _overcastHor = new THREE.Color(0x525c6b);
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene, waterNormalMap?: THREE.CanvasTexture) {
    this.scene = scene;
    this.waterBumpTex = waterNormalMap || null;

    const skyGeo = new THREE.SphereGeometry(3200, 24, 16);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x2d588e) },
        uHorizonColor: { value: new THREE.Color(0xf0b27a) },
        uSunColor: { value: new THREE.Color(0xffdfa8) },
        uSunDir: { value: new THREE.Vector3(0.5, 0.3, 0.5).normalize() },
        uNight: { value: 0.2 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uNight;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.48));
          // Soft horizon Mie scatter glow
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 48.0) * (1.35 - uNight * 0.75);
          col += uSunColor * pow(sunAmt, 5.5) * 0.26 * (1.0 - uNight * 0.75);
          // Subtle high-altitude cirrus cloud bands
          float cloudBand = smoothstep(0.08, 0.45, h) * (1.0 - smoothstep(0.45, 0.85, h));
          float wisp = sin(dir.x * 11.0 + dir.z * 7.0) * cos(dir.z * 9.0 - dir.x * 4.0);
          col = mix(col, mix(uHorizonColor, vec3(1.0), 0.35), max(0.0, wisp) * cloudBand * 0.14 * (1.0 - uNight * 0.7));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    scene.add(this.skyMesh);

    // Distant alpine mountain silhouette ring enclosing the 3.2km open world horizon
    const ringSegs = 96;
    const radius = 2150;
    const ringGeo = new THREE.CylinderGeometry(radius, radius + 240, 340, ringSegs, 3, true);
    const rPos = ringGeo.attributes.position as THREE.BufferAttribute;
    const rCols = new Float32Array(rPos.count * 3);
    const cLow = new THREE.Color(0x3a4754);
    const cPeak = new THREE.Color(0xa6b2bf);
    const cTmp = new THREE.Color();
    for (let i = 0; i < rPos.count; i++) {
      const vx = rPos.getX(i);
      const vy = rPos.getY(i);
      const vz = rPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      // Natural jagged alpine ridges, lower toward the open southern ocean!
      const oceanGap = Math.max(0, Math.sin(ang + 0.35)); // open water side
      const ridge =
        (Math.sin(ang * 7.0) * 0.45 +
          Math.cos(ang * 13.0 + 1.2) * 0.3 +
          Math.sin(ang * 23.0 + 0.7) * 0.18 +
          0.55) *
        (1.0 - oceanGap * 0.78);
      if (vy > 0) {
        const peakH = Math.max(10, ridge * (vy > 60 ? 310 : 165));
        rPos.setY(i, peakH);
        cTmp.copy(cLow).lerp(cPeak, Math.min(1, peakH / 260));
      } else {
        rPos.setY(i, -18);
        cTmp.copy(cLow);
      }
      rCols[i * 3] = cTmp.r;
      rCols[i * 3 + 1] = cTmp.g;
      rCols[i * 3 + 2] = cTmp.b;
    }
    ringGeo.setAttribute('color', new THREE.BufferAttribute(rCols, 3));
    ringGeo.computeVertexNormals();
    this.vistaMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.BackSide,
    });
    this.vistaRing = new THREE.Mesh(ringGeo, this.vistaMaterial);
    this.vistaRing.position.set(0, 0, 0);
    scene.add(this.vistaRing);

    // Shimmering coastal ocean & river basin water plane
    const waterGeo = new THREE.PlaneGeometry(6400, 6400, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMaterial = new THREE.MeshStandardMaterial({
      color: 0x0f4c6e,
      roughness: 0.14,
      metalness: 0.72,
      bumpMap: this.waterBumpTex || undefined,
      bumpScale: 0.35,
      envMapIntensity: 1.35,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    this.waterMesh.position.set(0, -1.6, 0);
    this.waterMesh.receiveShadow = false;
    scene.add(this.waterMesh);
  }

  public update(
    followPos: THREE.Vector3,
    timeCfg: TimeOfDayConfig,
    weatherCfg: WeatherConfig,
    sunDir: THREE.Vector3,
    scene: THREE.Scene,
    dt = 0.016
  ): void {
    this.skyMesh.position.set(followPos.x, 0, followPos.z);

    if (this.waterBumpTex) {
      this.waterBumpTex.offset.x = (this.waterBumpTex.offset.x + dt * 0.018) % 1;
      this.waterBumpTex.offset.y = (this.waterBumpTex.offset.y + dt * 0.012) % 1;
    }

    this._topCol.setHex(timeCfg.skyTop);
    this._horCol.setHex(timeCfg.skyHorizon);
    if (weatherCfg.rainIntensity > 0) {
      this._topCol.lerp(this._overcastTop, weatherCfg.rainIntensity * 0.65);
      this._horCol.lerp(this._overcastHor, weatherCfg.rainIntensity * 0.55);
    }

    this.skyMaterial.uniforms.uTopColor.value.copy(this._topCol);
    this.skyMaterial.uniforms.uHorizonColor.value.copy(this._horCol);
    this.skyMaterial.uniforms.uSunColor.value.setHex(timeCfg.sunColor);
    this.skyMaterial.uniforms.uSunDir.value.copy(sunDir);
    this.skyMaterial.uniforms.uNight.value = timeCfg.nightFactor;
    scene.background = this._horCol;

    this.waterMaterial.color.setHex(timeCfg.nightFactor > 0.6 ? 0x071a2b : 0x0e4f73);
    this.waterMaterial.roughness = 0.12 + weatherCfg.rainIntensity * 0.16;
  }

  public dispose(): void {
    this.scene.remove(this.skyMesh, this.vistaRing, this.waterMesh);
    // scene.background was aliased to our reusable horizon colour.
    if (this.scene.background === this._horCol) this.scene.background = null;
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.vistaRing.geometry.dispose();
    this.vistaMaterial.dispose();
    this.waterMesh.geometry.dispose();
    this.waterMaterial.dispose();
  }
}
