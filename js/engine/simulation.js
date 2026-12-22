// Headless Authoritative Bloons Tower Defense Simulation Engine
// Runs identically in Browser and Node.js tests; supports Solo and 2-4 Player Co-op.

import {
  BLOON_TYPES,
  BLOON_ORDER,
  canDamageBloon,
  getBloonIndex,
  getBloonByIndex,
  getRegrowParent,
} from '../config/bloons.js?v=1.4';
import {
  TOWER_DEFS,
  TARGET_MODES,
  computeTowerStats,
} from '../config/towers.js?v=1.4';
import {
  MAPS,
  DIFFICULTIES,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  TRACK_HALF_WIDTH,
  getCoopZone,
  getTeamScaling,
} from '../config/maps.js?v=1.4';
import { getRoundSpawns, getRoundBonusCash } from '../config/rounds.js?v=1.4';
import { TrackPath, distanceToPolyline } from './path.js?v=1.4';

export const PLAYER_COLORS = ['#ff595e', '#1982c4', '#2ec4b6', '#ffca3a'];

export class GameSimulation {
  constructor(options = {}) {
    this.mapId = options.mapId || 'meadow';
    this.difficultyId = options.difficultyId || 'medium';
    this.splitZones = Boolean(options.splitZones);
    this.sharedCash = Boolean(options.sharedCash);
    this.isClientReplica = Boolean(options.isClientReplica);

    this.map = MAPS[this.mapId] || MAPS.meadow;
    this.difficulty = DIFFICULTIES[this.difficultyId] || DIFFICULTIES.medium;
    this.paths = this.map.paths.map((wp) => new TrackPath(wp));
    this.riverPoints = this.map.riverStrip || null;

    this.nextEntityId = 1;
    this.tick = 0;
    this.elapsedTime = 0;

    // Players
    const initialPlayers = options.players && options.players.length > 0
      ? options.players
      : [{ id: 'p1', name: 'Player 1', color: PLAYER_COLORS[0] }];

    const startCash = this.sharedCash
      ? this.getSharedStartCash(initialPlayers.length)
      : this.getCoopStartCash(initialPlayers.length);
    this.teamCash = startCash;
    this.players = initialPlayers.map((p, idx) => ({
      id: p.id,
      name: p.name || `Player ${idx + 1}`,
      color: p.color || PLAYER_COLORS[idx % PLAYER_COLORS.length],
      cash: startCash,
      pops: 0,
      connected: p.connected !== false,
      cursorX: WORLD_WIDTH * 0.5,
      cursorY: WORLD_HEIGHT * 0.5,
      placingType: null,
    }));

    this.teamScale = getTeamScaling(this.players.length);

    // Core match state (team matches scale lives down slightly as squad size grows)
    const scaledLives = this.teamScale.teamSize <= 1
      ? this.difficulty.startLives
      : Math.max(20, Math.round((this.difficulty.startLives * this.teamScale.livesMult) / 5) * 5);
    this.lives = scaledLives;
    this.maxLives = scaledLives;
    this.round = 0;
    this.winRound = this.difficulty.winRound;
    this.freeplay = false;
    this.waveActive = false;
    this.autoStart = false;
    this.autoStartTimer = 0;
    this.speed = 1; // 1, 2, or 3
    this.paused = false;
    this.status = 'playing'; // 'playing' | 'victory' | 'gameover'

    // Entities
    this.towers = [];
    this.bloons = [];
    this.projectiles = [];
    this.pickups = []; // Banana farm drops

    // Wave spawn queue
    this.spawnQueue = [];
    this.waveTime = 0;
    this.totalWaveSpawns = 0;
    this.spawnedInWave = 0;

    // Transient VFX & SFX event queue (consumed by renderer/audio and broadcast to clients)
    this.events = [];
    this.networkEvents = [];
    this.visualEffects = [];
  }

  getCoopStartCash(playerCount) {
    const base = this.difficulty.startCash;
    if (playerCount <= 1) return base;
    // Slight per-player balancing for co-op while ensuring everyone can buy towers right away
    return Math.round(base * (0.65 + 0.35 / playerCount));
  }

  getSharedStartCash(playerCount) {
    const base = this.difficulty.startCash;
    if (playerCount <= 1) return base;
    return Math.round((base * (1 + 0.25 * (playerCount - 1))) / 5) * 5;
  }

  getPlayerCash(playerId) {
    if (this.sharedCash) return this.teamCash;
    const player = this.getPlayer(playerId);
    if (!player) return 0;
    return player.cash;
  }

  addPlayerCash(playerId, delta) {
    if (this.sharedCash) {
      this.teamCash = Math.max(0, this.teamCash + delta);
      for (const p of this.players) {
        p.cash = this.teamCash;
      }
      return;
    }
    const player = this.getPlayer(playerId);
    if (player) {
      player.cash = Math.max(0, player.cash + delta);
    }
  }

  getPlayer(playerId) {
    return this.players.find((p) => p.id === playerId) || null;
  }

  getPlayerIndex(playerId) {
    return this.players.findIndex((p) => p.id === playerId);
  }

  refreshTeamScaling() {
    this.teamScale = getTeamScaling(this.players.length);
  }

  getScaledBloonHp(def) {
    if (!def || def.hp <= 1) return def?.hp || 1;
    return Math.max(def.hp, Math.round(def.hp * this.teamScale.hpMult));
  }

  getTowerCost(typeId) {
    const def = TOWER_DEFS[typeId];
    if (!def) return 999999;
    return Math.round((def.cost * this.difficulty.costMult * this.teamScale.costMult) / 5) * 5;
  }

  getUpgradeCost(typeId, pathKey, nextTierIndex) {
    const def = TOWER_DEFS[typeId];
    if (!def) return 999999;
    const upg = def.upgrades[pathKey]?.[nextTierIndex];
    if (!upg) return 999999;
    return Math.round((upg.cost * this.difficulty.costMult * this.teamScale.costMult) / 5) * 5;
  }

  canPlaceTower(typeId, x, y, playerId) {
    const def = TOWER_DEFS[typeId];
    if (!def) return { ok: false, reason: 'Unknown tower' };
    const r = def.radius;

    // Bounds check
    if (x < r + 6 || x > WORLD_WIDTH - r - 6 || y < r + 6 || y > WORLD_HEIGHT - r - 6) {
      return { ok: false, reason: 'Out of bounds' };
    }

    // Split zones check in co-op
    if (this.splitZones && this.players.length > 1) {
      const pIdx = this.getPlayerIndex(playerId);
      if (pIdx >= 0) {
        const zone = getCoopZone(pIdx, this.players.length);
        if (x < zone.x || x > zone.x + zone.w || y < zone.y || y > zone.y + zone.h) {
          return { ok: false, reason: 'Outside your zone' };
        }
      }
    }

    // Track collision
    for (const path of this.paths) {
      const dist = path.distanceToPoint(x, y);
      if (dist < TRACK_HALF_WIDTH + r + 2) {
        return { ok: false, reason: 'Too close to track' };
      }
    }

    // River collision
    if (this.riverPoints) {
      const distRiver = distanceToPolyline(x, y, this.riverPoints);
      if (distRiver < (this.map.riverHalfWidth || 36) + r - 2) {
        return { ok: false, reason: 'Cannot build on water' };
      }
    }

    // Map obstacles
    for (const obs of this.map.obstacles || []) {
      if (obs.kind === 'pond') {
        const nx = (x - obs.x) / (obs.rx + r - 3);
        const ny = (y - obs.y) / (obs.ry + r - 3);
        if (nx * nx + ny * ny < 1) {
          return { ok: false, reason: 'Blocked by water' };
        }
      } else {
        const d = Math.hypot(x - obs.x, y - obs.y);
        if (d < obs.r + r - 3) {
          return { ok: false, reason: 'Blocked by obstacle' };
        }
      }
    }

    // Existing towers collision
    for (const t of this.towers) {
      const d = Math.hypot(x - t.x, y - t.y);
      if (d < t.stats.radius + r - 2) {
        return { ok: false, reason: 'Overlaps tower' };
      }
    }

    // Cash check
    const player = this.getPlayer(playerId);
    const cost = this.getTowerCost(typeId);
    if (!player || Math.floor(this.getPlayerCash(playerId)) < cost) {
      return { ok: false, reason: `Need $${cost}` };
    }

    return { ok: true, cost };
  }

  placeTower(typeId, x, y, playerId) {
    if (this.status === 'gameover') return { ok: false, reason: 'Game over' };
    const rx = Math.round(x);
    const ry = Math.round(y);
    const check = this.canPlaceTower(typeId, rx, ry, playerId);
    if (!check.ok) return check;

    const player = this.getPlayer(playerId);
    this.addPlayerCash(playerId, -check.cost);
    const stats = computeTowerStats(typeId, 0, 0);

    const tower = {
      id: this.nextEntityId++,
      type: typeId,
      ownerId: player.id,
      ownerColor: player.color,
      x: rx,
      y: ry,
      angle: 0,
      tierA: 0,
      tierB: 0,
      targetMode: typeId === 'sniper' ? 'strong' : 'first',
      stats,
      cooldown: 0,
      recoil: 0,
      totalSpent: check.cost,
      pops: 0,
      cashEarned: 0,
      farmTimer: 0,
      farmBunchesSpawned: 0,
    };

    this.towers.push(tower);
    this.emitEvent({ type: 'place', x: rx, y: ry, towerType: typeId, playerId });
    return { ok: true, tower };
  }

  upgradeTower(towerId, pathKey, requesterId, isHostOverride = false) {
    const tower = this.towers.find((t) => t.id === towerId);
    if (!tower) return { ok: false, reason: 'Tower not found' };
    if (pathKey !== 'a' && pathKey !== 'b') return { ok: false, reason: 'Invalid path' };

    const owner = this.getPlayer(tower.ownerId);
    const canControl = tower.ownerId === requesterId || (isHostOverride && owner && !owner.connected);
    if (!canControl) return { ok: false, reason: 'Owned by another player' };

    const curTier = pathKey === 'a' ? tower.tierA : tower.tierB;
    const otherTier = pathKey === 'a' ? tower.tierB : tower.tierA;
    if (curTier >= 3) return { ok: false, reason: 'Max tier reached' };
    // Classic BTD rule: you can go up to tier 3 on one path and tier 2 on the crosspath
    if (curTier === 2 && otherTier >= 3) {
      return { ok: false, reason: 'Crosspath locked at Tier 2' };
    }

    const cost = this.getUpgradeCost(tower.type, pathKey, curTier);
    const payer = this.getPlayer(requesterId);
    if (!payer || Math.floor(this.getPlayerCash(requesterId)) < cost) return { ok: false, reason: `Need $${cost}` };

    this.addPlayerCash(requesterId, -cost);
    tower.totalSpent += cost;
    if (pathKey === 'a') tower.tierA += 1;
    else tower.tierB += 1;

    tower.stats = computeTowerStats(tower.type, tower.tierA, tower.tierB);
    this.emitEvent({ type: 'upgrade', x: tower.x, y: tower.y, towerId: tower.id, pathKey });
    return { ok: true, tower };
  }

  sellTower(towerId, requesterId, isHostOverride = false) {
    const idx = this.towers.findIndex((t) => t.id === towerId);
    if (idx < 0) return { ok: false, reason: 'Tower not found' };
    const tower = this.towers[idx];
    const owner = this.getPlayer(tower.ownerId);
    const canControl = tower.ownerId === requesterId || (isHostOverride && owner && !owner.connected);
    if (!canControl) return { ok: false, reason: 'Owned by another player' };

    const refund = Math.round(tower.totalSpent * 0.75);
    this.addPlayerCash(requesterId, refund);

    this.towers.splice(idx, 1);
    this.emitEvent({ type: 'sell', x: tower.x, y: tower.y, amount: refund, playerId: requesterId });
    return { ok: true, refund };
  }

  cycleTowerTarget(towerId, requesterId, isHostOverride = false) {
    const tower = this.towers.find((t) => t.id === towerId);
    if (!tower) return { ok: false, reason: 'Tower not found' };
    const owner = this.getPlayer(tower.ownerId);
    const canControl = tower.ownerId === requesterId || (isHostOverride && owner && !owner.connected);
    if (!canControl) return { ok: false, reason: 'Owned by another player' };

    const idx = TARGET_MODES.indexOf(tower.targetMode);
    tower.targetMode = TARGET_MODES[(idx + 1) % TARGET_MODES.length];
    return { ok: true, targetMode: tower.targetMode };
  }

  sendCash(fromId, toId, amount = 100) {
    if (this.sharedCash) return { ok: false, reason: 'Cash is shared in the team pool' };
    if (fromId === toId) return { ok: false, reason: 'Cannot send to self' };
    const from = this.getPlayer(fromId);
    const to = this.getPlayer(toId);
    if (!from || !to) return { ok: false, reason: 'Player not found' };
    const sendAmt = Math.min(amount, Math.floor(from.cash));
    if (sendAmt <= 0) return { ok: false, reason: 'Not enough cash' };

    from.cash -= sendAmt;
    to.cash += sendAmt;
    this.emitEvent({
      type: 'cashTransfer',
      fromId,
      toId,
      fromName: from.name,
      toName: to.name,
      amount: sendAmt,
    });
    return { ok: true, amount: sendAmt };
  }

  removePlayer(playerId, reason = 'kicked') {
    const idx = this.players.findIndex((p) => p.id === playerId);
    // Never remove the host (index 0) or the only remaining player
    if (idx <= 0 || this.players.length <= 1) {
      return { ok: false, reason: 'Cannot remove this player' };
    }

    const [removed] = this.players.splice(idx, 1);
    const host = this.players[0];

    // Reassign kicked player's towers to the host so defenses stay intact and manageable
    for (const t of this.towers) {
      if (t.ownerId === removed.id) {
        t.ownerId = host.id;
        t.ownerColor = host.color;
      }
    }

    // Split kicked player's unspent cash fairly among remaining players (Split Cash mode only)
    if (!this.sharedCash) {
      const leftoverCash = Math.floor(removed.cash || 0);
      if (leftoverCash > 0 && this.players.length > 0) {
        const share = Math.floor(leftoverCash / this.players.length);
        let remainder = leftoverCash - share * this.players.length;
        for (const p of this.players) {
          p.cash += share + (remainder > 0 ? 1 : 0);
          if (remainder > 0) remainder--;
        }
      }
    }

    this.refreshTeamScaling();
    this.emitEvent({
      type: 'playerKicked',
      playerId: removed.id,
      name: removed.name,
      reason,
    });
    return { ok: true, removed };
  }

  startNextRound() {
    if (this.status === 'gameover') return false;
    if (this.waveActive) return false;
    if (this.status === 'victory' && !this.freeplay) {
      this.freeplay = true;
      this.status = 'playing';
    }

    this.round += 1;
    this.waveActive = true;
    this.waveTime = 0;
    this.refreshTeamScaling();
    this.spawnQueue = getRoundSpawns(this.round, this.paths.length, this.players.length);
    this.totalWaveSpawns = this.spawnQueue.length;
    this.spawnedInWave = 0;

    // Reset banana farms for the new round
    for (const t of this.towers) {
      if (t.stats.attackMode === 'farm') {
        t.farmBunchesSpawned = 0;
        t.farmTimer = 0.7;
      }
    }

    this.emitEvent({ type: 'roundStart', round: this.round });
    return true;
  }

  continueFreeplay() {
    if (this.status === 'victory') {
      this.freeplay = true;
      this.status = 'playing';
    }
  }

  setSpeed(newSpeed) {
    if (newSpeed === 1 || newSpeed === 2 || newSpeed === 3) {
      this.speed = newSpeed;
    }
  }

  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1;
    return this.speed;
  }

  setPaused(val) {
    this.paused = Boolean(val);
  }

  emitEvent(evt) {
    this.events.push(evt);
    this.networkEvents.push(evt);
    this.addVisualEffect(evt);
  }

  addVisualEffect(evt) {
    if (evt.type === 'pop') {
      this.visualEffects.push({
        kind: 'pop',
        x: evt.x,
        y: evt.y,
        color: evt.color || '#ffffff',
        radius: evt.radius || 14,
        age: 0,
        maxAge: 0.22,
      });
    } else if (evt.type === 'explosion') {
      this.visualEffects.push({
        kind: 'explosion',
        x: evt.x,
        y: evt.y,
        radius: evt.radius || 55,
        age: 0,
        maxAge: 0.28,
      });
    } else if (evt.type === 'icePulse') {
      this.visualEffects.push({
        kind: 'icePulse',
        x: evt.x,
        y: evt.y,
        radius: evt.radius || 90,
        age: 0,
        maxAge: 0.34,
      });
    } else if (evt.type === 'ringOfFire') {
      this.visualEffects.push({
        kind: 'ringOfFire',
        x: evt.x,
        y: evt.y,
        radius: evt.radius || 100,
        age: 0,
        maxAge: 0.28,
      });
    } else if (evt.type === 'sniperTrace') {
      this.visualEffects.push({
        kind: 'sniperTrace',
        x1: evt.x1,
        y1: evt.y1,
        x2: evt.x2,
        y2: evt.y2,
        age: 0,
        maxAge: 0.14,
      });
    } else if (evt.type === 'floatingText') {
      this.visualEffects.push({
        kind: 'floatingText',
        x: evt.x,
        y: evt.y,
        text: evt.text,
        color: evt.color || '#ffe44d',
        age: 0,
        maxAge: 0.85,
      });
    } else if (evt.type === 'place' || evt.type === 'upgrade') {
      this.visualEffects.push({
        kind: 'ring',
        x: evt.x,
        y: evt.y,
        color: evt.type === 'upgrade' ? '#ffe066' : '#ffffff',
        radius: 36,
        age: 0,
        maxAge: 0.32,
      });
    } else if (evt.type === 'ping') {
      this.visualEffects.push({
        kind: 'ping',
        x: evt.x,
        y: evt.y,
        color: evt.color || '#ffca3a',
        label: evt.label || '!',
        age: 0,
        maxAge: 2.2,
      });
    }
  }

  consumeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  consumeNetworkEvents() {
    const out = this.networkEvents;
    this.networkEvents = [];
    return out;
  }

  spawnBloon(typeId, pathIdx, dist = 0, options = {}) {
    const def = BLOON_TYPES[typeId] || BLOON_TYPES.red;
    const scaledHp = this.getScaledBloonHp(def);
    const path = this.paths[pathIdx] || this.paths[0];
    const pos = path.sampleAtDistance(dist);
    const bloon = {
      id: this.nextEntityId++,
      type: def.id,
      origType: options.origType || def.id,
      pathIdx: pathIdx % this.paths.length,
      dist,
      x: pos.x,
      y: pos.y,
      angle: pos.angle,
      hp: scaledHp,
      maxHp: scaledHp,
      camo: Boolean(options.camo),
      regrow: Boolean(options.regrow),
      regrowTimer: options.regrow ? 3.2 : 0,
      frozen: 0,
      permafrost: Boolean(options.permafrost),
      arcticSlow: 0,
      hitFlash: 0,
    };
    this.bloons.push(bloon);
    return bloon;
  }

  /**
   * Advance simulation by real-time dt seconds.
   * Applies speed multiplier via small fixed substeps so fast projectiles never tunnel.
   */
  update(realDt) {
    const clampedReal = Math.min(realDt, 0.1);

    // Visual effects always decay smoothly in real time
    for (let i = this.visualEffects.length - 1; i >= 0; i--) {
      const fx = this.visualEffects[i];
      fx.age += clampedReal;
      if (fx.age >= fx.maxAge) {
        this.visualEffects.splice(i, 1);
      }
    }

    if (this.paused || this.status !== 'playing') return;

    if (this.isClientReplica) {
      this.clientInterpolate(clampedReal * this.speed);
      return;
    }

    const totalSimDt = clampedReal * this.speed;
    const stepSize = 1 / 60;
    let remaining = totalSimDt;
    while (remaining > 1e-6) {
      const dt = Math.min(stepSize, remaining);
      this.stepFixed(dt);
      remaining -= dt;
      if (this.status !== 'playing') break;
    }
  }

  clientInterpolate(simDt) {
    for (const b of this.bloons) {
      const def = BLOON_TYPES[b.type];
      if (!def) continue;
      if (b.frozen > 0) {
        b.frozen = Math.max(0, b.frozen - simDt);
        continue;
      }
      let spd = def.speed * this.difficulty.speedMult * this.teamScale.speedMult;
      if (b.permafrost) spd *= 0.62;
      if (b.arcticSlow > 0) spd *= 0.55;
      b.dist += spd * simDt;
      const path = this.paths[b.pathIdx] || this.paths[0];
      const pos = path.sampleAtDistance(Math.min(b.dist, path.totalLength));
      b.x = pos.x;
      b.y = pos.y;
      b.angle = pos.angle;
    }

    for (const p of this.projectiles) {
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
    }
    for (const t of this.towers) {
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - simDt * 6);
    }
  }

  stepFixed(dt) {
    this.tick += 1;
    this.elapsedTime += dt;

    // 1. Spawn scheduled wave bloons
    if (this.waveActive) {
      this.waveTime += dt;
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].time <= this.waveTime) {
        const s = this.spawnQueue.shift();
        this.spawnBloon(s.type, s.pathIdx, 0, { camo: s.camo, regrow: s.regrow });
        this.spawnedInWave += 1;
      }
    } else if (this.autoStart && this.round > 0 && this.status === 'playing') {
      this.autoStartTimer += dt;
      if (this.autoStartTimer >= 1.35) {
        this.autoStartTimer = 0;
        this.startNextRound();
      }
    }

    // 2. Update bloons along track
    for (let i = this.bloons.length - 1; i >= 0; i--) {
      const b = this.bloons[i];
      const def = BLOON_TYPES[b.type];
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 8);
      if (b.arcticSlow > 0) b.arcticSlow = Math.max(0, b.arcticSlow - dt);

      // Regrow check
      if (b.regrow && b.type !== b.origType) {
        b.regrowTimer -= dt;
        if (b.regrowTimer <= 0) {
          b.regrowTimer = 3.1;
          const parent = getRegrowParent(b.type);
          if (parent && BLOON_ORDER.indexOf(parent) <= BLOON_ORDER.indexOf(b.origType)) {
            b.type = parent;
            const pDef = BLOON_TYPES[parent];
            const pHp = this.getScaledBloonHp(pDef);
            b.hp = pHp;
            b.maxHp = pHp;
          }
        }
      }

      if (b.frozen > 0) {
        b.frozen = Math.max(0, b.frozen - dt);
        continue;
      }

      let spd = def.speed * this.difficulty.speedMult * this.teamScale.speedMult;
      if (b.permafrost) spd *= 0.6;
      if (b.arcticSlow > 0) spd *= 0.5;
      b.dist += spd * dt;

      const path = this.paths[b.pathIdx] || this.paths[0];
      if (b.dist >= path.totalLength) {
        // Bloon leaked!
        const leakDmg = def.isMoab ? Math.max(20, Math.ceil(b.hp / 2) + 40) : def.rbe;
        this.lives = Math.max(0, this.lives - leakDmg);
        this.bloons.splice(i, 1);
        this.emitEvent({ type: 'leak', amount: leakDmg, x: b.x, y: b.y });
        if (this.lives <= 0) {
          this.status = 'gameover';
          this.waveActive = false;
          this.emitEvent({ type: 'gameover', round: this.round });
          return;
        }
      } else {
        const pos = path.sampleAtDistance(b.dist);
        b.x = pos.x;
        b.y = pos.y;
        b.angle = pos.angle;
      }
    }

    // 3. Update towers
    for (const t of this.towers) {
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 7);
      const st = t.stats;

      // Arctic Wind aura passively chills bloons & strips camo
      if (st.arcticWind) {
        for (const b of this.bloons) {
          if (Math.hypot(b.x - t.x, b.y - t.y) <= st.range) {
            if (!BLOON_TYPES[b.type].isMoab) {
              b.arcticSlow = 0.25;
            }
            if (b.camo) b.camo = false;
          }
        }
      }

      // Banana Farm production during active wave
      if (st.attackMode === 'farm') {
        if (this.waveActive && t.farmBunchesSpawned < st.bunchesPerRound) {
          t.farmTimer -= dt;
          if (t.farmTimer <= 0) {
            t.farmBunchesSpawned += 1;
            t.farmTimer = 3.2;
            const totalRound = Math.round(st.incomePerRound * st.incomeMult);
            const value = Math.max(10, Math.round(totalRound / st.bunchesPerRound));
            const ang = (t.farmBunchesSpawned * 2.1) % (Math.PI * 2);
            const px = Math.max(26, Math.min(WORLD_WIDTH - 26, t.x + Math.cos(ang) * 34));
            const py = Math.max(26, Math.min(WORLD_HEIGHT - 26, t.y + Math.sin(ang) * 28));
            this.pickups.push({
              id: this.nextEntityId++,
              ownerId: t.ownerId,
              towerId: t.id,
              x: px,
              y: py,
              value,
              crate: Boolean(st.crateStyle),
              age: 0,
              maxAge: 2.6, // Auto-collects gracefully after a short visual bounce
            });
          }
        }
        continue;
      }

      if (t.cooldown > 0) {
        t.cooldown -= dt;
      }
      if (t.cooldown <= 0 && st.fireRate > 0) {
        const fired = this.tryTowerAttack(t);
        if (fired) {
          t.cooldown = 1 / st.fireRate;
          t.recoil = 1;
        }
      }
    }

    // 4. Update Banana pickups (auto-collect cleanly so keyboard/mobile play feels great!)
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      if (pk.age >= pk.maxAge) {
        this.collectPickup(i);
      }
    }

    // 5. Update projectiles & hit detection
    this.updateProjectiles(dt);

    // 6. Check round completion
    if (this.waveActive && this.spawnQueue.length === 0 && this.bloons.length === 0) {
      this.completeRound();
    }
  }

  collectPickup(index) {
    const pk = this.pickups[index];
    if (!pk) return;
    this.pickups.splice(index, 1);
    this.addPlayerCash(pk.ownerId, pk.value);
    const tower = this.towers.find((t) => t.id === pk.towerId);
    if (tower) tower.cashEarned += pk.value;
    this.emitEvent({
      type: 'floatingText',
      x: pk.x,
      y: pk.y - 6,
      text: `+$${pk.value}`,
      color: '#ffe44d',
    });
    this.emitEvent({ type: 'cash', amount: pk.value });
  }

  collectPickupsNear(x, y, radius = 44) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (Math.hypot(pk.x - x, pk.y - y) <= radius) {
        this.collectPickup(i);
      }
    }
  }

  completeRound() {
    this.waveActive = false;
    this.projectiles = [];
    // Collect any remaining bananas on field
    while (this.pickups.length > 0) {
      this.collectPickup(0);
    }

    const baseBonus = getRoundBonusCash(this.round);
    let displayBonus;
    if (this.sharedCash) {
      displayBonus = this.players.length <= 1
        ? baseBonus
        : Math.round(baseBonus * (1 + 0.15 * (this.players.length - 1)));
      this.addPlayerCash(this.players[0]?.id, displayBonus);
    } else {
      displayBonus = this.players.length <= 1
        ? baseBonus
        : Math.max(55, Math.round(baseBonus * (0.72 + 0.28 / this.players.length)));
      for (const p of this.players) {
        p.cash += displayBonus;
      }
    }

    // Farm end-of-round dividends (Marketplace / Monkey Bank)
    for (const t of this.towers) {
      if (t.stats.attackMode === 'farm' && t.stats.roundEndBonus > 0) {
        const owner = this.getPlayer(t.ownerId);
        if (owner) {
          this.addPlayerCash(owner.id, t.stats.roundEndBonus);
          t.cashEarned += t.stats.roundEndBonus;
          this.emitEvent({
            type: 'floatingText',
            x: t.x,
            y: t.y - 16,
            text: `+$${t.stats.roundEndBonus}`,
            color: '#95f56e',
          });
        }
        if (!this.sharedCash && t.stats.allyShare > 0 && this.players.length > 1) {
          const share = Math.round(t.stats.roundEndBonus * t.stats.allyShare);
          for (const ally of this.players) {
            if (ally.id !== t.ownerId) ally.cash += share;
          }
        }
      }
    }

    this.emitEvent({ type: 'roundClear', round: this.round, bonus: displayBonus });

    if (this.round >= this.winRound && !this.freeplay) {
      this.status = 'victory';
      this.emitEvent({ type: 'victory', round: this.round });
    }
  }

  findTarget(tower) {
    const st = tower.stats;
    let best = null;
    let bestScore = -Infinity;

    for (const b of this.bloons) {
      if (b.camo && !st.camo) continue;
      const distToTower = Math.hypot(b.x - tower.x, b.y - tower.y);
      if (distToTower > st.range) continue;

      let score = 0;
      if (tower.targetMode === 'first') {
        score = b.dist;
      } else if (tower.targetMode === 'last') {
        score = -b.dist;
      } else if (tower.targetMode === 'close') {
        score = -distToTower;
      } else if (tower.targetMode === 'strong') {
        const tierScore = BLOON_ORDER.indexOf(b.type) * 10000 + b.hp * 10 + b.dist * 0.01;
        score = tierScore;
      }

      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return best;
  }

  tryTowerAttack(tower) {
    const st = tower.stats;

    // Tack Shooter radial or Ring of Fire
    if (tower.type === 'tack') {
      const hasAnyInRange = this.bloons.some(
        (b) => (!b.camo || st.camo) && Math.hypot(b.x - tower.x, b.y - tower.y) <= st.range + 8
      );
      if (!hasAnyInRange) return false;

      if (st.attackMode === 'ringOfFire') {
        let hitCount = 0;
        const snapshot = [...this.bloons];
        for (const b of snapshot) {
          if (hitCount >= st.pierce) break;
          if (b.camo && !st.camo) continue;
          if (Math.hypot(b.x - tower.x, b.y - tower.y) <= st.range + BLOON_TYPES[b.type].radius) {
            if (this.damageBloon(b, st.damage, 'fire', tower)) {
              hitCount++;
            }
          }
        }
        this.emitEvent({ type: 'ringOfFire', x: tower.x, y: tower.y, radius: st.range });
        return true;
      }

      const count = st.radialCount || 8;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        this.spawnProjectile(tower, angle, {
          maxDist: st.range + 16,
          style: st.projectileStyle,
        });
      }
      this.emitEvent({ type: 'shoot', towerType: 'tack' });
      return true;
    }

    // Ice Monkey AoE pulse
    if (st.attackMode === 'icePulse') {
      const targets = this.bloons.filter(
        (b) =>
          (!b.camo || st.camo) &&
          Math.hypot(b.x - tower.x, b.y - tower.y) <= st.range + BLOON_TYPES[b.type].radius
      );
      if (targets.length === 0) return false;

      let affected = 0;
      for (const b of targets) {
        if (affected >= st.pierce) break;
        const def = BLOON_TYPES[b.type];
        if (!canDamageBloon(b, st.damageType, st.camo)) continue;
        if (!def.immunities.includes('freeze')) {
          b.frozen = Math.max(b.frozen, st.freezeDuration);
          if (st.permafrost) b.permafrost = true;
        }
        this.damageBloon(b, st.damage, st.damageType, tower);
        affected++;
      }
      if (affected === 0) return false;
      this.emitEvent({ type: 'icePulse', x: tower.x, y: tower.y, radius: st.range });
      return true;
    }

    const target = this.findTarget(tower);
    if (!target) return false;

    const aimAngle = Math.atan2(target.y - tower.y, target.x - tower.x);
    tower.angle = aimAngle;

    // Sniper instant hitscan
    if (st.attackMode === 'hitscan') {
      let dmg = st.damage;
      if (target.camo && st.camoBonus) dmg += st.camoBonus;
      if (BLOON_TYPES[target.type].isMoab && st.moabBonus) dmg += st.moabBonus;
      this.damageBloon(target, dmg, st.damageType, tower);
      this.emitEvent({
        type: 'sniperTrace',
        x1: tower.x + Math.cos(aimAngle) * 18,
        y1: tower.y + Math.sin(aimAngle) * 18,
        x2: target.x,
        y2: target.y,
      });
      this.emitEvent({ type: 'shoot', towerType: 'sniper' });
      return true;
    }

    // Boomerang curved throw
    if (st.attackMode === 'boomerang') {
      this.spawnProjectile(tower, aimAngle, {
        isBoomerang: true,
        originX: tower.x,
        originY: tower.y,
        baseAngle: aimAngle,
        curveRange: st.range * 0.92,
        age: 0,
        duration: 0.72,
        style: st.projectileStyle === 'glaive' ? 'glaive' : st.redHot ? 'redhot' : 'boomerang',
      });
      this.emitEvent({ type: 'shoot', towerType: 'boomerang' });
      return true;
    }

    // Ricochet Glaive
    if (st.attackMode === 'ricochet') {
      this.spawnProjectile(tower, aimAngle, {
        isRicochet: true,
        targetId: target.id,
        maxDist: 900,
        style: 'glaive',
      });
      this.emitEvent({ type: 'shoot', towerType: 'boomerang' });
      return true;
    }

    // Bomb Shooter or Cryo Cannon
    if (st.attackMode === 'bomb' || st.attackMode === 'cryoCannon') {
      this.spawnProjectile(tower, aimAngle, {
        isExplosive: st.attackMode === 'bomb',
        isCryo: st.attackMode === 'cryoCannon',
        blastRadius: st.blastRadius,
        clusterCount: st.clusterCount,
        fragCount: st.fragCount,
        maxDist: st.range + 45,
        style: st.attackMode === 'cryoCannon' ? 'cryo' : st.projectileStyle,
      });
      this.emitEvent({ type: 'shoot', towerType: tower.type });
      return true;
    }

    // Standard single or multishot projectile (Dart, Super Monkey)
    const count = st.multishot || 1;
    const spread = st.spread || 0;
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : (i - (count - 1) / 2) * spread;
      this.spawnProjectile(tower, aimAngle + offset, {
        maxDist: st.range + 60,
        style: st.projectileStyle,
      });
    }
    this.emitEvent({ type: 'shoot', towerType: tower.type });
    return true;
  }

  spawnProjectile(tower, angle, extra = {}) {
    const st = tower.stats;
    const speed = extra.speed || st.projectileSpeed;
    const startDist = 14;
    this.projectiles.push({
      id: this.nextEntityId++,
      towerId: tower.id,
      ownerId: tower.ownerId,
      x: tower.x + Math.cos(angle) * startDist,
      y: tower.y + Math.sin(angle) * startDist,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      speed,
      angle,
      damage: extra.damage ?? st.damage,
      pierce: extra.pierce ?? st.pierce,
      damageType: extra.damageType ?? st.damageType,
      camo: st.camo,
      moabBonus: st.moabBonus || 0,
      freezeDuration: st.freezeDuration || 0,
      permafrost: st.permafrost || false,
      traveled: 0,
      maxDist: extra.maxDist || st.range + 50,
      radius: extra.style === 'spikeball' ? 11 : extra.isExplosive ? 8 : 6,
      style: extra.style || st.projectileStyle,
      hitIds: new Set(),
      isExplosive: Boolean(extra.isExplosive),
      isCryo: Boolean(extra.isCryo),
      blastRadius: extra.blastRadius || 0,
      clusterCount: extra.clusterCount || 0,
      fragCount: extra.fragCount || 0,
      isBoomerang: Boolean(extra.isBoomerang),
      originX: extra.originX || tower.x,
      originY: extra.originY || tower.y,
      baseAngle: extra.baseAngle ?? angle,
      curveRange: extra.curveRange || 110,
      age: 0,
      duration: extra.duration || 0.72,
      isRicochet: Boolean(extra.isRicochet),
      targetId: extra.targetId || null,
      spin: 0,
    });
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.spin += dt * 16;

      if (p.isBoomerang) {
        p.age += dt;
        const t = p.age / p.duration;
        if (t >= 1) {
          this.projectiles.splice(i, 1);
          continue;
        }
        // Elliptical arc out and back to tower
        const theta = t * Math.PI * 2;
        const localX = (1 - Math.cos(theta)) * (p.curveRange * 0.55);
        const localY = Math.sin(theta) * (p.curveRange * 0.42);
        const cosA = Math.cos(p.baseAngle);
        const sinA = Math.sin(p.baseAngle);
        p.x = p.originX + localX * cosA - localY * sinA;
        p.y = p.originY + localX * sinA + localY * cosA;
      } else if (p.isRicochet) {
        let target = this.bloons.find((b) => b.id === p.targetId && !p.hitIds.has(b.id));
        if (!target) {
          target = this.findNearestUnhitBloon(p.x, p.y, 140, p.hitIds, p.camo);
          p.targetId = target ? target.id : null;
        }
        if (target) {
          const ang = Math.atan2(target.y - p.y, target.x - p.x);
          p.vx = Math.cos(ang) * p.speed;
          p.vy = Math.sin(ang) * p.speed;
          p.angle = ang;
        }
        const step = Math.hypot(p.vx * dt, p.vy * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.traveled += step;
      } else {
        const step = Math.hypot(p.vx * dt, p.vy * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.traveled += step;
      }

      // Check bounds / range
      if (
        !p.isBoomerang &&
        (p.traveled >= p.maxDist ||
          p.x < -40 ||
          p.x > WORLD_WIDTH + 40 ||
          p.y < -40 ||
          p.y > WORLD_HEIGHT + 40)
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Collision against bloons
      const tower = this.towers.find((t) => t.id === p.towerId);
      let consumed = false;

      for (let j = this.bloons.length - 1; j >= 0; j--) {
        const b = this.bloons[j];
        if (!b || p.hitIds.has(b.id)) continue;
        if (b.camo && !p.camo) continue;
        const bDef = BLOON_TYPES[b.type];
        const hitDist = bDef.radius + p.radius;
        if (Math.hypot(b.x - p.x, b.y - p.y) > hitDist) continue;

        p.hitIds.add(b.id);

        if (p.isExplosive || p.isCryo) {
          this.triggerAoEProjectile(p, tower);
          consumed = true;
          break;
        }

        let dmg = p.damage;
        if (bDef.isMoab && p.moabBonus) dmg += p.moabBonus;
        this.damageBloon(b, dmg, p.damageType, tower);
        p.pierce -= 1;

        if (p.isRicochet && p.pierce > 0) {
          const next = this.findNearestUnhitBloon(p.x, p.y, 145, p.hitIds, p.camo);
          if (next) {
            p.targetId = next.id;
          } else {
            consumed = true;
            break;
          }
        }

        if (p.pierce <= 0) {
          consumed = true;
          break;
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  findNearestUnhitBloon(x, y, maxRadius, hitIds, canDetectCamo) {
    let best = null;
    let bestDist = maxRadius;
    for (const b of this.bloons) {
      if (hitIds.has(b.id)) continue;
      if (b.camo && !canDetectCamo) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return best;
  }

  triggerAoEProjectile(p, tower) {
    const radius = p.blastRadius || 54;
    const snapshot = [...this.bloons];
    let hitCount = 0;

    for (const b of snapshot) {
      if (hitCount >= p.pierce) break;
      if (!this.bloons.includes(b)) continue;
      if (b.camo && !p.camo) continue;
      const bDef = BLOON_TYPES[b.type];
      if (Math.hypot(b.x - p.x, b.y - p.y) <= radius + bDef.radius) {
        if (p.isCryo && !bDef.immunities.includes('freeze')) {
          b.frozen = Math.max(b.frozen, p.freezeDuration || 1.6);
          if (p.permafrost) b.permafrost = true;
        }
        let dmg = p.damage;
        if (bDef.isMoab && p.moabBonus) dmg += p.moabBonus;
        this.damageBloon(b, dmg, p.damageType, tower);
        hitCount++;
      }
    }

    if (p.isCryo) {
      this.emitEvent({ type: 'icePulse', x: p.x, y: p.y, radius });
    } else {
      this.emitEvent({ type: 'explosion', x: p.x, y: p.y, radius });
    }

    // Frag bombs (sharp shrapnel hurts Black bloons)
    if (p.fragCount > 0 && tower) {
      for (let f = 0; f < p.fragCount; f++) {
        const ang = (f / p.fragCount) * Math.PI * 2;
        this.projectiles.push({
          id: this.nextEntityId++,
          towerId: tower.id,
          ownerId: tower.ownerId,
          x: p.x,
          y: p.y,
          vx: Math.cos(ang) * 440,
          vy: Math.sin(ang) * 440,
          speed: 440,
          angle: ang,
          damage: 1,
          pierce: 2,
          damageType: 'sharp',
          camo: p.camo,
          moabBonus: 0,
          traveled: 0,
          maxDist: 86,
          radius: 5,
          style: 'frag',
          hitIds: new Set(),
          isExplosive: false,
          isCryo: false,
          isBoomerang: false,
          isRicochet: false,
          spin: 0,
        });
      }
    }

    // Cluster bombs (secondary mini explosions)
    if (p.clusterCount > 0 && tower) {
      for (let c = 0; c < p.clusterCount; c++) {
        const ang = (c / p.clusterCount) * Math.PI * 2;
        const cx = p.x + Math.cos(ang) * 34;
        const cy = p.y + Math.sin(ang) * 34;
        const subSnap = [...this.bloons];
        let subHits = 0;
        for (const b of subSnap) {
          if (subHits >= 8 || !this.bloons.includes(b)) continue;
          if (b.camo && !p.camo) continue;
          if (Math.hypot(b.x - cx, b.y - cy) <= 34 + BLOON_TYPES[b.type].radius) {
            this.damageBloon(b, 1, 'explosion', tower);
            subHits++;
          }
        }
        this.emitEvent({ type: 'explosion', x: cx, y: cy, radius: 30 });
      }
    }
  }

  /**
   * Recursively applies damage with authentic BTD multi-layer carryover.
   * Returns true if any damage landed.
   */
  damageBloon(bloon, amount, damageType, tower) {
    const idx = this.bloons.indexOf(bloon);
    if (idx < 0 || amount <= 0) return false;

    const canCamo = tower ? tower.stats.camo : true;
    if (!canDamageBloon(bloon, damageType, canCamo)) {
      return false;
    }

    const def = BLOON_TYPES[bloon.type];
    bloon.hitFlash = 1;

    if (bloon.hp > amount) {
      bloon.hp -= amount;
      this.awardPops(tower, amount);
      return true;
    }

    // Layer popped!
    const spent = bloon.hp;
    const leftover = amount - spent;
    this.bloons.splice(idx, 1);
    this.awardPops(tower, spent);
    this.emitEvent({
      type: 'pop',
      x: bloon.x,
      y: bloon.y,
      color: def.color,
      radius: def.radius,
      bloonType: bloon.type,
    });

    // Spawn child bloons slightly staggered along the track
    const childCount = def.children.length;
    for (let c = 0; c < childCount; c++) {
      const childType = def.children[c];
      const offset = (c - (childCount - 1) / 2) * 10;
      const childDist = Math.max(0, bloon.dist + offset);
      const child = this.spawnBloon(childType, bloon.pathIdx, childDist, {
        camo: bloon.camo,
        regrow: bloon.regrow,
        origType: bloon.origType,
        permafrost: bloon.permafrost,
      });

      // Carry over remaining multi-damage cleanly
      if (leftover > 0) {
        this.damageBloon(child, leftover, damageType, tower);
      }
    }

    return true;
  }

  awardPops(tower, popCount) {
    if (!tower || popCount <= 0) return;
    tower.pops += popCount;
    const owner = this.getPlayer(tower.ownerId);
    if (owner) {
      owner.pops += popCount;
      // Classic BTD economy scaled by team size (fractional cash accumulates smoothly)
      const baseRate = this.round > 50 ? 0.5 : 1.0;
      const cashGain = popCount * baseRate * this.teamScale.cashPerPopMult;
      this.addPlayerCash(owner.id, cashGain);
    }
  }

  getWaveProgress() {
    if (!this.waveActive || this.totalWaveSpawns <= 0) return 0;
    const remainingSpawns = this.spawnQueue.length;
    const spawnedFrac = (this.totalWaveSpawns - remainingSpawns) / this.totalWaveSpawns;
    if (remainingSpawns === 0 && this.bloons.length > 0) {
      return Math.min(0.98, 0.8 + 0.18 * (1 / (1 + this.bloons.length * 0.1)));
    }
    return spawnedFrac;
  }

  /**
   * Compact network snapshot for multiplayer synchronization.
   */
  serializeSnapshot() {
    return {
      tick: this.tick,
      mapId: this.mapId,
      difficultyId: this.difficultyId,
      splitZones: this.splitZones,
      sharedCash: this.sharedCash,
      teamCash: Math.floor(this.teamCash),
      lives: this.lives,
      maxLives: this.maxLives,
      round: this.round,
      winRound: this.winRound,
      freeplay: this.freeplay,
      waveActive: this.waveActive,
      autoStart: this.autoStart,
      speed: this.speed,
      paused: this.paused,
      status: this.status,
      waveProgress: this.getWaveProgress(),
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        cash: Math.floor(p.cash),
        pops: p.pops,
        connected: p.connected,
        cursorX: Math.round(p.cursorX),
        cursorY: Math.round(p.cursorY),
        placingType: p.placingType,
      })),
      towers: this.towers.map((t) => ({
        id: t.id,
        type: t.type,
        ownerId: t.ownerId,
        ownerColor: t.ownerColor,
        x: t.x,
        y: t.y,
        angle: Number(t.angle.toFixed(2)),
        tierA: t.tierA,
        tierB: t.tierB,
        targetMode: t.targetMode,
        totalSpent: t.totalSpent,
        pops: t.pops,
        cashEarned: t.cashEarned,
        recoil: Number(t.recoil.toFixed(2)),
      })),
      // Compact bloon tuples: [id, typeIdx, pathIdx, dist, hp, flags]
      bloons: this.bloons.map((b) => {
        const flags =
          (b.camo ? 1 : 0) |
          (b.regrow ? 2 : 0) |
          (b.frozen > 0 ? 4 : 0) |
          (b.permafrost ? 8 : 0) |
          (b.arcticSlow > 0 ? 16 : 0);
        return [
          b.id,
          getBloonIndex(b.type),
          b.pathIdx,
          Math.round(b.dist * 10) / 10,
          b.hp,
          flags,
        ];
      }),
      // Compact projectiles: [id, x, y, vx, vy, style, angle]
      projectiles: this.projectiles.slice(0, 120).map((p) => [
        p.id,
        Math.round(p.x),
        Math.round(p.y),
        Math.round(p.vx),
        Math.round(p.vy),
        p.style,
        Number(p.angle.toFixed(2)),
      ]),
      pickups: this.pickups.map((pk) => ({
        id: pk.id,
        x: Math.round(pk.x),
        y: Math.round(pk.y),
        value: pk.value,
        crate: pk.crate,
      })),
      events: this.consumeNetworkEvents(),
    };
  }

  /**
   * Apply authoritative host snapshot onto a client replica simulation.
   */
  applySnapshot(snap) {
    if (!snap) return;
    if (snap.mapId && snap.mapId !== this.mapId && MAPS[snap.mapId]) {
      this.mapId = snap.mapId;
      this.map = MAPS[this.mapId];
      this.paths = this.map.paths.map((wp) => new TrackPath(wp));
      this.riverPoints = this.map.riverStrip || null;
    }
    if (snap.difficultyId && DIFFICULTIES[snap.difficultyId]) {
      this.difficultyId = snap.difficultyId;
      this.difficulty = DIFFICULTIES[this.difficultyId];
    }

    this.tick = snap.tick;
    this.splitZones = Boolean(snap.splitZones);
    this.sharedCash = Boolean(snap.sharedCash);
    this.teamCash = typeof snap.teamCash === 'number'
      ? snap.teamCash
      : (snap.players?.[0]?.cash ?? 0);
    this.lives = snap.lives;
    this.maxLives = snap.maxLives;
    this.round = snap.round;
    this.winRound = snap.winRound;
    this.freeplay = snap.freeplay;
    this.waveActive = snap.waveActive;
    this.autoStart = snap.autoStart;
    this.speed = snap.speed;
    this.paused = snap.paused;
    this.status = snap.status;
    this._clientWaveProgress = snap.waveProgress || 0;
    this.players = snap.players;
    this.refreshTeamScaling();

    // Rebuild towers with computed stats
    this.towers = snap.towers.map((t) => ({
      ...t,
      stats: computeTowerStats(t.type, t.tierA, t.tierB),
    }));

    // Rebuild bloons with positions sampled directly from shared TrackPath
    this.bloons = snap.bloons.map((tuple) => {
      const [id, typeIdx, pathIdx, dist, hp, flags] = tuple;
      const type = getBloonByIndex(typeIdx);
      const def = BLOON_TYPES[type];
      const maxHp = Math.max(hp, this.getScaledBloonHp(def));
      const path = this.paths[pathIdx] || this.paths[0];
      const pos = path.sampleAtDistance(dist);
      return {
        id,
        type,
        origType: type,
        pathIdx,
        dist,
        x: pos.x,
        y: pos.y,
        angle: pos.angle,
        hp,
        maxHp,
        camo: Boolean(flags & 1),
        regrow: Boolean(flags & 2),
        frozen: (flags & 4) ? 0.5 : 0,
        permafrost: Boolean(flags & 8),
        arcticSlow: (flags & 16) ? 0.25 : 0,
        hitFlash: 0,
      };
    });

    this.projectiles = (snap.projectiles || []).map((p) => ({
      id: p[0],
      x: p[1],
      y: p[2],
      vx: p[3],
      vy: p[4],
      style: p[5],
      angle: p[6],
      spin: this.elapsedTime * 16,
    }));

    this.pickups = snap.pickups || [];

    // Replay visual & audio events
    if (Array.isArray(snap.events)) {
      for (const evt of snap.events) {
        this.events.push(evt);
        this.addVisualEffect(evt);
      }
    }
  }
}
