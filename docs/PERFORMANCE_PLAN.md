# Performance Plan — BLAST BABLU!

Target hardware: Real Android phones in landscape orientation.

## Rendering & Scene Optimizations
- `THREE.WebGLRenderer` with device-aware pixel ratio scaling (`Math.min(window.devicePixelRatio, 2)` / quality presets).
- Geometry and material reuse across characters, props, and buildings.
- `THREE.InstancedMesh` for repeated vegetation, rocks, and props.
- Frustum culling, distance-based visibility, and LODs for distant buildings and Kittus.
- Throttled AI and animation updates for distant Kittu entities.
- Configurable shadow map resolution and quality tiers.
