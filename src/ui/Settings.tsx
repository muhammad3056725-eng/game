import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProjectApexGame } from '../game/Game';
import { HANDLING_PRESETS, TIME_OF_DAY_PRESETS, WEATHER_PRESETS } from '../game/GameConfig';
import { useApexStore } from '../game/store';
import { HandlingMode, QualityProfile, TimeOfDayPreset, WeatherType } from '../game/types';

interface SettingsProps {
  game: ProjectApexGame;
}

export function Settings({ game }: SettingsProps) {
  const profile = useApexStore((s) => s.profile);
  const previousScreen = useApexStore((s) => s.previousScreen);
  const [confirmReset, setConfirmReset] = useState(false);

  const back = () => {
    game.setScreen(previousScreen === 'paused' ? 'paused' : 'menu');
  };

  // Escape returns to wherever Settings was opened from (pause or menu);
  // the global pause key only toggles playing/paused, so it did nothing here.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, previousScreen]);

  if (!profile) return null;
  const s = profile.settings;
  const touchSensitivity = Number.isFinite(s.touchSensitivity) ? s.touchSensitivity : 1;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#080a0f]/95 text-stone-100">
      <header className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={back}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <h2
            className="text-xl font-bold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Settings
          </h2>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto apex-scroll p-4 sm:p-6">
        <div className="max-w-3xl mx-auto space-y-8">
          {/* Performance & Graphics */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Graphics Quality</h3>
                <p className="text-[11px] text-stone-400">
                  Detected device tier:{' '}
                  <span className="text-amber-300 font-medium">
                    {game.getDeviceCapability().label}
                  </span>{' '}
                  ({game.getDeviceCapability().cores} cores
                  {game.getDeviceCapability().memoryGb
                    ? ` · ${game.getDeviceCapability().memoryGb} GB RAM`
                    : ''}
                  )
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-stone-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={s.autoQuality !== false}
                    onChange={(e) => {
                      if (e.target.checked) {
                        game.detectAndApplyDeviceQuality();
                      } else {
                        game.updateSettings({ autoQuality: false });
                      }
                    }}
                    className="accent-amber-500"
                  />
                  Auto-Match Device Power
                </label>
                <button
                  onClick={() => game.detectAndApplyDeviceQuality()}
                  className="px-2.5 py-1 text-[11px] font-medium border border-white/15 text-stone-200 hover:border-amber-400/60 cursor-pointer"
                >
                  Re-detect
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['high', 'medium', 'low'] as QualityProfile[]).map((q) => (
                <button
                  key={q}
                  onClick={() => game.updateSettings({ quality: q })}
                  className={`py-2.5 text-xs font-semibold capitalize border cursor-pointer ${
                    s.quality === q
                      ? 'bg-amber-500 text-neutral-950 border-amber-400'
                      : 'bg-white/5 text-stone-300 border-white/10 hover:border-white/30'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </section>

          {/* Handling Preset */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Driving Handling</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['arcade', 'sport', 'simulation'] as HandlingMode[]).map((h) => (
                <button
                  key={h}
                  onClick={() => game.updateSettings({ handling: h })}
                  className={`p-3 text-left border cursor-pointer ${
                    s.handling === h
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-white/5 border-white/10 text-stone-300 hover:border-white/30'
                  }`}
                >
                  <div className="text-xs font-semibold">{HANDLING_PRESETS[h].label}</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">
                    {HANDLING_PRESETS[h].description}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Time of Day & Weather */}
          <section className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Time of Day</h3>
                <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={s.dynamicTime}
                    onChange={(e) => game.updateSettings({ dynamicTime: e.target.checked })}
                    className="accent-amber-500"
                  />
                  Dynamic Cycle
                </label>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(Object.keys(TIME_OF_DAY_PRESETS) as TimeOfDayPreset[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => game.updateSettings({ timeOfDay: t })}
                    className={`py-2 text-xs font-medium border cursor-pointer ${
                      s.timeOfDay === t
                        ? 'bg-amber-500 text-neutral-950 border-amber-400'
                        : 'bg-white/5 text-stone-300 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {TIME_OF_DAY_PRESETS[t].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-white">Weather Conditions</h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(Object.keys(WEATHER_PRESETS) as WeatherType[]).map((w) => (
                  <button
                    key={w}
                    onClick={() => game.updateSettings({ weather: w })}
                    className={`py-2 text-xs font-medium border cursor-pointer ${
                      s.weather === w
                        ? 'bg-amber-500 text-neutral-950 border-amber-400'
                        : 'bg-white/5 text-stone-300 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {WEATHER_PRESETS[w].label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Controls & Units */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            <div className="space-y-2">
              <div className="text-xs font-medium text-stone-300">Speed Units</div>
              <div className="grid grid-cols-2 gap-2">
                {(['kmh', 'mph'] as const).map((u) => (
                  <button
                    key={u}
                    onClick={() => game.updateSettings({ units: u })}
                    className={`py-2 text-xs font-mono border cursor-pointer ${
                      s.units === u
                        ? 'bg-amber-500 text-neutral-950 border-amber-400'
                        : 'bg-white/5 text-stone-300 border-white/10'
                    }`}
                  >
                    {u === 'kmh' ? 'KM/H' : 'MPH'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-stone-300">Transmission</div>
              <div className="grid grid-cols-2 gap-2">
                {[false, true].map((manual) => (
                  <button
                    key={String(manual)}
                    onClick={() => game.updateSettings({ manualTransmission: manual })}
                    className={`py-2 text-xs border cursor-pointer ${
                      s.manualTransmission === manual
                        ? 'bg-amber-500 text-neutral-950 border-amber-400'
                        : 'bg-white/5 text-stone-300 border-white/10'
                    }`}
                  >
                    {manual ? 'Manual (Q/F)' : 'Automatic'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-stone-300">Touch Controls</div>
              <div className="grid grid-cols-3 gap-2">
                {(['auto', 'on', 'off'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => game.updateSettings({ showTouchControls: mode })}
                    className={`py-2 text-xs capitalize border cursor-pointer ${
                      s.showTouchControls === mode
                        ? 'bg-amber-500 text-neutral-950 border-amber-400'
                        : 'bg-white/5 text-stone-300 border-white/10'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-stone-300">
                <span>Touch Sensitivity</span>
                <span className="font-mono tabular-nums">{touchSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.1}
                value={touchSensitivity}
                onChange={(e) => game.updateSettings({ touchSensitivity: Number(e.target.value) })}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </section>

          {/* Audio Mixing */}
          <section className="space-y-3 pt-2 border-t border-white/10">
            <h3 className="text-sm font-semibold text-white">Audio Mix</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
              {(['master', 'engine', 'effects', 'music', 'environment'] as const).map((ch) => (
                <div key={ch} className="space-y-1">
                  <div className="flex justify-between text-xs text-stone-300 capitalize">
                    <span>{ch}</span>
                    <span className="font-mono tabular-nums">
                      {Math.round((Number.isFinite(s.audio?.[ch]) ? s.audio[ch] : 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={Number.isFinite(s.audio?.[ch]) ? s.audio[ch] : 0}
                    onChange={(e) =>
                      game.updateSettings({
                        audio: { ...s.audio, [ch]: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Safe Save Reset */}
          <section className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-white">Reset Saved Progress</div>
              <div className="text-xs text-stone-400">
                Clears credits, owned vehicles, upgrades, and best times from local IndexedDB storage.
              </div>
            </div>
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="px-4 py-2 text-xs font-semibold border border-red-500/50 text-red-300 hover:bg-red-500/15 cursor-pointer whitespace-nowrap"
              >
                Reset Save
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 text-xs border border-white/15 text-stone-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    void game.resetSaveData();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-2 text-xs font-semibold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                >
                  Confirm Reset
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
