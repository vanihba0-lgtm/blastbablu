import { useEffect, useRef, useState } from 'react';
import { CHARACTER_DEFINITIONS, ROSTER_SLOTS } from '../game/characters/definitions/CharacterRegistry';
import {
  CharacterPreviewController,
  type CameraAnglePreset,
  type LightingPreset,
} from '../game/characters/selection/CharacterPreviewController';
import { type LocomotionClipName } from '../game/characters/animation/CharacterAnimationController';

const LAB_MODEL_KEYS = ['PLAYER_001', 'LAB_MALE_TEMPLATE', 'LAB_FEMALE_TEMPLATE'] as const;

export function CharacterLabScreen() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<CharacterPreviewController | null>(null);

  const [selectedKey, setSelectedKey] = useState<string>('PLAYER_001');
  const [clip, setClip] = useState<LocomotionClipName>('idle');
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [multiInstance, setMultiInstance] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>('neutral_studio');
  const [showRoster, setShowRoster] = useState(false);

  const currentDef = CHARACTER_DEFINITIONS[selectedKey];

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ctrl = new CharacterPreviewController(el);
    controllerRef.current = ctrl;
    ctrl.loadCharacter(CHARACTER_DEFINITIONS[selectedKey]);
    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    controllerRef.current?.loadCharacter(currentDef);
  }, [currentDef]);

  const handleClip = (next: LocomotionClipName) => {
    setClip(next);
    controllerRef.current?.setAnimation(next);
  };

  const handleAngle = (angle: CameraAnglePreset) => {
    controllerRef.current?.setCameraAngle(angle);
  };

  return (
    <div className="lab-shell">
      <header className="lab-header">
        <div className="lab-brand">
          <span className="lab-badge">INTERNAL DEV TOOL</span>
          <h1>BLAST BABLU! — Character Lab</h1>
        </div>
        <div className="lab-header-actions">
          <button
            type="button"
            className={`lab-btn ${showRoster ? 'active' : ''}`}
            onClick={() => setShowRoster((v) => !v)}
          >
            {showRoster ? 'Hide 12-Player Roster' : '12-Player Roster Status'}
          </button>
        </div>
      </header>

      <main className="lab-main">
        <div className="lab-viewport" ref={viewportRef}>
          {currentDef.likenessStatus === 'pending_references' && (
            <div className="lab-warning-banner">
              <strong>Reference Artwork Pending:</strong> Place Arbhit&apos;s front, 3/4, side, and close-up
              references in <code>{currentDef.referenceDir}</code> to finalize facial likeness.
              Currently displaying procedural outfit, rig, and accessories prototype.
            </div>
          )}
        </div>

        <aside className="lab-panel">
          <section className="lab-section">
            <h2>Prototype Model</h2>
            <div className="lab-btn-grid">
              {LAB_MODEL_KEYS.map((key) => {
                const def = CHARACTER_DEFINITIONS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    className={`lab-btn ${selectedKey === key ? 'active' : ''}`}
                    onClick={() => setSelectedKey(key)}
                  >
                    {def.nickname}
                  </button>
                );
              })}
            </div>
            <div className="lab-meta">
              <div><strong>ID:</strong> {currentDef.id}</div>
              <div><strong>Template:</strong> {currentDef.template}</div>
              {currentDef.tagline && (
                <div><strong>Tagline:</strong> &ldquo;{currentDef.tagline}&rdquo;</div>
              )}
            </div>
          </section>

          <section className="lab-section">
            <h2>Shared Locomotion Clips</h2>
            <div className="lab-btn-grid four">
              {(['idle', 'walk', 'run', 'jump'] as LocomotionClipName[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`lab-btn ${clip === c ? 'active' : ''}`}
                  onClick={() => handleClip(c)}
                >
                  {c.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="lab-row">
              <button
                type="button"
                className={`lab-btn ${paused ? 'active' : ''}`}
                onClick={() => {
                  const next = !paused;
                  setPaused(next);
                  controllerRef.current?.setPaused(next);
                }}
              >
                {paused ? 'Resume' : 'Pause'}
              </button>
              <label className="lab-slider">
                <span>Speed: {speed.toFixed(2)}x</span>
                <input
                  type="range"
                  min="0.25"
                  max="2"
                  step="0.05"
                  value={speed}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setSpeed(val);
                    controllerRef.current?.setSpeed(val);
                  }}
                />
              </label>
            </div>
          </section>

          <section className="lab-section">
            <h2>Camera Angles</h2>
            <div className="lab-btn-grid">
              {(
                [
                  ['full_body', 'Full Body'],
                  ['front', 'Front'],
                  ['three_quarter', '3/4'],
                  ['left_profile', 'Left Profile'],
                  ['right_profile', 'Right Profile'],
                  ['back', 'Back'],
                  ['closeup', 'Face Close-Up'],
                  ['head_side_closeup', 'Head Side'],
                  ['hands_closeup', 'Hands & Wrists'],
                  ['shoes_closeup', 'Shoes'],
                ] as Array<[CameraAnglePreset, string]>
              ).map(([angle, label]) => (
                <button
                  key={angle}
                  type="button"
                  className="lab-btn"
                  onClick={() => handleAngle(angle)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="lab-section">
            <h2>Lighting &amp; Rig Debug</h2>
            <div className="lab-btn-grid">
              {(
                [
                  ['neutral_studio', 'Neutral Studio'],
                  ['island_noon', 'Island Noon'],
                  ['classroom', 'Classroom'],
                  ['sunset', 'Sunset'],
                ] as Array<[LightingPreset, string]>
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  className={`lab-btn ${lighting === preset ? 'active' : ''}`}
                  onClick={() => {
                    setLighting(preset);
                    controllerRef.current?.setLightingPreset(preset);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="lab-toggles">
              <label>
                <input
                  type="checkbox"
                  checked={showSkeleton}
                  onChange={(e) => {
                    setShowSkeleton(e.target.checked);
                    controllerRef.current?.setShowSkeleton(e.target.checked);
                  }}
                />
                Show Humanoid Skeleton
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={wireframe}
                  onChange={(e) => {
                    setWireframe(e.target.checked);
                    controllerRef.current?.setWireframe(e.target.checked);
                  }}
                />
                Wireframe
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={multiInstance}
                  onChange={(e) => {
                    setMultiInstance(e.target.checked);
                    controllerRef.current?.setMultiInstance(e.target.checked);
                  }}
                />
                Multi-Instance Test (2x Independent)
              </label>
            </div>
          </section>
        </aside>

        {showRoster && (
          <div className="lab-roster-drawer">
            <h3>Fixed 12-Player Roster (No Player Customization)</h3>
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nickname</th>
                  <th>Gender</th>
                  <th>Reference Directory</th>
                </tr>
              </thead>
              <tbody>
                {ROSTER_SLOTS.map((slot) => (
                  <tr key={slot.playerId}>
                    <td>{slot.playerId}</td>
                    <td>{slot.nickname}</td>
                    <td>{slot.gender}</td>
                    <td><code>{slot.referenceDir}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
