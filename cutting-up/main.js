// Cutting Up Racer — Main Application Controller (State, Input, Garage, HUD & Game Loop)

import {
  VEHICLES,
  VEHICLE_MAP,
  CATEGORIES,
  MAPS,
  TRAFFIC_MODES,
  WEATHERS,
  PAINT_FINISHES,
  UNDERGLOW_OPTIONS,
  RIM_FINISHES,
  getPartsForVehicle,
  getDefaultCustomization,
  computeVehicleStats,
  formatSpeed,
  speedUnitLabel,
  formatCash,
} from './vehicles.js';
import {
  createInitialProfile,
  loadProfile,
  saveProfile,
  getVehicleCustom,
  isVehicleOwned,
  buyVehicle,
  getPartCost,
  isPartOwned,
  buyOrEquipPart,
  recordRunResult,
  getLeaderboard,
} from './storage.js';
import { CuttingUpSimulation } from './simulation.js';
import { CuttingUpRenderer } from './webgl.js';
import { CuttingUpAudio } from './audio.js';

const CAMERA_MODES = ['chase', 'hood', 'cockpit'];
const CAMERA_LABELS = {
  chase: '📷 CHASE CAM',
  hood: '📷 HOOD CAM',
  cockpit: '📷 1ST PERSON',
};

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

class CuttingUpApp {
  constructor() {
    this.profile = loadProfile();
    this.glCanvas = document.getElementById('gl-canvas');
    this.fxCanvas = document.getElementById('fx-canvas');
    this.renderer = new CuttingUpRenderer(this.glCanvas, this.fxCanvas);
    this.audio = new CuttingUpAudio();
    this.audio.applySettings(this.profile.settings);

    // UI mode: 'landing' | 'dashboard' | 'garage' | 'driving'
    this.uiMode = 'landing';
    this.cameraIdx = 0;
    this.activeModal = null;
    this.runResultRecorded = false;
    this.rivalsModeActive = false;

    // Garage state
    this.garageCategory = 'all';
    this.garageSelectedId = this.profile.activeVehicleId;
    this.garageCustomTab = 'exhaust';
    this.garagePreviewCustom = {}; // ephemeral preview overrides for locked cars
    this.garageRevHeld = false;
    this.garageRevLevel = 0;
    this.garageFlameTimer = 0;

    // Leaderboard state
    this.lbFilter = 'all';
    this.resetConfirmArmed = false;

    // Input state
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false };

    // Live simulation (starts in live autopilot City Night backdrop!)
    this.sim = new CuttingUpSimulation({
      map: this.profile.runConfig.map,
      traffic: this.profile.runConfig.traffic,
      weather: this.profile.runConfig.weather,
      vehicleId: this.profile.activeVehicleId,
      custom: getVehicleCustom(this.profile, this.profile.activeVehicleId),
      demoMode: true,
    });

    // Timing & FPS
    this.lastFrame = performance.now();
    this.accumulator = 0;
    this.elapsed = 0;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.fpsValue = 60;

    this.cacheDom();
    this.bindEvents();
    this.applyBodySettings();
    this.syncAllUi();
    requestAnimationFrame((t) => this.loop(t));
  }

  cacheDom() {
    this.el = {
      landing: document.getElementById('landing-overlay'),
      dashboard: document.getElementById('dashboard-overlay'),
      garage: document.getElementById('garage-overlay'),
      hud: document.getElementById('hud-overlay'),
      setupModal: document.getElementById('setup-modal'),
      rivalsModal: document.getElementById('rivals-modal'),
      lbModal: document.getElementById('leaderboard-modal'),
      settingsModal: document.getElementById('settings-modal'),
      pauseModal: document.getElementById('pause-modal'),
      gameoverModal: document.getElementById('gameover-modal'),
      toast: document.getElementById('toast'),
      // HUD refs
      hudScore: document.getElementById('hud-score'),
      hudMult: document.getElementById('hud-mult'),
      hudComboBar: document.getElementById('hud-combo-bar'),
      hudTime: document.getElementById('hud-time'),
      hudDist: document.getElementById('hud-dist'),
      hudCash: document.getElementById('hud-cash'),
      hudOncoming: document.getElementById('hud-oncoming'),
      hudCallouts: document.getElementById('hud-callouts'),
      hudSpeed: document.getElementById('hud-speed'),
      hudSpeedUnit: document.getElementById('hud-speed-unit'),
      hudGearBox: document.getElementById('hud-gear-box'),
      hudGearLabel: document.getElementById('hud-gear-label'),
      hudGear: document.getElementById('hud-gear'),
      hudFps: document.getElementById('hud-fps'),
      tachoCard: document.getElementById('tacho-card'),
      rpmSegs: [...document.querySelectorAll('#rpm-blocks .rpm-seg')],
      rpmArcFill: document.getElementById('rpm-arc-fill'),
      btnHudCam: document.getElementById('btn-hud-cam'),
      btnHudMute: document.getElementById('btn-hud-mute'),
    };
  }

  showToast(msg) {
    clearTimeout(this._toastTimer);
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('hidden');
    this._toastTimer = setTimeout(() => this.el.toast.classList.add('hidden'), 2400);
  }

  applyBodySettings() {
    document.body.classList.toggle('compact-hud', Boolean(this.profile.settings.compactHud));
    this.el.hudFps.classList.toggle('hidden', !this.profile.settings.showFps);
    this.audio.applySettings(this.profile.settings);
  }

  // ==================== SCREEN & MODAL TRANSITIONS ====================

  setUiMode(mode) {
    this.uiMode = mode;
    this.closeAllModals();
    this.el.landing.classList.toggle('hidden', mode !== 'landing');
    this.el.dashboard.classList.toggle('hidden', mode !== 'dashboard');
    this.el.garage.classList.toggle('hidden', mode !== 'garage');
    this.el.hud.classList.toggle('hidden', mode !== 'driving');

    if (mode === 'landing' || mode === 'dashboard') {
      // Ensure live 3D autopilot highway backdrop uses active car!
      this.sim.reset({
        map: this.profile.runConfig.map,
        traffic: this.profile.runConfig.traffic,
        weather: this.profile.runConfig.weather,
        vehicleId: this.profile.activeVehicleId,
        custom: getVehicleCustom(this.profile, this.profile.activeVehicleId),
        demoMode: true,
        rivalsEnabled: false,
      });
      this.syncLandingAndDashboard();
    } else if (mode === 'garage') {
      this.garageSelectedId = this.profile.activeVehicleId;
      this.garagePreviewCustom = {};
      this.renderer.garageAutoSpin = true;
      this.renderGarageUi();
    }
  }

  openModal(name) {
    this.closeAllModals();
    this.activeModal = name;
    if (name === 'setup') {
      this.renderSetupModal();
      this.el.setupModal.classList.remove('hidden');
    } else if (name === 'rivals') {
      this.renderRivalsModal();
      this.el.rivalsModal.classList.remove('hidden');
    } else if (name === 'leaderboard') {
      this.renderLeaderboardModal();
      this.el.lbModal.classList.remove('hidden');
    } else if (name === 'settings') {
      this.syncSettingsModal();
      this.el.settingsModal.classList.remove('hidden');
    } else if (name === 'pause') {
      this.renderPauseModal();
      this.el.pauseModal.classList.remove('hidden');
    } else if (name === 'gameover') {
      this.renderGameoverModal();
      this.el.gameoverModal.classList.remove('hidden');
    }
  }

  closeAllModals() {
    this.activeModal = null;
    this.el.setupModal.classList.add('hidden');
    this.el.rivalsModal.classList.add('hidden');
    this.el.lbModal.classList.add('hidden');
    this.el.settingsModal.classList.add('hidden');
    this.el.pauseModal.classList.add('hidden');
    this.el.gameoverModal.classList.add('hidden');
  }

  startDrivingRun({ map, traffic, weather, rivals = false } = {}) {
    this.audio.unlock();
    const cfg = {
      map: map || this.profile.runConfig.map,
      traffic: traffic || this.profile.runConfig.traffic,
      weather: weather || this.profile.runConfig.weather,
    };
    this.profile.runConfig = cfg;
    saveProfile(this.profile);

    this.rivalsModeActive = rivals;
    this.runResultRecorded = false;
    this.sim.reset({
      ...cfg,
      vehicleId: this.profile.activeVehicleId,
      custom: getVehicleCustom(this.profile, this.profile.activeVehicleId),
      demoMode: false,
      rivalsEnabled: rivals,
    });
    this.setUiMode('driving');
    this.updateCameraButton();
  }

  togglePause() {
    if (this.uiMode !== 'driving') return;
    if (this.sim.state === 'crashed') return;
    if (this.sim.state === 'running') {
      this.sim.state = 'paused';
      this.openModal('pause');
    } else if (this.sim.state === 'paused') {
      this.sim.state = 'running';
      this.closeAllModals();
    }
  }

  toggleMute() {
    this.audio.unlock();
    this.profile.settings.muted = !this.profile.settings.muted;
    saveProfile(this.profile);
    this.applyBodySettings();
    this.syncMuteButtons();
  }

  syncMuteButtons() {
    const muted = this.profile.settings.muted;
    const icon = muted ? '🔇' : '🔊';
    document.getElementById('btn-landing-mute').textContent = muted ? '🔇 Sound Off' : '🔊 Sound On';
    document.getElementById('btn-dash-mute').textContent = icon;
    this.el.btnHudMute.textContent = icon;
  }

  updateCameraButton() {
    const mode = CAMERA_MODES[this.cameraIdx];
    this.el.btnHudCam.textContent = CAMERA_LABELS[mode];
  }

  cycleCamera() {
    this.cameraIdx = (this.cameraIdx + 1) % CAMERA_MODES.length;
    this.updateCameraButton();
    this.audio.playUiClick(760);
  }

  // ==================== UI SYNC & RENDERING ====================

  syncAllUi() {
    this.syncMuteButtons();
    this.syncLandingAndDashboard();
    this.syncSettingsModal();
    this.updateCameraButton();
  }

  syncLandingAndDashboard() {
    const v = VEHICLE_MAP[this.profile.activeVehicleId] || VEHICLES[0];
    const custom = getVehicleCustom(this.profile, v.id);
    const stats = computeVehicleStats(v.id, custom);
    const units = this.profile.settings.units;
    const unitLbl = speedUnitLabel(units);
    const map = MAPS[this.profile.runConfig.map] || MAPS.city;
    const paint = PAINT_FINISHES.find((p) => p.id === custom.paint) || PAINT_FINISHES[0];

    document.getElementById('land-cash').textContent = formatCash(this.profile.cash);
    document.getElementById('land-highscore').textContent = this.profile.highScore.toLocaleString('en-US');
    document.getElementById('land-car').textContent = `${v.name} · ${stats.hp} HP`;
    document.getElementById('land-solo-sub').textContent = `Singleplayer · ${map.name}`;
    document.getElementById('land-driver-badge').innerHTML = `Driver: <strong>${this.escapeHtml(this.profile.driverName)}</strong>`;

    document.getElementById('dash-cash').textContent = formatCash(this.profile.cash);
    document.getElementById('dash-highscore').textContent = this.profile.highScore.toLocaleString('en-US');
    document.getElementById('dash-topspeed').textContent = `${formatSpeed(this.profile.topSpeed, units)} ${unitLbl}`;
    document.getElementById('dash-driver-name').textContent = this.profile.driverName;

    const pct = Math.round((this.profile.settings.masterVol ?? 0.85) * 100);
    document.getElementById('dash-master-vol').value = String(pct);
    document.getElementById('dash-vol-pct').textContent = `${pct}%`;

    document.getElementById('dash-owned-count').textContent = `${this.profile.ownedVehicles.length}/${VEHICLES.length} OWNED`;
    document.getElementById('dash-car-name').textContent = v.name;
    document.getElementById('dash-car-engine').textContent = `${v.engine} · ${v.gears}SPD`;
    document.getElementById('dash-car-hp').textContent = `${stats.hp} HP`;
    document.getElementById('dash-car-speed').textContent = `${formatSpeed(stats.topSpeed, units)} ${unitLbl}`;
    document.getElementById('dash-paint-dot').style.background = paint.hex;
    document.getElementById('dash-paint-name').textContent = paint.name;
    document.getElementById('dash-tune-label').textContent = `Tune: ${stats.tuneLabel}`;
  }

  renderSetupModal() {
    const cfg = this.profile.runConfig;
    const mapsEl = document.getElementById('setup-maps');
    mapsEl.innerHTML = Object.values(MAPS).map((m) => `
      <button type="button" class="choice-card ${cfg.map === m.id ? 'active' : ''}" data-map="${m.id}">
        <strong>${m.name}</strong>
        <small>${m.subtitle}</small>
      </button>
    `).join('');

    const trafficEl = document.getElementById('setup-traffic');
    trafficEl.innerHTML = Object.values(TRAFFIC_MODES).map((t) => `
      <button type="button" class="choice-card ${cfg.traffic === t.id ? 'active' : ''}" data-traffic="${t.id}">
        <strong>${t.name}</strong>
        <small>${t.subtitle}</small>
        ${t.oncomingBonus > 1 ? '<span class="choice-tag gold">2× ONCOMING BONUS</span>' : ''}
      </button>
    `).join('');

    const weatherEl = document.getElementById('setup-weather');
    weatherEl.innerHTML = Object.values(WEATHERS).map((w) => `
      <button type="button" class="choice-card ${cfg.weather === w.id ? 'active' : ''}" data-weather="${w.id}">
        <strong>${w.name}</strong>
        <small>${w.subtitle}</small>
        ${w.cashMult > 1 ? '<span class="choice-tag gold">1.5× CASH</span>' : '<span class="choice-tag">100% GRIP</span>'}
      </button>
    `).join('');

    const v = VEHICLE_MAP[this.profile.activeVehicleId] || VEHICLES[0];
    document.getElementById('setup-summary').textContent =
      `${v.name} · ${MAPS[cfg.map].name} · ${TRAFFIC_MODES[cfg.traffic].shortName} · ${WEATHERS[cfg.weather].shortName}`;

    mapsEl.querySelectorAll('[data-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.profile.runConfig.map = btn.dataset.map;
        saveProfile(this.profile);
        this.audio.playUiClick(680);
        this.renderSetupModal();
        this.syncLandingAndDashboard();
      });
    });
    trafficEl.querySelectorAll('[data-traffic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.profile.runConfig.traffic = btn.dataset.traffic;
        saveProfile(this.profile);
        this.audio.playUiClick(680);
        this.renderSetupModal();
      });
    });
    weatherEl.querySelectorAll('[data-weather]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.profile.runConfig.weather = btn.dataset.weather;
        saveProfile(this.profile);
        this.audio.playUiClick(680);
        this.renderSetupModal();
      });
    });
  }

  renderRivalsModal() {
    const list = document.getElementById('rivals-lobby-list');
    const lobbies = [
      { map: 'city', traffic: 'oneway', weather: 'rain', racers: 18 },
      { map: 'canyon', traffic: 'twoway', weather: 'clear', racers: 24 },
      { map: 'alpine', traffic: 'oneway', weather: 'clear', racers: 15 },
    ];
    list.innerHTML = lobbies.map((l) => {
      const m = MAPS[l.map];
      const t = TRAFFIC_MODES[l.traffic];
      const w = WEATHERS[l.weather];
      return `
        <div class="lobby-row">
          <div>
            <strong style="font-size:15px;">${m.name}</strong>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">
              ${w.shortName} · ${t.shortName} · ${l.racers} active street racers
            </div>
          </div>
          <button type="button" class="btn btn-coral" data-join-map="${l.map}" data-join-traffic="${l.traffic}" data-join-weather="${l.weather}">
            Join Pack ▶
          </button>
        </div>
      `;
    }).join('');

    list.querySelectorAll('[data-join-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.startDrivingRun({
          map: btn.dataset.joinMap,
          traffic: btn.dataset.joinTraffic,
          weather: btn.dataset.joinWeather,
          rivals: true,
        });
      });
    });
  }

  renderLeaderboardModal() {
    const tabsEl = document.getElementById('lb-filter-tabs');
    const filters = [
      { id: 'all', label: 'All Maps' },
      { id: 'city', label: 'City' },
      { id: 'canyon', label: 'Canyon' },
      { id: 'alpine', label: 'Alpine' },
    ];
    tabsEl.innerHTML = filters.map((f) => `
      <button type="button" class="tab-btn ${this.lbFilter === f.id ? 'active' : ''}" data-lb="${f.id}">${f.label}</button>
    `).join('');

    tabsEl.querySelectorAll('[data-lb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.lbFilter = btn.dataset.lb;
        this.audio.playUiClick(700);
        this.renderLeaderboardModal();
      });
    });

    const rows = getLeaderboard(this.profile, this.lbFilter);
    const body = document.getElementById('lb-body');
    body.innerHTML = rows.map((r, i) => `
      <tr class="${r.isPlayer ? 'is-player' : ''}">
        <td class="num" style="color:${i < 3 ? 'var(--gold)' : 'var(--muted)'};font-weight:800;">#${i + 1}</td>
        <td>${this.escapeHtml(r.driver)}${r.isPlayer ? ' <span class="choice-tag gold">YOU</span>' : ''}</td>
        <td>${MAPS[r.map]?.shortName || r.map}</td>
        <td>${this.escapeHtml(r.car)}</td>
        <td class="num">${r.cuts}</td>
        <td class="num" style="color:var(--gold);font-weight:800;">${r.score.toLocaleString('en-US')}</td>
      </tr>
    `).join('');
  }

  // ==================== GARAGE UI ====================

  getGarageEffectiveCustom(vehicleId) {
    const base = isVehicleOwned(this.profile, vehicleId)
      ? getVehicleCustom(this.profile, vehicleId)
      : getDefaultCustomization(vehicleId);
    return { ...base, ...(this.garagePreviewCustom[vehicleId] || {}) };
  }

  renderGarageUi() {
    document.getElementById('garage-cash').textContent = formatCash(this.profile.cash);

    // 1. Category tabs
    const catEl = document.getElementById('garage-cat-tabs');
    catEl.innerHTML = CATEGORIES.map((c) => {
      const count = c.id === 'all' ? VEHICLES.length : VEHICLES.filter((v) => v.category === c.id).length;
      return `<button type="button" class="tab-btn ${this.garageCategory === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label} (${count})</button>`;
    }).join('');
    catEl.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.garageCategory = btn.dataset.cat;
        this.audio.playUiClick(660);
        this.renderGarageUi();
      });
    });

    // 2. Vehicle list
    const listEl = document.getElementById('garage-vehicle-list');
    const filtered = this.garageCategory === 'all'
      ? VEHICLES
      : VEHICLES.filter((v) => v.category === this.garageCategory);

    listEl.innerHTML = filtered.map((v) => {
      const owned = isVehicleOwned(this.profile, v.id);
      const equipped = this.profile.activeVehicleId === v.id;
      const selected = this.garageSelectedId === v.id;
      let badge;
      if (equipped) badge = '<span class="car-row-price badge-active">ACTIVE</span>';
      else if (owned) badge = '<span class="car-row-price badge-owned">OWNED</span>';
      else if (v.scoreUnlock > 0) badge = '<span class="car-row-price badge-score">1M SCORE</span>';
      else badge = `<span class="car-row-price badge-price num">${formatCash(v.price)}</span>`;
      return `
        <button type="button" class="car-row ${selected ? 'selected' : ''}" data-vid="${v.id}">
          <span class="car-row-meta">
            <strong>${v.name}</strong>
            <small>${v.hp} HP · ${formatSpeed(v.topSpeed, this.profile.settings.units)} ${speedUnitLabel(this.profile.settings.units)}</small>
          </span>
          ${badge}
        </button>
      `;
    }).join('');

    listEl.querySelectorAll('[data-vid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.garageSelectedId = btn.dataset.vid;
        this.audio.playUiClick(720);
        this.renderGarageUi();
      });
    });

    // 3. Selected Vehicle Banner, Stats & Primary Action CTA
    const v = VEHICLE_MAP[this.garageSelectedId] || VEHICLES[0];
    const owned = isVehicleOwned(this.profile, v.id);
    const custom = this.getGarageEffectiveCustom(v.id);
    const stats = computeVehicleStats(v.id, custom);
    const units = this.profile.settings.units;
    const uLbl = speedUnitLabel(units);

    document.getElementById('garage-preview-name').textContent = v.name;
    document.getElementById('garage-preview-sub').textContent = `${v.engine} · ${v.gears} speed · ${v.category.toUpperCase()}`;

    document.getElementById('bar-hp').style.width = `${Math.min(100, (stats.hp / 740) * 100)}%`;
    document.getElementById('val-hp').textContent = `${stats.hp} HP`;
    document.getElementById('bar-speed').style.width = `${Math.min(100, (stats.topSpeed / 400) * 100)}%`;
    document.getElementById('val-speed').textContent = `${formatSpeed(stats.topSpeed, units)} ${uLbl}`;
    document.getElementById('bar-grip').style.width = `${Math.min(100, stats.grip)}%`;
    document.getElementById('val-grip').textContent = `${stats.grip}`;

    const actionBtn = document.getElementById('btn-garage-action');
    if (owned) {
      actionBtn.className = 'btn btn-coral';
      actionBtn.textContent = this.profile.activeVehicleId === v.id ? 'Drive This Car ▶' : 'Equip & Drive ▶';
    } else if (v.scoreUnlock > 0) {
      const unlocked = this.profile.highScore >= v.scoreUnlock;
      actionBtn.className = unlocked ? 'btn btn-gold' : 'btn';
      actionBtn.textContent = unlocked ? 'Claim Track RS' : `Score ${v.scoreUnlock.toLocaleString('en-US')} to Unlock`;
    } else {
      actionBtn.className = 'btn btn-gold';
      actionBtn.textContent = `Buy ${v.name} · ${formatCash(v.price)}`;
    }

    // 4. Customization Tabs & Parts List
    const tabs = v.isBike
      ? [
          { id: 'exhaust', label: 'Pipe' },
          { id: 'stance', label: 'Chassis' },
          { id: 'aero', label: 'Helmet' },
          { id: 'paint', label: 'Livery' },
        ]
      : [
          { id: 'exhaust', label: 'Exhaust' },
          { id: 'stance', label: 'Stance' },
          { id: 'aero', label: 'Aero' },
          { id: 'paint', label: 'Paint' },
        ];

    const cTabsEl = document.getElementById('garage-custom-tabs');
    cTabsEl.innerHTML = tabs.map((t) => `
      <button type="button" class="tab-btn ${this.garageCustomTab === t.id ? 'active' : ''}" data-ctab="${t.id}">${t.label}</button>
    `).join('');
    cTabsEl.querySelectorAll('[data-ctab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.garageCustomTab = btn.dataset.ctab;
        this.audio.playUiClick(680);
        this.renderGarageUi();
      });
    });

    this.renderGaragePartsList(v, custom, owned);
  }

  renderGaragePartsList(v, custom, vehicleOwned) {
    const parts = getPartsForVehicle(v);
    const el = document.getElementById('garage-parts-list');
    const chunks = [];

    const renderPartBtn = (category, id, name, desc, active, swatchHex = null) => {
      const partOwned = vehicleOwned && isPartOwned(this.profile, v.id, category, id);
      const cost = getPartCost(v.id, category, id);
      let priceTag;
      if (!vehicleOwned) {
        priceTag = active ? '<span class="car-row-price badge-active">PREVIEW</span>' : `<span class="car-row-price badge-price num">${cost ? formatCash(cost) : 'FREE'}</span>`;
      } else if (active) {
        priceTag = '<span class="car-row-price badge-active">EQUIPPED</span>';
      } else if (partOwned || cost === 0) {
        priceTag = '<span class="car-row-price badge-owned">OWNED</span>';
      } else {
        priceTag = `<span class="car-row-price badge-price num">${formatCash(cost)}</span>`;
      }
      const dot = swatchHex ? `<span class="swatch-dot" style="background:${swatchHex};"></span>` : '';
      return `
        <button type="button" class="part-btn ${active ? 'equipped' : ''}" data-pcat="${category}" data-pid="${id}">
          <span>
            ${dot}<strong>${name}</strong>
            ${desc ? `<small>${desc}</small>` : ''}
          </span>
          ${priceTag}
        </button>
      `;
    };

    if (this.garageCustomTab === 'exhaust') {
      chunks.push(`<div class="part-group-title">${v.isBike ? 'Exhaust System' : 'Exhaust'}</div>`);
      for (const e of parts.exhausts) {
        chunks.push(renderPartBtn('exhaust', e.id, e.name, e.desc, custom.exhaust === e.id));
      }
      chunks.push(`<div class="part-group-title">${v.isBike ? 'ECU Calibration' : 'Engine Tunes'}</div>`);
      chunks.push(renderPartBtn('popsBangs', 'on', parts.tunes[0].name, parts.tunes[0].desc, Boolean(custom.popsBangs)));
      chunks.push(renderPartBtn('stage2', 'on', parts.tunes[1].name, parts.tunes[1].desc, Boolean(custom.stage2)));
    } else if (this.garageCustomTab === 'stance') {
      chunks.push(`<div class="part-group-title">${v.isBike ? 'Wheel & Rotor Finish' : 'Rim Finish'}</div>`);
      chunks.push('<div class="swatch-grid">' + RIM_FINISHES.map((r) =>
        renderPartBtn('rimFinish', r.id, r.name, '', custom.rimFinish === r.id, r.hex)
      ).join('') + '</div>');

      chunks.push(`<div class="part-group-title">${v.isBike ? 'Forks & Shock Stance' : 'Suspension & Ride Height'}</div>`);
      for (const s of parts.suspensions) {
        chunks.push(renderPartBtn('suspension', s.id, s.name, s.desc, custom.suspension === s.id));
      }

      if (!v.isBike) {
        chunks.push('<div class="part-group-title">Wheel Fitment</div>');
        for (const f of parts.fitments) {
          chunks.push(renderPartBtn('fitment', f.id, f.name, f.camber ? `${f.camber}° camber` : 'OEM flush', custom.fitment === f.id));
        }
      }

      chunks.push(`<div class="part-group-title">${v.isBike ? 'Forged Wheels' : 'Wheel Styles (Shared)'}</div>`);
      for (const w of parts.wheelStyles) {
        chunks.push(renderPartBtn('wheelStyle', w.id, w.name, '', custom.wheelStyle === w.id));
      }
    } else if (this.garageCustomTab === 'aero') {
      chunks.push(`<div class="part-group-title">${v.isBike ? 'MotoGP Aero' : 'Ground Effects'}</div>`);
      chunks.push(renderPartBtn(
        'groundEffects',
        'on',
        v.isBike ? 'MotoGP Carbon Aero Winglets' : 'Carbon Ground Effects Kit',
        v.isBike ? 'Front downforce winglets · +2 Grip' : 'Front splitter, side skirts & diffuser · +2 Grip',
        Boolean(custom.groundEffects)
      ));

      chunks.push(`<div class="part-group-title">${v.isBike ? 'Tail & Seat Cowl' : 'Rear Spoiler (3D Aero)'}</div>`);
      for (const sp of parts.spoilers) {
        chunks.push(renderPartBtn('spoiler', sp.id, sp.name, '', custom.spoiler === sp.id));
      }

      chunks.push(`<div class="part-group-title">${v.isBike ? 'Rider Helmet & Visor' : 'Window Glass Tint'}</div>`);
      for (const wt of parts.windowTints) {
        chunks.push(renderPartBtn('windowTint', wt.id, wt.name, '', custom.windowTint === wt.id));
      }
    } else {
      chunks.push(`<div class="part-group-title">${v.isBike ? 'Fairing & Tank Paint' : 'Paint Finishes'}</div>`);
      chunks.push('<div class="swatch-grid">' + PAINT_FINISHES.map((p) =>
        renderPartBtn('paint', p.id, p.name, '', custom.paint === p.id, p.hex)
      ).join('') + '</div>');

      chunks.push(`<div class="part-group-title">${v.isBike ? 'Frame & Engine LED Glow' : 'Underglow Neon LED'}</div>`);
      chunks.push('<div class="swatch-grid">' + UNDERGLOW_OPTIONS.map((u) =>
        renderPartBtn('underglow', u.id, u.name, '', custom.underglow === u.id, u.hex)
      ).join('') + '</div>');
    }

    el.innerHTML = chunks.join('');
    el.querySelectorAll('[data-pcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.pcat;
        const pid = btn.dataset.pid;
        if (!vehicleOwned) {
          // Live 3D preview even on locked cars!
          this.garagePreviewCustom[v.id] ||= {};
          if (cat === 'popsBangs' || cat === 'stage2' || cat === 'groundEffects') {
            this.garagePreviewCustom[v.id][cat] = !custom[cat];
          } else {
            this.garagePreviewCustom[v.id][cat] = pid;
          }
          this.audio.playUiClick(740);
          this.renderGarageUi();
          return;
        }
        const res = buyOrEquipPart(this.profile, v.id, cat, pid);
        if (!res.ok) {
          this.showToast(res.reason);
          this.audio.playUiClick(280);
          return;
        }
        if (res.purchased) this.showToast(`Installed! (-${formatCash(res.cost)})`);
        this.audio.playUiClick(res.purchased ? 880 : 720);
        this.renderGarageUi();
        this.syncLandingAndDashboard();
      });
    });
  }

  // ==================== PAUSE, GAME OVER & SETTINGS MODALS ====================

  renderPauseModal() {
    const s = this.sim.getSummary();
    const u = this.profile.settings.units;
    const uLbl = speedUnitLabel(u);
    document.getElementById('pause-dist').textContent = `${s.distanceKm.toFixed(2)} km`;
    document.getElementById('pause-score').textContent = s.score.toLocaleString('en-US');
    document.getElementById('pause-cash').textContent = `+${formatCash(s.cashEarned)}`;
    document.getElementById('pause-speed-line').textContent =
      `Average ${formatSpeed(s.avgSpeedKmh, u)} ${uLbl} · Top ${formatSpeed(s.topSpeedKmh, u)} ${uLbl}` +
      (s.weather === 'rain' ? ' · 🌧 RAIN 1.5× CASH' : '');
  }

  renderGameoverModal() {
    const s = this.sim.getSummary();
    const u = this.profile.settings.units;
    const uLbl = speedUnitLabel(u);

    let outcome = { isNewBest: false, newlyUnlockedTrackRS: false };
    if (!this.runResultRecorded) {
      this.runResultRecorded = true;
      outcome = recordRunResult(this.profile, s);
      this.syncLandingAndDashboard();
    }

    const badges = [];
    if (outcome.isNewBest) badges.push('<span class="info-pill gold">★ NEW BEST</span>');
    if (outcome.newlyUnlockedTrackRS) badges.push('<span class="info-pill green">TRACK RS UNLOCKED!</span>');
    document.getElementById('go-badges').innerHTML = badges.join('');

    document.getElementById('go-time').textContent = formatTime(s.elapsedTime);
    document.getElementById('go-cuts').textContent = `${s.cleanCuts} clean cut${s.cleanCuts === 1 ? '' : 's'}`;
    document.getElementById('go-dist').textContent = `${s.distanceKm.toFixed(2)} km`;
    document.getElementById('go-route').textContent = MAPS[s.map]?.name || s.map;
    document.getElementById('go-score').textContent = s.score.toLocaleString('en-US');
    document.getElementById('go-streak').textContent = `Best streak: ${s.bestStreak}`;
    document.getElementById('go-cash').textContent = `+${formatCash(s.cashEarned)}`;
    document.getElementById('go-bank').textContent = `Bank: ${formatCash(this.profile.cash)}`;
    document.getElementById('go-speed-line').textContent =
      `Average ${formatSpeed(s.avgSpeedKmh, u)} ${uLbl} · Top ${formatSpeed(s.topSpeedKmh, u)} ${uLbl}`;

    const pills = [`<span class="info-pill">AVG SPEED ${s.avgSpeedCashMult.toFixed(2)}× CASH</span>`];
    if (s.weather === 'rain') pills.push('<span class="info-pill gold">RAIN 1.5× CASH</span>');
    if (s.traffic === 'twoway') pills.push('<span class="info-pill green">2-WAY ONCOMING 2×</span>');
    document.getElementById('go-mult-pills').innerHTML = pills.join('');
  }

  syncSettingsModal() {
    const st = this.profile.settings;
    document.getElementById('set-units').value = st.units;
    document.getElementById('set-quality').value = st.quality;
    document.getElementById('set-fov').value = String(st.baseFov);
    document.getElementById('lbl-fov').textContent = `${st.baseFov}°`;
    document.getElementById('set-sos').value = st.senseOfSpeed;
    document.getElementById('set-hood').value = String(st.hoodHeightCm);
    document.getElementById('lbl-hood').textContent = `${st.hoodHeightCm} cm`;
    document.getElementById('set-compact').checked = Boolean(st.compactHud);
    document.getElementById('set-reduced').checked = Boolean(st.reducedMotion);
    document.getElementById('set-fps').checked = Boolean(st.showFps);

    const mPct = Math.round(st.masterVol * 100);
    const ePct = Math.round(st.engineVol * 100);
    const wPct = Math.round(st.windVol * 100);
    const fPct = Math.round(st.fxVol * 100);
    document.getElementById('set-mvol').value = String(mPct);
    document.getElementById('lbl-mvol').textContent = `${mPct}%`;
    document.getElementById('set-evol').value = String(ePct);
    document.getElementById('lbl-evol').textContent = `${ePct}%`;
    document.getElementById('set-wvol').value = String(wPct);
    document.getElementById('lbl-wvol').textContent = `${wPct}%`;
    document.getElementById('set-fvol').value = String(fPct);
    document.getElementById('lbl-fvol').textContent = `${fPct}%`;

    document.getElementById('set-sens').value = String(Math.round(st.steerSensitivity * 100));
    document.getElementById('lbl-sens').textContent = `${st.steerSensitivity.toFixed(2)}×`;
    document.getElementById('set-lin').value = String(Math.round(st.steerLinearity * 100));
    document.getElementById('lbl-lin').textContent = `${st.steerLinearity.toFixed(2)}`;
  }

  // ==================== EVENT BINDING ====================

  bindEvents() {
    // Unlock audio cleanly on any first user interaction
    const unlockOnce = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    // Landing buttons
    document.getElementById('btn-solo-run').addEventListener('click', () => { this.audio.playUiClick(740); this.openModal('setup'); });
    document.getElementById('btn-rivals-open').addEventListener('click', () => { this.audio.playUiClick(740); this.openModal('rivals'); });
    document.getElementById('btn-open-dashboard').addEventListener('click', () => { this.audio.playUiClick(680); this.setUiMode('dashboard'); });
    document.getElementById('btn-open-leaderboard').addEventListener('click', () => { this.audio.playUiClick(680); this.openModal('leaderboard'); });
    document.getElementById('btn-landing-mute').addEventListener('click', () => this.toggleMute());
    document.getElementById('btn-landing-settings').addEventListener('click', () => { this.audio.playUiClick(680); this.openModal('settings'); });

    // Dashboard buttons
    document.getElementById('btn-dash-mute').addEventListener('click', () => this.toggleMute());
    document.getElementById('dash-master-vol').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      this.profile.settings.masterVol = v;
      saveProfile(this.profile);
      this.applyBodySettings();
      document.getElementById('dash-vol-pct').textContent = `${e.target.value}%`;
    });
    document.getElementById('btn-edit-driver').addEventListener('click', () => {
      const next = window.prompt('Enter Driver Display Name (max 16 chars):', this.profile.driverName);
      if (next && next.trim()) {
        this.profile.driverName = next.trim().slice(0, 16);
        saveProfile(this.profile);
        this.syncLandingAndDashboard();
        this.showToast(`Driver set to ${this.profile.driverName}`);
      }
    });
    document.getElementById('btn-open-garage').addEventListener('click', () => { this.audio.playUiClick(720); this.setUiMode('garage'); });
    document.getElementById('btn-dash-settings').addEventListener('click', () => { this.audio.playUiClick(680); this.openModal('settings'); });
    document.getElementById('btn-dash-solo').addEventListener('click', () => { this.audio.playUiClick(740); this.openModal('setup'); });
    document.getElementById('btn-dash-rivals').addEventListener('click', () => { this.audio.playUiClick(740); this.openModal('rivals'); });
    document.getElementById('btn-dash-leaderboard').addEventListener('click', () => { this.audio.playUiClick(680); this.openModal('leaderboard'); });
    document.getElementById('btn-back-landing').addEventListener('click', () => { this.audio.playUiClick(600); this.setUiMode('landing'); });

    // Setup / Rivals / Leaderboard / Settings close buttons
    document.getElementById('btn-setup-close').addEventListener('click', () => this.closeAllModals());
    document.getElementById('btn-start-driving').addEventListener('click', () => this.startDrivingRun({ rivals: false }));
    document.getElementById('btn-rivals-close').addEventListener('click', () => this.closeAllModals());
    document.getElementById('btn-lb-close').addEventListener('click', () => this.closeAllModals());
    document.getElementById('btn-settings-close').addEventListener('click', () => {
      if (this.uiMode === 'driving' && this.sim.state === 'paused') {
        this.openModal('pause');
      } else {
        this.closeAllModals();
      }
    });

    // Garage actions & interactive 3D drag orbit
    document.getElementById('btn-garage-back').addEventListener('click', () => { this.audio.playUiClick(620); this.setUiMode('dashboard'); });
    document.getElementById('btn-garage-action').addEventListener('click', () => {
      const vid = this.garageSelectedId;
      if (isVehicleOwned(this.profile, vid)) {
        this.profile.activeVehicleId = vid;
        saveProfile(this.profile);
        this.startDrivingRun({ rivals: false });
      } else {
        const res = buyVehicle(this.profile, vid);
        if (!res.ok) {
          this.showToast(res.reason);
          this.audio.playUiClick(260);
          return;
        }
        this.showToast(`Purchased ${VEHICLE_MAP[vid].name}!`);
        this.audio.playCut(4, true);
        this.renderGarageUi();
        this.syncLandingAndDashboard();
      }
    });

    const revBtn = document.getElementById('btn-rev-engine');
    const startRev = () => { this.audio.unlock(); this.garageRevHeld = true; };
    const stopRev = () => {
      if (this.garageRevHeld && this.garageRevLevel > 0.45) {
        const custom = this.getGarageEffectiveCustom(this.garageSelectedId);
        if (custom.popsBangs) {
          this.garageFlameTimer = 0.34;
          this.audio.playPop(1.0);
        }
        this.audio.playBov(0.8);
      }
      this.garageRevHeld = false;
    };
    revBtn.addEventListener('pointerdown', startRev);
    window.addEventListener('pointerup', stopRev);
    revBtn.addEventListener('pointerleave', stopRev);

    const orbitZone = document.getElementById('garage-orbit-zone');
    let dragging = false, lastX = 0, lastY = 0;
    orbitZone.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      this.renderer.garageAutoSpin = false;
      orbitZone.setPointerCapture(e.pointerId);
    });
    orbitZone.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      this.renderer.garageYaw -= (e.clientX - lastX) * 0.008;
      this.renderer.garagePitch = Math.max(0.10, Math.min(0.65, this.renderer.garagePitch + (e.clientY - lastY) * 0.005));
      lastX = e.clientX;
      lastY = e.clientY;
    });
    orbitZone.addEventListener('pointerup', () => { dragging = false; });

    // HUD buttons
    this.el.btnHudCam.addEventListener('click', () => this.cycleCamera());
    this.el.btnHudMute.addEventListener('click', () => this.toggleMute());
    document.getElementById('btn-hud-pause').addEventListener('click', () => this.togglePause());

    // Pause buttons
    document.getElementById('btn-pause-continue').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.startDrivingRun({ rivals: this.rivalsModeActive }));
    document.getElementById('btn-pause-menu').addEventListener('click', () => this.setUiMode('dashboard'));
    document.getElementById('btn-pause-settings').addEventListener('click', () => this.openModal('settings'));

    // Game Over buttons
    document.getElementById('btn-go-retry').addEventListener('click', () => this.startDrivingRun({ rivals: this.rivalsModeActive }));
    document.getElementById('btn-go-garage').addEventListener('click', () => this.setUiMode('garage'));
    document.getElementById('btn-go-lb').addEventListener('click', () => { this.setUiMode('dashboard'); this.openModal('leaderboard'); });
    document.getElementById('btn-go-menu').addEventListener('click', () => this.setUiMode('dashboard'));

    // Settings bindings
    const bindSet = (id, fn) => {
      document.getElementById(id).addEventListener('input', (e) => {
        fn(e.target);
        saveProfile(this.profile);
        this.applyBodySettings();
        this.syncSettingsModal();
        this.syncLandingAndDashboard();
      });
    };
    bindSet('set-units', (t) => { this.profile.settings.units = t.value; });
    bindSet('set-quality', (t) => { this.profile.settings.quality = t.value; });
    bindSet('set-fov', (t) => { this.profile.settings.baseFov = Number(t.value); });
    bindSet('set-sos', (t) => { this.profile.settings.senseOfSpeed = t.value; });
    bindSet('set-hood', (t) => { this.profile.settings.hoodHeightCm = Number(t.value); });
    bindSet('set-compact', (t) => { this.profile.settings.compactHud = t.checked; });
    bindSet('set-reduced', (t) => { this.profile.settings.reducedMotion = t.checked; });
    bindSet('set-fps', (t) => { this.profile.settings.showFps = t.checked; });
    bindSet('set-mvol', (t) => { this.profile.settings.masterVol = Number(t.value) / 100; });
    bindSet('set-evol', (t) => { this.profile.settings.engineVol = Number(t.value) / 100; });
    bindSet('set-wvol', (t) => { this.profile.settings.windVol = Number(t.value) / 100; });
    bindSet('set-fvol', (t) => { this.profile.settings.fxVol = Number(t.value) / 100; });
    bindSet('set-sens', (t) => { this.profile.settings.steerSensitivity = Number(t.value) / 100; });
    bindSet('set-lin', (t) => { this.profile.settings.steerLinearity = Number(t.value) / 100; });

    document.getElementById('btn-reset-save').addEventListener('click', (e) => {
      if (!this.resetConfirmArmed) {
        this.resetConfirmArmed = true;
        e.target.textContent = 'Click Again to Confirm';
        setTimeout(() => {
          this.resetConfirmArmed = false;
          e.target.textContent = 'Reset Local Progress';
        }, 3500);
        return;
      }
      this.resetConfirmArmed = false;
      e.target.textContent = 'Reset Local Progress';
      this.profile = createInitialProfile();
      saveProfile(this.profile);
      this.applyBodySettings();
      this.syncAllUi();
      this.showToast('Local progress reset to $25,000');
    });

    // Touch pads
    const bindTouch = (id, key) => {
      const btn = document.getElementById(id);
      const down = (e) => { e.preventDefault(); this.audio.unlock(); this.touch[key] = true; btn.classList.add('pressed'); };
      const up = (e) => { e.preventDefault(); this.touch[key] = false; btn.classList.remove('pressed'); };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
    };
    bindTouch('touch-left', 'left');
    bindTouch('touch-right', 'right');
    bindTouch('touch-gas', 'gas');
    bindTouch('touch-brake', 'brake');

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      this.keys.add(code);

      if (this.uiMode === 'garage' && code === 'Space') {
        e.preventDefault();
        startRev();
        return;
      }

      if (this.uiMode === 'driving') {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
          e.preventDefault();
        }
        if (code === 'KeyC') {
          this.cycleCamera();
        } else if (code === 'KeyM') {
          this.toggleMute();
        } else if (code === 'Escape' || code === 'KeyP') {
          if (this.activeModal === 'settings') this.openModal('pause');
          else this.togglePause();
        } else if (code === 'KeyR' || (code === 'Space' && this.sim.state === 'crashed')) {
          this.startDrivingRun({ rivals: this.rivalsModeActive });
        }
      } else if (code === 'Escape' && this.activeModal) {
        this.closeAllModals();
      } else if (code === 'KeyM') {
        this.toggleMute();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (this.uiMode === 'garage' && e.code === 'Space') {
        stopRev();
      }
    });
  }

  readDrivingInput() {
    const k = this.keys;
    let steerAxis = 0;
    // Optional Gamepad support!
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gpGas = false, gpBrake = false;
    for (const pad of pads) {
      if (!pad) continue;
      if (Math.abs(pad.axes[0] || 0) > 0.06) steerAxis = pad.axes[0];
      if ((pad.buttons[7]?.value || 0) > 0.2 || pad.buttons[0]?.pressed) gpGas = true;
      if ((pad.buttons[6]?.value || 0) > 0.2 || pad.buttons[1]?.pressed) gpBrake = true;
      break;
    }

    return {
      throttle: k.has('KeyW') || k.has('ArrowUp') || this.touch.gas || gpGas,
      brake: k.has('KeyS') || k.has('ArrowDown') || k.has('Space') || this.touch.brake || gpBrake,
      left: k.has('KeyA') || k.has('ArrowLeft') || this.touch.left,
      right: k.has('KeyD') || k.has('ArrowRight') || this.touch.right,
      steerAxis,
    };
  }

  updateHud() {
    const s = this.sim;
    const p = s.player;
    const u = this.profile.settings.units;

    this.el.hudScore.textContent = Math.floor(s.score).toLocaleString('en-US');
    this.el.hudMult.textContent = `×${s.multiplier}`;
    this.el.hudComboBar.style.width = `${Math.min(100, (s.comboTimer / 4.6) * 100)}%`;
    this.el.hudTime.textContent = formatTime(s.elapsedTime);
    this.el.hudDist.textContent = `${(s.distanceM / 1000).toFixed(2)} KM`;
    this.el.hudCash.textContent = formatCash(s.getCashEarned());
    this.el.hudOncoming.classList.toggle('hidden', !s.inOncoming);

    // Callout feed
    const calloutKey = s.callouts.map((c) => c.id).join(',');
    if (calloutKey !== this._lastCalloutKey) {
      this._lastCalloutKey = calloutKey;
      this.el.hudCallouts.innerHTML = s.callouts.map((c) =>
        `<div class="callout-row ${c.kind}">${this.escapeHtml(c.text)}</div>`
      ).join('');
    }

    // Speedometer & Tachometer
    const speedKmh = p.speedMs * 3.6;
    this.el.hudSpeed.textContent = String(formatSpeed(speedKmh, u));
    this.el.hudSpeedUnit.textContent = speedUnitLabel(u);

    const rpmNorm = Math.max(0, Math.min(1, p.rpm / s.stats.redlineRpm));
    const litCount = Math.round(rpmNorm * 8);
    this.el.rpmSegs.forEach((seg, idx) => {
      seg.className = 'rpm-seg';
      if (idx < litCount) {
        if (idx < 4) seg.classList.add('lit-cyan');
        else if (idx < 6) seg.classList.add('lit-amber');
        else seg.classList.add('lit-red');
      }
    });
    this.el.rpmArcFill.style.strokeDashoffset = String(Math.round(220 * (1 - rpmNorm)));

    const shiftRed = p.shiftFlash;
    this.el.tachoCard.classList.toggle('redline', shiftRed);
    this.el.hudGearBox.classList.toggle('shift', shiftRed);
    this.el.hudGearLabel.textContent = shiftRed ? 'SHIFT' : 'GEAR';
    this.el.hudGear.textContent = String(p.gear);
  }

  handleSimEvents() {
    for (const ev of this.sim.drainEvents()) {
      if (ev.type === 'cut') this.audio.playCut(ev.multiplier, false);
      else if (ev.type === 'split') this.audio.playCut(ev.multiplier, true);
      else if (ev.type === 'whoosh') this.audio.playWhoosh(ev.intensity, ev.oncoming);
      else if (ev.type === 'pop') this.audio.playPop(ev.intensity);
      else if (ev.type === 'bov') this.audio.playBov(ev.intensity);
      else if (ev.type === 'scrape') this.audio.playScrape();
      else if (ev.type === 'crash') {
        this.audio.playCrash();
        this.openModal('gameover');
      }
    }
  }

  // ==================== MAIN ANIMATION LOOP ====================

  loop(now) {
    const rawDt = Math.min(0.08, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.elapsed += rawDt;

    this.fpsFrames++;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.fpsValue = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
      if (this.profile.settings.showFps) {
        this.el.hudFps.textContent = `${this.fpsValue} FPS`;
      }
    }

    if (this.uiMode === 'garage') {
      // Garage turntable & live engine revving
      const targetRev = this.garageRevHeld ? 1.0 : 0.0;
      this.garageRevLevel += (targetRev - this.garageRevLevel) * Math.min(1, rawDt * (this.garageRevHeld ? 9 : 4.5));
      if (this.garageFlameTimer > 0) this.garageFlameTimer = Math.max(0, this.garageFlameTimer - rawDt);

      const v = VEHICLE_MAP[this.garageSelectedId] || VEHICLES[0];
      const custom = this.getGarageEffectiveCustom(v.id);
      this.renderer.renderGarage(
        v.id,
        custom,
        this.profile.settings,
        this.elapsed,
        rawDt,
        this.garageRevLevel,
        this.garageFlameTimer > 0
      );
      this.audio.updateContinuous({
        active: this.garageRevLevel > 0.04,
        rpm: 1400 + this.garageRevLevel * (v.redlineRpm - 1400),
        redlineRpm: v.redlineRpm,
        speedKmh: 0,
        throttle: this.garageRevHeld,
        engineType: v.engineType,
        exhaust: custom.exhaust,
        rain: false,
      });
    } else {
      // Fixed 60Hz physics step for driving OR live autopilot backdrop
      const input = this.uiMode === 'driving' ? this.readDrivingInput() : {};
      const fixedStep = 1 / 60;
      this.accumulator += rawDt;
      let steps = 0;
      while (this.accumulator >= fixedStep && steps < 4) {
        this.sim.step(fixedStep, input, this.profile.settings);
        this.accumulator -= fixedStep;
        steps++;
      }

      if (this.uiMode === 'driving') {
        this.handleSimEvents();
        this.updateHud();
        this.audio.updateContinuous({
          active: this.sim.state === 'running',
          rpm: this.sim.player.rpm,
          redlineRpm: this.sim.stats.redlineRpm,
          speedKmh: this.sim.player.speedMs * 3.6,
          throttle: this.sim.player.throttling,
          engineType: this.sim.stats.engineType,
          exhaust: this.sim.custom.exhaust,
          rain: this.sim.weatherId === 'rain',
        });
      } else {
        this.sim.drainEvents();
        this.audio.updateContinuous({ active: false });
      }

      const camMode = this.uiMode === 'driving' ? CAMERA_MODES[this.cameraIdx] : 'chase';
      this.renderer.renderDriving(this.sim, camMode, this.profile.settings, this.elapsed, rawDt);
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

new CuttingUpApp();
