import * as THREE from 'three';
import { createSeededRandom } from '../world/WorldConfig';

export interface SpaceEnvironmentBundle {
  group: THREE.Group;
  entryGlow: THREE.Mesh;
  update: (timeSec: number, entryFactor: number, incidentFactor: number) => void;
  dispose: () => void;
}

/**
 * Dark, vast, mysterious deep-space environment for Scenes 01–03.
 * Avoids oversaturated rainbow galaxies — sticks to deep blue-black void,
 * sharp distant stars, and subtle atmospheric nebulae.
 */
export function createSpaceEnvironment(): SpaceEnvironmentBundle {
  const group = new THREE.Group();
  group.name = 'cinematic_space_environment';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  // Deep starfield
  const rand = createSeededRandom(994411);
  const starCount = 1600;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 120 + rand() * 340;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = rand();
    const bright = 0.55 + rand() * 0.45;
    starCol[i * 3] = (tint > 0.7 ? 0.78 : 0.92) * bright;
    starCol[i * 3 + 1] = (tint > 0.4 ? 0.88 : 0.84) * bright;
    starCol[i * 3 + 2] = 1.0 * bright;
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = track(
    new THREE.PointsMaterial({
      size: 1.15,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  // Subtle distant dark blue-violet nebula veil
  const nebGeo = track(new THREE.SphereGeometry(280, 24, 18));
  const nebMat = track(
    new THREE.MeshBasicMaterial({
      color: '#071124',
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  const dome = new THREE.Mesh(nebGeo, nebMat);
  group.add(dome);

  // Atmospheric curvature horizon below the falling ship (revealed during entry)
  const planetGeo = track(new THREE.SphereGeometry(140, 32, 24));
  const planetMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0e2842',
      emissive: '#0c3558',
      emissiveIntensity: 0.28,
      roughness: 0.9,
    }),
  );
  const planet = new THREE.Mesh(planetGeo, planetMat);
  planet.position.set(0, -162, -95);
  group.add(planet);

  // Subtle blue-orange atmospheric friction shell around the spacecraft nose during fall
  const glowGeo = track(new THREE.SphereGeometry(7.2, 20, 16));
  const glowMat = track(
    new THREE.MeshBasicMaterial({
      color: '#56d9ff',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const entryGlow = new THREE.Mesh(glowGeo, glowMat);
  entryGlow.scale.set(1.0, 0.72, 1.55);
  group.add(entryGlow);

  // Subtle anomalous disturbance ring (never reveals aliens/enemies)
  const ringGeo = track(new THREE.TorusGeometry(9.2, 0.09, 8, 48));
  const ringMat = track(
    new THREE.MeshBasicMaterial({
      color: '#7457ff',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const anomalyRing = new THREE.Mesh(ringGeo, ringMat);
  group.add(anomalyRing);

  const update = (timeSec: number, entryFactor: number, incidentFactor: number) => {
    stars.rotation.y = timeSec * 0.008;
    stars.rotation.x = Math.sin(timeSec * 0.005) * 0.02;

    if (entryFactor > 0.01) {
      glowMat.color.set('#ff8f4a').lerp(new THREE.Color('#56d9ff'), 0.45);
      glowMat.opacity = Math.min(0.32, entryFactor * 0.34 * (0.86 + Math.sin(timeSec * 18) * 0.14));
      planet.position.y = -162 + entryFactor * 18;
    } else {
      glowMat.opacity = 0;
    }

    if (incidentFactor > 0.01) {
      ringMat.opacity = incidentFactor * (0.28 + Math.sin(timeSec * 9.5) * 0.14);
      const pulse = 0.92 + incidentFactor * 0.38 + Math.sin(timeSec * 6.0) * 0.08;
      anomalyRing.scale.setScalar(pulse);
      anomalyRing.rotation.x = timeSec * 1.4;
      anomalyRing.rotation.y = timeSec * 0.9;
    } else {
      ringMat.opacity = 0;
    }
  };

  return {
    group,
    entryGlow,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
