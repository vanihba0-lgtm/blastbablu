import {
  type ConnectionLifecycleState,
} from './MultiplayerTypes';
import {
  decodeOfflineSignal,
  encodeOfflineSignal,
  type OfflineSignalBundle,
} from './OfflineSignalingCodec';

export interface PeerDiagnostics {
  peerId: string;
  connectionState: string;
  reliableChannelState: string;
  stateChannelState: string;
}

export interface TransportDiagnostics {
  state: ConnectionLifecycleState;
  messagesSent: number;
  messagesReceived: number;
  invalidMessagesDropped: number;
  peers: PeerDiagnostics[];
  lastDisconnectReason: string | null;
}

interface ManagedPeer {
  peerId: string;
  pc: RTCPeerConnection;
  reliableChannel: RTCDataChannel | null;
  stateChannel: RTCDataChannel | null;
}

/**
 * Pure offline local-network WebRTC DataChannel transport.
 * Uses `iceServers: []` so it requires ZERO internet / STUN / TURN servers.
 * Devices exchange non-trickle SDP offers/answers via OfflineSignalingCodec.
 *
 * Host topology: star (1 RTCPeerConnection per connected client).
 * Channels:
 *  - `bb-reliable`: ordered, reliable (join, room state, character select, kills, heartbeats)
 *  - `bb-state`: unordered, maxRetransmits=0 (low-latency movement transforms)
 */
export class WebRTCOfflineTransport {
  private state: ConnectionLifecycleState = 'disconnected';
  private peers = new Map<string, ManagedPeer>();
  private stateHandlers = new Set<(state: ConnectionLifecycleState) => void>();
  private messageHandlers = new Set<(raw: string, fromPeerId: string, channel: 'reliable' | 'state') => void>();
  private peerCloseHandlers = new Set<(peerId: string, reason: string) => void>();

  private messagesSent = 0;
  private messagesReceived = 0;
  private invalidMessagesDropped = 0;
  private lastDisconnectReason: string | null = null;

  private setState(next: ConnectionLifecycleState): void {
    this.state = next;
    for (const h of this.stateHandlers) h(next);
  }

  getState(): ConnectionLifecycleState {
    return this.state;
  }

  onStateChange(handler: (state: ConnectionLifecycleState) => void): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  onMessage(
    handler: (raw: string, fromPeerId: string, channel: 'reliable' | 'state') => void,
  ): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onPeerClose(handler: (peerId: string, reason: string) => void): () => void {
    this.peerCloseHandlers.add(handler);
    return () => this.peerCloseHandlers.delete(handler);
  }

  recordInvalidMessage(): void {
    this.invalidMessagesDropped += 1;
  }

  getDiagnostics(): TransportDiagnostics {
    const peerList: PeerDiagnostics[] = [];
    for (const p of this.peers.values()) {
      peerList.push({
        peerId: p.peerId,
        connectionState: p.pc.connectionState,
        reliableChannelState: p.reliableChannel?.readyState ?? 'none',
        stateChannelState: p.stateChannel?.readyState ?? 'none',
      });
    }
    return {
      state: this.state,
      messagesSent: this.messagesSent,
      messagesReceived: this.messagesReceived,
      invalidMessagesDropped: this.invalidMessagesDropped,
      peers: peerList,
      lastDisconnectReason: this.lastDisconnectReason,
    };
  }

  private assertWebRTCAvailable(): void {
    if (typeof RTCPeerConnection === 'undefined') {
      throw new Error('WebRTC RTCPeerConnection is not supported in this browser.');
    }
  }

  private async waitForIceGatheringComplete(pc: RTCPeerConnection, timeoutMs = 4500): Promise<void> {
    if (pc.iceGatheringState === 'complete') return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      const handler = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          pc.removeEventListener('icegatheringstatechange', handler);
          resolve();
        }
      };
      pc.addEventListener('icegatheringstatechange', handler);
    });
  }

  private wireChannel(peer: ManagedPeer, dc: RTCDataChannel, kind: 'reliable' | 'state'): void {
    if (kind === 'reliable') peer.reliableChannel = dc;
    else peer.stateChannel = dc;

    dc.onopen = () => {
      if (this.state !== 'connected') {
        this.setState('connected');
      }
    };
    dc.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      this.messagesReceived += 1;
      for (const h of this.messageHandlers) h(ev.data, peer.peerId, kind);
    };
    dc.onclose = () => {
      this.lastDisconnectReason = `Data channel (${kind}) closed for ${peer.peerId}.`;
    };
  }

  private createPeerConnection(peerId: string): ManagedPeer {
    // Pure offline configuration: zero external STUN/TURN servers
    const pc = new RTCPeerConnection({ iceServers: [] });
    const managed: ManagedPeer = {
      peerId,
      pc,
      reliableChannel: null,
      stateChannel: null,
    };
    this.peers.set(peerId, managed);

    pc.onconnectionstatechange = () => {
      const cs = pc.connectionState;
      if (cs === 'connected') {
        this.setState('connected');
      } else if (cs === 'failed' || cs === 'closed' || cs === 'disconnected') {
        const reason = `Peer ${peerId} state: ${cs}`;
        this.lastDisconnectReason = reason;
        for (const h of this.peerCloseHandlers) h(peerId, reason);
        if (cs === 'failed' || cs === 'closed') {
          this.peers.delete(peerId);
          if (this.peers.size === 0) {
            this.setState('disconnected');
          }
        }
      }
    };

    return managed;
  }

  /**
   * HOST step 1: Creates an offline pairing offer for one joining client slot.
   */
  async createHostOffer(
    roomCode: string,
    hostPlayerId: string,
    pendingPeerId: string,
  ): Promise<{ offerToken: string; pendingPeerId: string }> {
    this.assertWebRTCAvailable();
    this.setState('signaling');

    const peer = this.createPeerConnection(pendingPeerId);
    const reliable = peer.pc.createDataChannel('bb-reliable', { ordered: true });
    const stateCh = peer.pc.createDataChannel('bb-state', { ordered: false, maxRetransmits: 0 });
    this.wireChannel(peer, reliable, 'reliable');
    this.wireChannel(peer, stateCh, 'state');

    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    await this.waitForIceGatheringComplete(peer.pc);

    const localSdp = peer.pc.localDescription?.sdp ?? '';
    const offerToken = encodeOfflineSignal({
      kind: 'offer',
      roomCode,
      senderId: hostPlayerId,
      sdp: localSdp,
    });
    return { offerToken, pendingPeerId };
  }

  /**
   * HOST step 2: Accepts a client's answer token to finalize the direct DataChannel connection.
   */
  async acceptClientAnswer(pendingPeerId: string, answerToken: string): Promise<OfflineSignalBundle> {
    const decoded = decodeOfflineSignal(answerToken);
    if (!decoded.ok || decoded.bundle.kind !== 'answer') {
      throw new Error(decoded.ok ? 'Expected an ANSWER pairing code (BB1:A:).' : decoded.error);
    }

    const peer = this.peers.get(pendingPeerId);
    if (!peer) {
      throw new Error('No pending offer found for that slot. Create a new invite first.');
    }

    this.setState('connecting');
    await peer.pc.setRemoteDescription({ type: 'answer', sdp: decoded.bundle.sdp });
    return decoded.bundle;
  }

  /**
   * CLIENT step 1: Accepts host offer token and returns an answer token for the host.
   */
  async acceptHostOfferAndCreateAnswer(
    offerToken: string,
    clientPlayerId: string,
  ): Promise<{ answerToken: string; roomCode: string; hostPlayerId: string }> {
    this.assertWebRTCAvailable();
    const decoded = decodeOfflineSignal(offerToken);
    if (!decoded.ok || decoded.bundle.kind !== 'offer') {
      throw new Error(decoded.ok ? 'Expected an OFFER pairing code (BB1:O:).' : decoded.error);
    }

    this.setState('signaling');
    const peer = this.createPeerConnection(decoded.bundle.senderId);
    peer.pc.ondatachannel = (ev) => {
      const ch = ev.channel;
      if (ch.label === 'bb-state') {
        this.wireChannel(peer, ch, 'state');
      } else {
        this.wireChannel(peer, ch, 'reliable');
      }
    };

    await peer.pc.setRemoteDescription({ type: 'offer', sdp: decoded.bundle.sdp });
    const answer = await peer.pc.createAnswer();
    await peer.pc.setLocalDescription(answer);
    await this.waitForIceGatheringComplete(peer.pc);

    const localSdp = peer.pc.localDescription?.sdp ?? '';
    const answerToken = encodeOfflineSignal({
      kind: 'answer',
      roomCode: decoded.bundle.roomCode,
      senderId: clientPlayerId,
      sdp: localSdp,
    });

    this.setState('connecting');
    return {
      answerToken,
      roomCode: decoded.bundle.roomCode,
      hostPlayerId: decoded.bundle.senderId,
    };
  }

  sendToPeer(peerId: string, raw: string, channel: 'reliable' | 'state' = 'reliable'): boolean {
    const peer = this.peers.get(peerId);
    if (!peer) return false;
    const dc = channel === 'state' ? peer.stateChannel : peer.reliableChannel;
    if (!dc || dc.readyState !== 'open') return false;
    dc.send(raw);
    this.messagesSent += 1;
    return true;
  }

  broadcast(raw: string, channel: 'reliable' | 'state' = 'reliable'): void {
    for (const peerId of this.peers.keys()) {
      this.sendToPeer(peerId, raw, channel);
    }
  }

  async disconnectAll(reason = 'Disconnected by user.'): Promise<void> {
    this.lastDisconnectReason = reason;
    for (const peer of this.peers.values()) {
      try {
        peer.reliableChannel?.close();
        peer.stateChannel?.close();
        peer.pc.close();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.peers.clear();
    this.setState('disconnected');
  }
}
