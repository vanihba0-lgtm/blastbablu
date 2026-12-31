# Deployment Guide — BLAST BABLU! Multiplayer (Vercel Hobby + Local Dev)

## 1. Architecture Overview
- **Local Development:** Standalone Node.js RFC 6455 WebSocket server (`server/signalingServer.mjs`) via `npm run signal-server` on `ws://localhost:8787`.
- **Vercel Hobby Production:** Fluid Compute WebSocket endpoint (`api/ws.mjs`), health endpoint (`api/health.mjs`), and ICE config endpoint (`api/ice-config.mjs`) backed by **Upstash Redis REST** (`server/stateStore.mjs`) so room state, matchmaking, rate limits, and cross-instance WebRTC signal inboxes never rely on process-local memory.
- **Offline LAN:** Completely independent of Vercel (native Android Capacitor / Windows Tauri 2 UDP broadcast on port `47777` + TCP framing on port `47778`).

## 2. Vercel Hobby Five-Minute Lifetime & Reconnection
- On Vercel Hobby with Fluid Compute, WebSocket functions have a **300-second (5-minute) maximum duration** (cannot be raised on Hobby).
- When a socket reaches 300s, Vercel closes the WebSocket and the next connection may land on a **different** function instance.
- `WebRTCOnlineTransport.ts` handles this safely by:
  1. Reconnecting automatically with exponential backoff + jitter (up to 6 retries).
  2. Sending `resumeRoomId` inside `REGISTER` so Redis restores the player's room membership seamlessly.
  3. Keeping already-established **peer-to-peer WebRTC DataChannels open** during the brief signalling rotation.
  4. Draining any queued cross-instance signalling messages from `bb:inbox:<playerId>`.

## 3. Vercel Hobby Deployment Steps
1. Import `https://github.com/vanihba0-lgtm/blastbablu.git` (`main` branch) into Vercel.
2. Confirm **Fluid Compute** is enabled (default for new projects; also set `"fluid": true` in `vercel.json`).
3. Add **Upstash Redis** from Vercel Marketplace (free tier available):
   - Dashboard → Storage / Marketplace → **Upstash Redis** → Connect to the project.
   - This automatically sets `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
4. Add environment variables (Project Settings → Environment Variables):
   - `VITE_SIGNALING_URL` = `wss://<your-project>.vercel.app/api/ws` (optional — production builds also auto-default to `wss://<current-host>/api/ws`).
   - `STUN_URLS` = `stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302`
   - `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` (optional, server-side only — required for reliable mobile carrier NAT traversal).
   - `ALLOWED_ORIGINS` = `https://<your-project>.vercel.app`
5. Deploy and verify endpoints:
   - `GET https://<your-project>.vercel.app/api/health` → expect `200` with `distributedStateConfigured: true` and `store: "upstash-redis-rest"`.
   - `GET https://<your-project>.vercel.app/api/ice-config` → expect validated STUN/TURN entries.

## 4. Remaining Infrastructure Costs (Honest Summary)
| Component | Cost / Tier | Notes |
|---|---|---|
| Vercel Hobby (Frontend + Fluid Compute WebSockets) | **\$0 / month** | Hobby plan limits apply (300s max WS duration, single region, non-commercial limits). |
| Upstash Redis (via Vercel Marketplace) | **\$0 free tier** | Sufficient for small friend-group lobbies/signalling; higher command volume bills per usage. |
| TURN Relay (for strict mobile NATs) | **Optional paid / free-tier external** | Not provided by Vercel. Required when direct STUN/P2P fails across carrier NATs. |
| Android/Windows Native Builds | **\$0 (local toolchains)** | Needs JDK + Android SDK for APK; Rust + Cargo + VS Build Tools for Windows EXE. |

## 5. Native Builds (Unchanged / Independent of Vercel)
- **Android APK:** Copy `android-plugin/BlastBabluLanPlugin.kt`, register in `MainActivity`, add minimal network/multicast permissions, run `./gradlew assembleDebug`.
- **Windows EXE:** Add `src-tauri/Cargo.toml`, allow UDP `47777` & TCP `47778` in Windows Firewall, run `npx tauri build`.
