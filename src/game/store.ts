import { create } from 'zustand';
import {
  CameraMode,
  GameSettings,
  HUDSnapshot,
  PlayerProfile,
  RaceResultSummary,
  ScreenMode,
  VehicleCustomization,
} from './types';
import {
  sanitizeCustomization,
  sanitizeSettings,
  validateAndMigrateProfile,
} from '../progression/PlayerProfile';

export interface ApexStoreState {
  screen: ScreenMode;
  previousScreen: ScreenMode;
  loadingProgress: number;
  loadingStage: string;
  webglError: string | null;
  profile: PlayerProfile | null;
  hud: HUDSnapshot;
  lastResult: RaceResultSummary | null;
  selectedGarageVehicleId: string;
  toast: { id: number; text: string } | null;
  perfOverlayOpen: boolean;

  setScreen: (screen: ScreenMode) => void;
  setLoading: (progress: number, stage: string) => void;
  setWebglError: (err: string | null) => void;
  setProfile: (profile: PlayerProfile) => void;
  updateHud: (hud: HUDSnapshot) => void;
  setLastResult: (result: RaceResultSummary | null) => void;
  setSelectedGarageVehicleId: (id: string) => void;
  showToast: (text: string) => void;
  clearToast: () => void;
  togglePerfOverlay: () => void;
  updateSettingsLocal: (partial: Partial<GameSettings>) => void;
  updateCustomizationLocal: (vehicleId: string, custom: VehicleCustomization) => void;
}

const initialHud: HUDSnapshot = {
  speedKmh: 0,
  rpm: 900,
  maxRpm: 8000,
  gear: 1,
  throttle: 0,
  brake: 0,
  handbrake: false,
  nitro: 1,
  nitroActive: false,
  driftAngleDeg: 0,
  region: 'downtown',
  regionLabel: 'Metropolitan Downtown',
  timeLabel: '17:30',
  damageAverage: 0,
  cameraMode: 'chase',
  race: {
    active: false,
    eventId: '',
    eventName: '',
    raceType: 'sprint',
    countdown: -1,
    position: 1,
    totalRacers: 1,
    lap: 1,
    totalLaps: 1,
    checkpointIndex: 0,
    totalCheckpoints: 0,
    elapsedMs: 0,
    driftScore: 0,
    currentDrift: 0,
    nextCheckpointDist: 0,
    wrongWay: false,
  },
  pursuit: {
    active: false,
    heatLevel: 0,
    evading: false,
    evadeProgress: 0,
    unitsInRange: 0,
  },
  nearbyPrompt: null,
  playerX: 0,
  playerZ: 0,
  playerYaw: 0,
  minimapEntities: [],
  fps: 60,
  frameTimeMs: 16.7,
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  jsHeapMb: null,
  physicsMs: 0,
  audioUnlocked: false,
  takedownLabel: null,
  takedownCount: 0,
  driftCombo: 1,
  liveDriftPoints: 0,
  slipstreamActive: false,
  airTimeSec: 0,
  stuntLabel: null,
  launchReadyPct: 0,
};

let toastSeq = 0;

export const useApexStore = create<ApexStoreState>((set) => ({
  screen: 'loading',
  previousScreen: 'menu',
  loadingProgress: 0,
  loadingStage: 'Initializing engine',
  webglError: null,
  profile: null,
  hud: initialHud,
  lastResult: null,
  selectedGarageVehicleId: 'apex-valkyrie',
  toast: null,
  perfOverlayOpen: false,

  setScreen: (screen) =>
    set((state) => ({
      previousScreen: state.screen,
      screen,
    })),

  setLoading: (loadingProgress, loadingStage) => set({ loadingProgress, loadingStage }),
  setWebglError: (webglError) => set({ webglError }),
  setProfile: (profile) => {
    // The store is what the UI renders from; never let NaN credits or
    // out-of-range upgrades reach it, whoever produced the profile.
    const clean = validateAndMigrateProfile(profile);
    set({
      profile: clean,
      selectedGarageVehicleId: clean.activeVehicleId,
    });
  },
  updateHud: (hud) => set({ hud }),
  setLastResult: (lastResult) => set({ lastResult }),
  setSelectedGarageVehicleId: (selectedGarageVehicleId) => set({ selectedGarageVehicleId }),
  showToast: (text) => set({ toast: { id: ++toastSeq, text } }),
  clearToast: () => set({ toast: null }),
  togglePerfOverlay: () => set((state) => ({ perfOverlayOpen: !state.perfOverlayOpen })),
  updateSettingsLocal: (partial) =>
    set((state) => {
      if (!state.profile) return state;
      return {
        profile: {
          ...state.profile,
          settings: sanitizeSettings({
            ...state.profile.settings,
            ...partial,
            audio: { ...state.profile.settings.audio, ...(partial.audio ?? {}) },
          }),
        },
      };
    }),
  updateCustomizationLocal: (vehicleId, custom) =>
    set((state) => {
      if (!state.profile) return state;
      return {
        profile: {
          ...state.profile,
          customizations: {
            ...state.profile.customizations,
            [vehicleId]: sanitizeCustomization(vehicleId, custom),
          },
        },
      };
    }),
}));

export const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  closeChase: 'Close Chase',
  hood: 'Hood',
  bumper: 'Bumper',
  cockpit: 'Cockpit',
  dash: 'Dash',
  orbit: 'Orbit',
  cinematic: 'Cinematic',
};
