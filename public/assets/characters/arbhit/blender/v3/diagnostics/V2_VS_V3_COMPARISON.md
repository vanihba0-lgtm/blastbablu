# ARBHIT (`PLAYER_001`) — V2 vs V3 Facial Identity Comparison

## Compared Assets
- **Original Photo:** `public/assets/characters/arbhit/references/original_photos/arbhit_original_face_photo.jpg`
- **V2 Frontal Render:** `public/assets/characters/arbhit/blender/renders/v2_05_face_closeup_front.png`
- **V3 Frontal Render:** `public/assets/characters/arbhit/blender/v3/renders/v3_01_face_front.png`

## Feature-by-Feature Assessment
| Facial Feature | V2 (`v2_05`) | V3 (`v3_01`) | Match to Original Photo |
|---|---|---|---|
| **Face Silhouette / Jaw** | Slightly tall oval, narrower chin. | Wider cheekbones & midface, stronger rounded-square jaw (`jaw_taper = 0.72`). | **Improved significantly** |
| **Eyebrows** | Too thin & arched too high (surprised look). | Low-set, thick, straight dark brows directly above brow ridge. | **Improved significantly** |
| **Eye Shape & Depth** | Slightly round/wide. | Almond-shaped, narrower vertically, recessed deeply inside sockets. | **Improved** (still has minor iris edge clipping at extreme 3/4) |
| **Nose** | Smooth soft bump; pointy profile. | Broader bridge, softer rounded tip, wider alar wings matching inner eye spacing. | **Improved** (strict side profile still stylized approximation) |
| **Mouth / Lips** | Narrower lips. | Wider, relaxed warm lips with clear horizontal separation line. | **Improved** (closed-mouth neutral rather than open-tooth photo smile) |
| **Cap & Hair Seam** | Dark bangs poked through visor seam. | Clean olive-green 6-panel crown seated flush onto curved visor with crisp white `"26"`. | **Improved significantly** |
| **Pants Hip Seam** | Noticeable horizontal waistband shelf. | Smooth thigh-to-pelvis alignment with flat waistband. | **Improved significantly** |
| **Wrist Accessories** | Verified LEFT `+X` black beads, RIGHT `-X` silver kada. | Preserved and verified in `v3_06` and `v3_09`. | **Correct** |

## Honest Remaining Gaps (Not Yet Claimed Complete)
1. **Expression:** V3 currently uses a closed relaxed smile rather than the open-tooth grin in `arbhit_original_face_photo.jpg`.
2. **Eyelid/Iris Edge:** At close-up, a thin white sliver of sclera/iris curve meets the inner lid margin (`v3_01_face_front.png`).
3. **Side Profile & Hair Flow:** Hair volume covers the skull cleanly with zero rear gaps, though flat layered strand cards/locks can be added after the face is approved.
4. **Kangaroo Pocket & Hoodie Folds:** Slight flat panel overlap remains at the bottom front edge of the hoodie (`v3_06_full_body_front.png`).
5. **Rigging & GLB Export:** Intentionally **deferred** until the user approves the V3 model.
