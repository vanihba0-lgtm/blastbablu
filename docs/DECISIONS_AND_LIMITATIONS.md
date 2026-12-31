# Decisions and Limitations — BLAST BABLU!

## Current Implementation Status
- **Implemented & Unit-Tested:**
  - Platform detection (`PlatformDetector.ts`) distinguishing desktop, mobile, and hybrid touchscreen laptops.
  - Action-based input abstraction (`InputManager.ts`, `InputTypes.ts`, `DesktopInputAdapter.ts`).
  - Shared `PlayerController.ts` simulation (movement, jump/gravity, camera-relative direction, weapon swap, shoot, reload).
  - Transport-independent multiplayer contracts & `HostAuthorityValidator`.
  - Preserved Character Factory / Lab (`src/game/characters/`) and all ARBHIT V1/V2/V3 Blender files.
- **Implemented (Needs Physical Device Verification):**
  - `BATTLEGLYPH` mobile touch-control prototype (`BattleGlyphOverlay.tsx`). Browser emulation is not a substitute for real Android phone testing.
  - Updated PWA app-shell service worker (`blast-bablu-shell-v2`, excluding `/blender/` reference archives from caching).
- **Planned / Not Yet Implemented:**
  - Real offline local WebRTC signaling/transport (2→3→5→10 Android devices).
  - Real online internet multiplayer signaling/STUN/TURN infrastructure.
  - BATTLEWORLD island, 100 Kittus & AI, weapons, opening cinematic, IndexedDB match history.
- **Known Limitations / Pre-Existing Issues:**
  - `tsc -b` in `npm run build` previously reported `TS18003: No inputs were found` in `tsconfig.app.json` / `tsconfig.node.json` on Windows.
  - No Git remote is currently configured for this repository.
  - Large asset targets (10–20 GB) cannot be assumed reliable in Android PWA Cache Storage; modular packs with quota warnings are required.
