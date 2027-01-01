import * as THREE from 'three';

export interface StarterWeaponConfig {
  readonly id: string;
  readonly name: string;
  /** Moderate gameplay range tuned for visible island encounters (metres). */
  readonly maxRange: number;
  /** Minimum interval between shots per player (milliseconds). */
  readonly cooldownMs: number;
  readonly tracerDurationSec: number;
  readonly impactDurationSec: number;
}

export const STARTER_WEAPON_CONFIG: StarterWeaponConfig = {
  id: 'bb_starter_blaster',
  name: 'PULSE CARBINE',
  maxRange: 55,
  cooldownMs: 240,
  tracerDurationSec: 0.085,
  impactDurationSec: 0.16,
} as const;

export interface WeaponFireEvent {
  shotId: string;
  shooterId: string;
  originX: number;
  originY: number;
  originZ: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  maxRange: number;
  ts: number;
}

/**
 * Clean interface for future Kittu entities so validated hits plug in cleanly
 * without modifying the weapon system or networking layer.
 */
export interface KittuHitTarget {
  kittuId: string;
  typeId: string;
  pointValue: number;
  position: THREE.Vector3;
  hitRadius: number;
  onValidatedHit?: (shooterId: string, shotId: string) => void;
}

export interface StarterWeaponModel {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  dispose: () => void;
}

/**
 * Lightweight stylized fictional starter weapon model attached to the player's
 * right hand bone (Arbhit GLB) or side-grip offset (capsule placeholders).
 */
export function createStarterWeaponMesh(): StarterWeaponModel {
  const group = new THREE.Group();
  group.name = 'STARTER_WEAPON';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const receiverMat = track(
    new THREE.MeshStandardMaterial({ color: '#1b2230', roughness: 0.45, metalness: 0.65 }),
  );
  const shroudMat = track(
    new THREE.MeshStandardMaterial({ color: '#2b4780', roughness: 0.4, metalness: 0.55 }),
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: '#56d9ff',
      emissive: '#326bff',
      emissiveIntensity: 0.85,
      roughness: 0.25,
    }),
  );

  // Main body receiver
  const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.11, 0.42)), receiverMat);
  body.position.set(0, 0.02, 0.16);
  body.castShadow = true;
  group.add(body);

  // Upper barrel shroud
  const shroud = new THREE.Mesh(track(new THREE.BoxGeometry(0.062, 0.06, 0.34)), shroudMat);
  shroud.position.set(0, 0.075, 0.22);
  group.add(shroud);

  // Barrel tip
  const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.022, 0.18, 8)), receiverMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, 0.43);
  group.add(barrel);

  // Glowing side energy rail
  const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.082, 0.018, 0.26)), accentMat);
  rail.position.set(0, 0.04, 0.21);
  group.add(rail);

  // Grip
  const grip = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.14, 0.08)), receiverMat);
  grip.position.set(0, -0.07, 0.03);
  grip.rotation.x = 0.22;
  group.add(grip);

  // Exact muzzle attachment node for synchronized tracer & flash origin
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'WEAPON_MUZZLE';
  muzzlePoint.position.set(0, 0.04, 0.54);
  group.add(muzzlePoint);

  return {
    group,
    muzzlePoint,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Host/server-authoritative validator for weapon firing events.
 * Prevents duplicate shot IDs, NaN/infinite vectors, excessive range, and rapid-fire spoofing.
 */
export class WeaponFireValidator {
  private lastShotTs = new Map<string, number>();
  private seenShotIds = new Set<string>();
  private config: StarterWeaponConfig;

  constructor(config: StarterWeaponConfig = STARTER_WEAPON_CONFIG) {
    this.config = config;
  }

  validate(event: WeaponFireEvent, knownPlayerIds?: Set<string>): { accepted: boolean; reason?: string } {
    if (!event.shotId || !event.shooterId) {
      return { accepted: false, reason: 'Missing shotId or shooterId.' };
    }
    if (knownPlayerIds && !knownPlayerIds.has(event.shooterId)) {
      return { accepted: false, reason: 'Unknown shooter.' };
    }
    if (this.seenShotIds.has(event.shotId)) {
      return { accepted: false, reason: 'Duplicate shot ID.' };
    }
    for (const v of [
      event.originX,
      event.originY,
      event.originZ,
      event.dirX,
      event.dirY,
      event.dirZ,
      event.maxRange,
      event.ts,
    ]) {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        return { accepted: false, reason: 'Non-finite shot parameters.' };
      }
    }
    const dirLen = Math.hypot(event.dirX, event.dirY, event.dirZ);
    if (dirLen < 0.9 || dirLen > 1.1) {
      return { accepted: false, reason: 'Invalid direction vector.' };
    }
    if (event.maxRange <= 0 || event.maxRange > this.config.maxRange) {
      return { accepted: false, reason: `Range exceeds weapon limit (${this.config.maxRange}m).` };
    }
    const prevTs = this.lastShotTs.get(event.shooterId) ?? 0;
    // Allow tiny jitter tolerance (15ms) while blocking rapid-fire exploits
    if (prevTs > 0 && event.ts - prevTs < this.config.cooldownMs - 15) {
      return { accepted: false, reason: 'Weapon still on cooldown.' };
    }

    this.lastShotTs.set(event.shooterId, event.ts);
    this.seenShotIds.add(event.shotId);
    if (this.seenShotIds.size > 2000) {
      const oldest = this.seenShotIds.values().next().value;
      if (oldest) this.seenShotIds.delete(oldest);
    }
    return { accepted: true };
  }

  removePlayer(playerId: string): void {
    this.lastShotTs.delete(playerId);
  }
}

export interface ActiveShotVisual {
  line: THREE.Line;
  impact: THREE.Mesh;
  remainingSec: number;
  dispose: () => void;
}

/**
 * Pure ray-vs-sphere hit test against future Kittu targets along the exact firing ray.
 */
export function findClosestKittuHit(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxRange: number,
  targets: readonly KittuHitTarget[],
): { target: KittuHitTarget; distance: number; hitPoint: THREE.Vector3 } | null {
  let bestDist = maxRange;
  let bestTarget: KittuHitTarget | null = null;

  for (const t of targets) {
    const ocX = origin.x - t.position.x;
    const ocY = origin.y - t.position.y;
    const ocZ = origin.z - t.position.z;
    const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
    const c = ocX * ocX + ocY * ocY + ocZ * ocZ - t.hitRadius * t.hitRadius;
    const disc = b * b - c;
    if (disc < 0) continue;
    const dist = -b - Math.sqrt(disc);
    if (dist >= 0 && dist < bestDist) {
      bestDist = dist;
      bestTarget = t;
    }
  }

  if (!bestTarget) return null;
  return {
    target: bestTarget,
    distance: bestDist,
    hitPoint: origin.clone().addScaledVector(dir, bestDist),
  };
}

export function createShotVisual(
  start: THREE.Vector3,
  end: THREE.Vector3,
  durationSec = STARTER_WEAPON_CONFIG.tracerDurationSec,
): ActiveShotVisual {
  const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
  const mat = new THREE.LineBasicMaterial({ color: '#7ce8ff', transparent: true, opacity: 0.95 });
  const line = new THREE.Line(geo, mat);

  const impactGeo = new THREE.SphereGeometry(0.14, 8, 8);
  const impactMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 });
  const impact = new THREE.Mesh(impactGeo, impactMat);
  impact.position.copy(end);

  return {
    line,
    impact,
    remainingSec: durationSec,
    dispose: () => {
      geo.dispose();
      mat.dispose();
      impactGeo.dispose();
      impactMat.dispose();
    },
  };
}
