import { useEffect, useState } from 'react';
import { CinematicIntro } from '../components/pregame/CinematicIntro';
import { IslandBackdrop } from '../components/pregame/IslandBackdrop';
import { ROSTER_SLOTS } from '../game/characters/definitions/CharacterRegistry';
import {
  GAME_VERSION,
  isDownloadReady,
  PLATFORM_RELEASES,
  type ReleasePlatformKey,
} from '../game/distribution/ReleaseMetadata';
import {
  type LobbyFlowState,
  type MultiplayerSessionManager,
} from '../game/multiplayer/MultiplayerSessionManager';
import {
  type RoomStateSnapshot,
  type RoomSummary,
} from '../game/multiplayer/MultiplayerTypes';
import { detectCurrentPlatform } from '../game/platform/PlatformDetector';
import {
  loadPreGamePreferences,
  type PreGamePreferences,
  savePreGamePreferences,
} from '../game/settings/PreGamePreferences';
import '../styles/pregame.css';

export type PreGameTab = 'menu' | 'browser' | 'characters' | 'controls' | 'settings' | 'downloads';

export interface PreGameLauncherProps {
  initialTab?: PreGameTab;
  session: MultiplayerSessionManager;
  room: RoomStateSnapshot | null;
  discoveredRooms: RoomSummary[];
  flowState: LobbyFlowState;
  errorMessage: string | null;
  onEnterMatch: () => void;
  onOpenCharacterLab: () => void;
  onTabChange?: (tab: PreGameTab) => void;
}

const FLOW_LABELS: Record<LobbyFlowState, string> = {
  idle: 'Ready',
  searching: 'Searching…',
  room_found: 'Room found',
  connecting: 'Connecting…',
  connected_lobby: 'Connected',
  synchronising: 'Synchronising…',
  reconnecting: 'Reconnecting…',
  match_starting: 'Match starting…',
  in_match: 'In match',
  match_ended: 'Match ended',
  host_disconnected: 'Host disconnected',
  room_full: 'Room full',
  connection_failed: 'Connection failed',
  error: 'Error',
};

const PLATFORM_ORDER: ReleasePlatformKey[] = ['android', 'windows', 'browser'];

const DESKTOP_BINDINGS: Array<{ action: string; key: string }> = [
  { action: 'Move', key: 'W A S D' },
  { action: 'Look / Aim Camera', key: 'Mouse' },
  { action: 'Fire', key: 'Left Click' },
  { action: 'Aim Down Sights', key: 'Right Click' },
  { action: 'Jump', key: 'Space' },
  { action: 'Reload', key: 'R' },
  { action: 'Switch Weapon', key: '1 / 2 or Scroll' },
  { action: 'Pause / Settings', key: 'Esc' },
];

export function PreGameLauncher({
  initialTab = 'menu',
  session,
  room,
  discoveredRooms,
  flowState,
  errorMessage,
  onEnterMatch,
  onOpenCharacterLab,
  onTabChange,
}: PreGameLauncherProps) {
  const [tab, setTab] = useState<PreGameTab>(initialTab);
  const [showIntro, setShowIntro] = useState(true);
  const [introDocking, setIntroDocking] = useState(false);
  const [prefs, setPrefs] = useState<PreGamePreferences>(() => loadPreGamePreferences());
  const [busy, setBusy] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);

  const platform = detectCurrentPlatform();
  const inputMode = platform.primaryInputMode;
  const effectiveNickname = prefs.nickname.trim() || 'Player';
  const diag = session.getDiagnostics();
  const serverStatus = diag.transport.serverStatus ?? 'offline';

  const switchTab = (next: PreGameTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  const updatePrefs = (patch: Partial<PreGamePreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreGamePreferences(next);
      return next;
    });
  };

  // Connect & fetch live real rooms whenever the player opens the Server Browser
  useEffect(() => {
    if (tab !== 'browser' || room) return;
    let cancelled = false;

    const load = async (initial: boolean) => {
      if (initial) setLoadingRooms(true);
      if (session.getMode() !== 'online' || serverStatus !== 'online') {
        await session.selectMode('online', effectiveNickname, prefs.selectedCharacterId, inputMode);
      } else {
        await session.refreshRooms();
      }
      if (!cancelled) setLoadingRooms(false);
    };

    void load(true);
    const interval = setInterval(() => {
      if (!cancelled && !room) {
        void session.refreshRooms();
      }
    }, 8000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
    // Intentionally scoped to tab/room changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, room]);

  const handleRefresh = async () => {
    setLoadingRooms(true);
    await session.selectMode('online', effectiveNickname, prefs.selectedCharacterId, inputMode);
    setLoadingRooms(false);
  };

  const handleCreateRoom = async () => {
    setBusy(true);
    await session.createRoom(effectiveNickname, prefs.selectedCharacterId, inputMode);
    setBusy(false);
  };

  const handleQuickMatch = async () => {
    setBusy(true);
    await session.quickMatch(effectiveNickname, prefs.selectedCharacterId, inputMode);
    setBusy(false);
  };

  const handleJoinRoom = async (target: RoomSummary) => {
    setJoiningRoomId(target.roomId);
    setBusy(true);
    await session.joinDiscoveredRoom(target, effectiveNickname, prefs.selectedCharacterId, inputMode);
    setBusy(false);
    setJoiningRoomId(null);
  };

  const handleLeaveRoom = async () => {
    await session.leave();
    await session.refreshRooms();
  };

  const connectedCount = room?.players.filter((p) => p.connected).length ?? 0;
  const activeTab = room ? 'browser' : tab;

  return (
    <div className="bb-shell">
      {showIntro && (
        <CinematicIntro
          enabledSound={prefs.introSound}
          reducedMotion={prefs.reducedMotion}
          targetSelector="[data-bb-home-logo]"
          onTransitionStart={() => setIntroDocking(true)}
          onComplete={() => {
            setShowIntro(false);
            setIntroDocking(false);
          }}
        />
      )}
      <IslandBackdrop
        reducedMotion={prefs.reducedMotion}
        ambientParticles={prefs.ambientParticles}
      />

      <div className="bb-stage">
        <header className="bb-topbar">
          <button type="button" className="bb-brand-btn" onClick={() => switchTab('menu')}>
            <span className="bb-brand-mark" />
            <span className="bb-brand-word">BLAST BABLU!</span>
            <span className="bb-ver">v{GAME_VERSION}</span>
          </button>

          <nav className="bb-nav" aria-label="Pre-game navigation">
            {(
              [
                ['menu', 'HOME'],
                ['browser', room ? 'LOBBY' : 'SERVERS'],
                ['characters', 'CHARACTERS'],
                ['controls', 'CONTROLS'],
                ['settings', 'SETTINGS'],
                ['downloads', 'DOWNLOADS'],
              ] as Array<[PreGameTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`bb-nav-btn ${activeTab === key ? 'active' : ''}`}
                onClick={() => switchTab(key)}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="bb-conn-pill" title="Live signalling server status">
            <span
              className={`bb-conn-dot ${
                serverStatus === 'online'
                  ? 'online'
                  : serverStatus === 'connecting'
                    ? 'connecting'
                    : serverStatus === 'error'
                      ? 'error'
                      : ''
              }`}
            />
            <span>{serverStatus === 'online' ? 'ONLINE' : serverStatus === 'connecting' ? 'CONNECTING' : 'STANDBY'}</span>
          </div>
        </header>

        <main className="bb-content" key={room ? 'lobby' : activeTab}>
          {/* 1. MAIN MENU */}
          {!room && activeTab === 'menu' && (
            <section className="bb-menu-grid">
              <div>
                <span className="bb-kicker">BATTLEWORLD · 2–12 PLAYERS · MVSR CAMPUS</span>
                <h1
                  data-bb-home-logo=""
                  className={`bb-title ${showIntro && !introDocking ? 'bb-home-logo-hidden' : showIntro && introDocking ? 'bb-home-logo-hidden' : 'bb-home-logo-visible'}`}
                >
                  BLAST <span className="accent">BABLU!</span>
                </h1>
                <p className="bb-lead">
                  The island is yours. The hunt is on. Squad up with friends at MVSR Engineering
                  College and chase down the Kittu invasion across BATTLEWORLD.
                </p>
                {platform.primaryInputMode === 'mobile' ? (
                  <div className="bb-banner" style={{ maxWidth: 460 }}>
                    Mobile browser gameplay is not offered. Download the dedicated Android app when
                    released (online + offline modes).
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="bb-btn primary"
                      onClick={() => switchTab('browser')}
                    >
                      ENTER SERVER BROWSER
                    </button>
                    <button
                      type="button"
                      className="bb-btn"
                      onClick={onEnterMatch}
                    >
                      EXPLORE ISLAND (SOLO)
                    </button>
                  </div>
                )}
              </div>

              <div className="bb-menu-actions">
                <button
                  type="button"
                  className="bb-menu-item primary"
                  onClick={() => switchTab('browser')}
                >
                  <span>PLAY ONLINE</span>
                  <small>LIVE ROOMS</small>
                </button>
                <button
                  type="button"
                  className="bb-menu-item"
                  onClick={() => switchTab('characters')}
                >
                  <span>CHARACTERS</span>
                  <small>12 ROSTER SLOTS</small>
                </button>
                <button
                  type="button"
                  className="bb-menu-item"
                  onClick={() => switchTab('controls')}
                >
                  <span>CONTROLS</span>
                  <small>DESKTOP / FUTURE MOBILE</small>
                </button>
                <button
                  type="button"
                  className="bb-menu-item"
                  onClick={() => switchTab('settings')}
                >
                  <span>SETTINGS &amp; NET DIAG</span>
                  <small>PREFERENCES</small>
                </button>
                <button
                  type="button"
                  className="bb-menu-item"
                  onClick={() => switchTab('downloads')}
                >
                  <span>DOWNLOADS</span>
                  <small>ANDROID / WINDOWS</small>
                </button>
              </div>
            </section>
          )}

          {/* 2. LIVE MULTIPLAYER SERVER BROWSER */}
          {!room && activeTab === 'browser' && (
            <section>
              <div className="bb-section-head">
                <div>
                  <span className="bb-kicker">LIVE ONLINE DISCOVERY</span>
                  <h2>Multiplayer Servers</h2>
                  <p>
                    Only genuine, active rooms from the signalling server are shown. No fake rooms,
                    no room codes, no manual IP sharing.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="bb-tag">{FLOW_LABELS[flowState]}</span>
                  <button
                    type="button"
                    className="bb-btn"
                    disabled={loadingRooms || busy}
                    onClick={handleRefresh}
                  >
                    {loadingRooms ? 'REFRESHING…' : 'REFRESH'}
                  </button>
                </div>
              </div>

              <div className="bb-browser-toolbar">
                <div style={{ width: 220 }}>
                  <input
                    className="bb-input"
                    type="text"
                    maxLength={20}
                    placeholder="Your nickname…"
                    aria-label="Player nickname"
                    value={prefs.nickname}
                    onChange={(e) => updatePrefs({ nickname: e.target.value })}
                  />
                </div>
                <button
                  type="button"
                  className="bb-btn primary"
                  disabled={busy}
                  onClick={handleQuickMatch}
                >
                  QUICK MATCH
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={busy}
                  onClick={handleCreateRoom}
                >
                  CREATE ROOM
                </button>
                {(busy || flowState === 'searching' || flowState === 'connecting') && (
                  <button
                    type="button"
                    className="bb-btn ghost"
                    onClick={() => {
                      session.cancelMatchmaking();
                      setBusy(false);
                    }}
                  >
                    CANCEL
                  </button>
                )}
                <span className="bb-tag dim" style={{ marginLeft: 'auto' }}>
                  OFFLINE LAN · COMING LATER (APP)
                </span>
              </div>

              {loadingRooms && discoveredRooms.length === 0 ? (
                <div className="bb-room-list" aria-busy="true">
                  <div className="bb-skeleton" />
                  <div className="bb-skeleton" />
                </div>
              ) : discoveredRooms.length === 0 ? (
                <div className="bb-empty">
                  <h3>NO ACTIVE OPERATIONS</h3>
                  <p>
                    THE BATTLEFIELD IS QUIET. CREATE A ROOM AND CALL YOUR CREW.
                  </p>
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="bb-btn primary"
                      disabled={busy}
                      onClick={handleCreateRoom}
                    >
                      CREATE ROOM
                    </button>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={loadingRooms}
                      onClick={handleRefresh}
                    >
                      REFRESH ROOMS
                    </button>
                    <button
                      type="button"
                      className="bb-btn ghost"
                      onClick={() => switchTab('menu')}
                    >
                      BACK TO MENU
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bb-room-list">
                  {discoveredRooms.map((r) => {
                    const isFull = r.playerCount >= r.maxPlayers;
                    const isJoining = joiningRoomId === r.roomId;
                    return (
                      <div key={r.roomId} className="bb-room-row">
                        <div>
                          <div className="bb-room-title">
                            <span>{r.hostNickname}&apos;s Session</span>
                            <span className="bb-tag">{r.platform}</span>
                            <span className={`bb-tag ${isFull ? 'amber' : ''}`}>
                              {isFull ? 'FULL' : 'OPEN'}
                            </span>
                          </div>
                          <div className="bb-room-meta">
                            <span className="bb-occupancy-dots" aria-label={`${r.playerCount} of ${r.maxPlayers} players`}>
                              {Array.from({ length: r.maxPlayers }, (_, i) => (
                                <span
                                  key={i}
                                  className={`bb-dot ${i < r.playerCount ? 'filled' : ''}`}
                                />
                              ))}
                            </span>
                            <span>{r.playerCount} / {r.maxPlayers} players</span>
                            <span>Host-authoritative WebRTC</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="bb-btn primary"
                          disabled={busy || isFull}
                          onClick={() => handleJoinRoom(r)}
                        >
                          {isJoining ? 'JOINING…' : isFull ? 'FULL' : 'JOIN'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {errorMessage && (
                <div className={`bb-banner ${flowState === 'connection_failed' || flowState === 'error' ? 'err' : ''}`}>
                  {errorMessage}
                </div>
              )}
            </section>
          )}

          {/* 3. REAL PRE-GAME LOBBY */}
          {room && (
            <section>
              <div className="bb-section-head">
                <div>
                  <span className="bb-kicker">
                    {room.transportMode === 'online' ? 'ONLINE LOBBY' : 'LOCAL LOBBY'} · {FLOW_LABELS[flowState]}
                  </span>
                  <h2>Gathering Room</h2>
                  <p>
                    {connectedCount} / {room.maxPlayers} connected player(s). Only real live
                    participants appear below.
                  </p>
                </div>
                <span className="bb-tag">
                  {session.getRole() === 'host' ? 'YOU ARE HOST' : 'PLAYER'}
                </span>
              </div>

              <div className="bb-split">
                <div className="bb-panel">
                  <div className="bb-player-grid">
                    {room.players.length === 0 ? (
                      <div className="bb-player-slot offline">
                        <strong>Synchronising…</strong>
                        <span style={{ fontSize: '0.76rem', color: 'var(--bb-muted)' }}>
                          Waiting for host lobby snapshot
                        </span>
                      </div>
                    ) : (
                      room.players.map((p) => (
                        <div
                          key={p.playerId}
                          className={`bb-player-slot ${p.connected ? '' : 'offline'}`}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong>{p.nickname}</strong>
                            {p.playerId === room.hostPlayerId && <span className="bb-tag">HOST</span>}
                          </div>
                          <span style={{ fontSize: '0.74rem', color: 'var(--bb-muted)' }}>
                            {p.characterId} · {p.inputMode.toUpperCase()}
                          </span>
                          <span className={`bb-tag ${p.ready ? '' : 'dim'}`} style={{ width: 'fit-content' }}>
                            {p.connected ? (p.ready ? 'READY' : 'WAITING') : 'DISCONNECTED'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="bb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label style={{ fontSize: '0.74rem', color: 'var(--bb-muted)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                    Character Slot (Fixed Identity)
                    <select
                      className="bb-select"
                      value={prefs.selectedCharacterId}
                      onChange={(e) => {
                        updatePrefs({ selectedCharacterId: e.target.value });
                        session.selectCharacter(e.target.value);
                      }}
                    >
                      {ROSTER_SLOTS.map((slot) => (
                        <option key={slot.playerId} value={slot.playerId}>
                          {slot.playerId} — {slot.nickname.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button type="button" className="bb-btn" onClick={() => session.toggleReady()}>
                    TOGGLE READY
                  </button>

                  {session.getRole() === 'host' && (
                    <button
                      type="button"
                      className="bb-btn primary"
                      disabled={connectedCount < 2 || flowState === 'match_starting'}
                      onClick={() => session.startMatchWithCountdown(3)}
                    >
                      {flowState === 'match_starting'
                        ? `STARTING (${session.getCountdownSeconds() ?? 3})…`
                        : 'START MATCH (MIN 2)'}
                    </button>
                  )}

                  {flowState === 'in_match' && (
                    <button type="button" className="bb-btn primary" onClick={onEnterMatch}>
                      ENTER ISLAND
                    </button>
                  )}

                  <button type="button" className="bb-btn danger" onClick={handleLeaveRoom}>
                    LEAVE ROOM
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div className={`bb-banner ${flowState === 'connection_failed' || flowState === 'error' ? 'err' : ''}`}>
                  {errorMessage}
                </div>
              )}
            </section>
          )}

          {/* 4. CHARACTERS ROSTER */}
          {!room && activeTab === 'characters' && (
            <section>
              <div className="bb-section-head">
                <div>
                  <span className="bb-kicker">FIXED FRIEND-GROUP ROSTER</span>
                  <h2>Characters</h2>
                  <p>Select your default slot. Identities are fixed with no cosmetic customization.</p>
                </div>
                <button type="button" className="bb-btn" onClick={onOpenCharacterLab}>
                  OPEN DEV CHARACTER LAB
                </button>
              </div>

              <div className="bb-roster-grid">
                {ROSTER_SLOTS.map((slot) => {
                  const selected = prefs.selectedCharacterId === slot.playerId;
                  return (
                    <button
                      key={slot.playerId}
                      type="button"
                      className={`bb-roster-card ${selected ? 'selected' : ''}`}
                      onClick={() => updatePrefs({ selectedCharacterId: slot.playerId })}
                    >
                      <span className="bb-tag">{slot.playerId}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                        <span
                          aria-hidden="true"
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: '50%',
                            background: slot.capsuleColor ?? '#4f8cff',
                            border: '1px solid rgba(255,255,255,0.4)',
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ fontSize: '1.04rem', fontWeight: 800 }}>
                          {slot.nickname.toUpperCase()}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--bb-muted)', marginTop: 5 }}>
                        {slot.implemented
                          ? selected ? 'RIGGED 3D MODEL · SELECTED' : 'RIGGED 3D MODEL'
                          : selected ? 'CAPSULE PLACEHOLDER · SELECTED' : 'CAPSULE PLACEHOLDER'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5. CONTROLS */}
          {!room && activeTab === 'controls' && (
            <section>
              <div className="bb-section-head">
                <div>
                  <span className="bb-kicker">INPUT ARCHITECTURE</span>
                  <h2>Controls</h2>
                  <p>Desktop keyboard &amp; mouse bindings currently active on browser builds.</p>
                </div>
                <span className="bb-tag">ACTIVE: {inputMode.toUpperCase()}</span>
              </div>

              <div className="bb-split">
                <div className="bb-panel">
                  <div className="bb-kv-list">
                    {DESKTOP_BINDINGS.map((b) => (
                      <div key={b.action} className="bb-kv-row">
                        <span>{b.action}</span>
                        <span className="bb-key">{b.key}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bb-panel">
                  <span className="bb-tag dim">MOBILE (DOWNLOADABLE APP)</span>
                  <h3 style={{ margin: '12px 0 8px' }}>BATTLEGLYPH Touch Controls</h3>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--bb-muted)', lineHeight: 1.55 }}>
                    Custom mobile controls are bundled for the future downloadable Android game
                    with handedness, scale, and look-sensitivity settings.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 6. SETTINGS & LIVE DIAGNOSTICS */}
          {!room && activeTab === 'settings' && (
            <section>
              <div className="bb-section-head">
                <div>
                  <span className="bb-kicker">PREFERENCES &amp; NETWORK</span>
                  <h2>Settings</h2>
                  <p>Every toggle updates and persists real client configuration.</p>
                </div>
              </div>

              <div className="bb-split">
                <div className="bb-panel">
                  <div className="bb-kv-list">
                    <div className="bb-kv-row">
                      <div>
                        <strong>Default Nickname</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--bb-muted)' }}>
                          Shown to real players when hosting or joining
                        </div>
                      </div>
                      <input
                        className="bb-input"
                        style={{ width: 180 }}
                        maxLength={20}
                        placeholder="Player"
                        value={prefs.nickname}
                        onChange={(e) => updatePrefs({ nickname: e.target.value })}
                      />
                    </div>
                    <div className="bb-kv-row">
                      <div>
                        <strong>Reduced Motion</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--bb-muted)' }}>
                          Disable backdrop parallax &amp; transitions
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={prefs.reducedMotion}
                        className={`bb-toggle ${prefs.reducedMotion ? 'on' : ''}`}
                        onClick={() => updatePrefs({ reducedMotion: !prefs.reducedMotion })}
                      />
                    </div>
                    <div className="bb-kv-row">
                      <div>
                        <strong>Ambient Spores</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--bb-muted)' }}>
                          Show subtle floating background particles
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={prefs.ambientParticles}
                        className={`bb-toggle ${prefs.ambientParticles ? 'on' : ''}`}
                        onClick={() => updatePrefs({ ambientParticles: !prefs.ambientParticles })}
                      />
                    </div>
                    <div className="bb-kv-row">
                      <div>
                        <strong>Intro Audio Cue</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--bb-muted)' }}>
                          Allow subtle synth pulse during intro (subject to browser autoplay rules)
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={prefs.introSound}
                        className={`bb-toggle ${prefs.introSound ? 'on' : ''}`}
                        onClick={() => updatePrefs({ introSound: !prefs.introSound })}
                      />
                    </div>
                  </div>
                </div>

                <div className="bb-panel">
                  <span className="bb-tag">LIVE NETWORK DIAGNOSTICS</span>
                  <div className="bb-kv-list" style={{ marginTop: 10 }}>
                    <div className="bb-kv-row">
                      <span>Signalling Server</span>
                      <span style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: 'var(--bb-accent)' }}>
                        {serverStatus.toUpperCase()}
                      </span>
                    </div>
                    <div className="bb-kv-row">
                      <span>Mode / Role</span>
                      <span>{diag.mode} · {diag.role}</span>
                    </div>
                    <div className="bb-kv-row">
                      <span>Flow State</span>
                      <span>{FLOW_LABELS[diag.flowState]}</span>
                    </div>
                    <div className="bb-kv-row">
                      <span>Measured RTT</span>
                      <span>{diag.rttMs !== null ? `${diag.rttMs} ms` : '—'}</span>
                    </div>
                    <div className="bb-kv-row">
                      <span>Connected Peers</span>
                      <span>{diag.connectedPlayers}</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 7. DOWNLOADS & PLATFORM AVAILABILITY */}
          {!room && activeTab === 'downloads' && (
            <section>
              <div className="bb-section-head">
                <div>
                  <span className="bb-kicker">ONE GAME · MULTIPLE TARGETS</span>
                  <h2>Downloads &amp; Availability</h2>
                  <p>Desktop browser play is live now. Native installers appear only when genuinely built.</p>
                </div>
              </div>

              <div className="bb-roster-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                {PLATFORM_ORDER.map((key) => {
                  const info = PLATFORM_RELEASES[key];
                  const ready = isDownloadReady(info);
                  return (
                    <div key={key} className="bb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{info.label}</strong>
                        <span className={`bb-tag ${ready ? '' : 'dim'}`}>
                          {ready ? 'AVAILABLE' : 'COMING SOON'}
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--bb-muted)', lineHeight: 1.45 }}>
                        {info.notes}
                      </p>
                      <button
                        type="button"
                        className={`bb-btn ${ready ? 'primary' : ''}`}
                        disabled={!ready}
                        onClick={ready ? () => switchTab('browser') : undefined}
                      >
                        {ready ? 'PLAY IN BROWSER' : 'BUILD PENDING'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
