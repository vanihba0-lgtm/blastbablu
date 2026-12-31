import { describe, expect, it } from 'vitest';
import { evaluatePlatformProfile } from '../PlatformDetector';

describe('PlatformDetector', () => {
  it('classifies standard Windows laptop as desktop mode with no touch', () => {
    const profile = evaluatePlatformProfile({
      innerWidth: 1440,
      innerHeight: 900,
      maxTouchPoints: 0,
      hasOntouchstart: false,
      matchMedia: (q) => ({ matches: q === '(pointer: fine)' || q === '(hover: hover)' }),
    });
    expect(profile.primaryInputMode).toBe('desktop');
    expect(profile.isHybridTouchLaptop).toBe(false);
    expect(profile.orientation).toBe('landscape');
  });

  it('keeps touchscreen laptops in desktop mode while flagging hybrid capability', () => {
    const profile = evaluatePlatformProfile({
      innerWidth: 1366,
      innerHeight: 768,
      maxTouchPoints: 10,
      hasOntouchstart: true,
      matchMedia: (q) => ({
        matches: q === '(pointer: fine)' || q === '(hover: hover)' || q === '(pointer: coarse)',
      }),
    });
    expect(profile.primaryInputMode).toBe('desktop');
    expect(profile.isHybridTouchLaptop).toBe(true);
  });

  it('classifies Android smartphone in portrait and landscape as mobile mode', () => {
    const portrait = evaluatePlatformProfile({
      innerWidth: 412,
      innerHeight: 915,
      maxTouchPoints: 5,
      hasOntouchstart: true,
      matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }),
    });
    expect(portrait.primaryInputMode).toBe('mobile');
    expect(portrait.orientation).toBe('portrait');

    const landscape = evaluatePlatformProfile({
      innerWidth: 915,
      innerHeight: 412,
      maxTouchPoints: 5,
      hasOntouchstart: true,
      matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }),
    });
    expect(landscape.primaryInputMode).toBe('mobile');
    expect(landscape.orientation).toBe('landscape');
  });
});
