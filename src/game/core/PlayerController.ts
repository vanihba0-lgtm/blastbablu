import { type InputFrameState } from '../input/InputTypes';

export interface PlayerMovementConfig {
  moveSpeed: number;
  aimMoveSpeed: number;
  acceleration: number;
  deceleration: number;
  jumpVelocity: number;
  gravity: number;
  arenaHalfSize: number;
  minPitch: number;
  maxPitch: number;
  weaponCount: number;
  spawnX?: number;
  spawnZ?: number;
  getGroundHeight?: (x: number, z: number) => number;
}

export const DEFAULT_PLAYER_MOVEMENT_CONFIG: PlayerMovementConfig = {
  moveSpeed: 6.5,
  aimMoveSpeed: 3.4,
  acceleration: 18,
  deceleration: 16,
  jumpVelocity: 7.4,
  gravity: 20,
  arenaHalfSize: 22,
  minPitch: -0.65,
  maxPitch: 0.72,
  weaponCount: 2,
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
  aiming: boolean;
  shooting: boolean;
  weaponSlot: number;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
}

/**
 * Pure, frame-rate-independent third-person player simulation.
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
    const sy = config.getGroundHeight ? Math.max(0, config.getGroundHeight(sx, sz)) : 0;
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
      aiming: false,
      shooting: false,
      weaponSlot: 0,
      ammo: 12,
      maxAmmo: 12,
      reloading: false,
    };
  }

  getState(): Readonly<PlayerStateSnapshot> {
    return this.state;
  }

  reset(): void {
    this.reloadTimer = 0;
    const sx = this.config.spawnX ?? 0;
    const sz = this.config.spawnZ ?? 4;
    const sy = this.config.getGroundHeight ? Math.max(0, this.config.getGroundHeight(sx, sz)) : 0;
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

    // Camera look (yaw/pitch)
    s.yaw -= input.lookDeltaX;
    s.pitch = Math.max(c.minPitch, Math.min(c.maxPitch, s.pitch + input.lookDeltaY));

    // Aim & weapon switch
    s.aiming = input.held.aim;
    if (input.weaponSwitchDelta !== 0) {
      const next = (s.weaponSlot + Math.sign(input.weaponSwitchDelta) + c.weaponCount) % c.weaponCount;
      s.weaponSlot = next;
    }

    // Camera-relative horizontal movement
    const forwardX = -Math.sin(s.yaw);
    const forwardZ = -Math.cos(s.yaw);
    const rightX = Math.cos(s.yaw);
    const rightZ = -Math.sin(s.yaw);

    const wishX = rightX * input.move.x + forwardX * input.move.y;
    const wishZ = rightZ * input.move.x + forwardZ * input.move.y;
    const wishMag = Math.hypot(wishX, wishZ);
    const speed = s.aiming ? c.aimMoveSpeed : c.moveSpeed;

    const targetVx = wishMag > 0.001 ? (wishX / wishMag) * speed * Math.min(wishMag, 1) : 0;
    const targetVz = wishMag > 0.001 ? (wishZ / wishMag) * speed * Math.min(wishMag, 1) : 0;

    const blend = 1 - Math.exp(-(wishMag > 0.001 ? c.acceleration : c.deceleration) * dt);
    s.vx += (targetVx - s.vx) * blend;
    s.vz += (targetVz - s.vz) * blend;

    // Jump & gravity
    if (input.pressed.jump && s.grounded) {
      s.vy = c.jumpVelocity;
      s.grounded = false;
    }
    if (!s.grounded) {
      s.vy -= c.gravity * dt;
    }

    // Integrate & clamp within world
    const nextX = Math.max(-c.arenaHalfSize, Math.min(c.arenaHalfSize, s.x + s.vx * dt));
    const nextZ = Math.max(-c.arenaHalfSize, Math.min(c.arenaHalfSize, s.z + s.vz * dt));
    s.x = nextX;
    s.z = nextZ;
    s.y += s.vy * dt;
    const groundY = c.getGroundHeight ? Math.max(0, c.getGroundHeight(s.x, s.z)) : 0;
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
