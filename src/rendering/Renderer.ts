import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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

export class ApexRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  private readonly container: HTMLElement;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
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

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleRestored, false);
    // Mobile URL-bar show/hide and pinch-zoom resize the visual viewport
    // without always firing window resize; keep the drawing buffer in sync.
    window.visualViewport?.addEventListener('resize', this.handleViewportResize);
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
    const cfg = QUALITY_PROFILES[quality];
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, cfg.pixelRatioCap)
    );
    this.renderer.shadowMap.type =
      !this.isSoftwareGl && quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const nextShadows = !this.isSoftwareGl && cfg.shadowsEnabled;
    if (nextShadows !== this.shadowsEnabled) {
      this.shadowsEnabled = nextShadows;
      this.renderer.shadowMap.enabled = nextShadows;
      // Toggling shadowMap.enabled only takes effect after materials
      // recompile; without this, quality changes kept the old shadow state.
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
    return { width, height };
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.scene = scene;
    this.renderer.render(scene, camera);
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
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    // Actually release the GL context; dispose() alone leaves it alive and
    // repeated mount/unmount exhausts the browser's context limit.
    this.renderer.forceContextLoss();
  }
}
