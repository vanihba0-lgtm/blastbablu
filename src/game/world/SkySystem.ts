import * as THREE from 'three';
import { createSeededRandom, WORLD_CONFIG } from './WorldConfig';

export interface SkySystemBundle {
  group: THREE.Group;
  update: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Lightweight procedural tropical sky dome with gradient scattering,
 * subtle sun disc glow, and drifting stylized cloud clusters.
 */
export function createTropicalSky(): SkySystemBundle {
  const group = new THREE.Group();
  group.name = 'tropical_sky_system';

  const skyGeo = new THREE.SphereGeometry(680, 28, 18);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#2c6bb8') },
      uMidColor: { value: new THREE.Color('#77b4df') },
      uHorizonColor: { value: new THREE.Color('#d7ebf4') },
      uSunDir: { value: new THREE.Vector3(140, 190, 110).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.92, h));
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 42.0) * 0.55;
        col += vec3(1.0, 0.96, 0.88) * pow(sunAmt, 380.0) * 0.8;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'sky_dome';
  group.add(skyMesh);

  // Soft drifting cloud clusters (instanced low-poly puffs)
  const rand = createSeededRandom(WORLD_CONFIG.seed + 515);
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'sky_clouds';
  const puffGeo = new THREE.IcosahedronGeometry(12, 1);
  const puffMat = new THREE.MeshBasicMaterial({
    color: '#f2f7fb',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  const clouds: Array<{ mesh: THREE.Mesh; baseX: number; speed: number }> = [];
  for (let i = 0; i < 16; i++) {
    const puff = new THREE.Mesh(puffGeo, puffMat);
    const x = (rand() - 0.5) * 720;
    const y = 92 + rand() * 38;
    const z = (rand() - 0.5) * 720;
    const sx = 1.6 + rand() * 2.2;
    const sy = 0.42 + rand() * 0.25;
    const sz = 1.1 + rand() * 1.4;
    puff.position.set(x, y, z);
    puff.scale.set(sx, sy, sz);
    cloudGroup.add(puff);
    clouds.push({ mesh: puff, baseX: x, speed: 1.4 + rand() * 1.6 });
  }
  group.add(cloudGroup);

  const update = (timeSec: number) => {
    for (const c of clouds) {
      const span = 820;
      const wrapped = ((((c.baseX + timeSec * c.speed) + span * 0.5) % span) + span) % span;
      c.mesh.position.x = wrapped - span * 0.5;
    }
  };

  return {
    group,
    update,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      puffGeo.dispose();
      puffMat.dispose();
    },
  };
}
