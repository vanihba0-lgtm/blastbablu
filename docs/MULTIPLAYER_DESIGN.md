# Multiplayer Design — BLAST BABLU!

## Zero-Manual-Code Architecture
Players **never** type, copy, paste, or scan room codes, connection codes, IP addresses, port numbers, SDP tokens, or QR codes.

```text
MultiplayerLobbyScreen / GameArenaScreen
                │
     MultiplayerSessionManager (Protocol v2 + HostAuthorityValidator)
                │
        TransportManager
        ├── WebRTCOnlineTransport  → server/signalingServer.mjs (WebSocket matchmaking + auto SDP/ICE relay + STUN/TURN)
        └── OfflineLanTransport    → NativeLanTransportAdapter (Android Capacitor / Windows Tauri 2 UDP broadcast)
```

## Shared Topology (Host-Authoritative Star)
- **Match Limits:** Minimum `2` players, maximum `10` players.
- **No Fake Players:** Only real connected peers appear in lobbies and the arena.
- **Dual WebRTC DataChannels (Online):**
  - `bb-reliable` (ordered, reliable): join, ready toggle, character select, match start/end, kill confirmations, heartbeats/RTT.
  - `bb-state` (unordered, `maxRetransmits: 0`): 20 Hz movement transforms with stale-sequence drop guard.
- **No Host Migration Yet:** If the host disconnects, remaining peers receive `HOST_DISCONNECTED` and return cleanly.

## Status Breakdown
| Component | Status | Notes |
|---|---|---|
| Protocol v2 (`NetworkProtocol.ts`) | **Implemented & Unit-Tested** | Adds `READY_TOGGLE`, `MATCH_ENDED`, `PLAYER_ACTION`, `RECONNECT_REQUEST`, `ERROR`. |
| Unified Transport Layer (`TransportManager.ts`) | **Implemented & Unit-Tested** | Decouples session/game logic from online vs offline LAN transport. |
| Online Signalling & Matchmaking Server (`server/signalingServer.mjs`) | **Implemented & Integration-Tested (Localhost)** | Zero-dependency Node RFC 6455 WebSocket server with `/health`, `/ice-config`, `FIND_MATCH`, `CREATE_ROOM`, `JOIN_ROOM`, `SIGNAL` relay, rate limiting, and heartbeat cleanup. |
| Online WebRTC Transport (`WebRTCOnlineTransport.ts`) | **Implemented (Pending Deployed Server/TURN)** | Automatic offer/answer/ICE trickling; STUN/TURN configured strictly via `.env.example` env vars (no hardcoded secrets). |
| Offline LAN Transport (`OfflineLanTransport.ts`) | **Implemented & Unit-Tested (Mock Native)** | Deduplicates & expires rooms; honestly reports unavailable in pure browser sandbox. |
| Windows Tauri 2 LAN Module (`src-tauri/src/lan_transport.rs`) | **Scaffolded (Uncompiled)** | `cargo`/`rustc` are missing on this dev machine. |
| Android Capacitor LAN Plugin (`android-plugin/BlastBabluLanPlugin.kt`) | **Scaffolded (Uncompiled)** | JDK/`gradle`/Android SDK are missing on this dev machine. |
| Zero-Code Lobby UI (`MultiplayerLobbyScreen.tsx`) | **Implemented** | Replaces all manual SDP/token textareas with automatic discovery, Quick Match, Create Room, Ready toggle, and Start Match. |
| Legacy `OfflineSignalingCodec.ts` / `WebRTCOfflineTransport.ts` | **Isolated / Deprecated** | No longer wired into the lobby or session manager. |

## Environment Variables (`.env.example`)
- `VITE_SIGNALING_URL`: Client WebSocket URL (default `ws://<host>:8787`).
- `PORT`: Signalling server port (default `8787`).
- `STUN_URLS`: Comma-separated STUN URLs.
- `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`: Optional TURN relay credentials (never hardcoded).
- `ALLOWED_ORIGINS`: CORS/Origin allowlist.

## Known Limitations & External Dependencies
- **Pure browser offline LAN:** Browsers cannot open raw UDP broadcast or TCP listening sockets; automatic offline hotspot discovery requires the installed Android APK or Windows app.
- **Public internet play:** Requires deploying `server/signalingServer.mjs` to a public host with TLS (`wss://`) and configuring a TURN server for strict carrier NATs.
- **Native builds:** Compiling `BlastBabluLanPlugin.kt` (Android APK) and `lan_transport.rs` (Tauri Windows EXE) requires installing Android SDK/JDK and Rust/Cargo respectively.
- **Real-device validation:** Physical Android↔Android, Android↔Windows, and Windows↔Windows hotspot/internet tests have not yet been executed.
