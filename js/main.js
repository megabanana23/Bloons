// Main Application Bootstrap — Wires Simulation, Renderer, Audio, Input, UI, and P2P Multiplayer

import { GameSimulation, PLAYER_COLORS } from './engine/simulation.js?v=1.4';
import { GameRenderer } from './engine/renderer.js?v=1.4';
import { SoundEngine } from './engine/audio.js?v=1.4';
import { InputManager } from './input/inputManager.js?v=1.4';
import { MultiplayerManager } from './net/multiplayer.js?v=1.4';
import { UIController } from './ui/uiController.js?v=1.4';
import { WORLD_WIDTH, WORLD_HEIGHT } from './config/maps.js?v=1.4';
import { TOWER_DEFS } from './config/towers.js?v=1.4';

class BloonsApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new GameRenderer(this.canvas);
    this.sound = new SoundEngine();

    this.sim = null;
    this.inGame = false;
    this.placingType = null;
    this.selectedTowerId = null;
    this.lastFrameTime = performance.now();
    this.lastSnapshotSend = 0;
    this.lastCursorSend = 0;

    // 1. Multiplayer Manager
    this.mp = new MultiplayerManager({
      onStatus: (msg) => this.ui?.setCoopStatus(msg, false),
      onError: (msg) => {
        if (this.inGame) this.ui?.showToast(msg);
        else this.ui?.setCoopStatus(msg, true);
      },
      onLobbyUpdate: (lobbyState) => {
        if (!this.inGame) this.ui?.showLobby(lobbyState);
      },
      onGuestJoined: (playerId, name) => {
        if (this.inGame && this.sim && this.mp.role === 'host') {
          // Add late-joining player dynamically into live simulation
          if (!this.sim.getPlayer(playerId)) {
            const pInfo = this.mp.players.find((p) => p.id === playerId);
            const lateCash = this.sim.sharedCash
              ? this.sim.teamCash
              : this.sim.getCoopStartCash(this.sim.players.length + 1);
            this.sim.players.push({
              id: playerId,
              name: name || 'Teammate',
              color: pInfo?.color || PLAYER_COLORS[this.sim.players.length % PLAYER_COLORS.length],
              cash: lateCash,
              pops: 0,
              connected: true,
              cursorX: WORLD_WIDTH / 2,
              cursorY: WORLD_HEIGHT / 2,
              placingType: null,
            });
            if (this.sim.sharedCash && this.sim.round <= 5) {
              this.sim.addPlayerCash(this.localPlayerId, 150);
            }
            this.sim.refreshTeamScaling();
          } else {
            this.sim.getPlayer(playerId).connected = true;
          }
          this.ui?.showToast(`${name} joined the match!`);
          this.broadcastHostSnapshot(true);
        }
      },
      onGuestLeft: (playerId) => {
        if (this.inGame && this.sim) {
          const p = this.sim.getPlayer(playerId);
          if (p) {
            p.connected = false;
            this.ui?.showToast(`${p.name} disconnected (host can manage their towers).`);
            this.broadcastHostSnapshot(true);
          }
        }
      },
      onGuestKicked: (playerId, name) => {
        if (this.inGame && this.sim && this.mp.role === 'host') {
          this.sim.removePlayer(playerId, 'kicked');
          this.broadcastHostSnapshot(true);
        } else if (!this.inGame) {
          this.ui?.setCoopStatus(`Removed ${name || 'player'} from the party.`, false);
        }
      },
      onKicked: (reason) => {
        const msg = reason || 'You were kicked from the party by the host.';
        if (this.inGame) {
          this.inGame = false;
          this.sim = null;
          this.placingType = null;
          this.selectedTowerId = null;
          this.ui?.showScreen('menu');
        }
        this.ui?.hideLobby();
        this.ui?.switchMenuTab('coop');
        this.ui?.setCoopStatus(msg, true);
      },
      onHostDisconnected: () => {
        this.ui?.showToast('Host closed the room.');
        this.quitToMenu();
      },
      getLiveSnapshotForLateJoin: () => {
        if (this.inGame && this.sim && this.mp.role === 'host') {
          return this.sim.serializeSnapshot();
        }
        return null;
      },
      onGameStarted: (msg) => {
        this.startClientMatch(msg);
      },
      onSnapshot: (snap) => {
        if (this.sim && this.sim.isClientReplica) {
          this.sim.applySnapshot(snap);
        }
      },
      onRemoteAction: (senderId, action) => {
        this.executeAuthoritativeAction(senderId, action);
      },
      onRemoteCursor: (senderId, x, y, placingType) => {
        const p = this.sim?.getPlayer(senderId);
        if (p) {
          p.cursorX = x;
          p.cursorY = y;
          p.placingType = placingType;
        }
      },
      onChat: (msg) => {
        this.ui?.addChatMessage(msg);
      },
    });

    // 2. UI Controller
    this.ui = new UIController({
      onStartSolo: (mapId, diffId) => this.startSoloMatch(mapId, diffId),
      onPlayerNameChange: (name) => this.mp.setLocalName(name),
      onHostOnline: async (name, mapId, diffId) => {
        try {
          await this.mp.hostOnlineRoom(name, { mapId, difficultyId: diffId });
        } catch (err) {
          this.ui.setCoopStatus(err.message, true);
        }
      },
      onJoinOnline: async (code, name) => {
        try {
          await this.mp.joinOnlineRoom(code, name);
        } catch (err) {
          this.ui.setCoopStatus(err.message, true);
        }
      },
      onHostLocal: (name, mapId, diffId) => {
        try {
          this.mp.hostLocalRoom(name, { mapId, difficultyId: diffId });
        } catch (err) {
          this.ui.setCoopStatus(err.message, true);
        }
      },
      onJoinLocal: async (code, name) => {
        try {
          await this.mp.joinLocalRoom(code, name);
        } catch (err) {
          this.ui.setCoopStatus(err.message, true);
        }
      },
      onCreateDirectOffer: (name, mapId, diffId) =>
        this.mp.createDirectOffer(name, { mapId, difficultyId: diffId }),
      onAcceptDirectAnswer: (answer) => this.mp.acceptDirectAnswer(answer),
      onJoinDirectOffer: (offer, name) => this.mp.joinDirectOffer(offer, name),
      onLobbySettingChange: (partial) => this.mp.updateLobbySettings(partial),
      onLeaveLobby: () => {
        this.mp.disconnect();
        this.ui.hideLobby();
      },
      onKickPlayer: (playerId) => this.kickPartyMember(playerId),
      onStartCoop: () => this.startHostCoopMatch(),

      // In-game handlers
      onSelectShopTower: (typeId) => this.togglePlacingTower(typeId),
      onStartRound: () => this.dispatchAction({ kind: 'startRound' }),
      onToggleSpeed: () => this.dispatchAction({ kind: 'speed' }),
      onToggleAutoStart: () => this.dispatchAction({ kind: 'autoStart' }),
      onToggleMute: () => {
        this.sound.unlock();
        const muted = this.sound.toggleMute();
        this.ui.showToast(muted ? 'Sound Muted' : 'Sound On');
      },
      onTogglePause: (force) => this.togglePause(force),
      onQuickConfirm: () => this.handlePrimaryAction(this.input.cursorX, this.input.cursorY),
      onCancel: () => this.handleCancel(),
      onCloseInspector: () => { this.selectedTowerId = null; },
      onCycleTarget: () => {
        if (this.selectedTowerId) {
          this.dispatchAction({ kind: 'target', towerId: this.selectedTowerId });
        }
      },
      onSellSelected: () => {
        if (this.selectedTowerId) {
          this.dispatchAction({ kind: 'sell', towerId: this.selectedTowerId });
        }
      },
      onUpgradeSelected: (pathKey) => {
        if (this.selectedTowerId) {
          this.dispatchAction({ kind: 'upgrade', towerId: this.selectedTowerId, pathKey });
        }
      },
      onSendCashTo: (targetId, amount) => {
        this.dispatchAction({ kind: 'sendCash', toId: targetId, amount });
      },
      onSendChat: (text, emote) => this.mp.sendChat(text, emote),
      onContinueFreeplay: () => this.dispatchAction({ kind: 'freeplay' }),
      onRestartMatch: () => this.restartMatch(),
      onQuitToMenu: () => this.quitToMenu(),
    });

    // 3. Unified Mouse + Touch + Full Mobile/Desktop Keyboard Input Manager
    this.input = new InputManager(this.canvas, this.renderer, {
      isGameActive: () => this.inGame && !this.isAnyModalOpen(),
      isAnyModalOpen: () => this.inGame && this.isAnyModalOpen(),
      isPlacing: () => Boolean(this.placingType),
      onKeyboardActive: () => this.sound.unlock(),
      onCursorMove: (x, y) => {
        if (this.sim && !this.sim.isClientReplica) {
          this.sim.collectPickupsNear(x, y, 42);
        }
        const me = this.sim?.getPlayer(this.localPlayerId);
        if (me) {
          me.cursorX = x;
          me.cursorY = y;
          me.placingType = this.placingType;
        }
        this.maybeSendCursor(x, y);
      },
      onPrimaryAction: (x, y) => {
        this.sound.unlock();
        this.handlePrimaryAction(x, y);
      },
      onKeyboardConfirm: (x, y) => {
        this.sound.unlock();
        this.handlePrimaryAction(x, y);
      },
      onSpaceAction: (x, y) => {
        this.sound.unlock();
        if (this.placingType) {
          this.handlePrimaryAction(x, y);
          return;
        }
        this.dispatchAction({ kind: 'startRound' });
      },
      onCancel: () => this.handleCancel(),
      onCloseModals: () => {
        this.ui.toggleHelpModal(false);
        this.ui.toggleChat(false);
        if (!this.ui.el.pauseModal.classList.contains('hidden')) {
          this.togglePause(false);
        }
      },
      onSelectShopTower: (typeId) => {
        this.sound.unlock();
        this.togglePlacingTower(typeId);
      },
      onStartRound: () => {
        this.sound.unlock();
        this.dispatchAction({ kind: 'startRound' });
      },
      onToggleSpeed: () => this.dispatchAction({ kind: 'speed' }),
      onTogglePause: () => this.togglePause(),
      onToggleMute: () => {
        this.sound.unlock();
        const muted = this.sound.toggleMute();
        this.ui.showToast(muted ? 'Sound Muted' : 'Sound On');
      },
      onUpgradeSelected: (pathKey) => {
        if (this.selectedTowerId) {
          this.dispatchAction({ kind: 'upgrade', towerId: this.selectedTowerId, pathKey });
        }
      },
      onCycleTarget: () => {
        if (this.selectedTowerId) {
          this.dispatchAction({ kind: 'target', towerId: this.selectedTowerId });
        }
      },
      onSellSelected: () => {
        if (this.selectedTowerId) {
          this.dispatchAction({ kind: 'sell', towerId: this.selectedTowerId });
        }
      },
      onCycleTowerSelection: (dir) => this.cyclePlacedTowers(dir),
      onQuickSendCash: () => this.quickSendCashToNextAlly(),
      onPingMap: (x, y) => {
        if (this.mp.isMultiplayer()) {
          this.dispatchAction({ kind: 'ping', x: Math.round(x), y: Math.round(y) });
        }
      },
      onFocusChat: () => {
        if (this.mp.isMultiplayer()) this.ui.toggleChat(true);
      },
      onToggleHelp: () => this.ui.toggleHelpModal(),
    });

    // Resize & Mobile soft-keyboard visualViewport adaptation
    const onResize = () => this.renderer.resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', onResize);
    }

    // Detect ?room=CODE invite link in URL
    this.checkInviteUrl();

    // Start 60 FPS main loop
    requestAnimationFrame((t) => this.frame(t));
  }

  get localPlayerId() {
    return this.mp.localPlayerId;
  }

  checkInviteUrl() {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room) {
      this.ui.prefillOnlineInvite(room);
    }
  }

  isAnyModalOpen() {
    return (
      !this.ui.el.helpModal.classList.contains('hidden') ||
      !this.ui.el.pauseModal.classList.contains('hidden') ||
      !this.ui.el.endModal.classList.contains('hidden')
    );
  }

  // ==================== MATCH LIFECYCLE ====================

  startSoloMatch(mapId, difficultyId) {
    this.sound.unlock();
    this.mp.disconnect();
    this.sim = new GameSimulation({
      mapId,
      difficultyId,
      splitZones: false,
      players: [
        {
          id: this.localPlayerId,
          name: this.ui.getPlayerName() || 'Player 1',
          color: PLAYER_COLORS[0],
        },
      ],
    });
    this.enterGameScreen();
  }

  startHostCoopMatch() {
    this.sound.unlock();
    // Sync directly from live lobby UI controls right before launch so nothing can go stale
    const liveUi = this.ui.getLobbySelectedSettings();
    Object.assign(this.mp.lobbySettings, liveUi);
    const s = this.mp.lobbySettings;
    this.sim = new GameSimulation({
      mapId: s.mapId,
      difficultyId: s.difficultyId,
      splitZones: Boolean(s.splitZones),
      sharedCash: Boolean(s.sharedCash),
      players: this.mp.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        connected: p.connected,
      })),
    });
    this.enterGameScreen();
    this.mp.broadcastStartGame(this.sim.serializeSnapshot());
    const cashLabel = s.sharedCash ? 'Shared Pool' : 'Split Cash';
    this.ui.showToast(`Co-op Match Started (${this.sim.players.length}P • ${cashLabel})!`);
  }

  startClientMatch(msg) {
    this.sound.unlock();
    this.sim = new GameSimulation({
      mapId: msg.mapId || 'meadow',
      difficultyId: msg.difficultyId || 'medium',
      splitZones: Boolean(msg.splitZones),
      sharedCash: Boolean(msg.sharedCash),
      isClientReplica: true,
      players: msg.players,
    });
    if (msg.snapshot) {
      this.sim.applySnapshot(msg.snapshot);
    }
    this.enterGameScreen();
    this.ui.showToast('Joined Co-op Match!');
  }

  enterGameScreen() {
    this.inGame = true;
    this.placingType = null;
    this.selectedTowerId = null;
    this.ui.showScreen('game');
    this.renderer.cachedMapId = null;
    // Wait a tick for layout so clientWidth/clientHeight are exact
    requestAnimationFrame(() => {
      this.renderer.resize();
      this.canvas.focus({ preventScroll: true });
    });
  }

  restartMatch() {
    if (!this.sim) return;
    if (this.mp.role === 'guest') {
      this.ui.showToast('Only the Host can restart a Co-op match.');
      return;
    }
    this.ui.togglePauseModal(false);
    this.ui.toggleEndModal(false);
    if (this.mp.role === 'host') {
      this.startHostCoopMatch();
    } else {
      this.startSoloMatch(this.sim.mapId, this.sim.difficultyId);
    }
  }

  quitToMenu() {
    this.inGame = false;
    this.sim = null;
    this.placingType = null;
    this.selectedTowerId = null;
    if (this.mp.isMultiplayer()) {
      this.mp.disconnect();
      this.ui.hideLobby();
    }
    this.ui.showScreen('menu');
  }

  // ==================== PLAYER ACTIONS & SYNC ====================

  togglePlacingTower(typeId) {
    if (!this.sim) return;
    if (this.placingType === typeId) {
      this.placingType = null;
      return;
    }
    this.placingType = typeId;
    this.selectedTowerId = null;
  }

  findTowerAt(x, y) {
    if (!this.sim) return null;
    for (let i = this.sim.towers.length - 1; i >= 0; i--) {
      const t = this.sim.towers[i];
      if (Math.hypot(t.x - x, t.y - y) <= t.stats.radius + 8) {
        return t;
      }
    }
    return null;
  }

  handlePrimaryAction(x, y) {
    if (!this.sim) return;

    if (this.placingType) {
      const check = this.sim.canPlaceTower(this.placingType, x, y, this.localPlayerId);
      if (!check.ok) {
        this.ui.showToast(check.reason || 'Cannot place there');
        return;
      }
      const typeToPlace = this.placingType;
      this.placingType = null;
      this.dispatchAction({
        kind: 'place',
        towerType: typeToPlace,
        x: Math.round(x),
        y: Math.round(y),
      });
      return;
    }

    const clickedTower = this.findTowerAt(x, y);
    if (clickedTower) {
      this.selectedTowerId = clickedTower.id;
    } else {
      this.selectedTowerId = null;
    }
  }

  handleCancel() {
    if (this.isAnyModalOpen()) {
      this.ui.toggleHelpModal(false);
      this.togglePause(false);
      return;
    }
    if (!this.ui.el.chatDrawer.classList.contains('hidden')) {
      this.ui.toggleChat(false);
      return;
    }
    if (this.placingType) {
      this.placingType = null;
      return;
    }
    if (this.selectedTowerId) {
      this.selectedTowerId = null;
    }
  }

  cyclePlacedTowers(dir = 1) {
    if (!this.sim || this.sim.towers.length === 0) return;
    this.placingType = null;
    // Prefer player's own towers first, fallback to all towers
    const mine = this.sim.towers.filter((t) => t.ownerId === this.localPlayerId);
    const list = mine.length > 0 ? mine : this.sim.towers;
    const curIdx = list.findIndex((t) => t.id === this.selectedTowerId);
    const nextIdx = curIdx < 0 ? 0 : (curIdx + dir + list.length) % list.length;
    const target = list[nextIdx];
    this.selectedTowerId = target.id;
    this.input.setCursor(target.x, target.y);
  }

  quickSendCashToNextAlly() {
    if (!this.sim || this.sim.players.length <= 1) return;
    if (this.sim.sharedCash) {
      this.ui.showToast('Cash is already shared in the Team Pool!');
      return;
    }
    const allies = this.sim.players.filter((p) => p.id !== this.localPlayerId && p.connected);
    if (allies.length === 0) return;
    // Send to the ally with the lowest cash!
    allies.sort((a, b) => a.cash - b.cash);
    this.dispatchAction({ kind: 'sendCash', toId: allies[0].id, amount: 100 });
  }

  togglePause(force) {
    if (!this.sim) return;
    const nextPaused = typeof force === 'boolean' ? force : !this.sim.paused;
    const partyInfo = this.mp.isMultiplayer()
      ? {
          players: this.sim.players,
          localPlayerId: this.localPlayerId,
          isHost: this.mp.role === 'host',
        }
      : null;
    this.ui.togglePauseModal(nextPaused, this.mp.isMultiplayer() ? this.mp.roomCode : '', partyInfo);
    this.dispatchAction({ kind: 'pause', paused: nextPaused });
  }

  kickPartyMember(playerId) {
    if (this.mp.role !== 'host') return;
    const res = this.mp.kickPlayer(playerId);
    if (!res.ok) {
      if (this.inGame) this.ui.showToast(res.reason || 'Cannot kick player');
      else this.ui.setCoopStatus(res.reason || 'Cannot kick player', true);
    }
  }

  dispatchAction(action) {
    if (!this.sim) return;
    if (this.mp.role === 'guest') {
      this.mp.sendAction(action);
      return;
    }
    this.executeAuthoritativeAction(this.localPlayerId, action);
  }

  executeAuthoritativeAction(playerId, action) {
    if (!this.sim || !action) return;
    const isHostSender = playerId === this.localPlayerId && this.mp.isHost();

    let changed = false;
    switch (action.kind) {
      case 'place': {
        const res = this.sim.placeTower(action.towerType, action.x, action.y, playerId);
        if (res.ok) {
          changed = true;
          if (playerId === this.localPlayerId) {
            this.selectedTowerId = res.tower.id;
          }
        } else if (playerId === this.localPlayerId) {
          this.ui.showToast(res.reason || 'Cannot place');
        }
        break;
      }
      case 'upgrade': {
        const res = this.sim.upgradeTower(action.towerId, action.pathKey, playerId, isHostSender);
        if (res.ok) changed = true;
        else if (playerId === this.localPlayerId) this.ui.showToast(res.reason || 'Cannot upgrade');
        break;
      }
      case 'sell': {
        const res = this.sim.sellTower(action.towerId, playerId, isHostSender);
        if (res.ok) {
          changed = true;
          if (this.selectedTowerId === action.towerId) this.selectedTowerId = null;
        }
        break;
      }
      case 'target': {
        const res = this.sim.cycleTowerTarget(action.towerId, playerId, isHostSender);
        if (res.ok) changed = true;
        break;
      }
      case 'sendCash': {
        const res = this.sim.sendCash(playerId, action.toId, action.amount || 100);
        if (res.ok) changed = true;
        else if (playerId === this.localPlayerId) this.ui.showToast(res.reason || 'Need more cash');
        break;
      }
      case 'startRound': {
        if (this.sim.startNextRound()) changed = true;
        break;
      }
      case 'speed': {
        this.sim.toggleSpeed();
        changed = true;
        break;
      }
      case 'autoStart': {
        this.sim.autoStart = !this.sim.autoStart;
        changed = true;
        break;
      }
      case 'pause': {
        this.sim.setPaused(action.paused);
        changed = true;
        break;
      }
      case 'freeplay': {
        this.sim.continueFreeplay();
        changed = true;
        break;
      }
      case 'ping': {
        const sender = this.sim.getPlayer(playerId);
        this.sim.emitEvent({
          type: 'ping',
          x: action.x,
          y: action.y,
          color: sender?.color || '#ffca3a',
          label: sender?.name?.slice(0, 6) || 'PING',
        });
        changed = true;
        break;
      }
      default:
        break;
    }

    if (changed && this.mp.role === 'host') {
      this.broadcastHostSnapshot(true);
    }
  }

  maybeSendCursor(x, y) {
    if (this.mp.role !== 'guest') return;
    const now = performance.now();
    if (now - this.lastCursorSend < 75) return;
    this.lastCursorSend = now;
    this.mp.sendCursor(x, y, this.placingType);
  }

  broadcastHostSnapshot(force = false) {
    if (this.mp.role !== 'host' || !this.sim || this.mp.guestConns.size === 0) return;
    const now = performance.now();
    if (!force && now - this.lastSnapshotSend < 65) return;
    this.lastSnapshotSend = now;
    this.mp.broadcastSnapshot(this.sim.serializeSnapshot());
  }

  // ==================== MAIN ANIMATION LOOP ====================

  frame(now) {
    const realDt = Math.min(0.1, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.inGame && this.sim) {
      this.input.update(realDt);
      this.sim.update(realDt);

      // Process sound & toast notifications from simulation events
      const events = this.sim.consumeEvents();
      for (const evt of events) {
        this.sound.playEvent(evt);
        if (evt.type === 'cashTransfer') {
          this.ui.showToast(`${evt.fromName} sent $${evt.amount} to ${evt.toName}!`);
        } else if (evt.type === 'roundClear') {
          this.ui.showToast(`Round ${evt.round} Cleared! +$${evt.bonus} bonus`);
        } else if (evt.type === 'playerKicked') {
          this.ui.showToast(`${evt.name} was kicked from the party.`);
        }
      }

      // Broadcast host state to connected co-op guests (~15 Hz)
      if (this.mp.role === 'host') {
        this.broadcastHostSnapshot(false);
      }

      const uiState = {
        localPlayerId: this.localPlayerId,
        placingType: this.placingType,
        selectedTowerId: this.selectedTowerId,
        cursorX: this.input.cursorX,
        cursorY: this.input.cursorY,
        showKeyboardCursor: this.input.lastInputMode === 'keyboard',
        muted: this.sound.muted,
      };

      this.renderer.render(this.sim, uiState);
      this.ui.updateGameUI(this.sim, uiState, this.mp);
    }

    requestAnimationFrame((t) => this.frame(t));
  }
}

// Expose app instance for easy debugging / automated browser verification
window.__bloonsApp = new BloonsApp();
