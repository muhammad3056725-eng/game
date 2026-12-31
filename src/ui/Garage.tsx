import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronUp,
  Gauge,
  Lightbulb,
  RotateCw,
  Sun,
  Wrench,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';
import { GarageCameraPreset, GarageTheme, PaintFinish, UpgradeLevels } from '../game/types';
import { COSMETIC_PRICES, getUpgradeCost } from '../progression/Economy';
import { computeEffectiveSpec } from '../vehicles/VehicleConfig';
import {
  getVehicleDefaultCustom,
  getVehicleSpec,
  VEHICLE_CLASS_TABS,
  VEHICLE_REGISTRY,
} from '../vehicles/VehicleRegistry';

interface GarageProps {
  game: ProjectApexGame;
}

const PAINT_SWATCHES = [
  '#d9532f',
  '#c81e1e',
  '#eab308',
  '#10b981',
  '#0284c7',
  '#1d4ed8',
  '#e8edf2',
  '#1f2937',
  '#7c3aed',
  '#1e3a4c',
];

const STRIPE_SWATCHES: Array<string | null> = [null, '#f8fafc', '#111827', '#ef4444', '#eab308', '#06b6d4'];
const RIM_SWATCHES = ['#d6dce5', '#18181b', '#d4a63a', '#991b1b', '#e2e8f0'];
const CALIPER_SWATCHES = ['#f59e0b', '#ef4444', '#38bdf8', '#22c55e', '#facc15', '#e2e8f0'];
const INTERIOR_SWATCHES = ['#1b1d22', '#5c3a21', '#7f1d1d', '#d6d3cb', '#1e293b'];
const ACCENT_SWATCHES = ['#f59e0b', '#ef4444', '#38bdf8', '#facc15', '#22c55e', '#e2e8f0'];

type GarageTab = 'paint' | 'body' | 'interior' | 'stance' | 'upgrades';

export function Garage({ game }: GarageProps) {
  const profile = useApexStore((s) => s.profile);
  const previousScreen = useApexStore((s) => s.previousScreen);
  const selectedId = useApexStore((s) => s.selectedGarageVehicleId);
  const [tab, setTab] = useState<GarageTab>('paint');
  const [collapsed, setCollapsed] = useState(false);
  const [camPreset, setCamPreset] = useState<GarageCameraPreset>('overview');
  const [theme, setTheme] = useState<GarageTheme>(game.garageTheme);
  const [lightsOn, setLightsOn] = useState(game.garageLightsOn);
  const [brakesOn, setBrakesOn] = useState(game.garageBrakesOn);
  const [spinOn, setSpinOn] = useState(game.garageSpin);
  const [tierFilter, setTierFilter] = useState<number>(() => getVehicleSpec(selectedId).tier);
  const dragging = useRef(false);
  const lastX = useRef(0);
  const lastY = useRef(0);

  useEffect(() => {
    setTierFilter(getVehicleSpec(selectedId).tier);
  }, [selectedId]);

  // Return to wherever the garage was opened from. Always going to the menu
  // abandoned a paused race / the collection the player came from.
  const backTarget =
    previousScreen === 'paused' || previousScreen === 'collection' || previousScreen === 'playing'
      ? previousScreen
      : 'menu';
  const goBack = () => {
    game.setGarageCameraPreset('overview');
    game.setScreen(backTarget);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') goBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, backTarget]);

  if (!profile) return null;

  const spec = getVehicleSpec(selectedId);
  const tierVehicles = VEHICLE_REGISTRY.filter((v) => v.tier === tierFilter);
  const owned = profile.ownedVehicles.includes(selectedId);
  const custom = profile.customizations[selectedId] || getVehicleDefaultCustom(selectedId);
  const currentStats = computeEffectiveSpec(spec, custom.upgrades).computedStats;
  const baseStats = computeEffectiveSpec(spec, {
    engine: 0,
    suspension: 0,
    brakes: 0,
    tires: 0,
    transmission: 0,
  }).computedStats;

  const handleCam = (preset: GarageCameraPreset) => {
    setCamPreset(preset);
    game.setGarageCameraPreset(preset);
  };

  const handleTab = (next: GarageTab) => {
    setTab(next);
    if (next === 'interior') {
      handleCam('interior');
    } else if (next === 'stance') {
      handleCam('wheels');
    } else if (camPreset === 'interior') {
      handleCam('overview');
    }
  };

  const handleTheme = (t: GarageTheme) => {
    setTheme(t);
    game.setGarageTheme(t);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    lastX.current = e.clientX;
    lastY.current = e.clientY;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture unsupported: pointerup/leave on the root still ends it.
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    game.addGarageOrbit(e.clientX - lastX.current, e.clientY - lastY.current);
    lastX.current = e.clientX;
    lastY.current = e.clientY;
  };
  const onPointerUp = () => {
    dragging.current = false;
  };

  const statRow = (label: string, val: number, base: number, max: number, unit = '') => {
    const pct = Math.min(100, (val / max) * 100);
    const basePct = Math.min(100, (base / max) * 100);
    const improved = val > base;
    return (
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span className="text-stone-400">{label}</span>
          <span className="font-mono tabular-nums text-stone-100">
            {val}
            {unit}
            {improved && <span className="text-amber-400 ml-1.5">+{val - base}</span>}
          </span>
        </div>
        <div className="relative h-1.5 bg-white/10 overflow-hidden">
          <div className="absolute inset-y-0 left-0 bg-stone-500" style={{ width: `${basePct}%` }} />
          <div
            className={`absolute inset-y-0 left-0 ${improved ? 'bg-amber-400' : 'bg-stone-200'}`}
            style={{ width: `${pct}%`, opacity: improved ? 0.95 : 0.7 }}
          />
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none"
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      {/* Full-viewport drag surface to orbit 3D vehicle / look around interior */}
      <div
        className="absolute inset-0 pointer-events-auto cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
      />

      {/* Top studio header bar */}
      <header className="relative z-10 pointer-events-auto flex items-center justify-between gap-4 px-4 sm:px-5 py-3 bg-[#0a0d12]/88 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={goBack}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {backTarget === 'menu' ? 'Menu' : 'Back'}
          </button>
          <div className="min-w-0">
            <h2
              className="text-base sm:text-lg font-bold text-white truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {spec.name}
            </h2>
            <div className="text-[11px] text-stone-400 truncate">
              {spec.manufacturer} · {spec.brandHomage} · {spec.drivetrain}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
          {/* Showroom lighting/environment selector */}
          <div className="hidden md:flex items-center gap-1 bg-white/5 p-0.5 border border-white/10">
            <Sun className="w-3 h-3 text-stone-400 ml-1.5 mr-0.5" />
            {(['studio', 'daylight', 'neon', 'cyclorama'] as GarageTheme[]).map((t) => (
              <button
                key={t}
                onClick={() => handleTheme(t)}
                className={`px-2 py-1 text-[10px] capitalize font-medium cursor-pointer ${
                  theme === t ? 'bg-amber-500 text-neutral-950' : 'text-stone-300 hover:text-white'
                }`}
              >
                {t === 'cyclorama' ? 'White' : t}
              </button>
            ))}
          </div>

          <span className="hidden min-[420px]:inline font-mono text-xs sm:text-sm tabular-nums font-semibold text-amber-400 whitespace-nowrap">
            {profile.credits.toLocaleString()} CR
          </span>
          {owned ? (
            <button
              onClick={() => {
                handleCam('overview');
                game.selectActiveVehicle(selectedId);
                game.startFreeRoam();
              }}
              className="px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              Drive
            </button>
          ) : (
            <button
              onClick={() => game.purchaseVehicle(selectedId)}
              className="px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              Buy {spec.price.toLocaleString()} CR
            </button>
          )}
        </div>
      </header>

      {/* Side Studio Camera Presets & Live Car Controls */}
      <div className="relative z-10 flex justify-between items-center px-3 sm:px-5 my-auto pointer-events-none">
        <div className="pointer-events-auto flex flex-col gap-1 bg-[#0a0d12]/86 border border-white/10 p-1.5">
          <div className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-stone-400">
            <Camera className="w-3 h-3" />
            <span>Views</span>
          </div>
          {(['overview', 'front', 'rear', 'wheels', 'interior'] as GarageCameraPreset[]).map((p) => (
            <button
              key={p}
              onClick={() => handleCam(p)}
              className={`px-2.5 py-1.5 text-[11px] text-left font-medium capitalize cursor-pointer ${
                camPreset === p ? 'bg-amber-500 text-neutral-950' : 'text-stone-200 hover:bg-white/10'
              }`}
            >
              {p === 'overview' ? 'Orbit' : p === 'interior' ? 'Cockpit' : p}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex flex-col gap-1 bg-[#0a0d12]/86 border border-white/10 p-1.5">
          <button
            onClick={() => setLightsOn(game.toggleGarageLights())}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
              lightsOn ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50' : 'text-stone-300 hover:bg-white/10'
            }`}
          >
            <Lightbulb className="w-3 h-3" />
            Lights
          </button>
          <button
            onClick={() => setBrakesOn(game.toggleGarageBrakes())}
            className={`px-2.5 py-1.5 text-[11px] font-medium text-left cursor-pointer ${
              brakesOn ? 'bg-red-500/25 text-red-300 border border-red-400/50' : 'text-stone-300 hover:bg-white/10'
            }`}
          >
            Brakes
          </button>
          <button
            onClick={() => setSpinOn(game.toggleGarageSpin())}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
              spinOn ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40' : 'text-stone-300 hover:bg-white/10'
            }`}
          >
            <RotateCw className="w-3 h-3" />
            Spin
          </button>
          <button
            onClick={() => game.revGarageEngine()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer"
          >
            <Gauge className="w-3 h-3" />
            Rev
          </button>
        </div>
      </div>

      {/* Bottom collapsible customization dock */}
      <div className="relative z-10 pointer-events-auto flex flex-col items-center px-3 pb-3 sm:pb-4">
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-[#0d1118]/92 text-stone-300 border border-b-0 border-white/12 hover:text-white cursor-pointer"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {collapsed ? 'Show Garage Controls' : 'Hide Controls'}
        </button>

        {!collapsed && (
          <div className="w-full max-w-5xl max-h-[54dvh] overflow-y-auto apex-scroll bg-[#0b0f16]/94 border border-white/12 p-3.5 sm:p-4">
            <div className="flex flex-col lg:flex-row gap-4">
              {/* Left: tabs + options */}
              <div className="flex-1 min-w-0 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1 bg-white/5 p-1 overflow-x-auto max-w-full">
                    {(['paint', 'body', 'interior', 'stance', 'upgrades'] as GarageTab[]).map((t) => (
                      <button
                        key={t}
                        onClick={() => handleTab(t)}
                        className={`px-2.5 py-1.5 text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                          tab === t ? 'bg-amber-500 text-neutral-950' : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        {t === 'body' ? 'Exterior' : t === 'upgrades' ? 'Tuning' : t}
                      </button>
                    ))}
                  </div>

                  {/* Class-organized quick vehicle switcher */}
                  <div className="flex flex-col items-end gap-1 max-w-full">
                    <div className="flex items-center gap-1 overflow-x-auto max-w-full">
                      {VEHICLE_CLASS_TABS.map((ct) => (
                        <button
                          key={ct.tier}
                          onClick={() => {
                            setTierFilter(ct.tier);
                            const first = VEHICLE_REGISTRY.find((v) => v.tier === ct.tier);
                            if (first) {
                              game.rebuildGarageVehicle(first.id);
                              if (camPreset === 'interior') {
                                game.setGarageCameraPreset('interior');
                              }
                            }
                          }}
                          className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap border ${
                            tierFilter === ct.tier
                              ? 'bg-amber-500 text-neutral-950 border-amber-400'
                              : 'bg-white/5 text-stone-300 border-white/10 hover:text-white'
                          }`}
                        >
                          {ct.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto max-w-full">
                      {tierVehicles.map((v) => {
                        const isSel = v.id === selectedId;
                        const isOwned = profile.ownedVehicles.includes(v.id);
                        return (
                          <button
                            key={v.id}
                            onClick={() => {
                              game.rebuildGarageVehicle(v.id);
                              if (camPreset === 'interior') {
                                game.setGarageCameraPreset('interior');
                              }
                            }}
                            className={`px-2 py-1 text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                              isSel
                                ? 'border-amber-400 text-amber-300 bg-amber-500/12'
                                : isOwned
                                ? 'border-white/15 text-stone-200 hover:border-white/35'
                                : 'border-white/8 text-stone-500 hover:text-stone-300'
                            }`}
                          >
                            {v.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {!owned && (
                  <div className="text-xs text-amber-300/90">
                    Purchase this vehicle ({spec.price.toLocaleString()} CR) to save custom parts and upgrades.
                  </div>
                )}

                {tab === 'paint' && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 items-start">
                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Body Paint</div>
                      <div className="flex flex-wrap gap-1.5 items-center">
                        {PAINT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { paintColor: hex })}
                            className={`w-6 h-6 border cursor-pointer disabled:opacity-40 ${
                              custom.paintColor === hex ? 'border-white ring-2 ring-amber-400' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                        <input
                          type="color"
                          disabled={!owned}
                          value={custom.paintColor}
                          onChange={(e) => game.updateVehicleCustomization(selectedId, { paintColor: e.target.value })}
                          className="w-6 h-6 bg-transparent border border-white/25 cursor-pointer disabled:opacity-40"
                          title="Custom Color"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Finish</div>
                      <div className="flex flex-wrap gap-1">
                        {(['metallic', 'gloss', 'pearl', 'satin', 'matte'] as PaintFinish[]).map((f) => (
                          <button
                            key={f}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { paintFinish: f })}
                            className={`px-2 py-1 text-[11px] capitalize border cursor-pointer disabled:opacity-40 ${
                              custom.paintFinish === f
                                ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                                : 'border-white/12 text-stone-300 hover:border-white/30'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Racing Stripes</div>
                      <div className="flex flex-wrap gap-1.5 items-center">
                        {STRIPE_SWATCHES.map((hex, i) => (
                          <button
                            key={i}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { stripeColor: hex })}
                            className={`h-6 border cursor-pointer disabled:opacity-40 ${
                              hex ? 'w-6' : 'px-1.5 text-[10px] text-stone-300'
                            } ${
                              custom.stripeColor === hex ? 'border-white ring-2 ring-amber-400' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: hex || 'transparent' }}
                          >
                            {hex ? '' : 'Off'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-stone-400 mb-1.5">
                        <span>Window Tint</span>
                        <span className="font-mono tabular-nums">{Math.round(custom.windowTint * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.9}
                        step={0.05}
                        disabled={!owned}
                        value={custom.windowTint}
                        onChange={(e) =>
                          game.updateVehicleCustomization(selectedId, { windowTint: Number(e.target.value) })
                        }
                        className="w-full accent-amber-500 cursor-pointer disabled:opacity-40"
                      />
                    </div>
                  </div>
                )}

                {tab === 'body' && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Wheels & Calipers</div>
                      <div className="grid grid-cols-2 gap-1">
                        {['5-Spoke', 'Split 7', 'Mesh 10', 'Deep 6'].map((label, idx) => {
                          const unlocked =
                            idx === 0 ||
                            custom.rimStyle === idx ||
                            Boolean(profile.unlockedParts?.[selectedId]?.rimStyles?.includes(idx));
                          const price = COSMETIC_PRICES.rimStyle[idx] || 0;
                          return (
                            <button
                              key={label}
                              disabled={!owned}
                              onClick={() => game.updateVehicleCustomization(selectedId, { rimStyle: idx })}
                              className={`px-2 py-1 text-[11px] border cursor-pointer disabled:opacity-40 ${
                                custom.rimStyle === idx
                                  ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                                  : 'border-white/12 text-stone-300'
                              }`}
                            >
                              {label}
                              {!unlocked && price > 0 ? ` · ${price}` : ''}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex gap-1 mt-1.5">
                        {RIM_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { rimColor: hex })}
                            className={`w-5 h-5 border cursor-pointer disabled:opacity-40 ${
                              custom.rimColor === hex ? 'border-white ring-1 ring-amber-400' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <div className="flex gap-1 mt-1.5">
                        {CALIPER_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { caliperColor: hex })}
                            className={`w-4 h-4 border cursor-pointer disabled:opacity-40 ${
                              custom.caliperColor === hex ? 'border-white ring-1 ring-amber-400' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: hex }}
                            title="Caliper Color"
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Spoiler</div>
                      <div className="grid grid-cols-2 gap-1">
                        {['None', 'Ducktail', 'GT Wing', 'Twin Aero'].map((label, idx) => {
                          const unlocked =
                            idx === 0 ||
                            custom.spoilerStyle === idx ||
                            Boolean(profile.unlockedParts?.[selectedId]?.spoilers?.includes(idx));
                          const price = COSMETIC_PRICES.spoiler[idx] || 0;
                          return (
                            <button
                              key={label}
                              disabled={!owned}
                              onClick={() => game.updateVehicleCustomization(selectedId, { spoilerStyle: idx })}
                              className={`px-2 py-1.5 text-[11px] border cursor-pointer disabled:opacity-40 ${
                                custom.spoilerStyle === idx
                                  ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                                  : 'border-white/12 text-stone-300'
                              }`}
                            >
                              {label}
                              {!unlocked && price > 0 ? ` · ${price}` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Body Kit</div>
                      <div className="flex flex-col gap-1">
                        {['Stock Trim', 'Street Splitter', 'Wide Track Aero'].map((label, idx) => {
                          const unlocked =
                            idx === 0 ||
                            custom.bodyKit === idx ||
                            Boolean(profile.unlockedParts?.[selectedId]?.bodyKits?.includes(idx));
                          const price = COSMETIC_PRICES.bodyKit[idx] || 0;
                          return (
                            <button
                              key={label}
                              disabled={!owned}
                              onClick={() => game.updateVehicleCustomization(selectedId, { bodyKit: idx })}
                              className={`px-2 py-1 text-[11px] text-left border cursor-pointer disabled:opacity-40 ${
                                custom.bodyKit === idx
                                  ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                                  : 'border-white/12 text-stone-300'
                              }`}
                            >
                              {label}
                              {!unlocked && price > 0 ? ` · ${price}` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Exhaust Tips</div>
                      <div className="flex flex-col gap-1">
                        {['Dual Sport', 'Quad Performance', 'Center Titanium'].map((label, idx) => (
                          <button
                            key={label}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { exhaustStyle: idx })}
                            className={`px-2 py-1 text-[11px] text-left border cursor-pointer disabled:opacity-40 ${
                              custom.exhaustStyle === idx
                                ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                                : 'border-white/12 text-stone-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'interior' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Seats & Upholstery</div>
                      <div className="flex gap-2">
                        {INTERIOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { interiorColor: hex })}
                            className={`w-7 h-7 border cursor-pointer disabled:opacity-40 ${
                              custom.interiorColor === hex ? 'border-white ring-2 ring-amber-400' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-1.5">Stitching & Gauge Accent</div>
                      <div className="flex gap-2">
                        {ACCENT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { interiorAccent: hex })}
                            className={`w-7 h-7 border cursor-pointer disabled:opacity-40 ${
                              custom.interiorAccent === hex ? 'border-white ring-2 ring-amber-400' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="text-xs text-stone-400">
                      Drag inside the cabin to inspect the {spec.name} dashboard, steering wheel, and live glowing cluster. Hit <strong className="text-amber-300">Rev</strong> to sweep the tachometer.
                    </div>
                  </div>
                )}

                {tab === 'stance' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center py-1">
                    <div>
                      <div className="flex justify-between text-xs text-stone-300 mb-2">
                        <span>Ride Height</span>
                        <span className="font-mono tabular-nums text-amber-400">
                          {custom.rideHeight >= 0 ? '+' : ''}
                          {Math.round(custom.rideHeight * 100)} cm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-0.06}
                        max={0.06}
                        step={0.01}
                        disabled={!owned}
                        value={custom.rideHeight}
                        onChange={(e) =>
                          game.updateVehicleCustomization(selectedId, { rideHeight: Number(e.target.value) })
                        }
                        className="w-full accent-amber-500 cursor-pointer disabled:opacity-40"
                      />
                      <div className="flex justify-between text-[10px] text-stone-500 mt-1">
                        <span>Slammed</span>
                        <span>Stock</span>
                        <span>Rally Lift</span>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs text-stone-300 mb-2">
                        <span>Wheel Camber</span>
                        <span className="font-mono tabular-nums text-amber-400">
                          -{custom.camberDeg.toFixed(1)}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        step={0.5}
                        disabled={!owned}
                        value={custom.camberDeg}
                        onChange={(e) =>
                          game.updateVehicleCustomization(selectedId, { camberDeg: Number(e.target.value) })
                        }
                        className="w-full accent-amber-500 cursor-pointer disabled:opacity-40"
                      />
                      <div className="flex justify-between text-[10px] text-stone-500 mt-1">
                        <span>0° Straight</span>
                        <span>Track</span>
                        <span>Drift Stance</span>
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'upgrades' && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(['engine', 'suspension', 'brakes', 'tires', 'transmission'] as Array<keyof UpgradeLevels>).map(
                      (cat) => {
                        const lvl = custom.upgrades[cat];
                        const cost = getUpgradeCost(cat, lvl);
                        return (
                          <button
                            key={cat}
                            disabled={!owned || cost === null}
                            onClick={() => game.purchaseUpgrade(selectedId, cat)}
                            className="flex flex-col items-start p-2.5 bg-white/5 border border-white/12 hover:border-amber-400/60 disabled:opacity-50 cursor-pointer text-left"
                          >
                            <div className="flex items-center justify-between w-full mb-1">
                              <span className="text-xs font-medium capitalize text-white">{cat}</span>
                              <Wrench className="w-3 h-3 text-amber-400" />
                            </div>
                            <div className="flex gap-1 mb-2 w-full">
                              {[1, 2, 3].map((step) => (
                                <span
                                  key={step}
                                  className={`h-1 flex-1 ${step <= lvl ? 'bg-amber-400' : 'bg-white/15'}`}
                                />
                              ))}
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-amber-300">
                              {cost === null ? 'Maxed' : `${cost.toLocaleString()} CR`}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                )}
              </div>

              {/* Right: Live Before / After Telemetry Bars */}
              <div className="w-full lg:w-60 shrink-0 border-t lg:border-t-0 lg:border-l border-white/10 pt-3 lg:pt-0 lg:pl-4 space-y-2">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-white">Vehicle Specs</span>
                  <span className="font-mono tabular-nums text-stone-400">
                    {currentStats.powerHp} HP · {currentStats.weightKg} kg
                  </span>
                </div>
                {statRow('Top Speed', currentStats.topSpeedKmh, baseStats.topSpeedKmh, 420, ' km/h')}
                {statRow('Acceleration', currentStats.acceleration, baseStats.acceleration, 100)}
                {statRow('Handling', currentStats.handling, baseStats.handling, 100)}
                {statRow('Braking', currentStats.braking, baseStats.braking, 100)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
