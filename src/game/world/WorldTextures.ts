import * as THREE from 'three';

export interface WorldTextureSet {
  barkMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  dirtMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeCanvasTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Deterministic procedural PBR surface texture library shared across the island.
 * Zero external image fetches — works identically online and offline.
 */
export function createWorldTextures(): WorldTextureSet {
  const barkMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#5a402a';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 4) {
      const shade = seededNoise(x, 1, 11);
      ctx.fillStyle = shade > 0.55 ? 'rgba(116,84,56,0.45)' : 'rgba(38,24,14,0.45)';
      ctx.fillRect(x, 0, 2 + (shade > 0.7 ? 2 : 0), s);
    }
    for (let y = 0; y < s; y += 8) {
      for (let x = 0; x < s; x += 10) {
        const n = seededNoise(x, y, 29);
        ctx.fillStyle = n > 0.5 ? 'rgba(28,18,10,0.22)' : 'rgba(130,96,66,0.16)';
        ctx.fillRect(x, y, 5, 10);
      }
    }
  }, 1, 2);

  const asphaltMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#474c54';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1600; i++) {
      const x = Math.floor(seededNoise(i, 1, 3) * s);
      const y = Math.floor(seededNoise(i, 2, 7) * s);
      const n = seededNoise(i, 3, 13);
      ctx.fillStyle = n > 0.65 ? 'rgba(118,124,132,0.28)' : 'rgba(32,36,42,0.3)';
      ctx.fillRect(x, y, 2, 2);
    }
  }, 4, 4);

  const dirtMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#997a52';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1200; i++) {
      const x = Math.floor(seededNoise(i, 4, 17) * s);
      const y = Math.floor(seededNoise(i, 5, 23) * s);
      const n = seededNoise(i, 6, 31);
      ctx.fillStyle = n > 0.6 ? 'rgba(176,144,98,0.28)' : 'rgba(92,68,42,0.28)';
      ctx.fillRect(x, y, 3, 2);
    }
  }, 4, 4);

  const concreteMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#d9d2c4';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const x = Math.floor(seededNoise(i, 7, 41) * s);
      const y = Math.floor(seededNoise(i, 8, 43) * s);
      const n = seededNoise(i, 9, 47);
      ctx.fillStyle = n > 0.55 ? 'rgba(248,242,230,0.22)' : 'rgba(128,120,108,0.18)';
      ctx.fillRect(x, y, 4, 3);
    }
  }, 2, 2);

  const rockMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#75787b';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1000; i++) {
      const x = Math.floor(seededNoise(i, 10, 53) * s);
      const y = Math.floor(seededNoise(i, 11, 59) * s);
      const n = seededNoise(i, 12, 61);
      ctx.fillStyle = n > 0.6 ? 'rgba(148,148,142,0.3)' : 'rgba(64,66,70,0.32)';
      ctx.fillRect(x, y, 5, 4);
    }
  }, 2, 2);

  const foliageMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#336e36';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 650; i++) {
      const x = Math.floor(seededNoise(i, 13, 67) * s);
      const y = Math.floor(seededNoise(i, 14, 71) * s);
      const n = seededNoise(i, 15, 73);
      ctx.fillStyle =
        n > 0.7 ? 'rgba(98,158,72,0.42)' : n > 0.35 ? 'rgba(42,96,46,0.4)' : 'rgba(24,58,28,0.35)';
      ctx.beginPath();
      ctx.arc(x, y, 3 + n * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 2, 2);

  return {
    barkMap,
    asphaltMap,
    dirtMap,
    concreteMap,
    rockMap,
    foliageMap,
    dispose: () => {
      barkMap.dispose();
      asphaltMap.dispose();
      dirtMap.dispose();
      concreteMap.dispose();
      rockMap.dispose();
      foliageMap.dispose();
    },
  };
}
