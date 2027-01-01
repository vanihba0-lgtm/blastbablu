import * as THREE from 'three';

export interface WorldTextureSet {
  barkMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  dirtMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
  grassGroundMap: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  woodGrainMap: THREE.CanvasTexture;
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

  // Neutral-bright organic vegetation ground texture (multiplied with vertex colors)
  // Creates the impression of natural grass coverage, dark/light dots & subtle soil patches
  const grassGroundMap = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#cfd4c8';
    ctx.fillRect(0, 0, s, s);
    // Soft irregular soil/moss patches
    for (let i = 0; i < 160; i++) {
      const x = seededNoise(i, 21, 83) * s;
      const y = seededNoise(i, 22, 89) * s;
      const r = 6 + seededNoise(i, 23, 97) * 18;
      const n = seededNoise(i, 24, 101);
      ctx.fillStyle =
        n > 0.72
          ? 'rgba(182,196,158,0.28)'
          : n > 0.42
            ? 'rgba(130,148,118,0.24)'
            : 'rgba(148,128,104,0.22)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine dark-green & lighter-green organic dots / blade speckles
    for (let i = 0; i < 4200; i++) {
      const x = seededNoise(i, 25, 103) * s;
      const y = seededNoise(i, 26, 107) * s;
      const n = seededNoise(i, 27, 109);
      const w = 1 + (n > 0.7 ? 1.5 : 0.6);
      const h = 1.5 + n * 2.2;
      ctx.fillStyle =
        n > 0.75
          ? 'rgba(218,236,192,0.42)'
          : n > 0.42
            ? 'rgba(104,128,92,0.38)'
            : n > 0.16
              ? 'rgba(58,82,52,0.42)'
              : 'rgba(132,110,82,0.3)';
      ctx.fillRect(x, y, w, h);
    }
  }, 42, 42);

  // Subtle weathered plaster with mottling & bottom dampness variation
  const plasterMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#ebe6dc';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      const x = seededNoise(i, 31, 113) * s;
      const y = seededNoise(i, 32, 127) * s;
      const r = 4 + seededNoise(i, 33, 131) * 14;
      const n = seededNoise(i, 34, 137);
      ctx.fillStyle = n > 0.52 ? 'rgba(255,252,244,0.16)' : 'rgba(138,126,110,0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine grit speckles
    for (let i = 0; i < 900; i++) {
      const x = Math.floor(seededNoise(i, 35, 139) * s);
      const y = Math.floor(seededNoise(i, 36, 149) * s);
      const n = seededNoise(i, 37, 151);
      ctx.fillStyle = n > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(92,82,68,0.12)';
      ctx.fillRect(x, y, 2, 2);
    }
    // Subtle lower-wall dust/weathering gradient
    const grad = ctx.createLinearGradient(0, s * 0.65, 0, s);
    grad.addColorStop(0, 'rgba(92,78,60,0)');
    grad.addColorStop(1, 'rgba(84,70,54,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, s * 0.65, s, s * 0.35);
  }, 1, 1);

  // Terracotta / clay roof tile courses with subtle shade variation
  const roofTileMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#9c4c34';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 8;
    const rh = s / rows;
    const cw = s / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const n = seededNoise(c, r, 163);
        ctx.fillStyle =
          n > 0.68
            ? 'rgba(196,104,70,0.45)'
            : n > 0.32
              ? 'rgba(148,68,46,0.35)'
              : 'rgba(96,42,30,0.45)';
        ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
        ctx.fillStyle = 'rgba(42,18,12,0.25)';
        ctx.fillRect(c * cw, (r + 1) * rh - 2, cw, 2);
      }
    }
  }, 2, 2);

  // Natural weathered wood grain / plank texture
  const woodGrainMap = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#7e5a3a';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      ctx.fillStyle = 'rgba(44,28,16,0.28)';
      ctx.fillRect(0, y, s, 2);
      for (let i = 0; i < 6; i++) {
        const n = seededNoise(i, y, 173);
        ctx.fillStyle = n > 0.5 ? 'rgba(162,122,82,0.22)' : 'rgba(62,40,24,0.2)';
        ctx.fillRect(0, y + 2 + i * 2, s, 2);
      }
    }
  }, 1, 1);

  return {
    barkMap,
    asphaltMap,
    dirtMap,
    concreteMap,
    rockMap,
    foliageMap,
    grassGroundMap,
    plasterMap,
    roofTileMap,
    woodGrainMap,
    dispose: () => {
      barkMap.dispose();
      asphaltMap.dispose();
      dirtMap.dispose();
      concreteMap.dispose();
      rockMap.dispose();
      foliageMap.dispose();
      grassGroundMap.dispose();
      plasterMap.dispose();
      roofTileMap.dispose();
      woodGrainMap.dispose();
    },
  };
}
