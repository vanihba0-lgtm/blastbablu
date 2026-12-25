# Offline Storage — BLAST BABLU!

## Browser Storage Strategy
- **Cache Storage (Service Worker):** App shell (HTML, CSS, JS), engine assets, textures, audio, modular environment packs.
- **IndexedDB:** Player identity, selected character, local settings, match history, match scores, achievements.

## Storage Quota & Pack Management
- PWA storage quotas vary across Android devices and can be evicted unless persistent storage (`navigator.storage.persist()`) is granted.
- Large asset downloads (e.g., 10–20 GB long-term) cannot be assumed reliable in a browser PWA on all phones.
- **Mitigation:** Compact initial playable build, `navigator.storage.estimate()` quota checks, download size estimates, storage warnings, modular asset packs with integrity checks, and user-controlled pack deletion. Any future move to APK/native packaging will be raised as an explicit architectural decision.
