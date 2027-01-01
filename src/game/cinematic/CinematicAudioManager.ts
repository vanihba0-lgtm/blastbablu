import { type CinematicStage } from './CinematicStateMachine';

/**
 * Self-contained Web Audio procedural sound engine for the opening cinematic.
 * Zero external audio fetches — works offline, respects browser autoplay policies,
 * prevents sound stacking, and disposes cleanly on handoff to gameplay.
 */
export class CinematicAudioManager {
  private ctx: AudioContext | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private lastStage: CinematicStage | null = null;
  private babluTimer = 0;
  private enabled: boolean;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  start(): void {
    if (!this.enabled || this.ctx) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      this.ctx = ctx;

      // Deep ambient spacecraft drone
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(48, ctx.currentTime);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.droneOsc = osc;
      this.droneGain = gain;
    } catch {
      this.ctx = null;
    }
  }

  update(stage: CinematicStage, dt: number): void {
    if (!this.enabled || !this.ctx || !this.droneGain || !this.droneOsc) return;
    const now = this.ctx.currentTime;

    if (stage !== this.lastStage) {
      this.lastStage = stage;
      if (stage === 'SPACE_ESTABLISHING' || stage === 'SHIP_APPROACH') {
        this.droneOsc.frequency.exponentialRampToValueAtTime(52, now + 0.8);
        this.droneGain.gain.linearRampToValueAtTime(0.045, now + 0.8);
      } else if (stage === 'MYSTERIOUS_INCIDENT' || stage === 'ATMOSPHERIC_ENTRY') {
        this.droneOsc.frequency.exponentialRampToValueAtTime(76, now + 0.6);
        this.droneGain.gain.linearRampToValueAtTime(0.068, now + 0.5);
        this.triggerBabluPulse(0.09);
      } else if (stage === 'CLASSROOM_ESTABLISHING' || stage === 'STUDENT_REVEAL') {
        this.droneOsc.frequency.exponentialRampToValueAtTime(102, now + 0.8);
        this.droneGain.gain.linearRampToValueAtTime(0.014, now + 0.6);
      } else if (stage === 'CRASH_WARNING') {
        this.triggerBabluPulse(0.065);
      } else if (stage === 'CRASH_IMPACT') {
        this.triggerCrashBoom();
      } else if (stage === 'BLACKOUT' || stage === 'GAMEPLAY_HANDOFF' || stage === 'PLAYABLE_CLASSROOM') {
        this.droneGain.gain.linearRampToValueAtTime(0.0001, now + 0.5);
      }
    }

    if (stage === 'ATMOSPHERIC_ENTRY' || stage === 'MYSTERIOUS_INCIDENT') {
      this.babluTimer += dt;
      if (this.babluTimer >= 2.2) {
        this.babluTimer = 0;
        this.triggerBabluPulse(0.085);
      }
    }
  }

  /** Distorted, slightly mechanical dual-syllable formant whisper resembling "BAB-LU". */
  private triggerBabluPulse(volume: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const syllables: Array<[number, number, number]> = [
      [0.0, 290, 210], // "BAB-"
      [0.26, 240, 380], // "-LU"
    ];
    for (const [offset, fStart, fEnd] of syllables) {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(fStart, now + offset);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + offset + 0.22);
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(640, now + offset);
      filt.Q.setValueAtTime(4.2, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(volume, now + offset + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.24);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.26);
    }
  }

  private triggerCrashBoom(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 1.4);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.65);
  }

  dispose(): void {
    try {
      this.droneOsc?.stop();
    } catch {
      // Ignore already stopped
    }
    this.droneOsc = null;
    this.droneGain = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
