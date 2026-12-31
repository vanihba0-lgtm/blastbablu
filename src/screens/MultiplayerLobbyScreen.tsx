import { useState } from 'react';
import { ROSTER_SLOTS } from '../game/characters/definitions/CharacterRegistry';
import {
  type LobbyFlowState,
  type MultiplayerSessionManager,
} from '../game/multiplayer/MultiplayerSessionManager';
import {
  type NetworkTransportMode,
  type RoomStateSnapshot,
  type RoomSummary,
} from '../game/multiplayer/MultiplayerTypes';
import { detectCurrentPlatform } from '../game/platform/PlatformDetector';
import './MultiplayerLobbyScreen.css';

export interface MultiplayerLobbyScreenProps {
  session: MultiplayerSessionManager;
  room: RoomStateSnapshot | null;
  discoveredRooms: RoomSummary[];
  flowState: LobbyFlowState;
  errorMessage: string | null;
  onEnterMatch: () => void;
  onSoloTest: () => void;
  onOpenCharacterLab: () => void;
}

type LobbyView = 'main' | 'mode_browser';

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

/**
 * Zero-manual-code multiplayer lobby.
 * No room codes, no connection codes, no IP entry, no SDP copy-paste, no QR codes.
 */
export function MultiplayerLobbyScreen({
  session,
  room,
  discoveredRooms,
  flowState,
  errorMessage,
  onEnterMatch,
  onSoloTest,
  onOpenCharacterLab,
}: MultiplayerLobbyScreenProps) {
  const [view, setView] = useState<LobbyView>('main');
  const [activeMode, setActiveMode] = useState<NetworkTransportMode>('online');
  const [nickname, setNickname] = useState('Arbhit');
  const [selectedChar, setSelectedChar] = useState('PLAYER_001');
  const [busy, setBusy] = useState(false);

  const inputMode = detectCurrentPlatform().primaryInputMode;
  const diag = session.getDiagnostics();
  const isLanNativeAvailable = session.lanTransport.isAvailable();

  const openMode = async (mode: NetworkTransportMode) => {
    setActiveMode(mode);
    setView('mode_browser');
    setBusy(true);
    await session.selectMode(mode, nickname, selectedChar, inputMode);
    setBusy(false);
  };

  const handleRefresh = async () => {
    setBusy(true);
    await session.refreshRooms();
    setBusy(false);
  };

  const handleCreateRoom = async () => {
    setBusy(true);
    await session.createRoom(nickname, selectedChar, inputMode);
    setBusy(false);
  };

  const handleQuickMatch = async () => {
    setBusy(true);
    await session.quickMatch(nickname, selectedChar, inputMode);
    setBusy(false);
  };

  const handleJoinRoom = async (target: RoomSummary) => {
    setBusy(true);
    await session.joinDiscoveredRoom(target, nickname, selectedChar, inputMode);
    setBusy(false);
  };

  const handleStartMatch = () => {
    session.startMatchWithCountdown(3);
  };

  const handleCancelSearch = () => {
    session.cancelMatchmaking();
    setBusy(false);
  };

  const handleLeave = async () => {
    await session.leave();
    await session.refreshRooms();
  };

  const connectedCount = room?.players.filter((p) => p.connected).length ?? 0;

  return (
    <div className="lobby-shell">
      <div className="lobby-card">
        <div className="lobby-brand">
          <span className="lobby-kicker">BATTLEWORLD · ZERO-CODE MULTIPLAYER</span>
          <h1>BLAST BABLU!</h1>
        </div>

        {view === 'main' && (
          <div className="lobby-section">
            <label className="lobby-field">
              <span>Player Nickname</span>
              <input
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </label>
            <label className="lobby-field">
              <span>Character Slot (Fixed Identity)</span>
              <select
                value={selectedChar}
                onChange={(e) => setSelectedChar(e.target.value)}
              >
                {ROSTER_SLOTS.map((slot) => (
                  <option key={slot.playerId} value={slot.playerId}>
                    {slot.playerId} — {slot.nickname}
                  </option>
                ))}
              </select>
            </label>

            <div className="lobby-actions">
              <button
                type="button"
                className="lobby-btn primary"
                onClick={() => openMode('online')}
              >
                ONLINE MULTIPLAYER
              </button>
              <button
                type="button"
                className="lobby-btn"
                onClick={() => openMode('offline_local')}
              >
                OFFLINE LAN / HOTSPOT
              </button>
              <button type="button" className="lobby-btn" onClick={onSoloTest}>
                SOLO INPUT TEST (ARENA)
              </button>
              <button type="button" className="lobby-btn ghost" onClick={onOpenCharacterLab}>
                Dev Character Lab
              </button>
            </div>
          </div>
        )}

        {view === 'mode_browser' && !room && (
          <div className="lobby-section">
            <div className="lobby-badge-row">
              <span className="badge ok">
                {activeMode === 'online' ? 'ONLINE MATCHMAKING' : 'OFFLINE LAN DISCOVERY'}
              </span>
              <span className={`badge ${flowState === 'connection_failed' ? 'err' : 'dim'}`}>
                {FLOW_LABELS[flowState]}
              </span>
            </div>

            {activeMode === 'offline_local' && !isLanNativeAvailable && (
              <p className="lobby-note">
                Automatic local Wi-Fi / hotspot discovery requires the installed Android APK or
                Windows desktop app (native UDP/TCP sockets). This browser cannot scan local
                networks without a backend server.
              </p>
            )}

            {activeMode === 'online' && (
              <p className="lobby-note">
                Server: <strong>{session.onlineTransport.getSignalingUrl()}</strong>{' '}
                ({diag.transport.serverStatus ?? 'offline'}). Rooms are discovered automatically—no
                codes or IPs required.
              </p>
            )}

            <div className="lobby-actions">
              <button
                type="button"
                className="lobby-btn primary"
                disabled={busy || (activeMode === 'offline_local' && !isLanNativeAvailable)}
                onClick={handleQuickMatch}
              >
                {activeMode === 'online' ? 'QUICK MATCH (AUTO)' : 'AUTO JOIN OR CREATE ROOM'}
              </button>
              <button
                type="button"
                className="lobby-btn"
                disabled={busy || (activeMode === 'offline_local' && !isLanNativeAvailable)}
                onClick={handleCreateRoom}
              >
                CREATE ROOM
              </button>
              <button
                type="button"
                className="lobby-btn ghost"
                disabled={busy}
                onClick={handleRefresh}
              >
                REFRESH ROOMS
              </button>
              {(busy || flowState === 'searching' || flowState === 'connecting') && (
                <button
                  type="button"
                  className="lobby-btn"
                  onClick={handleCancelSearch}
                >
                  CANCEL MATCHMAKING
                </button>
              )}
            </div>

            <div className="lobby-player-list">
              {discoveredRooms.length === 0 ? (
                <div className="lobby-player-row off">
                  <span>
                    {flowState === 'searching'
                      ? 'Searching for nearby / open matches…'
                      : 'No open rooms found yet. Create one to host!'}
                  </span>
                </div>
              ) : (
                discoveredRooms.map((r) => (
                  <div key={r.roomId} className="lobby-player-row">
                    <span>
                      <strong>{r.hostNickname}&apos;s Match</strong>{' '}
                      <em className="tag">{r.platform.toUpperCase()}</em>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{r.playerCount}/{r.maxPlayers}</span>
                      <button
                        type="button"
                        className="lobby-btn small primary"
                        disabled={busy}
                        onClick={() => handleJoinRoom(r)}
                      >
                        Join
                      </button>
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="lobby-actions">
              <button type="button" className="lobby-btn ghost" onClick={() => setView('main')}>
                BACK
              </button>
            </div>
          </div>
        )}

        {view === 'mode_browser' && room && (
          <div className="lobby-section">
            <div className="lobby-room-bar">
              <span>
                <strong>
                  {room.transportMode === 'online' ? 'ONLINE LOBBY' : 'LAN LOBBY'}
                </strong>
              </span>
              <span className="badge ok">
                {session.getRole() === 'host' ? 'HOST' : 'PLAYER'}
              </span>
              <span>
                {connectedCount} / {room.maxPlayers}
              </span>
            </div>

            <div className="lobby-player-list">
              {room.players.length === 0 ? (
                <div className="lobby-player-row off">
                  <span>Synchronising lobby with host…</span>
                </div>
              ) : (
                room.players.map((p) => (
                  <div key={p.playerId} className={`lobby-player-row ${p.connected ? '' : 'off'}`}>
                    <span>
                      <strong>{p.nickname}</strong>{' '}
                      {p.playerId === room.hostPlayerId && <em className="tag">HOST</em>}
                    </span>
                    <span>
                      {p.characterId} · {p.inputMode} · {p.ready ? 'READY' : 'WAIT'}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="lobby-actions">
              <label className="lobby-field">
                <span>Switch Character Slot</span>
                <select
                  value={selectedChar}
                  onChange={(e) => {
                    setSelectedChar(e.target.value);
                    session.selectCharacter(e.target.value);
                  }}
                >
                  {ROSTER_SLOTS.map((slot) => (
                    <option key={slot.playerId} value={slot.playerId}>
                      {slot.playerId} — {slot.nickname}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="lobby-btn"
                onClick={() => session.toggleReady()}
              >
                TOGGLE READY
              </button>
              {session.getRole() === 'host' && (
                <button
                  type="button"
                  className="lobby-btn primary"
                  disabled={connectedCount < 2 || flowState === 'match_starting'}
                  onClick={handleStartMatch}
                >
                  {flowState === 'match_starting'
                    ? `STARTING (${session.getCountdownSeconds() ?? 3})…`
                    : 'START MATCH (MIN 2 PLAYERS)'}
                </button>
              )}
              {flowState === 'in_match' && (
                <button type="button" className="lobby-btn primary" onClick={onEnterMatch}>
                  ENTER MATCH
                </button>
              )}
              <button type="button" className="lobby-btn ghost" onClick={handleLeave}>
                Leave Room
              </button>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className={`lobby-status ${flowState === 'connection_failed' || flowState === 'error' ? 'err' : ''}`}>
            {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
}
