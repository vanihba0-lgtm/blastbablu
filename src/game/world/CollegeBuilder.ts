import * as THREE from 'three';
import { type CollisionWorld } from './CollisionWorld';
import { sampleIslandHeight } from './TerrainBuilder';
import { createWorldTextures } from './WorldTextures';
import { CLASSROOM_ORIGIN, CLASSROOM_SEATS } from '../cinematic/ClassroomLayout';

function createSignTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#183642';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#e7b95e';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
    ctx.fillStyle = '#f8f4e6';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CollegeBundle {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * DISTRICT 01 — MVSR ENGINEERING COLLEGE
 * Primary starting landmark with:
 * - Main gate & exact signage "MVSR ENGINEERING COLLEGE"
 * - Security booth, campus boundary walls, courtyard & parking pad
 * - Multi-storey main academic building (3 floors, corridors, portico, windows)
 * - Prepared corner classroom wing (desks, chairs, teacher desk, blackboard,
 *   exterior windows oriented north-west toward the Spaceship Crash Zone)
 * - Canteen pavilion, library block, and laboratory wing
 */
export function createMvsrCollege(collision?: CollisionWorld): CollegeBundle {
  const group = new THREE.Group();
  group.name = 'district_mvsr_engineering_college';

  const baseY = sampleIslandHeight(0, 0);
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const textures = typeof document !== 'undefined' ? createWorldTextures() : null;
  if (textures) disposables.push(textures);

  // Warm South Indian campus material palette with weathered procedural texture detail
  const creamMat = track(
    new THREE.MeshStandardMaterial({
      color: '#e6d8c0',
      map: textures?.plasterMap ?? null,
      roughness: 0.89,
    }),
  );
  const terracottaMat = track(
    new THREE.MeshStandardMaterial({
      color: '#b86246',
      map: textures?.plasterMap ?? null,
      roughness: 0.86,
    }),
  );
  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: '#9a9e9a',
      map: textures?.concreteMap ?? null,
      roughness: 0.94,
    }),
  );
  const darkTrimMat = track(new THREE.MeshStandardMaterial({ color: '#2b3842', roughness: 0.65 }));
  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: '#5fa4c2',
      roughness: 0.18,
      metalness: 0.45,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: '#8a623d',
      map: textures?.woodGrainMap ?? null,
      roughness: 0.9,
    }),
  );
  const boardMat = track(new THREE.MeshStandardMaterial({ color: '#1f4232', roughness: 0.9 }));

  // 1. Campus paved courtyard & parking pad
  const courtyardGeo = track(new THREE.BoxGeometry(66, 0.16, 62));
  const courtyard = new THREE.Mesh(courtyardGeo, concreteMat);
  courtyard.position.set(0, baseY + 0.04, 4);
  courtyard.receiveShadow = true;
  group.add(courtyard);

  // 2. Main Gate & Archway Signage ("MVSR ENGINEERING COLLEGE")
  const pillarGeo = track(new THREE.BoxGeometry(2.6, 6.2, 2.6));
  const leftPillar = new THREE.Mesh(pillarGeo, terracottaMat);
  leftPillar.position.set(-8.5, baseY + 3.1, 35);
  leftPillar.castShadow = true;
  group.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, terracottaMat);
  rightPillar.position.set(8.5, baseY + 3.1, 35);
  rightPillar.castShadow = true;
  group.add(rightPillar);

  const signBeamGeo = track(new THREE.BoxGeometry(21, 2.8, 1.4));
  const signBeam = new THREE.Mesh(signBeamGeo, darkTrimMat);
  signBeam.position.set(0, baseY + 6.8, 35);
  signBeam.castShadow = true;
  group.add(signBeam);

  const signTex = track(createSignTexture('MVSR ENGINEERING COLLEGE'));
  const signMat = track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }));
  const signFaceGeo = track(new THREE.PlaneGeometry(19.6, 2.35));

  const frontSign = new THREE.Mesh(signFaceGeo, signMat);
  frontSign.position.set(0, baseY + 6.8, 35.72);
  group.add(frontSign);

  const backSign = new THREE.Mesh(signFaceGeo, signMat);
  backSign.position.set(0, baseY + 6.8, 34.28);
  backSign.rotation.y = Math.PI;
  group.add(backSign);

  // Security guard cabin
  const secBooth = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 3.2, 3.6)), creamMat);
  secBooth.position.set(12.2, baseY + 1.6, 32);
  secBooth.castShadow = true;
  secBooth.receiveShadow = true;
  group.add(secBooth);
  const secRoof = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 0.4, 4.2)), terracottaMat);
  secRoof.position.set(12.2, baseY + 3.3, 32);
  group.add(secRoof);

  // Campus boundary walls (low perimeter with open front entrance)
  const sideWallGeo = track(new THREE.BoxGeometry(1.1, 2.4, 62));
  const leftWall = new THREE.Mesh(sideWallGeo, creamMat);
  leftWall.position.set(-34, baseY + 1.2, 4);
  leftWall.castShadow = true;
  group.add(leftWall);
  collision?.addBox('mvsr_wall_left', -34, 4, 1.1, 62, baseY, baseY + 2.6);

  const rightWall = new THREE.Mesh(sideWallGeo, creamMat);
  rightWall.position.set(34, baseY + 1.2, 4);
  rightWall.castShadow = true;
  group.add(rightWall);
  collision?.addBox('mvsr_wall_right', 34, 4, 1.1, 62, baseY, baseY + 2.6);

  const frontSegGeo = track(new THREE.BoxGeometry(24, 2.4, 1.1));
  const frontLeft = new THREE.Mesh(frontSegGeo, creamMat);
  frontLeft.position.set(-22, baseY + 1.2, 35);
  group.add(frontLeft);
  collision?.addBox('mvsr_wall_front_l', -22, 35, 24, 1.1, baseY, baseY + 2.6);

  const frontRight = new THREE.Mesh(frontSegGeo, creamMat);
  frontRight.position.set(22, baseY + 1.2, 35);
  group.add(frontRight);
  collision?.addBox('mvsr_wall_front_r', 22, 35, 24, 1.1, baseY, baseY + 2.6);

  // Gate pillars & security booth colliders
  collision?.addBox('mvsr_gate_pillar_l', -8.5, 35, 2.6, 2.6, baseY, baseY + 6.2);
  collision?.addBox('mvsr_gate_pillar_r', 8.5, 35, 2.6, 2.6, baseY, baseY + 6.2);
  collision?.addBox('mvsr_security_booth', 12.2, 32, 4.2, 3.6, baseY, baseY + 3.4);

  // Courtyard benches, planters & streetlights
  const benchGeo = track(new THREE.BoxGeometry(2.6, 0.52, 0.75));
  const planterGeo = track(new THREE.BoxGeometry(2.4, 0.75, 2.4));
  const shrubMat = track(new THREE.MeshStandardMaterial({ color: '#397335', roughness: 0.9 }));
  const shrubGeo = track(new THREE.IcosahedronGeometry(0.95, 0));
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.09, 0.12, 4.8, 6));
  const lampGlowMat = track(
    new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.4 }),
  );
  const lampHeadGeo = track(new THREE.BoxGeometry(0.55, 0.25, 0.55));

  for (const [bx, bz] of [
    [-11, 22],
    [11, 22],
    [-11, 14],
    [11, 14],
  ]) {
    const bench = new THREE.Mesh(benchGeo, woodMat);
    bench.position.set(bx, baseY + 0.36, bz);
    bench.castShadow = true;
    group.add(bench);
    collision?.addBox(`mvsr_bench_${bx}_${bz}`, bx, bz, 2.6, 0.75, baseY, baseY + 0.9);
  }

  for (const [px, pz] of [
    [-13.5, 28],
    [13.5, 28],
    [-7.5, 5],
    [7.5, 5],
  ]) {
    const planter = new THREE.Mesh(planterGeo, terracottaMat);
    planter.position.set(px, baseY + 0.38, pz);
    group.add(planter);
    const bush = new THREE.Mesh(shrubGeo, shrubMat);
    bush.position.set(px, baseY + 1.15, pz);
    group.add(bush);
    collision?.addBox(`mvsr_planter_${px}_${pz}`, px, pz, 2.4, 2.4, baseY, baseY + 1.2);

    const poleX = px + (px < 0 ? -1.8 : 1.8);
    const pole = new THREE.Mesh(lampPoleGeo, darkTrimMat);
    pole.position.set(poleX, baseY + 2.4, pz);
    group.add(pole);
    const head = new THREE.Mesh(lampHeadGeo, lampGlowMat);
    head.position.set(poleX, baseY + 4.9, pz);
    group.add(head);
    collision?.addCylinder(`mvsr_lamp_${px}_${pz}`, poleX, pz, 0.24, baseY, baseY + 5.1);
  }

  // Dynamic pushable courtyard wooden crates (physical prop foundation)
  const crateGeo = track(new THREE.BoxGeometry(0.9, 0.9, 0.9));
  for (const [idx, [cx, cz]] of (
    [
      [4.5, 26],
      [-4.2, 24],
    ] as Array<[number, number]>
  ).entries()) {
    const crate = new THREE.Mesh(crateGeo, woodMat);
    crate.position.set(cx, baseY + 0.55, cz);
    crate.castShadow = true;
    crate.receiveShadow = true;
    group.add(crate);
    collision?.addDynamicProp({
      id: `mvsr_crate_${idx}`,
      mesh: crate,
      x: cx,
      y: baseY + 0.55,
      z: cz,
      vx: 0,
      vz: 0,
      vy: 0,
      radius: 0.52,
      halfHeight: 0.45,
      mass: 1.4,
    });
  }

  // 3. Multi-storey Main Academic Building (3 floors)
  const mainBlock = new THREE.Mesh(track(new THREE.BoxGeometry(42, 12.6, 16)), creamMat);
  mainBlock.position.set(0, baseY + 6.3, -12);
  mainBlock.castShadow = true;
  mainBlock.receiveShadow = true;
  group.add(mainBlock);
  collision?.addBox('mvsr_main_academic', 0, -12, 42, 16, baseY, baseY + 13);

  // Horizontal terracotta floor bands & parapet
  const bandGeo = track(new THREE.BoxGeometry(43.2, 0.7, 17));
  for (const h of [4.2, 8.4, 12.7]) {
    const band = new THREE.Mesh(bandGeo, terracottaMat);
    band.position.set(0, baseY + h, -12);
    band.castShadow = true;
    group.add(band);
  }

  // Front entrance portico & columns
  const porticoRoof = new THREE.Mesh(track(new THREE.BoxGeometry(14, 0.65, 5.8)), terracottaMat);
  porticoRoof.position.set(0, baseY + 4.3, -1.5);
  porticoRoof.castShadow = true;
  group.add(porticoRoof);

  const porticoColGeo = track(new THREE.CylinderGeometry(0.36, 0.4, 4.2, 8));
  for (const cx of [-5.5, -2.0, 2.0, 5.5]) {
    const col = new THREE.Mesh(porticoColGeo, creamMat);
    col.position.set(cx, baseY + 2.1, 0.8);
    col.castShadow = true;
    group.add(col);
    collision?.addCylinder(`mvsr_portico_col_${cx}`, cx, 0.8, 0.45, baseY, baseY + 4.3);
  }

  // Repeating glazed facade windows across 3 storeys
  const winGeo = track(new THREE.BoxGeometry(2.8, 1.85, 0.2));
  for (let floor = 0; floor < 3; floor++) {
    const wy = baseY + 2.1 + floor * 4.2;
    for (let wx = -17; wx <= 17; wx += 4.25) {
      if (floor === 0 && Math.abs(wx) < 5) continue; // Keep main entrance clear
      const winF = new THREE.Mesh(winGeo, glassMat);
      winF.position.set(wx, wy, -3.9);
      group.add(winF);

      const winB = new THREE.Mesh(winGeo, glassMat);
      winB.position.set(wx, wy, -20.1);
      group.add(winB);
    }
  }

  // 4. Proper Playable MVSR Classroom (north windows aligned directly toward Crash Zone -34, -84)
  // Uses shared CLASSROOM_ORIGIN & CLASSROOM_SEATS constants for exact cinematic & spawn alignment.
  const roomGroup = new THREE.Group();
  roomGroup.name = 'mvsr_prepared_classroom';
  roomGroup.position.set(CLASSROOM_ORIGIN.x, baseY, CLASSROOM_ORIGIN.z);

  const rw = CLASSROOM_ORIGIN.width;
  const rd = CLASSROOM_ORIGIN.depth;
  const rh = CLASSROOM_ORIGIN.height;

  const rFloor = new THREE.Mesh(track(new THREE.BoxGeometry(rw, 0.24, rd)), concreteMat);
  rFloor.position.set(0, 0.12, 0);
  rFloor.receiveShadow = true;
  roomGroup.add(rFloor);

  // Back wall (south) with wide open walkable doorway (x = +2.25..+4.55)
  const backW1 = new THREE.Mesh(track(new THREE.BoxGeometry(9.2, rh, 0.35)), creamMat);
  backW1.position.set(-2.4, rh / 2, rd / 2 - 0.18);
  backW1.castShadow = true;
  roomGroup.add(backW1);
  collision?.addBox('mvsr_class_south_l', CLASSROOM_ORIGIN.x - 2.4, CLASSROOM_ORIGIN.z + rd / 2 - 0.18, 9.2, 0.35, baseY, baseY + rh);

  const backW2 = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, rh, 0.35)), creamMat);
  backW2.position.set(5.8, rh / 2, rd / 2 - 0.18);
  roomGroup.add(backW2);
  collision?.addBox('mvsr_class_south_r', CLASSROOM_ORIGIN.x + 5.8, CLASSROOM_ORIGIN.z + rd / 2 - 0.18, 2.4, 0.35, baseY, baseY + rh);

  // West rear wall with small rear pillar
  const westW = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, rh, rd)), creamMat);
  westW.position.set(-rw / 2 + 0.18, rh / 2, 0);
  roomGroup.add(westW);
  collision?.addBox('mvsr_class_west', CLASSROOM_ORIGIN.x - rw / 2 + 0.18, CLASSROOM_ORIGIN.z, 0.35, rd, baseY, baseY + rh);

  // East wall with blackboard & teaching platform
  const eastW = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, rh, rd)), creamMat);
  eastW.position.set(rw / 2 - 0.18, rh / 2, 0);
  roomGroup.add(eastW);
  collision?.addBox('mvsr_class_east', CLASSROOM_ORIGIN.x + rw / 2 - 0.18, CLASSROOM_ORIGIN.z, 0.35, rd, baseY, baseY + rh);

  const board = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 1.65, 5.2)), boardMat);
  board.position.set(rw / 2 - 0.42, 2.15, 0);
  roomGroup.add(board);

  // North wall with large glazed windows facing directly toward the relocated Crash Zone (-34, -84)
  const northLow = new THREE.Mesh(track(new THREE.BoxGeometry(rw, 1.05, 0.35)), creamMat);
  northLow.position.set(0, 0.525, -rd / 2 + 0.18);
  roomGroup.add(northLow);
  const northTop = new THREE.Mesh(track(new THREE.BoxGeometry(rw, 0.72, 0.35)), creamMat);
  northTop.position.set(0, rh - 0.36, -rd / 2 + 0.18);
  roomGroup.add(northTop);
  collision?.addBox('mvsr_class_north', CLASSROOM_ORIGIN.x, CLASSROOM_ORIGIN.z - rd / 2 + 0.18, rw, 0.35, baseY, baseY + rh);

  const northGlass = new THREE.Mesh(track(new THREE.BoxGeometry(rw - 1.2, 2.32, 0.12)), glassMat);
  northGlass.position.set(0, 2.21, -rd / 2 + 0.18);
  roomGroup.add(northGlass);

  // Ceiling tube lights & static fan hubs
  for (const lz of [-2.2, 2.2]) {
    const lightBar = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.1, 0.32)), lampGlowMat);
    lightBar.position.set(0, rh - 0.18, lz);
    roomGroup.add(lightBar);
  }
  const fanHubGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 0.18, 10));
  const fanBladeGeo = track(new THREE.BoxGeometry(1.4, 0.04, 0.16));
  for (const fx of [-2.4, 2.4]) {
    const hub = new THREE.Mesh(fanHubGeo, darkTrimMat);
    hub.position.set(fx, rh - 0.42, 0);
    roomGroup.add(hub);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(fanBladeGeo, darkTrimMat);
      blade.position.set(fx, rh - 0.46, 0);
      blade.rotation.y = (b / 3) * Math.PI * 2;
      roomGroup.add(blade);
    }
  }

  // Terracotta roof slab
  const roof = new THREE.Mesh(track(new THREE.BoxGeometry(rw + 0.8, 0.42, rd + 0.8)), terracottaMat);
  roof.position.set(0, rh + 0.21, 0);
  roof.castShadow = true;
  roomGroup.add(roof);

  // Teacher's podium desk (solid collider)
  const tDesk = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.88, 2.4)), woodMat);
  tDesk.position.set(4.5, 0.56, 0);
  tDesk.castShadow = true;
  roomGroup.add(tDesk);
  collision?.addBox('mvsr_teacher_desk', CLASSROOM_ORIGIN.x + 4.5, CLASSROOM_ORIGIN.z, 1.1, 2.4, baseY, baseY + 1.0);

  // 16 wooden student desks & chairs mapped to CLASSROOM_SEATS (solid desk colliders)
  const deskGeo = track(new THREE.BoxGeometry(0.72, 0.72, 1.55));
  const chairGeo = track(new THREE.BoxGeometry(0.44, 0.45, 0.54));
  for (const seat of CLASSROOM_SEATS) {
    const desk = new THREE.Mesh(deskGeo, woodMat);
    desk.position.set(seat.localX, 0.48, seat.localZ);
    desk.castShadow = true;
    roomGroup.add(desk);
    const chair = new THREE.Mesh(chairGeo, darkTrimMat);
    chair.position.set(seat.localX - 0.62, 0.35, seat.localZ);
    roomGroup.add(chair);
    collision?.addBox(
      `mvsr_desk_${seat.seatIndex}`,
      CLASSROOM_ORIGIN.x + seat.localX,
      CLASSROOM_ORIGIN.z + seat.localZ,
      0.72,
      1.55,
      baseY,
      baseY + 0.9,
    );
  }
  group.add(roomGroup);

  // 5. Supporting campus blocks: Canteen Pavilion, Library Block, Lab Wing
  const canteen = new THREE.Mesh(track(new THREE.BoxGeometry(12, 4.0, 9)), creamMat);
  canteen.position.set(22, baseY + 2.0, 14);
  canteen.castShadow = true;
  group.add(canteen);
  collision?.addBox('mvsr_canteen', 22, 14, 12, 9, baseY, baseY + 4.4);
  const canteenRoof = new THREE.Mesh(track(new THREE.BoxGeometry(13.2, 0.45, 10.2)), terracottaMat);
  canteenRoof.position.set(22, baseY + 4.2, 14);
  group.add(canteenRoof);

  const library = new THREE.Mesh(track(new THREE.BoxGeometry(14, 7.6, 10)), creamMat);
  library.position.set(24, baseY + 3.8, -4);
  library.castShadow = true;
  group.add(library);
  collision?.addBox('mvsr_library', 24, -4, 14, 10, baseY, baseY + 8.0);
  const libRoof = new THREE.Mesh(track(new THREE.BoxGeometry(15, 0.6, 11)), terracottaMat);
  libRoof.position.set(24, baseY + 7.8, -4);
  group.add(libRoof);

  const labWing = new THREE.Mesh(track(new THREE.BoxGeometry(12, 7.2, 10)), creamMat);
  labWing.position.set(-25, baseY + 3.6, -12);
  labWing.castShadow = true;
  group.add(labWing);
  collision?.addBox('mvsr_lab_wing', -25, -12, 12, 10, baseY, baseY + 7.6);
  const labRoof = new THREE.Mesh(track(new THREE.BoxGeometry(13, 0.55, 11)), darkTrimMat);
  labRoof.position.set(-25, baseY + 7.4, -12);
  group.add(labRoof);

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
