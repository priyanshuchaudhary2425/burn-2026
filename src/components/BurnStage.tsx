import { useEffect, useRef, useState } from 'react';
import { startBurnSequence } from '../lib/burnEngine';
import type { LiveSoundController } from '../lib/soundEngine';
import { VolumeOffIcon, VolumeOnIcon } from './Icons';

interface BurnStageProps {
  items: string[];
  reducedMotion: boolean;
  soundControllerRef: React.MutableRefObject<LiveSoundController | null>;
  onComplete: () => void;
}

export function BurnStage({
  items,
  reducedMotion,
  soundControllerRef,
  onComplete,
}: BurnStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const [showFinalMessage, setShowFinalMessage] = useState(false);
  const [showLetGoPrompt, setShowLetGoPrompt] = useState(false);
  const [muted, setMuted] = useState(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    soundControllerRef.current?.stop();
    soundControllerRef.current = null;
    onComplete();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      finishOnce();
      return;
    }

    let promptTimer = 0;
    const stop = startBurnSequence({
      canvas,
      items,
      reducedMotion,
      callbacks: {
        onEmberPhase: () => {
          setShowFinalMessage(true);
          promptTimer = window.setTimeout(() => {
            setShowLetGoPrompt(true);
          }, 850);
        },
        onComplete: finishOnce,
      },
    });

    return () => {
      stop();
      if (promptTimer) window.clearTimeout(promptTimer);
      soundControllerRef.current?.stop();
      soundControllerRef.current = null;
    };
    // Run burn sequence cleanly once when entering stage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundControllerRef.current?.setMuted(next);
  };

  return (
    <main
      aria-label="Burning note ritual"
      className="relative h-[100dvh] w-full overflow-hidden bg-[#080808]"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        aria-hidden="true"
      />

      <span className="sr-only" role="status" aria-live="polite">
        {showFinalMessage
          ? "It's gone. You don't have to carry it into 2027. Let it go."
          : 'Your list is burning.'}
      </span>

      {/* Sound Mute / Unmute Toggle */}
      <button
        type="button"
        onClick={handleToggleMute}
        aria-label={muted ? 'Unmute burn sound effects' : 'Mute burn sound effects'}
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-30 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#080808]/65 px-3 py-1.5 text-[11px] tracking-[0.14em] text-[#999999] uppercase backdrop-blur-sm transition-colors hover:border-[#FF6A00]/50 hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-[#FFB347]"
      >
        {muted ? (
          <>
            <VolumeOffIcon className="h-3.5 w-3.5" />
            <span>Muted</span>
          </>
        ) : (
          <>
            <VolumeOnIcon className="h-3.5 w-3.5 text-[#FFB347]" />
            <span>Sound</span>
          </>
        )}
      </button>

      {showFinalMessage ? (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center px-6 text-center">
          <div className="animate-cinema-up max-w-lg">
            <div className="mb-4 flex items-center justify-center gap-3 text-xs tracking-[0.26em] uppercase sm:text-sm">
              <span className="text-[#999999]/65 line-through decoration-[#FF6A00]/65">2026</span>
              <span className="text-[#FF6A00]" aria-hidden="true">→</span>
              <span className="font-semibold text-[#FFB347]">2027</span>
            </div>
            <h1 className="font-display text-5xl font-semibold tracking-[0.04em] text-[#F5F5F5] sm:text-6xl">
              IT&apos;S GONE.
            </h1>
            <p className="mt-3.5 text-base leading-relaxed text-[#999999] sm:text-lg">
              You don&apos;t have to carry it into 2027.
            </p>
          </div>

          <div
            className={`mt-10 transition-opacity duration-700 ${
              showLetGoPrompt ? 'pointer-events-auto opacity-100' : 'opacity-0'
            }`}
          >
            <button
              type="button"
              onClick={finishOnce}
              className="rounded-full border border-[#FF6A00]/55 bg-[#080808]/80 px-8 py-3 text-xs font-semibold tracking-[0.26em] text-[#FFB347] uppercase transition-all hover:border-[#FFB347] hover:bg-[#FF6A00]/15 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFB347]"
            >
              LET IT GO.
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={finishOnce}
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-20 rounded-full px-3 py-1.5 text-[11px] tracking-[0.2em] text-[#999999]/60 uppercase transition-colors hover:text-[#F5F5F5] focus-visible:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-[#FFB347]"
        >
          Skip
        </button>
      )}
    </main>
  );
}
