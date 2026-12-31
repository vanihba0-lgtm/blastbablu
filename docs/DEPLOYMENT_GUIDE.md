# Deployment Guide — BLAST BABLU! Multiplayer

## 1. Online Signalling & Matchmaking Server
The signalling server is zero-dependency Node.js (`server/signalingServer.mjs`):

```bash
npm run signal-server
```

### Required Environment Variables (`.env.example`)
Never commit a real `.env` file or hardcode credentials.

| Variable | Purpose | Example |
|---|---|---|
| `VITE_SIGNALING_URL` | Frontend WebSocket URL (build-time) | `wss://signal.yourdomain.example` |
| `PORT` | Signalling server listening port | `8787` |
| `STUN_URLS` | Comma-separated STUN URLs | `stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302` |
| `TURN_URL` | Optional TURN relay URL for strict NATs | `turn:turn.yourdomain.example:3478` |
| `TURN_USERNAME` | Optional TURN username (server-side only) | `<your-turn-user>` |
| `TURN_CREDENTIAL` | Optional TURN credential (server-side only) | `<your-turn-password>` |
| `ALLOWED_ORIGINS` | Allowed browser origins | `https://your-app.vercel.app` |

### Hosting Requirements
- Deploy `server/signalingServer.mjs` on a Node.js host with **WebSocket + TLS (`wss://`)** support (e.g., Render, Fly.io, Railway, or a VPS with Nginx/Caddy).
- Verify health endpoint: `GET /health` returns `{ ok: true, connectedClients, activeRooms, hasTurn }`.
- Verify ICE config endpoint: `GET /ice-config` returns the active STUN/TURN configuration (server-side validated).
- **TURN Relay:** For reliable Android ↔ Android and mobile-data connectivity across symmetric NATs, configure a reachable TURN service (e.g. coturn or a managed TURN provider).

## 2. Frontend Build (Vercel / Static Host)
Set `VITE_SIGNALING_URL=wss://<your-signaling-host>` in your hosting environment variables, then run:

```bash
npm run build
```

## 3. Native Android APK (Requires JDK + Android SDK)
1. Install JDK 17+, Android SDK, and `gradle`.
2. Initialize/sync Capacitor Android project:
   ```bash
   npx cap add android
   npx cap sync android
   ```
3. Copy `android-plugin/BlastBabluLanPlugin.kt` into `android/app/src/main/java/com/blastbablu/game/lan/`.
4. Register `registerPlugin(BlastBabluLanPlugin::class.java)` in `MainActivity`.
5. Add minimal permissions to `AndroidManifest.xml`:
   - `android.permission.INTERNET`
   - `android.permission.ACCESS_NETWORK_STATE`
   - `android.permission.ACCESS_WIFI_STATE`
   - `android.permission.CHANGE_WIFI_MULTICAST_STATE`
6. Build APK via `./gradlew assembleDebug` (or signed release build).

## 4. Native Windows Installer (Requires Rust + Cargo)
1. Install Rust (`rustup`), Cargo, and Microsoft Visual Studio C++ Build Tools.
2. Add `src-tauri/Cargo.toml` for Tauri 2 (using `serde`, `serde_json`, `tauri`).
3. `src-tauri/src/main.rs` and `src-tauri/src/lan_transport.rs` register the native UDP discovery + TCP transport commands.
4. Ensure Windows Firewall allows inbound **UDP 47777** and **TCP 47778** on Private networks.
5. Run `npx tauri build`.

## 5. Verification Checklist
- [x] Zero-code lobby UI (no room codes, IPs, SDPs, or QR codes).
- [x] Protocol v2 + unified `TransportManager`.
- [x] Localhost Node WebSocket signalling & matchmaking integration tests.
- [x] Match capacity (2–10), duplicate-join guard, rate limiting, cancel matchmaking, countdown.
- [ ] Deploy `server/signalingServer.mjs` publicly behind `wss://`.
- [ ] Configure production TURN relay credentials.
- [ ] Compile Android APK (needs JDK + Android SDK).
- [ ] Compile Windows Tauri 2 installer (needs Rust + Cargo).
- [ ] Physical-device hotspot tests (Android↔Android, Android↔Windows, Windows↔Windows).
- [ ] Physical-device internet tests across different carrier/Wi-Fi networks.
