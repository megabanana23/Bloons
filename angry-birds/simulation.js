// Pure ES6 Angry Birds Game Simulation & Turn State Machine (100% DOM-free, deterministic)

import {
  PhysicsWorld,
  createBody,
  GRAVITY,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  GROUND_Y,
} from './physics.js';
import { MATERIALS, BIRD_TYPES, PIG_TYPES } from './birds.js';
import { LEVELS, getLevelById } from './levels.js';

export const SLING_X = 232;
export const SLING_Y = 514;
export const SLING_BASE_TOP = 594;
export const MAX_PULL = 115;
export const MIN_PULL = 18;
export const LAUNCH_POWER = 8.45;
export const UNUSED_BIRD_BONUS = 10000;

export class AngryBirdsSimulation {
  constructor(levelId = 1) {
    this.world = new PhysicsWorld();
    this.nextId = 1;
    this.events = [];
    this.particles = [];
    this.popups = [];
    this.shockwaves = [];
    this.loadLevel(levelId);
  }

  loadLevel(levelId) {
    this.level = getLevelById(levelId);
    this.world.reset();
    this.nextId = 1;
    this.events = [];
    this.particles = [];
    this.popups = [];
    this.shockwaves = [];

    this.state = 'aiming'; // 'aiming' | 'flying' | 'settling' | 'won' | 'lost'
    this.score = 0;
    this.stars = 0;
    this.bonusAwarded = 0;
    this.shotsFired = 0;
    this.blocksBroken = 0;
    this.pigsPopped = 0;
    this.totalPigs = 0;

    this.birdQueue = [...this.level.birds];
    this.currentBirdType = this.birdQueue.shift() || null;
    this.activeBirds = [];
    this.activeEggs = [];

    this.pullX = 0;
    this.pullY = 0;
    this.isAiming = false;
    this.lastShotTrail = [];
    this.currentTrail = [];
    this.trailTimer = 0;

    this.flightTimer = 0;
    this.settleTimer = 0;
    this.screenShake = 0;
    this.time = 0;

    // Slingshot cliff pedestal (static terrain)
    this.world.addBody(
      createBody({
        id: this.nextId++,
        kind: 'static',
        shape: 'box',
        material: 'static',
        style: 'slingPedestal',
        x: 168,
        y: (SLING_BASE_TOP + GROUND_Y) * 0.5,
        width: 264,
        height: GROUND_Y - SLING_BASE_TOP,
        isStatic: true,
        restitution: 0.14,
        friction: 0.78,
      })
    );

    // Spawn level items
    for (const item of this.level.items) {
      if (item.kind === 'static') {
        this.world.addBody(
          createBody({
            id: this.nextId++,
            kind: 'static',
            shape: 'box',
            material: 'static',
            style: item.style || 'stone',
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
            isStatic: true,
            restitution: 0.12,
            friction: 0.78,
          })
        );
      } else if (item.kind === 'pig') {
        const def = PIG_TYPES[item.pigType] || PIG_TYPES.medium;
        this.totalPigs++;
        this.world.addBody(
          createBody({
            id: this.nextId++,
            kind: 'pig',
            shape: 'circle',
            pigType: def.id,
            x: item.x,
            y: item.y,
            radius: def.radius,
            mass: def.mass,
            hp: def.hp,
            armor: def.armor,
            scoreValue: def.score,
            restitution: 0.22,
            friction: 0.55,
            sleeping: true,
          })
        );
      } else {
        const mat = MATERIALS[item.material] || MATERIALS.wood;
        this.world.addBody(
          createBody({
            id: this.nextId++,
            kind: 'block',
            shape: item.shape || 'box',
            material: mat.id,
            x: item.x,
            y: item.y,
            width: item.width || 0,
            height: item.height || 0,
            radius: item.radius || 0,
            density: mat.density,
            hp: mat.hp,
            restitution: mat.restitution,
            friction: mat.friction,
            scoreValue: mat.scoreBreak,
            sleeping: true,
          })
        );
      }
    }

    this.emit({ type: 'levelLoaded', levelId: this.level.id });
  }

  emit(evt) {
    this.events.push(evt);
  }

  drainEvents() {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  getRemainingPigs() {
    let count = 0;
    for (let i = 0; i < this.world.bodies.length; i++) {
      const b = this.world.bodies[i];
      if (!b.dead && b.kind === 'pig') count++;
    }
    return count;
  }

  setPull(dx, dy) {
    if (this.state !== 'aiming' || !this.currentBirdType) return;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_PULL) {
      const s = MAX_PULL / dist;
      dx *= s;
      dy *= s;
    }
    // Keep bird above ground while pulling down
    const maxDown = SLING_BASE_TOP - SLING_Y - 14;
    if (dy > maxDown) dy = maxDown;
    this.pullX = dx;
    this.pullY = dy;
    this.isAiming = dist >= 4;
  }

  cancelAim() {
    this.pullX = 0;
    this.pullY = 0;
    this.isAiming = false;
  }

  getLaunchVelocity(dx = this.pullX, dy = this.pullY) {
    const dist = Math.hypot(dx, dy);
    let px = dx;
    let py = dy;
    if (dist > MAX_PULL) {
      const s = MAX_PULL / dist;
      px *= s;
      py *= s;
    }
    return {
      vx: -px * LAUNCH_POWER,
      vy: -py * LAUNCH_POWER,
    };
  }

  // Exact ballistic preview matching our physics step
  getTrajectoryPoints(dx = this.pullX, dy = this.pullY, count = 22, stepDt = 0.05) {
    const dist = Math.hypot(dx, dy);
    if (dist < MIN_PULL) return [];
    const { vx: initVx, vy: initVy } = this.getLaunchVelocity(dx, dy);
    let x = SLING_X + dx;
    let y = SLING_Y + dy;
    let vx = initVx;
    let vy = initVy;
    const pts = [];
    const sub = 3;
    const h = stepDt / sub;
    const damp = Math.max(0, 1 - 0.08 * h);

    for (let i = 0; i < count; i++) {
      for (let s = 0; s < sub; s++) {
        vy += GRAVITY * h;
        vx *= damp;
        vy *= damp;
        x += vx * h;
        y += vy * h;
      }
      if (y > GROUND_Y || x > WORLD_WIDTH + 40) break;
      pts.push({ x, y });
    }
    return pts;
  }

  launch(dx = this.pullX, dy = this.pullY) {
    if (this.state !== 'aiming' || !this.currentBirdType) return false;
    const dist = Math.hypot(dx, dy);
    if (dist < MIN_PULL) {
      this.cancelAim();
      return false;
    }

    const def = BIRD_TYPES[this.currentBirdType];
    const clampedDist = Math.min(dist, MAX_PULL);
    const scale = clampedDist / dist;
    const px = dx * scale;
    const py = Math.min(dy * scale, SLING_BASE_TOP - SLING_Y - 14);
    const { vx, vy } = this.getLaunchVelocity(px, py);

    const bird = createBody({
      id: this.nextId++,
      kind: 'bird',
      shape: 'circle',
      birdType: def.id,
      x: SLING_X + px,
      y: SLING_Y + py,
      vx,
      vy,
      radius: def.radius,
      mass: def.mass,
      restitution: def.restitution,
      friction: def.friction,
      hp: Infinity,
      sleeping: false,
    });

    this.world.addBody(bird);
    this.activeBirds = [bird];
    this.activeEggs = [];
    this.currentBirdType = null;
    this.pullX = 0;
    this.pullY = 0;
    this.isAiming = false;
    this.shotsFired++;
    this.state = 'flying';
    this.flightTimer = 0;
    this.settleTimer = 0;
    this.currentTrail = [{ x: bird.x, y: bird.y, r: 4.5 }];
    this.trailTimer = 0;

    this.emit({ type: 'launch', birdType: def.id, power: clampedDist / MAX_PULL });
    return true;
  }

  activateAbility() {
    if (this.state !== 'flying' && this.state !== 'settling') return false;
    const lead = this.activeBirds.find((b) => !b.dead && !b.abilityUsed);
    if (!lead) return false;

    const def = BIRD_TYPES[lead.birdType];
    if (lead.hasCollided && !def.canTriggerAfterImpact) return false;

    lead.abilityUsed = true;

    if (lead.birdType === 'red') {
      // Battle Pulse: kinetic shockwave nudge + small forward dash
      const speed = Math.hypot(lead.vx, lead.vy) || 1;
      lead.vx += (lead.vx / speed) * 140;
      lead.vy += (lead.vy / speed) * 110;
      this.applyBlast(lead.x, lead.y, 130, 390, 26, { glassMult: 2.2, visualColor: '#ff5252' });
      this.spawnFeathers(lead.x, lead.y, def.feather, 8);
      this.emit({ type: 'ability', birdType: 'red', x: lead.x, y: lead.y });
      return true;
    }

    if (lead.birdType === 'yellow') {
      // Chuck Supersonic Dash
      const speed = Math.hypot(lead.vx, lead.vy) || 1;
      const targetSpeed = Math.min(1240, Math.max(920, speed * 2.15));
      const ux = lead.vx / speed;
      const uy = (lead.vy / speed) * 0.72; // slight flattening for crisp horizontal piercing
      const norm = Math.hypot(ux, uy) || 1;
      lead.vx = (ux / norm) * targetSpeed;
      lead.vy = (uy / norm) * targetSpeed;
      this.spawnFeathers(lead.x, lead.y, def.feather, 12);
      this.shockwaves.push({ x: lead.x, y: lead.y, r: 10, maxR: 72, life: 0.25, maxLife: 0.25, color: '#ffe047' });
      this.emit({ type: 'ability', birdType: 'yellow', x: lead.x, y: lead.y });
      return true;
    }

    if (lead.birdType === 'blue') {
      // The Blues Triple Split
      const speed = Math.hypot(lead.vx, lead.vy);
      const baseAngle = Math.atan2(lead.vy, lead.vx);
      const spread = 0.21; // ~12 degrees
      const boost = Math.max(speed * 1.08, 420);
      lead.vx = Math.cos(baseAngle) * boost;
      lead.vy = Math.sin(baseAngle) * boost;

      for (const delta of [-spread, spread]) {
        const ang = baseAngle + delta;
        const clone = createBody({
          id: this.nextId++,
          kind: 'bird',
          shape: 'circle',
          birdType: 'blue',
          x: lead.x + Math.cos(ang) * 8,
          y: lead.y + Math.sin(ang) * 8,
          vx: Math.cos(ang) * boost,
          vy: Math.sin(ang) * boost,
          radius: def.radius,
          mass: def.mass,
          restitution: def.restitution,
          friction: def.friction,
          hp: Infinity,
          sleeping: false,
        });
        clone.abilityUsed = true;
        this.world.addBody(clone);
        this.activeBirds.push(clone);
      }
      this.spawnFeathers(lead.x, lead.y, def.feather, 12);
      this.shockwaves.push({ x: lead.x, y: lead.y, r: 8, maxR: 64, life: 0.24, maxLife: 0.24, color: '#59ceff' });
      this.emit({ type: 'ability', birdType: 'blue', x: lead.x, y: lead.y });
      return true;
    }

    if (lead.birdType === 'black') {
      // Bomb Shockwave Detonation
      this.detonateBird(lead);
      return true;
    }

    if (lead.birdType === 'white') {
      // Matilda Egg Drop + Upward Boost
      const egg = createBody({
        id: this.nextId++,
        kind: 'egg',
        shape: 'circle',
        x: lead.x,
        y: lead.y + lead.radius + 8,
        vx: lead.vx * 0.12,
        vy: Math.max(260, lead.vy + 220),
        radius: 13,
        mass: 1.8,
        restitution: 0.1,
        friction: 0.4,
        hp: 1,
        sleeping: false,
      });
      this.world.addBody(egg);
      this.activeEggs.push(egg);

      // Recoil boost up and forward
      lead.vx = Math.max(lead.vx * 1.18, 280);
      lead.vy = -440;
      this.spawnFeathers(lead.x, lead.y, def.feather, 10);
      this.emit({ type: 'ability', birdType: 'white', x: lead.x, y: lead.y });
      return true;
    }

    return false;
  }

  detonateBird(bird) {
    if (bird.dead) return;
    const def = BIRD_TYPES.black;
    bird.dead = true;
    bird.abilityUsed = true;
    bird.fuseTimer = null;
    this.applyBlast(bird.x, bird.y, def.blastRadius, def.blastForce, def.blastDamage, {
      stoneMult: 1.35,
      visualColor: '#ff7a29',
    });
    this.spawnExplosionParticles(bird.x, bird.y, 26);
    this.screenShake = Math.max(this.screenShake, 15);
    this.emit({ type: 'explosion', source: 'bomb', x: bird.x, y: bird.y });
  }

  detonateEgg(egg) {
    if (egg.dead) return;
    const def = BIRD_TYPES.white;
    egg.dead = true;
    this.applyBlast(egg.x, egg.y, def.eggBlastRadius, def.eggBlastForce, def.eggBlastDamage, {
      stoneMult: 1.2,
      visualColor: '#ffe074',
    });
    this.spawnExplosionParticles(egg.x, egg.y, 20);
    this.screenShake = Math.max(this.screenShake, 12);
    this.emit({ type: 'explosion', source: 'egg', x: egg.x, y: egg.y });
  }

  applyBlast(x, y, radius, force, baseDamage, opts = {}) {
    this.world.wakeNear(x, y, radius + 140);
    this.shockwaves.push({
      x,
      y,
      r: 14,
      maxR: radius,
      life: 0.34,
      maxLife: 0.34,
      color: opts.visualColor || '#ff8a3d',
    });

    const chainTnt = [];
    for (let i = 0; i < this.world.bodies.length; i++) {
      const b = this.world.bodies[i];
      if (b.dead || b.isStatic) continue;
      const dx = b.x - x;
      const dy = b.y - y;
      const dist = Math.hypot(dx, dy);
      const pad = b.shape === 'circle' ? b.radius : Math.max(b.hw, b.hh);
      const effDist = Math.max(0, dist - pad * 0.5);
      if (effDist > radius) continue;

      const falloff = 1 - effDist / radius;
      const nx = dist > 1e-4 ? dx / dist : 0;
      const ny = dist > 1e-4 ? dy / dist : -1;

      b.sleeping = false;
      b.sleepTimer = 0;
      const push = (force * (0.35 + 0.65 * falloff)) / Math.max(0.7, Math.sqrt(b.mass));
      b.vx += nx * push;
      b.vy += (ny - 0.25) * push;
      b.omega += (Math.random() - 0.5) * 6 * falloff;

      if (b.kind === 'block' || b.kind === 'pig') {
        let mult = 1;
        if (b.material === 'glass' && opts.glassMult) mult = opts.glassMult;
        if (b.material === 'stone' && opts.stoneMult) mult = opts.stoneMult;
        const dmg = baseDamage * (0.28 + 0.72 * falloff) * mult;
        const destroyed = this.damageBody(b, dmg, true);
        if (destroyed && b.material === 'tnt') {
          chainTnt.push({ x: b.x, y: b.y });
        }
      }
    }

    for (const tnt of chainTnt) {
      const mat = MATERIALS.tnt;
      this.applyBlast(tnt.x, tnt.y, mat.blastRadius, mat.blastForce, mat.blastDamage, {
        stoneMult: 1.25,
        visualColor: '#ff5232',
      });
      this.spawnExplosionParticles(tnt.x, tnt.y, 24);
      this.screenShake = Math.max(this.screenShake, 14);
      this.emit({ type: 'explosion', source: 'tnt', x: tnt.x, y: tnt.y });
    }
  }

  handleImpact(hit) {
    const { a, b, closingSpeed, x, y } = hit;
    if (a.dead || b.dead) return;

    // Matilda's egg explodes instantly on contact with anything
    if (a.kind === 'egg') {
      this.detonateEgg(a);
      return;
    }
    if (b.kind === 'egg') {
      this.detonateEgg(b);
      return;
    }

    // Track bird first collision & Bomb fuse
    for (const body of [a, b]) {
      if (body.kind === 'bird') {
        if (!body.hasCollided) {
          body.hasCollided = true;
          const def = BIRD_TYPES[body.birdType];
          this.spawnFeathers(body.x, body.y, def.feather, 6);
          if (body.birdType === 'black' && !body.abilityUsed && body.fuseTimer === null) {
            body.fuseTimer = 1.25;
            this.emit({ type: 'fuse', x: body.x, y: body.y });
          }
        }
      }
    }

    const pairs = [
      [a, b, hit.preVxB, hit.preVyB],
      [b, a, hit.preVxA, hit.preVyA],
    ];
    let loudestSound = null;

    for (const [target, other, otherPreVx, otherPreVy] of pairs) {
      if (target.dead || target.isStatic || target.kind === 'bird') continue;
      const otherMass = other.isStatic ? Math.max(target.mass * 2.5, 4.5) : other.mass;
      const massFactor = Math.min(1.9, Math.max(0.45, Math.sqrt(otherMass / Math.max(0.45, target.mass))));

      let birdMult = 1;
      if (other.kind === 'bird') {
        const def = BIRD_TYPES[other.birdType];
        birdMult = def.damageMult[target.kind === 'pig' ? 'pig' : target.material] ?? 1;
      }

      if (target.kind === 'pig') {
        const thresh = other.kind === 'bird' ? 42 : 76;
        if (closingSpeed > thresh) {
          const factor = other.kind === 'bird' ? 0.44 : 0.30;
          const dmg = (closingSpeed - thresh * 0.72) * factor * massFactor * birdMult * target.armor;
          this.damageBody(target, dmg, false);
          loudestSound = loudestSound || { type: 'pigHurt', x, y };
        }
      } else if (target.kind === 'block') {
        const mat = MATERIALS[target.material] || MATERIALS.wood;
        const thresh = other.kind === 'bird' ? mat.damageThreshold * 0.58 : mat.damageThreshold;
        if (closingSpeed > thresh) {
          const dmg = (closingSpeed - thresh * 0.72) * 0.25 * massFactor * birdMult;
          const destroyed = this.damageBody(target, dmg, false);
          if (destroyed && other.kind === 'bird' && Number.isFinite(otherPreVx)) {
            // Break-through momentum: birds plow through blocks they shatter instead of bouncing back
            let retain = 0.54;
            if (target.material === 'glass') retain = other.birdType === 'blue' ? 0.86 : 0.78;
            else if (target.material === 'wood') retain = other.birdType === 'yellow' ? 0.82 : 0.68;
            else if (target.material === 'stone') retain = other.birdType === 'black' ? 0.56 : 0.42;
            other.vx = otherPreVx * retain;
            other.vy = otherPreVy * retain;
          }
          if (dmg >= 6) {
            loudestSound = { type: 'impact', material: target.material, strength: Math.min(1, closingSpeed / 500), x, y };
          }
        }
      }
    }

    if (loudestSound && closingSpeed > 95) {
      this.emit(loudestSound);
    }
  }

  damageBody(body, amount, fromBlast) {
    if (body.dead || body.isStatic || amount < 3.5) return false;
    body.hp -= amount;
    body.flashTimer = 0.14;

    if (body.hp <= 0) {
      body.dead = true;
      this.world.wakeNear(body.x, body.y, 260);
      this.score += body.scoreValue;

      if (body.kind === 'pig') {
        this.pigsPopped++;
        this.popups.push({
          x: body.x,
          y: body.y - 12,
          text: `+${body.scoreValue}`,
          color: '#9ef57a',
          life: 1.05,
          maxLife: 1.05,
          scale: 1.25,
        });
        this.spawnPigPopParticles(body.x, body.y);
        this.emit({ type: 'pigPop', pigType: body.pigType, x: body.x, y: body.y });
      } else if (body.kind === 'block') {
        this.blocksBroken++;
        this.popups.push({
          x: body.x,
          y: body.y - 8,
          text: `+${body.scoreValue}`,
          color: '#fff4c4',
          life: 0.75,
          maxLife: 0.75,
          scale: 0.92,
        });
        this.spawnBlockDebris(body);
        this.emit({ type: 'break', material: body.material, x: body.x, y: body.y });

        if (body.material === 'tnt' && !fromBlast) {
          const mat = MATERIALS.tnt;
          this.applyBlast(body.x, body.y, mat.blastRadius, mat.blastForce, mat.blastDamage, {
            stoneMult: 1.25,
            visualColor: '#ff5232',
          });
          this.spawnExplosionParticles(body.x, body.y, 26);
          this.screenShake = Math.max(this.screenShake, 14);
          this.emit({ type: 'explosion', source: 'tnt', x: body.x, y: body.y });
        }
      }
      return true;
    }
    return false;
  }

  skipTurn() {
    if (this.state !== 'flying' && this.state !== 'settling') return false;
    // If any bomb is still ticking, detonate it immediately instead of skipping silently
    for (const b of this.activeBirds) {
      if (!b.dead && b.birdType === 'black' && b.fuseTimer !== null) {
        this.detonateBird(b);
        return true;
      }
    }
    if (this.flightTimer < 0.7) return false;
    this.advanceTurn();
    return true;
  }

  advanceTurn() {
    // Save trail of the last shot so the player can calibrate their next shot
    if (this.currentTrail.length > 2) {
      this.lastShotTrail = this.currentTrail;
    }
    this.currentTrail = [];

    // Retire old birds
    for (const b of this.activeBirds) {
      if (!b.dead) {
        this.spawnFeathers(b.x, b.y, BIRD_TYPES[b.birdType].feather, 6);
        b.dead = true;
      }
    }
    this.activeBirds = [];
    this.activeEggs = [];

    const pigsLeft = this.getRemainingPigs();
    if (pigsLeft === 0) {
      this.finishVictory();
      return;
    }

    if (this.birdQueue.length > 0) {
      this.currentBirdType = this.birdQueue.shift();
      this.state = 'aiming';
      this.pullX = 0;
      this.pullY = 0;
      this.isAiming = false;
      this.emit({ type: 'nextBird', birdType: this.currentBirdType });
    } else {
      this.state = 'lost';
      this.emit({ type: 'defeat', score: this.score });
    }
  }

  finishVictory() {
    if (this.state === 'won') return;
    this.state = 'won';
    const unused = (this.currentBirdType ? 1 : 0) + this.birdQueue.length;
    this.bonusAwarded = unused * UNUSED_BIRD_BONUS;
    this.score += this.bonusAwarded;

    for (let i = 0; i < unused; i++) {
      this.popups.push({
        x: SLING_X - 45 - i * 38,
        y: SLING_BASE_TOP - 28 - i * 16,
        text: '+10,000',
        color: '#ffd65b',
        life: 1.6 + i * 0.25,
        maxLife: 1.6 + i * 0.25,
        scale: 1.35,
      });
    }

    const [s1, s2, s3] = this.level.starScores;
    if (this.score >= s3) this.stars = 3;
    else if (this.score >= s2) this.stars = 2;
    else if (this.score >= s1) this.stars = 1;
    else this.stars = 1; // Clearing all pigs always earns at least 1 star

    this.emit({
      type: 'victory',
      score: this.score,
      stars: this.stars,
      bonus: this.bonusAwarded,
      unusedBirds: unused,
    });
  }

  step(dt = 1 / 60) {
    const safeDt = Math.min(dt, 1 / 30);
    this.time += safeDt;
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - safeDt * 34);
    }

    this.world.step(safeDt, (hit) => this.handleImpact(hit));
    this.updateEffects(safeDt);

    // Check Bomb fuse timers
    for (const b of this.activeBirds) {
      if (!b.dead && b.fuseTimer !== null) {
        b.fuseTimer -= safeDt;
        if (b.fuseTimer <= 0) {
          this.detonateBird(b);
        }
      }
    }

    // Check off-world bounds for pigs, blocks, eggs, birds
    for (let i = 0; i < this.world.bodies.length; i++) {
      const b = this.world.bodies[i];
      if (b.dead || b.isStatic) continue;
      const outOfBounds =
        b.x < -160 || b.x > WORLD_WIDTH + 180 || b.y > WORLD_HEIGHT + 160;
      if (!outOfBounds) continue;

      if (b.kind === 'pig') {
        this.damageBody(b, b.hp + 999, false);
      } else {
        b.dead = true;
      }
    }

    // Clean dead birds/eggs lists
    this.activeBirds = this.activeBirds.filter((b) => !b.dead);
    this.activeEggs = this.activeEggs.filter((e) => !e.dead);

    // Record flight dot trail for the lead active bird
    if (this.state === 'flying' && this.activeBirds.length > 0) {
      const lead = this.activeBirds[0];
      if (!lead.hasCollided) {
        this.trailTimer += safeDt;
        if (this.trailTimer >= 0.045) {
          this.trailTimer = 0;
          this.currentTrail.push({
            x: lead.x,
            y: lead.y,
            r: this.currentTrail.length % 2 === 0 ? 4.4 : 3.2,
          });
        }
      }
    }

    // Turn state transitions
    if (this.state === 'flying' || this.state === 'settling') {
      this.flightTimer += safeDt;

      // Has every active bird finished its main flight?
      const anyActiveBombTicking = this.activeBirds.some((b) => b.fuseTimer !== null);
      const anyBirdStillFast = this.activeBirds.some((b) => {
        const spd = Math.hypot(b.vx, b.vy);
        return (!b.hasCollided && spd > 35) || spd > 75;
      });

      if (
        this.state === 'flying' &&
        !anyActiveBombTicking &&
        this.activeEggs.length === 0 &&
        (!anyBirdStillFast || this.flightTimer > 5.5)
      ) {
        this.state = 'settling';
        this.settleTimer = 0;
      }

      if (this.state === 'settling') {
        this.settleTimer += safeDt;
        const pigsLeft = this.getRemainingPigs();

        // Check if world is mostly calm
        let maxBodySpeedSq = 0;
        for (let i = 0; i < this.world.bodies.length; i++) {
          const b = this.world.bodies[i];
          if (b.dead || b.isStatic || b.sleeping || b.kind === 'bird') continue;
          const s2 = b.vx * b.vx + b.vy * b.vy;
          if (s2 > maxBodySpeedSq) maxBodySpeedSq = s2;
        }

        const calm = maxBodySpeedSq < 26 * 26 && !anyActiveBombTicking && this.activeEggs.length === 0;
        const minWait = pigsLeft === 0 ? 0.65 : 0.45;
        if ((calm && this.settleTimer >= minWait) || this.settleTimer >= 2.75) {
          this.advanceTurn();
        }
      }
    }
  }

  updateEffects(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += (p.gravity ?? 420) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.omega * dt;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= 34 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = 1 - sw.life / sw.maxLife;
      sw.r = 12 + (sw.maxR - 12) * (1 - (1 - t) * (1 - t));
    }
  }

  spawnFeathers(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      this.particles.push({
        kind: 'feather',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        angle: Math.random() * Math.PI * 2,
        omega: (Math.random() - 0.5) * 9,
        size: 5 + Math.random() * 4,
        color,
        gravity: 120,
        life: 0.65 + Math.random() * 0.45,
        maxLife: 1.1,
      });
    }
  }

  spawnBlockDebris(body) {
    const mat = MATERIALS[body.material] || MATERIALS.wood;
    const count = body.material === 'glass' ? 11 : 8;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 210;
      this.particles.push({
        kind: body.material === 'glass' ? 'shard' : 'splinter',
        x: body.x + (Math.random() - 0.5) * Math.min(40, body.width || body.radius),
        y: body.y + (Math.random() - 0.5) * Math.min(40, body.height || body.radius),
        vx: body.vx * 0.35 + Math.cos(ang) * spd,
        vy: body.vy * 0.35 + Math.sin(ang) * spd - 90,
        angle: Math.random() * Math.PI * 2,
        omega: (Math.random() - 0.5) * 14,
        size: 5 + Math.random() * 7,
        color: i % 2 === 0 ? mat.color : mat.colorLight,
        stroke: mat.stroke,
        gravity: 560,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1.0,
      });
    }
  }

  spawnPigPopParticles(x, y) {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 40 + Math.random() * 115;
      this.particles.push({
        kind: 'puff',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 25,
        angle: 0,
        omega: 0,
        size: 7 + Math.random() * 8,
        color: i % 3 === 0 ? '#d8ff9e' : '#f4fff0',
        gravity: -40,
        life: 0.48 + Math.random() * 0.25,
        maxLife: 0.73,
      });
    }
  }

  spawnExplosionParticles(x, y, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 290;
      const isFire = i < count * 0.55;
      this.particles.push({
        kind: 'puff',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        angle: 0,
        omega: 0,
        size: isFire ? 9 + Math.random() * 11 : 12 + Math.random() * 12,
        color: isFire ? (i % 2 === 0 ? '#ffe047' : '#ff6b2b') : '#4a4654',
        gravity: isFire ? -60 : -95,
        life: isFire ? 0.35 + Math.random() * 0.25 : 0.6 + Math.random() * 0.4,
        maxLife: isFire ? 0.6 : 1.0,
      });
    }
  }
}

export { LEVELS };
