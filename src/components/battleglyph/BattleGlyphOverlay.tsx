import React, { useRef, useState } from 'react';
import { type GameAction } from '../../game/input/InputTypes';
import { type InputManager } from '../../game/input/InputManager';
import './battleglyph.css';

export interface BattleGlyphOverlayProps {
  inputManager: InputManager;
  handedness: 'right' | 'left';
  controlScale: number;
  lookSensitivity: number;
  contextInteractAvailable?: boolean;
  lowAmmoWarning?: boolean;
  onPauseRequested?: () => void;
}

/**
 * BATTLEGLYPH — Distinctive BLAST BABLU! mobile touch-control prototype.
 * Features:
 * - Adaptive hexagonal energy movement surface (left or right side by handedness)
 * - Dedicated non-conflicting camera drag surface tracking pointerId safely
 * - Segmented mechanical tactical action deck (AIM, SHOOT, JUMP, RELOAD, SWAP, USE)
 * - Multi-touch safe with pointer capture & zero accidental browser scrolling
 */
export function BattleGlyphOverlay({
  inputManager,
  handedness,
  controlScale,
  lookSensitivity,
  contextInteractAvailable = false,
  lowAmmoWarning = false,
  onPauseRequested,
}: BattleGlyphOverlayProps) {
  const movePointerId = useRef<number | null>(null);
  const moveOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [puck, setPuck] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [pressedActions, setPressedActions] = useState<Partial<Record<GameAction, boolean>>>({});

  const maxRadius = 46 * controlScale;

  const setVisualAction = (action: GameAction, active: boolean) => {
    setPressedActions((prev) => ({ ...prev, [action]: active }));
    inputManager.setAction(action, active);
  };

  // --- MOVEMENT SURFACE ---
  const handleMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== null) return;
    movePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    moveOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateMoveFromPoint(e.clientX, e.clientY);
  };

  const updateMoveFromPoint = (clientX: number, clientY: number) => {
    const dx = clientX - moveOrigin.current.x;
    const dy = clientY - moveOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const nx = dist > 0.001 ? dx / dist : 0;
    const ny = dist > 0.001 ? dy / dist : 0;
    const normMag = clamped / maxRadius;

    setPuck({ x: nx * clamped, y: ny * clamped, active: true });
    // Note: screen -Y is forward (+Y in InputFrameState)
    inputManager.setAnalogMove(nx * normMag, -ny * normMag);
  };

  const handleMoveMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    updateMoveFromPoint(e.clientX, e.clientY);
  };

  const handleMoveEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    movePointerId.current = null;
    setPuck({ x: 0, y: 0, active: false });
    inputManager.clearAnalogMove();
  };

  // --- CAMERA DRAG SURFACE ---
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    inputManager.addLookDelta(dx * lookSensitivity, dy * lookSensitivity);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const makeActionHandlers = (action: GameAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setVisualAction(action, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      setVisualAction(action, false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      setVisualAction(action, false);
    },
  });

  const moveAngleDeg = Math.atan2(puck.y, puck.x) * (180 / Math.PI);

  return (
    <div
      className={`bglyph-root ${handedness === 'left' ? 'handed-left' : 'handed-right'}`}
      style={{ '--bglyph-scale': String(controlScale) } as React.CSSProperties}
    >
      {/* Dedicated camera look drag surface behind controls */}
      <div
        className="bglyph-look-surface"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
        aria-label="Camera look surface"
      />

      {/* Adaptive Hexagonal Movement Surface */}
      <div
        className={`bglyph-move-pad ${puck.active ? 'active' : ''}`}
        onPointerDown={handleMoveDown}
        onPointerMove={handleMoveMove}
        onPointerUp={handleMoveEnd}
        onPointerCancel={handleMoveEnd}
        aria-label="Movement control pad"
      >
        <div className="bglyph-hex-outer" />
        <div className="bglyph-hex-ring" />
        {puck.active && (
          <div
            className="bglyph-dir-beam"
            style={{ transform: `rotate(${moveAngleDeg}deg)` }}
          />
        )}
        <div
          className="bglyph-puck"
          style={{
            transform: `translate(${puck.x}px, ${puck.y}px)`,
          }}
        >
          <span className="bglyph-puck-core" />
        </div>
      </div>

      {/* Tactical Segmented Action Deck */}
      <div className="bglyph-action-deck">
        <button
          type="button"
          className={`bglyph-key primary-fire ${pressedActions.shoot ? 'pressed' : ''}`}
          {...makeActionHandlers('shoot')}
        >
          <span className="bglyph-glyph">✦</span>
          <span className="bglyph-label">FIRE</span>
        </button>

        <button
          type="button"
          className={`bglyph-key aim ${pressedActions.aim ? 'pressed' : ''}`}
          {...makeActionHandlers('aim')}
        >
          <span className="bglyph-glyph">⌖</span>
          <span className="bglyph-label">AIM</span>
        </button>

        <button
          type="button"
          className={`bglyph-key jump ${pressedActions.jump ? 'pressed' : ''}`}
          {...makeActionHandlers('jump')}
        >
          <span className="bglyph-glyph">▲</span>
          <span className="bglyph-label">JUMP</span>
        </button>

        <button
          type="button"
          className={`bglyph-key sprint ${pressedActions.sprint ? 'pressed' : ''}`}
          {...makeActionHandlers('sprint')}
        >
          <span className="bglyph-glyph">»</span>
          <span className="bglyph-label">RUN</span>
        </button>

        <button
          type="button"
          className={`bglyph-key reload ${lowAmmoWarning ? 'alert' : ''} ${pressedActions.reload ? 'pressed' : ''}`}
          {...makeActionHandlers('reload')}
        >
          <span className="bglyph-glyph">↻</span>
          <span className="bglyph-label">RLD</span>
        </button>

        <button
          type="button"
          className="bglyph-key swap"
          onPointerDown={(e) => {
            e.stopPropagation();
            inputManager.addWeaponSwitchDelta(1);
          }}
        >
          <span className="bglyph-glyph">⇄</span>
          <span className="bglyph-label">SWAP</span>
        </button>

        {contextInteractAvailable && (
          <button
            type="button"
            className={`bglyph-key interact ${pressedActions.interact ? 'pressed' : ''}`}
            {...makeActionHandlers('interact')}
          >
            <span className="bglyph-glyph">◈</span>
            <span className="bglyph-label">USE</span>
          </button>
        )}
      </div>

      {/* Compact Pause Trigger */}
      <button
        type="button"
        className="bglyph-pause-btn"
        onClick={() => {
          inputManager.triggerAction('pause');
          onPauseRequested?.();
        }}
        aria-label="Pause"
      >
        ❚❚
      </button>
    </div>
  );
}
