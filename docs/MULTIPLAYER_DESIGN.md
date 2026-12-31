# Multiplayer Design — BLAST BABLU!

## Core Rules
- **Match Size:** Minimum `2` players, maximum `10` players.
- **Cross-Platform Matches:** Mobile (BATTLEGLYPH touch) and laptop (keyboard/mouse) players share the exact same simulation rules and room state.
- **Authoritative Host Model:** Host validates player registration, unique character reservations, Kittu spawning/health (1 HP), kill attribution (no duplicate credits), scoreboards, and ties.

## Status Breakdown
| Layer | Status | Notes |
|---|---|---|
| Transport-independent interfaces (`src/game/multiplayer/MultiplayerTypes.ts`) | **Implemented** | Shared contract for `'online'` and `'offline_local'` transports. |
| Host-authoritative validator (`src/game/multiplayer/HostAuthorityContract.ts`) | **Implemented & Unit-Tested** | Enforces 2–10 limits, unique character slots, 1-kill-per-Kittu, tie handling. |
| Offline local transport (WebRTC + local signaling) | **Planned / Not Yet Implemented** | Must account for Android hotspot client isolation and QR/local SDP exchange. |
| Online internet transport (Signaling + STUN/TURN) | **Planned / Not Yet Implemented** | Vercel static hosting does not provide real-time signaling or TURN relays. |
