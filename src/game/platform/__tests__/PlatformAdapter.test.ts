import { describe, expect, it } from 'vitest';
import {
  createPlatformAdapter,
  detectPlatformId,
  resolveGameAssetPath,
} from '../PlatformAdapter';
import { UnavailableNativeLanAdapter } from '../../multiplayer/NativeLanTransport';

describe('PlatformAdapter & AssetUrlResolver', () => {
  it('detects browser, android, and windows platforms accurately', () => {
    expect(detectPlatformId({ hasCapacitorAndroid: false, hasTauriInternals: false, hasWebRtc: true })).toBe('browser');
    expect(detectPlatformId({ hasCapacitorAndroid: true, hasTauriInternals: false, hasWebRtc: true })).toBe('android');
    expect(detectPlatformId({ hasCapacitorAndroid: false, hasTauriInternals: true, hasWebRtc: true })).toBe('windows');
  });

  it('resolves asset URLs cleanly for web and bundled native targets without localhost', () => {
    expect(resolveGameAssetPath('/assets/kittu/model.glb', '/')).toBe('/assets/kittu/model.glb');
    expect(resolveGameAssetPath('assets/kittu/model.glb', './')).toBe('./assets/kittu/model.glb');

    const android = createPlatformAdapter({ hasCapacitorAndroid: true, hasTauriInternals: false, hasWebRtc: true });
    expect(android.id).toBe('android');
    expect(android.getCapabilities().supportsOfflineBundledAssets).toBe(true);
    expect(android.resolveAssetUrl('assets/ui/logo.png')).toBe('./assets/ui/logo.png');

    const win = createPlatformAdapter({ hasCapacitorAndroid: false, hasTauriInternals: true, hasWebRtc: true });
    expect(win.id).toBe('windows');
    expect(win.getCapabilities().supportsExitApp).toBe(true);
  });

  it('reports native LAN discovery honestly as unavailable before native plugins are compiled', async () => {
    const adapter = new UnavailableNativeLanAdapter();
    expect(adapter.isAvailable).toBe(false);
    expect(await adapter.discoverRooms()).toEqual([]);
    await expect(adapter.startAdvertisingRoom()).rejects.toThrow(/Android APK or Windows desktop/);
  });
});
