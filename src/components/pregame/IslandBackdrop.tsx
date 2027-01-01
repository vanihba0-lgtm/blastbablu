import { useEffect, useState } from 'react';

export interface IslandBackdropProps {
  reducedMotion?: boolean;
  ambientParticles?: boolean;
}

const SPORE_SEEDS = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: `${(i * 17 + 7) % 95}%`,
  top: `${(i * 23 + 11) % 88}%`,
  size: 2 + (i % 3),
  delay: `${(i * 0.55).toFixed(2)}s`,
  duration: `${(7 + (i % 5) * 1.9).toFixed(1)}s`,
  color: i % 3 === 0 ? 'rgba(86, 217, 255, 0.55)' : i % 3 === 1 ? 'rgba(116, 87, 255, 0.5)' : 'rgba(50, 107, 255, 0.45)',
}));

/**
 * Full-bleed OBSIDIAN / ELECTRIC / COSMIC atmospheric backdrop.
 * Lightweight CSS/SVG parallax layers with zero heavy 3D scene load.
 */
export function IslandBackdrop({
  reducedMotion = false,
  ambientParticles = true,
}: IslandBackdropProps) {
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (reducedMotion) return;
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      const ny = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      setParallax({ x: nx, y: ny });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reducedMotion]);

  const tx = reducedMotion ? 0 : parallax.x * -14;
  const ty = reducedMotion ? 0 : parallax.y * -7;
  const orbX = reducedMotion ? 0 : parallax.x * 24;
  const orbY = reducedMotion ? 0 : parallax.y * 16;

  return (
    <div className="bb-backdrop" aria-hidden="true">
      <div
        className="bb-nebula-cobalt"
        style={{ transform: `translate3d(${orbX}px, ${orbY}px, 0)` }}
      />
      <div
        className="bb-nebula-violet"
        style={{ transform: `translate3d(${-orbX * 0.7}px, ${-orbY * 0.7}px, 0)` }}
      />
      <div className="bb-grid-horizon" />

      <svg
        className="bb-island-layer"
        viewBox="0 0 1440 420"
        preserveAspectRatio="xMidYMax slice"
        style={{ transform: `translate3d(${tx}px, ${ty}px, 0)` }}
      >
        <path
          d="M0,420 L0,292 Q160,248 320,275 T660,246 Q840,208 1010,254 T1310,235 Q1380,220 1440,260 L1440,420 Z"
          fill="#0B1122"
          opacity="0.78"
        />
        <path
          d="M0,420 L0,332 Q210,294 430,322 T890,298 Q1090,280 1250,318 T1440,304 L1440,420 Z"
          fill="#070B16"
          opacity="0.96"
        />
        {/* Subtle MVSR campus & distant anomaly beacon silhouette */}
        <rect x="648" y="232" width="52" height="22" fill="#0A1020" />
        <rect x="664" y="223" width="20" height="9" fill="#0A1020" />
        <circle cx="990" cy="242" r="4.5" fill="#56D9FF" opacity="0.65" />
        <circle cx="990" cy="242" r="14" fill="#326BFF" opacity="0.16" />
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
                background: s.color,
                boxShadow: `0 0 8px ${s.color}`,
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
