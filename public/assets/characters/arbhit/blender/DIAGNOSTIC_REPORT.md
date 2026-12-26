# ARBHIT (`PLAYER_001`) — Quality Reset Diagnostic Report

## 1. Why the Previous Blender Model (`cp05_final_review.blend`) Failed Visual Approval
After inspecting all 10 previous renders (`01`–`10`) against `original_photos/arbhit_original_face_photo.jpg` and `approved_anime_reference/arbhit_anime_approved_full_sheet.jpg`:

| Area | Failure in Previous Pass (`cp05`) | Root Cause | Required Reconstruction |
|---|---|---|---|
| **Face Shape & Likeness** | Chin overly narrow/pointed, lower face lacked adult male width and warmth. | Excessive lower-sphere taper (`t**1.55` to `0.56`) without enough mandibular/cheek fullness. | Rebuild adult male skull, fuller cheeks, broader rounded-square jaw matching the photo. |
| **Eyes & Eyelids** | Eyes protruded noticeably in `07_face_closeup_side.png` and felt flat/pasted on in front view. | Shallow orbital sockets + sclera spheres placed too far forward + thin curve lashes not wrapping the eye. | Carve deeper orbital sockets, recess eyeballs, add sculpted upper and lower eyelids hugging each eye. |
| **Nose** | Looked like a soft bump in front view and slightly upturned/pointed in profile. | Insufficient straight nasal bridge definition and weak alar wing separation. | Sculpt straighter bridge, natural rounded tip, and defined nostril wings matching the photo. |
| **Mouth / Expression** | Lips looked thin, pale, and pinched with no natural warmth. | Narrow curve strips with flat pale lip material. | Build fuller, wider, naturally contoured neutral-to-warm lips matching the photo proportions. |
| **Neck Transition** | Subtle horizontal step/ledge under the chin (`05_face_closeup_front.png`). | Neck cylinder scaled down (`0.86`) stopped abruptly inside the jaw. | Sculpt continuous submental-to-neck-to-trapezius transition with proper adult male neck width. |
| **Hair & Cap Seam** | Side/rear hair clumps looked like stiff tubular spikes sticking out (`06`, `07`); dark hair ridge poked across the front brim seam. | Thick unflattened NURBS curves with constant radial cross-sections + cap crown floating slightly above bangs. | Build a smooth sculpted hair volume hugging the cranium with flat, contour-following locks and a seated 6-panel cap. |
| **Shoulders & Sleeves** | Sleeves looked like puffy rounded cushions disconnected from the torso. | Separate Subsurf cylinder sleeves with sharp shoulder intersection seams. | Build continuous sloping trapezius-to-shoulder-to-sleeve silhouette with gentle downward arm angle (`~12°`) and soft cloth folds. |
| **Hoodie Details** | Kangaroo pocket bulged; hood wasn't clearly visible from the front; surface looked plastic-smooth. | Lofted pocket protruded in `-Y`; hood curve sat too far back; zero surface fold sculpting. | Flatten kangaroo pocket flush to torso, sculpt a visible collar/hood drape, add drawstrings with aglets and subtle cloth folds. |
| **Cargo Joggers** | Waistband looked like a puffy inflated donut (`08`, `09`). | `Subsurf` applied to a short 3-ring pelvis cylinder inflated it outward into a rounded torus. | Replace with a flat tailored waistband tucked cleanly under the hoodie hem, continuous pelvis-to-thighs, knee creases, and flat cargo pockets. |
| **Clogs** | Smooth oval slippers lacking recognizable Crocs-style ventilation holes and chunky sole silhouette. | Unfeatured lofted oval without recessed holes or sole tread rim. | Sculpt rounded toe box, raised ankle collar opening, visible dark ventilation hole array, contoured thick sole, and riveted heel strap. |

## 2. What Is Preserved
- Original reference images in `public/assets/characters/arbhit/references/` (untouched).
- Previous checkpoints `cp01_head_hair_cap.blend` through `cp05_final_review.blend` (untouched).
- Existing Three.js procedural implementation in `src/` (untouched fallback).
- Correct anatomical wrist accessory assignments:
  - **LEFT wrist (`+X`):** Black beaded bracelet.
  - **RIGHT wrist (`-X`):** Metallic silver kada.
- Validated `127.0.0.1:9876` localhost-only Blender MCP setup.

## 3. Reconstruction Strategy (Human First, Controlled Stylization Second)
Build `arbhit_character_v2.blend` (saving checkpoints `cp06`–`cp10` while keeping `cp01`–`cp05` intact) using Blender 5.3.1 collections:
- `ARBHIT_CHARACTER` / `ARBHIT_ROOT`
- `ARBHIT_ANATOMY`
- `ARBHIT_HEAD`
- `ARBHIT_HAIR`
- `ARBHIT_CAP`
- `ARBHIT_CLOTHING`
- `ARBHIT_ACCESSORIES`
- `ARBHIT_STUDIO`
- `ARBHIT_CAMERAS`
