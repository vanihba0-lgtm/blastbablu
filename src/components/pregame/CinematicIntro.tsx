import { useEffect, useRef, useState } from 'react';

export interface CinematicIntroProps {
  enabledSound: boolean;
  reducedMotion: boolean;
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
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
 * Full-screen cinematic title introduction.
 * Plays on EVERY fresh site opening (never persisted/suppressed in localStorage).
 * Does NOT replay on internal tab navigation.
 */
export function CinematicIntro({
  enabledSound,
  reducedMotion,
  onComplete,
}: CinematicIntroProps) {
  const [stage, setStage] = useState<'dark' | 'emerge' | 'reveal' | 'impact' | 'exit'>('dark');
  const finishedRef = useRef(false);

  const triggerExit = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setStage('exit');
    window.setTimeout(() => {
      onComplete();
    }, reducedMotion ? 160 : 620);
  };

  useEffect(() => {
    if (enabledSound && !reducedMotion) {
      tryPlayIntroPulse();
    }

    if (reducedMotion) {
      const t1 = window.setTimeout(() => setStage('reveal'), 60);
      const t2 = window.setTimeout(triggerExit, 950);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const tEmerge = window.setTimeout(() => setStage('emerge'), 260);
    const tReveal = window.setTimeout(() => setStage('reveal'), 920);
    const tImpact = window.setTimeout(() => setStage('impact'), 2350);
    const tExit = window.setTimeout(() => triggerExit(), 3350);

    return () => {
      window.clearTimeout(tEmerge);
      window.clearTimeout(tReveal);
      window.clearTimeout(tImpact);
      window.clearTimeout(tExit);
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
      <div className="bb-intro-aura" aria-hidden="true" />

      {!reducedMotion && (
        <div className="bb-intro-sparks" aria-hidden="true">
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

      <div className="bb-intro-center">
        <span className="bb-intro-kicker">BATTLEWORLD</span>
        <h1 className="bb-intro-title" aria-label="BLAST BABLU!">
          {TITLE_LETTERS.map((ch, idx) => (
            <span
              key={`${ch}-${idx}`}
              className="bb-intro-letter"
              style={{ transitionDelay: `${idx * 48}ms` }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </h1>
        <div className="bb-intro-sweep" aria-hidden="true" />
        <p className="bb-intro-sub">THE ISLAND IS YOURS. THE HUNT IS ON.</p>
      </div>

      <button
        type="button"
        className="bb-intro-skip"
        onClick={triggerExit}
      >
        SKIP INTRO
      </button>
    </div>
  );
}
