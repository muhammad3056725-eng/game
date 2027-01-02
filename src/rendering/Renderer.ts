import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { QUALITY_PROFILES } from '../game/GameConfig';
import { QualityProfile } from '../game/types';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.1 },
    uVignette: { value: 0.2 },
    uShadowTint: { value: new THREE.Vector3(0.96, 0.98, 1.04) },
    uHighlightTint: { value: new THREE.Vector3(1.04, 1.01, 0.96) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Subtle S-curve contrast around mid-grey
      col = max(col, vec3(0.0));
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.14);
      col = (col - 0.5) * uContrast + 0.5;

      // Warm highlights / cool shadows split-tone
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(uShadowTint, uHighlightTint, smoothstep(0.15, 0.85, lum));

      // Gentle saturation boost
      col = mix(vec3(lum), col, uSaturation);

      // Soft cinematic vignette
      vec2 p = vUv - 0.5;
      float vig = 1.0 - dot(p, p) * uVignette * 2.2;
      col *= clamp(vig, 0.65, 1.0);

      gl_FragColor = vec4(max(col, vec3(0.0)), tex.a);
    }
  `,
};

export class ApexRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  private readonly container: HTMLElement;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private colorGradePass: ShaderPass | null = null;
  private usePostProcessing = false;
  private currentQuality: QualityProfile;
  private onContextLost?: () => void;
  private onContextRestored?: () => void;
  private scene: THREE.Scene | null = null;
  private shadowsEnabled: boolean;

  constructor(
    container: HTMLElement,
    initialQuality: QualityProfile,
    callbacks?: { onContextLost?: () => void; onContextRestored?: () => void }
  ) {
    this.container = container;
    this.currentQuality = initialQuality;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.onContextLost = callbacks?.onContextLost;
    this.onContextRestored = callbacks?.onContextRestored;

    const isMobileUa =
      typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const quality = QUALITY_PROFILES[initialQuality];
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !isMobileUa && quality.antialias,
      powerPreference: 'high-performance',
      stencil: false,
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.type =
      !this.isSoftwareGl && initialQuality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.shadowsEnabled = !this.isSoftwareGl && quality.shadowsEnabled;
    this.renderer.shadowMap.enabled = this.shadowsEnabled;

    const width = Math.max(1, container.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, container.clientHeight || window.innerHeight || 1);
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, quality.pixelRatioCap)
    );

    this.usePostProcessing = !this.isSoftwareGl && initialQuality !== 'low';

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleRestored, false);
    window.visualViewport?.addEventListener('resize', this.handleViewportResize);
  }

  private ensureComposer(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.composer) {
      if (this.renderPass) {
        this.renderPass.scene = scene;
        this.renderPass.camera = camera;
      }
      return;
    }
    const width = Math.max(1, this.container.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight || 1);
    const composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.currentQuality === 'high' ? 0.28 : 0.18,
      0.38,
      0.92
    );
    const colorGradePass = new ShaderPass(ColorGradeShader);
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(colorGradePass);
    composer.addPass(outputPass);

    this.composer = composer;
    this.renderPass = renderPass;
    this.bloomPass = bloomPass;
    this.colorGradePass = colorGradePass;
  }

  private handleViewportResize = (): void => {
    this.resize();
  };

  private handleLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLost?.();
  };

  private handleRestored = (): void => {
    this.onContextRestored?.();
  };

  public applyEnvironment(scene: THREE.Scene): void {
    this.scene = scene;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.envRenderTarget = pmrem.fromScene(room, 0.04);
    scene.environment = this.envRenderTarget.texture;
    scene.environmentIntensity = 0.85;
    room.dispose();
    pmrem.dispose();
  }

  public applyQuality(quality: QualityProfile): void {
    this.currentQuality = quality;
    const cfg = QUALITY_PROFILES[quality];
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, cfg.pixelRatioCap)
    );
    this.renderer.shadowMap.type =
      !this.isSoftwareGl && quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.usePostProcessing = !this.isSoftwareGl && quality !== 'low';
    if (this.bloomPass) {
      this.bloomPass.strength = quality === 'high' ? 0.28 : 0.18;
    }
    const nextShadows = !this.isSoftwareGl && cfg.shadowsEnabled;
    if (nextShadows !== this.shadowsEnabled) {
      this.shadowsEnabled = nextShadows;
      this.renderer.shadowMap.enabled = nextShadows;
      this.scene?.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => (m.needsUpdate = true));
        else if (mat) mat.needsUpdate = true;
      });
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.resize();
  }

  public resize(): { width: number; height: number } {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight || 1);
    this.renderer.setSize(width, height, false);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
    return { width, height };
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.scene = scene;
    if (this.usePostProcessing) {
      this.ensureComposer(scene, camera);
      this.composer?.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }

  public getMaxAnisotropy(): number {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  public getDrawCalls(): number {
    return this.renderer.info.render.calls;
  }

  public getRenderInfo(): { drawCalls: number; triangles: number; geometries: number; textures: number } {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
    };
  }

  public dispose(): void {
    window.visualViewport?.removeEventListener('resize', this.handleViewportResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleRestored);
    if (this.scene && this.envRenderTarget && this.scene.environment === this.envRenderTarget.texture) {
      this.scene.environment = null;
    }
    this.scene = null;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.composer?.dispose();
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.colorGradePass = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.renderer.forceContextLoss();
  }
}
