# Technical Architecture — BLAST BABLU!

## Stack
- **Application:** React + TypeScript
- **Build System:** Vite
- **3D Engine:** Three.js (`THREE.WebGLRenderer` for broad Android compatibility)
- **Animation:** Three.js skeletal animation (`THREE.Bone`, `THREE.Skeleton`, `THREE.SkinnedMesh`, `THREE.AnimationMixer`, `THREE.AnimationClip`)
- **Offline App Shell:** PWA (`manifest.webmanifest`, Service Worker + Cache Storage)
- **Local Persistence:** IndexedDB
- **Multiplayer (POC Target):** WebRTC DataChannels over local Wi-Fi hotspot with offline QR/local signaling (no internet/cloud signaling)
- **Deployment:** Vercel (initial web/PWA delivery only; not a game server)

## Module Layout (`src/`)
- `src/app/` — App shell and routing/mode switching
- `src/components/` — Reusable UI components
- `src/screens/` — Title, Lobby, Character Selection, Match, Scoreboard, and developer-only Character Lab
- `src/game/core/` — Engine lifecycle, game loop, config
- `src/game/rendering/` — WebGLRenderer setup, lighting, shadows, quality presets
- `src/game/camera/` — Third-person follow/aim camera and preview orbit camera
- `src/game/physics/` — Collision and movement
- `src/game/characters/` — Procedural Character Factory (`definitions/`, `rig/`, `geometry/`, `materials/`, `animation/`, `factory/`, `selection/`)
- `src/game/world/` — Island vertical slice and modular expansion (`island/`, `buildings/`, `vegetation/`, `props/`, `crash-site/`)
- `src/game/enemies/` — Kittu model, AI, spawning
- `src/game/combat/` & `src/game/weapons/` — Combat and configurable weapon framework
- `src/game/multiplayer/` — Room, offline signaling, WebRTC networking, host authority, state sync
- `src/game/cinematic/` — In-engine 90–120s opening cinematic & audio timeline
- `src/game/audio/`, `src/game/storage/`, `src/game/pwa/`, `src/game/performance/`
