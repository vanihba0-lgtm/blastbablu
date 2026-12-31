export type PlatformId = 'android' | 'windows' | 'browser';

export interface PlatformCapabilities {
  id: PlatformId;
  isNative: boolean;
  supportsNativeLanDiscovery: boolean;
  supportsFullscreen: boolean;
  supportsExitApp: boolean;
  supportsOfflineBundledAssets: boolean;
  supportsWebRtc: boolean;
}

export interface PlatformAdapter {
  readonly id: PlatformId;
  getCapabilities(): PlatformCapabilities;
  resolveAssetUrl(relativePath: string): string;
  requestFullscreen(): Promise<boolean>;
  exitApp(): void;
}

/**
 * Resolves asset paths cleanly across Vite dev, Vercel production,
 * Capacitor Android WebView, and Tauri Windows WebView2 without hard-coded localhost URLs.
 */
export function resolveGameAssetPath(relativePath: string, baseUrl = '/'): string {
  const cleanRel = relativePath.replace(/^\/+/, '');
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${cleanBase}${cleanRel}`;
}

export interface RuntimeGlobalProbe {
  hasCapacitorAndroid: boolean;
  hasTauriInternals: boolean;
  hasWebRtc: boolean;
  baseUrl?: string;
}

export function detectPlatformId(probe: RuntimeGlobalProbe): PlatformId {
  if (probe.hasCapacitorAndroid) return 'android';
  if (probe.hasTauriInternals) return 'windows';
  return 'browser';
}

export class BrowserPlatformAdapter implements PlatformAdapter {
  readonly id: PlatformId = 'browser';
  private readonly baseUrl: string;
  private readonly hasWebRtc: boolean;

  constructor(baseUrl = '/', hasWebRtc = typeof RTCPeerConnection !== 'undefined') {
    this.baseUrl = baseUrl;
    this.hasWebRtc = hasWebRtc;
  }

  getCapabilities(): PlatformCapabilities {
    return {
      id: 'browser',
      isNative: false,
      supportsNativeLanDiscovery: false,
      supportsFullscreen: typeof document !== 'undefined' && typeof document.documentElement.requestFullscreen === 'function',
      supportsExitApp: false,
      supportsOfflineBundledAssets: false,
      supportsWebRtc: this.hasWebRtc,
    };
  }

  resolveAssetUrl(relativePath: string): string {
    return resolveGameAssetPath(relativePath, this.baseUrl);
  }

  async requestFullscreen(): Promise<boolean> {
    if (typeof document === 'undefined' || !document.documentElement.requestFullscreen) {
      return false;
    }
    try {
      await document.documentElement.requestFullscreen();
      return true;
    } catch {
      return false;
    }
  }

  exitApp(): void {
    // Browsers cannot programmatically close tabs opened by the user.
  }
}

export class AndroidPlatformAdapter implements PlatformAdapter {
  readonly id: PlatformId = 'android';

  getCapabilities(): PlatformCapabilities {
    return {
      id: 'android',
      isNative: true,
      // Native UDP/mDNS LAN plugin will be wired once Capacitor Android project is built.
      supportsNativeLanDiscovery: false,
      supportsFullscreen: true,
      supportsExitApp: true,
      supportsOfflineBundledAssets: true,
      supportsWebRtc: typeof RTCPeerConnection !== 'undefined',
    };
  }

  resolveAssetUrl(relativePath: string): string {
    return resolveGameAssetPath(relativePath, './');
  }

  async requestFullscreen(): Promise<boolean> {
    return true;
  }

  exitApp(): void {
    // Handled by native Capacitor App.exitApp() once native shell is installed.
  }
}

export class WindowsPlatformAdapter implements PlatformAdapter {
  readonly id: PlatformId = 'windows';

  getCapabilities(): PlatformCapabilities {
    return {
      id: 'windows',
      isNative: true,
      // Native Rust UDP/TCP LAN discovery will be wired once Tauri toolchain is installed.
      supportsNativeLanDiscovery: false,
      supportsFullscreen: true,
      supportsExitApp: true,
      supportsOfflineBundledAssets: true,
      supportsWebRtc: typeof RTCPeerConnection !== 'undefined',
    };
  }

  resolveAssetUrl(relativePath: string): string {
    return resolveGameAssetPath(relativePath, './');
  }

  async requestFullscreen(): Promise<boolean> {
    if (typeof document === 'undefined' || !document.documentElement.requestFullscreen) {
      return false;
    }
    try {
      await document.documentElement.requestFullscreen();
      return true;
    } catch {
      return false;
    }
  }

  exitApp(): void {
    // Handled by native Tauri window/process API once desktop shell is installed.
  }
}

export function createPlatformAdapter(probe?: RuntimeGlobalProbe): PlatformAdapter {
  const effectiveProbe: RuntimeGlobalProbe =
    probe ??
    (typeof window !== 'undefined'
      ? {
          hasCapacitorAndroid:
            'Capacitor' in window &&
            (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() ===
              'android',
          hasTauriInternals: '__TAURI_INTERNALS__' in window,
          hasWebRtc: typeof RTCPeerConnection !== 'undefined',
          baseUrl: import.meta.env.BASE_URL ?? '/',
        }
      : {
          hasCapacitorAndroid: false,
          hasTauriInternals: false,
          hasWebRtc: false,
          baseUrl: '/',
        });

  const id = detectPlatformId(effectiveProbe);
  if (id === 'android') return new AndroidPlatformAdapter();
  if (id === 'windows') return new WindowsPlatformAdapter();
  return new BrowserPlatformAdapter(effectiveProbe.baseUrl ?? '/', effectiveProbe.hasWebRtc);
}
