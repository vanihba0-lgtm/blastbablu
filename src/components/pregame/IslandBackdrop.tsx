import { useEffect, useState } from 'react';

export interface IslandBackdropProps {
  reducedMotion?: boolean;
  ambientParticles?: boolean;
}

const SPORE_SEEDS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 17 + 7) % 94}%`,
  top: `${(i * 23 + 11) % 86}%`,
  size: 2 + (i % 3),
  delay: `${(i * 0.65).toFixed(2)}s`,
  duration: `${(7 + (i % 5) * 1.8).toFixed(1)}s`,
}));

/**
 * Lightweight full-bleed tropical island atmosphere for all pre-game screens.
 * Uses pure CSS/SVG layers with gentle cursor parallax (no heavy 3D scene load).
 */
export function IslandBackdrop({
  reducedMotion = false,
  ambientParticles = true,
}: IslandBackdropProps) {
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (reducedMotion) {
      return;
    }
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      const ny = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      setParallax({ x: nx, y: ny });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reducedMotion]);

  const tx = reducedMotion ? 0 : parallax.x * -12;
  const ty = reducedMotion ? 0 : parallax.y * -6;

  return (
    <div className="bb-backdrop" aria-hidden="true">
      <div className="bb-sky-glow" />
      <div className="bb-horizon-haze" />

      <svg
        className="bb-island-layer"
        viewBox="0 0 1440 420"
        preserveAspectRatio="xMidYMax slice"
        style={{ transform: `translate3d(${tx}px, ${ty}px, 0)` }}
      >
        <path
          d="M0,420 L0,295 Q160,250 320,275 T660,248 Q840,210 1010,255 T1310,235 Q1380,220 1440,260 L1440,420 Z"
          fill="#0f1d21"
          opacity="0.72"
        />
        <path
          d="M0,420 L0,330 Q210,295 430,322 T890,298 Q1090,280 1250,318 T1440,304 L1440,420 Z"
          fill="#0c171b"
          opacity="0.92"
        />
        {/* Subtle MVSR campus & distant crash ridge silhouette */}
        <rect x="650" y="232" width="48" height="22" fill="#0d1b1f" />
        <rect x="664" y="224" width="20" height="8" fill="#0d1b1f" />
        <circle cx="990" cy="242" r="4" fill="#4ee6a8" opacity="0.55" />
      </svg>

      {ambientParticles && !reducedMotion && (
        <div className="bb-spores">
          {SPORE_SEEDS.map((s) => (
            <span
              key={s.id}
              className="bb-spore"
              style={{
                left: s.left,
                top: s.top,
                width: s.size,
                height: s.size,
                animationDelay: s.delay,
                animationDuration: s.duration,
              }}
            />
          ))}
        </div>
      )}

      <div className="bb-vignette" />
    </div>
  );
}
