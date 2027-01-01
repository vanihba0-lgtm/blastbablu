export interface PreGamePreferences {
  nickname: string;
  selectedCharacterId: string;
  reducedMotion: boolean;
  ambientParticles: boolean;
  introSound: boolean;
}

const STORAGE_KEY = 'blast_bablu_pregame_prefs_v1';

export const DEFAULT_PREGAME_PREFERENCES: PreGamePreferences = {
  nickname: '',
  selectedCharacterId: 'PLAYER_001',
  reducedMotion: false,
  ambientParticles: true,
  introSound: true,
};

export function loadPreGamePreferences(): PreGamePreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PREGAME_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREGAME_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<PreGamePreferences>;
    return {
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname.slice(0, 20) : '',
      selectedCharacterId:
        typeof parsed.selectedCharacterId === 'string' && parsed.selectedCharacterId.length > 0
          ? parsed.selectedCharacterId
          : 'PLAYER_001',
      reducedMotion: Boolean(parsed.reducedMotion),
      ambientParticles:
        typeof parsed.ambientParticles === 'boolean' ? parsed.ambientParticles : true,
      introSound: typeof parsed.introSound === 'boolean' ? parsed.introSound : true,
    };
  } catch {
    return { ...DEFAULT_PREGAME_PREFERENCES };
  }
}

export function savePreGamePreferences(prefs: PreGamePreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
