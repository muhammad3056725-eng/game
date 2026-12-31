import * as THREE from 'three';
import { QUALITY_PROFILES, TimeOfDayConfig, WeatherConfig } from '../game/GameConfig';
import { QualityProfile } from '../game/types';

export class LightingRig {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fog: THREE.FogExp2;

  private shadowMapSize = 1024;
  private sunOffset = new THREE.Vector3(60, 80, 40);
  private _tempTarget = new THREE.Vector3();
  private _sunColor = new THREE.Color();
  private _hemiSky = new THREE.Color();
  private _hemiGround = new THREE.Color();
  private _fogColor = new THREE.Color();
  private _rainFogTint = new THREE.Color(0x3a4350);
  private _sunDir = new THREE.Vector3();

  constructor(scene: THREE.Scene, initialQuality: QualityProfile, isSoftwareGl: boolean) {
    const q = QUALITY_PROFILES[initialQuality];
    this.shadowMapSize = q.shadowMapSize;

    this.hemiLight = new THREE.HemisphereLight(0x7c93bf, 0x4a3d35, 0.95);
    this.hemiLight.position.set(0, 120, 0);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffba75, 2.5);
    this.sunLight.castShadow = !isSoftwareGl && q.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    const d = 68;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 230;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.035;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x6ea0ff, 0.45);
    this.rimLight.position.set(-55, 32, -55);
    scene.add(this.rimLight);

    this.fog = new THREE.FogExp2(0xd9a17a, 0.00145);
    scene.fog = this.fog;
  }

  public applyQuality(quality: QualityProfile, isSoftwareGl: boolean): void {
    const q = QUALITY_PROFILES[quality];
    this.sunLight.castShadow = !isSoftwareGl && q.shadowsEnabled;
    if (q.shadowMapSize !== this.shadowMapSize && this.sunLight.shadow.map) {
      this.shadowMapSize = q.shadowMapSize;
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
      this.sunLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    }
  }

  public updateAtmosphere(
    timeCfg: TimeOfDayConfig,
    weatherCfg: WeatherConfig,
    renderer: THREE.WebGLRenderer,
    followPos: THREE.Vector3
  ): { nightFactor: number; sunDirection: THREE.Vector3 } {
    const cosEl = Math.cos(timeCfg.sunElevation);
    const sinEl = Math.sin(timeCfg.sunElevation);
    this.sunOffset.set(
      Math.cos(timeCfg.sunAzimuth) * cosEl * 130,
      Math.max(18, sinEl * 130),
      Math.sin(timeCfg.sunAzimuth) * cosEl * 130
    );

    // Snap shadow anchor to 2m grid to prevent shadow edge shimmer
    const sx = Math.round(followPos.x / 2) * 2;
    const sz = Math.round(followPos.z / 2) * 2;
    this._tempTarget.set(sx, followPos.y, sz);

    this.sunLight.position.set(
      sx + this.sunOffset.x,
      followPos.y + this.sunOffset.y,
      sz + this.sunOffset.z
    );
    this.sunLight.target.position.copy(this._tempTarget);

    this._sunColor.setHex(timeCfg.sunColor);
    this.sunLight.color.copy(this._sunColor);
    this.sunLight.intensity = timeCfg.sunIntensity * weatherCfg.sunDimming;

    this._hemiSky.setHex(timeCfg.hemiSky);
    this._hemiGround.setHex(timeCfg.hemiGround);
    this.hemiLight.color.copy(this._hemiSky);
    this.hemiLight.groundColor.copy(this._hemiGround);
    this.hemiLight.intensity = timeCfg.hemiIntensity * (0.72 + 0.28 * weatherCfg.sunDimming);

    this.rimLight.intensity = 0.25 + timeCfg.nightFactor * 0.45;

    this._fogColor.setHex(timeCfg.fogColor);
    if (weatherCfg.rainIntensity > 0) {
      this._fogColor.lerp(this._rainFogTint, weatherCfg.rainIntensity * 0.55);
    }
    this.fog.color.copy(this._fogColor);
    this.fog.density = timeCfg.fogDensity * weatherCfg.fogMultiplier;

    renderer.toneMappingExposure = timeCfg.exposure * (weatherCfg.rainIntensity > 0.5 ? 0.94 : 1);

    this._sunDir.copy(this.sunOffset).normalize();
    return { nightFactor: timeCfg.nightFactor, sunDirection: this._sunDir };
  }
}
