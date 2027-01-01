import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { CinematicAudioManager } from '../../game/cinematic/CinematicAudioManager';
import {
  type CinematicStage,
  sampleCinematicState,
  TOTAL_CINEMATIC_DURATION_SEC,
} from '../../game/cinematic/CinematicStateMachine';
import {
  CLASSROOM_ORIGIN,
  CLASSROOM_SEATS,
  getClassroomToCrashDirection,
  TEACHER_POSITION,
} from '../../game/cinematic/ClassroomLayout';
import {
  assignClassroomSeats,
  type CinematicParticipant,
} from '../../game/cinematic/ClassroomSeatingManager';
import { createSpaceEnvironment } from '../../game/cinematic/SpaceEnvironmentBuilder';
import { loadSpaceshipInstance, type SpaceshipInstance } from '../../game/cinematic/SpaceshipAssetLoader';
import { getRosterSlot } from '../../game/characters/definitions/CharacterRegistry';
import { createArbhitGltfInstance, type ArbhitGltfInstance } from '../../game/characters/loaders/ArbhitGltfLoader';

export interface StoryCinematicOverlayProps {
  participants: readonly CinematicParticipant[];
  soundEnabled?: boolean;
  onComplete: () => void;
}

/**
 * Full-screen real-time 3D opening cinematic controller (Scenes 01–08):
 * - Scenes 01–03: Deep space -> real Blender spaceship.glb -> mysterious incident -> atmospheric entry
 * - Scenes 04–07: MVSR classroom -> dynamic 2–12 real multiplayer participants + background students
 *   -> smooth dolly camera -> crash seen through north windows toward (-34, -84) -> classroom chaos
 * - Scene 08: Fade to black -> seamless handoff into the playable classroom
 */
export function StoryCinematicOverlay({
  participants,
  soundEnabled = true,
  onComplete,
}: StoryCinematicOverlayProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);
  const [caption, setCaption] = useState<string | undefined>('DEEP ORBIT — UNKNOWN SECTOR');
  const [stage, setStage] = useState<CinematicStage>('SPACE_ESTABLISHING');
  const [fadeOpacity, setFadeOpacity] = useState(1);

  const seating = useMemo(() => assignClassroomSeats(participants, 0.24), [participants]);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(el.clientWidth, 1), Math.max(el.clientHeight, 1));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    el.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(el.clientWidth, 1) / Math.max(el.clientHeight, 1),
      0.15,
      900,
    );

    // --- SPACE SCENE (Scenes 01–03) ---
    const spaceScene = new THREE.Scene();
    spaceScene.background = new THREE.Color('#04060d');
    const spaceEnv = createSpaceEnvironment();
    spaceScene.add(spaceEnv.group);

    const spaceKey = new THREE.DirectionalLight('#dcebff', 2.4);
    spaceKey.position.set(18, 22, 16);
    spaceScene.add(spaceKey);
    const spaceRim = new THREE.DirectionalLight('#38bdf8', 1.5);
    spaceRim.position.set(-16, -6, -18);
    spaceScene.add(spaceRim);
    const spaceHemi = new THREE.HemisphereLight('#3b82f6', '#090d1a', 0.65);
    spaceScene.add(spaceHemi);

    const shipAnchor = new THREE.Group();
    spaceScene.add(shipAnchor);
    let shipInstance: SpaceshipInstance | null = null;
    let disposed = false;

    void loadSpaceshipInstance()
      .then((inst) => {
        if (disposed) {
          inst.dispose();
          return;
        }
        shipInstance = inst;
        shipAnchor.add(inst.root);
      })
      .catch((err) => {
        console.warn('[BLAST BABLU!] Spaceship GLB failed to load in cinematic:', err);
      });

    // --- CLASSROOM SCENE (Scenes 04–07) ---
    const classScene = new THREE.Scene();
    classScene.background = new THREE.Color('#8bb4cf');
    classScene.fog = new THREE.Fog('#9ebfd4', 18, 120);

    const cHemi = new THREE.HemisphereLight('#d6ebfa', '#695c48', 1.15);
    classScene.add(cHemi);
    const cSun = new THREE.DirectionalLight('#fff0d6', 2.2);
    cSun.position.set(-18, 16, -24);
    classScene.add(cSun);
    const crashFlashLight = new THREE.PointLight('#7ce8ff', 0, 120);
    const crashDir = getClassroomToCrashDirection();
    crashFlashLight.position.set(crashDir.dx * 36, 12, crashDir.dz * 36);
    classScene.add(crashFlashLight);

    const rw = CLASSROOM_ORIGIN.width;
    const rd = CLASSROOM_ORIGIN.depth;
    const rh = CLASSROOM_ORIGIN.height;
    const wallMat = new THREE.MeshStandardMaterial({ color: '#e6d8c0', roughness: 0.9 });
    const floorMat = new THREE.MeshStandardMaterial({ color: '#8f938f', roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#7d5939', roughness: 0.88 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#2b3642', roughness: 0.72 });
    const boardMat = new THREE.MeshStandardMaterial({ color: '#1f4232', roughness: 0.9 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#73b4d4',
      transparent: true,
      opacity: 0.25,
      roughness: 0.15,
    });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.24, rd), floorMat);
    floor.position.set(0, 0.12, 0);
    classScene.add(floor);
    const southW = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, 0.3), wallMat);
    southW.position.set(0, rh / 2, rd / 2);
    classScene.add(southW);
    const westW = new THREE.Mesh(new THREE.BoxGeometry(0.3, rh, rd), wallMat);
    westW.position.set(-rw / 2, rh / 2, 0);
    classScene.add(westW);
    const eastW = new THREE.Mesh(new THREE.BoxGeometry(0.3, rh, rd), wallMat);
    eastW.position.set(rw / 2, rh / 2, 0);
    classScene.add(eastW);
    const northLow = new THREE.Mesh(new THREE.BoxGeometry(rw, 1.05, 0.3), wallMat);
    northLow.position.set(0, 0.525, -rd / 2);
    classScene.add(northLow);
    const northTop = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.72, 0.3), wallMat);
    northTop.position.set(0, rh - 0.36, -rd / 2);
    classScene.add(northTop);
    const northWin = new THREE.Mesh(new THREE.BoxGeometry(rw - 1.2, 2.32, 0.1), glassMat);
    northWin.position.set(0, 2.21, -rd / 2);
    classScene.add(northWin);
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.25, rd), wallMat);
    ceil.position.set(0, rh, 0);
    classScene.add(ceil);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 5.2), boardMat);
    board.position.set(rw / 2 - 0.25, 2.15, 0);
    classScene.add(board);

    // Ceiling fans (gently spinning)
    const fans: THREE.Group[] = [];
    for (const fx of [-2.4, 2.4]) {
      const fan = new THREE.Group();
      fan.position.set(fx, rh - 0.42, 0);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.16), darkMat);
        blade.rotation.y = (b / 3) * Math.PI * 2;
        fan.add(blade);
      }
      classScene.add(fan);
      fans.push(fan);
    }

    // Teacher silhouette at blackboard
    const teacher = new THREE.Group();
    teacher.position.set(TEACHER_POSITION.localX, 0.24, TEACHER_POSITION.localZ);
    teacher.rotation.y = TEACHER_POSITION.facingYaw;
    const tBody = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 0.96, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#3b4a5e', roughness: 0.78 }),
    );
    tBody.position.y = 0.85;
    teacher.add(tBody);
    classScene.add(teacher);

    // Distant horizon + falling ship silhouette visible through north windows
    const outsideShipAnchor = new THREE.Group();
    classScene.add(outsideShipAnchor);
    let outsideShipInstance: SpaceshipInstance | null = null;
    void loadSpaceshipInstance()
      .then((inst) => {
        if (disposed) {
          inst.dispose();
          return;
        }
        outsideShipInstance = inst;
        inst.root.scale.setScalar(1.35);
        outsideShipAnchor.add(inst.root);
      })
      .catch(() => {});

    // Desks + dynamic player seats + softly muted background students
    const deskGeo = new THREE.BoxGeometry(0.72, 0.72, 1.55);
    for (const seat of CLASSROOM_SEATS) {
      const d = new THREE.Mesh(deskGeo, woodMat);
      d.position.set(seat.localX, 0.48, seat.localZ);
      classScene.add(d);
    }

    const playerGroups: THREE.Group[] = [];
    const arbhitClones: ArbhitGltfInstance[] = [];

    for (const ps of seating.playerSeats) {
      const seat = CLASSROOM_SEATS[ps.seatIndex];
      const pg = new THREE.Group();
      pg.position.set(seat.localX - 0.58, 0.24, seat.localZ);
      pg.rotation.y = seat.facingYaw;
      const slotColor = getRosterSlot(ps.characterId)?.capsuleColor ?? '#4f8cff';

      if (ps.characterId === 'PLAYER_001') {
        const cap = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.26, 0.78, 6, 12),
          new THREE.MeshStandardMaterial({ color: slotColor, roughness: 0.6 }),
        );
        cap.position.y = 0.65;
        pg.add(cap);
        void createArbhitGltfInstance()
          .then((inst) => {
            if (disposed) {
              inst.dispose();
              return;
            }
            pg.remove(cap);
            inst.play('idle', 0);
            arbhitClones.push(inst);
            pg.add(inst.root);
          })
          .catch(() => {});
      } else {
        const cap = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.26, 0.78, 6, 12),
          new THREE.MeshStandardMaterial({ color: slotColor, roughness: 0.55 }),
        );
        cap.position.y = 0.65;
        pg.add(cap);
      }

      classScene.add(pg);
      playerGroups.push(pg);
    }

    const bgGroups: Array<{ group: THREE.Group; baseZ: number; dir: number }> = [];
    const bgMat = new THREE.MeshStandardMaterial({ color: '#69727d', roughness: 0.9, transparent: true, opacity: 0.72 });
    for (const idx of seating.backgroundSeatIndices) {
      const seat = CLASSROOM_SEATS[idx];
      const bg = new THREE.Group();
      bg.position.set(seat.localX - 0.58, 0.24, seat.localZ);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.68, 4, 8), bgMat);
      body.position.y = 0.6;
      bg.add(body);
      classScene.add(bg);
      bgGroups.push({ group: bg, baseZ: seat.localZ, dir: idx % 2 === 0 ? 1 : -1 });
    }

    const audio = new CinematicAudioManager(soundEnabled);
    audio.start();

    let rafId = 0;
    let startMs = performance.now();
    let prevMs = startMs;
    let lastStage: CinematicStage | null = null;
    let lastCaption: string | undefined = undefined;

    const handleResize = () => {
      const w = Math.max(el.clientWidth, 1);
      const h = Math.max(el.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min((now - prevMs) / 1000, 0.05);
      prevMs = now;
      const elapsed = (now - startMs) / 1000;
      const sample = sampleCinematicState(elapsed);

      if (sample.stage !== lastStage) {
        lastStage = sample.stage;
        setStage(sample.stage);
      }
      if (sample.caption !== lastCaption) {
        lastCaption = sample.caption;
        setCaption(sample.caption);
      }
      audio.update(sample.stage, dt);

      if (sample.isComplete || elapsed >= TOTAL_CINEMATIC_DURATION_SEC) {
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current();
        }
        return;
      }

      // Compute clean fade-in/out overlay
      let fade = 0;
      if (sample.stage === 'SPACE_ESTABLISHING' && sample.stageElapsedSec < 1.2) {
        fade = 1 - sample.stageElapsedSec / 1.2;
      } else if (sample.stage === 'BLACKOUT' || sample.stage === 'GAMEPLAY_HANDOFF') {
        fade = sample.stage === 'BLACKOUT' ? Math.min(1, sample.stageProgress * 1.4) : 1;
      }
      setFadeOpacity(fade);

      const inSpace =
        sample.stage === 'SPACE_ESTABLISHING' ||
        sample.stage === 'SHIP_APPROACH' ||
        sample.stage === 'MYSTERIOUS_INCIDENT' ||
        sample.stage === 'ATMOSPHERIC_ENTRY';

      if (inSpace) {
        const incidentFactor =
          sample.stage === 'MYSTERIOUS_INCIDENT'
            ? Math.sin(sample.stageProgress * Math.PI)
            : sample.stage === 'ATMOSPHERIC_ENTRY'
              ? 0.4
              : 0;
        const entryFactor = sample.stage === 'ATMOSPHERIC_ENTRY' ? sample.stageProgress : 0;

        spaceEnv.update(elapsed, entryFactor, incidentFactor);

        // Smooth spaceship flight + disturbance wobble + atmospheric nose-down entry
        const jitter = incidentFactor > 0 ? Math.sin(elapsed * 28) * 0.12 * incidentFactor : 0;
        shipAnchor.position.set(
          Math.sin(elapsed * 0.5) * 0.6 + jitter,
          Math.cos(elapsed * 0.4) * 0.35 - entryFactor * 8.5,
          -entryFactor * 14,
        );
        shipAnchor.rotation.set(
          -entryFactor * 0.58 + jitter * 0.2,
          Math.PI * 0.08 + Math.sin(elapsed * 0.35) * 0.1,
          Math.sin(elapsed * 0.45) * 0.14 + incidentFactor * Math.sin(elapsed * 16) * 0.2,
        );
        spaceEnv.entryGlow.position.copy(shipAnchor.position);

        if (shipInstance) {
          const flicker = incidentFactor > 0 ? 1.5 + Math.abs(Math.sin(elapsed * 26)) * 5.0 : 4.6;
          shipInstance.setEngineIntensity(flicker);
          shipInstance.setStripIntensity(incidentFactor > 0 ? 1.0 + Math.abs(Math.cos(elapsed * 20)) * 3.0 : 2.6);
        }

        // Rear three-quarter tracking camera gradually moving closer
        const camZ = 22 - Math.min(1, elapsed / 18) * 9.5;
        const camX = 11 - Math.min(1, elapsed / 18) * 4.5;
        const camY = 6.2 - entryFactor * 2.2;
        camera.position.set(camX, camY, camZ);
        camera.lookAt(shipAnchor.position);
        renderer.render(spaceScene, camera);
      } else {
        // Classroom Scenes 04–07
        for (const f of fans) f.rotation.y += dt * 4.2;
        for (const inst of arbhitClones) inst.update(dt);

        const p = sample.stageProgress;
        if (sample.stage === 'CLASSROOM_ESTABLISHING') {
          // Opening shot behind teacher looking across rows toward joined players
          camera.position.set(5.4 - p * 1.4, 2.15, 0.8 - p * 0.4);
          camera.lookAt(-2.0, 1.3, 0);
          outsideShipAnchor.visible = false;
          crashFlashLight.intensity = 0;
        } else if (sample.stage === 'STUDENT_REVEAL') {
          // Smooth cinematic dolly toward participating player seats
          camera.position.set(4.0 - p * 2.8, 1.78, 0.4 + Math.sin(p * Math.PI) * 1.2);
          camera.lookAt(-0.4, 1.15, 0);
          outsideShipAnchor.visible = false;
          crashFlashLight.intensity = 0;
        } else if (sample.stage === 'CRASH_WARNING') {
          // Attention shifts smoothly to north windows toward (-34, -84)
          camera.position.set(1.2 - p * 1.8, 1.72, 1.6);
          camera.lookAt(-2.8, 1.9, -14.0);
          outsideShipAnchor.visible = true;
          outsideShipAnchor.position.set(-14 + p * 8, 18 - p * 14, -46);
          outsideShipAnchor.rotation.set(0.45, 0.3, -0.35);
          crashFlashLight.intensity = 0.8 + p * 2.2;
        } else if (sample.stage === 'CRASH_IMPACT') {
          // Impact flash + subtle controlled shake
          const shake = (1 - p) * 0.24;
          camera.position.set(
            -0.6 + Math.sin(elapsed * 45) * shake,
            1.72 + Math.cos(elapsed * 38) * shake * 0.6,
            1.6,
          );
          camera.lookAt(-3.2, 1.85, -18.0);
          outsideShipAnchor.visible = false;
          crashFlashLight.intensity = Math.max(0, (1 - p) * 9.5);
        } else if (sample.stage === 'CLASSROOM_CHAOS') {
          // Players & background students react and move toward doorway
          camera.position.set(-0.2 + p * 1.8, 1.82, 2.4 + p * 1.0);
          camera.lookAt(1.8, 1.25, 1.8);
          crashFlashLight.intensity = 0.4;
          for (const bg of bgGroups) {
            bg.group.position.z = Math.min(4.6, bg.baseZ + p * 2.8 * bg.dir + p * 1.6);
            bg.group.position.x += dt * 0.9;
          }
          for (const pg of playerGroups) {
            pg.position.y = 0.24 + Math.min(0.18, p * 0.3);
          }
        }

        renderer.render(classScene, camera);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      audio.dispose();
      spaceEnv.dispose();
      shipInstance?.dispose();
      outsideShipInstance?.dispose();
      for (const inst of arbhitClones) inst.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, [seating, soundEnabled]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: '#04060d',
        overflow: 'hidden',
      }}
      role="dialog"
      aria-label="BLAST BABLU! Opening Story Cinematic"
    >
      <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />

      {/* Subtle cinematic letterbox bars */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '8vh', background: 'rgba(2,4,10,0.86)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '8vh', background: 'rgba(2,4,10,0.86)', pointerEvents: 'none' }} />

      {caption && (
        <div
          style={{
            position: 'absolute',
            bottom: '11vh',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '8px 20px',
            borderRadius: 999,
            background: 'rgba(4,6,13,0.72)',
            border: '1px solid rgba(86,217,255,0.28)',
            color: stage === 'ATMOSPHERIC_ENTRY' ? '#56d9ff' : '#dce7f7',
            fontSize: '0.76rem',
            fontWeight: 800,
            letterSpacing: '0.24em',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
          }}
        >
          {caption}
        </div>
      )}

      <button
        type="button"
        onClick={finishOnce}
        style={{
          position: 'absolute',
          right: 24,
          bottom: 18,
          zIndex: 10,
          padding: '7px 14px',
          borderRadius: 999,
          border: '1px solid rgba(133,147,170,0.4)',
          background: 'rgba(11,16,32,0.75)',
          color: '#dce7f7',
          fontSize: '0.68rem',
          fontWeight: 800,
          letterSpacing: '0.14em',
          cursor: 'pointer',
        }}
      >
        SKIP CINEMATIC
      </button>

      {fadeOpacity > 0.01 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: '#000',
            opacity: fadeOpacity,
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}
