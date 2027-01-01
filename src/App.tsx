import { useEffect, useMemo, useState } from 'react';
import { GameArenaScreen } from './screens/GameArenaScreen';
import { CharacterLabScreen } from './screens/CharacterLabScreen';
import { PreGameLauncher, type PreGameTab } from './screens/PreGameLauncher';
import { StoryCinematicOverlay } from './components/cinematic/StoryCinematicOverlay';
import { CLASSROOM_ORIGIN } from './game/cinematic/ClassroomLayout';
import { type CinematicParticipant } from './game/cinematic/ClassroomSeatingManager';
import {
  type LobbyFlowState,
  MultiplayerSessionManager,
} from './game/multiplayer/MultiplayerSessionManager';
import {
  type RoomStateSnapshot,
  type RoomSummary,
} from './game/multiplayer/MultiplayerTypes';
import { type PlayerTransformPayload } from './game/multiplayer/NetworkProtocol';
import { loadPreGamePreferences } from './game/settings/PreGamePreferences';
import './App.css';

type AppMode = 'pregame' | 'story_cinematic' | 'arena' | 'character_lab';

function getInitialTab(): PreGameTab {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/play')) {
    return 'browser';
  }
  return 'menu';
}

export function App() {
  const [mode, setMode] = useState<AppMode>('pregame');
  const [initialTab, setInitialTab] = useState<PreGameTab>(getInitialTab);
  const [room, setRoom] = useState<RoomStateSnapshot | null>(null);
  const [discoveredRooms, setDiscoveredRooms] = useState<RoomSummary[]>([]);
  const [flowState, setFlowState] = useState<LobbyFlowState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remoteTransforms, setRemoteTransforms] = useState<PlayerTransformPayload[]>([]);

  const navigate = (next: AppMode, tab?: PreGameTab) => {
    if (tab) setInitialTab(tab);
    setMode(next);
    if (typeof window !== 'undefined' && window.history?.pushState) {
      const targetPath =
        next === 'pregame' && (tab ?? initialTab) === 'menu' ? '/' : '/play';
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
            setMode('story_cinematic');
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
          onClick={() => navigate('pregame', 'characters')}
          style={{
            position: 'fixed',
            bottom: 14,
            left: 14,
            zIndex: 50,
            background: 'linear-gradient(120deg, #2552d9, #5437cc)',
            color: '#f3f7ff',
            border: '1px solid #56d9ff',
            borderRadius: 6,
            padding: '7px 12px',
            fontSize: '0.76rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ← Back to Characters
        </button>
        <CharacterLabScreen />
      </div>
    );
  }

  if (mode === 'story_cinematic') {
    const prefs = loadPreGamePreferences();
    const participants: CinematicParticipant[] = room?.players?.length
      ? room.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          characterId: p.characterId,
        }))
      : [
          {
            playerId: 'LOCAL_SOLO',
            nickname: prefs.nickname || 'PLAYER',
            characterId: prefs.selectedCharacterId,
          },
        ];
    return (
      <StoryCinematicOverlay
        participants={participants}
        soundEnabled={prefs.introSound}
        onComplete={() => setMode('arena')}
      />
    );
  }

  if (mode === 'arena') {
    const selectedChar = loadPreGamePreferences().selectedCharacterId;
    return (
      <GameArenaScreen
        session={session}
        localCharacterId={selectedChar}
        spawnX={CLASSROOM_ORIGIN.x + 2.8}
        spawnZ={CLASSROOM_ORIGIN.z + 2.2}
        remoteTransforms={remoteTransforms}
        onBackToLobby={() => navigate('pregame', 'browser')}
        onOpenCharacterLab={() => navigate('character_lab')}
      />
    );
  }

  return (
    <PreGameLauncher
      initialTab={initialTab}
      session={session}
      room={room}
      discoveredRooms={discoveredRooms}
      flowState={flowState}
      errorMessage={errorMsg}
      onEnterMatch={() => setMode('story_cinematic')}
      onOpenCharacterLab={() => navigate('character_lab')}
      onTabChange={(t) => {
        setInitialTab(t);
        if (typeof window !== 'undefined' && window.history?.pushState) {
          const targetPath = t === 'menu' ? '/' : '/play';
          if (window.location.pathname !== targetPath) {
            window.history.pushState({}, '', targetPath);
          }
        }
      }}
    />
  );
}

export default App;
