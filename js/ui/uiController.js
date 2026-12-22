// UI Controller: Menu, Co-op Lobby, Adaptive HUD, Tower Shop, Inspector, Chat, & Modals

import {
  MAPS,
  MAP_LIST,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  formatTeamScalingSummary,
} from '../config/maps.js?v=1.4';
import { TOWER_DEFS, TOWER_LIST, TARGET_LABELS } from '../config/towers.js?v=1.4';
import { ROUND_HINTS } from '../config/rounds.js?v=1.4';
import { MultiplayerManager } from '../net/multiplayer.js?v=1.4';

const TOWER_EMOJIS = {
  dart: '🎯',
  tack: '✴',
  sniper: '🔭',
  bomb: '💣',
  ice: '❄',
  boomerang: '🪃',
  super: '⚡',
  farm: '🍌',
};

function createMapPreviewSvg(map) {
  const pathsSvg = map.paths
    .map((pts) => {
      const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
      return `
        <path d="${d}" fill="none" stroke="${map.theme.pathOuter}" stroke-width="58" stroke-linecap="round" stroke-linejoin="round" />
        <path d="${d}" fill="none" stroke="${map.theme.pathInner}" stroke-width="44" stroke-linecap="round" stroke-linejoin="round" />
      `;
    })
    .join('');

  const riverSvg = map.riverStrip
    ? `<path d="${map.riverStrip.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}" fill="none" stroke="${map.theme.water}" stroke-width="76" stroke-linecap="round" stroke-linejoin="round" />`
    : '';

  return `<svg viewBox="0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
    <rect width="${WORLD_WIDTH}" height="${WORLD_HEIGHT}" fill="${map.theme.grassA}" />
    ${riverSvg}
    ${pathsSvg}
  </svg>`;
}

export class UIController {
  constructor(handlers) {
    this.h = handlers;
    this.selectedSoloMap = 'meadow';
    this.selectedSoloDiff = 'medium';
    this.endModalShownForStatus = null;
    this._lastHudKey = '';
    this._lastCoopKey = '';
    this._lastInspKey = '';
    this._lastShopKey = '';

    this.el = this.queryElements();
    this.buildStaticUI();
    this.bindEvents();
    this.refreshDetectedLocalRoom();
  }

  queryElements() {
    const id = (s) => document.getElementById(s);
    return {
      menuScreen: id('menu-screen'),
      gameScreen: id('game-screen'),
      tabSolo: id('tab-solo'),
      tabCoop: id('tab-coop'),
      panelSolo: id('panel-solo'),
      panelCoop: id('panel-coop'),
      soloMapGrid: id('solo-map-grid'),
      soloDiffGroup: id('solo-diff-group'),
      btnStartSolo: id('btn-start-solo'),

      // Co-op menu
      mpName: id('mp-player-name'),
      coopConnectView: id('coop-connect-view'),
      coopLobbyView: id('coop-lobby-view'),
      coopConnectStatus: id('coop-connect-status'),
      btnHostOnline: id('btn-host-online'),
      inputOnlineCode: id('input-online-code'),
      btnJoinOnline: id('btn-join-online'),
      btnHostLocal: id('btn-host-local'),
      inputLocalCode: id('input-local-code'),
      btnJoinLocal: id('btn-join-local'),
      btnJoinLastLocal: id('btn-join-last-local'),
      btnDirectOffer: id('btn-direct-offer'),
      directHostOffer: id('direct-host-offer'),
      directHostAnswer: id('direct-host-answer'),
      btnDirectAccept: id('btn-direct-accept'),
      directGuestOffer: id('direct-guest-offer'),
      btnDirectJoin: id('btn-direct-join'),
      directGuestAnswer: id('direct-guest-answer'),

      // Co-op lobby
      lobbyTransportLabel: id('lobby-transport-label'),
      lobbyRoomCode: id('lobby-room-code'),
      btnCopyCode: id('btn-copy-code'),
      btnCopyLink: id('btn-copy-link'),
      btnLeaveLobby: id('btn-leave-lobby'),
      lobbyPlayerCount: id('lobby-player-count'),
      lobbyPlayerList: id('lobby-player-list'),
      lobbyMapSelect: id('lobby-map-select'),
      lobbyDiffSelect: id('lobby-diff-select'),
      lobbyCashMode: id('lobby-cash-mode'),
      lobbyCashDesc: id('lobby-cash-desc'),
      lobbySplitZones: id('lobby-split-zones'),
      lobbyScalingInfo: id('lobby-scaling-info'),
      lobbyWaitMsg: id('lobby-wait-msg'),
      btnStartCoop: id('btn-start-coop'),

      // In-game HUD
      hudLives: id('hud-lives'),
      hudCashPill: id('hud-cash-pill'),
      hudCash: id('hud-cash'),
      hudCashTag: id('hud-cash-tag'),
      hudRoundPill: id('hud-round-pill'),
      hudRound: id('hud-round'),
      hudScaleTag: id('hud-scale-tag'),
      hudWaveBar: id('hud-wave-bar'),
      hudCoopBar: id('hud-coop-bar'),
      btnStartWave: id('btn-start-wave'),
      btnWaveLabel: id('btn-wave-label'),
      btnSpeed: id('btn-speed'),
      btnAutoStart: id('btn-autostart'),
      btnMute: id('btn-mute'),
      muteWaveOn: id('mute-wave-on'),
      muteWaveOff: id('mute-wave-off'),
      btnChatToggle: id('btn-chat-toggle'),
      btnHelp: id('btn-help'),
      btnMenuPause: id('btn-menu-pause'),

      // Keyboard quick bar & toasts
      kbdActionBar: id('kbd-action-bar'),
      kbdStatusText: id('kbd-status-text'),
      btnQuickConfirm: id('btn-quick-confirm'),
      btnQuickCancel: id('btn-quick-cancel'),
      toastContainer: id('toast-container'),

      // Shop & Inspector
      shopView: id('shop-view'),
      towerShopGrid: id('tower-shop-grid'),
      roundHintBox: id('round-hint-box'),
      inspectorView: id('inspector-view'),
      inspName: id('insp-name'),
      inspOwner: id('insp-owner'),
      inspPops: id('insp-pops'),
      btnInspClose: id('btn-insp-close'),
      btnInspTarget: id('btn-insp-target'),
      inspTargetLabel: id('insp-target-label'),
      btnInspSell: id('btn-insp-sell'),
      inspSellVal: id('insp-sell-val'),
      btnUpgA: id('btn-upg-a'),
      upgAPips: id('upg-a-pips'),
      upgAName: id('upg-a-name'),
      upgADesc: id('upg-a-desc'),
      upgACost: id('upg-a-cost'),
      btnUpgB: id('btn-upg-b'),
      upgBPips: id('upg-b-pips'),
      upgBName: id('upg-b-name'),
      upgBDesc: id('upg-b-desc'),
      upgBCost: id('upg-b-cost'),

      // Chat
      chatDrawer: id('chat-drawer'),
      btnChatClose: id('btn-chat-close'),
      chatMessages: id('chat-messages'),
      chatForm: id('chat-form'),
      chatInput: id('chat-input'),

      // Modals
      helpModal: id('help-modal'),
      btnHelpClose: id('btn-help-close'),
      pauseModal: id('pause-modal'),
      pauseRoomInfo: id('pause-room-info'),
      pausePartySection: id('pause-party-section'),
      pausePartyList: id('pause-party-list'),
      btnPauseResumeX: id('btn-pause-resume-x'),
      btnPauseResume: id('btn-pause-resume'),
      btnPauseRestart: id('btn-pause-restart'),
      btnPauseHelp: id('btn-pause-help'),
      btnPauseQuit: id('btn-pause-quit'),
      endModal: id('end-modal'),
      endBadge: id('end-badge'),
      endTitle: id('end-modal-title'),
      endSubtitle: id('end-modal-subtitle'),
      endStatsList: id('end-stats-list'),
      btnEndFreeplay: id('btn-end-freeplay'),
      btnEndRestart: id('btn-end-restart'),
      btnEndMenu: id('btn-end-menu'),
    };
  }

  buildStaticUI() {
    // 1. Solo Map Cards & Lobby Map Select
    this.el.soloMapGrid.innerHTML = '';
    this.el.lobbyMapSelect.innerHTML = '';

    for (const mapId of MAP_LIST) {
      const map = MAPS[mapId];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `map-card ${mapId === this.selectedSoloMap ? 'selected' : ''}`;
      card.dataset.mapId = mapId;
      card.innerHTML = `
        <div class="map-preview">${createMapPreviewSvg(map)}</div>
        <div class="map-card-title">${map.name}</div>
        <div class="map-card-diff">${map.difficulty}</div>
      `;
      card.addEventListener('click', () => {
        this.selectedSoloMap = mapId;
        this.el.soloMapGrid.querySelectorAll('.map-card').forEach((c) => {
          c.classList.toggle('selected', c.dataset.mapId === mapId);
        });
      });
      this.el.soloMapGrid.appendChild(card);

      const opt = document.createElement('option');
      opt.value = mapId;
      opt.textContent = `${map.name} (${map.difficulty})`;
      this.el.lobbyMapSelect.appendChild(opt);
    }

    // 2. Tower Shop Cards
    this.el.towerShopGrid.innerHTML = '';
    for (const typeId of TOWER_LIST) {
      const def = TOWER_DEFS[typeId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tower-card';
      btn.dataset.towerId = typeId;
      btn.title = `${def.name} — ${def.description}`;
      btn.innerHTML = `
        <span class="tower-hotkey">${def.hotkey}</span>
        <span class="tower-emblem" style="background:${def.accent};color:${def.secondary}">${TOWER_EMOJIS[typeId] || '★'}</span>
        <span class="tower-card-name">${def.shortName}</span>
        <span class="tower-card-cost" data-cost-for="${typeId}">$${def.cost}</span>
      `;
      btn.addEventListener('click', () => {
        btn.blur();
        this.h.onSelectShopTower?.(typeId);
      });
      this.el.towerShopGrid.appendChild(btn);
    }

    // Load saved player name if available
    try {
      const saved = localStorage.getItem('btd_player_name');
      if (saved) this.el.mpName.value = saved;
    } catch {
      // ignore
    }
  }

  bindEvents() {
    // Menu tabs
    const switchMenuTab = (tabName) => {
      const isSolo = tabName === 'solo';
      this.el.tabSolo.classList.toggle('active', isSolo);
      this.el.tabSolo.setAttribute('aria-selected', String(isSolo));
      this.el.tabCoop.classList.toggle('active', !isSolo);
      this.el.tabCoop.setAttribute('aria-selected', String(!isSolo));
      this.el.panelSolo.classList.toggle('hidden', !isSolo);
      this.el.panelCoop.classList.toggle('hidden', isSolo);
      if (!isSolo) this.refreshDetectedLocalRoom();
    };
    this.switchMenuTab = switchMenuTab;
    this.el.tabSolo.addEventListener('click', () => switchMenuTab('solo'));
    this.el.tabCoop.addEventListener('click', () => switchMenuTab('coop'));

    // Difficulty buttons
    this.el.soloDiffGroup.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedSoloDiff = btn.dataset.diff;
        this.el.soloDiffGroup.querySelectorAll('.pill-btn').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    // Play Solo
    this.el.btnStartSolo.addEventListener('click', () => {
      this.h.onStartSolo?.(this.selectedSoloMap, this.selectedSoloDiff);
    });

    // Save nickname
    this.el.mpName.addEventListener('input', () => {
      const val = this.el.mpName.value.trim();
      try { if (val) localStorage.setItem('btd_player_name', val); } catch {}
      this.h.onPlayerNameChange?.(val);
    });

    // Transport subtabs
    document.querySelectorAll('.transport-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const mode = tab.dataset.transport;
        document.querySelectorAll('.transport-tab').forEach((t) => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.transport-pane').forEach((p) => p.classList.add('hidden'));
        document.getElementById(`transport-${mode}`)?.classList.remove('hidden');
        this.clearCoopStatus();
        if (mode === 'local') this.refreshDetectedLocalRoom();
      });
    });

    // Online Room actions
    this.el.btnHostOnline.addEventListener('click', () => {
      this.h.onHostOnline?.(this.getPlayerName(), this.selectedSoloMap, this.selectedSoloDiff);
    });
    this.el.btnJoinOnline.addEventListener('click', () => {
      this.h.onJoinOnline?.(this.el.inputOnlineCode.value, this.getPlayerName());
    });
    this.el.inputOnlineCode.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.el.btnJoinOnline.click();
    });

    // Local Multi-Tab actions
    this.el.btnHostLocal.addEventListener('click', () => {
      this.h.onHostLocal?.(this.getPlayerName(), this.selectedSoloMap, this.selectedSoloDiff);
    });
    this.el.btnJoinLocal.addEventListener('click', () => {
      this.h.onJoinLocal?.(this.el.inputLocalCode.value, this.getPlayerName());
    });
    this.el.btnJoinLastLocal.addEventListener('click', () => {
      const code = MultiplayerManager.getLastLocalRoomCode();
      if (code) {
        this.el.inputLocalCode.value = code;
        this.h.onJoinLocal?.(code, this.getPlayerName());
      }
    });

    // Direct WebRTC Offer/Answer actions
    this.el.btnDirectOffer.addEventListener('click', async () => {
      this.setCoopStatus('Generating serverless invite code...');
      try {
        const code = await this.h.onCreateDirectOffer?.(this.getPlayerName(), this.selectedSoloMap, this.selectedSoloDiff);
        if (code) {
          this.el.directHostOffer.value = code;
          this.el.directHostOffer.select();
          this.copyText(code);
          this.setCoopStatus('Invite code generated & copied! Send it to your friend, then paste their response below.');
        }
      } catch (err) {
        this.setCoopStatus(err.message || 'Failed to generate invite.', true);
      }
    });

    this.el.btnDirectAccept.addEventListener('click', async () => {
      try {
        await this.h.onAcceptDirectAnswer?.(this.el.directHostAnswer.value);
        this.el.directHostAnswer.value = '';
        this.setCoopStatus('Connecting directly to teammate...');
      } catch (err) {
        this.setCoopStatus(err.message || 'Invalid response code.', true);
      }
    });

    this.el.btnDirectJoin.addEventListener('click', async () => {
      this.setCoopStatus('Generating response code...');
      try {
        const answer = await this.h.onJoinDirectOffer?.(this.el.directGuestOffer.value, this.getPlayerName());
        if (answer) {
          this.el.directGuestAnswer.value = answer;
          this.el.directGuestAnswer.select();
          this.copyText(answer);
          this.setCoopStatus('Response code copied! Send it back to the Host to complete the link.');
        }
      } catch (err) {
        this.setCoopStatus(err.message || 'Invalid host invite code.', true);
      }
    });

    // Lobby controls
    this.el.btnCopyCode.addEventListener('click', () => {
      this.copyText(this.el.lobbyRoomCode.textContent);
      this.showToast('Room code copied!');
    });

    this.el.btnCopyLink.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('room', this.el.lobbyRoomCode.textContent);
      this.copyText(url.toString());
      this.showToast('Invite link copied!');
    });

    this.el.btnLeaveLobby.addEventListener('click', () => this.h.onLeaveLobby?.());

    this.el.lobbyMapSelect.addEventListener('change', () => {
      this.h.onLobbySettingChange?.({ mapId: this.el.lobbyMapSelect.value });
    });
    this.el.lobbyDiffSelect.addEventListener('change', () => {
      this.h.onLobbySettingChange?.({ difficultyId: this.el.lobbyDiffSelect.value });
    });
    this.el.lobbyCashMode.querySelectorAll('.cash-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const isShared = btn.dataset.cashMode === 'shared';
        this.setLobbyCashModeUI(isShared, true);
        this.h.onLobbySettingChange?.({ sharedCash: isShared });
      });
    });
    this.el.lobbySplitZones.addEventListener('change', () => {
      this.h.onLobbySettingChange?.({ splitZones: this.el.lobbySplitZones.checked });
    });
    this.el.btnStartCoop.addEventListener('click', () => this.h.onStartCoop?.());

    // HUD buttons (blur after click so Space/Enter stay crisp for keyboard play)
    const bindHudBtn = (btn, fn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        fn?.();
      });
    };
    bindHudBtn(this.el.btnStartWave, () => this.h.onStartRound?.());
    bindHudBtn(this.el.btnSpeed, () => this.h.onToggleSpeed?.());
    bindHudBtn(this.el.btnAutoStart, () => this.h.onToggleAutoStart?.());
    bindHudBtn(this.el.btnMute, () => this.h.onToggleMute?.());
    bindHudBtn(this.el.btnChatToggle, () => this.toggleChat());
    bindHudBtn(this.el.btnHelp, () => this.toggleHelpModal());
    bindHudBtn(this.el.btnMenuPause, () => this.h.onTogglePause?.());

    // Quick keyboard bar buttons
    bindHudBtn(this.el.btnQuickConfirm, () => this.h.onQuickConfirm?.());
    bindHudBtn(this.el.btnQuickCancel, () => this.h.onCancel?.());

    // Inspector controls
    bindHudBtn(this.el.btnInspClose, () => this.h.onCloseInspector?.());
    bindHudBtn(this.el.btnInspTarget, () => this.h.onCycleTarget?.());
    bindHudBtn(this.el.btnInspSell, () => this.h.onSellSelected?.());
    bindHudBtn(this.el.btnUpgA, () => this.h.onUpgradeSelected?.('a'));
    bindHudBtn(this.el.btnUpgB, () => this.h.onUpgradeSelected?.('b'));

    // Chat drawer
    this.el.btnChatClose.addEventListener('click', () => this.toggleChat(false));
    document.querySelectorAll('.emote-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        this.h.onSendChat?.(btn.dataset.emote, true);
      });
    });
    this.el.chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = this.el.chatInput.value.trim();
      if (txt) {
        this.h.onSendChat?.(txt, false);
        this.el.chatInput.value = '';
      }
      this.el.chatInput.blur();
    });

    // Modals
    this.el.btnHelpClose.addEventListener('click', () => this.toggleHelpModal(false));
    this.el.helpModal.addEventListener('click', (e) => {
      if (e.target === this.el.helpModal) this.toggleHelpModal(false);
    });

    this.el.btnPauseResumeX.addEventListener('click', () => this.h.onTogglePause?.(false));
    this.el.btnPauseResume.addEventListener('click', () => this.h.onTogglePause?.(false));
    this.el.btnPauseRestart.addEventListener('click', () => this.h.onRestartMatch?.());
    this.el.btnPauseHelp.addEventListener('click', () => {
      this.togglePauseModal(false);
      this.toggleHelpModal(true);
    });
    this.el.btnPauseQuit.addEventListener('click', () => this.h.onQuitToMenu?.());

    this.el.btnEndFreeplay.addEventListener('click', () => this.h.onContinueFreeplay?.());
    this.el.btnEndRestart.addEventListener('click', () => this.h.onRestartMatch?.());
    this.el.btnEndMenu.addEventListener('click', () => this.h.onQuitToMenu?.());
  }

  getPlayerName() {
    return this.el.mpName.value.trim().slice(0, 16) || 'Player';
  }

  refreshDetectedLocalRoom() {
    const last = MultiplayerManager.getLastLocalRoomCode();
    if (last) {
      this.el.btnJoinLastLocal.textContent = `Quick-join local room "${last}"`;
      this.el.btnJoinLastLocal.classList.remove('hidden');
    } else {
      this.el.btnJoinLastLocal.classList.add('hidden');
    }
  }

  prefillOnlineInvite(roomCode) {
    this.switchMenuTab('coop');
    this.el.inputOnlineCode.value = roomCode.toUpperCase();
    this.setCoopStatus(`Invite link detected for room ${roomCode.toUpperCase()} — enter your name and click Join!`);
  }

  setCoopStatus(msg, isError = false) {
    this.el.coopConnectStatus.textContent = msg;
    this.el.coopConnectStatus.classList.remove('hidden');
    this.el.coopConnectStatus.classList.toggle('error', isError);
  }

  clearCoopStatus() {
    this.el.coopConnectStatus.classList.add('hidden');
  }

  showLobby(lobbyState) {
    this.switchMenuTab('coop');
    this.el.coopConnectView.classList.add('hidden');
    this.el.coopLobbyView.classList.remove('hidden');

    const transportNames = { online: 'Online P2P', local: 'Local Multi-Tab', direct: 'Direct WebRTC' };
    this.el.lobbyTransportLabel.textContent = transportNames[lobbyState.transport] || 'Co-op';
    this.el.lobbyRoomCode.textContent = lobbyState.roomCode || 'DIRECT';
    this.el.btnCopyLink.classList.toggle('hidden', lobbyState.transport !== 'online');

    const isHost = lobbyState.role === 'host';
    this.el.lobbyPlayerCount.textContent = String(lobbyState.players.length);
    this.el.lobbyPlayerList.innerHTML = '';
    for (const p of lobbyState.players) {
      const li = document.createElement('li');
      const tag = p.isHost ? 'Host' : p.id === lobbyState.localPlayerId ? 'You' : p.connected ? 'Ready' : 'Offline';
      li.innerHTML = `
        <span class="player-dot" style="background:${p.color}"></span>
        <span>${this.escapeHtml(p.name)}</span>
        <span class="player-tag">${tag}</span>
      `;
      if (isHost && !p.isHost && p.id !== lobbyState.localPlayerId) {
        const kickBtn = document.createElement('button');
        kickBtn.type = 'button';
        kickBtn.className = 'btn-kick';
        kickBtn.textContent = 'Kick';
        kickBtn.title = `Kick ${p.name} from party`;
        kickBtn.dataset.kickPlayerId = p.id;
        kickBtn.addEventListener('click', () => {
          kickBtn.blur();
          this.h.onKickPlayer?.(p.id);
        });
        li.appendChild(kickBtn);
      }
      this.el.lobbyPlayerList.appendChild(li);
    }

    this.el.lobbyMapSelect.value = lobbyState.mapId;
    this.el.lobbyDiffSelect.value = lobbyState.difficultyId;
    this.setLobbyCashModeUI(Boolean(lobbyState.sharedCash), isHost);
    this.el.lobbySplitZones.checked = Boolean(lobbyState.splitZones);

    this.el.lobbyMapSelect.disabled = !isHost;
    this.el.lobbyDiffSelect.disabled = !isHost;
    this.el.lobbySplitZones.disabled = !isHost;

    if (this.el.lobbyScalingInfo) {
      const pCount = lobbyState.players.length;
      this.el.lobbyScalingInfo.textContent = formatTeamScalingSummary(pCount);
      this.el.lobbyScalingInfo.classList.toggle('scaled-hard', pCount >= 3);
    }

    this.el.btnStartCoop.classList.toggle('hidden', !isHost);
    this.el.lobbyWaitMsg.textContent = isHost
      ? lobbyState.players.length > 1
        ? `${lobbyState.players.length} players ready! Launch whenever you're set.`
        : 'Share your room code with friends (or start now — friends can even join mid-game!).'
      : 'Connected! Waiting for Host to start the match...';
  }

  setLobbyCashModeUI(isShared, isHost) {
    this.el.lobbyCashMode.querySelectorAll('.cash-mode-btn').forEach((btn) => {
      const btnIsShared = btn.dataset.cashMode === 'shared';
      btn.classList.toggle('active', btnIsShared === isShared);
      btn.setAttribute('aria-pressed', String(btnIsShared === isShared));
      btn.disabled = !isHost;
    });
    if (this.el.lobbyCashDesc) {
      this.el.lobbyCashDesc.textContent = isShared
        ? 'One shared team bank — everyone spends & earns together'
        : 'Individual wallets + $100 gifting';
    }
  }

  getLobbySelectedSettings() {
    const sharedBtn = this.el.lobbyCashMode.querySelector('.cash-mode-btn[data-cash-mode="shared"]');
    return {
      mapId: this.el.lobbyMapSelect.value,
      difficultyId: this.el.lobbyDiffSelect.value,
      splitZones: Boolean(this.el.lobbySplitZones.checked),
      sharedCash: Boolean(sharedBtn && sharedBtn.classList.contains('active')),
    };
  }

  hideLobby() {
    this.el.coopLobbyView.classList.add('hidden');
    this.el.coopConnectView.classList.remove('hidden');
    this.refreshDetectedLocalRoom();
  }

  showScreen(name) {
    const isGame = name === 'game';
    this.el.menuScreen.classList.toggle('screen-active', !isGame);
    this.el.gameScreen.classList.toggle('screen-active', isGame);
    if (!isGame) {
      this.togglePauseModal(false);
      this.toggleEndModal(false);
      this.toggleChat(false);
      this.endModalShownForStatus = null;
    }
  }

  updateGameUI(sim, uiState, mp) {
    const cash = Math.floor(sim.getPlayerCash(uiState.localPlayerId));
    const isSharedPool = Boolean(sim.sharedCash && sim.players.length > 1);
    const waveProg = sim.isClientReplica ? (sim._clientWaveProgress || 0) : sim.getWaveProgress();

    // 1. Top HUD Bar
    const teamSize = sim.players.length;
    const hudKey = `${sim.lives}|${cash}|${isSharedPool}|${teamSize}|${sim.round}|${sim.winRound}|${sim.waveActive}|${sim.speed}|${sim.autoStart}|${uiState.muted}|${mp.isMultiplayer()}`;
    if (hudKey !== this._lastHudKey) {
      this._lastHudKey = hudKey;
      this.el.hudLives.textContent = String(sim.lives);
      this.el.hudCash.textContent = String(cash);
      this.el.hudCashTag?.classList.toggle('hidden', !isSharedPool);
      if (this.el.hudCashPill) {
        this.el.hudCashPill.title = isSharedPool ? 'Shared Team Cash Pool' : 'Your Cash';
      }
      this.el.hudRound.textContent = sim.freeplay
        ? `R ${sim.round} ∞`
        : `R ${sim.round}/${sim.winRound}`;
      if (this.el.hudScaleTag) {
        this.el.hudScaleTag.classList.toggle('hidden', teamSize <= 1);
        this.el.hudScaleTag.textContent = `${teamSize}P`;
      }
      if (this.el.hudRoundPill) {
        this.el.hudRoundPill.title = formatTeamScalingSummary(teamSize);
      }

      this.el.btnStartWave.classList.toggle('wave-live', sim.waveActive);
      this.el.btnWaveLabel.textContent = sim.waveActive ? `Wave ${sim.round}` : '▶ Play';
      this.el.btnSpeed.textContent = `${sim.speed}x`;
      this.el.btnSpeed.classList.toggle('active', sim.speed > 1);
      this.el.btnAutoStart.classList.toggle('active', sim.autoStart);
      this.el.muteWaveOn?.classList.toggle('hidden', Boolean(uiState.muted));
      this.el.muteWaveOff?.classList.toggle('hidden', !uiState.muted);
      this.el.btnMute.classList.toggle('active', Boolean(uiState.muted));
      this.el.btnChatToggle.classList.toggle('hidden', !mp.isMultiplayer());

      // Contextual round hint
      const hint = ROUND_HINTS[sim.round + 1] || ROUND_HINTS[sim.round] ||
        'Tip: Press Q/E to upgrade a selected tower, T for targeting, or F to speed up!';
      this.el.roundHintBox.textContent = hint;
    }

    this.el.hudWaveBar.style.width = `${Math.round(waveProg * 100)}%`;

    // 2. Multiplayer Teammate Bar
    if (sim.players.length > 1) {
      this.el.hudCoopBar.classList.remove('hidden');
      const isHost = mp.role === 'host';
      const coopKey =
        `${isHost}|${sim.sharedCash}|` +
        sim.players
          .map((p) => `${p.id}:${sim.sharedCash ? p.pops : Math.floor(p.cash)}:${p.connected}`)
          .join('|');
      if (coopKey !== this._lastCoopKey) {
        this._lastCoopKey = coopKey;
        this.el.hudCoopBar.innerHTML = '';
        for (const p of sim.players) {
          const chip = document.createElement('div');
          const isMe = p.id === uiState.localPlayerId;
          chip.className = `ally-chip ${isMe ? 'me' : ''}`;
          const statText = sim.sharedCash
            ? `${p.pops.toLocaleString()} pops`
            : `$${Math.floor(p.cash)}`;
          chip.innerHTML = `
            <span class="player-dot" style="background:${p.color}"></span>
            <span>${this.escapeHtml(p.name)}</span>
            <span>${statText}</span>
          `;
          if (!isMe) {
            if (!sim.sharedCash) {
              const giftBtn = document.createElement('button');
              giftBtn.type = 'button';
              giftBtn.className = 'ally-send-btn';
              giftBtn.textContent = '+$100';
              giftBtn.title = `Send $100 to ${p.name} (Hotkey G)`;
              giftBtn.addEventListener('click', () => {
                giftBtn.blur();
                this.h.onSendCashTo?.(p.id, 100);
              });
              chip.appendChild(giftBtn);
            }

            if (isHost) {
              const kickBtn = document.createElement('button');
              kickBtn.type = 'button';
              kickBtn.className = 'ally-kick-btn';
              kickBtn.textContent = 'Kick';
              kickBtn.title = `Kick ${p.name} from party`;
              kickBtn.dataset.kickPlayerId = p.id;
              kickBtn.addEventListener('click', () => {
                kickBtn.blur();
                this.h.onKickPlayer?.(p.id);
              });
              chip.appendChild(kickBtn);
            }
          }
          this.el.hudCoopBar.appendChild(chip);
        }
        // Keep pause modal party list fresh if pause modal is currently open
        if (!this.el.pauseModal.classList.contains('hidden')) {
          this.renderPauseParty(sim.players, uiState.localPlayerId, isHost);
        }
      }
    } else {
      this.el.hudCoopBar.classList.add('hidden');
      this._lastCoopKey = '';
      if (!this.el.pauseModal.classList.contains('hidden')) {
        this.renderPauseParty(sim.players, uiState.localPlayerId, mp.role === 'host');
      }
    }

    // 3. Keyboard / Placement Floating Bar
    if (uiState.placingType) {
      const def = TOWER_DEFS[uiState.placingType];
      this.el.kbdActionBar.classList.remove('hidden');
      this.el.kbdStatusText.textContent = `Placing ${def.name} ($${sim.getTowerCost(uiState.placingType)})`;
    } else {
      this.el.kbdActionBar.classList.add('hidden');
    }

    // 4. Tower Shop vs Tower Inspector
    const selectedTower = uiState.selectedTowerId
      ? sim.towers.find((t) => t.id === uiState.selectedTowerId)
      : null;

    if (selectedTower) {
      this.el.shopView.classList.add('hidden');
      this.el.inspectorView.classList.remove('hidden');
      this.renderInspector(sim, selectedTower, cash, uiState.localPlayerId, mp.isHost());
    } else {
      this.el.inspectorView.classList.add('hidden');
      this.el.shopView.classList.remove('hidden');
      this.renderShop(sim, cash, uiState.placingType);
    }

    // 5. Victory / Game Over modal
    if ((sim.status === 'victory' || sim.status === 'gameover') && this.endModalShownForStatus !== sim.status) {
      this.endModalShownForStatus = sim.status;
      this.showEndModal(sim);
    } else if (sim.status === 'playing' && this.endModalShownForStatus) {
      this.endModalShownForStatus = null;
      this.toggleEndModal(false);
    }
  }

  renderShop(sim, cash, placingType) {
    const shopKey = `${cash}|${placingType || ''}|${sim.difficultyId}|${sim.players.length}`;
    if (shopKey === this._lastShopKey) return;
    this._lastShopKey = shopKey;

    this.el.towerShopGrid.querySelectorAll('.tower-card').forEach((card) => {
      const typeId = card.dataset.towerId;
      const cost = sim.getTowerCost(typeId);
      const costEl = card.querySelector(`[data-cost-for="${typeId}"]`);
      if (costEl) costEl.textContent = `$${cost}`;
      card.classList.toggle('selected', placingType === typeId);
      card.classList.toggle('unaffordable', cash < cost);
    });
  }

  renderInspector(sim, tower, cash, localPlayerId, isHost) {
    const owner = sim.getPlayer(tower.ownerId);
    const canControl = tower.ownerId === localPlayerId || (isHost && owner && !owner.connected);
    const inspKey = `${tower.id}|${tower.tierA}|${tower.tierB}|${tower.targetMode}|${tower.pops}|${tower.cashEarned}|${cash}|${canControl}`;
    if (inspKey === this._lastInspKey) return;
    this._lastInspKey = inspKey;

    const def = TOWER_DEFS[tower.type];
    this.el.inspName.textContent = def.name;
    this.el.inspPops.textContent = tower.type === 'farm'
      ? `$${tower.cashEarned} earned`
      : `${tower.pops.toLocaleString()} pops`;

    if (sim.players.length > 1 && owner) {
      this.el.inspOwner.textContent = owner.id === localPlayerId ? 'Yours' : owner.name;
      this.el.inspOwner.style.background = owner.color;
    } else {
      this.el.inspOwner.textContent = '';
    }

    this.el.inspTargetLabel.textContent = TARGET_LABELS[tower.targetMode] || 'First';
    this.el.btnInspTarget.disabled = !canControl || tower.type === 'farm' || tower.type === 'tack' || tower.type === 'ice';
    this.el.inspSellVal.textContent = `$${Math.round(tower.totalSpent * 0.75)}`;
    this.el.btnInspSell.disabled = !canControl;

    this.updateUpgradeCard('a', sim, tower, cash, canControl);
    this.updateUpgradeCard('b', sim, tower, cash, canControl);
  }

  updateUpgradeCard(pathKey, sim, tower, cash, canControl) {
    const isA = pathKey === 'a';
    const btn = isA ? this.el.btnUpgA : this.el.btnUpgB;
    const pipsEl = isA ? this.el.upgAPips : this.el.upgBPips;
    const nameEl = isA ? this.el.upgAName : this.el.upgBName;
    const descEl = isA ? this.el.upgADesc : this.el.upgBDesc;
    const costEl = isA ? this.el.upgACost : this.el.upgBCost;

    const curTier = isA ? tower.tierA : tower.tierB;
    const otherTier = isA ? tower.tierB : tower.tierA;
    pipsEl.textContent = '●'.repeat(curTier) + '○'.repeat(3 - curTier);

    const def = TOWER_DEFS[tower.type];
    const isCrossLocked = curTier === 2 && otherTier >= 3;

    if (curTier >= 3) {
      nameEl.textContent = 'MAX UPGRADE';
      descEl.textContent = def.upgrades[pathKey][2].name + ' active!';
      costEl.textContent = 'MAXED';
      btn.className = 'upgrade-card maxed';
      btn.disabled = true;
      return;
    }

    if (isCrossLocked) {
      nameEl.textContent = 'PATH LOCKED';
      descEl.textContent = 'Other path reached Tier 3.';
      costEl.textContent = 'LOCKED';
      btn.className = 'upgrade-card locked';
      btn.disabled = true;
      return;
    }

    const nextUpg = def.upgrades[pathKey][curTier];
    const cost = sim.getUpgradeCost(tower.type, pathKey, curTier);
    const affordable = canControl && cash >= cost;

    nameEl.textContent = nextUpg.name;
    descEl.textContent = nextUpg.desc;
    costEl.textContent = `$${cost}`;
    btn.className = `upgrade-card ${affordable ? 'affordable' : ''}`;
    btn.disabled = !affordable;
  }

  showEndModal(sim) {
    const isVictory = sim.status === 'victory';
    this.el.endBadge.textContent = isVictory ? 'VICTORY!' : 'GAME OVER';
    this.el.endBadge.classList.toggle('gameover', !isVictory);
    this.el.endTitle.textContent = isVictory ? 'Bloons Defeated!' : 'The Bloons Got Through!';
    this.el.endSubtitle.textContent = isVictory
      ? `You conquered Round ${sim.round} with ${sim.lives} lives remaining!`
      : `You defended until Round ${sim.round}.`;

    this.el.endStatsList.innerHTML = sim.players
      .map(
        (p) => `<div class="end-stat-row">
          <span><span class="player-dot" style="display:inline-block;background:${p.color};margin-right:6px"></span>${this.escapeHtml(p.name)}</span>
          <span>${p.pops.toLocaleString()} pops</span>
        </div>`
      )
      .join('');

    this.el.btnEndFreeplay.classList.toggle('hidden', !isVictory);
    this.toggleEndModal(true);
  }

  toggleEndModal(show) {
    this.el.endModal.classList.toggle('hidden', !show);
  }

  toggleHelpModal(force) {
    const show = typeof force === 'boolean' ? force : this.el.helpModal.classList.contains('hidden');
    this.el.helpModal.classList.toggle('hidden', !show);
  }

  togglePauseModal(force, roomCode = '', partyInfo = null) {
    const show = typeof force === 'boolean' ? force : this.el.pauseModal.classList.contains('hidden');
    this.el.pauseModal.classList.toggle('hidden', !show);
    if (show && roomCode) {
      this.el.pauseRoomInfo.textContent = `Co-op Room Code: ${roomCode}`;
      this.el.pauseRoomInfo.classList.remove('hidden');
    } else {
      this.el.pauseRoomInfo.classList.add('hidden');
    }

    if (show && partyInfo && partyInfo.players && partyInfo.players.length > 0 && roomCode) {
      this.renderPauseParty(partyInfo.players, partyInfo.localPlayerId, partyInfo.isHost);
    } else {
      this.el.pausePartySection.classList.add('hidden');
    }
  }

  renderPauseParty(players, localPlayerId, isHost) {
    if (!players || players.length <= 1) {
      this.el.pausePartySection.classList.add('hidden');
      return;
    }
    this.el.pausePartySection.classList.remove('hidden');
    this.el.pausePartyList.innerHTML = '';
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const li = document.createElement('li');
      const isHostPlayer = i === 0;
      const tag = isHostPlayer ? 'Host' : p.id === localPlayerId ? 'You' : p.connected ? 'In Game' : 'Offline';
      li.innerHTML = `
        <span class="player-dot" style="background:${p.color}"></span>
        <span>${this.escapeHtml(p.name)}</span>
        <span class="player-tag">${tag}</span>
      `;
      if (isHost && !isHostPlayer && p.id !== localPlayerId) {
        const kickBtn = document.createElement('button');
        kickBtn.type = 'button';
        kickBtn.className = 'btn-kick';
        kickBtn.textContent = 'Kick';
        kickBtn.title = `Kick ${p.name} from party`;
        kickBtn.dataset.kickPlayerId = p.id;
        kickBtn.addEventListener('click', () => {
          kickBtn.blur();
          this.h.onKickPlayer?.(p.id);
        });
        li.appendChild(kickBtn);
      }
      this.el.pausePartyList.appendChild(li);
    }
  }

  toggleChat(force) {
    const show = typeof force === 'boolean' ? force : this.el.chatDrawer.classList.contains('hidden');
    this.el.chatDrawer.classList.toggle('hidden', !show);
    if (show) {
      setTimeout(() => this.el.chatInput.focus(), 40);
    }
  }

  addChatMessage(msg) {
    const div = document.createElement('div');
    div.className = 'chat-line';
    div.innerHTML = `<strong style="color:${msg.color || '#ffd43b'}">${this.escapeHtml(msg.name)}:</strong> ${this.escapeHtml(msg.text)}`;
    this.el.chatMessages.appendChild(div);
    this.el.chatMessages.scrollTop = this.el.chatMessages.scrollHeight;
    if (this.el.chatDrawer.classList.contains('hidden')) {
      this.showToast(`${msg.name}: ${msg.text}`);
    }
  }

  showToast(message) {
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = message;
    this.el.toastContainer.appendChild(div);
    while (this.el.toastContainer.children.length > 3) {
      this.el.toastContainer.firstChild.remove();
    }
    setTimeout(() => div.remove(), 2600);
  }

  copyText(text) {
    if (!text) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  }

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
