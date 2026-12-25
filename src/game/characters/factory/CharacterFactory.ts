import * as THREE from 'three';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { HumanoidSkeletonFactory, type HumanoidRig } from '../rig/HumanoidSkeletonFactory';
import { CharacterSkinningSystem } from '../rig/CharacterSkinningSystem';
import { CharacterMaterialFactory, type CharacterMaterialSet } from '../materials/CharacterMaterialFactory';
import { BodyGeometryFactory } from '../geometry/BodyGeometryFactory';
import { HeadGeometryFactory } from '../geometry/HeadGeometryFactory';
import { HairGeometryFactory } from '../geometry/HairGeometryFactory';
import { ClothingGeometryFactory } from '../geometry/ClothingGeometryFactory';
import { AccessoryGeometryFactory } from '../geometry/AccessoryGeometryFactory';
import { CharacterAnimationController } from '../animation/CharacterAnimationController';

export interface CharacterInstance {
  definition: CharacterDefinition;
  root: THREE.Group;
  rig: HumanoidRig;
  meshes: THREE.SkinnedMesh[];
  materials: CharacterMaterialSet;
  animation: CharacterAnimationController;
  dispose: () => void;
}

/**
 * Reusable procedural CharacterFactory.
 * Produces an independent, genuinely rigged and skinned 3D humanoid
 * from a fixed CharacterDefinition.
 */
export class CharacterFactory {
  static create(def: CharacterDefinition): CharacterInstance {
    const root = new THREE.Group();
    root.name = `Character_${def.id}`;

    const rig = HumanoidSkeletonFactory.create(def.proportions);
    root.add(rig.rootBone);

    const materials = CharacterMaterialFactory.create(def);
    const meshes: THREE.SkinnedMesh[] = [];

    const addMesh = (mesh: THREE.SkinnedMesh) => {
      meshes.push(mesh);
      root.add(mesh);
    };

    // 1. Body skin (smooth weights across torso, arms, hands, ankles)
    const bodySkinGeo = BodyGeometryFactory.buildSkinGeometry(def, rig);
    addMesh(
      CharacterSkinningSystem.createSmoothSkinnedMesh(bodySkinGeo, materials.skin, rig, 'BodySkin'),
    );

    // 2. Head & facial features (bound to head bone so facial proportions never distort)
    const headGeo = HeadGeometryFactory.build(def, rig);
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(headGeo.headSkinGeometry, materials.faceSkin, rig, 'head', 'HeadSkin'));
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(headGeo.scleraGeometry, materials.eyeSclera, rig, 'head', 'EyeSclera'));
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(headGeo.irisGeometry, materials.eyeIris, rig, 'head', 'EyeIris'));
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(headGeo.eyelashGeometry, materials.eyelash, rig, 'head', 'Eyelashes'));
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(headGeo.browGeometry, materials.hair, rig, 'head', 'Eyebrows'));
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(headGeo.lipGeometry, materials.lip, rig, 'head', 'Lips'));

    // 3. Hair
    const hairGeo = HairGeometryFactory.build(def, rig);
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(hairGeo, materials.hair, rig, 'head', 'Hair'));

    // 4. Clothing (smoothly skinned to upper/lower body bones)
    const clothingGeo = ClothingGeometryFactory.build(def, rig);
    addMesh(
      CharacterSkinningSystem.createSmoothSkinnedMesh(
        clothingGeo.topGeometry,
        materials.topFabric,
        rig,
        'TopClothing',
        ['pelvis', 'spine', 'chest', 'neck', 'leftClavicle', 'leftUpperArm', 'rightClavicle', 'rightUpperArm'],
      ),
    );
    addMesh(
      CharacterSkinningSystem.createSmoothSkinnedMesh(
        clothingGeo.topAccentGeometry,
        materials.topAccent,
        rig,
        'TopAccent',
        ['chest', 'neck', 'leftUpperArm', 'rightUpperArm'],
      ),
    );
    addMesh(
      CharacterSkinningSystem.createSmoothSkinnedMesh(
        clothingGeo.bottomGeometry,
        materials.bottomFabric,
        rig,
        'BottomClothing',
        ['pelvis', 'leftUpperLeg', 'leftLowerLeg', 'leftAnkle', 'rightUpperLeg', 'rightLowerLeg', 'rightAnkle'],
      ),
    );

    // 5. Footwear (bound to respective foot bones)
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(clothingGeo.leftShoeBody, materials.shoeBody, rig, 'leftFoot', 'LeftShoeBody'));
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(clothingGeo.leftShoeSole, materials.shoeSole, rig, 'leftFoot', 'LeftShoeSole'));
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(clothingGeo.rightShoeBody, materials.shoeBody, rig, 'rightFoot', 'RightShoeBody'));
    addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(clothingGeo.rightShoeSole, materials.shoeSole, rig, 'rightFoot', 'RightShoeSole'));

    // 6. Accessories
    const accessoriesGeo = AccessoryGeometryFactory.build(def, rig);
    if (accessoriesGeo.capDome && materials.capFabric) {
      addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(accessoriesGeo.capDome, materials.capFabric, rig, 'head', 'CapDome'));
    }
    if (accessoriesGeo.capBadge && materials.capBadge) {
      addMesh(CharacterSkinningSystem.createRigidSkinnedMesh(accessoriesGeo.capBadge, materials.capBadge, rig, 'head', 'CapBadge26'));
    }
    if (accessoriesGeo.leftWristBracelet && materials.beadedBracelet) {
      addMesh(
        CharacterSkinningSystem.createRigidSkinnedMesh(
          accessoriesGeo.leftWristBracelet,
          materials.beadedBracelet,
          rig,
          'leftWrist',
          'LeftWristBeadedBracelet',
        ),
      );
    }
    if (accessoriesGeo.rightWristKada && materials.silverMetal) {
      addMesh(
        CharacterSkinningSystem.createRigidSkinnedMesh(
          accessoriesGeo.rightWristKada,
          materials.silverMetal,
          rig,
          'rightWrist',
          'RightWristSilverKada',
        ),
      );
    }

    const animation = new CharacterAnimationController(root, rig);

    return {
      definition: def,
      root,
      rig,
      meshes,
      materials,
      animation,
      dispose: () => {
        animation.dispose();
        for (const m of meshes) {
          m.geometry.dispose();
        }
        materials.dispose();
      },
    };
  }
}
