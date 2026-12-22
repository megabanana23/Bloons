import test from 'node:test';
import assert from 'node:assert/strict';

import { GameSimulation, PLAYER_COLORS } from '../js/engine/simulation.js';
import { BLOON_TYPES, canDamageBloon } from '../js/config/bloons.js';
import { TOWER_LIST, computeTowerStats } from '../js/config/towers.js';
import { MAP_LIST } from '../js/config/maps.js';
import { getRoundSpawns } from '../js/config/rounds.js';

test('All maps initialize valid smooth paths and obstacles', () => {
  for (const mapId of MAP_LIST) {
    const sim = new GameSimulation({ mapId, difficultyId: 'medium' });
    assert.ok(sim.paths.length >= 1, `${mapId} has at least 1 path`);
    for (const p of sim.paths) {
      assert.ok(p.totalLength > 800, `${mapId} path length is substantial (${p.totalLength})`);
      const mid = p.sampleAtDistance(p.totalLength * 0.5);
      assert.ok(Number.isFinite(mid.x) && Number.isFinite(mid.y));
    }
  }
});

test('Tower placement blocks track collisions, water, and overlaps, and succeeds on open grass', () => {
  const sim = new GameSimulation({ mapId: 'meadow', difficultyId: 'medium' });
  const p1 = sim.players[0].id;

  // Directly on meadow track segment (y=120, x=120) -> blocked
  const onTrack = sim.canPlaceTower('dart', 120, 120, p1);
  assert.equal(onTrack.ok, false);
  assert.match(onTrack.reason, /track/i);

  // Directly in pond (112, 475) -> blocked
  const onPond = sim.canPlaceTower('dart', 112, 475, p1);
  assert.equal(onPond.ok, false);

  // Open grass near bend (330, 260) -> valid
  const placed = sim.placeTower('dart', 330, 260, p1);
  assert.equal(placed.ok, true);
  assert.equal(sim.towers.length, 1);
  assert.equal(sim.players[0].cash, 650 - 200);

  // Overlapping existing tower -> blocked
  const overlap = sim.canPlaceTower('dart', 335, 262, p1);
  assert.equal(overlap.ok, false);
  assert.match(overlap.reason, /overlap/i);
});

test('Bloon immunities, camo, and multi-layer damage carryover behave accurately', () => {
  const lead = { type: 'lead', camo: false, frozen: 0 };
  assert.equal(canDamageBloon(lead, 'sharp', false), false);
  assert.equal(canDamageBloon(lead, 'explosion', false), true);
  assert.equal(canDamageBloon(lead, 'plasma', false), true);

  const black = { type: 'black', camo: false, frozen: 0 };
  assert.equal(canDamageBloon(black, 'explosion', false), false);
  assert.equal(canDamageBloon(black, 'sharp', false), true);

  const camoGreen = { type: 'green', camo: true, frozen: 0 };
  assert.equal(canDamageBloon(camoGreen, 'sharp', false), false);
  assert.equal(canDamageBloon(camoGreen, 'sharp', true), true);

  // Multi-damage carryover: 3 dmg completely pops a Green -> Blue -> Red in one hit
  const sim = new GameSimulation({ mapId: 'meadow' });
  sim.players[0].cash = 2000;
  const { tower } = sim.placeTower('sniper', 330, 260, sim.players[0].id);
  const b = sim.spawnBloon('green', 0, 100);
  sim.damageBloon(b, 3, 'normal', tower);
  assert.equal(sim.bloons.length, 0);
  assert.equal(tower.pops, 3);
});

test('Tower upgrades enforce classic 3-2 crosspath lock and update stats', () => {
  const sim = new GameSimulation({ mapId: 'meadow' });
  const p1 = sim.players[0];
  p1.cash = 10000;
  const { tower } = sim.placeTower('dart', 330, 260, p1.id);

  assert.equal(sim.upgradeTower(tower.id, 'a', p1.id).ok, true);
  assert.equal(sim.upgradeTower(tower.id, 'a', p1.id).ok, true);
  assert.equal(sim.upgradeTower(tower.id, 'a', p1.id).ok, true);
  assert.equal(tower.tierA, 3);
  assert.equal(tower.stats.camo, true);
  assert.equal(tower.stats.multishot, 3);

  // Crosspath B can reach tier 2, then tier 3 is locked
  assert.equal(sim.upgradeTower(tower.id, 'b', p1.id).ok, true);
  assert.equal(sim.upgradeTower(tower.id, 'b', p1.id).ok, true);
  const blockedCross = sim.upgradeTower(tower.id, 'b', p1.id);
  assert.equal(blockedCross.ok, false);
  assert.match(blockedCross.reason, /locked/i);

  // Sell refunds 75% of totalSpent
  const cashBeforeSell = p1.cash;
  const expectedRefund = Math.round(tower.totalSpent * 0.75);
  const sellRes = sim.sellTower(tower.id, p1.id);
  assert.equal(sellRes.ok, true);
  assert.equal(sellRes.refund, expectedRefund);
  assert.equal(p1.cash, cashBeforeSell + expectedRefund);
});

test('Round 1 plays through to victory with placed towers and grants round bonus', () => {
  const sim = new GameSimulation({ mapId: 'meadow', difficultyId: 'medium' });
  const p1 = sim.players[0];
  // Place two Dart Monkeys covering the first bend
  assert.equal(sim.placeTower('dart', 180, 180, p1.id).ok, true);
  assert.equal(sim.placeTower('dart', 300, 180, p1.id).ok, true);
  assert.equal(sim.startNextRound(), true);
  assert.equal(sim.waveActive, true);

  // Step 40 seconds of sim time
  for (let i = 0; i < 40 * 60; i++) {
    sim.stepFixed(1 / 60);
    if (!sim.waveActive) break;
  }

  assert.equal(sim.waveActive, false, 'Round 1 should clear completely');
  assert.equal(sim.lives, 100, 'No bloons should leak on Round 1');
  assert.ok(p1.pops >= 16, 'All 16 red bloons popped');
  assert.ok(p1.cash > 350, 'Pop cash + end-of-round bonus awarded');
});

test('Multiplayer Split Zones, Cash Transfer, and Host->Client Snapshot Sync work accurately', () => {
  const hostSim = new GameSimulation({
    mapId: 'meadow',
    difficultyId: 'medium',
    splitZones: true,
    players: [
      { id: 'host', name: 'Alice', color: PLAYER_COLORS[0] },
      { id: 'guest', name: 'Bob', color: PLAYER_COLORS[1] },
    ],
  });

  // In 2-player Split Zones: P1 owns left half (x < 480), P2 owns right half (x >= 480)
  assert.equal(hostSim.canPlaceTower('dart', 180, 180, 'host').ok, true);
  assert.equal(hostSim.canPlaceTower('dart', 620, 240, 'host').ok, false);
  assert.equal(hostSim.canPlaceTower('dart', 620, 240, 'guest').ok, true);
  assert.equal(hostSim.canPlaceTower('dart', 180, 180, 'guest').ok, false);

  assert.equal(hostSim.placeTower('dart', 180, 180, 'host').ok, true);
  assert.equal(hostSim.placeTower('tack', 620, 240, 'guest').ok, true);

  // Guest cannot sell Host's tower
  const hostTowerId = hostSim.towers[0].id;
  assert.equal(hostSim.sellTower(hostTowerId, 'guest').ok, false);

  // Cash gifting
  const hostCashBefore = hostSim.getPlayer('host').cash;
  const guestCashBefore = hostSim.getPlayer('guest').cash;
  const transfer = hostSim.sendCash('host', 'guest', 100);
  assert.equal(transfer.ok, true);
  assert.equal(hostSim.getPlayer('host').cash, hostCashBefore - 100);
  assert.equal(hostSim.getPlayer('guest').cash, guestCashBefore + 100);

  // Start wave and snapshot sync to a client replica
  hostSim.startNextRound();
  for (let i = 0; i < 90; i++) hostSim.stepFixed(1 / 60);

  const snapshot = hostSim.serializeSnapshot();
  const clientSim = new GameSimulation({
    mapId: 'meadow',
    difficultyId: 'medium',
    splitZones: true,
    isClientReplica: true,
    players: hostSim.players,
  });
  clientSim.applySnapshot(snapshot);

  assert.equal(clientSim.round, hostSim.round);
  assert.equal(clientSim.towers.length, hostSim.towers.length);
  assert.equal(clientSim.bloons.length, hostSim.bloons.length);
  assert.equal(clientSim.players[1].cash, Math.floor(hostSim.players[1].cash));

  // Verify client interpolation advances bloons smoothly without crashing
  const beforeDist = clientSim.bloons[0]?.dist ?? 0;
  clientSim.update(0.05);
  if (clientSim.bloons.length > 0) {
    assert.ok(clientSim.bloons[0].dist > beforeDist);
  }
});

test('Kicking a player removes them, transfers towers to host, and redistributes cash', () => {
  const sim = new GameSimulation({
    mapId: 'meadow',
    difficultyId: 'medium',
    splitZones: true,
    players: [
      { id: 'host', name: 'Alice', color: PLAYER_COLORS[0] },
      { id: 'g1', name: 'Bob', color: PLAYER_COLORS[1] },
      { id: 'g2', name: 'Cara', color: PLAYER_COLORS[2] },
    ],
  });

  // Host cannot be removed
  assert.equal(sim.removePlayer('host').ok, false);

  // Bob places a tower in his center third zone (x=480)
  const bobTowerRes = sim.placeTower('dart', 410, 260, 'g1');
  assert.equal(bobTowerRes.ok, true);
  const bobTower = bobTowerRes.tower;
  const bobCashBefore = Math.floor(sim.getPlayer('g1').cash);
  const hostCashBefore = sim.getPlayer('host').cash;
  const caraCashBefore = sim.getPlayer('g2').cash;

  // Kick Bob
  const kickRes = sim.removePlayer('g1');
  assert.equal(kickRes.ok, true);
  assert.equal(sim.players.length, 2);
  assert.equal(sim.getPlayer('g1'), null);

  // Bob's tower now belongs to Alice (Host) and Alice can upgrade it
  assert.equal(bobTower.ownerId, 'host');
  assert.equal(bobTower.ownerColor, PLAYER_COLORS[0]);
  assert.equal(sim.upgradeTower(bobTower.id, 'a', 'host').ok, true);

  // Bob's unspent cash was split evenly between Alice and Cara
  const totalAdded =
    (sim.getPlayer('host').cash + sim.getUpgradeCost('dart', 'a', 0) - hostCashBefore) +
    (sim.getPlayer('g2').cash - caraCashBefore);
  assert.equal(totalAdded, bobCashBefore);

  // Event emitted
  const events = sim.consumeEvents();
  assert.ok(events.some((e) => e.type === 'playerKicked' && e.name === 'Bob'));
});

test('Shared Cash Pool mode shares one team bank across all players without duplication exploits', () => {
  const hostSim = new GameSimulation({
    mapId: 'meadow',
    difficultyId: 'medium',
    sharedCash: true,
    players: [
      { id: 'host', name: 'Alice', color: PLAYER_COLORS[0] },
      { id: 'guest', name: 'Bob', color: PLAYER_COLORS[1] },
    ],
  });

  const startPool = hostSim.teamCash;
  assert.equal(startPool, 815); // 650 * 1.25 rounded to $5
  assert.equal(hostSim.getPlayerCash('host'), startPool);
  assert.equal(hostSim.getPlayerCash('guest'), startPool);

  const dartCost = hostSim.getTowerCost('dart');
  const tackCost = hostSim.getTowerCost('tack');

  // Alice places Dart Monkey -> BOTH see teamCash drop by dartCost
  assert.equal(hostSim.placeTower('dart', 180, 180, 'host').ok, true);
  assert.equal(hostSim.teamCash, startPool - dartCost);
  assert.equal(hostSim.getPlayerCash('guest'), startPool - dartCost);

  // Bob places Tack Shooter -> BOTH see teamCash drop by tackCost
  const tackRes = hostSim.placeTower('tack', 300, 180, 'guest');
  assert.equal(tackRes.ok, true);
  assert.equal(hostSim.teamCash, startPool - dartCost - tackCost);
  assert.equal(hostSim.getPlayerCash('host'), startPool - dartCost - tackCost);

  // Cash gifting is disabled in Shared Pool
  assert.equal(hostSim.sendCash('host', 'guest', 100).ok, false);

  // Popping bloons adds scaled pop cash directly to team pool while tracking individual pops
  const b = hostSim.spawnBloon('green', 0, 100);
  hostSim.damageBloon(b, 3, 'normal', tackRes.tower);
  assert.equal(hostSim.getPlayer('guest').pops, 3);
  assert.equal(hostSim.getPlayer('host').pops, 0);
  const expectedPopCash = 3 * hostSim.teamScale.cashPerPopMult;
  assert.ok(Math.abs(hostSim.teamCash - (startPool - dartCost - tackCost + expectedPopCash)) < 1e-6);

  // Kicking Bob must NOT duplicate team cash!
  const beforeKickPool = hostSim.teamCash;
  assert.equal(hostSim.removePlayer('guest').ok, true);
  assert.equal(hostSim.teamCash, beforeKickPool);
  assert.equal(hostSim.getPlayerCash('host'), beforeKickPool);

  // Snapshot sync preserves sharedCash & teamCash
  const snap = hostSim.serializeSnapshot();
  const clientSim = new GameSimulation({
    mapId: 'meadow',
    difficultyId: 'medium',
    sharedCash: false,
    isClientReplica: true,
    players: hostSim.players,
  });
  clientSim.applySnapshot(snap);
  assert.equal(clientSim.sharedCash, true);
  assert.equal(clientSim.teamCash, Math.floor(beforeKickPool));
});

test('Team matches scale difficulty strictly harder across 1P, 2P, 3P, and 4P squads', () => {
  const mkPlayers = (n) =>
    Array.from({ length: n }, (_, i) => ({
      id: `p${i + 1}`,
      name: `P${i + 1}`,
      color: PLAYER_COLORS[i % PLAYER_COLORS.length],
    }));

  const sims = [1, 2, 3, 4].map((n) => new GameSimulation({
    mapId: 'meadow',
    difficultyId: 'medium',
    players: mkPlayers(n),
  }));

  // 1. Lives decrease as squad size increases (100 -> 90 -> 80 -> 75)
  assert.deepEqual(sims.map((s) => s.lives), [100, 90, 80, 75]);

  // 2. Tower costs scale upward ($200 -> $210 -> $220 -> $230)
  assert.deepEqual(sims.map((s) => s.getTowerCost('dart')), [200, 210, 220, 230]);

  // 3. Boss (MOAB) & Ceramic HP scale upward with team size
  const moabHps = sims.map((s) => s.spawnBloon('moab', 0, 0).hp);
  const ceramHps = sims.map((s) => s.spawnBloon('ceramic', 0, 0).hp);
  assert.deepEqual(moabHps, [200, 270, 350, 440]);
  assert.deepEqual(ceramHps, [10, 14, 18, 22]);

  // 4. Bloon movement speed strictly increases with team size
  const dists = sims.map((s) => {
    const red = s.spawnBloon('red', 0, 0);
    s.stepFixed(1.0);
    return red.dist;
  });
  assert.ok(dists[0] < dists[1] && dists[1] < dists[2] && dists[2] < dists[3]);

  // 5. Wave bloon density (R1) and MOAB count (R40) scale strictly upward
  const r1Counts = [1, 2, 3, 4].map((n) => getRoundSpawns(1, 1, n).length);
  assert.deepEqual(r1Counts, [16, 21, 26, 30]);
  const r40Moabs = [1, 2, 3, 4].map(
    (n) => getRoundSpawns(40, 1, n).filter((e) => e.type === 'moab').length
  );
  assert.deepEqual(r40Moabs, [1, 2, 3, 4]);
});

test('All 8 tower definitions compute valid upgrade stats across all tiers and rounds generate cleanly past 40', () => {
  for (const typeId of TOWER_LIST) {
    for (let a = 0; a <= 3; a++) {
      for (let b = 0; b <= 3; b++) {
        if (a === 3 && b === 3) continue;
        const st = computeTowerStats(typeId, a, b);
        assert.ok(Number.isFinite(st.range) && st.range > 0);
      }
    }
  }
  const r40 = getRoundSpawns(40, 2);
  assert.ok(r40.some((s) => s.type === 'moab'));
  const r50 = getRoundSpawns(50, 2);
  assert.ok(r50.length > 20 && r50.some((s) => s.type === 'moab'));
});
