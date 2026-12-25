# Multiplayer Design — BLAST BABLU!

## Rules
- Minimum players: `2` | Maximum players: `10`
- Strictly offline local-network play (one Android phone hosts a Wi-Fi hotspot; others join without mobile data or internet).
- Authoritative host model: Host owns match state, Kittu spawning/AI/health/death, kill attribution, and final scoreboard.
- No Firebase, Supabase, Photon, PlayFab, or cloud matchmaking servers.

## Transport & Offline Signaling (Phase 03 Gate)
- **Transport:** WebRTC DataChannels.
- **Signaling:** Offline local signaling (QR-based SDP offer/answer + local ICE candidate exchange).
- **Validation Gate:** Must prove 2 → 3 → 5 → 10 Android phones connecting and syncing movement with mobile data disabled before full world/lobby production.
