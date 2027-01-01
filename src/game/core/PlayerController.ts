import { type InputFrameState } from '../input/InputTypes';

export interface PlayerMovementConfig {
  moveSpeed: number;
  aimMoveSpeed: number;
  sprintMultiplier?: number;
  acceleration: number;
  deceleration: number;
  jumpVelocity: number;
  gravity: number;
  arenaHalfSize: number;
  minPitch: number;
  maxPitch: number;
  weaponCount: number;
  playerRadius?: number;
  playerHeight?: number;
  maxWalkableSlopeDeg?: number;
  stepDownHeight?: number;
  minGroundY?: number;
  spawnX?: number;
  spawnZ?: number;
  getGroundHeight?: (x: number, z: number) => number;
  resolveCollision?: (
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
  ) => { x: number; z: number; collided: boolean };
}

export const DEFAULT_PLAYER_MOVEMENT_CONFIG: PlayerMovementConfig = {
  moveSpeed: 6.5,
  aimMoveSpeed: 3.4,
  sprintMultiplier: 1.55,
  acceleration: 18,
  deceleration: 16,
  jumpVelocity: 7.4,
  gravity: 20,
  arenaHalfSize: 22,
  minPitch: -0.65,
  maxPitch: 0.72,
  weaponCount: 2,
  playerRadius: 0.42,
  playerHeight: 1.72,
  maxWalkableSlopeDeg: 42,
  stepDownHeight: 0.65,
  minGroundY: 0,
};

export interface PlayerStateSnapshot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  facingYaw: number;
  grounded: boolean;
  sprinting: boolean;
  slopeAngleDeg: number;
  aiming: boolean;
  shooting: boolean;
  weaponSlot: number;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
}

/**
 * Pure, frame-rate-independent third-person player simulation with proper gravity,
 * downhill terrain following, slope clamping/sliding, and pluggable static/PvP collision.
 * Shared identically by mobile (BATTLEGLYPH) and laptop (keyboard/mouse) players.
 */
export class PlayerController {
  private config: PlayerMovementConfig;
  private state: PlayerStateSnapshot;
  private reloadTimer = 0;

  constructor(config: PlayerMovementConfig = DEFAULT_PLAYER_MOVEMENT_CONFIG) {
    this.config = config;
    const sx = config.spawnX ?? 0;
    const sz = config.spawnZ ?? 4;
    const sy = this.sampleGround(sx, sz);
    this.state = {
      x: sx,
      y: sy,
      z: sz,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0.14,
      facingYaw: Math.PI,
      grounded: true,
      sprinting: false,
      slopeAngleDeg: 0,
      aiming: false,
      shooting: false,
      weaponSlot: 0,
      ammo: 12,
      maxAmmo: 12,
      reloading: false,
    };
  }

  private sampleGround(x: number, z: number): number {
    const minY = this.config.minGroundY ?? 0;
    return this.config.getGroundHeight ? Math.max(minY, this.config.getGroundHeight(x, z)) : minY;
  }

  private sampleSurfaceNormal(x: number, z: number): { nx: number; ny: number; nz: number; slopeDeg: number } {
    if (!this.config.getGroundHeight) {
      return { nx: 0, ny: 1, nz: 0, slopeDeg: 0 };
    }
    const eps = 0.35;
    const hL = this.sampleGround(x - eps, z);
    const hR = this.sampleGround(x + eps, z);
    const hD = this.sampleGround(x, z - eps);
    const hU = this.sampleGround(x, z + eps);
    const dx = (hR - hL) / (2 * eps);
    const dz = (hU - hD) / (2 * eps);
    const len = Math.hypot(-dx, 1, -dz) || 1;
    const nx = -dx / len;
    const ny = 1 / len;
    const nz = -dz / len;
    const slopeDeg = Math.acos(Math.max(-1, Math.min(1, ny))) * (180 / Math.PI);
    return { nx, ny, nz, slopeDeg };
  }

  getState(): Readonly<PlayerStateSnapshot> {
    return this.state;
  }

  reset(): void {
    this.reloadTimer = 0;
    const sx = this.config.spawnX ?? 0;
    const sz = this.config.spawnZ ?? 4;
    const sy = this.sampleGround(sx, sz);
    this.state = {
      x: sx,
      y: sy,
      z: sz,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0.14,
      facingYaw: Math.PI,
      grounded: true,
      sprinting: false,
      slopeAngleDeg: 0,
      aiming: false,
      shooting: false,
      weaponSlot: 0,
      ammo: 12,
      maxAmmo: 12,
      reloading: false,
    };
  }

  step(input: InputFrameState, rawDt: number): { firedShot: boolean; reloaded: boolean } {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    const s = this.state;
    const c = this.config;
    const radius = c.playerRadius ?? 0.42;
    const height = c.playerHeight ?? 1.72;
    const maxSlope = c.maxWalkableSlopeDeg ?? 42;
    const stepDown = c.stepDownHeight ?? 0.65;

    // Camera look (yaw/pitch)
    s.yaw -= input.lookDeltaX;
    s.pitch = Math.max(c.minPitch, Math.min(c.maxPitch, s.pitch + input.lookDeltaY));

    // Aim & weapon switch
    s.aiming = input.held.aim;
    if (input.weaponSwitchDelta !== 0) {
      const next = (s.weaponSlot + Math.sign(input.weaponSwitchDelta) + c.weaponCount) % c.weaponCount;
      s.weaponSlot = next;
    }

    // Surface normal at current position
    const normal = this.sampleSurfaceNormal(s.x, s.z);
    s.slopeAngleDeg = normal.slopeDeg;

    // Camera-relative horizontal movement
    const forwardX = -Math.sin(s.yaw);
    const forwardZ = -Math.cos(s.yaw);
    const rightX = Math.cos(s.yaw);
    const rightZ = -Math.sin(s.yaw);

    const wishX = rightX * input.move.x + forwardX * input.move.y;
    const wishZ = rightZ * input.move.x + forwardZ * input.move.y;
    const wishMag = Math.hypot(wishX, wishZ);
    const wantsSprint = input.held.sprint && !s.aiming && wishMag > 0.1;
    s.sprinting = wantsSprint;
    const sprintMult = wantsSprint ? (c.sprintMultiplier ?? 1.55) : 1.0;
    const baseSpeed = s.aiming ? c.aimMoveSpeed : c.moveSpeed * sprintMult;
    // Slight natural slowdown on steep walkable slopes
    const slopeSpeedFactor = s.grounded ? Math.max(0.62, 1 - (normal.slopeDeg / 60) * 0.35) : 1;
    const speed = baseSpeed * slopeSpeedFactor;

    let targetVx = wishMag > 0.001 ? (wishX / wishMag) * speed * Math.min(wishMag, 1) : 0;
    let targetVz = wishMag > 0.001 ? (wishZ / wishMag) * speed * Math.min(wishMag, 1) : 0;

    // Steep slope prevention & gentle downhill slide
    if (s.grounded && normal.slopeDeg > maxSlope) {
      const horizLen = Math.hypot(normal.nx, normal.nz) || 1;
      const slideX = normal.nx / horizLen;
      const slideZ = normal.nz / horizLen;
      // Block uphill component of movement
      const uphillDot = -(targetVx * slideX + targetVz * slideZ);
      if (uphillDot > 0) {
        targetVx += slideX * uphillDot;
        targetVz += slideZ * uphillDot;
      }
      // Apply gentle downhill slide
      targetVx += slideX * 2.8;
      targetVz += slideZ * 2.8;
    }

    const blend = 1 - Math.exp(-(wishMag > 0.001 ? c.acceleration : c.deceleration) * dt);
    s.vx += (targetVx - s.vx) * blend;
    s.vz += (targetVz - s.vz) * blend;

    // Horizontal integration with sub-stepped collision resolution (prevents sprinting tunnel)
    const totalDx = s.vx * dt;
    const totalDz = s.vz * dt;
    const moveDist = Math.hypot(totalDx, totalDz);
    const subSteps = Math.max(1, Math.min(4, Math.ceil(moveDist / Math.max(radius * 0.65, 0.25))));
    let nextX = s.x;
    let nextZ = s.z;
    for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
      nextX = Math.max(-c.arenaHalfSize, Math.min(c.arenaHalfSize, nextX + totalDx / subSteps));
      nextZ = Math.max(-c.arenaHalfSize, Math.min(c.arenaHalfSize, nextZ + totalDz / subSteps));
      if (c.resolveCollision) {
        const res = c.resolveCollision(nextX, s.y, nextZ, radius, height);
        nextX = res.x;
        nextZ = res.z;
      }
    }

    // Prevent climbing onto impassable ledges directly in front when grounded
    const currentGroundY = this.sampleGround(s.x, s.z);
    const nextGroundY = this.sampleGround(nextX, nextZ);
    const stepUp = nextGroundY - currentGroundY;
    if (s.grounded && stepUp > 0.95 && dt > 0) {
      const horizStep = Math.hypot(nextX - s.x, nextZ - s.z);
      const localAngle = Math.atan2(stepUp, Math.max(horizStep, 0.001)) * (180 / Math.PI);
      if (localAngle > maxSlope) {
        nextX = s.x;
        nextZ = s.z;
      }
    }

    s.x = nextX;
    s.z = nextZ;

    // Jump & reliable gravity / downhill terrain following
    if (input.pressed.jump && s.grounded && normal.slopeDeg <= maxSlope + 6) {
      s.vy = c.jumpVelocity;
      s.grounded = false;
    }

    const groundY = this.sampleGround(s.x, s.z);
    const heightAboveGround = s.y - groundY;

    if (s.grounded) {
      if (heightAboveGround > stepDown) {
        // Walked off a ledge/drop -> become airborne and fall naturally under gravity
        s.grounded = false;
        s.vy -= c.gravity * dt;
        s.y += s.vy * dt;
      } else {
        // Smoothly follow both uphill AND downhill terrain without floating
        const followRate = 1 - Math.exp(-26 * dt);
        s.y = heightAboveGround > 0.02 ? s.y + (groundY - s.y) * followRate : groundY;
        s.vy = 0;
      }
    } else {
      // Airborne gravity integration
      s.vy -= c.gravity * dt;
      s.y += s.vy * dt;
    }

    // Final landing clamp (never sink below terrain)
    if (s.y <= groundY) {
      s.y = groundY;
      s.vy = 0;
      s.grounded = true;
    }

    // Update character facing direction
    if (s.aiming) {
      s.facingYaw = Math.atan2(forwardX, forwardZ);
    } else if (Math.hypot(s.vx, s.vz) > 0.25) {
      s.facingYaw = Math.atan2(s.vx, s.vz);
    }

    // Reload & placeholder shooting loop
    let reloaded = false;
    if (input.pressed.reload && !s.reloading && s.ammo < s.maxAmmo) {
      s.reloading = true;
      this.reloadTimer = 0.85;
    }
    if (s.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        s.reloading = false;
        s.ammo = s.maxAmmo;
        reloaded = true;
      }
    }

    let firedShot = false;
    s.shooting = input.held.shoot && !s.reloading && s.ammo > 0;
    if (input.pressed.shoot && !s.reloading && s.ammo > 0) {
      s.ammo -= 1;
      firedShot = true;
    }

    return { firedShot, reloaded };
  }
}
