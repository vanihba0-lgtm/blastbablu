import { useEffect, useMemo, useState } from 'react';
import { GameArenaScreen } from './screens/GameArenaScreen';
import { CharacterLabScreen } from './screens/CharacterLabScreen';
import { MultiplayerLobbyScreen } from './screens/MultiplayerLobbyScreen';
import { DistributionPortalScreen } from './screens/DistributionPortalScreen';
import {
  type LobbyFlowState,
  MultiplayerSessionManager,
} from './game/multiplayer/MultiplayerSessionManager';
import {
  type RoomStateSnapshot,
  type RoomSummary,
} from './game/multiplayer/MultiplayerTypes';
import { type PlayerTransformPayload } from './game/multiplayer/NetworkProtocol';
import './App.css';

type AppMode = 'portal' | 'lobby' | 'arena' | 'character_lab';

function getInitialMode(): AppMode {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/play')) {
    return 'lobby';
  }
  return 'portal';
}

export function App() {
  const [mode, setMode] = useState<AppMode>(getInitialMode);
  const [room, setRoom] = useState<RoomStateSnapshot | null>(null);
  const [discoveredRooms, setDiscoveredRooms] = useState<RoomSummary[]>([]);
  const [flowState, setFlowState] = useState<LobbyFlowState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remoteTransforms, setRemoteTransforms] = useState<PlayerTransformPayload[]>([]);

  const navigate = (next: AppMode) => {
    setMode(next);
    if (typeof window !== 'undefined' && window.history?.pushState) {
      const targetPath = next === 'portal' ? '/' : '/play';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  };

  const session = useMemo(
    () =>
      new MultiplayerSessionManager({
        onRoomUpdate: (nextRoom) => setRoom(nextRoom),
        onRoomsDiscovered: (rooms) => setDiscoveredRooms(rooms),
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
          onClick={() => navigate('lobby')}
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
        onBackToLobby={() => navigate('lobby')}
        onOpenCharacterLab={() => navigate('character_lab')}
      />
    );
  }

  if (mode === 'lobby') {
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <button
          type="button"
          onClick={() => navigate('portal')}
          style={{
            position: 'fixed',
            top: 14,
            left: 14,
            zIndex: 50,
            background: 'rgba(14, 20, 30, 0.8)',
            color: '#cbd5e1',
            border: '1px solid #33415c',
            borderRadius: 6,
            padding: '6px 11px',
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ← Downloads / Home
        </button>
        <MultiplayerLobbyScreen
          session={session}
          room={room}
          discoveredRooms={discoveredRooms}
          flowState={flowState}
          errorMessage={errorMsg}
          onEnterMatch={() => navigate('arena')}
          onSoloTest={() => navigate('arena')}
          onOpenCharacterLab={() => navigate('character_lab')}
        />
      </div>
    );
  }

  return (
    <DistributionPortalScreen
      onLaunchPlay={() => navigate('lobby')}
      onOpenCharacterLab={() => navigate('character_lab')}
    />
  );
}

export default App;
