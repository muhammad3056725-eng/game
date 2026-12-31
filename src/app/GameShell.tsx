import { useEffect, useRef, useState } from 'react';
import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';
import { CarCollection } from '../ui/CarCollection';
import { CreditsModal } from '../ui/CreditsModal';
import { Garage } from '../ui/Garage';
import { MainMenu } from '../ui/MainMenu';
import { MobileControls } from '../ui/MobileControls';
import { PauseMenu } from '../ui/PauseMenu';
import { RaceResultsView } from '../ui/RaceResultsView';
import { RaceSelect } from '../ui/RaceSelect';
import { RacingHUD } from '../ui/RacingHUD';
import { Settings } from '../ui/Settings';

export function GameShell() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<ProjectApexGame | null>(null);
  const [gameInstance, setGameInstance] = useState<ProjectApexGame | null>(null);

  const screen = useApexStore((s) => s.screen);
  const loadingProgress = useApexStore((s) => s.loadingProgress);
  const loadingStage = useApexStore((s) => s.loadingStage);
  const webglError = useApexStore((s) => s.webglError);
  const toast = useApexStore((s) => s.toast);
  const clearToast = useApexStore((s) => s.clearToast);

  useEffect(() => {
    const el = mountRef.current;
    if (!el || gameRef.current) return;
    const g = new ProjectApexGame(el);
    gameRef.current = g;
    setGameInstance(g);
    return () => {
      g.dispose();
      gameRef.current = null;
      setGameInstance(null);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => clearToast(), 3200);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090b0f]">
      {/* Isolated WebGL canvas mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Loading screen */}
      {screen === 'loading' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090b0f] p-6">
          <div
            className="text-4xl sm:text-5xl font-bold tracking-[0.16em] text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            PROJECT APEX
          </div>
          <div className="mt-6 w-64 h-1 bg-white/12 overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${loadingProgress}%` }}
            />
          </div>
          <div className="mt-2.5 text-xs text-stone-400 font-mono tabular-nums">
            {loadingStage} · {loadingProgress}%
          </div>
        </div>
      )}

      {/* WebGL Error Recovery */}
      {webglError && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-red-900/90 border border-red-400/50 px-4 py-2 text-xs text-white">
          {webglError}
        </div>
      )}

      {/* Toast Notification */}
      {toast && screen !== 'loading' && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#0d1118]/92 border border-amber-400/50 px-4 py-2 text-xs font-medium text-stone-100 whitespace-nowrap">
          {toast.text}
        </div>
      )}

      {/* Active Screen Router */}
      {gameInstance && screen === 'menu' && <MainMenu game={gameInstance} />}
      {gameInstance && screen === 'races' && <RaceSelect game={gameInstance} />}
      {gameInstance && screen === 'garage' && <Garage game={gameInstance} />}
      {gameInstance && screen === 'collection' && <CarCollection game={gameInstance} />}
      {gameInstance && screen === 'settings' && <Settings game={gameInstance} />}
      {gameInstance && screen === 'credits' && <CreditsModal game={gameInstance} />}
      {gameInstance && (screen === 'playing' || screen === 'paused') && (
        <>
          <RacingHUD game={gameInstance} />
          <MobileControls game={gameInstance} />
        </>
      )}
      {gameInstance && screen === 'paused' && <PauseMenu game={gameInstance} />}
      {gameInstance && screen === 'results' && <RaceResultsView game={gameInstance} />}
    </div>
  );
}
