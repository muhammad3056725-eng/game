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
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768)
    );
  }, []);

  const show = mode === 'on' || (mode === 'auto' && isTouchDevice);
  if (!show) return null;

  const bind = (
    setter: (active: boolean) => void
  ) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      game.unlockAudio();
      setter(true);
    },
    onPointerUp: () => setter(false),
    onPointerLeave: () => setter(false),
    onPointerCancel: () => setter(false),
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-16 sm:bottom-20 z-20 flex items-end justify-between px-4 select-none">
      {/* Left: Steering */}
      <div className="pointer-events-auto flex gap-2">
        <button
          {...bind((a) => (game.input.touch.left = a))}
          className="w-16 h-16 bg-[#0a0d12]/78 border border-white/25 text-white text-lg font-bold active:bg-amber-500 active:text-neutral-950"
          aria-label="Steer Left"
        >
          ◀
        </button>
        <button
          {...bind((a) => (game.input.touch.right = a))}
          className="w-16 h-16 bg-[#0a0d12]/78 border border-white/25 text-white text-lg font-bold active:bg-amber-500 active:text-neutral-950"
          aria-label="Steer Right"
        >
          ▶
        </button>
      </div>

      {/* Right: Brake / Handbrake / Throttle / Optional Shift */}
      <div className="pointer-events-auto flex items-end gap-2">
        {manual && (
          <div className="flex flex-col gap-1.5 mr-1">
            <button
              onPointerDown={() => (game.input.touch.shiftUpQueued = true)}
              className="w-11 h-10 bg-[#0a0d12]/78 border border-white/25 text-xs font-mono text-white"
            >
              +G
            </button>
            <button
              onPointerDown={() => (game.input.touch.shiftDownQueued = true)}
              className="w-11 h-10 bg-[#0a0d12]/78 border border-white/25 text-xs font-mono text-white"
            >
              -G
            </button>
          </div>
        )}
        <button
          {...bind((a) => (game.input.touch.handbrake = a))}
          className="w-14 h-14 bg-[#0a0d12]/78 border border-amber-400/50 text-amber-300 text-xs font-semibold active:bg-amber-500 active:text-neutral-950"
        >
          HB
        </button>
        <button
          {...bind((a) => (game.input.touch.brake = a))}
          className="w-16 h-16 bg-[#0a0d12]/78 border border-red-400/60 text-red-300 text-xs font-semibold active:bg-red-500 active:text-white"
        >
          BRK
        </button>
        <button
          {...bind((a) => (game.input.touch.throttle = a))}
          className="w-16 h-20 bg-amber-500/85 border border-amber-300 text-neutral-950 text-xs font-bold active:bg-amber-400"
        >
          GAS
        </button>
      </div>
    </div>
  );
}
