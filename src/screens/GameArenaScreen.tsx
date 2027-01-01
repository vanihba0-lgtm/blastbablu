import { useEffect, useMemo, useRef, useState } from 'react';
import { ArenaEngine, type ArenaHudSnapshot, type GraphicsQuality } from '../game/core/ArenaEngine';
import { DesktopInputAdapter } from '../game/input/DesktopInputAdapter';
import { InputManager } from '../game/input/InputManager';
import { DEFAULT_INPUT_SENSITIVITY } from '../game/input/InputTypes';
import { detectCurrentPlatform, type PlatformProfile } from '../game/platform/PlatformDetector';
import { BattleGlyphOverlay } from '../components/battleglyph/BattleGlyphOverlay';
import { NetDiagnosticsPanel } from '../components/multiplayer/NetDiagnosticsPanel';
import { type MultiplayerSessionManager } from '../game/multiplayer/MultiplayerSessionManager';
import { type PlayerTransformPayload } from '../game/multiplayer/NetworkProtocol';
import './GameArenaScreen.css';

export interface GameArenaScreenProps {
  session?: MultiplayerSessionManager;
  localCharacterId?: string;
  remoteTransforms?: PlayerTransformPayload[];
  onBackToLobby?: () => void;
  onOpenCharacterLab?: () => void;
}

export function GameArenaScreen({
  session,
  localCharacterId = 'PLAYER_001',
  remoteTransforms,
  onBackToLobby,
  onOpenCharacterLab,
}: GameArenaScreenProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ArenaEngine | null>(null);
  const desktopAdapterRef = useRef<DesktopInputAdapter | null>(null);

  const inputManager = useMemo(() => new InputManager(), []);

  const [platform, setPlatform] = useState<PlatformProfile>(() => detectCurrentPlatform());
  const [paused, setPaused] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [handedness, setHandedness] = useState<'right' | 'left'>('right');
  const [controlScale, setControlScale] = useState(1.0);
  const [touchSens, setTouchSens] = useState(DEFAULT_INPUT_SENSITIVITY.touchLookSensitivity);
  const [quality, setQuality] = useState<GraphicsQuality>('high');
  const [districtBanner, setDistrictBanner] = useState<string | null>(null);
  const lastDistrictRef = useRef<string>('');

  const [hud, setHud] = useState<ArenaHudSnapshot>({
    ammo: 12,
    maxAmmo: 12,
    reloading: false,
    aiming: false,
    sprinting: false,
    weaponSlot: 0,
    grounded: true,
    x: 0,
    z: 32,
    districtName: 'MVSR ENGINEERING COLLEGE',
    nearInteractable: false,
    remotePlayerCount: 0,
    localCharacterModel: 'capsule',
  });

  // Track viewport resize & orientation changes cleanly
  useEffect(() => {
    const updatePlatform = () => setPlatform(detectCurrentPlatform());
    window.addEventListener('resize', updatePlatform);
    window.addEventListener('orientationchange', updatePlatform);
    return () => {
      window.removeEventListener('resize', updatePlatform);
      window.removeEventListener('orientationchange', updatePlatform);
    };
  }, []);

  // Initialize Three.js ArenaEngine once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new ArenaEngine({
      container: el,
      inputManager,
      localCharacterId,
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
        if (snapshot.districtName && snapshot.districtName !== lastDistrictRef.current) {
          lastDistrictRef.current = snapshot.districtName;
          setDistrictBanner(snapshot.districtName);
        }
      },
      onLocalTransform: (t) => session?.submitLocalTransform(t),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [inputManager, localCharacterId, session]);

  useEffect(() => {
    if (remoteTransforms) {
      engineRef.current?.syncRemotePlayers(remoteTransforms);
    }
  }, [remoteTransforms]);

  // Attach DesktopInputAdapter ONLY in desktop mode (never leaks onto mobile)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || platform.primaryInputMode !== 'desktop') {
      desktopAdapterRef.current?.detach();
      desktopAdapterRef.current = null;
      return;
    }

    const adapter = new DesktopInputAdapter({
      targetElement: engine.getCanvas(),
      inputManager,
      onPointerLockChange: setPointerLocked,
      onPauseRequested: () => setPaused(true),
    });
    adapter.attach();
    desktopAdapterRef.current = adapter;

    return () => {
      adapter.detach();
      desktopAdapterRef.current = null;
    };
  }, [platform.primaryInputMode, inputManager]);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
    if (paused) {
      inputManager.resetAll();
    }
  }, [paused, inputManager]);

  useEffect(() => {
    if (!districtBanner) return;
    const t = window.setTimeout(() => setDistrictBanner(null), 3200);
    return () => window.clearTimeout(t);
  }, [districtBanner]);

  const handleQualityChange = (q: GraphicsQuality) => {
    setQuality(q);
    engineRef.current?.setQuality(q);
  };

  const isMobile = platform.primaryInputMode === 'mobile';
  const showRotatePrompt = isMobile && platform.orientation === 'portrait';

  return (
    <div className="arena-shell">
      <div className="arena-viewport" ref={mountRef} />

      {/* Smooth District Entry Banner */}
      {!paused && !showRotatePrompt && districtBanner && (
        <div className="arena-district-banner" key={districtBanner} aria-live="polite">
          <span className="arena-district-kicker">ENTERING REGION</span>
          <span className="arena-district-name">{districtBanner}</span>
        </div>
      )}

      {/* Minimal shared tactical crosshair */}
      {!paused && !showRotatePrompt && (
        <div className={`arena-crosshair ${hud.aiming ? 'aiming' : ''}`} aria-hidden="true">
          <span />
        </div>
      )}

      {/* Compact Top-Left Game Identity & Status */}
      <div className="arena-hud-top">
        <div className="arena-title-chip">
          <span className="arena-logo">BLAST BABLU!</span>
          <span className="arena-phase-tag">
            {hud.districtName}
            {session && session.getRole() !== 'none'
              ? ` · ${session.getRole().toUpperCase()} · ${hud.remotePlayerCount + 1}P`
              : ''}
          </span>
        </div>
        <div className="arena-ammo-chip">
          <span className="slot">W{hud.weaponSlot + 1}</span>
          <span className="ammo">
            {hud.reloading ? 'RELOAD...' : `${hud.ammo} / ${hud.maxAmmo}`}
          </span>
        </div>
      </div>

      {/* Desktop-ONLY subtle keybind hint & pointer lock prompt (ZERO mobile overlays) */}
      {!isMobile && !paused && !pointerLocked && (
        <div className="arena-desktop-hint">
          <strong>Click arena to capture mouse</strong>
          <span>WASD Move · Shift Sprint · Mouse Look · LMB Shoot · RMB Aim · Space Jump · R Reload · Wheel/1-2 Swap · Esc Pause</span>
        </div>
      )}

      {/* Mobile-ONLY BATTLEGLYPH touch controls */}
      {isMobile && !paused && !showRotatePrompt && (
        <BattleGlyphOverlay
          inputManager={inputManager}
          handedness={handedness}
          controlScale={controlScale}
          lookSensitivity={touchSens}
          contextInteractAvailable={hud.nearInteractable}
          lowAmmoWarning={hud.ammo <= 3}
          onPauseRequested={() => setPaused(true)}
        />
      )}

      {/* Graceful Landscape Rotation Prompt for Mobile Portrait */}
      {showRotatePrompt && (
        <div className="arena-rotate-prompt">
          <div className="arena-rotate-card">
            <div className="arena-rotate-icon">⟳</div>
            <h2>Rotate to Landscape</h2>
            <p>BLAST BABLU! is designed for horizontal mobile play with BATTLEGLYPH controls.</p>
          </div>
        </div>
      )}

      {/* Pause & Settings Overlay */}
      {paused && (
        <div className="arena-pause-backdrop">
          <div className="arena-pause-card">
            <h2>PAUSED</h2>
            <p className="arena-pause-sub">
              Input Mode: <strong>{isMobile ? 'Mobile Touch (BATTLEGLYPH)' : 'Desktop (Keyboard + Mouse)'}</strong>
              {platform.isHybridTouchLaptop ? ' · Hybrid touch laptop detected' : ''}
            </p>

            <div className="arena-quality-row" role="group" aria-label="Graphics quality">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`arena-quality-btn ${quality === q ? 'active' : ''}`}
                  onClick={() => handleQualityChange(q)}
                >
                  {q.toUpperCase()}
                </button>
              ))}
            </div>

            {isMobile && (
              <div className="arena-mobile-settings">
                <label>
                  Handedness:
                  <select
                    value={handedness}
                    onChange={(e) => setHandedness(e.target.value as 'right' | 'left')}
                  >
                    <option value="right">Right-handed</option>
                    <option value="left">Left-handed</option>
                  </select>
                </label>
                <label>
                  Control Size: {controlScale.toFixed(2)}x
                  <input
                    type="range"
                    min="0.8"
                    max="1.25"
                    step="0.05"
                    value={controlScale}
                    onChange={(e) => setControlScale(parseFloat(e.target.value))}
                  />
                </label>
                <label>
                  Look Sensitivity
                  <input
                    type="range"
                    min="0.002"
                    max="0.009"
                    step="0.0005"
                    value={touchSens}
                    onChange={(e) => setTouchSens(parseFloat(e.target.value))}
                  />
                </label>
              </div>
            )}

            <div className="arena-pause-actions">
              <button
                type="button"
                className="arena-btn primary"
                onClick={() => {
                  setPaused(false);
                  if (!isMobile) {
                    desktopAdapterRef.current?.requestPointerLock();
                  }
                }}
              >
                Resume
              </button>
              <button
                type="button"
                className="arena-btn"
                onClick={() => {
                  engineRef.current?.resetPlayer();
                  setPaused(false);
                }}
              >
                Reset Position
              </button>
              {onBackToLobby && (
                <button
                  type="button"
                  className="arena-btn"
                  onClick={onBackToLobby}
                >
                  Multiplayer Lobby
                </button>
              )}
              {onOpenCharacterLab && (
                <button
                  type="button"
                  className="arena-btn ghost"
                  onClick={onOpenCharacterLab}
                >
                  Open Dev Character Lab
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {session && <NetDiagnosticsPanel session={session} />}
    </div>
  );
}
