# Decisions and Limitations — BLAST BABLU!

## Current Implementation Status
- **Implemented & Unit-Tested:**
  - Phase 01 cross-platform foundation (`PlatformDetector`, `InputManager`, `DesktopInputAdapter`, `PlayerController`, `ArenaEngine`, `HostAuthorityValidator`).
  - Phase 02 versioned network protocol (`NetworkProtocol.ts`) and offline signaling codec (`OfflineSignalingCodec.ts`).
  - Phase 03 platform adapters (`PlatformAdapter.ts`, `resolveGameAssetPath`), `NativeLanTransport.ts` contract, single-source `ReleaseMetadata.ts`, and official distribution portal (`DistributionPortalScreen.tsx`) with `/` and `/play` routing.
  - Preserved Character Factory / Lab (`src/game/characters/`) and all ARBHIT V1/V2/V3 Blender files.
- **Implemented (Needs Physical Device Verification):**
  - `BATTLEGLYPH` mobile touch-control prototype.
  - `WebRTCOfflineTransport` (`iceServers: []`, dual DataChannels `bb-reliable` / `bb-state`).
  - `MultiplayerSessionManager`, `MultiplayerLobbyScreen`, `NetDiagnosticsPanel`, and remote player interpolation in `ArenaEngine`.
  - PWA app-shell service worker (`blast-bablu-shell-v2`).
- **Config Ready / Build Blocked by Missing Local Toolchains:**
  - **Android APK (`capacitor.config.json`):** `java`, `javac`, `gradle`, `adb`, `ANDROID_HOME`, and `JAVA_HOME` are not installed on this machine.
  - **Windows Installer (`src-tauri/tauri.conf.json`):** `cargo` and `rustc` are not installed on this machine.
- **Planned / Not Yet Implemented:**
  - Native UDP/mDNS hotspot discovery plugins (Android & Windows) to remove manual `BB1:O:`/`BB1:A:` token exchange.
  - Online internet multiplayer signaling + STUN/TURN infrastructure.
  - Host migration, BATTLEWORLD island, 100 Kittus & AI, weapons, opening cinematic, IndexedDB match history.
- **Known Limitations:**
  - **Android Hotspot Client Isolation & mDNS:** Some Android OEM hotspots isolate connected clients; real-device testing is required.
  - **No Git Remote Configured:** Local commits only; pushing is blocked until a remote URL is added.
  - **Large Asset Targets (10–20 GB):** Cannot be assumed reliable in Android PWA Cache Storage.
