# Decisions and Limitations — BLAST BABLU!

## Current Implementation Status
- **Implemented & Unit-Tested:**
  - Phase 01 cross-platform foundation (`PlatformDetector`, `InputManager`, `DesktopInputAdapter`, `PlayerController`, `ArenaEngine`, `HostAuthorityValidator`).
  - Phase 02 versioned network protocol (`NetworkProtocol.ts`) and offline signaling codec (`OfflineSignalingCodec.ts`).
  - Preserved Character Factory / Lab (`src/game/characters/`) and all ARBHIT V1/V2/V3 Blender files.
- **Implemented (Needs Physical Device Verification):**
  - `BATTLEGLYPH` mobile touch-control prototype.
  - `WebRTCOfflineTransport` (`iceServers: []`, dual DataChannels `bb-reliable` / `bb-state`).
  - `MultiplayerSessionManager`, `MultiplayerLobbyScreen`, `NetDiagnosticsPanel`, and remote player interpolation in `ArenaEngine`.
  - PWA app-shell service worker (`blast-bablu-shell-v2`).
- **Planned / Not Yet Implemented:**
  - QR code camera scanner/generator UI layered over `OfflineSignalingCodec`.
  - Online internet multiplayer signaling + STUN/TURN infrastructure.
  - Host migration, BATTLEWORLD island, 100 Kittus & AI, weapons, opening cinematic, IndexedDB match history.
- **Known Limitations:**
  - **Android Hotspot Client Isolation & mDNS:** Some Android OEM hotspots isolate connected clients or mask local IPv4 host candidates with mDNS; real-device testing is required to confirm connectivity.
  - **Browser P2P Trust Model:** A browser-hosted peer is suitable for friend-group offline matches but is not equivalent to a dedicated secured game server.
  - **No Git Remote Configured:** Local commits only; pushing is blocked until a remote URL is added.
  - **Large Asset Targets (10–20 GB):** Cannot be assumed reliable in Android PWA Cache Storage.
