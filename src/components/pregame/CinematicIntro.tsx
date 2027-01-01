import { useEffect, useRef, useState } from 'react';

export interface CinematicIntroProps {
  enabledSound: boolean;
  reducedMotion: boolean;
  targetSelector?: string;
  onTransitionStart?: () => void;
  onComplete: () => void;
}

const TITLE_LETTERS = 'BLAST BABLU!'.split('');
const SPARK_SEEDS = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${(i * 19 + 5) % 94}%`,
  top: `${(i * 29 + 8) % 90}%`,
  size: 1.5 + (i % 3) * 0.9,
  delay: `${(i * 0.08).toFixed(2)}s`,
  hue: i % 3 === 0 ? '#56D9FF' : i % 3 === 1 ? '#7457FF' : '#326BFF',
}));

function tryPlayIntroPulse(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.close();
      return;
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(64, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(128, ctx.currentTime + 1.1);
    osc.frequency.exponentialRampToValueAtTime(48, ctx.currentTime + 2.4);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 2.6);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Gracefully stay silent if browser blocks autoplay audio
  }
}

/**
 * Full-screen cinematic title introduction with seamless FLIP shared-element
 * logo transformation into the exact home-screen BLAST BABLU! logo position.
 * Plays on every fresh site opening (never suppressed in localStorage).
 */
export function CinematicIntro({
  enabledSound,
  reducedMotion,
  targetSelector = '[data-bb-home-logo]',
  onTransitionStart,
  onComplete,
}: CinematicIntroProps) {
  const [stage, setStage] = useState<'dark' | 'emerge' | 'reveal' | 'impact' | 'dock'>('dark');
  const [dockTransform, setDockTransform] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const finishedRef = useRef(false);

  const beginDock = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onTransitionStart?.();

    const executeMeasureAndDock = () => {
      const sourceEl = titleRef.current;
      const targetEl = document.querySelector(targetSelector) as HTMLElement | null;

      if (!reducedMotion && sourceEl && targetEl) {
        const s = sourceEl.getBoundingClientRect();
        const t = targetEl.getBoundingClientRect();
        if (s.width > 0 && t.width > 0 && s.height > 0 && t.height > 0) {
          const dx = t.left + t.width / 2 - (s.left + s.width / 2);
          const dy = t.top + t.height / 2 - (s.top + s.height / 2);
          const scaleX = t.width / s.width;
          const scaleY = t.height / s.height;
          // Both intro and home logo share single-line layout & tight bounds,
          // so uniform scale matches both width and height cleanly without distortion.
          const scale = Math.max(0.18, Math.min(1.6, (scaleX + scaleY) * 0.5));
          setDockTransform(
            `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`,
          );
        }
      }

      // Apply dock class on the next frame so the browser commits the measured transform cleanly
      window.requestAnimationFrame(() => {
        setStage('dock');
        window.setTimeout(() => {
          onComplete();
        }, reducedMotion ? 160 : 980);
      });
    };

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(executeMeasureAndDock);
    } else {
      executeMeasureAndDock();
    }
  };

  useEffect(() => {
    if (enabledSound && !reducedMotion) {
      tryPlayIntroPulse();
    }

    if (reducedMotion) {
      const t1 = window.setTimeout(() => setStage('reveal'), 60);
      const t2 = window.setTimeout(() => beginDock(), 900);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const tEmerge = window.setTimeout(() => setStage('emerge'), 260);
    const tReveal = window.setTimeout(() => setStage('reveal'), 920);
    const tImpact = window.setTimeout(() => setStage('impact'), 2350);
    const tDock = window.setTimeout(() => beginDock(), 3250);

    return () => {
      window.clearTimeout(tEmerge);
      window.clearTimeout(tReveal);
      window.clearTimeout(tImpact);
      window.clearTimeout(tDock);
    };
    // Run exactly once on fresh mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`bb-intro ${stage}`}
      role="dialog"
      aria-label="BLAST BABLU! Introduction"
    >
      <div className="bb-intro-bg" aria-hidden="true">
        <div className="bb-intro-aura" />
        {!reducedMotion && (
          <div className="bb-intro-sparks">
            {SPARK_SEEDS.map((s) => (
              <span
                key={s.id}
                className="bb-intro-spark"
                style={{
                  left: s.left,
                  top: s.top,
                  width: s.size,
                  height: s.size,
                  background: s.hue,
                  boxShadow: `0 0 10px ${s.hue}`,
                  animationDelay: s.delay,
                }}
              />
            ))}
          </div>
        )}
      </div>

      <div className="bb-intro-center">
        <span className="bb-intro-kicker">BATTLEWORLD</span>
        <h1
          ref={titleRef}
          className="bb-intro-title"
          aria-label="BLAST BABLU!"
          style={dockTransform ? { transform: dockTransform } : undefined}
        >
          {TITLE_LETTERS.map((ch, idx) => {
            const isAccentWord = idx >= 6;
            return (
              <span
                key={`${ch}-${idx}`}
                className={`bb-intro-letter ${isAccentWord ? 'accent-word' : ''}`}
                style={{ transitionDelay: stage === 'dock' ? '0ms' : `${idx * 48}ms` }}
              >
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            );
          })}
        </h1>
        <div className="bb-intro-sweep" aria-hidden="true" />
        <p className="bb-intro-sub">THE ISLAND IS YOURS. THE HUNT IS ON.</p>
      </div>

      <button type="button" className="bb-intro-skip" onClick={beginDock}>
        SKIP INTRO
      </button>
    </div>
  );
}
