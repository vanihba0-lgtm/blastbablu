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
  eyeball: THREE.MeshStandardMaterial;
  eyelash: THREE.MeshStandardMaterial;
  lip: THREE.MeshStandardMaterial;
  capFabric?: THREE.MeshStandardMaterial;
  capBadge?: THREE.MeshStandardMaterial;
  beadedBracelet?: THREE.MeshStandardMaterial;
  silverMetal?: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Generates a 512x512 UV-mapped face texture with natural warm skin tone,
 * subtle cheek/nose warmth, soft under-eye depth, and light trimmed stubble
 * along the jawline, chin, and upper lip.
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

  // Subtle warm cheek & nose blush
  const addGlow = (cx: number, cy: number, r: number, color: string) => {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  };

  addGlow(165, 290, 55, 'rgba(185, 85, 65, 0.16)');
  addGlow(347, 290, 55, 'rgba(185, 85, 65, 0.16)');
  addGlow(256, 278, 32, 'rgba(195, 100, 75, 0.14)');

  // Subtle trimmed jawline, chin, and upper-lip stubble
  ctx.fillStyle = 'rgba(20, 14, 12, 0.22)';
  for (let i = 0; i < 650; i++) {
    const t = (i / 650) * Math.PI;
    const jx = 256 + Math.cos(t) * (95 + (i % 13));
    const jy = 330 + Math.sin(t) * 95 + (i % 9);
    ctx.fillRect(jx, jy, 1.8, 1.8);
  }
  // Upper-lip mustache stubble
  for (let x = 218; x <= 294; x += 3) {
    for (let y = 322; y <= 332; y += 3) {
      if ((x + y) % 2 === 0) {
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a 512x512 anime + semi-realistic eyeball texture with
 * clean warm sclera, dark-brown iris with radial fibers, pupil, and catchlights.
 */
function createEyeballTexture(irisHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Sclera
  ctx.fillStyle = '#f6f5f2';
  ctx.fillRect(0, 0, 512, 512);

  // Soft upper-lid ambient shadow across top of sclera
  const lidGrad = ctx.createLinearGradient(0, 140, 0, 230);
  lidGrad.addColorStop(0, 'rgba(60, 48, 45, 0.28)');
  lidGrad.addColorStop(1, 'rgba(60, 48, 45, 0)');
  ctx.fillStyle = lidGrad;
  ctx.fillRect(0, 140, 512, 95);

  const cx = 256;
  const cy = 256;

  // Outer iris limbal ring
  ctx.fillStyle = '#120b09';
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.fill();

  // Rich brown iris
  const irisGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 80);
  irisGrad.addColorStop(0, '#4d3020');
  irisGrad.addColorStop(0.65, irisHex);
  irisGrad.addColorStop(1, '#140c09');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.fill();

  // Crisp pupil
  ctx.fillStyle = '#090707';
  ctx.beginPath();
  ctx.arc(cx, cy, 36, 0, Math.PI * 2);
  ctx.fill();

  // Dual anime specular catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 24, cy - 26, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx + 24, cy + 24, 7, 0, Math.PI * 2);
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
 * metal, accessories, and detailed eyes.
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
        roughness: 0.64,
        metalness: 0.06,
      }),
    );

    const topFabric = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.clothing.topColor),
        roughness: 0.85,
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
        roughness: 0.86,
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

    const eyeTex = createEyeballTexture(def.eyeColor);
    if (eyeTex) track(eyeTex);

    const eyeball = track(
      new THREE.MeshStandardMaterial({
        map: eyeTex ?? null,
        color: 0xffffff,
        roughness: 0.14,
        metalness: 0.04,
      }),
    );

    const eyelash = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#120f0f'),
        roughness: 0.62,
        metalness: 0.02,
      }),
    );

    const lip = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.skinColor).multiplyScalar(0.76),
        roughness: 0.48,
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
      eyeball,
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
