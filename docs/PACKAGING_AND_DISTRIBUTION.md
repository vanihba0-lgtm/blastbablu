# Packaging & Distribution — BLAST BABLU!

## Three Delivery Targets, One Shared Core
All three targets run the exact same React + TypeScript + Three.js game core (`src/game/core/`, `src/game/input/`, `src/game/multiplayer/`).

| Platform | Packaging Technology | Config File | Current Status |
|---|---|---|---|
| **Android APK** | **Capacitor** (native Android WebView) | `capacitor.config.json` | Config ready · **APK build pending** (JDK 17+ and Android SDK missing on current machine) |
| **Windows Installer** | **Tauri 2** (lightweight WebView2 + Rust) | `src-tauri/tauri.conf.json` | Config ready · **Installer build pending** (Rust/`cargo` missing on current machine) |
| **Browser Game** | **Vite + React + Three.js PWA** | `vite.config.ts`, `public/sw.js` | **Available & Built** at `/play` (with official portal at `/`) |

## Why Capacitor & Tauri 2?
- **Capacitor (Android):** Minimal disruption — packages `dist/` unchanged with offline bundled assets, landscape lock, Android back-button lifecycle, and a clear plugin path for native UDP/mDNS hotspot discovery.
- **Tauri 2 (Windows):** Much smaller installer/memory footprint than Electron, uses Windows WebView2 natively, and gives direct Rust UDP/TCP socket access for local LAN multiplayer without cloud servers.

## Artifact Hosting Strategy
- Vercel serves the **official distribution portal (`/`)** and **instant browser game (`/play`)**.
- Large native installers (`BLAST-BABLU-Android.apk`, `BLAST-BABLU-Windows-Setup.exe`) should be published to **GitHub Releases** (never committed into Git history).
- Release metadata lives in one source of truth: `src/game/distribution/ReleaseMetadata.ts`. Platforms without verified artifacts honestly display `COMING SOON`.

## Required Toolchains to Build Native Artifacts Locally
- **Android Debug/Release APK:** Install JDK 17+ (`JAVA_HOME`), Android Studio / Android SDK (`ANDROID_HOME`), then run `npm install @capacitor/core @capacitor/cli @capacitor/android`, `npx cap add android`, `npm run build`, `npx cap sync android`, and build inside Android Studio / Gradle. Never commit `.jks` / keystore signing files.
- **Windows Installer:** Install Rust (`rustup` / `cargo`) + MSVC C++ Build Tools, then run `npm install -D @tauri-apps/cli`, `npx tauri build`.

## Planned Android Permissions (Least Privilege)
- `INTERNET` / `ACCESS_NETWORK_STATE` / `ACCESS_WIFI_STATE` / `CHANGE_WIFI_MULTICAST_STATE` (only when native local LAN discovery is wired).
- No unnecessary camera, microphone, location, or external storage permissions requested by default.
