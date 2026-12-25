# Character Pipeline — Procedural 3D & Rigging

## Architecture
1. `CharacterDefinition` & `CharacterRegistry` (internal dev data only)
2. `BodyTemplateFactory` (Male and Female proportional templates)
3. `HumanoidSkeletonFactory` (Unified bone hierarchy: Pelvis/Hips, Spine, Chest, Neck, Head, Left/Right Clavicle/Shoulder, UpperArm, Forearm, Wrist/Hand, Fingers, UpperLeg, LowerLeg, Ankle/Foot, Toes)
4. Procedural Geometry Factories:
   - `HeadGeometryFactory` & `FacialFeatureFactory`
   - `HairGeometryFactory`
   - `ClothingGeometryFactory`
   - `AccessoryGeometryFactory`
5. `CharacterMaterialFactory` (PBR `MeshStandardMaterial` for skin, hair, fabric, rubber, shoes, metal, accessories, eyes)
6. `CharacterSkinningSystem` (Smooth vertex-to-bone skin weights + `THREE.SkinnedMesh` binding)
7. `CharacterAnimationController` (Shared `THREE.AnimationClip` library with `THREE.AnimationMixer` crossfade blending and in-place locomotion)
8. `CharacterFactory` (Assembles a complete, independently animatable `CharacterInstance`)

## Reference Image Workflow
Place ChatGPT-prepared reference artwork (front, three-quarter, side, back, face close-up, clothing/accessory details) in:
`public/assets/characters/<slug>/references/`

Characters are only finalized for likeness after their reference artwork is physically present in the workspace.
