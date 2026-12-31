import { useState } from 'react';
import { GameArenaScreen } from './screens/GameArenaScreen';
import { CharacterLabScreen } from './screens/CharacterLabScreen';
import './App.css';

type AppMode = 'arena' | 'character_lab';

export function App() {
  const [mode, setMode] = useState<AppMode>('arena');

  if (mode === 'character_lab') {
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <button
          type="button"
          onClick={() => setMode('arena')}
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
          ← Back to Foundation Arena
        </button>
        <CharacterLabScreen />
      </div>
    );
  }

  return <GameArenaScreen onOpenCharacterLab={() => setMode('character_lab')} />;
}

export default App;
