import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { EmberBackdrop } from './components/EmberBackdrop';
import { HeroScreen } from './components/HeroScreen';
import { NotFoundPage } from './components/NotFoundPage';
import { WriteScreen } from './components/WriteScreen';
import { BurnStage } from './components/BurnStage';
import { trackEvent } from './lib/analytics';
import { startLiveBurnAudio, type LiveSoundController } from './lib/soundEngine';

const ResultScreen = lazy(() =>
  import('./components/ResultScreen').then((m) => ({ default: m.ResultScreen }))
);
const StatsPage = lazy(() => import('./components/StatsPage'));

type RitualStage = 'hero' | 'write' | 'burning' | 'result';

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return reduced;
}

function normalizePathname(raw: string): string {
  const cleaned = raw.replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

export function App() {
  const pathname =
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/';
  const reducedMotion = useReducedMotion();

  const [stage, setStage] = useState<RitualStage>('hero');
  const [items, setItems] = useState<string[]>([]);
  const [burnedItems, setBurnedItems] = useState<string[]>([]);
  const visitTrackedRef = useRef(false);
  const soundControllerRef = useRef<LiveSoundController | null>(null);

  useEffect(() => {
    if (pathname === '/' && !visitTrackedRef.current) {
      visitTrackedRef.current = true;
      trackEvent('visit');
    }
  }, [pathname]);

  if (pathname === '/stats') {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[100dvh] items-center justify-center bg-[#080808] text-xs tracking-[0.2em] text-[#999999] uppercase">
            Loading...
          </div>
        }
      >
        <StatsPage />
      </Suspense>
    );
  }

  if (pathname !== '/') {
    return <NotFoundPage />;
  }

  const handleBeginWriting = () => {
    setStage('write');
  };

  const handleStartOverFromWrite = () => {
    if (items.length > 0) {
      setItems([]);
      return;
    }
    setItems([]);
    setStage('hero');
  };

  const handleStartBurn = (finalItems: string[]) => {
    const clean = finalItems.map((s) => s.trim()).filter(Boolean).slice(0, 10);
    if (clean.length === 0) return;
    trackEvent('burn_clicked');
    soundControllerRef.current?.stop();
    // Unlock and start Web Audio directly within the user gesture for iOS & mobile browsers
    soundControllerRef.current = reducedMotion ? null : startLiveBurnAudio(10900);
    setBurnedItems(clean);
    setItems([]);
    void import('./components/ResultScreen');
    setStage('burning');
  };

  const handleBurnCompleted = () => {
    trackEvent('burn_completed');
    setStage('result');
  };

  const handleBurnAnother = () => {
    setBurnedItems([]);
    setItems([]);
    setStage('write');
  };

  const showAmbientBackdrop = stage !== 'burning';

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#080808] text-[#F5F5F5]">
      <EmberBackdrop
        active={showAmbientBackdrop}
        reducedMotion={reducedMotion}
        intensity={stage === 'result' ? 'warm' : 'subtle'}
      />

      {stage === 'hero' ? <HeroScreen onStart={handleBeginWriting} /> : null}

      {stage === 'write' ? (
        <WriteScreen
          items={items}
          reducedMotion={reducedMotion}
          onChangeItems={setItems}
          onBurn={handleStartBurn}
          onStartOver={handleStartOverFromWrite}
        />
      ) : null}

      {stage === 'burning' ? (
        <BurnStage
          items={burnedItems}
          reducedMotion={reducedMotion}
          soundControllerRef={soundControllerRef}
          onComplete={handleBurnCompleted}
        />
      ) : null}

      {stage === 'result' ? (
        <Suspense
          fallback={
            <div className="flex min-h-[100dvh] items-center justify-center bg-[#080808] text-xs tracking-[0.2em] text-[#999999] uppercase">
              Letting go...
            </div>
          }
        >
          <ResultScreen burnedItems={burnedItems} onBurnAnother={handleBurnAnother} />
        </Suspense>
      ) : null}
    </div>
  );
}

export default App;
