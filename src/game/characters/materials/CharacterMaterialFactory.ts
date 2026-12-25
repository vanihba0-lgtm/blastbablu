import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';

export interface CharacterMaterialSet {
  skin: THREE.MeshStandardMaterial;
  faceSkin: THREE.MeshStandardMaterial;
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

/**
 * Generates a 512x512 UV-mapped face skin texture with warm natural medium-brown
 * base, subtle cheek & nose-bridge warmth, soft lip-corner shading, and ultra-subtle
 * trimmed jaw/chin stubble (never darkening the lower face).
 */
function createFaceSkinTexture(baseHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle warm cheek & nose-bridge blush
  const addGlow = (cx: number, cy: number, r: number, color: string) => {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  };

  // Remember: Canvas y = 0 is top (v=1 forehead), y = 512 is bottom (v=0 chin)
  addGlow(168, 282, 52, 'rgba(205, 105, 78, 0.14)');
  addGlow(344, 282, 52, 'rgba(205, 105, 78, 0.14)');
  addGlow(256, 265, 28, 'rgba(210, 115, 85, 0.12)');

  // Ultra-subtle trimmed jawline & chin stubble along bottom jaw edge (y = 385..445)
  ctx.fillStyle = 'rgba(24, 16, 12, 0.14)';
  for (let i = 0; i < 480; i++) {
    const t = (i / 480) * Math.PI;
    const jx = 256 + Math.cos(t) * (92 + (i % 11));
    const jy = 388 + Math.sin(t) * 56 + (i % 7);
    ctx.fillRect(jx, jy, 1.4, 1.4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a crisp 512x512 planar-mapped iris texture with dark-brown radial
 * fibers, outer limbal ring, deep black pupil, and dual anime catchlights.
 */
function createIrisTexture(irisHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = 256;
  const cy = 256;

  // Outer limbal ring
  ctx.fillStyle = '#140c09';
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fill();

  // Rich warm dark-brown iris gradient
  const irisGrad = ctx.createRadialGradient(cx, cy, 55, cx, cy, 236);
  irisGrad.addColorStop(0, '#5a3825');
  irisGrad.addColorStop(0.55, irisHex);
  irisGrad.addColorStop(1, '#180f0b');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.fill();

  // Crisp pupil
  ctx.fillStyle = '#090707';
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fill();

  // Dual anime specular catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 72, cy - 76, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx + 68, cy + 68, 22, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

function createClogTexture(baseHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#40443a';
  for (let y = 24; y <= 104; y += 26) {
    for (let x = 24; x <= 104; x += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates PBR-style materials for skin, face, hair, fabric, shoes,
 * metal, accessories, and separated sclera + iris eyes.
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
        roughness: 0.56,
        metalness: 0.02,
      }),
    );

    const faceTex = createFaceSkinTexture(def.skinColor);
    if (faceTex) track(faceTex);

    const faceSkin = track(
      new THREE.MeshStandardMaterial({
        map: faceTex ?? null,
        color: faceTex ? 0xffffff : new THREE.Color(def.skinColor),
        roughness: 0.54,
        metalness: 0.02,
      }),
    );

    const hair = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.hairColor),
        roughness: 0.62,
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
        metalness: 0.02,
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
        color: new THREE.Color('#f7f6f4'),
        roughness: 0.18,
        metalness: 0.0,
      }),
    );

    const irisTex = createIrisTexture(def.eyeColor);
    if (irisTex) track(irisTex);

    const eyeIris = track(
      new THREE.MeshStandardMaterial({
        map: irisTex ?? null,
        color: irisTex ? 0xffffff : new THREE.Color(def.eyeColor),
        roughness: 0.12,
        metalness: 0.04,
      }),
    );

    const eyelash = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#141010'),
        roughness: 0.6,
        metalness: 0.02,
      }),
    );

    const lip = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.skinColor).multiplyScalar(0.8),
        roughness: 0.46,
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
          roughness: 0.25,
          metalness: 0.18,
        }),
      );
    }

    let silverMetal: THREE.MeshStandardMaterial | undefined;
    if (def.accessories.rightWrist) {
      silverMetal = track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(def.accessories.rightWrist.color),
          roughness: 0.16,
          metalness: 0.94,
        }),
      );
    }

    return {
      skin,
      faceSkin,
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
