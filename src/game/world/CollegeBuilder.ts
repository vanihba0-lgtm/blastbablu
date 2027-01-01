import * as THREE from 'three';
import { sampleIslandHeight } from './TerrainBuilder';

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
export function createMvsrCollege(): CollegeBundle {
  const group = new THREE.Group();
  group.name = 'district_mvsr_engineering_college';

  const baseY = sampleIslandHeight(0, 0);
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Warm South Indian campus material palette
  const creamMat = track(new THREE.MeshStandardMaterial({ color: '#e8dcc4', roughness: 0.85 }));
  const terracottaMat = track(new THREE.MeshStandardMaterial({ color: '#b85b3c', roughness: 0.82 }));
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: '#9ca09e', roughness: 0.92 }));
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
  const woodMat = track(new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.88 }));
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

  const rightWall = new THREE.Mesh(sideWallGeo, creamMat);
  rightWall.position.set(34, baseY + 1.2, 4);
  rightWall.castShadow = true;
  group.add(rightWall);

  const frontSegGeo = track(new THREE.BoxGeometry(24, 2.4, 1.1));
  const frontLeft = new THREE.Mesh(frontSegGeo, creamMat);
  frontLeft.position.set(-22, baseY + 1.2, 35);
  group.add(frontLeft);
  const frontRight = new THREE.Mesh(frontSegGeo, creamMat);
  frontRight.position.set(22, baseY + 1.2, 35);
  group.add(frontRight);

  // 3. Multi-storey Main Academic Building (3 floors)
  const mainBlock = new THREE.Mesh(track(new THREE.BoxGeometry(42, 12.6, 16)), creamMat);
  mainBlock.position.set(0, baseY + 6.3, -12);
  mainBlock.castShadow = true;
  mainBlock.receiveShadow = true;
  group.add(mainBlock);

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

  // 4. Prepared Corner Classroom Wing (north-west facing the Spaceship Crash Zone)
  // Built with open doorway, tiled floor, desks, chairs, teacher podium, blackboard, and window bay.
  const roomGroup = new THREE.Group();
  roomGroup.name = 'mvsr_prepared_classroom';
  roomGroup.position.set(-22, baseY, 10);

  const rFloor = new THREE.Mesh(track(new THREE.BoxGeometry(11, 0.24, 9)), concreteMat);
  rFloor.position.set(0, 0.12, 0);
  rFloor.receiveShadow = true;
  roomGroup.add(rFloor);

  // Back wall (south) with doorway opening
  const backW1 = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 3.8, 0.35)), creamMat);
  backW1.position.set(-1.9, 1.9, 4.3);
  roomGroup.add(backW1);
  const backW2 = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 3.8, 0.35)), creamMat);
  backW2.position.set(4.6, 1.9, 4.3);
  roomGroup.add(backW2);

  // East wall with blackboard
  const eastW = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 3.8, 9)), creamMat);
  eastW.position.set(5.35, 1.9, 0);
  roomGroup.add(eastW);

  const board = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 1.5, 4.4)), boardMat);
  board.position.set(5.1, 2.0, 0);
  roomGroup.add(board);

  // North & West walls with large glazed windows facing the distant Crash Zone (-48, -148)
  const northLow = new THREE.Mesh(track(new THREE.BoxGeometry(11, 1.1, 0.35)), creamMat);
  northLow.position.set(0, 0.55, -4.3);
  roomGroup.add(northLow);
  const northGlass = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 1.9, 0.12)), glassMat);
  northGlass.position.set(0, 2.05, -4.3);
  roomGroup.add(northGlass);

  const roof = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, 0.4, 9.6)), terracottaMat);
  roof.position.set(0, 3.9, 0);
  roof.castShadow = true;
  roomGroup.add(roof);

  // Teacher's desk
  const tDesk = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.85, 2.2)), woodMat);
  tDesk.position.set(3.2, 0.54, 0);
  roomGroup.add(tDesk);

  // Student desks & chairs (3 rows x 3 columns)
  const deskGeo = track(new THREE.BoxGeometry(0.75, 0.72, 1.65));
  const chairGeo = track(new THREE.BoxGeometry(0.45, 0.46, 0.55));
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const dx = 0.6 - row * 2.1;
      const dz = -2.4 + col * 2.4;
      const desk = new THREE.Mesh(deskGeo, woodMat);
      desk.position.set(dx, 0.48, dz);
      roomGroup.add(desk);
      const chair = new THREE.Mesh(chairGeo, darkTrimMat);
      chair.position.set(dx - 0.68, 0.35, dz);
      roomGroup.add(chair);
    }
  }
  group.add(roomGroup);

  // 5. Supporting campus blocks: Canteen Pavilion, Library Block, Lab Wing
  const canteen = new THREE.Mesh(track(new THREE.BoxGeometry(12, 4.0, 9)), creamMat);
  canteen.position.set(22, baseY + 2.0, 14);
  canteen.castShadow = true;
  group.add(canteen);
  const canteenRoof = new THREE.Mesh(track(new THREE.BoxGeometry(13.2, 0.45, 10.2)), terracottaMat);
  canteenRoof.position.set(22, baseY + 4.2, 14);
  group.add(canteenRoof);

  const library = new THREE.Mesh(track(new THREE.BoxGeometry(14, 7.6, 10)), creamMat);
  library.position.set(24, baseY + 3.8, -4);
  library.castShadow = true;
  group.add(library);
  const libRoof = new THREE.Mesh(track(new THREE.BoxGeometry(15, 0.6, 11)), terracottaMat);
  libRoof.position.set(24, baseY + 7.8, -4);
  group.add(libRoof);

  const labWing = new THREE.Mesh(track(new THREE.BoxGeometry(12, 7.2, 10)), creamMat);
  labWing.position.set(-25, baseY + 3.6, -12);
  labWing.castShadow = true;
  group.add(labWing);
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
