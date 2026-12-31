export type SignalKind = 'offer' | 'answer';

export interface OfflineSignalBundle {
  kind: SignalKind;
  roomCode: string;
  senderId: string;
  sdp: string;
}

const PREFIX_OFFER = 'BB1:O:';
const PREFIX_ANSWER = 'BB1:A:';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes a complete non-trickle WebRTC SDP description into a compact,
 * copy-paste / QR-ready offline pairing token requiring zero internet servers.
 */
export function encodeOfflineSignal(bundle: OfflineSignalBundle): string {
  const prefix = bundle.kind === 'offer' ? PREFIX_OFFER : PREFIX_ANSWER;
  const json = JSON.stringify({
    r: bundle.roomCode,
    p: bundle.senderId,
    s: bundle.sdp,
  });
  return `${prefix}${toBase64Url(json)}`;
}

export function decodeOfflineSignal(
  token: string,
): { ok: true; bundle: OfflineSignalBundle } | { ok: false; error: string } {
  const trimmed = token.trim();
  let kind: SignalKind;
  let body: string;

  if (trimmed.startsWith(PREFIX_OFFER)) {
    kind = 'offer';
    body = trimmed.slice(PREFIX_OFFER.length);
  } else if (trimmed.startsWith(PREFIX_ANSWER)) {
    kind = 'answer';
    body = trimmed.slice(PREFIX_ANSWER.length);
  } else {
    return { ok: false, error: 'Invalid pairing code prefix. Expected BB1:O: or BB1:A:.' };
  }

  try {
    const raw = fromBase64Url(body);
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (typeof obj.r !== 'string' || typeof obj.p !== 'string' || typeof obj.s !== 'string') {
      return { ok: false, error: 'Pairing code is missing required fields.' };
    }
    if (!obj.s.includes('v=0')) {
      return { ok: false, error: 'Pairing code does not contain a valid SDP description.' };
    }
    return {
      ok: true,
      bundle: {
        kind,
        roomCode: obj.r,
        senderId: obj.p,
        sdp: obj.s,
      },
    };
  } catch {
    return { ok: false, error: 'Corrupted or truncated pairing code.' };
  }
}
