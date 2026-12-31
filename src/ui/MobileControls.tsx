import { useEffect, useState } from 'react';
import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';

interface MobileControlsProps {
  game: ProjectApexGame;
}

export function MobileControls({ game }: MobileControlsProps) {
  const mode = useApexStore((s) => s.profile?.settings.showTouchControls || 'auto');
  const manual = useApexStore((s) => s.profile?.settings.manualTransmission || false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    const check = () =>
      setIsTouchDevice(
        'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768
      );
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  // Never leave a pedal/steer latched if we unmount mid-press (pause, results).
  useEffect(
    () => () => {
      game.input.touch.reset();
    },
    [game]
  );

  const show = mode === 'on' || (mode === 'auto' && isTouchDevice);
  if (!show) return null;

  const bind = (
    setter: (active: boolean) => void
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      game.unlockAudio();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      setter(true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      setter(false);
    },
    onLostPointerCapture: () => setter(false),
    onPointerLeave: () => setter(false),
    onPointerCancel: () => setter(false),
  });

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-2 sm:bottom-4 z-20 flex items-end justify-between gap-2 px-2 sm:px-4 select-none"
      // Phase 6: keep pedals clear of notch/home-indicator; long-press
      // must not open context menu / callout mid-race.
      style={{ paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)', WebkitTouchCallout: 'none' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left: Steering */}
      <div className="pointer-events-auto flex gap-1.5 sm:gap-2 shrink-0">
        <button
          {...bind((a) => (game.input.touch.left = a))}
          className="w-11 h-11 min-[400px]:w-12 min-[400px]:h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 touch-none bg-[#0a0d12]/78 border border-white/25 text-white text-base sm:text-lg font-bold active:bg-amber-500 active:text-neutral-950"
          aria-label="Steer Left"
        >
          ◀
        </button>
        <button
          {...bind((a) => (game.input.touch.right = a))}
          className="w-11 h-11 min-[400px]:w-12 min-[400px]:h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 touch-none bg-[#0a0d12]/78 border border-white/25 text-white text-base sm:text-lg font-bold active:bg-amber-500 active:text-neutral-950"
          aria-label="Steer Right"
        >
          ▶
        </button>
      </div>

      {/* Right: Brake / Handbrake / Throttle / Optional Shift */}
      <div className="pointer-events-auto flex items-end gap-1 min-[400px]:gap-1.5 sm:gap-2 shrink-0">
        {manual && (
          <div className="flex flex-col gap-1 mr-0.5">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                game.unlockAudio();
                game.input.touch.shiftUpQueued = true;
              }}
              className="w-10 h-9 touch-none bg-[#0a0d12]/78 border border-white/25 text-[11px] font-mono text-white"
            >
              +G
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                game.unlockAudio();
                game.input.touch.shiftDownQueued = true;
              }}
              className="w-10 h-9 touch-none bg-[#0a0d12]/78 border border-white/25 text-[11px] font-mono text-white"
            >
              -G
            </button>
          </div>
        )}
        <button
          {...bind((a) => (game.input.touch.nitro = a))}
          className="w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14 touch-none bg-cyan-500/80 border border-cyan-200 text-neutral-950 text-[11px] sm:text-xs font-extrabold tracking-wide active:bg-amber-400"
          aria-label="Nitro Boost"
        >
          NOS
        </button>
        <button
          {...bind((a) => (game.input.touch.handbrake = a))}
          className="w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14 touch-none bg-[#0a0d12]/78 border border-amber-400/50 text-amber-300 text-[11px] sm:text-xs font-semibold active:bg-amber-500 active:text-neutral-950"
        >
          HB
        </button>
        <button
          {...bind((a) => (game.input.touch.brake = a))}
          className="w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 touch-none bg-[#0a0d12]/78 border border-red-400/60 text-red-300 text-[11px] sm:text-xs font-semibold active:bg-red-500 active:text-white"
        >
          BRK
        </button>
        <button
          {...bind((a) => (game.input.touch.throttle = a))}
          className="w-13 h-16 sm:w-14 sm:h-18 md:w-16 md:h-20 touch-none bg-amber-500/85 border border-amber-300 text-neutral-950 text-[11px] sm:text-xs font-bold active:bg-amber-400"
        >
          GAS
        </button>
      </div>
    </div>
  );
}
