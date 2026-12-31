export type ReleasePlatformKey = 'android' | 'windows' | 'browser';
export type ReleaseAvailabilityStatus = 'available' | 'coming_soon';

export interface PlatformReleaseInfo {
  platform: ReleasePlatformKey;
  label: string;
  version: string;
  status: ReleaseAvailabilityStatus;
  downloadUrl: string | null;
  fileName: string | null;
  fileSizeLabel: string | null;
  requirements: string;
  installSteps: string[];
  notes: string;
}

/**
 * Single authoritative source of truth for BLAST BABLU! release metadata.
 * Never advertise a download button when `downloadUrl` is null or `status` is 'coming_soon'.
 */
export const GAME_VERSION = '0.3.0-foundation';
export const RELEASE_DATE = '2027-01-01';

export const PLATFORM_RELEASES: Record<ReleasePlatformKey, PlatformReleaseInfo> = {
  android: {
    platform: 'android',
    label: 'Android App (APK)',
    version: GAME_VERSION,
    status: 'coming_soon',
    downloadUrl: null,
    fileName: 'BLAST-BABLU-Android.apk',
    fileSizeLabel: null,
    requirements: 'Android phone (landscape). Final minimum API version pending real-device build.',
    installSteps: [
      'Download BLAST-BABLU-Android.apk once a signed build is published to Releases.',
      'Allow installation from this source when prompted by Android.',
      'Launch BLAST BABLU! from your home screen or app drawer.',
    ],
    notes:
      'Capacitor packaging config is ready. Debug/release APK compilation is pending JDK 17+ and Android SDK installation on the build machine.',
  },
  windows: {
    platform: 'windows',
    label: 'Windows Desktop Installer',
    version: GAME_VERSION,
    status: 'coming_soon',
    downloadUrl: null,
    fileName: 'BLAST-BABLU-Windows-Setup.exe',
    fileSizeLabel: null,
    requirements: 'Windows 10/11 64-bit with WebView2 runtime.',
    installSteps: [
      'Download the Windows installer once compiled and published to Releases.',
      'Run the installer and launch BLAST BABLU! from the Start menu or desktop.',
      'Play with keyboard and mouse (zero mobile touch overlays).',
    ],
    notes:
      'Tauri 2 desktop config is ready. Installer compilation is pending Rust/Cargo toolchain installation on the build machine.',
  },
  browser: {
    platform: 'browser',
    label: 'Instant Browser Play',
    version: GAME_VERSION,
    status: 'available',
    downloadUrl: '/play',
    fileName: null,
    fileSizeLabel: null,
    requirements: 'Modern Android Chrome or desktop Chromium/Firefox/Edge browser.',
    installSteps: [
      'Click PLAY NOW to launch the shared Foundation Arena & Offline WebRTC Lobby.',
      'On mobile, rotate to landscape to test BATTLEGLYPH touch controls.',
      'On laptop, click the arena to capture the mouse and use WASD + Space + Mouse.',
    ],
    notes:
      'Includes PWA app-shell caching. Browser offline multiplayer uses manual BB1:O:/BB1:A: WebRTC pairing tokens; automatic hotspot discovery requires future native builds.',
  },
};

export function isDownloadReady(info: PlatformReleaseInfo): boolean {
  return info.status === 'available' && typeof info.downloadUrl === 'string' && info.downloadUrl.length > 0;
}
