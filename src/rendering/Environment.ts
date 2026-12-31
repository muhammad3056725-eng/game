import * as THREE from 'three';
import { TimeOfDayConfig, WeatherConfig } from '../game/GameConfig';

export class EnvironmentSky {
  public readonly skyMesh: THREE.Mesh;
  public readonly waterMesh: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly waterMaterial: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    const skyGeo = new THREE.SphereGeometry(1400, 24, 16);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x3b4d7d) },
        uHorizonColor: { value: new THREE.Color(0xf4ae78) },
        uSunColor: { value: new THREE.Color(0xffd2a0) },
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
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 36.0) * (1.1 - uNight * 0.65);
          col += uSunColor * pow(sunAmt, 6.0) * 0.28 * (1.0 - uNight * 0.75);
          // Subtle horizon band
          float band = exp(-abs(dir.y) * 10.0) * 0.14;
          col = mix(col, uHorizonColor, band);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    scene.add(this.skyMesh);

    // Coastal ocean spanning west & south edge
    const waterGeo = new THREE.PlaneGeometry(2400, 2400, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMaterial = new THREE.MeshStandardMaterial({
      color: 0x0e3b56,
      roughness: 0.12,
      metalness: 0.78,
      envMapIntensity: 1.25,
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
    scene: THREE.Scene
  ): void {
    this.skyMesh.position.set(followPos.x, 0, followPos.z);

    const topCol = new THREE.Color(timeCfg.skyTop);
    const horCol = new THREE.Color(timeCfg.skyHorizon);
    if (weatherCfg.rainIntensity > 0) {
      const overcast = new THREE.Color(0x2a313c);
      topCol.lerp(overcast, weatherCfg.rainIntensity * 0.65);
      horCol.lerp(new THREE.Color(0x4a5361), weatherCfg.rainIntensity * 0.55);
    }

    this.skyMaterial.uniforms.uTopColor.value.copy(topCol);
    this.skyMaterial.uniforms.uHorizonColor.value.copy(horCol);
    this.skyMaterial.uniforms.uSunColor.value.setHex(timeCfg.sunColor);
    this.skyMaterial.uniforms.uSunDir.value.copy(sunDir);
    this.skyMaterial.uniforms.uNight.value = timeCfg.nightFactor;
    scene.background = horCol;

    this.waterMaterial.color.setHex(timeCfg.nightFactor > 0.6 ? 0x071a2b : 0x104463);
    this.waterMaterial.roughness = 0.08 + weatherCfg.rainIntensity * 0.14;
  }

  public dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.waterMesh.geometry.dispose();
    this.waterMaterial.dispose();
  }
}
