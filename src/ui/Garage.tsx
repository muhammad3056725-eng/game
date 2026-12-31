import { ArrowLeft, ChevronDown, ChevronUp, RotateCw, Wrench } from 'lucide-react';
import { useRef, useState } from 'react';
import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';
import { PaintFinish, UpgradeLevels } from '../game/types';
import { COSMETIC_PRICES, getUpgradeCost } from '../progression/Economy';
import { computeEffectiveSpec } from '../vehicles/VehicleConfig';
import { getVehicleDefaultCustom, getVehicleSpec, VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';

interface GarageProps {
  game: ProjectApexGame;
}

const PAINT_SWATCHES = [
  '#d9532f',
  '#b91c1c',
  '#eab308',
  '#10b981',
  '#0284c7',
  '#2563eb',
  '#e8edf2',
  '#1f2937',
  '#7c3aed',
  '#ea580c',
];

const RIM_SWATCHES = ['#c9cfd8', '#18181b', '#eab308', '#991b1b', '#e2e8f0'];

type GarageTab = 'paint' | 'body' | 'upgrades';

export function Garage({ game }: GarageProps) {
  const profile = useApexStore((s) => s.profile);
  const selectedId = useApexStore((s) => s.selectedGarageVehicleId);
  const [tab, setTab] = useState<GarageTab>('paint');
  const [collapsed, setCollapsed] = useState(false);
  const dragging = useRef(false);
  const lastX = useRef(0);
  const lastY = useRef(0);

  if (!profile) return null;

  const spec = getVehicleSpec(selectedId);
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

  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    lastX.current = e.clientX;
    lastY.current = e.clientY;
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
      onPointerLeave={onPointerUp}
    >
      {/* Invisible drag surface across center viewport to orbit 3D vehicle */}
      <div
        className="absolute inset-0 pointer-events-auto cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
      />

      {/* Top minimal bar */}
      <header className="relative z-10 pointer-events-auto flex items-center justify-between gap-4 px-5 py-3.5 bg-[#0a0d12]/88 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => game.setScreen('menu')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Menu
          </button>
          <div className="min-w-0">
            <h2
              className="text-base sm:text-lg font-bold text-white truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {spec.name}
            </h2>
            <div className="text-[11px] text-stone-400 truncate">
              {spec.manufacturer} · {spec.category} · {spec.drivetrain}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 text-xs text-stone-400">
            <RotateCw className="w-3.5 h-3.5" />
            <span>Drag to orbit</span>
          </div>
          <span className="font-mono text-sm tabular-nums font-semibold text-amber-400 whitespace-nowrap">
            {profile.credits.toLocaleString()} CR
          </span>
          {owned ? (
            <button
              onClick={() => {
                game.selectActiveVehicle(selectedId);
                game.startFreeRoam();
              }}
              className="px-4 py-2 text-xs font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              Drive
            </button>
          ) : (
            <button
              onClick={() => game.purchaseVehicle(selectedId)}
              className="px-4 py-2 text-xs font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              Buy {spec.price.toLocaleString()} CR
            </button>
          )}
        </div>
      </header>

      {/* Bottom collapsible studio customization dock (zero mid-viewport occlusion) */}
      <div className="relative z-10 pointer-events-auto flex flex-col items-center px-3 pb-3 sm:pb-5">
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-[#0d1118]/92 text-stone-300 border border-b-0 border-white/12 hover:text-white cursor-pointer"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {collapsed ? 'Show Controls' : 'Hide Controls'}
        </button>

        {!collapsed && (
          <div className="w-full max-w-5xl bg-[#0b0f16]/94 border border-white/12 p-4">
            <div className="flex flex-col lg:flex-row gap-5">
              {/* Left: Vehicle switcher + tabs + options */}
              <div className="flex-1 min-w-0 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1 bg-white/5 p-1">
                    {(['paint', 'body', 'upgrades'] as GarageTab[]).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={`px-3 py-1.5 text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                          tab === t ? 'bg-amber-500 text-neutral-950' : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        {t === 'body' ? 'Wheels & Aero' : t === 'upgrades' ? 'Performance' : 'Paint & Tint'}
                      </button>
                    ))}
                  </div>

                  {/* Quick vehicle picker */}
                  <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
                    {VEHICLE_REGISTRY.map((v) => {
                      const isSel = v.id === selectedId;
                      const isOwned = profile.ownedVehicles.includes(v.id);
                      return (
                        <button
                          key={v.id}
                          onClick={() => game.rebuildGarageVehicle(v.id)}
                          className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                            isSel
                              ? 'border-amber-400 text-amber-300 bg-amber-500/12'
                              : isOwned
                              ? 'border-white/15 text-stone-200 hover:border-white/35'
                              : 'border-white/8 text-stone-500 hover:text-stone-300'
                          }`}
                        >
                          {v.name.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!owned && (
                  <div className="text-xs text-amber-300/90">
                    Purchase this vehicle ({spec.price.toLocaleString()} CR) to apply custom parts and upgrades.
                  </div>
                )}

                {tab === 'paint' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                    <div>
                      <div className="text-[11px] text-stone-400 mb-2">Body Paint</div>
                      <div className="flex flex-wrap gap-2">
                        {PAINT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { paintColor: hex })}
                            className={`w-7 h-7 border cursor-pointer disabled:opacity-40 ${
                              custom.paintColor === hex ? 'border-white ring-2 ring-amber-400' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Paint ${hex}`}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-2">Finish</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(['metallic', 'gloss', 'satin', 'matte'] as PaintFinish[]).map((f) => (
                          <button
                            key={f}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { paintFinish: f })}
                            className={`px-2.5 py-1.5 text-xs capitalize border cursor-pointer disabled:opacity-40 ${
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
                      <div className="flex justify-between text-[11px] text-stone-400 mb-2">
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
                          game.updateVehicleCustomization(selectedId, {
                            windowTint: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-500 cursor-pointer disabled:opacity-40"
                      />
                    </div>
                  </div>
                )}

                {tab === 'body' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <div className="text-[11px] text-stone-400 mb-2">Rim Style</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {['5-Spoke', 'Split 7', 'Mesh 10', 'Heavy 6'].map((label, idx) => (
                          <button
                            key={label}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { rimStyle: idx })}
                            className={`px-2 py-1.5 text-xs border cursor-pointer disabled:opacity-40 ${
                              custom.rimStyle === idx
                                ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                                : 'border-white/12 text-stone-300'
                            }`}
                          >
                            {label} {idx > 0 && custom.rimStyle !== idx ? `(${COSMETIC_PRICES.rimStyle[idx]})` : ''}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5 mt-2">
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
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-2">Spoiler</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {['None', 'Ducktail', 'GT Wing', 'Twin Aero'].map((label, idx) => (
                          <button
                            key={label}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { spoilerStyle: idx })}
                            className={`px-2 py-1.5 text-xs border cursor-pointer disabled:opacity-40 ${
                              custom.spoilerStyle === idx
                                ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                                : 'border-white/12 text-stone-300'
                            }`}
                          >
                            {label}
                            {idx > 0 && custom.spoilerStyle !== idx ? ` · ${COSMETIC_PRICES.spoiler[idx]}` : ''}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-stone-400 mb-2">Body Kit</div>
                      <div className="flex flex-col gap-1.5">
                        {['Stock Trim', 'Street Splitter & Skirts', 'Track Wide Aero'].map((label, idx) => (
                          <button
                            key={label}
                            disabled={!owned}
                            onClick={() => game.updateVehicleCustomization(selectedId, { bodyKit: idx })}
                            className={`px-2.5 py-1.5 text-xs text-left border cursor-pointer disabled:opacity-40 ${
                              custom.bodyKit === idx
                                ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                                : 'border-white/12 text-stone-300'
                            }`}
                          >
                            {label}
                            {idx > 0 && custom.bodyKit !== idx ? ` · ${COSMETIC_PRICES.bodyKit[idx]} CR` : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'upgrades' && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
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
              <div className="w-full lg:w-64 shrink-0 border-t lg:border-t-0 lg:border-l border-white/10 pt-3 lg:pt-0 lg:pl-5 space-y-2">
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
