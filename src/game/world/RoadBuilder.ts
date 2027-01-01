import * as THREE from 'three';
import { type CollisionWorld } from './CollisionWorld';
import { sampleIslandHeight } from './TerrainBuilder';
import { ISLAND_ROADS, type RoadDefinition } from './WorldConfig';

import { createWorldTextures } from './WorldTextures';

function buildRoadRibbon(road: RoadDefinition): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    road.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  );
  const length = curve.getLength();
  const divisions = Math.max(12, Math.round(length / 3.5));
  const halfW = road.width * 0.5;
  const yOffset = road.tier === 'primary' ? 0.16 : road.tier === 'secondary' ? 0.13 : 0.09;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= divisions; i++) {
    const t = i / divisions;
    const pt = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const perpX = -tangent.z;
    const perpZ = tangent.x;
    const mag = Math.hypot(perpX, perpZ) || 1;
    const nx = perpX / mag;
    const nz = perpZ / mag;

    const lx = pt.x + nx * halfW;
    const lz = pt.z + nz * halfW;
    const rx = pt.x - nx * halfW;
    const rz = pt.z - nz * halfW;

    const ly = sampleIslandHeight(lx, lz) + yOffset;
    const ry = sampleIslandHeight(rx, rz) + yOffset;
    positions.push(lx, ly, lz, rx, ry, rz);

    if (i < divisions) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface RoadNetworkBundle {
  group: THREE.Group;
  getSurfaceOffset: (x: number, z: number) => number;
  dispose: () => void;
}

export function createRoadNetwork(collision?: CollisionWorld): RoadNetworkBundle {
  const group = new THREE.Group();
  group.name = 'island_road_network';

  const geometries: THREE.BufferGeometry[] = [];
  const textures = typeof document !== 'undefined' ? createWorldTextures() : null;
  const mats: Record<RoadDefinition['tier'], THREE.MeshStandardMaterial> = {
    primary: new THREE.MeshStandardMaterial({
      color: textures ? '#a8aeb6' : '#474c54',
      map: textures?.asphaltMap ?? null,
      roughness: 0.92,
      metalness: 0.02,
    }),
    secondary: new THREE.MeshStandardMaterial({
      color: textures ? '#c6c9c4' : '#6b6d68',
      map: textures?.asphaltMap ?? null,
      roughness: 0.95,
      metalness: 0.02,
    }),
    trail: new THREE.MeshStandardMaterial({
      color: textures ? '#d4b88d' : '#9c7d54',
      map: textures?.dirtMap ?? null,
      roughness: 0.98,
      metalness: 0.0,
    }),
  };

  const polePositions: Array<{ x: number; y: number; z: number }> = [];
  const roadSamples: Array<{ x: number; z: number; halfW: number; yOffset: number }> = [];

  for (const road of ISLAND_ROADS) {
    const geo = buildRoadRibbon(road);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mats[road.tier]);
    mesh.name = `road_${road.id}`;
    mesh.receiveShadow = true;
    group.add(mesh);

    const curve = new THREE.CatmullRomCurve3(
      road.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    );
    const yOff = road.tier === 'primary' ? 0.16 : road.tier === 'secondary' ? 0.13 : 0.09;
    const sampleCount = Math.max(8, Math.ceil(curve.getLength() / 3.0));
    for (let s = 0; s <= sampleCount; s++) {
      const pt = curve.getPoint(s / sampleCount);
      roadSamples.push({ x: pt.x, z: pt.z, halfW: road.width * 0.54, yOffset: yOff });
    }

    // Place roadside utility poles along primary & secondary roads
    if (road.tier !== 'trail') {
      const count = Math.max(2, Math.floor(curve.getLength() / 22));
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const pt = curve.getPoint(t);
        const tan = curve.getTangent(t);
        const nx = -tan.z;
        const nz = tan.x;
        const mag = Math.hypot(nx, nz) || 1;
        const px = pt.x + (nx / mag) * (road.width * 0.5 + 1.6);
        const pz = pt.z + (nz / mag) * (road.width * 0.5 + 1.6);
        const py = sampleIslandHeight(px, pz);
        if (py > 0.5) {
          polePositions.push({ x: px, y: py, z: pz });
        }
      }
    }
  }

  // Instanced utility poles (single draw call for the whole island)
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: '#5c554c', roughness: 0.9 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, polePositions.length);
  poles.name = 'road_utility_poles';
  poles.castShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < polePositions.length; i++) {
    const p = polePositions[i];
    dummy.position.set(p.x, p.y + 3.1, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    collision?.addCylinder(`pole_${i}`, p.x, p.z, 0.22, p.y, p.y + 6.2);
  }
  poles.instanceMatrix.needsUpdate = true;
  group.add(poles);

  const getSurfaceOffset = (x: number, z: number): number => {
    let maxOff = 0;
    for (let i = 0; i < roadSamples.length; i++) {
      const s = roadSamples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz <= s.halfW * s.halfW && s.yOffset > maxOff) {
        maxOff = s.yOffset;
      }
    }
    return maxOff;
  };

  return {
    group,
    getSurfaceOffset,
    dispose: () => {
      for (const g of geometries) g.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      poleGeo.dispose();
      poleMat.dispose();
      textures?.dispose();
    },
  };
}
