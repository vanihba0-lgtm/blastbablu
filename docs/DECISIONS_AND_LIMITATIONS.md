# Decisions and Limitations — BLAST BABLU!

## Current Status
- **Phase 00 (Foundation):** Vite + React + TypeScript + Three.js + PWA shell initialized.
- **Phase 01 (Character Factory & Lab):** Procedural humanoid rig, skinning, shared animation clips, and developer Character Lab implemented.
- **Phase 02 (Arbhit):** Directory `public/assets/characters/arbhit/references/` created. Reference artwork is **not yet present** in the workspace, so Arbhit's final facial likeness is held pending reference files.
- **Git Remote:** Local repository initialized on `main`; no remote URL configured yet.

## Architectural Risks to Monitor
1. **Offline WebRTC Signaling on Android Hotspot:** Must be verified on real Android devices in Phase 03 without internet access.
2. **PWA Storage Limits:** 10–20 GB asset targets may exceed browser PWA quotas on Android; modular packs and quota checks are mandatory.
