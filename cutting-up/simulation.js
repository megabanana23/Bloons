// Cutting Up Racer — Pure Deterministic Highway Traffic & Driving Physics Engine

import {
  VEHICLE_MAP,
  MAPS,
  TRAFFIC_MODES,
  WEATHERS,
  computeVehicleStats,
} from './vehicles.js';

export const LANE_WIDTH = 3.6;
export const CRUISE_SPEED_KMH = 104;
export const MIN_BRAKE_SPEED_KMH = 56;
export const COMBO_DURATION = 4.6;
export const MAX_MULTIPLIER = 15;
export const SPAWN_AHEAD_M = 285;
export const DESPAWN_BEHIND_M = -36;

export const TRAFFIC_ARCHETYPES = [
  {
    type: 'sedan',
    width: 1.84,
    length: 4.35,
    height: 1.38,
    speedMin: 76,
    speedMax: 108,
    colors: [
      [0.24, 0.34, 0.56],
      [0.72, 0.75, 0.80],
      [0.54, 0.18, 0.22],
      [0.22, 0.44, 0.36],
      [0.34, 0.36, 0.42],
    ],
    weight: 34,
  },
  {
    type: 'suv',
    width: 1.98,
    length: 4.72,
    height: 1.74,
    speedMin: 74,
    speedMax: 102,
    colors: [
      [0.18, 0.22, 0.30],
      [0.32, 0.36, 0.42],
      [0.64, 0.67, 0.72],
      [0.20, 0.30, 0.26],
    ],
    weight: 22,
  },
  {
    type: 'pickup',
    width: 1.98,
    length: 5.15,
    height: 1.72,
    speedMin: 72,
    speedMax: 98,
    colors: [
      [0.20, 0.48, 0.30],
      [0.58, 0.24, 0.18],
      [0.22, 0.34, 0.52],
      [0.78, 0.78, 0.80],
    ],
    weight: 16,
  },
  {
    type: 'van',
    width: 2.02,
    length: 5.10,
    height: 2.15,
    speedMin: 68,
    speedMax: 92,
    colors: [
      [0.82, 0.84, 0.88],
      [0.22, 0.26, 0.34],
      [0.24, 0.38, 0.56],
    ],
    weight: 12,
  },
  {
    type: 'box_truck',
    width: 2.26,
    length: 6.9,
    height: 2.85,
    speedMin: 62,
    speedMax: 84,
    colors: [
      [0.88, 0.68, 0.20],
      [0.82, 0.84, 0.88],
      [0.28, 0.52, 0.76],
    ],
    weight: 9,
  },
  {
    type: 'semi',
    width: 2.38,
    length: 11.4,
    height: 3.35,
    speedMin: 60,
    speedMax: 80,
    colors: [
      [0.76, 0.18, 0.20],
      [0.18, 0.38, 0.68],
      [0.80, 0.82, 0.86],
      [0.18, 0.50, 0.34],
    ],
    weight: 7,
  },
];

const RIVAL_PRESETS = [
  { name: 'Kuro', vehicleId: 'jdm', paint: [0.46, 0.20, 0.82], glow: [0.66, 0.33, 0.97], targetSpeed: 195 },
  { name: 'ApexV10', vehicleId: 'supercar', paint: [0.92, 0.69, 0.15], glow: [0.16, 0.88, 1.0], targetSpeed: 215 },
  { name: 'Shuto7', vehicleId: 'rotary', paint: [0.86, 0.16, 0.22], glow: [0.98, 0.57, 0.24], targetSpeed: 182 },
];

function createRng(seed = 1337) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getLaneCenters(trafficMode) {
  const count = trafficMode === 'twoway' ? 4 : 3;
  const centers = [];
  const half = (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    centers.push((i - half) * LANE_WIDTH);
  }
  return centers;
}

export class CuttingUpSimulation {
  constructor(options = {}) {
    this.seed = options.seed ?? Math.floor(Math.random() * 1e9);
    this.rng = createRng(this.seed);
    this.demoMode = Boolean(options.demoMode);
    this.rivalsEnabled = Boolean(options.rivalsEnabled);
    this.events = [];
    this.reset(options);
  }

  reset(options = {}) {
    this.mapId = options.map || this.mapId || 'city';
    this.trafficMode = options.traffic || this.trafficMode || 'oneway';
    this.weatherId = options.weather || this.weatherId || 'clear';
    this.vehicleId = options.vehicleId || this.vehicleId || 'hot_hatch';
    this.custom = options.custom || this.custom || {};
    if (options.demoMode !== undefined) this.demoMode = Boolean(options.demoMode);
    if (options.rivalsEnabled !== undefined) this.rivalsEnabled = Boolean(options.rivalsEnabled);
    if (options.seed !== undefined) {
      this.seed = options.seed;
      this.rng = createRng(this.seed);
    }

    this.map = MAPS[this.mapId] || MAPS.city;
    this.trafficCfg = TRAFFIC_MODES[this.trafficMode] || TRAFFIC_MODES.oneway;
    this.weather = WEATHERS[this.weatherId] || WEATHERS.clear;
    this.stats = computeVehicleStats(this.vehicleId, this.custom);
    this.laneCenters = getLaneCenters(this.trafficMode);
    this.roadHalfWidth = (this.laneCenters.length * LANE_WIDTH) * 0.5 + 0.55;
    this.barrierX = this.roadHalfWidth - 0.15;

    this.state = 'running'; // 'running' | 'paused' | 'crashed'
    this.elapsedTime = 0;
    this.distanceM = 0;
    this.score = 0;
    this.rawCash = 0;

    // Combo & near-miss tracking
    this.multiplier = 1;
    this.comboTimer = 0;
    this.cleanCuts = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.lastCutTime = -10;
    this.lastCutSide = 0;
    this.inOncoming = false;
    this.callouts = []; // { id, text, points, kind, age }
    this.nextCalloutId = 1;

    // Player state
    const startLane = this.trafficMode === 'twoway' ? 2 : 1;
    const startSpeedKmh = this.demoMode ? 168 : CRUISE_SPEED_KMH + 14;
    this.player = {
      x: this.laneCenters[startLane],
      z: 0,
      vx: 0,
      speedMs: startSpeedKmh / 3.6,
      yaw: 0,
      roll: 0,
      steerVisual: 0,
      braking: false,
      throttling: false,
      gear: 3,
      rpm: 3600,
      shiftFlash: false,
      shiftCutTimer: 0,
      flameTimer: 0,
      prevThrottle: false,
      scrapeTimer: 0,
      width: this.stats.dimensions.width,
      length: this.stats.dimensions.length,
      height: this.stats.dimensions.height,
    };

    // Stats tracking
    this.speedSumKmh = 0;
    this.speedSamples = 0;
    this.topSpeedKmh = startSpeedKmh;
    this.crashShake = 0;
    this.crashInfo = null;
    this.events = [];

    // Traffic & rivals
    this.traffic = [];
    this.nextTrafficId = 1;
    this.nextSpawnZ = 56;
    this.seedInitialTraffic();

    this.rivals = [];
    if (this.rivalsEnabled && !this.demoMode) {
      this.spawnRivals();
    }
  }

  seedInitialTraffic() {
    let z = 54;
    while (z < SPAWN_AHEAD_M) {
      this.trySpawnWaveAt(z);
      z += 28 + this.rng() * 24;
    }
    this.nextSpawnZ = z;
  }

  spawnRivals() {
    this.rivals = RIVAL_PRESETS.map((preset, idx) => {
      const forwardLanes = this.trafficMode === 'twoway' ? [2, 3] : [0, 1, 2];
      const laneIdx = forwardLanes[idx % forwardLanes.length];
      return {
        id: idx + 1,
        name: preset.name,
        vehicleId: preset.vehicleId,
        paint: preset.paint,
        glow: preset.glow,
        x: this.laneCenters[laneIdx],
        targetX: this.laneCenters[laneIdx],
        z: 24 + idx * 38,
        speedMs: preset.targetSpeed / 3.6,
        baseSpeedMs: preset.targetSpeed / 3.6,
        yaw: 0,
        width: 1.92,
        length: 4.5,
        height: 1.24,
        score: Math.round(1200 + idx * 2400),
      };
    });
  }

  pickArchetype() {
    let total = 0;
    for (const a of TRAFFIC_ARCHETYPES) total += a.weight;
    let r = this.rng() * total;
    for (const a of TRAFFIC_ARCHETYPES) {
      r -= a.weight;
      if (r <= 0) return a;
    }
    return TRAFFIC_ARCHETYPES[0];
  }

  isLaneClearAt(laneIdx, z, halfClearance) {
    const laneX = this.laneCenters[laneIdx];
    for (const car of this.traffic) {
      if (Math.abs(car.x - laneX) < LANE_WIDTH * 0.65 || Math.abs(car.targetX - laneX) < LANE_WIDTH * 0.65) {
        if (Math.abs(car.z - z) < halfClearance + car.length * 0.5) {
          return false;
        }
      }
    }
    return true;
  }

  wouldBlockAllLanes(candidateLane, z, candidateLength) {
    // Ensure at least ONE lane remains open inside a generous ±26m weaving corridor!
    const corridor = 26 + candidateLength * 0.5;
    let blockedCount = 0;
    for (let l = 0; l < this.laneCenters.length; l++) {
      if (l === candidateLane) {
        blockedCount++;
        continue;
      }
      if (!this.isLaneClearAt(l, z, corridor * 0.55)) {
        blockedCount++;
      }
    }
    return blockedCount >= this.laneCenters.length;
  }

  trySpawnWaveAt(baseZ) {
    const laneCount = this.laneCenters.length;
    const densityRoll = this.rng();
    // Spawn 1 or 2 cars per wave (never filling all lanes)
    const count = densityRoll < 0.44 ? 2 : 1;
    const order = [...Array(laneCount).keys()];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    let spawned = 0;
    for (const laneIdx of order) {
      if (spawned >= count) break;
      const arch = this.pickArchetype();
      const z = baseZ + (this.rng() - 0.5) * 14;
      const isOncoming = this.trafficMode === 'twoway' && laneIdx < this.trafficCfg.oncomingLanes;

      // Avoid putting semis right beside each other in tight waves
      const clearDist = arch.length * 0.6 + 19;
      if (!this.isLaneClearAt(laneIdx, z, clearDist)) continue;
      if (this.wouldBlockAllLanes(laneIdx, z, arch.length)) continue;

      const speedKmh = arch.speedMin + this.rng() * (arch.speedMax - arch.speedMin);
      const color = arch.colors[Math.floor(this.rng() * arch.colors.length)];

      this.traffic.push({
        id: this.nextTrafficId++,
        type: arch.type,
        lane: laneIdx,
        x: this.laneCenters[laneIdx],
        targetX: this.laneCenters[laneIdx],
        z,
        speedMs: (isOncoming ? -1 : 1) * (speedKmh / 3.6),
        isOncoming,
        width: arch.width,
        length: arch.length,
        height: arch.height,
        color,
        cutAwarded: false,
        whooshed: false,
        laneChangeCooldown: 3.5 + this.rng() * 6,
        blinker: 0, // -1 left, 0 off, +1 right
        blinkerTimer: 0,
      });
      spawned++;
    }
  }

  computeDemoInput() {
    const p = this.player;
    const lookAhead = Math.max(48, p.speedMs * 1.45);

    let bestLane = 0;
    let bestScore = -1e9;
    for (let l = 0; l < this.laneCenters.length; l++) {
      const lx = this.laneCenters[l];
      const isOncomingLane = this.trafficMode === 'twoway' && l < this.trafficCfg.oncomingLanes;
      let score = isOncomingLane ? -120 : 12;
      // Prefer moderate lane smoothness
      score -= Math.abs(lx - p.x) * 2.1;

      for (const car of this.traffic) {
        const dz = car.z - p.z;
        if (dz < -8 || dz > lookAhead) continue;
        const lateralDist = Math.abs(car.x - lx);
        if (lateralDist < (car.width + p.width) * 0.62) {
          const closingDist = Math.max(2, dz - (car.length + p.length) * 0.5);
          score -= 1800 / closingDist;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestLane = l;
      }
    }

    const targetX = this.laneCenters[bestLane];
    const diff = targetX - p.x;
    const steerAxis = Math.max(-1, Math.min(1, diff * 0.65));
    const desiredKmh = 165;
    return {
      throttle: p.speedMs * 3.6 < desiredKmh,
      brake: bestScore < -180 && p.speedMs * 3.6 > 120,
      left: false,
      right: false,
      steerAxis,
    };
  }

  getAvgSpeedKmh() {
    if (this.speedSamples === 0) return this.player.speedMs * 3.6;
    return this.speedSumKmh / this.speedSamples;
  }

  getAvgSpeedCashMult() {
    const avg = this.getAvgSpeedKmh();
    if (avg <= 120) return 1.0;
    return Number(Math.min(2.2, 1.0 + ((avg - 120) / 145) * 0.72).toFixed(2));
  }

  getCashEarned() {
    const avgMult = this.getAvgSpeedCashMult();
    const weatherMult = this.weather.cashMult;
    return Math.floor(this.rawCash * avgMult * weatherMult);
  }

  getSummary() {
    return {
      vehicleId: this.vehicleId,
      map: this.mapId,
      traffic: this.trafficMode,
      weather: this.weatherId,
      elapsedTime: this.elapsedTime,
      distanceKm: this.distanceM / 1000,
      score: Math.floor(this.score),
      cleanCuts: this.cleanCuts,
      bestStreak: this.bestStreak,
      avgSpeedKmh: this.getAvgSpeedKmh(),
      topSpeedKmh: this.topSpeedKmh,
      avgSpeedCashMult: this.getAvgSpeedCashMult(),
      weatherCashMult: this.weather.cashMult,
      cashEarned: this.getCashEarned(),
    };
  }

  drainEvents() {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  step(dt, rawInput = {}, controlSettings = {}) {
    if (this.state !== 'running') {
      if (this.crashShake > 0) this.crashShake = Math.max(0, this.crashShake - dt * 2.8);
      return;
    }

    const clampedDt = Math.min(dt, 0.05);
    const input = this.demoMode ? this.computeDemoInput() : rawInput;
    const p = this.player;

    // 1. Longitudinal speed, gears, RPM, exhaust pops
    const topMs = this.stats.topSpeed / 3.6;
    const cruiseMs = CRUISE_SPEED_KMH / 3.6;
    const minMs = MIN_BRAKE_SPEED_KMH / 3.6;
    const throttling = Boolean(input.throttle);
    const braking = Boolean(input.brake);

    p.throttling = throttling;
    p.braking = braking;

    // Pops & bangs on throttle lift at high RPM!
    if (p.prevThrottle && !throttling && p.rpm > this.stats.redlineRpm * 0.56) {
      if (this.custom.popsBangs) {
        p.flameTimer = 0.28;
        this.events.push({ type: 'pop', intensity: 1.0 });
      }
      this.events.push({ type: 'bov', intensity: 0.7 });
    }
    p.prevThrottle = throttling;

    if (p.shiftCutTimer > 0) p.shiftCutTimer = Math.max(0, p.shiftCutTimer - clampedDt);
    if (p.flameTimer > 0) p.flameTimer = Math.max(0, p.flameTimer - clampedDt);
    if (p.scrapeTimer > 0) p.scrapeTimer = Math.max(0, p.scrapeTimer - clampedDt);

    const speedRatio = Math.max(0, Math.min(1, p.speedMs / topMs));
    if (braking) {
      const brakePower = (16.5 + this.stats.grip * 0.09) * this.weather.gripMult;
      p.speedMs = Math.max(minMs, p.speedMs - brakePower * clampedDt);
    } else if (throttling) {
      // Realistic diminishing aero drag curve as we near top speed
      const aeroFactor = Math.max(0.14, 1 - Math.pow(speedRatio, 1.55) * 0.88);
      const shiftFactor = p.shiftCutTimer > 0 ? 0.35 : 1.0;
      const accel = this.stats.accel * aeroFactor * shiftFactor;
      p.speedMs = Math.min(topMs, p.speedMs + accel * clampedDt);
    } else {
      // Smooth auto-cruise behavior like Cutting Up Racer (~104 km/h)
      if (p.speedMs < cruiseMs) {
        p.speedMs = Math.min(cruiseMs, p.speedMs + 5.8 * clampedDt);
      } else {
        const coastDrag = 1.6 + speedRatio * 3.8;
        p.speedMs = Math.max(cruiseMs, p.speedMs - coastDrag * clampedDt);
      }
    }

    // Multi-gear computation
    const totalGears = this.stats.gears;
    const gearSpan = (topMs - 10) / totalGears;
    const rawGear = Math.min(totalGears, Math.max(1, Math.floor((p.speedMs - 6) / gearSpan) + 1));
    if (rawGear > p.gear) {
      p.shiftCutTimer = 0.12;
      if (this.custom.popsBangs) {
        p.flameTimer = 0.22;
        this.events.push({ type: 'pop', intensity: 0.85 });
      }
      this.events.push({ type: 'shift', gear: rawGear, up: true });
    } else if (rawGear < p.gear) {
      this.events.push({ type: 'shift', gear: rawGear, up: false });
    }
    p.gear = rawGear;

    const gearLow = 6 + (p.gear - 1) * gearSpan;
    const gearHigh = 6 + p.gear * gearSpan;
    const gearProgress = Math.max(0, Math.min(1.04, (p.speedMs - gearLow) / Math.max(1, gearHigh - gearLow)));
    const targetRpm = 2100 + gearProgress * (this.stats.redlineRpm - 2100);
    p.rpm += (targetRpm - p.rpm) * Math.min(1, clampedDt * 14);
    p.shiftFlash = p.rpm >= this.stats.redlineRpm * 0.90 && p.gear < totalGears;

    // 2. Lateral steering physics
    const sensitivity = controlSettings.steerSensitivity ?? 1.0;
    const linearity = controlSettings.steerLinearity ?? 1.25;
    let steerCmd = 0;
    if (typeof input.steerAxis === 'number' && Math.abs(input.steerAxis) > 0.01) {
      steerCmd = Math.max(-1, Math.min(1, input.steerAxis));
    } else {
      if (input.left) steerCmd -= 1;
      if (input.right) steerCmd += 1;
    }
    const shapedSteer = Math.sign(steerCmd) * Math.pow(Math.abs(steerCmd), linearity);
    p.steerVisual += (shapedSteer - p.steerVisual) * Math.min(1, clampedDt * 14);

    // Grip & wet weather affect snappy turn-in and max lateral velocity
    const gripFactor = (0.72 + (this.stats.grip / 100) * 0.48) * this.weather.gripMult;
    const bikeAgility = this.stats.isBike ? 1.18 : 1.0;
    const speedAuthority = 0.72 + Math.min(0.45, speedRatio * 0.48);
    const targetVx = shapedSteer * 10.6 * gripFactor * bikeAgility * sensitivity * speedAuthority;
    const lateralResponse = (this.weather.gripMult < 0.95 ? 7.4 : 11.2) * (0.75 + (this.stats.grip / 100) * 0.45);
    p.vx += (targetVx - p.vx) * Math.min(1, clampedDt * lateralResponse);

    p.x += p.vx * clampedDt;
    const dz = p.speedMs * clampedDt;
    p.z += dz;

    // Chassis yaw & roll (bikes lean deeply into turns!)
    const targetYaw = (p.vx / Math.max(18, p.speedMs)) * 0.65;
    p.yaw += (targetYaw - p.yaw) * Math.min(1, clampedDt * 12);
    const rollSign = this.stats.isBike ? -0.042 : 0.009;
    const targetRoll = p.vx * rollSign;
    p.roll += (targetRoll - p.roll) * Math.min(1, clampedDt * 10);

    // Guardrail containment with scrape feedback
    const maxLat = this.barrierX - p.width * 0.52;
    if (p.x < -maxLat) {
      p.x = -maxLat;
      if (p.vx < -1.2) {
        p.vx = 0.8;
        p.speedMs = Math.max(minMs, p.speedMs * 0.975);
        p.scrapeTimer = 0.16;
        this.events.push({ type: 'scrape', side: -1 });
      }
    } else if (p.x > maxLat) {
      p.x = maxLat;
      if (p.vx > 1.2) {
        p.vx = -0.8;
        p.speedMs = Math.max(minMs, p.speedMs * 0.975);
        p.scrapeTimer = 0.16;
        this.events.push({ type: 'scrape', side: 1 });
      }
    }

    // 3. Distance, speed stats, oncoming check & passive scoring
    const speedKmh = p.speedMs * 3.6;
    this.elapsedTime += clampedDt;
    this.distanceM += dz;
    this.speedSumKmh += speedKmh;
    this.speedSamples += 1;
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = speedKmh;

    this.inOncoming = this.trafficMode === 'twoway' && p.x < -0.15;
    const oncomingMult = this.inOncoming ? this.trafficCfg.oncomingBonus : 1.0;

    if (!this.demoMode) {
      const passiveSpeedFactor = Math.max(0.4, speedKmh / 100);
      const passivePts = dz * 0.62 * passiveSpeedFactor * oncomingMult * (1 + (this.multiplier - 1) * 0.14);
      this.score += passivePts;
      this.rawCash += passivePts * 0.032;
    }

    // Combo decay timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - clampedDt);
      if (this.comboTimer === 0) {
        this.multiplier = 1;
        this.streak = 0;
      }
    }

    // Age callouts
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].age += clampedDt;
      if (this.callouts[i].age > 2.4) this.callouts.splice(i, 1);
    }

    // 4. Advance traffic, lane changes & spawn new waves
    this.updateTraffic(clampedDt, speedKmh, oncomingMult);

    // 5. Update optional highway rivals
    if (this.rivals.length > 0) {
      this.updateRivals(clampedDt);
    }
  }

  updateTraffic(dt, playerSpeedKmh, oncomingMult) {
    const p = this.player;
    const minFwdLane = this.trafficMode === 'twoway' ? this.trafficCfg.oncomingLanes : 0;

    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const car = this.traffic[i];
      car.z += car.speedMs * dt;

      // Occasional forward traffic lane change with turn blinker preview
      if (!car.isOncoming && !this.demoMode) {
        car.laneChangeCooldown -= dt;
        const relZ = car.z - p.z;
        if (car.blinker !== 0) {
          car.blinkerTimer -= dt;
          if (car.blinkerTimer <= 0) {
            const nextLane = car.lane + car.blinker;
            if (
              nextLane >= minFwdLane
              && nextLane < this.laneCenters.length
              && relZ > 22
              && this.isLaneClearAt(nextLane, car.z, car.length * 0.8 + 14)
            ) {
              car.lane = nextLane;
              car.targetX = this.laneCenters[nextLane];
            }
            car.blinker = 0;
            car.laneChangeCooldown = 5 + this.rng() * 6;
          }
        } else if (car.laneChangeCooldown <= 0 && relZ > 45 && relZ < 155) {
          const dir = this.rng() < 0.5 ? -1 : 1;
          const nextLane = car.lane + dir;
          if (
            nextLane >= minFwdLane
            && nextLane < this.laneCenters.length
            && this.isLaneClearAt(nextLane, car.z, car.length * 0.8 + 16)
            && !this.wouldBlockAllLanes(nextLane, car.z, car.length)
          ) {
            car.blinker = dir;
            car.blinkerTimer = 1.05;
          } else {
            car.laneChangeCooldown = 3.5 + this.rng() * 4;
          }
        }
      }

      if (Math.abs(car.targetX - car.x) > 0.01) {
        const diff = car.targetX - car.x;
        car.x += Math.sign(diff) * Math.min(Math.abs(diff), 2.5 * dt);
      }

      // Despawn behind camera
      if (car.z - p.z < DESPAWN_BEHIND_M) {
        this.traffic.splice(i, 1);
        continue;
      }

      // Collision check (slightly forgiving inner box so razor-thin cuts feel amazing!)
      const dx = Math.abs(p.x - car.x);
      const dz = Math.abs(p.z - car.z);
      const hitHalfX = (p.width + car.width) * 0.42;
      const hitHalfZ = (p.length + car.length) * 0.43;

      if (dx < hitHalfX && dz < hitHalfZ) {
        if (this.demoMode) {
          // Never crash in live menu background — gently phase traffic car out of the way
          this.traffic.splice(i, 1);
          continue;
        }
        this.state = 'crashed';
        this.crashShake = 1.0;
        this.crashInfo = { carType: car.type, speedKmh: playerSpeedKmh };
        this.events.push({ type: 'crash', speedKmh: playerSpeedKmh });
        return;
      }

      // Doppler whoosh when passing close at speed
      if (!car.whooshed && car.z < p.z + 2.5 && car.z > p.z - 6 && dx < 4.2 && playerSpeedKmh > 110) {
        car.whooshed = true;
        this.events.push({ type: 'whoosh', intensity: Math.min(1, playerSpeedKmh / 280), oncoming: car.isOncoming });
      }

      // Clean Cut & Lane Split Detection!
      if (!this.demoMode && !car.cutAwarded && p.z > car.z + car.length * 0.15) {
        const lateralGap = dx - (p.width + car.width) * 0.5;
        if (lateralGap <= 1.65 && playerSpeedKmh >= 95) {
          car.cutAwarded = true;
          this.awardCleanCut(car, lateralGap, playerSpeedKmh, oncomingMult);
        }
      }
    }

    // Spawn ahead continuously
    while (this.nextSpawnZ < p.z + SPAWN_AHEAD_M) {
      this.trySpawnWaveAt(this.nextSpawnZ);
      // Gradually tighten spacing slightly as speed & distance climb
      const speedTighten = Math.min(9, (playerSpeedKmh - 100) * 0.032);
      const distTighten = Math.min(5, (this.distanceM / 1000) * 0.45);
      const gap = Math.max(21, 35 - speedTighten - distTighten) + this.rng() * 19;
      this.nextSpawnZ += gap;
    }
  }

  awardCleanCut(car, lateralGap, speedKmh, oncomingMult) {
    const p = this.player;
    const side = Math.sign(car.x - p.x) || 1;
    const closeness = Math.max(0.2, 1 - Math.max(0, lateralGap) / 1.65);

    // Check if threading cleanly between two cars (opposite sides within 0.60s!)
    const isSplit = (this.elapsedTime - this.lastCutTime) <= 0.60 && side !== this.lastCutSide;

    this.cleanCuts += 1;
    this.streak += 1;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    this.multiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.streak / 1));
    this.comboTimer = COMBO_DURATION;
    this.lastCutTime = this.elapsedTime;
    this.lastCutSide = side;

    const base = isSplit ? 240 : 120;
    const speedFactor = 0.8 + (speedKmh / 180);
    const tightnessBonus = 1 + closeness * 0.55;
    const cutOncoming = car.isOncoming ? 2.0 : oncomingMult;
    const points = Math.round(base * speedFactor * tightnessBonus * cutOncoming * this.multiplier);

    this.score += points;
    this.rawCash += points * 0.135;

    const kind = isSplit ? 'split' : (car.isOncoming ? 'oncoming' : 'cut');
    const text = isSplit
      ? `SPLIT +${points}`
      : (car.isOncoming ? `ONCOMING CUT +${points}` : `CLEAN CUT +${points}`);

    this.callouts.unshift({
      id: this.nextCalloutId++,
      text,
      points,
      kind,
      age: 0,
    });
    if (this.callouts.length > 3) this.callouts.length = 3;

    this.events.push({
      type: isSplit ? 'split' : 'cut',
      points,
      multiplier: this.multiplier,
      streak: this.streak,
    });
  }

  updateRivals(dt) {
    const p = this.player;
    const forwardLanes = this.trafficMode === 'twoway' ? [2, 3] : [0, 1, 2];

    for (const rival of this.rivals) {
      // Rubber-band gently so rivals stay visible and competitive around the player
      const dz = rival.z - p.z;
      let desired = rival.baseSpeedMs;
      if (dz < -40) desired = Math.max(desired, p.speedMs + 14);
      else if (dz > 130) desired = Math.min(desired, p.speedMs - 8);
      rival.speedMs += (desired - rival.speedMs) * Math.min(1, dt * 1.5);
      rival.z += rival.speedMs * dt;
      rival.score += Math.round(rival.speedMs * dt * 2.2);

      // Avoid traffic ahead cleanly
      let chosenX = rival.targetX;
      let blocked = false;
      for (const car of this.traffic) {
        const cdz = car.z - rival.z;
        if (cdz > 0 && cdz < 46 && Math.abs(car.x - chosenX) < 2.2) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        for (const lIdx of forwardLanes) {
          const lx = this.laneCenters[lIdx];
          if (Math.abs(lx - chosenX) < 0.5) continue;
          const free = !this.traffic.some((c) => {
            const cdz = c.z - rival.z;
            return cdz > -12 && cdz < 48 && Math.abs(c.x - lx) < 2.2;
          });
          if (free) {
            rival.targetX = lx;
            break;
          }
        }
      }
      const diff = rival.targetX - rival.x;
      const vx = Math.max(-6, Math.min(6, diff * 4.2));
      rival.x += vx * dt;
      rival.yaw = (vx / Math.max(20, rival.speedMs)) * 0.5;
    }
  }
}
