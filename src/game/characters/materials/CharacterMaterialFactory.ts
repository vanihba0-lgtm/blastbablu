import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';

export interface CharacterMaterialSet {
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  topFabric: THREE.MeshStandardMaterial;
  topAccent: THREE.MeshStandardMaterial;
  bottomFabric: THREE.MeshStandardMaterial;
  shoeBody: THREE.MeshStandardMaterial;
  shoeSole: THREE.MeshStandardMaterial;
  eyeSclera: THREE.MeshStandardMaterial;
  eyeIris: THREE.MeshStandardMaterial;
  eyelash: THREE.MeshStandardMaterial;
  lip: THREE.MeshStandardMaterial;
  capFabric?: THREE.MeshStandardMaterial;
  capBadge?: THREE.MeshStandardMaterial;
  beadedBracelet?: THREE.MeshStandardMaterial;
  silverMetal?: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createCapBadgeTexture(numberText: string, bgHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 160);

  ctx.fillStyle = '#f4f6f2';
  ctx.font = '900 104px "Arial Black", Impact, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numberText, 128, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEyeIrisTexture(irisHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = irisHex;
  ctx.fillRect(0, 0, 128, 128);

  // Pupil
  ctx.fillStyle = '#0c0908';
  ctx.beginPath();
  ctx.arc(64, 64, 28, 0, Math.PI * 2);
  ctx.fill();

  // Anime specular catchlight
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(48, 46, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(78, 78, 5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClogTexture(baseHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#3c4036';
  for (let y = 24; y <= 104; y += 26) {
    for (let x = 24; x <= 104; x += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates reusable PBR-style materials for skin, hair, fabric, rubber,
 * shoes, metal, accessories, and eyes.
 */
export class CharacterMaterialFactory {
  static create(def: CharacterDefinition): CharacterMaterialSet {
    const disposables: Array<{ dispose: () => void }> = [];

    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const skin = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.skinColor),
        roughness: 0.58,
        metalness: 0.02,
      }),
    );

    const hair = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.hairColor),
        roughness: 0.68,
        metalness: 0.06,
      }),
    );

    const topFabric = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.clothing.topColor),
        roughness: 0.86,
        metalness: 0.02,
      }),
    );

    const topAccent = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.clothing.topAccentColor),
        roughness: 0.82,
        metalness: 0.03,
      }),
    );

    const bottomFabric = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.clothing.bottomColor),
        roughness: 0.88,
        metalness: 0.03,
      }),
    );

    const clogTex = def.clothing.shoeStyle === 'clog' ? createClogTexture(def.clothing.shoeColor) : null;
    if (clogTex) track(clogTex);

    const shoeBody = track(
      new THREE.MeshStandardMaterial({
        map: clogTex ?? null,
        color: clogTex ? 0xffffff : new THREE.Color(def.clothing.shoeColor),
        roughness: 0.52,
        metalness: 0.04,
      }),
    );

    const shoeSole = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.clothing.shoeSoleColor),
        roughness: 0.86,
        metalness: 0.02,
      }),
    );

    const eyeSclera = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f7f7f5'),
        roughness: 0.2,
        metalness: 0.0,
      }),
    );

    const irisTex = createEyeIrisTexture(def.eyeColor);
    if (irisTex) track(irisTex);

    const eyeIris = track(
      new THREE.MeshStandardMaterial({
        map: irisTex ?? null,
        color: irisTex ? 0xffffff : new THREE.Color(def.eyeColor),
        roughness: 0.12,
        metalness: 0.05,
      }),
    );

    const eyelash = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#120f0f'),
        roughness: 0.65,
        metalness: 0.02,
      }),
    );

    const lip = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.skinColor).multiplyScalar(0.74),
        roughness: 0.52,
        metalness: 0.02,
      }),
    );

    let capFabric: THREE.MeshStandardMaterial | undefined;
    let capBadge: THREE.MeshStandardMaterial | undefined;
    if (def.accessories.cap) {
      capFabric = track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(def.accessories.cap.color),
          roughness: 0.78,
          metalness: 0.03,
        }),
      );
      const badgeTex = createCapBadgeTexture(
        def.accessories.cap.numberText,
        def.accessories.cap.color,
      );
      if (badgeTex) track(badgeTex);
      capBadge = track(
        new THREE.MeshStandardMaterial({
          map: badgeTex ?? null,
          color: badgeTex ? 0xffffff : new THREE.Color(def.accessories.cap.color),
          roughness: 0.76,
          metalness: 0.03,
        }),
      );
    }

    let beadedBracelet: THREE.MeshStandardMaterial | undefined;
    if (def.accessories.leftWrist) {
      beadedBracelet = track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(def.accessories.leftWrist.color),
          roughness: 0.28,
          metalness: 0.15,
        }),
      );
    }

    let silverMetal: THREE.MeshStandardMaterial | undefined;
    if (def.accessories.rightWrist) {
      silverMetal = track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(def.accessories.rightWrist.color),
          roughness: 0.18,
          metalness: 0.94,
        }),
      );
    }

    return {
      skin,
      hair,
      topFabric,
      topAccent,
      bottomFabric,
      shoeBody,
      shoeSole,
      eyeSclera,
      eyeIris,
      eyelash,
      lip,
      capFabric,
      capBadge,
      beadedBracelet,
      silverMetal,
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
    };
  }
}
