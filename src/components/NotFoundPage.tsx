import { SITE_CONFIG } from '../config/site';

export function NotFoundPage() {
  return (
    <main className="relative z-10 flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#080808] px-6 text-center">
      <p className="text-[11px] tracking-[0.26em] text-[#FF6A00] uppercase">404</p>
      <h1 className="font-display mt-3 text-4xl font-semibold text-[#F5F5F5] sm:text-5xl">
        Nothing remains here.
      </h1>
      <p className="mt-3 max-w-sm text-sm text-[#999999]">
        This page does not exist. Return to the ritual when you&apos;re ready to leave something
        behind.
      </p>
      <a
        href="/"
        className="mt-8 inline-flex min-h-[46px] items-center justify-center rounded-full border border-[#FF6A00]/65 bg-[#121212] px-8 py-3 text-xs font-semibold tracking-[0.22em] text-[#F5F5F5] uppercase transition-colors hover:border-[#FFB347] hover:bg-[#FF6A00]/15 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFB347]"
      >
        RETURN TO {SITE_CONFIG.name}
      </a>
    </main>
  );
}
