import { ArrowLeft } from 'lucide-react';
import { ProjectApexGame } from '../game/Game';

interface CreditsModalProps {
  game: ProjectApexGame;
}

export function CreditsModal({ game }: CreditsModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080a0f]/92 p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md max-h-full overflow-y-auto apex-scroll bg-[#0e121a] border border-white/12 p-4 sm:p-6 space-y-5 my-auto">
        <div className="flex items-center justify-between">
          <h2
            className="text-2xl font-bold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Credits
          </h2>
          <button
            onClick={() => game.setScreen('menu')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-white/12 text-stone-200 hover:border-amber-400/60 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
        </div>

        <div className="space-y-3 text-sm text-stone-300">
          <div>
            <div className="text-xs text-stone-500">Game Title</div>
            <div className="text-white font-semibold">Project Apex — Apex City</div>
          </div>
          <div>
            <div className="text-xs text-stone-500">Core Stack</div>
            <div>TypeScript, React, Three.js WebGL2, Zustand, IndexedDB, Web Audio API</div>
          </div>
          <div>
            <div className="text-xs text-stone-500">3D Assets & Audio</div>
            <div>
              All vehicles, city architecture, terrain, PBR textures, and engine/weather audio are
              procedurally generated at runtime with zero external media dependencies.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
