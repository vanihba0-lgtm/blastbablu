import { describe, expect, it } from 'vitest';
import {
  GAME_VERSION,
  isDownloadReady,
  PLATFORM_RELEASES,
} from '../ReleaseMetadata';

describe('ReleaseMetadata', () => {
  it('uses one consistent version across all three delivery platforms', () => {
    expect(PLATFORM_RELEASES.android.version).toBe(GAME_VERSION);
    expect(PLATFORM_RELEASES.windows.version).toBe(GAME_VERSION);
    expect(PLATFORM_RELEASES.browser.version).toBe(GAME_VERSION);
  });

  it('never marks missing native artifacts as downloadable', () => {
    expect(isDownloadReady(PLATFORM_RELEASES.android)).toBe(false);
    expect(isDownloadReady(PLATFORM_RELEASES.windows)).toBe(false);
    expect(PLATFORM_RELEASES.android.downloadUrl).toBeNull();
    expect(PLATFORM_RELEASES.windows.downloadUrl).toBeNull();
    expect(isDownloadReady(PLATFORM_RELEASES.browser)).toBe(true);
    expect(PLATFORM_RELEASES.browser.downloadUrl).toBe('/play');
  });
});
