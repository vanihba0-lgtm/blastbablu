# Technical Architecture — BLAST BABLU!

## Stack
- **Application:** React + TypeScript
- **Build System:** Vite
- **3D Engine:** Three.js (`THREE.WebGLRenderer`)
- **Animation:** Three.js skeletal animation (prepared in `src/game/characters/`)
- **Offline App Shell:** PWA (`manifest.webmanifest`, Service Worker `blast-bablu-shell-v2` + Cache Storage)
- **Local Persistence:** IndexedDB (planned)
- **Multiplayer:** Transport-independent host-authoritative contracts supporting **both** online and offline local transports (implementations pending)
- **Deployment:** Vercel (static PWA delivery only; not a game server)

## Cross-Platform Architecture (Implemented & Unit-Tested)
- **Platform Detection (`src/game/platform/PlatformDetector.ts`):** Uses `(pointer: fine)`, `(pointer: coarse)`, `(hover: hover)`, and touch capability rather than screen width alone. Touchscreen laptops remain in desktop mode.
- **Shared Input Abstraction (`src/game/input/`):**
  - `InputTypes.ts` — Standardized `GameAction` set and normalized `InputFrameState`.
  - `InputManager.ts` — Action hub decoupled from DOM events.
  - `DesktopInputAdapter.ts` — Configurable WASD, Space, R, E, 1/2/Wheel, Escape, pointer lock, and focus-loss reset. Never mounts on mobile.
- **BATTLEGLYPH Mobile Control Prototype (`src/components/battleglyph/`):**
  - Adaptive hexagonal movement surface with directional energy feedback.
  - Non-conflicting right-thumb camera drag surface with `pointerId` isolation.
  - Segmented tactical action deck (`FIRE`, `AIM`, `JUMP`, `RLD`, `SWAP`, context-sensitive `USE`).
  - Handedness toggle, control scale slider, look sensitivity slider, and portrait rotation prompt.
- **Shared Simulation & Arena (`src/game/core/`):**
  - `PlayerController.ts` — Pure frame-rate-independent camera-relative movement, jump/gravity, boundary clamping, weapon switching, shooting, and reloading.
  - `ArenaEngine.ts` — Clean Three.js foundation arena with temporary placeholder avatar (no Blender character assets modified).
- **Character Lab (Preserved):** Accessible via Pause Menu → `Open Dev Character Lab`.
