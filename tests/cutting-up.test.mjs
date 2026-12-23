import test from 'node:test';
import assert from 'node:assert/strict';

import {
  VEHICLES,
  MAPS,
  computeVehicleStats,
  getDefaultCustomization,
} from '../cutting-up/vehicles.js';
import {
  createInitialProfile,
  buyVehicle,
  buyOrEquipPart,
  recordRunResult,
  getLeaderboard,
} from '../cutting-up/storage.js';
import {
  CuttingUpSimulation,
  CRUISE_SPEED_KMH,
  MIN_BRAKE_SPEED_KMH,
} from '../cutting-up/simulation.js';

test('All 13 vehicles compute valid stock & upgraded stats across categories', () => {
  assert.equal(VEHICLES.length, 13);
  assert.equal(Object.keys(MAPS).length, 3);

  for (const v of VEHICLES) {
    const stock = computeVehicleStats(v.id, getDefaultCustomization(v.id));
    const tuned = computeVehicleStats(v.id, {
      ...getDefaultCustomization(v.id),
      exhaust: 'titanium',
      popsBangs: true,
      stage2: true,
      suspension: 'coilovers',
      groundEffects: true,
    });
    assert.ok(stock.hp === v.hp);
    assert.ok(tuned.hp > stock.hp, `${v.name} tuned HP should increase`);
    assert.ok(tuned.topSpeed > stock.topSpeed, `${v.name} tuned top speed should increase`);
    assert.ok(tuned.grip >= stock.grip && tuned.grip <= 100);
  }
});

test('Garage purchases, shared wheels, and 1,000,000 score Track RS unlock work cleanly', () => {
  const profile = createInitialProfile();
  assert.equal(profile.cash, 25000);
  assert.deepEqual(profile.ownedVehicles, ['hot_hatch']);

  // Cannot buy expensive Supercar with starter $25,000
  const failBuy = buyVehicle(profile, 'supercar');
  assert.equal(failBuy.ok, false);

  // Can buy Performance Exhaust ($8,000) for Hot Hatch
  const exhaustRes = buyOrEquipPart(profile, 'hot_hatch', 'exhaust', 'performance');
  assert.equal(exhaustRes.ok, true);
  assert.equal(exhaustRes.purchased, true);
  assert.equal(profile.cash, 17000);
  assert.equal(profile.customizations.hot_hatch.exhaust, 'performance');

  // Shared wheel style transfers across owned cars
  const wheelRes = buyOrEquipPart(profile, 'hot_hatch', 'wheelStyle', 'tuner6');
  assert.equal(wheelRes.ok, true);
  assert.ok(profile.sharedWheels.includes('tuner6'));

  // Recording a 1,050,000 score run unlocks Track RS automatically and ranks on leaderboard
  const outcome = recordRunResult(profile, {
    vehicleId: 'hot_hatch',
    map: 'city',
    traffic: 'twoway',
    weather: 'rain',
    distanceKm: 18.4,
    score: 1050000,
    cleanCuts: 112,
    topSpeedKmh: 274,
    cashEarned: 95000,
  });
  assert.equal(outcome.isNewBest, true);
  assert.equal(outcome.newlyUnlockedTrackRS, true);
  assert.ok(profile.ownedVehicles.includes('track_rs'));

  const board = getLeaderboard(profile, 'city');
  assert.equal(board[0].isPlayer, true);
  assert.equal(board[0].score, 1050000);
});

test('Longitudinal acceleration, multi-gear upshifting, braking floor, and Pops & Bangs events work', () => {
  const sim = new CuttingUpSimulation({
    seed: 42,
    map: 'city',
    traffic: 'oneway',
    weather: 'clear',
    vehicleId: 'hot_hatch',
    custom: { ...getDefaultCustomization('hot_hatch'), popsBangs: true, stage2: true },
  });
  // Clear traffic so we test clean open straightaway physics
  sim.traffic = [];
  sim.nextSpawnZ = 99999;

  const startKmh = sim.player.speedMs * 3.6;
  let shiftedUp = false;
  for (let i = 0; i < 360; i++) {
    sim.step(1 / 60, { throttle: true });
    for (const ev of sim.drainEvents()) {
      if (ev.type === 'shift' && ev.up) shiftedUp = true;
    }
  }
  const fastKmh = sim.player.speedMs * 3.6;
  assert.ok(fastKmh > startKmh + 80, `Expected acceleration above ${startKmh + 80}, got ${fastKmh}`);
  assert.ok(shiftedUp, 'Should upshift through gears under full throttle');

  // Lifting throttle at high RPM with Pops & Bangs emits pop + flame!
  sim.step(1 / 60, { throttle: false });
  const liftEvts = sim.drainEvents();
  assert.ok(liftEvts.some((e) => e.type === 'pop'), 'Pops & Bangs should fire on throttle lift');
  assert.ok(sim.player.flameTimer > 0, '3D exhaust flame timer should activate');

  // Heavy braking slows to MIN_BRAKE_SPEED_KMH without reversing
  for (let i = 0; i < 360; i++) sim.step(1 / 60, { brake: true });
  const brakedKmh = sim.player.speedMs * 3.6;
  assert.ok(brakedKmh >= MIN_BRAKE_SPEED_KMH - 0.5 && brakedKmh <= MIN_BRAKE_SPEED_KMH + 3);

  // Coasting smoothly returns toward CRUISE_SPEED_KMH
  for (let i = 0; i < 360; i++) sim.step(1 / 60, {});
  const cruiseKmh = sim.player.speedMs * 3.6;
  assert.ok(Math.abs(cruiseKmh - CRUISE_SPEED_KMH) < 4);
});

test('Clean Cuts, Lane Splits, Two-Way Oncoming 2x bonus, Rain 1.5x cash, and Crash detection work', () => {
  const sim = new CuttingUpSimulation({
    seed: 99,
    map: 'canyon',
    traffic: 'twoway',
    weather: 'rain',
    vehicleId: 'rotary',
  });
  sim.traffic = [];
  sim.nextSpawnZ = 99999;

  // Position player in oncoming lane and flank with 2 cars to trigger Clean Cut -> Lane Split!
  sim.player.x = -1.8;
  sim.player.speedMs = 190 / 3.6;
  sim.traffic.push(
    {
      id: 1, type: 'sedan', lane: 0, x: -4.4, targetX: -4.4, z: 10,
      speedMs: -22, isOncoming: true, width: 1.84, length: 4.35, height: 1.38,
      color: [0.5, 0.5, 0.5], cutAwarded: false, whooshed: false, laneChangeCooldown: 99, blinker: 0, blinkerTimer: 0,
    },
    {
      id: 2, type: 'suv', lane: 2, x: 0.85, targetX: 0.85, z: 16,
      speedMs: 22, isOncoming: false, width: 1.98, length: 4.72, height: 1.74,
      color: [0.3, 0.3, 0.4], cutAwarded: false, whooshed: false, laneChangeCooldown: 99, blinker: 0, blinkerTimer: 0,
    }
  );

  let sawCut = false;
  let sawSplit = false;
  for (let i = 0; i < 60; i++) {
    sim.step(1 / 60, { throttle: true });
    for (const ev of sim.drainEvents()) {
      if (ev.type === 'cut') sawCut = true;
      if (ev.type === 'split') sawSplit = true;
    }
  }
  assert.equal(sim.state, 'running');
  assert.equal(sim.inOncoming, true);
  assert.ok(sawCut, 'First tight pass should register a Clean Cut');
  assert.ok(sawSplit, 'Opposite-side close pass right after should register a gold Lane Split');
  assert.equal(sim.cleanCuts, 2);
  assert.ok(sim.multiplier >= 3);
  assert.equal(sim.weather.cashMult, 1.5);
  assert.ok(sim.getCashEarned() > 0);

  // Direct collision ends the run cleanly
  sim.traffic.push({
    id: 3, type: 'semi', lane: 1, x: sim.player.x, targetX: sim.player.x, z: sim.player.z + 5,
    speedMs: 0, isOncoming: false, width: 2.38, length: 11.4, height: 3.35,
    color: [0.8, 0.2, 0.2], cutAwarded: false, whooshed: false, laneChangeCooldown: 99, blinker: 0, blinkerTimer: 0,
  });
  for (let i = 0; i < 30; i++) {
    sim.step(1 / 60, { throttle: true });
    if (sim.state === 'crashed') break;
  }
  assert.equal(sim.state, 'crashed');
});

test('Traffic spawner guarantees open corridors and Demo Autopilot drives 10 seconds safely', () => {
  const sim = new CuttingUpSimulation({
    seed: 2026,
    map: 'alpine',
    traffic: 'oneway',
    weather: 'clear',
    vehicleId: 'hot_hatch',
    demoMode: true,
  });

  for (let f = 0; f < 600; f++) {
    sim.step(1 / 60, {});
    assert.equal(sim.state, 'running', 'Demo autopilot should never crash');
    assert.ok(Number.isFinite(sim.player.x) && Number.isFinite(sim.player.z));
  }
  assert.ok(sim.distanceM > 350, `Expected >350m traveled in 10s demo, got ${sim.distanceM.toFixed(1)}m`);
  assert.ok(sim.traffic.length >= 3, 'Traffic should continuously populate ahead');
});
