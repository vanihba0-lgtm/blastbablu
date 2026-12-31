import { describe, expect, it } from 'vitest';
import {
  createEnvelope,
  MAX_MESSAGE_BYTES,
  parseEnvelope,
  PROTOCOL_VERSION,
} from '../NetworkProtocol';
import { decodeOfflineSignal, encodeOfflineSignal } from '../OfflineSignalingCodec';

describe('NetworkProtocol & OfflineSignalingCodec', () => {
  it('validates properly formed envelopes and rejects malformed/wrong-version messages', () => {
    const env = createEnvelope('PLAYER_TRANSFORM', 'P1', 'BB-1234', 1, {
      playerId: 'P1',
      characterId: 'PLAYER_001',
      x: 1.5,
      y: 0,
      z: -2.25,
      facingYaw: 0.4,
      aiming: false,
      shooting: false,
      grounded: true,
    });
    const parsed = parseEnvelope(JSON.stringify(env));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.envelope.v).toBe(PROTOCOL_VERSION);
      expect(parsed.envelope.type).toBe('PLAYER_TRANSFORM');
    }

    expect(parseEnvelope('not-json').ok).toBe(false);
    expect(parseEnvelope('x'.repeat(MAX_MESSAGE_BYTES + 1)).ok).toBe(false);
    expect(parseEnvelope(JSON.stringify({ ...env, v: 999 })).ok).toBe(false);
    expect(parseEnvelope(JSON.stringify({ ...env, type: 'BOGUS' })).ok).toBe(false);
    expect(
      parseEnvelope(
        JSON.stringify({
          ...env,
          payload: { ...env.payload, x: 99999 },
        }),
      ).ok,
    ).toBe(false);
  });

  it('round-trips offline SDP offer/answer tokens and rejects corrupted tokens', () => {
    const fakeSdp = 'v=0\r\no=- 12345 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n';
    const offerToken = encodeOfflineSignal({
      kind: 'offer',
      roomCode: 'BB-ABCD',
      senderId: 'HOST-1',
      sdp: fakeSdp,
    });
    expect(offerToken.startsWith('BB1:O:')).toBe(true);

    const decoded = decodeOfflineSignal(offerToken);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.bundle.kind).toBe('offer');
      expect(decoded.bundle.roomCode).toBe('BB-ABCD');
      expect(decoded.bundle.senderId).toBe('HOST-1');
      expect(decoded.bundle.sdp).toBe(fakeSdp);
    }

    expect(decodeOfflineSignal('WRONG:DATA').ok).toBe(false);
    expect(decodeOfflineSignal('BB1:O:%%%bad%%%').ok).toBe(false);
  });
});
