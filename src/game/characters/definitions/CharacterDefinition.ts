import { type BodyProportions } from '../rig/HumanoidSkeletonFactory';

export type BodyTemplateKind = 'male' | 'female';
export type GenderAssignment = 'male' | 'female' | 'pending';
export type LikenessStatus = 'template_prototype' | 'pending_references' | 'references_ready' | 'approved';

export interface FacialParams {
  faceWidth: number;
  faceLength: number;
  jawWidth: number;
  chinLength: number;
  eyeSpacing: number;
  eyeSize: number;
  browAngleDeg: number;
  noseLength: number;
  mouthWidth: number;
}

export interface ClothingSpec {
  topStyle: 'hooded_henley_short_sleeve' | 'athletic_tee';
  topColor: string;
  topAccentColor: string;
  bottomStyle: 'joggers' | 'cargo_pants';
  bottomColor: string;
  shoeStyle: 'clog' | 'sneaker';
  shoeColor: string;
  shoeSoleColor: string;
}

export interface AccessorySpec {
  cap?: {
    color: string;
    visorColor: string;
    numberText: string;
  };
  leftWrist?: {
    type: 'beaded_bracelet';
    color: string;
  };
  rightWrist?: {
    type: 'silver_kada';
    color: string;
  };
}

export interface CharacterDefinition {
  id: string;
  slug: string;
  nickname: string;
  gender: GenderAssignment;
  template: BodyTemplateKind;
  tagline: string | null;
  likenessStatus: LikenessStatus;
  referenceDir: string;
  skinColor: string;
  hairColor: string;
  eyeColor: string;
  hairStyle: 'thick_swept' | 'short_taper' | 'layered_bob';
  proportions: BodyProportions;
  facial: FacialParams;
  clothing: ClothingSpec;
  accessories: AccessorySpec;
}

export interface RosterSlotSummary {
  playerId: string;
  nickname: string;
  gender: GenderAssignment;
  tagline: string | null;
  referenceDir: string;
  implemented: boolean;
  /** Distinct muted colour used for placeholder capsules until final 3D character models are built. */
  capsuleColor?: string;
}
