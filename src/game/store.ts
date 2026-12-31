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

  setScreen: (screen: ScreenMode) => void;
  setLoading: (progress: number, stage: string) => void;
  setWebglError: (err: string | null) => void;
  setProfile: (profile: PlayerProfile) => void;
  updateHud: (hud: HUDSnapshot) => void;
  setLastResult: (result: RaceResultSummary | null) => void;
  setSelectedGarageVehicleId: (id: string) => void;
  showToast: (text: string) => void;
  clearToast: () => void;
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
  drawCalls: 0,
  physicsMs: 0,
  audioUnlocked: false,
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
  selectedGarageVehicleId: 'apex-gt4',
  toast: null,

  setScreen: (screen) =>
    set((state) => ({
      previousScreen: state.screen,
      screen,
    })),

  setLoading: (loadingProgress, loadingStage) => set({ loadingProgress, loadingStage }),
  setWebglError: (webglError) => set({ webglError }),
  setProfile: (profile) =>
    set({
      profile,
      selectedGarageVehicleId: profile.activeVehicleId,
    }),
  updateHud: (hud) => set({ hud }),
  setLastResult: (lastResult) => set({ lastResult }),
  setSelectedGarageVehicleId: (selectedGarageVehicleId) => set({ selectedGarageVehicleId }),
  showToast: (text) => set({ toast: { id: ++toastSeq, text } }),
  clearToast: () => set({ toast: null }),
  updateSettingsLocal: (partial) =>
    set((state) => {
      if (!state.profile) return state;
      return {
        profile: {
          ...state.profile,
          settings: { ...state.profile.settings, ...partial },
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
            [vehicleId]: custom,
          },
        },
      };
    }),
}));

export const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  closeChase: 'Close Chase',
  hood: 'Hood',
  cockpit: 'Cockpit',
  cinematic: 'Cinematic',
};
