import { useEffect, useMemo, useState } from 'react';
import { GameArenaScreen } from './screens/GameArenaScreen';
import { CharacterLabScreen } from './screens/CharacterLabScreen';
import { MultiplayerLobbyScreen } from './screens/MultiplayerLobbyScreen';
import {
  type LobbyFlowState,
  MultiplayerSessionManager,
} from './game/multiplayer/MultiplayerSessionManager';
import { type RoomStateSnapshot } from './game/multiplayer/MultiplayerTypes';
import { type PlayerTransformPayload } from './game/multiplayer/NetworkProtocol';
import './App.css';

type AppMode = 'lobby' | 'arena' | 'character_lab';

export function App() {
  const [mode, setMode] = useState<AppMode>('lobby');
  const [room, setRoom] = useState<RoomStateSnapshot | null>(null);
  const [flowState, setFlowState] = useState<LobbyFlowState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remoteTransforms, setRemoteTransforms] = useState<PlayerTransformPayload[]>([]);

  const session = useMemo(
    () =>
      new MultiplayerSessionManager({
        onRoomUpdate: (nextRoom) => setRoom(nextRoom),
        onFlowUpdate: (state, err) => {
          setFlowState(state);
          setErrorMsg(err ?? null);
          if (state === 'in_match') {
            setMode('arena');
          }
        },
        onRemoteTransforms: (players) => setRemoteTransforms(players),
      }),
    [],
  );

  useEffect(() => {
    return () => {
      session.dispose();
    };
  }, [session]);

  if (mode === 'character_lab') {
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <button
          type="button"
          onClick={() => setMode('lobby')}
          style={{
            position: 'fixed',
            bottom: 14,
            left: 14,
            zIndex: 50,
            background: '#2d6a4f',
            color: '#f1f5f9',
            border: '1px solid #52b788',
            borderRadius: 6,
            padding: '7px 12px',
            fontSize: '0.76rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ← Back to Lobby
        </button>
        <CharacterLabScreen />
      </div>
    );
  }

  if (mode === 'arena') {
    return (
      <GameArenaScreen
        session={session}
        remoteTransforms={remoteTransforms}
        onBackToLobby={() => setMode('lobby')}
        onOpenCharacterLab={() => setMode('character_lab')}
      />
    );
  }

  return (
    <MultiplayerLobbyScreen
      session={session}
      room={room}
      flowState={flowState}
      errorMessage={errorMsg}
      onEnterMatch={() => setMode('arena')}
      onSoloTest={() => setMode('arena')}
      onOpenCharacterLab={() => setMode('character_lab')}
    />
  );
}

export default App;
