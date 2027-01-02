import * as THREE from 'three';
import { TimeOfDayConfig, WeatherConfig } from '../game/GameConfig';

export class EnvironmentSky {
  public readonly skyMesh: THREE.Mesh;
  public readonly waterMesh: THREE.Mesh;
  public readonly vistaRing: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly waterMaterial: THREE.ShaderMaterial;
  private readonly waterBumpTex: THREE.CanvasTexture | null;
  private readonly vistaMaterial: THREE.MeshLambertMaterial;
  private readonly _topCol = new THREE.Color();
  private readonly _horCol = new THREE.Color();
  private readonly _fogCol = new THREE.Color();
  private readonly _overcastTop = new THREE.Color(0x2a313c);
  private readonly _overcastHor = new THREE.Color(0x525c6b);
  private readonly scene: THREE.Scene;
  private elapsed = 0;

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
          // Volumetric-style Mie sun scatter & subtle crepuscular shaft glow
          vec3 sd = normalize(uSunDir);
          float sunAmt = max(dot(dir, sd), 0.0);
          float shaft = 0.85 + 0.15 * sin(atan(dir.y - sd.y, dir.x - sd.x + 0.001) * 14.0);
          col += uSunColor * pow(sunAmt, 64.0) * (1.45 - uNight * 0.78);
          col += uSunColor * pow(sunAmt, 6.0) * 0.28 * shaft * (1.0 - uNight * 0.78);
          // Volumetric horizon mist band
          float mist = exp(-abs(dir.y) * 9.0) * 0.22 * (1.0 - uNight * 0.65);
          col = mix(col, mix(uHorizonColor, uSunColor, 0.32), mist);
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

    // Distant alpine mountain silhouette ring enclosing the open world horizon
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
      const oceanGap = Math.max(0, Math.sin(ang + 0.35));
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

    // Custom GLSL Water Shader: Fresnel, dual-octave wave normals, caustics, sun glints & sky reflection
    const waterGeo = new THREE.PlaneGeometry(6400, 6400, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(0x0a344c) },
        uShallowColor: { value: new THREE.Color(0x16718c) },
        uSkyTop: { value: new THREE.Color(0x2d588e) },
        uSkyHorizon: { value: new THREE.Color(0xf0b27a) },
        uSunColor: { value: new THREE.Color(0xffdfa8) },
        uSunDir: { value: new THREE.Vector3(0.5, 0.3, 0.5).normalize() },
        uFogColor: { value: new THREE.Color(0xd9a17a) },
        uFogDensity: { value: 0.0007 },
        uRain: { value: 0.0 },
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
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uRain;
        uniform float uNight;
        varying vec3 vWorldPos;

        float wave(vec2 p, float t) {
          float w = sin(p.x * 0.24 + t * 1.1) * cos(p.y * 0.19 - t * 0.85);
          w += sin((p.x * 0.41 - p.y * 0.33) + t * 1.7) * 0.5;
          w += cos((p.x * 0.77 + p.y * 0.62) - t * 2.1) * 0.25;
          return w;
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float t = uTime;
          float e = 0.65;
          float hC = wave(p, t);
          float hX = wave(p + vec2(e, 0.0), t);
          float hZ = wave(p + vec2(0.0, e), t);
          float rippleAmp = 0.09 + uRain * 0.08;
          vec3 N = normalize(vec3((hC - hX) * rippleAmp, 1.0, (hC - hZ) * rippleAmp));

          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);
          vec3 R = reflect(-V, N);

          // Schlick Fresnel (F0 = 0.04 for water)
          float NdotV = max(dot(N, V), 0.0);
          float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 4.2);

          // Animated dual-layer underwater caustics shimmer
          vec2 cp1 = p * 0.11 + vec2(t * 0.35, -t * 0.24);
          vec2 cp2 = p * 0.17 + vec2(-t * 0.28, t * 0.31);
          float c1 = abs(sin(cp1.x + sin(cp1.y)));
          float c2 = abs(sin(cp2.y + cos(cp2.x)));
          float caustics = pow(1.0 - min(c1, c2), 4.0) * (1.0 - uNight * 0.72);

          vec3 waterBase = mix(uDeepColor, uShallowColor, 0.28 + 0.22 * smoothstep(-1.0, 1.0, hC));
          waterBase += vec3(0.24, 0.42, 0.46) * caustics * 0.28;

          // Planar-style sky gradient reflection
          float skyH = clamp(R.y, 0.0, 1.0);
          vec3 skyRefl = mix(uSkyHorizon, uSkyTop, pow(skyH, 0.55));
          vec3 col = mix(waterBase, skyRefl, clamp(fresnel * 0.88, 0.08, 0.92));

          // Crisp specular solar glint
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 190.0) * (1.4 - uNight * 0.7);
          col += uSunColor * spec;

          // Distance exponential fog matching the scene
          float dist = length(cameraPosition - vWorldPos);
          float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogAmt, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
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
    this.elapsed += dt;
    this.skyMesh.position.set(followPos.x, 0, followPos.z);

    if (this.waterBumpTex) {
      this.waterBumpTex.offset.x = (this.waterBumpTex.offset.x + dt * 0.018) % 1;
      this.waterBumpTex.offset.y = (this.waterBumpTex.offset.y + dt * 0.012) % 1;
    }

    this._topCol.setHex(timeCfg.skyTop);
    this._horCol.setHex(timeCfg.skyHorizon);
    this._fogCol.setHex(timeCfg.fogColor);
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

    const wu = this.waterMaterial.uniforms;
    wu.uTime.value = this.elapsed;
    wu.uSkyTop.value.copy(this._topCol);
    wu.uSkyHorizon.value.copy(this._horCol);
    wu.uSunColor.value.setHex(timeCfg.sunColor);
    wu.uSunDir.value.copy(sunDir);
    wu.uFogColor.value.copy(this._fogCol);
    wu.uFogDensity.value = timeCfg.fogDensity * weatherCfg.fogMultiplier;
    wu.uRain.value = weatherCfg.rainIntensity;
    wu.uNight.value = timeCfg.nightFactor;
    wu.uDeepColor.value.setHex(timeCfg.nightFactor > 0.6 ? 0x051422 : 0x0a344c);
    wu.uShallowColor.value.setHex(timeCfg.nightFactor > 0.6 ? 0x0b2a40 : 0x16718c);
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
