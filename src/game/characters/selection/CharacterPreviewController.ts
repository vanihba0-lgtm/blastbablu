import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { type CharacterDefinition } from '../definitions/CharacterDefinition';
import { CharacterFactory, type CharacterInstance } from '../factory/CharacterFactory';
import { type LocomotionClipName } from '../animation/CharacterAnimationController';

export type LightingPreset = 'neutral_studio' | 'island_noon' | 'classroom' | 'sunset';
export type CameraAnglePreset =
  | 'full_body'
  | 'front'
  | 'three_quarter'
  | 'left_profile'
  | 'right_profile'
  | 'back'
  | 'closeup'
  | 'head_side_closeup'
  | 'hands_closeup'
  | 'shoes_closeup';

/**
 * Manages the Three.js WebGLRenderer viewport for the internal Character Lab
 * (and future character selection preview).
 */
export class CharacterPreviewController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private instances: CharacterInstance[] = [];
  private skeletonHelpers: THREE.SkeletonHelper[] = [];
  private showSkeleton = false;
  private wireframe = false;
  private multiInstance = false;
  private currentDef: CharacterDefinition | null = null;
  private currentClip: LocomotionClipName = 'idle';
  private animationFrameId = 0;
  private lastTime = performance.now();

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#272b34');

    this.camera = new THREE.PerspectiveCamera(
      40,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      50,
    );
    this.camera.position.set(0.65, 1.35, 2.55);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 0.98, 0);
    this.controls.minDistance = 0.6;
    this.controls.maxDistance = 6.0;
    this.controls.maxPolarAngle = Math.PI * 0.52;

    // Studio + Island Lighting (balanced frontal key + soft fill + rim so face is never dark)
    this.hemiLight = new THREE.HemisphereLight('#f6f8fc', '#555860', 1.25);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fffaf2', 1.85);
    this.keyLight.position.set(1.6, 3.2, 3.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 14;
    this.keyLight.shadow.camera.left = -2.5;
    this.keyLight.shadow.camera.right = 2.5;
    this.keyLight.shadow.camera.top = 3;
    this.keyLight.shadow.camera.bottom = -1;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#c6d8f5', 0.95);
    this.rimLight.position.set(-2.4, 2.2, -2.4);
    this.scene.add(this.rimLight);

    // Ground platform & subtle grid
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 48),
      new THREE.MeshStandardMaterial({ color: '#1e2532', roughness: 0.85, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(6, 16, '#39465c', '#262f3f');
    grid.position.y = 0.002;
    this.scene.add(grid);

    window.addEventListener('resize', this.handleResize);
    this.animate();
  }

  private handleResize = () => {
    if (!this.container) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  loadCharacter(def: CharacterDefinition): void {
    this.currentDef = def;
    this.clearInstances();

    const offsets = this.multiInstance ? [-0.55, 0.55] : [0];
    offsets.forEach((xOffset, idx) => {
      const instance = CharacterFactory.create(def);
      instance.root.position.set(xOffset, 0, 0);
      this.scene.add(instance.root);
      this.instances.push(instance);

      const helper = new THREE.SkeletonHelper(instance.root);
      helper.visible = this.showSkeleton;
      this.scene.add(helper);
      this.skeletonHelpers.push(helper);

      // In multi-instance mode, offset the second instance's clip or phase
      if (this.multiInstance && idx === 1) {
        instance.animation.play(this.currentClip === 'idle' ? 'walk' : 'idle', 0.05);
      } else {
        instance.animation.play(this.currentClip, 0.05);
      }
    });

    this.applyWireframe();
  }

  private clearInstances(): void {
    for (const helper of this.skeletonHelpers) {
      this.scene.remove(helper);
      helper.dispose();
    }
    this.skeletonHelpers = [];

    for (const inst of this.instances) {
      this.scene.remove(inst.root);
      inst.dispose();
    }
    this.instances = [];
  }

  setAnimation(clip: LocomotionClipName): void {
    this.currentClip = clip;
    this.instances.forEach((inst, idx) => {
      if (this.multiInstance && idx === 1) {
        inst.animation.play(clip === 'idle' ? 'walk' : 'idle');
      } else {
        inst.animation.play(clip);
      }
    });
  }

  setPaused(paused: boolean): void {
    for (const inst of this.instances) {
      inst.animation.setPaused(paused);
    }
  }

  setSpeed(speed: number): void {
    for (const inst of this.instances) {
      inst.animation.setSpeed(speed);
    }
  }

  setShowSkeleton(show: boolean): void {
    this.showSkeleton = show;
    for (const helper of this.skeletonHelpers) {
      helper.visible = show;
    }
  }

  setWireframe(wireframe: boolean): void {
    this.wireframe = wireframe;
    this.applyWireframe();
  }

  private applyWireframe(): void {
    for (const inst of this.instances) {
      for (const mesh of inst.meshes) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if ('wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = this.wireframe;
          }
        }
      }
    }
  }

  setMultiInstance(enabled: boolean): void {
    this.multiInstance = enabled;
    if (this.currentDef) {
      this.loadCharacter(this.currentDef);
    }
  }

  setLightingPreset(preset: LightingPreset): void {
    if (preset === 'neutral_studio') {
      this.scene.background = new THREE.Color('#272b34');
      this.hemiLight.color.set('#f4f6fa');
      this.hemiLight.groundColor.set('#444750');
      this.hemiLight.intensity = 1.05;
      this.keyLight.color.set('#ffffff');
      this.keyLight.intensity = 2.0;
      this.rimLight.color.set('#c6d8f5');
      this.rimLight.intensity = 0.9;
    } else if (preset === 'island_noon') {
      this.scene.background = new THREE.Color('#141923');
      this.hemiLight.color.set('#dce9ff');
      this.hemiLight.groundColor.set('#3a342c');
      this.hemiLight.intensity = 0.95;
      this.keyLight.color.set('#fff6e8');
      this.keyLight.intensity = 2.1;
      this.rimLight.color.set('#6cb4ff');
      this.rimLight.intensity = 0.85;
    } else if (preset === 'classroom') {
      this.scene.background = new THREE.Color('#1d2026');
      this.hemiLight.color.set('#f2f4f8');
      this.hemiLight.groundColor.set('#4c453e');
      this.hemiLight.intensity = 1.1;
      this.keyLight.color.set('#fffdf5');
      this.keyLight.intensity = 1.6;
      this.rimLight.color.set('#a8c4e0');
      this.rimLight.intensity = 0.45;
    } else {
      this.scene.background = new THREE.Color('#211720');
      this.hemiLight.color.set('#ffb88c');
      this.hemiLight.groundColor.set('#2c2233');
      this.hemiLight.intensity = 0.85;
      this.keyLight.color.set('#ff9955');
      this.keyLight.intensity = 2.25;
      this.rimLight.color.set('#8075ff');
      this.rimLight.intensity = 1.0;
    }
  }

  setCameraAngle(angle: CameraAnglePreset): void {
    if (angle === 'full_body') {
      this.camera.position.set(0.45, 1.05, 2.85);
      this.controls.target.set(0, 0.92, 0);
    } else if (angle === 'front') {
      this.camera.position.set(0, 1.15, 2.55);
      this.controls.target.set(0, 0.98, 0);
    } else if (angle === 'three_quarter') {
      this.camera.position.set(1.35, 1.35, 2.25);
      this.controls.target.set(0, 0.98, 0);
    } else if (angle === 'left_profile') {
      this.camera.position.set(2.55, 1.15, 0);
      this.controls.target.set(0, 0.98, 0);
    } else if (angle === 'right_profile') {
      this.camera.position.set(-2.55, 1.15, 0);
      this.controls.target.set(0, 0.98, 0);
    } else if (angle === 'back') {
      this.camera.position.set(0, 1.15, -2.55);
      this.controls.target.set(0, 0.98, 0);
    } else if (angle === 'closeup') {
      // Complete face close-up (frames full head, cap, ears, and chin cleanly)
      this.camera.position.set(0.14, 1.64, 0.88);
      this.controls.target.set(0, 1.6, 0);
    } else if (angle === 'head_side_closeup') {
      this.camera.position.set(0.85, 1.64, 0.12);
      this.controls.target.set(0, 1.6, 0);
    } else if (angle === 'hands_closeup') {
      this.camera.position.set(0.35, 0.92, 0.95);
      this.controls.target.set(0, 0.86, 0);
    } else {
      // Shoes close-up
      this.camera.position.set(0.38, 0.28, 0.78);
      this.controls.target.set(0, 0.1, 0.05);
    }
    this.controls.update();
  }

  private animate = () => {
    this.animationFrameId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    for (const inst of this.instances) {
      inst.animation.update(dt);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    cancelAnimationFrame(this.animationFrameId);
    window.removeEventListener('resize', this.handleResize);
    this.clearInstances();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
