import * as THREE from 'three';

export interface BoxCollider {
  kind: 'box';
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface CylinderCollider {
  kind: 'cylinder';
  id: string;
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
}

export type StaticCollider = BoxCollider | CylinderCollider;

export interface DynamicProp {
  id: string;
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  radius: number;
  halfHeight: number;
  mass: number;
}

/**
 * Spatial collision registry for static world geometry (buildings, walls, tree trunks,
 * rocks, utility poles, ruins), dynamic pushable props, and player-vs-player capsules.
 *
 * Uses a lightweight coarse spatial grid (cell size 24m) so per-frame player checks
 * only touch a handful of nearby colliders rather than iterating the whole island.
 */
export class CollisionWorld {
  private readonly cellSize = 24;
  private grid = new Map<string, StaticCollider[]>();
  private boxes: BoxCollider[] = [];
  private cylinders: CylinderCollider[] = [];
  private props: DynamicProp[] = [];

  private cellKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private insertIntoGrid(collider: StaticCollider, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const x0 = Math.floor(minX / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const z0 = Math.floor(minZ / this.cellSize);
    const z1 = Math.floor(maxZ / this.cellSize);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = this.cellKey(cx, cz);
        let bucket = this.grid.get(key);
        if (!bucket) {
          bucket = [];
          this.grid.set(key, bucket);
        }
        bucket.push(collider);
      }
    }
  }

  addBox(id: string, centerX: number, centerZ: number, sizeX: number, sizeZ: number, minY: number, maxY: number): void {
    const c: BoxCollider = {
      kind: 'box',
      id,
      minX: centerX - sizeX * 0.5,
      maxX: centerX + sizeX * 0.5,
      minZ: centerZ - sizeZ * 0.5,
      maxZ: centerZ + sizeZ * 0.5,
      minY,
      maxY,
    };
    this.boxes.push(c);
    this.insertIntoGrid(c, c.minX, c.maxX, c.minZ, c.maxZ);
  }

  addCylinder(id: string, x: number, z: number, radius: number, minY: number, maxY: number): void {
    const c: CylinderCollider = {
      kind: 'cylinder',
      id,
      x,
      z,
      radius,
      minY,
      maxY,
    };
    this.cylinders.push(c);
    this.insertIntoGrid(c, x - radius, x + radius, z - radius, z + radius);
  }

  addDynamicProp(prop: DynamicProp): void {
    this.props.push(prop);
  }

  getStats(): { boxes: number; cylinders: number; props: number } {
    return {
      boxes: this.boxes.length,
      cylinders: this.cylinders.length,
      props: this.props.length,
    };
  }

  private getNearby(x: number, z: number, radius: number): StaticCollider[] {
    const x0 = Math.floor((x - radius) / this.cellSize);
    const x1 = Math.floor((x + radius) / this.cellSize);
    const z0 = Math.floor((z - radius) / this.cellSize);
    const z1 = Math.floor((z + radius) / this.cellSize);
    const seen = new Set<StaticCollider>();
    const out: StaticCollider[] = [];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const bucket = this.grid.get(this.cellKey(cx, cz));
        if (!bucket) continue;
        for (const col of bucket) {
          if (!seen.has(col)) {
            seen.add(col);
            out.push(col);
          }
        }
      }
    }
    return out;
  }

  /**
   * Resolves horizontal capsule collisions against nearby static world geometry.
   * Returns adjusted (x, z) and whether any collision occurred.
   */
  resolveStaticCollisions(
    x: number,
    y: number,
    z: number,
    playerRadius: number,
    playerHeight: number,
  ): { x: number; z: number; collided: boolean } {
    let rx = x;
    let rz = z;
    let collided = false;
    const nearby = this.getNearby(rx, rz, playerRadius + 4);

    // 2 solver iterations handle corners cleanly without jitter
    for (let iter = 0; iter < 2; iter++) {
      for (const col of nearby) {
        if (y + playerHeight <= col.minY + 0.05 || y >= col.maxY - 0.05) continue;

        if (col.kind === 'box') {
          const closestX = Math.max(col.minX, Math.min(rx, col.maxX));
          const closestZ = Math.max(col.minZ, Math.min(rz, col.maxZ));
          const dx = rx - closestX;
          const dz = rz - closestZ;
          const distSq = dx * dx + dz * dz;

          if (distSq < playerRadius * playerRadius) {
            collided = true;
            if (distSq > 1e-8) {
              const dist = Math.sqrt(distSq);
              const push = playerRadius - dist;
              rx += (dx / dist) * push;
              rz += (dz / dist) * push;
            } else {
              // Inside box center fallback: push out along nearest face
              const toLeft = rx - col.minX;
              const toRight = col.maxX - rx;
              const toBack = rz - col.minZ;
              const toFront = col.maxZ - rz;
              const m = Math.min(toLeft, toRight, toBack, toFront);
              if (m === toLeft) rx = col.minX - playerRadius;
              else if (m === toRight) rx = col.maxX + playerRadius;
              else if (m === toBack) rz = col.minZ - playerRadius;
              else rz = col.maxZ + playerRadius;
            }
          }
        } else {
          const dx = rx - col.x;
          const dz = rz - col.z;
          const minDist = playerRadius + col.radius;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            collided = true;
            if (distSq > 1e-8) {
              const dist = Math.sqrt(distSq);
              const push = minDist - dist;
              rx += (dx / dist) * push;
              rz += (dz / dist) * push;
            } else {
              rx += minDist;
            }
          }
        }
      }
    }

    return { x: rx, z: rz, collided };
  }

  /**
   * Resolves local player capsule against real remote player capsules.
   * Local-only soft separation prevents overlapping/stacking without teleporting remote peers.
   */
  resolveRemotePlayerCollisions(
    x: number,
    y: number,
    z: number,
    playerRadius: number,
    playerHeight: number,
    remotePlayers: ReadonlyArray<{ x: number; y: number; z: number }>,
  ): { x: number; z: number; collided: boolean } {
    let rx = x;
    let rz = z;
    let collided = false;
    const minDist = playerRadius * 2.05;

    for (const remote of remotePlayers) {
      if (Math.abs(y - remote.y) > playerHeight * 0.9) continue;
      const dx = rx - remote.x;
      const dz = rz - remote.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        collided = true;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = minDist - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          rx += minDist;
        }
      }
    }

    return { x: rx, z: rz, collided };
  }

  /**
   * Steps lightweight pushable props (crates/barrels) when bumped by the local player.
   */
  updateDynamicProps(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerVx: number,
    playerVz: number,
    playerRadius: number,
    getGroundHeight: (x: number, z: number) => number,
  ): void {
    const damping = Math.exp(-5.5 * dt);
    for (const p of this.props) {
      // Check bump from player
      if (Math.abs(playerY - (p.y - p.halfHeight)) < 1.6) {
        const dx = p.x - playerX;
        const dz = p.z - playerZ;
        const minDist = playerRadius + p.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist && distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;
          p.x += nx * overlap * 0.7;
          p.z += nz * overlap * 0.7;
          const pushSpeed = Math.max(1.2, Math.hypot(playerVx, playerVz) * 0.75) / p.mass;
          p.vx += nx * pushSpeed;
          p.vz += nz * pushSpeed;
        }
      }

      // Integrate velocity with friction
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.vx *= damping;
      p.vz *= damping;
      if (Math.abs(p.vx) < 0.02) p.vx = 0;
      if (Math.abs(p.vz) < 0.02) p.vz = 0;

      // Clamp against static colliders
      const resolved = this.resolveStaticCollisions(p.x, p.y - p.halfHeight, p.z, p.radius, p.halfHeight * 2);
      if (resolved.collided) {
        p.x = resolved.x;
        p.z = resolved.z;
        p.vx *= -0.25;
        p.vz *= -0.25;
      }

      // Gravity & terrain following
      const groundY = Math.max(0, getGroundHeight(p.x, p.z)) + p.halfHeight;
      if (p.y > groundY + 0.02) {
        p.vy -= 18 * dt;
        p.y += p.vy * dt;
      }
      if (p.y <= groundY) {
        p.y = groundY;
        p.vy = 0;
      }

      p.mesh.position.set(p.x, p.y, p.z);
    }
  }

  clear(): void {
    this.grid.clear();
    this.boxes = [];
    this.cylinders = [];
    this.props = [];
  }
}
