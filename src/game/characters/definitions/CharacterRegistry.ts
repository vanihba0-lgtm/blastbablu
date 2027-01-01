import { BodyTemplateFactory } from './BodyTemplateFactory';
import { type CharacterDefinition, type RosterSlotSummary } from './CharacterDefinition';

/**
 * Internal development registry of character definitions and the 12-player roster.
 * All public display names are UPPERCASE.
 * Slot 09 is intentionally held pending a user-approved replacement name.
 * Never exposed as player-facing customization.
 */
export const ROSTER_SLOTS: RosterSlotSummary[] = [
  { playerId: 'PLAYER_001', nickname: 'ARBHIT', gender: 'male', tagline: 'I can do this all day.', referenceDir: 'public/assets/characters/arbhit/references/', implemented: true, capsuleColor: '#4f8cff' },
  { playerId: 'PLAYER_002', nickname: 'CHIKAR', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/chikar/references/', implemented: false, capsuleColor: '#d97745' },
  { playerId: 'PLAYER_003', nickname: 'TEDDY', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/teddy/references/', implemented: false, capsuleColor: '#b57b52' },
  { playerId: 'PLAYER_004', nickname: 'KID', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/kid/references/', implemented: false, capsuleColor: '#4ca6a8' },
  { playerId: 'PLAYER_005', nickname: 'DUMBELL', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/dumbell/references/', implemented: false, capsuleColor: '#6d7f99' },
  { playerId: 'PLAYER_006', nickname: 'TERRORIST', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/terrorist/references/', implemented: false, capsuleColor: '#7a5c58' },
  { playerId: 'PLAYER_007', nickname: 'MILKY', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/milky/references/', implemented: false, capsuleColor: '#d4d9e2' },
  { playerId: 'PLAYER_008', nickname: 'POTTI', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/potti/references/', implemented: false, capsuleColor: '#c96f8f' },
  { playerId: 'PLAYER_009', nickname: 'SLOT 09 (TBD)', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/player-09/references/', implemented: false, capsuleColor: '#8d877a' },
  { playerId: 'PLAYER_010', nickname: 'SNIPER', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/sniper/references/', implemented: false, capsuleColor: '#567856' },
  { playerId: 'PLAYER_011', nickname: 'NASHEDI', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/nashedi/references/', implemented: false, capsuleColor: '#8e6aad' },
  { playerId: 'PLAYER_012', nickname: 'DORAEMON', gender: 'pending', tagline: null, referenceDir: 'public/assets/characters/doraemon/references/', implemented: false, capsuleColor: '#3b82b8' },
];

export function getRosterSlot(playerId: string): RosterSlotSummary | undefined {
  return ROSTER_SLOTS.find((s) => s.playerId === playerId);
}

export const CHARACTER_DEFINITIONS: Record<string, CharacterDefinition> = {
  PLAYER_001: {
    id: 'PLAYER_001',
    slug: 'arbhit',
    nickname: 'ARBHIT',
    gender: 'male',
    template: 'male',
    tagline: 'I can do this all day.',
    likenessStatus: 'references_ready',
    referenceDir: 'public/assets/characters/arbhit/references/',
    skinColor: '#a66b46',
    hairColor: '#161518',
    eyeColor: '#2a1a12',
    hairStyle: 'thick_swept',
    proportions: {
      ...BodyTemplateFactory.getBaseProportions('male'),
      heightScale: 1.01,
      shoulderWidth: 1.06,
      waistWidth: 0.93,
      muscleBulk: 1.02,
    },
    facial: {
      faceWidth: 0.99,
      faceLength: 1.03,
      jawWidth: 0.92,
      chinLength: 1.02,
      eyeSpacing: 1.02,
      eyeSize: 1.04,
      browAngleDeg: -4,
      noseLength: 1.04,
      mouthWidth: 1.06,
    },
    clothing: {
      topStyle: 'hooded_henley_short_sleeve',
      topColor: '#eceef1',
      topAccentColor: '#d4d8de',
      bottomStyle: 'cargo_pants',
      bottomColor: '#1d1b1e',
      shoeStyle: 'clog',
      shoeColor: '#c7cbb6',
      shoeSoleColor: '#a8ad96',
    },
    accessories: {
      cap: {
        color: '#5a684d',
        visorColor: '#4c5940',
        numberText: '26',
      },
      leftWrist: {
        type: 'beaded_bracelet',
        color: '#141416',
      },
      rightWrist: {
        type: 'silver_kada',
        color: '#d4dbe3',
      },
    },
  },
  LAB_MALE_TEMPLATE: {
    id: 'LAB_MALE_TEMPLATE',
    slug: 'lab-male-template',
    nickname: 'Male Template (Lab)',
    gender: 'male',
    template: 'male',
    tagline: null,
    likenessStatus: 'template_prototype',
    referenceDir: '',
    skinColor: '#c48d69',
    hairColor: '#24201f',
    eyeColor: '#2b3440',
    hairStyle: 'short_taper',
    proportions: BodyTemplateFactory.getBaseProportions('male'),
    facial: {
      faceWidth: 1.0,
      faceLength: 1.0,
      jawWidth: 0.95,
      chinLength: 1.0,
      eyeSpacing: 1.0,
      eyeSize: 1.0,
      browAngleDeg: 0,
      noseLength: 1.0,
      mouthWidth: 1.0,
    },
    clothing: {
      topStyle: 'athletic_tee',
      topColor: '#3a5a78',
      topAccentColor: '#2a4259',
      bottomStyle: 'joggers',
      bottomColor: '#232730',
      shoeStyle: 'sneaker',
      shoeColor: '#e4e7ec',
      shoeSoleColor: '#2f3540',
    },
    accessories: {},
  },
  LAB_FEMALE_TEMPLATE: {
    id: 'LAB_FEMALE_TEMPLATE',
    slug: 'lab-female-template',
    nickname: 'Female Template (Lab)',
    gender: 'female',
    template: 'female',
    tagline: null,
    likenessStatus: 'template_prototype',
    referenceDir: '',
    skinColor: '#cc9674',
    hairColor: '#241b18',
    eyeColor: '#3b2b22',
    hairStyle: 'layered_bob',
    proportions: BodyTemplateFactory.getBaseProportions('female'),
    facial: {
      faceWidth: 0.93,
      faceLength: 0.97,
      jawWidth: 0.82,
      chinLength: 0.95,
      eyeSpacing: 1.02,
      eyeSize: 1.08,
      browAngleDeg: 2,
      noseLength: 0.92,
      mouthWidth: 0.92,
    },
    clothing: {
      topStyle: 'athletic_tee',
      topColor: '#9c4c5f',
      topAccentColor: '#7a3747',
      bottomStyle: 'joggers',
      bottomColor: '#24262e',
      shoeStyle: 'sneaker',
      shoeColor: '#f0ece6',
      shoeSoleColor: '#3a3d46',
    },
    accessories: {},
  },
};
