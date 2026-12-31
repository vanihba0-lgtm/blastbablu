# Multiplayer Design — BLAST BABLU!

## Topology (Host-Authoritative Star)
```text
             CLIENT B
                |
CLIENT C ---- HOST (Authoritative) ---- CLIENT D
                |
             CLIENT E
```
- **Match Limits:** Minimum `2` players, maximum `10` players.
- **No Fake Players:** Only real connected peers appear in the lobby and Foundation Arena.
- **No Host Migration Yet:** If the host disconnects, clients enter `host_disconnected`.

## Offline Local Hotspot Workflow (Implemented in Code; Pending Real-Device Test)
1. One player enables their Android Wi-Fi hotspot (no mobile data/internet required).
2. Other devices connect to that hotspot.
3. Host selects `PLAY MULTIPLAYER → OFFLINE LOCAL → HOST OFFLINE MATCH` and generates a `BB1:O:` offer token (`WebRTCOfflineTransport`, `iceServers: []`).
4. Joining player selects `JOIN OFFLINE MATCH`, pastes `BB1:O:`, generates `BB1:A:` answer token, and returns it to the host.
5. Host accepts `BB1:A:`; both peers open two WebRTC DataChannels:
   - `bb-reliable` (ordered, reliable): join, room state, character select, match start, kill confirmations, heartbeats/RTT.
   - `bb-state` (unordered, `maxRetransmits: 0`): 20 Hz player movement transforms.

## Status Breakdown
| Component | Status | Notes |
|---|---|---|
| Versioned Protocol & Validator (`NetworkProtocol.ts`) | **Implemented & Unit-Tested** | Enforces protocol v1, max 16 KB, coordinate bounds, JSON validity. |
| Offline SDP Codec (`OfflineSignalingCodec.ts`) | **Implemented & Unit-Tested** | Non-trickle `BB1:O:` / `BB1:A:` base64url tokens (zero cloud servers). |
| Real WebRTC Offline Transport (`WebRTCOfflineTransport.ts`) | **Implemented (Not Yet Physical-Device Verified)** | Needs real Android hotspot test to confirm client isolation & ICE gathering. |
| Session Manager (`MultiplayerSessionManager.ts`) | **Implemented** | Heartbeat (2s / 7s timeout), RTT, 20 Hz snapshots, host disconnect handling. |
| Lobby UI & Dev Net Diagnostics | **Implemented** | `MultiplayerLobbyScreen.tsx` + `NetDiagnosticsPanel.tsx`. |
| Remote Player Rendering & Interpolation | **Implemented** | `ArenaEngine.syncRemotePlayers()`. |
| Online Internet Multiplayer (Signaling + STUN/TURN) | **Planned / Marked Coming Soon** | Static hosting (Vercel) cannot act as a real-time signaling/TURN server. |
| QR Camera Scanner for Tokens | **Planned** | Copy/paste works today; QR rendering/scanning can layer on `OfflineSignalingCodec`. |

## Real-Device Validation Plan (Pending)
- **Test A:** 2 Android phones on one hotspot, mobile data OFF.
- **Test B:** 3 devices (2 Android + 1 Windows laptop).
- **Test C:** Hotspot disable/re-enable interruption test.
- **Test D:** Host browser close → verify clients show `host_disconnected`.
- **Test E:** Windows laptop keyboard/mouse play with zero mobile overlays.
