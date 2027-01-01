/**
 * Deterministic 12-stage state machine for the BLAST BABLU! opening cinematic.
 * Shared across online WebRTC and offline LAN multiplayer using host-synchronized
 * elapsed story timestamps rather than high-frequency camera streaming.
 */

export type CinematicStage =
  | 'SPACE_ESTABLISHING'
  | 'SHIP_APPROACH'
  | 'MYSTERIOUS_INCIDENT'
  | 'ATMOSPHERIC_ENTRY'
  | 'CLASSROOM_ESTABLISHING'
  | 'STUDENT_REVEAL'
  | 'CRASH_WARNING'
  | 'CRASH_IMPACT'
  | 'CLASSROOM_CHAOS'
  | 'BLACKOUT'
  | 'GAMEPLAY_HANDOFF'
  | 'PLAYABLE_CLASSROOM';

export interface CinematicStageSpec {
  stage: CinematicStage;
  startSec: number;
  endSec: number;
  caption?: string;
}

/** Full story opening sequence (~54 seconds tight cinematic pacing, skippable cleanly). */
export const CINEMATIC_TIMELINE: readonly CinematicStageSpec[] = [
  { stage: 'SPACE_ESTABLISHING', startSec: 0, endSec: 5.5, caption: 'DEEP ORBIT — UNKNOWN SECTOR' },
  { stage: 'SHIP_APPROACH', startSec: 5.5, endSec: 12.0 },
  { stage: 'MYSTERIOUS_INCIDENT', startSec: 12.0, endSec: 18.5, caption: 'SYSTEM ANOMALY DETECTED' },
  { stage: 'ATMOSPHERIC_ENTRY', startSec: 18.5, endSec: 25.5, caption: 'BABLU... BABLU... BABLU...' },
  { stage: 'CLASSROOM_ESTABLISHING', startSec: 25.5, endSec: 31.0, caption: 'MVSR ENGINEERING COLLEGE' },
  { stage: 'STUDENT_REVEAL', startSec: 31.0, endSec: 37.5 },
  { stage: 'CRASH_WARNING', startSec: 37.5, endSec: 42.0 },
  { stage: 'CRASH_IMPACT', startSec: 42.0, endSec: 45.5 },
  { stage: 'CLASSROOM_CHAOS', startSec: 45.5, endSec: 50.5 },
  { stage: 'BLACKOUT', startSec: 50.5, endSec: 52.2 },
  { stage: 'GAMEPLAY_HANDOFF', startSec: 52.2, endSec: 53.5 },
  { stage: 'PLAYABLE_CLASSROOM', startSec: 53.5, endSec: Infinity },
] as const;

export const TOTAL_CINEMATIC_DURATION_SEC = 53.5;

export interface CinematicStateSample {
  stage: CinematicStage;
  stageElapsedSec: number;
  stageProgress: number; // 0..1 within current stage
  totalElapsedSec: number;
  caption?: string;
  isComplete: boolean;
}

export function sampleCinematicState(totalElapsedSec: number): CinematicStateSample {
  const t = Math.max(0, totalElapsedSec);
  for (const spec of CINEMATIC_TIMELINE) {
    if (t >= spec.startSec && t < spec.endSec) {
      const span = Number.isFinite(spec.endSec) ? Math.max(0.001, spec.endSec - spec.startSec) : 1;
      const stageElapsedSec = t - spec.startSec;
      return {
        stage: spec.stage,
        stageElapsedSec,
        stageProgress: Math.min(1, stageElapsedSec / span),
        totalElapsedSec: t,
        caption: spec.caption,
        isComplete: spec.stage === 'PLAYABLE_CLASSROOM',
      };
    }
  }
  return {
    stage: 'PLAYABLE_CLASSROOM',
    stageElapsedSec: 0,
    stageProgress: 1,
    totalElapsedSec: t,
    isComplete: true,
  };
}
