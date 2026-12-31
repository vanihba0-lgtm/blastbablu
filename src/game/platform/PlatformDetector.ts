export type PrimaryInputMode = 'desktop' | 'mobile';
export type OrientationState = 'landscape' | 'portrait';

export interface PlatformProfile {
  primaryInputMode: PrimaryInputMode;
  hasCoarsePointer: boolean;
  hasFinePointer: boolean;
  hasHover: boolean;
  hasTouch: boolean;
  isHybridTouchLaptop: boolean;
  orientation: OrientationState;
  viewportWidth: number;
  viewportHeight: number;
}

export interface MediaQueryProbe {
  matches: boolean;
}

export interface PlatformProbeEnv {
  innerWidth: number;
  innerHeight: number;
  maxTouchPoints: number;
  hasOntouchstart: boolean;
  matchMedia: (query: string) => MediaQueryProbe;
}

/**
 * Pure, testable device/input detection.
 * Uses pointer & hover media queries instead of screen width alone so
 * touchscreen laptops stay in desktop mode while Android phones get mobile touch mode.
 */
export function evaluatePlatformProfile(env: PlatformProbeEnv): PlatformProfile {
  const hasCoarsePointer = env.matchMedia('(pointer: coarse)').matches;
  const hasFinePointer = env.matchMedia('(pointer: fine)').matches;
  const hasHover = env.matchMedia('(hover: hover)').matches;
  const hasTouch = env.maxTouchPoints > 0 || env.hasOntouchstart || hasCoarsePointer;
  const isHybridTouchLaptop = hasTouch && hasFinePointer && hasHover;

  // Desktop if a fine pointer + hover exist (including touchscreen laptops);
  // otherwise mobile touch if coarse pointer or touch-only.
  const primaryInputMode: PrimaryInputMode =
    hasFinePointer && hasHover ? 'desktop' : hasTouch ? 'mobile' : 'desktop';

  const orientation: OrientationState =
    env.innerWidth >= env.innerHeight ? 'landscape' : 'portrait';

  return {
    primaryInputMode,
    hasCoarsePointer,
    hasFinePointer,
    hasHover,
    hasTouch,
    isHybridTouchLaptop,
    orientation,
    viewportWidth: env.innerWidth,
    viewportHeight: env.innerHeight,
  };
}

export function detectCurrentPlatform(): PlatformProfile {
  if (typeof window === 'undefined') {
    return {
      primaryInputMode: 'desktop',
      hasCoarsePointer: false,
      hasFinePointer: true,
      hasHover: true,
      hasTouch: false,
      isHybridTouchLaptop: false,
      orientation: 'landscape',
      viewportWidth: 1280,
      viewportHeight: 720,
    };
  }

  return evaluatePlatformProfile({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    hasOntouchstart: 'ontouchstart' in window,
    matchMedia: (query: string) =>
      typeof window.matchMedia === 'function'
        ? window.matchMedia(query)
        : { matches: false },
  });
}
