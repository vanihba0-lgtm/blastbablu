import * as THREE from 'three';
import { type InputManager } from '../input/InputManager';
import { type PlayerTransformPayload } from '../multiplayer/NetworkProtocol';
import { DEFAULT_PLAYER_MOVEMENT_CONFIG, PlayerController, type PlayerStateSnapshot } from './PlayerController';
import {
  createIslandWorld,
  getDistrictAt,
  type IslandWorldBundle,
  PLAYER_SPAWN_POINT,
  sampleIslandHeight,
  WORLD_CONFIG,
} from '../world/IslandWorld';

import { createTropicalSky, type SkySystemBundle } from '../world/SkySystem';
import { CHARACTER_DEFINITIONS, getRosterSlot } from '../characters/definitions/CharacterRegistry';
import { CharacterFactory, type CharacterInstance } from '../characters/factory/CharacterFactory';
import { createArbhitGltfInstance, type ArbhitGltfInstance } from '../characters/loaders/ArbhitGltfLoader';
import {
  type ActiveShotVisual,
  createShotVisual,
  createStarterWeaponMesh,
  STARTER_WEAPON_CONFIG,
  type StarterWeaponModel,
} from '../weapons/StarterWeapon';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type CameraViewMode = 'close' | 'wide';

export interface ArenaHudSnapshot {
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  aiming: boolean;
  sprinting: boolean;
  weaponSlot: number;
  grounded: boolean;
  x: number;
  z: number;
  districtName: string;
  nearInteractable: boolean;
  remotePlayerCount: number;
  localCharacterModel: 'arbhit_rigged' | 'capsule';
  cameraMode: CameraViewMode;
}

export interface ArenaEngineOptions {
  container: HTMLElement;
  inputManager: InputManager;
  localCharacterId?: string;
  spawnX?: number;
  spawnZ?: number;
  onHudUpdate?: (snapshot: ArenaHudSnapshot) => void;
  onLocalTransform?: (transform: Omit<PlayerTransformPayload, 'playerId' | 'characterId'>) => void;
}

interface RemoteAvatar {
  group: THREE.Group;
  targetPos: THREE.Vector3;
  targetYaw: number;
  characterId: string;
  riggedInstance: CharacterInstance | null;
  gltfInstance: ArbhitGltfInstance | null;
  weapon: StarterWeaponModel | null;
  wasShooting: boolean;
}

/**
 * Shared Three.js development arena for testing cross-platform player input,
 * movement, third-person camera, and responsive rendering.
 * Uses a temporary placeholder avatar — final approved Blender characters plug in later.
 */
export class ArenaEngine {
  private container: HTMLElement;
  private input: InputManager;
  private controller: PlayerController;
  private islandWorld: IslandWorldBundle;
  private skySystem: SkySystemBundle;
  private sunLight: THREE.DirectionalLight;
  private onHudUpdate?: (snapshot: ArenaHudSnapshot) => void;
  private onLocalTransform?: (transform: Omit<PlayerTransformPayload, 'playerId' | 'characterId'>) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playerGroup: THREE.Group;
  private localCharacter: CharacterInstance | null = null;
  private localGltfCharacter: ArbhitGltfInstance | null = null;
  private localCharacterModel: 'arbhit_rigged' | 'capsule' = 'capsule';
  private wasGrounded = true;
  private landTimer = 0;
  private disposed = false;
  private cameraMode: CameraViewMode = 'close';
  private localWeapon: StarterWeaponModel | null = null;
  private activeShots: ActiveShotVisual[] = [];
  private lastFireMs = 0;
  private muzzleFlash: THREE.Mesh;
  private interactBeacon: THREE.Mesh;
  private remoteAvatars = new Map<string, RemoteAvatar>();

  private rafId = 0;
  private lastTime = performance.now();
  private flashTimer = 0;
  private hudEmitAccum = 0;
  private netEmitAccum = 0;
  private paused = false;

  constructor(options: ArenaEngineOptions) {
    this.container = options.container;
    this.input = options.inputManager;
    this.onHudUpdate = options.onHudUpdate;
    this.onLocalTransform = options.onLocalTransform;

    // Build deterministic continuous island world (8 districts + MVSR campus + CollisionWorld)
    this.islandWorld = createIslandWorld();

    this.controller = new PlayerController({
      ...DEFAULT_PLAYER_MOVEMENT_CONFIG,
      arenaHalfSize: WORLD_CONFIG.playableHalfSize,
      spawnX: options.spawnX ?? PLAYER_SPAWN_POINT.x,
      spawnZ: options.spawnZ ?? PLAYER_SPAWN_POINT.z,
      minGroundY: WORLD_CONFIG.seaLevel + 0.05,
      getGroundHeight: (x, z) => this.islandWorld.sampleWalkableHeight(x, z),
      resolveCollision: (x, y, z, radius, height) => {
        const stat = this.islandWorld.collisionWorld.resolveStaticCollisions(x, y, z, radius, height);
        const remotes = Array.from(this.remoteAvatars.values()).map((a) => ({
          x: a.group.position.x,
          y: a.group.position.y,
          z: a.group.position.z,
        }));
        return this.islandWorld.collisionWorld.resolveRemotePlayerCollisions(
          stat.x,
          y,
          stat.z,
          radius,
          height,
          remotes,
        );
      },
    });

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(Math.max(this.container.clientWidth, 1), Math.max(this.container.clientHeight, 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#84b5d4');
    this.scene.fog = new THREE.FogExp2('#9ec2d6', 0.00125);

    this.camera = new THREE.PerspectiveCamera(
      56,
      Math.max(this.container.clientWidth, 1) / Math.max(this.container.clientHeight, 1),
      0.18,
      1850,
    );

    // Procedural tropical sky dome & drifting clouds
    this.skySystem = createTropicalSky();
    this.scene.add(this.skySystem.group);

    // Balanced, slightly darker grounded daylight illumination
    const hemi = new THREE.HemisphereLight('#c4e0f7', '#3f503a', 1.02);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffebd0', 2.05);
    sun.position.set(140, 190, 110);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.035;
    sun.shadow.camera.left = -185;
    sun.shadow.camera.right = 185;
    sun.shadow.camera.top = 185;
    sun.shadow.camera.bottom = -185;
    sun.shadow.camera.far = 520;
    this.scene.add(sun);
    this.sunLight = sun;

    // Attach island world to the active scene
    this.scene.add(this.islandWorld.group);
    const beaconY = sampleIslandHeight(PLAYER_SPAWN_POINT.x, PLAYER_SPAWN_POINT.z - 8);
    this.interactBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({
        color: '#56d9ff',
        emissive: '#326bff',
        emissiveIntensity: 0.65,
        roughness: 0.25,
      }),
    );
    this.interactBeacon.position.set(PLAYER_SPAWN_POINT.x, beaconY + 1.25, PLAYER_SPAWN_POINT.z - 8);
    this.scene.add(this.interactBeacon);

    // Use the real rigged Blender GLB model for PLAYER_001.
    // Procedural CharacterFactory serves as an immediate honest fallback until GLB finishes loading.
    this.playerGroup = new THREE.Group();
    const wantArbhit = (options.localCharacterId ?? 'PLAYER_001') === 'PLAYER_001';
    if (wantArbhit && CHARACTER_DEFINITIONS.PLAYER_001) {
      try {
        const instance = CharacterFactory.create(CHARACTER_DEFINITIONS.PLAYER_001);
        this.localCharacter = instance;
        this.localCharacterModel = 'arbhit_rigged';
        this.playerGroup.add(instance.root);
      } catch (err) {
        console.warn('[BLAST BABLU!] Failed to build procedural Arbhit fallback:', err);
      }

      void createArbhitGltfInstance()
        .then((gltfInstance) => {
          if (this.disposed) {
            gltfInstance.dispose();
            return;
          }
          // Swap out temporary procedural fallback for real Blender-rigged GLB
          if (this.localCharacter) {
            this.playerGroup.remove(this.localCharacter.root);
            this.localCharacter.dispose();
            this.localCharacter = null;
          }
          this.localGltfCharacter = gltfInstance;
          this.localCharacterModel = 'arbhit_rigged';
          this.playerGroup.add(gltfInstance.root);
          if (this.localWeapon) {
            const attached = gltfInstance.attachRightHandProp(this.localWeapon.group);
            if (attached) {
              this.localWeapon.group.position.set(0.0, 0.02, 0.04);
              this.localWeapon.group.rotation.set(0, 0, 0);
            } else {
              this.localWeapon.group.position.set(0.32, 1.05, 0.18);
              this.playerGroup.add(this.localWeapon.group);
            }
          }
        })
        .catch((err) => {
          console.warn('[BLAST BABLU!] Failed to load Arbhit GLB, keeping fallback:', err);
        });
    }

    if (!this.localCharacter) {
      const slotColor = getRosterSlot(options.localCharacterId ?? 'PLAYER_001')?.capsuleColor ?? '#4f8cff';
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.96, 8, 16),
        new THREE.MeshStandardMaterial({ color: slotColor, roughness: 0.55 }),
      );
      body.position.y = 0.8;
      body.castShadow = true;
      this.playerGroup.add(body);

      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.16, 0.24),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25, metalness: 0.6 }),
      );
      visor.position.set(0, 1.32, 0.24);
      this.playerGroup.add(visor);
    }

    // Shared starter weapon attached to right hand (once GLB loads) or side-grip offset
    this.localWeapon = createStarterWeaponMesh();
    this.localWeapon.group.position.set(0.32, 1.05, 0.18);
    this.playerGroup.add(this.localWeapon.group);

    this.muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#fde047' }),
    );
    this.muzzleFlash.position.set(0.32, 1.05, 0.62);
    this.muzzleFlash.visible = false;
    this.playerGroup.add(this.muzzleFlash);

    this.scene.add(this.playerGroup);

    window.addEventListener('resize', this.handleResize);
    this.animate();
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /**
   * Real renderer quality scaling (pixel ratio + shadow map toggle/resolution).
   */
  setQuality(quality: GraphicsQuality): void {
    const dpr = window.devicePixelRatio || 1;
    this.islandWorld.setQuality(quality);
    if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.handleResize();
  }

  setCameraMode(mode: CameraViewMode): void {
    this.cameraMode = mode;
    const targetFov = mode === 'close' ? 56 : 61;
    if (this.camera.fov !== targetFov) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  toggleCameraMode(): CameraViewMode {
    const next: CameraViewMode = this.cameraMode === 'close' ? 'wide' : 'close';
    this.setCameraMode(next);
    return next;
  }

  getCameraMode(): CameraViewMode {
    return this.cameraMode;
  }

  resetPlayer(): void {
    this.controller.reset();
    this.input.resetAll();
  }

  /**
   * Synchronizes real remote players received from the authoritative multiplayer host.
   * No fake or simulated players are ever created here.
   */
  syncRemotePlayers(players: PlayerTransformPayload[]): void {
    const activeIds = new Set(players.map((p) => p.playerId));
    for (const [id, avatar] of this.remoteAvatars.entries()) {
      if (!activeIds.has(id)) {
        avatar.riggedInstance?.dispose();
        avatar.gltfInstance?.dispose();
        avatar.weapon?.dispose();
        this.scene.remove(avatar.group);
        this.remoteAvatars.delete(id);
      }
    }

    const fallbackPalette = ['#60a5fa', '#f97316', '#f472b6', '#a78bfa', '#facc15', '#2dd4bf'];
    for (let idx = 0; idx < players.length; idx++) {
      const p = players[idx];
      let avatar = this.remoteAvatars.get(p.playerId);
      if (!avatar) {
        const group = new THREE.Group();
        let riggedInstance: CharacterInstance | null = null;

        if (p.characterId === 'PLAYER_001' && CHARACTER_DEFINITIONS.PLAYER_001) {
          try {
            riggedInstance = CharacterFactory.create(CHARACTER_DEFINITIONS.PLAYER_001);
            group.add(riggedInstance.root);
          } catch {
            riggedInstance = null;
          }
        }

        if (!riggedInstance) {
          const slotColor = getRosterSlot(p.characterId)?.capsuleColor ?? fallbackPalette[idx % fallbackPalette.length];
          const body = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.32, 0.96, 8, 16),
            new THREE.MeshStandardMaterial({
              color: slotColor,
              roughness: 0.55,
            }),
          );
          body.position.y = 0.8;
          body.castShadow = true;
          group.add(body);

          const visor = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.16, 0.24),
            new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25, metalness: 0.6 }),
          );
          visor.position.set(0, 1.32, 0.24);
          group.add(visor);
        }

        const remoteWeapon = createStarterWeaponMesh();
        remoteWeapon.group.position.set(0.32, 1.05, 0.18);
        group.add(remoteWeapon.group);

        group.position.set(p.x, p.y, p.z);
        this.scene.add(group);
        avatar = {
          group,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.facingYaw,
          characterId: p.characterId,
          riggedInstance,
          gltfInstance: null,
          weapon: remoteWeapon,
          wasShooting: Boolean(p.shooting),
        };
        this.remoteAvatars.set(p.playerId, avatar);

        if (p.characterId === 'PLAYER_001') {
          const capturedAvatar = avatar;
          void createArbhitGltfInstance()
            .then((gltfInstance) => {
              if (this.disposed || !this.remoteAvatars.has(p.playerId)) {
                gltfInstance.dispose();
                return;
              }
              if (capturedAvatar.riggedInstance) {
                capturedAvatar.group.remove(capturedAvatar.riggedInstance.root);
                capturedAvatar.riggedInstance.dispose();
                capturedAvatar.riggedInstance = null;
              }
              capturedAvatar.gltfInstance = gltfInstance;
              capturedAvatar.group.add(gltfInstance.root);
              if (capturedAvatar.weapon) {
                const attached = gltfInstance.attachRightHandProp(capturedAvatar.weapon.group);
                if (attached) {
                  capturedAvatar.weapon.group.position.set(0.0, 0.02, 0.04);
                  capturedAvatar.weapon.group.rotation.set(0, 0, 0);
                }
              }
            })
            .catch(() => {
              // Keep procedural fallback if GLB fails to load
            });
        }
      } else {
        if (p.shooting && !avatar.wasShooting) {
          this.spawnRemoteShotVisual(avatar);
        }
        avatar.wasShooting = Boolean(p.shooting);
        avatar.targetPos.set(p.x, p.y, p.z);
        avatar.targetYaw = p.facingYaw;
      }
    }
  }

  private handleResize = () => {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private updateCamera(state: Readonly<PlayerStateSnapshot>): void {
    const isClose = this.cameraMode === 'close';
    const baseDist = isClose
      ? state.aiming ? 2.05 : 3.25
      : state.aiming ? 3.1 : 5.25;
    const heightOffset = isClose
      ? state.aiming ? 1.56 : 1.72
      : state.aiming ? 1.82 : 2.28;
    const targetX = state.x;
    const targetY = state.y + (isClose ? 1.28 : 1.35);
    const targetZ = state.z;

    const dirX = Math.sin(state.yaw) * Math.cos(state.pitch);
    const dirZ = Math.cos(state.yaw) * Math.cos(state.pitch);
    const dirY = Math.sin(state.pitch);

    // Collision-aware camera pullback: test 3 intermediate points so walls don't hide the character
    let resolvedDist = baseDist;
    for (const frac of [0.38, 0.68, 1.0]) {
      const testD = baseDist * frac;
      const tx = targetX + dirX * testD;
      const tz = targetZ + dirZ * testD;
      const ty = targetY + dirY * testD + (heightOffset - 1.3) * 0.35;
      const hit = this.islandWorld.collisionWorld.resolveStaticCollisions(tx, ty - 0.25, tz, 0.28, 0.5);
      if (hit.collided) {
        resolvedDist = Math.max(1.25, testD - 0.35);
        break;
      }
    }

    const camX = targetX + dirX * resolvedDist;
    const camZ = targetZ + dirZ * resolvedDist;
    const camGround = Math.max(
      WORLD_CONFIG.seaLevel + 0.4,
      this.islandWorld.sampleWalkableHeight(camX, camZ),
    );
    const camY = Math.max(
      camGround + 0.62,
      targetY + dirY * resolvedDist + (heightOffset - 1.3) * 0.35,
    );

    this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.28);
    this.camera.lookAt(targetX, targetY, targetZ);
  }

  private spawnLocalShotVisual(state: Readonly<PlayerStateSnapshot>): void {
    const start = new THREE.Vector3();
    if (this.localWeapon) {
      this.localWeapon.muzzlePoint.getWorldPosition(start);
    } else {
      start.set(state.x, state.y + 1.15, state.z);
    }
    const dir = new THREE.Vector3(
      -Math.sin(state.yaw) * Math.cos(state.pitch),
      -Math.sin(state.pitch),
      -Math.cos(state.yaw) * Math.cos(state.pitch),
    ).normalize();
    const end = start.clone().addScaledVector(dir, STARTER_WEAPON_CONFIG.maxRange);
    const vis = createShotVisual(start, end, STARTER_WEAPON_CONFIG.tracerDurationSec);
    this.scene.add(vis.line, vis.impact);
    this.activeShots.push(vis);
  }

  private spawnRemoteShotVisual(avatar: RemoteAvatar): void {
    const start = new THREE.Vector3();
    if (avatar.weapon) {
      avatar.weapon.muzzlePoint.getWorldPosition(start);
    } else {
      start.copy(avatar.group.position).add(new THREE.Vector3(0, 1.15, 0));
    }
    const dir = new THREE.Vector3(Math.sin(avatar.targetYaw), 0, Math.cos(avatar.targetYaw)).normalize();
    const end = start.clone().addScaledVector(dir, STARTER_WEAPON_CONFIG.maxRange);
    const vis = createShotVisual(start, end, STARTER_WEAPON_CONFIG.tracerDurationSec);
    this.scene.add(vis.line, vis.impact);
    this.activeShots.push(vis);
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    const beaconBaseY = sampleIslandHeight(PLAYER_SPAWN_POINT.x, PLAYER_SPAWN_POINT.z - 8);
    this.interactBeacon.rotation.y += dt * 1.4;
    this.interactBeacon.position.y = beaconBaseY + 1.25 + Math.sin(now * 0.003) * 0.14;

    if (!this.paused) {
      const frame = this.input.consumeFrame();
      const events = this.controller.step(frame, dt);
      if (events.firedShot && now - this.lastFireMs >= STARTER_WEAPON_CONFIG.cooldownMs) {
        this.lastFireMs = now;
        this.flashTimer = 0.08;
        this.spawnLocalShotVisual(this.controller.getState());
      }
    }

    // Update & dispose active tracer/impact visuals
    for (let i = this.activeShots.length - 1; i >= 0; i--) {
      const shot = this.activeShots[i];
      shot.remainingSec -= dt;
      if (shot.remainingSec <= 0) {
        this.scene.remove(shot.line, shot.impact);
        shot.dispose();
        this.activeShots.splice(i, 1);
      }
    }

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.muzzleFlash.visible = true;
    } else {
      this.muzzleFlash.visible = false;
    }

    const s = this.controller.getState();
    const tSec = now * 0.001;
    this.skySystem.update(tSec);
    this.islandWorld.update(tSec);
    this.islandWorld.collisionWorld.updateDynamicProps(
      dt,
      s.x,
      s.y,
      s.z,
      s.vx,
      s.vz,
      DEFAULT_PLAYER_MOVEMENT_CONFIG.playerRadius ?? 0.42,
      sampleIslandHeight,
    );
    this.playerGroup.position.set(s.x, s.y, s.z);
    this.playerGroup.rotation.y = s.facingYaw;

    // Drive rigged Arbhit locomotion animation state machine from real physics
    const horizSpeed = Math.hypot(s.vx, s.vz);
    if (!this.wasGrounded && s.grounded) {
      this.landTimer = 0.24;
    }
    this.wasGrounded = s.grounded;
    if (this.landTimer > 0) {
      this.landTimer -= dt;
    }

    if (this.localGltfCharacter) {
      if (!s.grounded) {
        this.localGltfCharacter.play(s.vy < -1.2 ? 'fall' : 'jump', 0.12);
      } else if (this.landTimer > 0 && horizSpeed < 1.2) {
        this.localGltfCharacter.play('land', 0.08);
      } else if (s.sprinting && horizSpeed > 1.2) {
        this.localGltfCharacter.play('run', 0.16);
      } else if (horizSpeed > 0.35) {
        this.localGltfCharacter.play('walk', 0.16);
      } else {
        this.localGltfCharacter.play('idle', 0.22);
      }
      this.localGltfCharacter.update(dt);
    } else if (this.localCharacter) {
      if (!s.grounded) {
        this.localCharacter.animation.play('jump', 0.12);
      } else if (s.sprinting && horizSpeed > 1.2) {
        this.localCharacter.animation.play('run', 0.16);
      } else if (horizSpeed > 0.35) {
        this.localCharacter.animation.play('walk', 0.16);
      } else {
        this.localCharacter.animation.play('idle', 0.22);
      }
      this.localCharacter.animation.update(dt);
    }

    this.updateCamera(s);

    // Smoothly interpolate real remote players & drive their animations if rigged
    const lerpFactor = 1 - Math.exp(-12 * dt);
    for (const avatar of this.remoteAvatars.values()) {
      const moveDelta = avatar.group.position.distanceTo(avatar.targetPos);
      avatar.group.position.lerp(avatar.targetPos, lerpFactor);
      const diff = avatar.targetYaw - avatar.group.rotation.y;
      avatar.group.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * lerpFactor;
      const approxSpeed = dt > 0 ? moveDelta / Math.max(dt, 0.016) : 0;
      if (avatar.gltfInstance) {
        if (approxSpeed > 7.5) avatar.gltfInstance.play('run', 0.16);
        else if (approxSpeed > 0.4) avatar.gltfInstance.play('walk', 0.16);
        else avatar.gltfInstance.play('idle', 0.22);
        avatar.gltfInstance.update(dt);
      } else if (avatar.riggedInstance) {
        if (approxSpeed > 7.5) avatar.riggedInstance.animation.play('run', 0.16);
        else if (approxSpeed > 0.4) avatar.riggedInstance.animation.play('walk', 0.16);
        else avatar.riggedInstance.animation.play('idle', 0.22);
        avatar.riggedInstance.animation.update(dt);
      }
    }

    // Emit local transform at ~20 Hz for real multiplayer sessions
    if (this.onLocalTransform) {
      this.netEmitAccum += dt;
      if (this.netEmitAccum >= 0.05) {
        this.netEmitAccum = 0;
        this.onLocalTransform({
          x: s.x,
          y: s.y,
          z: s.z,
          facingYaw: s.facingYaw,
          aiming: s.aiming,
          shooting: s.shooting,
          grounded: s.grounded,
        });
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.06 && this.onHudUpdate) {
      this.hudEmitAccum = 0;
      const nearInteractable =
        Math.hypot(s.x - this.interactBeacon.position.x, s.z - this.interactBeacon.position.z) < 2.6;
      const district = getDistrictAt(s.x, s.z);
      this.onHudUpdate({
        ammo: s.ammo,
        maxAmmo: s.maxAmmo,
        reloading: s.reloading,
        aiming: s.aiming,
        sprinting: s.sprinting,
        weaponSlot: s.weaponSlot,
        grounded: s.grounded,
        x: s.x,
        z: s.z,
        districtName: district?.name ?? 'BATTLEWORLD ISLAND',
        nearInteractable,
        remotePlayerCount: this.remoteAvatars.size,
        localCharacterModel: this.localCharacterModel,
        cameraMode: this.cameraMode,
      });
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.skySystem.dispose();
    this.islandWorld.dispose();
    this.localCharacter?.dispose();
    this.localGltfCharacter?.dispose();
    this.localWeapon?.dispose();
    for (const shot of this.activeShots) {
      this.scene.remove(shot.line, shot.impact);
      shot.dispose();
    }
    this.activeShots = [];
    for (const avatar of this.remoteAvatars.values()) {
      avatar.riggedInstance?.dispose();
      avatar.gltfInstance?.dispose();
      avatar.weapon?.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
