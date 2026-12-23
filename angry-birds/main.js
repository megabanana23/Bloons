// Main Angry Birds Application Controller — Wires Simulation, Renderer, Audio, Input & UI

import {
  AngryBirdsSimulation,
  SLING_X,
  SLING_Y,
  MAX_PULL,
  MIN_PULL,
} from './simulation.js';
import { LEVELS, WORLDS } from './levels.js';
import { BIRD_TYPES } from './birds.js';
import { AngryBirdsRenderer } from './renderer.js';
import { AngryBirdsAudio } from './audio.js';

const STORAGE_KEY = 'pixel-arcade-angry-birds-v1';

class AngryBirdsApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new AngryBirdsRenderer(this.canvas);
    this.audio = new AngryBirdsAudio();
    this.sim = new AngryBirdsSimulation(1);

    this.screen = 'menu'; // 'menu' | 'game'
    this.progress = this.loadProgress();
    this.resultShown = false;

    // Pointer drag state
    this.activePointerId = null;
    this.dragMode = null; // 'sling' | 'pan'
    this.lastPointerX = 0;

    // Keyboard aim state (angle in radians above horizontal, power 0..1)
    this.kbAngle = 0.62; // ~35 deg
    this.kbPower = 0.72;
    this.kbAimActive = false;
    this.keysHeld = new Set();

    this.lastFrameTime = performance.now();
    this.accumulator = 0;

    this.bindDOM();
    this.bindInput();
    this.syncMuteButtons();
    this.renderMenu();

    window.addEventListener('resize', () => this.renderer.resize());
    requestAnimationFrame((t) => this.loop(t));
  }

  loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  }

  saveProgress(levelId, stars, score) {
    const prev = this.progress[levelId] || { stars: 0, best: 0 };
    const isNewBest = score > (prev.best || 0);
    this.progress[levelId] = {
      stars: Math.max(prev.stars || 0, stars),
      best: Math.max(prev.best || 0, score),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch {}
    return isNewBest;
  }

  getTotalStars() {
    let total = 0;
    for (const lv of LEVELS) {
      total += this.progress[lv.id]?.stars || 0;
    }
    return total;
  }

  getNextPlayableLevelId() {
    for (const lv of LEVELS) {
      if (!(this.progress[lv.id]?.stars > 0)) return lv.id;
    }
    return 1;
  }

  bindDOM() {
    this.elMenuScreen = document.getElementById('menu-screen');
    this.elGameScreen = document.getElementById('game-screen');
    this.elWorldsContainer = document.getElementById('worlds-container');
    this.elTotalStars = document.getElementById('total-stars');
    this.elQuickPlay = document.getElementById('btn-quick-play');

    this.elMenuMute = document.getElementById('btn-menu-mute');
    this.elMenuMuteLabel = document.getElementById('menu-mute-label');
    this.elGameMute = document.getElementById('btn-mute');

    this.elHudLevelName = document.getElementById('hud-level-name');
    this.elHudBirdPill = document.getElementById('hud-bird-pill');
    this.elHudBirdDot = document.getElementById('hud-bird-dot');
    this.elHudBirdText = document.getElementById('hud-bird-text');
    this.elHudPigs = document.getElementById('hud-pigs');
    this.elHudScore = document.getElementById('hud-score');
    this.elHudStarsMini = document.getElementById('hud-stars-mini');
    this.elHudHint = document.getElementById('hud-hint');

    this.elBtnOverview = document.getElementById('btn-overview');
    this.elBtnAbility = document.getElementById('btn-ability');
    this.elBtnNextBird = document.getElementById('btn-next-bird');

    this.elResultModal = document.getElementById('result-modal');
    this.elResultBadge = document.getElementById('result-badge');
    this.elResultTitle = document.getElementById('result-title');
    this.elResultStars = document.getElementById('result-stars');
    this.elResultScore = document.getElementById('result-score');
    this.elResultBest = document.getElementById('result-best');
    this.elResultBonus = document.getElementById('result-bonus');
    this.elResultMessage = document.getElementById('result-message');
    this.elBtnResNext = document.getElementById('btn-res-next');

    this.elControlsModal = document.getElementById('controls-modal');

    this.elQuickPlay.addEventListener('click', () => {
      this.audio.unlock();
      this.startLevel(this.getNextPlayableLevelId());
    });

    this.elMenuMute.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.toggleMute();
      this.syncMuteButtons();
    });

    this.elGameMute.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.toggleMute();
      this.syncMuteButtons();
    });

    document.getElementById('btn-menu-help').addEventListener('click', () => this.openControls());
    document.getElementById('btn-help').addEventListener('click', () => this.openControls());
    document.getElementById('btn-close-help').addEventListener('click', () => this.closeControls());
    this.elControlsModal.addEventListener('click', (e) => {
      if (e.target === this.elControlsModal) this.closeControls();
    });

    document.getElementById('btn-levels').addEventListener('click', () => this.showMenu());
    document.getElementById('btn-restart').addEventListener('click', () => this.restartLevel());
    this.elBtnOverview.addEventListener('click', () => {
      const active = this.renderer.toggleOverview();
      this.elBtnOverview.classList.toggle('active', active);
    });

    this.elBtnAbility.addEventListener('click', () => {
      this.audio.unlock();
      this.sim.activateAbility();
    });

    this.elBtnNextBird.addEventListener('click', () => {
      this.audio.unlock();
      this.sim.skipTurn();
    });

    document.getElementById('btn-res-levels').addEventListener('click', () => this.showMenu());
    document.getElementById('btn-res-replay').addEventListener('click', () => this.restartLevel());
    this.elBtnResNext.addEventListener('click', () => {
      const nextId = this.sim.level.id + 1;
      if (nextId <= LEVELS.length) this.startLevel(nextId);
      else this.showMenu();
    });
  }

  syncMuteButtons() {
    const muted = this.audio.muted;
    this.elMenuMute.setAttribute('aria-pressed', String(!muted));
    this.elMenuMuteLabel.textContent = muted ? 'Sound Off' : 'Sound On';
    this.elMenuMute.firstChild.textContent = muted ? '🔇 ' : '🔊 ';
    this.elGameMute.textContent = muted ? '🔇' : '🔊';
  }

  openControls() {
    this.elControlsModal.classList.remove('hidden');
  }

  closeControls() {
    this.elControlsModal.classList.add('hidden');
  }

  renderMenu() {
    const totalStars = this.getTotalStars();
    const maxStars = LEVELS.length * 3;
    this.elTotalStars.textContent = `${totalStars} / ${maxStars}`;

    const nextId = this.getNextPlayableLevelId();
    const nextLv = LEVELS.find((l) => l.id === nextId) || LEVELS[0];
    this.elQuickPlay.textContent = `PLAY LV ${nextLv.id}: ${nextLv.name.toUpperCase()} ▶`;

    this.elWorldsContainer.innerHTML = '';

    for (const world of WORLDS) {
      const section = document.createElement('section');
      section.className = 'world-card';

      const worldLevels = world.levels.map((id) => LEVELS.find((l) => l.id === id));
      const worldStars = worldLevels.reduce((sum, l) => sum + (this.progress[l.id]?.stars || 0), 0);

      section.innerHTML = `
        <div class="world-head">
          <div class="world-title-group">
            <span class="world-dot" style="background:${world.accent}"></span>
            <h2 class="world-name">${world.name}</h2>
            <span class="world-sub">${world.subtitle}</span>
          </div>
          <span class="world-stars">★ ${worldStars} / ${worldLevels.length * 3}</span>
        </div>
      `;

      const grid = document.createElement('div');
      grid.className = 'level-grid';

      for (const lv of worldLevels) {
        const prog = this.progress[lv.id] || { stars: 0, best: 0 };
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'level-tile';
        if (prog.stars > 0) btn.classList.add('cleared');
        if (lv.id === nextId) btn.classList.add('next-up');

        const starsHtml = [1, 2, 3]
          .map((s) => `<span class="${prog.stars >= s ? 'lit' : ''}">★</span>`)
          .join('');
        const birdsHtml = lv.birds
          .map((b) => `<span class="mini-bird bird-${b}" title="${BIRD_TYPES[b].name}"></span>`)
          .join('');

        btn.innerHTML = `
          <div class="tile-top">
            <span class="tile-num">${lv.id}</span>
            <span class="tile-stars">${starsHtml}</span>
          </div>
          <div class="tile-name">${lv.name}</div>
          <div class="tile-meta">
            <div class="tile-birds">${birdsHtml}</div>
            <span class="tile-best">${prog.best ? prog.best.toLocaleString() : 'Play'}</span>
          </div>
        `;
        btn.addEventListener('click', () => {
          this.audio.unlock();
          this.startLevel(lv.id);
        });
        grid.appendChild(btn);
      }

      section.appendChild(grid);
      this.elWorldsContainer.appendChild(section);
    }
  }

  showMenu() {
    this.screen = 'menu';
    this.resultShown = false;
    this.elResultModal.classList.add('hidden');
    this.elGameScreen.classList.remove('screen-active');
    this.elMenuScreen.classList.add('screen-active');
    this.renderMenu();
  }

  startLevel(levelId) {
    this.screen = 'game';
    this.resultShown = false;
    this.kbAimActive = false;
    this.dragMode = null;
    this.activePointerId = null;

    this.elMenuScreen.classList.remove('screen-active');
    this.elGameScreen.classList.add('screen-active');
    this.elResultModal.classList.add('hidden');
    this.elBtnOverview.classList.remove('active');

    this.sim.loadLevel(levelId);
    this.renderer.resize();
    this.renderer.startLevelIntro();
    this.elHudHint.textContent = this.sim.level.hint;
    this.updateHUD();
  }

  restartLevel() {
    this.audio.unlock();
    this.startLevel(this.sim.level.id);
  }

  bindInput() {
    const getCanvasPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'game' || this.resultShown) return;
      this.audio.unlock();
      this.renderer.introTimer = 0;

      const { x, y } = getCanvasPos(e);
      const worldPt = this.renderer.screenToWorld(x, y);

      // If bird is flying, tap anywhere to activate its mid-air power!
      if (this.sim.state === 'flying' || this.sim.state === 'settling') {
        const triggered = this.sim.activateAbility();
        if (triggered) return;
      }

      // Check if grabbing near slingshot while aiming
      const distToSling = Math.hypot(
        worldPt.x - (SLING_X + this.sim.pullX),
        worldPt.y - (SLING_Y + this.sim.pullY)
      );
      const distToAnchor = Math.hypot(worldPt.x - SLING_X, worldPt.y - SLING_Y);

      if (
        this.sim.state === 'aiming' &&
        this.sim.currentBirdType &&
        (distToSling <= 84 || distToAnchor <= 84)
      ) {
        this.activePointerId = e.pointerId;
        this.dragMode = 'sling';
        this.kbAimActive = false;
        this.canvas.setPointerCapture(e.pointerId);
        this.canvas.classList.add('grabbing');
        this.sim.setPull(worldPt.x - SLING_X, worldPt.y - SLING_Y);
        return;
      }

      // Otherwise pan camera horizontally to inspect the fortress
      this.activePointerId = e.pointerId;
      this.dragMode = 'pan';
      this.lastPointerX = x;
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.classList.add('grabbing');
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activePointerId || !this.dragMode) return;
      const { x, y } = getCanvasPos(e);

      if (this.dragMode === 'sling') {
        const worldPt = this.renderer.screenToWorld(x, y);
        const dx = worldPt.x - SLING_X;
        const dy = worldPt.y - SLING_Y;
        const prevDist = Math.hypot(this.sim.pullX, this.sim.pullY);
        this.sim.setPull(dx, dy);
        const nextDist = Math.hypot(this.sim.pullX, this.sim.pullY);
        if (Math.abs(nextDist - prevDist) > 10 && nextDist > MIN_PULL) {
          this.audio.playStretch(nextDist / MAX_PULL);
        }
      } else if (this.dragMode === 'pan') {
        this.renderer.panByScreenDelta(x - this.lastPointerX);
        this.lastPointerX = x;
      }
    });

    const releasePointer = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      if (this.dragMode === 'sling') {
        this.sim.launch();
      }
      this.activePointerId = null;
      this.dragMode = null;
      this.canvas.classList.remove('grabbing');
    };

    this.canvas.addEventListener('pointerup', releasePointer);
    this.canvas.addEventListener('pointercancel', releasePointer);

    // Mouse wheel zooms in/out
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.screen !== 'game') return;
        e.preventDefault();
        this.renderer.zoomByFactor(e.deltaY > 0 ? 0.92 : 1.09);
      },
      { passive: false }
    );

    // Full Keyboard Controls
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (!this.elControlsModal.classList.contains('hidden')) {
        if (e.key === 'Escape' || e.key === '?' || e.key === 'Enter') {
          e.preventDefault();
          this.closeControls();
        }
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        this.openControls();
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        this.audio.unlock();
        this.audio.toggleMute();
        this.syncMuteButtons();
        return;
      }

      if (this.screen !== 'game') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        this.showMenu();
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        this.restartLevel();
        return;
      }

      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        const active = this.renderer.toggleOverview();
        this.elBtnOverview.classList.toggle('active', active);
        return;
      }

      if (this.resultShown) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (this.sim.state === 'won' && this.sim.level.id < LEVELS.length) {
            this.startLevel(this.sim.level.id + 1);
          } else {
            this.restartLevel();
          }
        }
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D', 'Shift'].includes(e.key)) {
        this.keysHeld.add(e.key);
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D'].includes(e.key)) {
          e.preventDefault();
          this.renderer.introTimer = 0;
          if (this.sim.state === 'aiming' && this.sim.currentBirdType) {
            this.kbAimActive = true;
            this.applyKeyboardPull();
          }
        }
        return;
      }

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.audio.unlock();
        this.renderer.introTimer = 0;

        if (this.sim.state === 'aiming' && this.sim.currentBirdType) {
          if (!this.kbAimActive && Math.hypot(this.sim.pullX, this.sim.pullY) < MIN_PULL) {
            this.kbAimActive = true;
            this.applyKeyboardPull();
          } else {
            this.kbAimActive = false;
            this.sim.launch();
          }
        } else if (this.sim.state === 'flying' || this.sim.state === 'settling') {
          if (!this.sim.activateAbility()) {
            this.sim.skipTurn();
          }
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysHeld.delete(e.key);
    });
  }

  applyKeyboardPull() {
    const pull = this.kbPower * MAX_PULL;
    const dx = -Math.cos(this.kbAngle) * pull;
    const dy = Math.sin(this.kbAngle) * pull;
    this.sim.setPull(dx, dy);
  }

  updateKeyboardAim(dt) {
    if (this.screen !== 'game' || this.sim.state !== 'aiming' || !this.sim.currentBirdType) return;
    const fine = this.keysHeld.has('Shift') ? 0.35 : 1;
    let changed = false;

    if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('w') || this.keysHeld.has('W')) {
      this.kbAngle = Math.min(1.32, this.kbAngle + 1.05 * fine * dt);
      changed = true;
    }
    if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('s') || this.keysHeld.has('S')) {
      this.kbAngle = Math.max(-0.22, this.kbAngle - 1.05 * fine * dt);
      changed = true;
    }
    if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('a') || this.keysHeld.has('A')) {
      this.kbPower = Math.min(1, this.kbPower + 0.72 * fine * dt);
      changed = true;
    }
    if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('d') || this.keysHeld.has('D')) {
      this.kbPower = Math.max(0.22, this.kbPower - 0.72 * fine * dt);
      changed = true;
    }

    if (changed) {
      this.kbAimActive = true;
      this.applyKeyboardPull();
    }
  }

  updateHUD() {
    const lv = this.sim.level;
    this.elHudLevelName.textContent = `Lv ${lv.id} • ${lv.name}`;
    this.elHudPigs.textContent = String(this.sim.getRemainingPigs());
    this.elHudScore.textContent = this.sim.score.toLocaleString();

    // Update live 3-star indicators
    const [s1, s2, s3] = lv.starScores;
    const starEls = this.elHudStarsMini.children;
    starEls[0].classList.toggle('lit', this.sim.score >= s1);
    starEls[1].classList.toggle('lit', this.sim.score >= s2);
    starEls[2].classList.toggle('lit', this.sim.score >= s3);

    // Active bird info pill
    const activeType =
      this.sim.currentBirdType ||
      this.sim.activeBirds[0]?.birdType ||
      this.sim.birdQueue[0] ||
      null;

    if (activeType) {
      const def = BIRD_TYPES[activeType];
      this.elHudBirdPill.classList.remove('hidden');
      this.elHudBirdDot.className = `bird-dot bird-${activeType}`;
      this.elHudBirdText.textContent = `${def.name} • ${def.title}`;
    } else {
      this.elHudBirdPill.classList.add('hidden');
    }

    // Dynamic bottom-right ability / skip buttons
    const canAbility =
      (this.sim.state === 'flying' || this.sim.state === 'settling') &&
      this.sim.activeBirds.some(
        (b) => !b.dead && !b.abilityUsed && (!b.hasCollided || BIRD_TYPES[b.birdType].canTriggerAfterImpact)
      );
    this.elBtnAbility.classList.toggle('hidden', !canAbility);

    const canSkip =
      (this.sim.state === 'flying' || this.sim.state === 'settling') &&
      !canAbility &&
      this.sim.flightTimer > 1.3;
    this.elBtnNextBird.classList.toggle('hidden', !canSkip);
  }

  showResultModal(won) {
    this.resultShown = true;
    const lv = this.sim.level;
    const prevBest = this.progress[lv.id]?.best || 0;
    const isNewBest = won ? this.saveProgress(lv.id, this.sim.stars, this.sim.score) : false;
    const bestScore = Math.max(prevBest, won ? this.sim.score : 0);

    this.elResultBadge.textContent = won ? (isNewBest ? 'NEW HIGH SCORE!' : 'LEVEL CLEARED!') : 'PIGS SURVIVED!';
    this.elResultBadge.classList.toggle('lost', !won);
    this.elResultTitle.textContent = `Level ${lv.id}: ${lv.name}`;

    const stars = won ? this.sim.stars : 0;
    const starSpans = this.elResultStars.children;
    for (let i = 0; i < 3; i++) {
      starSpans[i].classList.toggle('lit', i < stars);
    }

    this.elResultScore.textContent = this.sim.score.toLocaleString();
    this.elResultBest.textContent = bestScore.toLocaleString();
    this.elResultBonus.textContent = `+${this.sim.bonusAwarded.toLocaleString()}`;

    if (won) {
      if (lv.id === LEVELS.length) {
        this.elResultMessage.textContent = 'Royal victory! You dethroned King Pig and conquered all 12 levels!';
      } else if (stars === 3) {
        this.elResultMessage.textContent = 'Flawless 3-star demolition! Ready for the next fortress?';
      } else {
        const nextThresh = stars === 1 ? lv.starScores[1] : lv.starScores[2];
        this.elResultMessage.textContent = `Great shot! Score ${nextThresh.toLocaleString()} for ${stars + 1} stars.`;
      }
      this.elBtnResNext.classList.remove('hidden');
      this.elBtnResNext.textContent = lv.id < LEVELS.length ? 'Next Level ▶' : 'All Worlds ★';
    } else {
      this.elResultMessage.textContent = `${this.sim.getRemainingPigs()} pig${this.sim.getRemainingPigs() === 1 ? '' : 's'} left standing — tweak your arc and strike again!`;
      this.elBtnResNext.classList.add('hidden');
    }

    this.elResultModal.classList.remove('hidden');
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.screen === 'game') {
      this.updateKeyboardAim(dt);

      // Fixed 60 Hz simulation step
      this.accumulator += dt;
      const fixedStep = 1 / 60;
      let steps = 0;
      while (this.accumulator >= fixedStep && steps < 4) {
        this.sim.step(fixedStep);
        this.accumulator -= fixedStep;
        steps++;
      }

      const events = this.sim.drainEvents();
      for (const evt of events) {
        this.audio.playEvent(evt);
        if (evt.type === 'victory' && !this.resultShown) {
          this.showResultModal(true);
        } else if (evt.type === 'defeat' && !this.resultShown) {
          this.showResultModal(false);
        }
      }

      this.renderer.render(this.sim, dt);
      this.updateHUD();
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}

new AngryBirdsApp();
