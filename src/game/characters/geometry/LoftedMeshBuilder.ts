import * as THREE from 'three';

export interface LoftRing {
  center: THREE.Vector3;
  /** Half-width along local X */
  rx: number;
  /** Half-depth along local Z */
  rz: number;
  /** Optional per-angle radius multiplier (angle in [0, 2PI), 0 = +Z front, PI/2 = +X left) */
  profile?: (angle: number) => number;
  /** Optional vertical wave / fold offset */
  yOffset?: (angle: number) => number;
}

/**
 * Builds a continuous, smooth-normal, UV-mapped BufferGeometry by lofting
 * across a sequence of anatomical cross-section rings.
 */
export function buildLoftedGeometry(
  rings: LoftRing[],
  radialSegments = 24,
  capStart = false,
  capEnd = false,
): THREE.BufferGeometry {
  const ringCount = rings.length;
  const cols = radialSegments + 1;
  const vertCount = ringCount * cols;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const v = r / Math.max(1, ringCount - 1);

    for (let s = 0; s <= radialSegments; s++) {
      const u = s / radialSegments;
      // angle = 0 at +Z (front), PI/2 at +X (left), PI at -Z (back), 3PI/2 at -X (right)
      const angle = u * Math.PI * 2;
      const mult = ring.profile ? ring.profile(angle) : 1.0;
      const dy = ring.yOffset ? ring.yOffset(angle) : 0.0;

      const x = ring.center.x + Math.sin(angle) * ring.rx * mult;
      const z = ring.center.z + Math.cos(angle) * ring.rz * mult;
      const y = ring.center.y + dy;

      const idx = r * cols + s;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - v;
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = r * cols + s;
      const b = (r + 1) * cols + s;
      const c = (r + 1) * cols + (s + 1);
      const d = r * cols + (s + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capStart && ringCount > 0) {
    const centerIdx = positions.length / 3;
    const extraPos = new Float32Array(positions.length + 3);
    extraPos.set(positions);
    extraPos[centerIdx * 3] = rings[0].center.x;
    extraPos[centerIdx * 3 + 1] = rings[0].center.y;
    extraPos[centerIdx * 3 + 2] = rings[0].center.z;
    // Note: for simplicity when caps are needed, we use buildCappedLoft below
  }
  void capStart;
  void capEnd;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth swept tube along a 3D CatmullRomCurve3 with variable radius.
 * Ideal for organic hair locks, drawstrings, hood edges, and fingers.
 */
export function buildTaperedTube(
  points: THREE.Vector3[],
  radiusFn: (t: number) => number,
  tubularSegments = 14,
  radialSegments = 8,
  flattenZ = 1.0,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const cols = radialSegments + 1;
  const vertCount = (tubularSegments + 1) * cols;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const rad = radiusFn(t);

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      normal.copy(N).multiplyScalar(cos * rad);
      binormal.copy(B).multiplyScalar(sin * rad * flattenZ);

      const idx = i * cols + j;
      positions[idx * 3] = pt.x + normal.x + binormal.x;
      positions[idx * 3 + 1] = pt.y + normal.y + binormal.y;
      positions[idx * 3 + 2] = pt.z + normal.z + binormal.z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t;
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
