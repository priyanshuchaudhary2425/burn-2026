import { useEffect, useRef } from 'react';

interface EmberBackdropProps {
  active: boolean;
  reducedMotion: boolean;
  intensity?: 'subtle' | 'warm';
}

interface FloatingEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
}

export function EmberBackdrop({
  active,
  reducedMotion,
  intensity = 'subtle',
}: EmberBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active || reducedMotion) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = window.innerWidth;
    let h = window.innerHeight;

    const resize = () => {
      if (disposed) return;
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const count = w < 640 ? 18 : 28;
    const embers: FloatingEmber[] = Array.from({ length: count }, (_, idx) => ({
      x: ((idx + 0.5) / count) * w + (Math.random() - 0.5) * 40,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 8,
      vy: -9 - Math.random() * 14,
      r: 0.9 + Math.random() * 1.7,
      alpha: 0.16 + Math.random() * 0.42,
      phase: Math.random() * Math.PI * 2,
    }));

    let last = performance.now();

    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const t = now / 1000;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const mult = intensity === 'warm' ? 1.2 : 0.85;

      for (const e of embers) {
        e.x += (e.vx + Math.sin(t * 0.7 + e.phase) * 5) * dt;
        e.y += e.vy * dt;

        if (e.y < -12) {
          e.y = h + 12;
          e.x = Math.random() * w;
        }
        if (e.x < -12) e.x = w + 12;
        if (e.x > w + 12) e.x = -12;

        const twinkle = 0.55 + 0.45 * Math.sin(t * 1.8 + e.phase);
        const a = e.alpha * twinkle * mult;

        const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 3.4);
        g.addColorStop(0, `rgba(255, 179, 71, ${a})`);
        g.addColorStop(0.45, `rgba(255, 106, 0, ${a * 0.55})`);
        g.addColorStop(1, 'rgba(255, 45, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active, reducedMotion, intensity]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
    >
      {/* Subtle central orange glow */}
      <div
        className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 blur-3xl sm:h-[560px] sm:w-[560px]"
        style={{
          background:
            intensity === 'warm'
              ? 'radial-gradient(circle, rgba(255, 106, 0, 0.14) 0%, rgba(255, 45, 0, 0.05) 45%, rgba(8, 8, 8, 0) 74%)'
              : 'radial-gradient(circle, rgba(255, 106, 0, 0.1) 0%, rgba(255, 45, 0, 0.035) 45%, rgba(8, 8, 8, 0) 74%)',
        }}
      />
      <div className="film-grain absolute inset-0" />
      {active && !reducedMotion ? (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      ) : null}
    </div>
  );
}
