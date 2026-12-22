// Serverless P2P Multiplayer System for GitHub Pages
// Supports 3 transports behind one unified API:
//   1. 'online' - 6-char Room Code & Invite Link over PeerJS WebRTC DataChannels
//   2. 'direct' - Zero-server Direct WebRTC Offer/Answer code exchange (works even if signaling servers are blocked)
//   3. 'local'  - BroadcastChannel Multi-Tab Co-op on the same device (zero network, instant testing & play)

import { PLAYER_COLORS } from '../engine/simulation.js?v=1.4';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'btdwebcoop-';
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export function generateRoomCode(len = 6) {
  let code = '';
  for (let i = 0; i < len; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function generatePlayerId() {
  return 'p_' + Math.random().toString(36).slice(2, 9);
}

// Safe UTF-8 base64url helpers for compact Direct WebRTC codes
function encodeSignal(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeSignal(str) {
  const clean = str.trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = clean.length % 4 ? '='.repeat(4 - (clean.length % 4)) : '';
  const bin = atob(clean + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

function waitForIceComplete(pc, timeoutMs = 2400) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, timeoutMs);
    const onChange = () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onChange);
  });
}

let peerJsLoadPromise = null;
function loadPeerJS() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser window'));
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerJsLoadPromise) return peerJsLoadPromise;

  const urls = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  ];

  peerJsLoadPromise = new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        peerJsLoadPromise = null;
        reject(new Error('Could not load PeerJS (network offline or CDN blocked). Try Direct P2P Code or Local Multi-Tab mode!'));
        return;
      }
      const script = document.createElement('script');
      script.src = urls[idx++];
      script.async = true;
      script.onload = () => {
        if (window.Peer) resolve(window.Peer);
        else tryNext();
      };
      script.onerror = () => {
        script.remove();
        tryNext();
      };
      document.head.appendChild(script);
    };
    tryNext();
  });

  return peerJsLoadPromise;
}

export class MultiplayerManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.role = 'solo'; // 'solo' | 'host' | 'guest'
    this.transport = null; // 'online' | 'direct' | 'local' | null
    this.roomCode = '';
    this.localPlayerId = generatePlayerId();
    this.localName = 'Player 1';

    this.lobbySettings = {
      mapId: 'meadow',
      difficultyId: 'medium',
      splitZones: false,
      sharedCash: false,
    };

    this.players = []; // [{ id, name, color, isHost, connected }]

    // Active transport handles
    this.peer = null;
    this.guestConns = new Map(); // playerId -> { send(obj), close() }
    this.hostConn = null; // { send(obj), close() }
    this.localChannel = null;
    this.pendingDirectPc = null;
    this.directPeers = [];
  }

  isMultiplayer() {
    return this.role === 'host' || this.role === 'guest';
  }

  isHost() {
    return this.role === 'host' || this.role === 'solo';
  }

  setLocalName(name) {
    const clean = (name || '').trim().slice(0, 16) || 'Monkey';
    this.localName = clean;
    const me = this.players.find((p) => p.id === this.localPlayerId);
    if (me) {
      me.name = clean;
      if (this.role === 'host') {
        this.broadcastLobby();
      } else if (this.role === 'guest') {
        this.sendToHost({ type: 'rename', playerId: this.localPlayerId, name: clean });
      }
    }
  }

  updateLobbySettings(partial) {
    if (this.role !== 'host') return;
    Object.assign(this.lobbySettings, partial);
    this.broadcastLobby();
  }

  // ==================== DISCONNECT / RESET ====================

  disconnect(silent = false) {
    try {
      for (const conn of this.guestConns.values()) conn.close?.();
      this.guestConns.clear();
      this.hostConn?.close?.();
      this.hostConn = null;
      this.peer?.destroy?.();
      this.peer = null;
      if (this.localChannel) {
        if (!silent) {
          if (this.role === 'guest') {
            this.localChannel.postMessage({ type: 'leave', playerId: this.localPlayerId });
          } else if (this.role === 'host') {
            this.localChannel.postMessage({ type: 'hostClosed' });
          }
        }
        this.localChannel.close();
        this.localChannel = null;
      }
      if (this.pendingDirectPc) {
        this.pendingDirectPc.close();
        this.pendingDirectPc = null;
      }
      for (const pc of this.directPeers) pc.close();
      this.directPeers = [];
    } catch {
      // Ignore cleanup errors
    }

    this.role = 'solo';
    this.transport = null;
    this.roomCode = '';
    this.players = [];
    if (!silent) {
      this.cb.onStatus?.('Disconnected');
    }
  }

  // ==================== 1. ONLINE ROOM (PeerJS WebRTC) ====================

  async hostOnlineRoom(playerName, initialSettings = {}) {
    this.disconnect();
    this.localName = (playerName || 'Host').trim().slice(0, 16) || 'Host';
    Object.assign(this.lobbySettings, initialSettings);
    this.cb.onStatus?.('Connecting to online signaling...');

    const Peer = await loadPeerJS();
    const code = generateRoomCode(6);
    const peerId = PEER_PREFIX + code;

    return new Promise((resolve, reject) => {
      const peer = new Peer(peerId, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;
      let opened = false;

      const timeout = setTimeout(() => {
        if (!opened) {
          peer.destroy();
          reject(new Error('Signaling server timed out. Try Direct P2P Code or Local Multi-Tab mode!'));
        }
      }, 9000);

      peer.on('open', () => {
        opened = true;
        clearTimeout(timeout);
        this.role = 'host';
        this.transport = 'online';
        this.roomCode = code;
        this.players = [
          {
            id: this.localPlayerId,
            name: this.localName,
            color: PLAYER_COLORS[0],
            isHost: true,
            connected: true,
          },
        ];
        this.cb.onStatus?.(`Online room ${code} ready`);
        this.cb.onLobbyUpdate?.(this.getLobbyState());
        resolve(code);
      });

      peer.on('connection', (conn) => {
        this.attachPeerGuestConnection(conn);
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        const msg = err?.type === 'unavailable-id'
          ? 'Room code collision — please try again.'
          : `Online connection error: ${err?.message || err?.type || 'unknown'}`;
        if (!opened) {
          peer.destroy();
          reject(new Error(msg));
        } else {
          this.cb.onError?.(msg);
        }
      });
    });
  }

  attachPeerGuestConnection(conn) {
    let boundPlayerId = null;

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'hello') {
        if (this.players.length >= 4) {
          conn.send({ type: 'rejected', reason: 'Room is full (4/4 players)' });
          setTimeout(() => conn.close(), 200);
          return;
        }
        boundPlayerId = msg.playerId || generatePlayerId();
        const wrapper = {
          send: (data) => {
            if (conn.open) conn.send(data);
          },
          close: () => conn.close(),
        };
        this.registerGuest(boundPlayerId, msg.name, wrapper);
        return;
      }
      this.handleHostInboundMessage(boundPlayerId, msg);
    });

    conn.on('close', () => {
      if (boundPlayerId) this.handleGuestDisconnected(boundPlayerId);
    });
    conn.on('error', () => {
      if (boundPlayerId) this.handleGuestDisconnected(boundPlayerId);
    });
  }

  async joinOnlineRoom(roomCode, playerName) {
    this.disconnect();
    const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) throw new Error('Please enter a valid room code.');
    this.localName = (playerName || 'Guest').trim().slice(0, 16) || 'Guest';
    this.cb.onStatus?.(`Joining room ${cleanCode}...`);

    const Peer = await loadPeerJS();

    return new Promise((resolve, reject) => {
      const peer = new Peer(undefined, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;
      let settled = false;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          peer.destroy();
          reject(new Error('Could not reach room host. Check the code or try Direct P2P / Local Multi-Tab mode.'));
        }
      }, 11000);

      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + cleanCode, { reliable: true });
        conn.on('open', () => {
          this.role = 'guest';
          this.transport = 'online';
          this.roomCode = cleanCode;
          this.hostConn = {
            send: (data) => { if (conn.open) conn.send(data); },
            close: () => conn.close(),
          };
          this.hostConn.send({
            type: 'hello',
            playerId: this.localPlayerId,
            name: this.localName,
          });
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            this.cb.onStatus?.(`Connected to room ${cleanCode}`);
            resolve(cleanCode);
          }
        });

        conn.on('data', (msg) => this.handleGuestInboundMessage(msg));
        conn.on('close', () => {
          if (this.role === 'guest') {
            this.cb.onHostDisconnected?.();
          }
        });
        conn.on('error', (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            reject(new Error(`Connection failed: ${err?.message || 'Host unreachable'}`));
          }
        });
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          peer.destroy();
          reject(new Error(err?.message || 'Unable to connect online.'));
        }
      });
    });
  }

  // ==================== 2. DIRECT P2P (Serverless WebRTC Offer/Answer) ====================

  async createDirectOffer(playerName, initialSettings = {}) {
    if (this.role !== 'host' || this.transport !== 'direct') {
      this.disconnect();
      this.role = 'host';
      this.transport = 'direct';
      this.roomCode = 'DIRECT';
      this.localName = (playerName || 'Host').trim().slice(0, 16) || 'Host';
      Object.assign(this.lobbySettings, initialSettings);
      this.players = [
        {
          id: this.localPlayerId,
          name: this.localName,
          color: PLAYER_COLORS[0],
          isHost: true,
          connected: true,
        },
      ];
      this.cb.onLobbyUpdate?.(this.getLobbyState());
    }

    if (this.players.length >= 4) {
      throw new Error('Room already has 4 players.');
    }

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pendingDirectPc = pc;
    const dc = pc.createDataChannel('btd-coop', { ordered: true });
    this.attachDirectHostChannel(pc, dc);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceComplete(pc);

    return encodeSignal({ t: 'o', sdp: pc.localDescription.sdp });
  }

  async acceptDirectAnswer(answerCode) {
    if (!this.pendingDirectPc) {
      throw new Error('Generate an Invite Code first.');
    }
    const payload = decodeSignal(answerCode);
    if (!payload || payload.t !== 'a' || !payload.sdp) {
      throw new Error('Invalid Guest Response code.');
    }
    const pc = this.pendingDirectPc;
    this.pendingDirectPc = null;
    this.directPeers.push(pc);
    await pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp });
    return true;
  }

  async joinDirectOffer(offerCode, playerName) {
    this.disconnect();
    const payload = decodeSignal(offerCode);
    if (!payload || payload.t !== 'o' || !payload.sdp) {
      throw new Error('Invalid Host Invite code.');
    }
    this.localName = (playerName || 'Guest').trim().slice(0, 16) || 'Guest';

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.directPeers.push(pc);

    pc.ondatachannel = (ev) => {
      const dc = ev.channel;
      dc.onopen = () => {
        this.role = 'guest';
        this.transport = 'direct';
        this.roomCode = 'DIRECT';
        this.hostConn = {
          send: (data) => {
            if (dc.readyState === 'open') dc.send(JSON.stringify(data));
          },
          close: () => dc.close(),
        };
        this.hostConn.send({
          type: 'hello',
          playerId: this.localPlayerId,
          name: this.localName,
        });
        this.cb.onStatus?.('Direct P2P Connected!');
      };
      dc.onmessage = (e) => {
        try {
          this.handleGuestInboundMessage(JSON.parse(e.data));
        } catch {
          // ignore malformed packet
        }
      };
      dc.onclose = () => {
        if (this.role === 'guest') this.cb.onHostDisconnected?.();
      };
    };

    await pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceComplete(pc);

    return encodeSignal({ t: 'a', sdp: pc.localDescription.sdp });
  }

  attachDirectHostChannel(pc, dc) {
    let boundPlayerId = null;
    dc.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.type === 'hello') {
        boundPlayerId = msg.playerId || generatePlayerId();
        const wrapper = {
          send: (data) => {
            if (dc.readyState === 'open') dc.send(JSON.stringify(data));
          },
          close: () => { dc.close(); pc.close(); },
        };
        this.registerGuest(boundPlayerId, msg.name, wrapper);
        return;
      }
      this.handleHostInboundMessage(boundPlayerId, msg);
    };
    dc.onclose = () => {
      if (boundPlayerId) this.handleGuestDisconnected(boundPlayerId);
    };
  }

  // ==================== 3. LOCAL MULTI-TAB (BroadcastChannel) ====================

  hostLocalRoom(playerName, initialSettings = {}, forcedCode = null) {
    this.disconnect();
    if (typeof BroadcastChannel === 'undefined') {
      throw new Error('BroadcastChannel is not supported in this browser.');
    }

    const code = forcedCode || generateRoomCode(4);
    this.role = 'host';
    this.transport = 'local';
    this.roomCode = code;
    this.localName = (playerName || 'Host').trim().slice(0, 16) || 'Host';
    Object.assign(this.lobbySettings, initialSettings);

    this.players = [
      {
        id: this.localPlayerId,
        name: this.localName,
        color: PLAYER_COLORS[0],
        isHost: true,
        connected: true,
      },
    ];

    const ch = new BroadcastChannel(`btd-local-${code}`);
    this.localChannel = ch;
    ch.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg._sender === this.localPlayerId) return;
      if (msg.type === 'hello') {
        if (this.players.length >= 4) {
          ch.postMessage({
            _sender: this.localPlayerId,
            _to: msg.playerId,
            type: 'rejected',
            reason: 'Room is full (4/4)',
          });
          return;
        }
        const wrapper = {
          send: (data) => ch.postMessage({ ...data, _sender: this.localPlayerId, _to: msg.playerId }),
          close: () => {},
        };
        this.registerGuest(msg.playerId, msg.name, wrapper);
        return;
      }
      if (msg.type === 'leave' && msg.playerId) {
        this.handleGuestDisconnected(msg.playerId);
        return;
      }
      this.handleHostInboundMessage(msg._sender, msg);
    };

    // Remember latest local room code in localStorage so a second tab can one-click join!
    try {
      localStorage.setItem('btd_last_local_room', code);
    } catch {
      // ignore storage restrictions
    }

    this.cb.onStatus?.(`Local room ${code} open — open another tab to join!`);
    this.cb.onLobbyUpdate?.(this.getLobbyState());
    return code;
  }

  joinLocalRoom(roomCode, playerName) {
    this.disconnect();
    if (typeof BroadcastChannel === 'undefined') {
      throw new Error('BroadcastChannel is not supported in this browser.');
    }
    const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanCode) throw new Error('Enter the local room code.');

    this.localName = (playerName || 'Player 2').trim().slice(0, 16) || 'Player 2';

    return new Promise((resolve, reject) => {
      const ch = new BroadcastChannel(`btd-local-${cleanCode}`);
      this.localChannel = ch;
      let joined = false;

      const timeout = setTimeout(() => {
        if (!joined) {
          ch.close();
          this.localChannel = null;
          reject(new Error(`No local host found for code "${cleanCode}". Open a Host room in another tab first.`));
        }
      }, 3000);

      ch.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg._sender === this.localPlayerId) return;
        if (msg._to && msg._to !== this.localPlayerId) return;

        if (!joined && (msg.type === 'lobby' || msg.type === 'startGame' || msg.type === 'rejected')) {
          joined = true;
          clearTimeout(timeout);
          if (msg.type === 'rejected') {
            ch.close();
            this.localChannel = null;
            reject(new Error(msg.reason || 'Join rejected'));
            return;
          }
          this.role = 'guest';
          this.transport = 'local';
          this.roomCode = cleanCode;
          this.hostConn = {
            send: (data) => ch.postMessage({ ...data, _sender: this.localPlayerId }),
            close: () => {},
          };
          this.handleGuestInboundMessage(msg);
          this.cb.onStatus?.(`Joined local room ${cleanCode}`);
          resolve(cleanCode);
          return;
        }

        if (msg.type === 'hostClosed') {
          this.cb.onHostDisconnected?.();
          return;
        }

        this.handleGuestInboundMessage(msg);
      };

      ch.postMessage({
        _sender: this.localPlayerId,
        type: 'hello',
        playerId: this.localPlayerId,
        name: this.localName,
      });
    });
  }

  static getLastLocalRoomCode() {
    try {
      return localStorage.getItem('btd_last_local_room') || '';
    } catch {
      return '';
    }
  }

  // ==================== COMMON HOST / GUEST PROTOCOL ====================

  registerGuest(playerId, name, connWrapper) {
    const cleanName = (name || `Player ${this.players.length + 1}`).trim().slice(0, 16);
    const existing = this.players.find((p) => p.id === playerId);
    if (existing) {
      existing.connected = true;
      existing.name = cleanName;
    } else {
      const color = PLAYER_COLORS[this.players.length % PLAYER_COLORS.length];
      this.players.push({
        id: playerId,
        name: cleanName,
        color,
        isHost: false,
        connected: true,
      });
    }
    this.guestConns.set(playerId, connWrapper);
    this.broadcastLobby();
    this.cb.onGuestJoined?.(playerId, cleanName);

    // If match is already in progress, sync them right into the live game!
    const liveSnap = this.cb.getLiveSnapshotForLateJoin?.();
    if (liveSnap) {
      connWrapper.send({
        type: 'startGame',
        ...this.lobbySettings,
        players: this.players,
        snapshot: liveSnap,
      });
    }
  }

  kickPlayer(playerId, reason = 'You were kicked from the party by the host.') {
    if (this.role !== 'host') return { ok: false, reason: 'Only the host can kick players.' };
    if (!playerId || playerId === this.localPlayerId) {
      return { ok: false, reason: 'Cannot kick the host.' };
    }
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx < 0 || this.players[idx].isHost) {
      return { ok: false, reason: 'Player not found.' };
    }

    const [removed] = this.players.splice(idx, 1);
    const conn = this.guestConns.get(playerId);
    this.guestConns.delete(playerId);

    if (conn) {
      try {
        conn.send({ type: 'kicked', reason });
      } catch {
        // Ignore send errors if already closing
      }
      setTimeout(() => {
        try { conn.close?.(); } catch {}
      }, 80);
    }

    this.broadcastLobby();
    this.cb.onGuestKicked?.(playerId, removed.name);
    return { ok: true, name: removed.name };
  }

  handleGuestDisconnected(playerId) {
    this.guestConns.delete(playerId);
    const p = this.players.find((x) => x.id === playerId);
    if (!p) return; // Already kicked and removed
    p.connected = false;
    this.cb.onGuestLeft?.(playerId);
    this.broadcastLobby();
  }

  handleHostInboundMessage(senderId, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (!senderId || !this.guestConns.has(senderId)) return;
    if (msg.type === 'rename' && senderId) {
      const p = this.players.find((x) => x.id === senderId);
      if (p) {
        p.name = (msg.name || p.name).trim().slice(0, 16);
        this.broadcastLobby();
      }
    } else if (msg.type === 'action' && senderId) {
      this.cb.onRemoteAction?.(senderId, msg.action);
    } else if (msg.type === 'cursor' && senderId) {
      this.cb.onRemoteCursor?.(senderId, msg.x, msg.y, msg.placingType);
    } else if (msg.type === 'chat' && senderId) {
      const p = this.players.find((x) => x.id === senderId);
      const chatPayload = {
        type: 'chat',
        playerId: senderId,
        name: p ? p.name : 'Teammate',
        color: p ? p.color : '#ffffff',
        text: String(msg.text || '').slice(0, 140),
        emote: Boolean(msg.emote),
      };
      this.broadcast(chatPayload);
      this.cb.onChat?.(chatPayload);
    }
  }

  handleGuestInboundMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'lobby') {
      this.roomCode = msg.roomCode || this.roomCode;
      this.lobbySettings = {
        mapId: msg.mapId || 'meadow',
        difficultyId: msg.difficultyId || 'medium',
        splitZones: Boolean(msg.splitZones),
        sharedCash: Boolean(msg.sharedCash),
      };
      this.players = msg.players || [];
      this.cb.onLobbyUpdate?.(this.getLobbyState());
    } else if (msg.type === 'startGame') {
      this.lobbySettings = {
        mapId: msg.mapId || 'meadow',
        difficultyId: msg.difficultyId || 'medium',
        splitZones: Boolean(msg.splitZones),
        sharedCash: Boolean(msg.sharedCash),
      };
      this.players = msg.players || this.players;
      this.cb.onGameStarted?.(msg);
    } else if (msg.type === 'snapshot') {
      this.cb.onSnapshot?.(msg.snapshot);
    } else if (msg.type === 'chat') {
      this.cb.onChat?.(msg);
    } else if (msg.type === 'rejected') {
      this.cb.onError?.(msg.reason || 'Unable to join room');
    } else if (msg.type === 'kicked') {
      const reason = msg.reason || 'You were kicked from the party by the host.';
      this.disconnect(true);
      this.cb.onKicked?.(reason);
    }
  }

  getLobbyState() {
    return {
      role: this.role,
      transport: this.transport,
      roomCode: this.roomCode,
      localPlayerId: this.localPlayerId,
      ...this.lobbySettings,
      players: this.players.map((p) => ({ ...p })),
    };
  }

  broadcast(payload) {
    for (const conn of this.guestConns.values()) {
      conn.send(payload);
    }
  }

  broadcastLobby() {
    if (this.role !== 'host') return;
    const state = this.getLobbyState();
    this.broadcast({ type: 'lobby', ...state });
    this.cb.onLobbyUpdate?.(state);
  }

  broadcastStartGame(initialSnapshot) {
    if (this.role !== 'host') return;
    this.broadcast({
      type: 'startGame',
      ...this.lobbySettings,
      players: this.players,
      snapshot: initialSnapshot,
    });
  }

  broadcastSnapshot(snapshot) {
    if (this.role !== 'host') return;
    this.broadcast({ type: 'snapshot', snapshot });
  }

  sendToHost(payload) {
    if (this.role === 'guest' && this.hostConn) {
      this.hostConn.send(payload);
    }
  }

  sendAction(action) {
    if (this.role === 'guest') {
      this.sendToHost({ type: 'action', action });
    }
  }

  sendCursor(x, y, placingType) {
    if (this.role === 'guest') {
      this.sendToHost({
        type: 'cursor',
        playerId: this.localPlayerId,
        x: Math.round(x),
        y: Math.round(y),
        placingType: placingType || null,
      });
    }
  }

  sendChat(text, emote = false) {
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean) return;
    if (this.role === 'host') {
      const me = this.players.find((p) => p.id === this.localPlayerId);
      const payload = {
        type: 'chat',
        playerId: this.localPlayerId,
        name: me ? me.name : this.localName,
        color: me ? me.color : PLAYER_COLORS[0],
        text: clean,
        emote,
      };
      this.broadcast(payload);
      this.cb.onChat?.(payload);
    } else if (this.role === 'guest') {
      this.sendToHost({ type: 'chat', text: clean, emote });
    }
  }
}
