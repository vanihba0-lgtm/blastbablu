import { useState } from 'react';
import { ROSTER_SLOTS } from '../game/characters/definitions/CharacterRegistry';
import {
  type LobbyFlowState,
  type MultiplayerSessionManager,
} from '../game/multiplayer/MultiplayerSessionManager';
import { type RoomStateSnapshot } from '../game/multiplayer/MultiplayerTypes';
import { detectCurrentPlatform } from '../game/platform/PlatformDetector';
import './MultiplayerLobbyScreen.css';

export interface MultiplayerLobbyScreenProps {
  session: MultiplayerSessionManager;
  room: RoomStateSnapshot | null;
  flowState: LobbyFlowState;
  errorMessage: string | null;
  onEnterMatch: () => void;
  onSoloTest: () => void;
  onOpenCharacterLab: () => void;
}

type LobbyView = 'main' | 'offline_menu' | 'host' | 'join';

export function MultiplayerLobbyScreen({
  session,
  room,
  flowState,
  errorMessage,
  onEnterMatch,
  onSoloTest,
  onOpenCharacterLab,
}: MultiplayerLobbyScreenProps) {
  const [view, setView] = useState<LobbyView>('main');
  const [nickname, setNickname] = useState('Arbhit');
  const [selectedChar, setSelectedChar] = useState('PLAYER_001');
  const [pendingPeerId, setPendingPeerId] = useState<string | null>(null);
  const [offerToken, setOfferToken] = useState('');
  const [answerInput, setAnswerInput] = useState('');
  const [generatedAnswer, setGeneratedAnswer] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const inputMode = detectCurrentPlatform().primaryInputMode;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg(`${label} copied to clipboard.`);
    } catch {
      setStatusMsg(`Select and copy the ${label} manually.`);
    }
  };

  const handleHostCreate = () => {
    session.createHostRoom(nickname, selectedChar, inputMode);
    setView('host');
    setStatusMsg('Offline host room created. Generate a pairing offer for each joining device.');
  };

  const handleGenerateOffer = async () => {
    setBusy(true);
    setStatusMsg('Gathering local ICE candidates (no internet required)...');
    try {
      const res = await session.createInviteOffer();
      setPendingPeerId(res.pendingPeerId);
      setOfferToken(res.offerToken);
      setAnswerInput('');
      setStatusMsg('Offer ready. Share this BB1:O: token with the joining device.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to create offer.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptAnswer = async () => {
    if (!pendingPeerId || !answerInput.trim()) return;
    setBusy(true);
    setStatusMsg('Connecting directly to peer via WebRTC DataChannel...');
    try {
      await session.acceptClientAnswer(pendingPeerId, answerInput.trim());
      setStatusMsg('Answer accepted. Waiting for DataChannel to open...');
      setOfferToken('');
      setAnswerInput('');
      setPendingPeerId(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Invalid answer token.');
    } finally {
      setBusy(false);
    }
  };

  const handleClientCreateAnswer = async () => {
    if (!offerToken.trim()) return;
    setBusy(true);
    setStatusMsg('Reading host offer and generating offline answer...');
    try {
      const res = await session.joinWithHostOffer(
        offerToken.trim(),
        nickname,
        selectedChar,
        inputMode,
      );
      setGeneratedAnswer(res.answerToken);
      setStatusMsg(`Answer ready for room ${res.roomCode}. Send this BB1:A: token back to the host.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to parse host offer.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartMatch = () => {
    const res = session.startMatch();
    if (!res.started) {
      setStatusMsg(res.reason ?? 'Unable to start match.');
    } else {
      onEnterMatch();
    }
  };

  const handleLeave = async () => {
    await session.leave();
    setOfferToken('');
    setAnswerInput('');
    setGeneratedAnswer('');
    setPendingPeerId(null);
    setStatusMsg(null);
    setView('offline_menu');
  };

  return (
    <div className="lobby-shell">
      <div className="lobby-card">
        <div className="lobby-brand">
          <span className="lobby-kicker">BATTLEWORLD · OFFLINE-FIRST</span>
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
              <button type="button" className="lobby-btn primary" onClick={() => setView('offline_menu')}>
                PLAY MULTIPLAYER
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

        {view === 'offline_menu' && (
          <div className="lobby-section">
            <div className="lobby-badge-row">
              <span className="badge ok">OFFLINE LOCAL · READY (WebRTC)</span>
              <span className="badge dim">ONLINE · COMING SOON</span>
            </div>
            <p className="lobby-note">
              Turn on one phone&apos;s Wi-Fi hotspot, connect friends to it (no mobile data needed),
              then Host or Join using offline pairing tokens.
            </p>
            <div className="lobby-actions">
              <button type="button" className="lobby-btn primary" onClick={handleHostCreate}>
                HOST OFFLINE MATCH
              </button>
              <button
                type="button"
                className="lobby-btn"
                onClick={() => {
                  setStatusMsg(null);
                  setView('join');
                }}
              >
                JOIN OFFLINE MATCH
              </button>
              <button type="button" className="lobby-btn ghost" onClick={() => setView('main')}>
                BACK
              </button>
            </div>
          </div>
        )}

        {view === 'host' && room && (
          <div className="lobby-section">
            <div className="lobby-room-bar">
              <span>ROOM <strong>{room.roomCode}</strong></span>
              <span className="badge ok">HOST</span>
              <span>{room.players.filter((p) => p.connected).length} / {room.maxPlayers}</span>
            </div>

            <div className="lobby-player-list">
              {room.players.map((p) => (
                <div key={p.playerId} className={`lobby-player-row ${p.connected ? '' : 'off'}`}>
                  <span>
                    <strong>{p.nickname}</strong>{' '}
                    {p.playerId === room.hostPlayerId && <em className="tag">HOST</em>}
                  </span>
                  <span>{p.characterId} · {p.inputMode}</span>
                </div>
              ))}
            </div>

            <div className="lobby-pairing-box">
              <button
                type="button"
                className="lobby-btn"
                disabled={busy}
                onClick={handleGenerateOffer}
              >
                1. Generate Invite Offer (for Next Friend)
              </button>

              {offerToken && (
                <>
                  <textarea readOnly rows={3} value={offerToken} className="lobby-token" />
                  <button
                    type="button"
                    className="lobby-btn small"
                    onClick={() => copyText(offerToken, 'Offer token')}
                  >
                    Copy Offer Token (BB1:O:)
                  </button>

                  <textarea
                    rows={3}
                    placeholder="2. Paste friend's Answer token (BB1:A:...) here"
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    className="lobby-token"
                  />
                  <button
                    type="button"
                    className="lobby-btn primary"
                    disabled={busy || !answerInput.trim()}
                    onClick={handleAcceptAnswer}
                  >
                    3. Accept Answer &amp; Connect
                  </button>
                </>
              )}
            </div>

            <div className="lobby-actions">
              <button
                type="button"
                className="lobby-btn primary"
                disabled={room.players.filter((p) => p.connected).length < 2}
                onClick={handleStartMatch}
              >
                START MATCH (MIN 2 PLAYERS)
              </button>
              <button type="button" className="lobby-btn ghost" onClick={handleLeave}>
                Leave Host Room
              </button>
            </div>
          </div>
        )}

        {view === 'join' && (
          <div className="lobby-section">
            <div className="lobby-room-bar">
              <span>STATE: <strong>{flowState}</strong></span>
              {room && <span>ROOM <strong>{room.roomCode}</strong></span>}
            </div>

            {!generatedAnswer ? (
              <div className="lobby-pairing-box">
                <textarea
                  rows={3}
                  placeholder="1. Paste Host's Offer token (BB1:O:...) here"
                  value={offerToken}
                  onChange={(e) => setOfferToken(e.target.value)}
                  className="lobby-token"
                />
                <button
                  type="button"
                  className="lobby-btn primary"
                  disabled={busy || !offerToken.trim()}
                  onClick={handleClientCreateAnswer}
                >
                  2. Generate Answer Token
                </button>
              </div>
            ) : (
              <div className="lobby-pairing-box">
                <p className="lobby-note">
                  Send this Answer token back to the Host. You will enter the lobby automatically
                  when the DataChannel opens.
                </p>
                <textarea readOnly rows={3} value={generatedAnswer} className="lobby-token" />
                <button
                  type="button"
                  className="lobby-btn small"
                  onClick={() => copyText(generatedAnswer, 'Answer token')}
                >
                  Copy Answer Token (BB1:A:)
                </button>
              </div>
            )}

            {room && room.players.length > 0 && (
              <div className="lobby-player-list">
                {room.players.map((p) => (
                  <div key={p.playerId} className="lobby-player-row">
                    <span><strong>{p.nickname}</strong></span>
                    <span>{p.characterId} · {p.inputMode}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="lobby-actions">
              {flowState === 'in_match' && (
                <button type="button" className="lobby-btn primary" onClick={onEnterMatch}>
                  ENTER MATCH
                </button>
              )}
              <button type="button" className="lobby-btn ghost" onClick={handleLeave}>
                Back
              </button>
            </div>
          </div>
        )}

        {(statusMsg || errorMessage) && (
          <div className={`lobby-status ${errorMessage ? 'err' : ''}`}>
            {errorMessage || statusMsg}
          </div>
        )}
      </div>
    </div>
  );
}
