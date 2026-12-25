import { useState } from 'react';
import { SITE_CONFIG } from '../config/site';
import { CloseIcon } from './Icons';

interface HeroScreenProps {
  onStart: () => void;
}

export function HeroScreen({ onStart }: HeroScreenProps) {
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  return (
    <main className="relative z-10 flex min-h-[100dvh] w-full flex-col justify-between px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8 sm:py-8">
      {/* Subtle Top Marker */}
      <header className="animate-cinema-fade-late mx-auto flex w-full max-w-2xl items-center justify-between text-[11px] tracking-[0.26em] text-[#999999] uppercase">
        <span className="text-[#F5F5F5]/80">{SITE_CONFIG.name}</span>
        <span>{SITE_CONFIG.mainTagline}</span>
      </header>

      {/* Center Cinematic Hero */}
      <section className="mx-auto flex w-full max-w-2xl flex-col items-center py-6 text-center">
        <div className="animate-cinema-up">
          <div
            aria-hidden="true"
            className="animate-ember-breathe mx-auto mb-6 h-1.5 w-1.5 rounded-full bg-[#FF6A00] shadow-[0_0_24px_6px_rgba(255,106,0,0.6)] sm:mb-8"
          />

          <h1 className="font-display text-[2.35rem] leading-[1.04] font-semibold tracking-[-0.015em] text-[#F5F5F5] sm:text-5xl md:text-[3.75rem]">
            BURN WHAT YOU DON&apos;T WANT TO CARRY INTO 2027.
          </h1>

          <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-[#999999] sm:mt-6 sm:text-base">
            Bad memories. Old habits. Regrets. Things left unsaid.
            <br />
            <span className="text-[#F5F5F5]/80">
              You don&apos;t have to carry everything into the next year.
            </span>
          </p>
        </div>

        <div className="animate-cinema-up-delay mt-8 flex flex-col items-center sm:mt-10">
          <button
            type="button"
            onClick={onStart}
            className="group relative inline-flex min-h-[52px] min-w-[200px] items-center justify-center overflow-hidden rounded-full border border-[#FF6A00]/60 bg-[#121212] px-9 py-3.5 text-xs font-semibold tracking-[0.26em] text-[#F5F5F5] uppercase shadow-[0_0_36px_-8px_rgba(255,106,0,0.55)] transition-all duration-300 hover:border-[#FFB347] hover:bg-[#FF6A00]/15 hover:shadow-[0_0_48px_-4px_rgba(255,106,0,0.75)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFB347] active:scale-[0.98]"
          >
            <span className="relative z-10">BURN IT.</span>
          </button>

          <p className="mt-4 text-xs tracking-wide text-[#999999]">
            A private moment. Nothing is saved.
          </p>
        </div>
      </section>

      {/* Subtle Footer */}
      <footer className="animate-cinema-fade-late mx-auto flex w-full max-w-2xl flex-col items-center justify-between gap-2 text-center text-[11px] text-[#999999]/80 sm:flex-row">
        <p>
          Made by{' '}
          <a
            href={SITE_CONFIG.creatorInstagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#F5F5F5]/75 underline decoration-[#FF6A00]/40 underline-offset-4 transition-colors hover:text-[#FFB347] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347]"
          >
            {SITE_CONFIG.creatorHandle}
          </a>
        </p>

        <button
          type="button"
          onClick={() => setShowPrivacyModal(true)}
          className="text-[#999999]/80 underline decoration-white/20 underline-offset-4 transition-colors hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB347]"
        >
          Privacy &amp; About
        </button>
      </footer>

      {/* Optional Minimal Privacy & About Modal */}
      {showPrivacyModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-5 backdrop-blur-sm"
          onClick={() => setShowPrivacyModal(false)}
        >
          <div
            className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#121212] p-6 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowPrivacyModal(false)}
              aria-label="Close privacy information"
              className="absolute right-4 top-4 rounded-full p-2 text-[#999999] transition-colors hover:bg-white/5 hover:text-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-[#FFB347]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>

            <p className="text-[11px] tracking-[0.22em] text-[#FFB347] uppercase">
              {SITE_CONFIG.name}
            </p>
            <h2
              id="privacy-modal-title"
              className="font-display mt-2 text-2xl font-semibold text-[#F5F5F5]"
            >
              Your words never leave your screen.
            </h2>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#999999] sm:text-sm">
              <p className="text-[#F5F5F5]/90">
                Your words stay in your browser. We don&apos;t save what you burn.
              </p>
              <p>
                Nothing you write is stored in localStorage, sessionStorage, cookies, URLs, or any
                database. Refreshing or closing the tab erases it immediately. PNG share artwork is
                rendered locally on your device.
              </p>
              <p>
                To understand aggregate site traffic, this site uses privacy-conscious aggregate
                usage measurement (such as total page visits, burn completions, PNG downloads, and
                share clicks) without collecting your written text, personal identifiers, or
                cross-site tracking profiles.
              </p>
              <p className="pt-1 text-xs text-[#999999]/80">
                Created by{' '}
                <a
                  href={SITE_CONFIG.creatorInstagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#FFB347] underline underline-offset-4"
                >
                  {SITE_CONFIG.creatorHandle}
                </a>
                .
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
