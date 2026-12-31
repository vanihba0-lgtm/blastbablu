import { useEffect, useState } from 'react';
import { type MultiplayerSessionManager, type SessionDiagnostics } from '../../game/multiplayer/MultiplayerSessionManager';

export interface NetDiagnosticsPanelProps {
  session: MultiplayerSessionManager;
}

/**
 * Compact development-only network diagnostics drawer.
 * Displays real transport & session metrics without exposing sensitive network details.
 */
export function NetDiagnosticsPanel({ session }: NetDiagnosticsPanelProps) {
  const [open, setOpen] = useState(false);
  const [diag, setDiag] = useState<SessionDiagnostics>(() => session.getDiagnostics());
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => {
      setDiag(session.getDiagnostics());
      setNowMs(Date.now());
    }, 500);
    return () => clearInterval(id);
  }, [open, session]);

  const ageLabel =
    diag.lastReceivedAtMs !== null && nowMs > 0
      ? `${Math.max(0, nowMs - diag.lastReceivedAtMs)} ms ago`
      : '—';

  return (
    <div style={{ position: 'fixed', bottom: 14, right: 14, zIndex: 45, fontSize: '0.72rem' }}>
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setDiag(session.getDiagnostics());
            setNowMs(Date.now());
            setOpen(true);
          }}
          style={{
            background: 'rgba(14, 20, 30, 0.78)',
            color: '#9fb0c9',
            border: '1px solid #33415c',
            borderRadius: 6,
            padding: '5px 10px',
            cursor: 'pointer',
          }}
        >
          Net Diag
        </button>
      ) : (
        <div
          style={{
            width: 260,
            background: 'rgba(12, 17, 26, 0.94)',
            color: '#e2e8f0',
            border: '1px solid #33415c',
            borderRadius: 8,
            padding: 10,
            lineHeight: 1.5,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <strong style={{ color: '#86efac' }}>NET DIAGNOSTICS</strong>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                background: 'transparent',
                color: '#9fb0c9',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>
          <div>Role: <strong>{diag.role}</strong> · Mode: <strong>{diag.mode}</strong></div>
          <div>Room: <strong>{diag.roomId}</strong> · Peers: <strong>{diag.connectedPlayers}</strong></div>
          <div>State: <strong>{diag.transport.state}</strong> ({diag.flowState})</div>
          <div>TX: {diag.transport.messagesSent} · RX: {diag.transport.messagesReceived} · Drop: {diag.transport.invalidMessagesDropped}</div>
          <div>RTT: {diag.rttMs !== null ? `${diag.rttMs} ms` : '—'} · Last RX: {ageLabel}</div>
          {diag.transport.peers.map((p) => (
            <div key={p.peerId} style={{ color: '#9fb0c9', marginTop: 4, borderTop: '1px solid #243247', paddingTop: 3 }}>
              <div><strong>{p.peerId}</strong>: {p.connectionState}</div>
              <div>ICE: {p.iceConnectionState ?? '—'} · Cand: {p.selectedCandidateType ?? '—'}</div>
              <div>TURN Relay: {p.usingTurnRelay ? 'YES' : 'NO'} · DC: [{p.reliableChannelState}/{p.stateChannelState}]</div>
            </div>
          ))}
          {diag.transport.lastDisconnectReason && (
            <div style={{ color: '#fbbf24', marginTop: 4 }}>
              {diag.transport.lastDisconnectReason}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
