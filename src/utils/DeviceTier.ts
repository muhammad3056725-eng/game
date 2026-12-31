import { QualityProfile } from '../game/types';

export interface DeviceCapabilityReport {
  tier: QualityProfile;
  label: string;
  cores: number;
  memoryGb: number | null;
  gpuHint: string;
}

const TIER_ORDER: QualityProfile[] = ['low', 'medium', 'high'];

/**
 * Estimates device graphics capability once at boot using safe browser hints
 * (WebGL renderer string, CPU core count, deviceMemory, and viewport density).
 */
export function detectDeviceCapability(isSoftwareGl: boolean): DeviceCapabilityReport {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const memoryGb =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory) || null
      : null;

  let gpuHint = 'Standard GPU';
  if (isSoftwareGl) {
    gpuHint = 'Software Renderer';
    return { tier: 'low', label: 'Low', cores, memoryGb, gpuHint };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      gpuHint = String(gl.getParameter(param) || 'Standard GPU');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    gpuHint = 'Standard GPU';
  }

  const isDesktopDiscrete =
    /RTX|GTX|Radeon RX|RX\s?\d{4}|Apple M[1-9]|Intel Arc/i.test(gpuHint);
  const isWeakMobile =
    /Mali-G5|Mali-T|Adreno\s?(3|4|5|6[012])|PowerVR|HD Graphics (4|5|6)\d\d/i.test(gpuHint);
  const isMobileUa =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  let tier: QualityProfile = 'medium';
  if (isDesktopDiscrete && (memoryGb === null || memoryGb >= 6) && cores >= 6) {
    tier = 'high';
  } else if (
    isWeakMobile ||
    (memoryGb !== null && memoryGb <= 3) ||
    cores <= 2
  ) {
    tier = 'low';
  } else if (!isMobileUa && cores >= 8 && (memoryGb === null || memoryGb >= 8)) {
    tier = 'high';
  }

  return {
    tier,
    label: tier === 'high' ? 'High' : tier === 'medium' ? 'Medium' : 'Low',
    cores,
    memoryGb,
    gpuHint,
  };
}

/**
 * Lightweight runtime governor that keeps gameplay smooth by nudging the quality
 * profile down one notch if sustained FPS stays low, or back up if headroom returns.
 * Respects a cooldown to prevent oscillation and never exceeds the device's ceiling.
 */
export class AdaptiveQualityGovernor {
  private sampleTime = 0;
  private sampleFrames = 0;
  private cooldown = 5.0; // wait a few seconds after spawn/transition
  private stableHighTimer = 0;
  private lowStreakTimer = 0;
  private readonly maxTierIndex: number;

  constructor(maxTier: QualityProfile) {
    this.maxTierIndex = Math.max(0, TIER_ORDER.indexOf(maxTier));
  }

  public resetCooldown(seconds = 6.0): void {
    this.cooldown = seconds;
    this.sampleTime = 0;
    this.sampleFrames = 0;
    this.stableHighTimer = 0;
    this.lowStreakTimer = 0;
  }

  public tick(
    dt: number,
    current: QualityProfile,
    enabled: boolean
  ): QualityProfile | null {
    if (!enabled) return null;
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return null;
    }

    // Clamp dt so tab-switching pauses don't look like low FPS
    const clampedDt = Math.min(0.25, Math.max(0.001, dt));
    this.sampleTime += clampedDt;
    this.sampleFrames++;

    if (this.sampleTime < 1.5) return null;

    const avgFps = this.sampleFrames / this.sampleTime;
    const windowDt = this.sampleTime;
    this.sampleTime = 0;
    this.sampleFrames = 0;

    const curIdx = TIER_ORDER.indexOf(current);

    if (avgFps < 40 && curIdx > 0) {
      this.lowStreakTimer += windowDt;
      this.stableHighTimer = 0;
      if (this.lowStreakTimer >= 3.0) {
        this.resetCooldown(9.0);
        return TIER_ORDER[curIdx - 1];
      }
    } else if (avgFps >= 56 && curIdx < this.maxTierIndex) {
      this.stableHighTimer += windowDt;
      this.lowStreakTimer = 0;
      if (this.stableHighTimer >= 10.0) {
        this.resetCooldown(12.0);
        return TIER_ORDER[curIdx + 1];
      }
    } else {
      this.lowStreakTimer = Math.max(0, this.lowStreakTimer - windowDt * 0.5);
      this.stableHighTimer = 0;
    }

    return null;
  }
}
