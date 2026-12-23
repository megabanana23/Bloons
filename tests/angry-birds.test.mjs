import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AngryBirdsSimulation,
  SLING_X,
  SLING_Y,
  MAX_PULL,
  UNUSED_BIRD_BONUS,
} from '../angry-birds/simulation.js';
import { LEVELS, WORLDS } from '../angry-birds/levels.js';
import { BIRD_TYPES } from '../angry-birds/birds.js';

test('All 12 levels stand completely stable under live gravity with zero self-destruction', () => {
  assert.equal(LEVELS.length, 12);
  assert.equal(WORLDS.length, 3);

  for (const lv of LEVELS) {
    const sim = new AngryBirdsSimulation(lv.id);
    const initialPigs = sim.getRemainingPigs();
    const initialBlocks = sim.world.bodies.filter((b) => b.kind === 'block').length;
    assert.ok(initialPigs >= 2, `Level ${lv.id} should have at least 2 pigs`);
    assert.ok(initialBlocks >= 6, `Level ${lv.id} should have a real structure`);
    assert.ok(lv.birds.length >= 3, `Level ${lv.id} should have at least 3 birds`);

    // Wake every rigid body and step 180 frames (3 seconds) without firing a shot!
    sim.world.wakeAll();
    for (let f = 0; f < 180; f++) {
      sim.step(1 / 60);
    }

    for (const b of sim.world.bodies) {
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), `Level ${lv.id} body ${b.id} has finite coords`);
    }
    assert.equal(
      sim.getRemainingPigs(),
      initialPigs,
      `Level ${lv.id} (${lv.name}) lost a pig while idle!`
    );
    assert.equal(
      sim.blocksBroken,
      0,
      `Level ${lv.id} (${lv.name}) broke ${sim.blocksBroken} blocks while idle!`
    );
  }
});

test('Slingshot clamping, ballistic trajectory preview, and launch physics stay accurate', () => {
  const sim = new AngryBirdsSimulation(1);
  // Attempting to pull past MAX_PULL clamps cleanly
  sim.setPull(-400, 300);
  const pullDist = Math.hypot(sim.pullX, sim.pullY);
  assert.ok(pullDist <= MAX_PULL + 0.01);

  // Pull too weakly cancels instead of launching
  assert.equal(sim.launch(-5, 4), false);
  assert.equal(sim.state, 'aiming');

  // Compare predicted trajectory point against simulated bird flight at t = 0.5s
  const dx = -85;
  const dy = 55;
  const preview = sim.getTrajectoryPoints(dx, dy, 10, 0.05);
  assert.equal(preview.length, 10);
  const predicted = preview[9]; // after 0.50s

  assert.equal(sim.launch(dx, dy), true);
  assert.equal(sim.state, 'flying');
  for (let i = 0; i < 30; i++) {
    sim.step(1 / 60);
  }
  const bird = sim.activeBirds[0];
  assert.ok(bird, 'Bird should still be flying at 0.5s');
  const err = Math.hypot(bird.x - predicted.x, bird.y - predicted.y);
  assert.ok(err < 12, `Trajectory preview error too high: ${err.toFixed(2)}px`);
});

test('All 5 bird mid-air abilities work accurately', () => {
  // 1. Chuck (Yellow): Supersonic Dash accelerates bird sharply
  const simChuck = new AngryBirdsSimulation(2);
  assert.equal(simChuck.currentBirdType, 'yellow');
  simChuck.launch(-70, 50);
  for (let i = 0; i < 12; i++) simChuck.step(1 / 60);
  const speedBefore = Math.hypot(simChuck.activeBirds[0].vx, simChuck.activeBirds[0].vy);
  assert.equal(simChuck.activateAbility(), true);
  const speedAfter = Math.hypot(simChuck.activeBirds[0].vx, simChuck.activeBirds[0].vy);
  assert.ok(speedAfter > speedBefore * 1.35, `Chuck should accelerate (${speedBefore} -> ${speedAfter})`);

  // 2. The Blues (Blue): Splits into 3 distinct flying birds
  const simBlues = new AngryBirdsSimulation(3);
  assert.equal(simBlues.currentBirdType, 'blue');
  simBlues.launch(-80, 55);
  for (let i = 0; i < 15; i++) simBlues.step(1 / 60);
  assert.equal(simBlues.activeBirds.length, 1);
  assert.equal(simBlues.activateAbility(), true);
  assert.equal(simBlues.activeBirds.length, 3);

  // 3. Bomb (Black): Detonates manually and triggers explosion event + shockwave
  const simBomb = new AngryBirdsSimulation(5);
  assert.equal(simBomb.currentBirdType, 'black');
  simBomb.launch(-85, 45);
  for (let i = 0; i < 20; i++) simBomb.step(1 / 60);
  simBomb.drainEvents();
  assert.equal(simBomb.activateAbility(), true);
  const bombEvts = simBomb.drainEvents();
  assert.ok(bombEvts.some((e) => e.type === 'explosion' && e.source === 'bomb'));
  assert.ok(simBomb.shockwaves.length >= 1);

  // 4. Matilda (White): Drops explosive egg and rockets upward
  const simMatilda = new AngryBirdsSimulation(6);
  assert.equal(simMatilda.currentBirdType, 'white');
  simMatilda.launch(-80, 60);
  for (let i = 0; i < 25; i++) simMatilda.step(1 / 60);
  assert.equal(simMatilda.activateAbility(), true);
  assert.equal(simMatilda.activeEggs.length, 1);
  assert.ok(simMatilda.activeBirds[0].vy < -300, 'Matilda should recoil sharply upward');
  // Step until egg hits ground/structure and detonates
  let eggExploded = false;
  for (let i = 0; i < 120; i++) {
    simMatilda.step(1 / 60);
    if (simMatilda.drainEvents().some((e) => e.type === 'explosion' && e.source === 'egg')) {
      eggExploded = true;
      break;
    }
  }
  assert.ok(eggExploded, 'Matilda egg should detonate on impact');

  // 5. Red: Battle Pulse creates a kinetic shockwave
  const simRed = new AngryBirdsSimulation(1);
  assert.equal(simRed.currentBirdType, 'red');
  simRed.launch(-80, 50);
  for (let i = 0; i < 15; i++) simRed.step(1 / 60);
  assert.equal(simRed.activateAbility(), true);
  assert.ok(simRed.shockwaves.length >= 1);
});

test('TNT blast triggers chain demolition, awards score, and handles victory + unused bird bonus', () => {
  const sim = new AngryBirdsSimulation(4);
  const tnt = sim.world.bodies.find((b) => b.material === 'tnt');
  assert.ok(tnt, 'Level 4 must have a TNT crate');
  const pigsBefore = sim.getRemainingPigs();

  // Trigger TNT via direct damage
  sim.damageBody(tnt, 100, false);
  for (let i = 0; i < 120; i++) sim.step(1 / 60);

  assert.ok(sim.blocksBroken >= 2, 'TNT explosion should break surrounding blocks');
  assert.ok(sim.getRemainingPigs() < pigsBefore, 'TNT explosion should pop nearby pigs');
  assert.ok(sim.score > 1000, 'Destruction should award points');

  // Pop any remaining pigs to verify victory & unused bird bonus
  for (const b of sim.world.bodies) {
    if (!b.dead && b.kind === 'pig') {
      sim.damageBody(b, 999, false);
    }
  }
  const unusedBefore = (sim.currentBirdType ? 1 : 0) + sim.birdQueue.length;
  sim.finishVictory();
  assert.equal(sim.state, 'won');
  assert.equal(sim.bonusAwarded, unusedBefore * UNUSED_BIRD_BONUS);
  assert.ok(sim.stars >= 1 && sim.stars <= 3);
});

test('Exhausting all birds without clearing pigs cleanly transitions to defeat', () => {
  const sim = new AngryBirdsSimulation(1);
  // Fire every bird straight backward away from the fortress
  while (sim.state !== 'lost' && sim.state !== 'won') {
    if (sim.state === 'aiming') {
      sim.launch(70, 30); // fires left, off-screen
    }
    sim.step(1 / 60);
  }
  assert.equal(sim.state, 'lost');
  assert.ok(sim.getRemainingPigs() > 0);
});

test('All bird types referenced across all 12 levels exist in BIRD_TYPES', () => {
  for (const lv of LEVELS) {
    for (const b of lv.birds) {
      assert.ok(BIRD_TYPES[b], `Unknown bird type "${b}" in level ${lv.id}`);
    }
  }
});
