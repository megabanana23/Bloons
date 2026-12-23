// Deterministic 2D Rigid-Body Impulse Physics Engine (OBB + Circle, 2-point SAT clipping, sleeping)

export const GRAVITY = 720; // px / s^2
export const WORLD_WIDTH = 1760;
export const WORLD_HEIGHT = 720;
export const GROUND_Y = 640;

const SLOP = 0.45;
const BAUMGARTE_PERCENT = 0.36;
const RESTITUTION_THRESHOLD = 65;
const LINEAR_DAMPING = 0.08;
const ANGULAR_DAMPING = 0.14;
const SLEEP_LIN_SQ = 14 * 14;
const SLEEP_ANG = 0.14;
const SLEEP_TIME_REQUIRED = 0.55;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function createBody(opts) {
  const isStatic = !!opts.isStatic;
  const shape = opts.shape || 'box';
  let mass = opts.mass;
  let inertia = opts.inertia;

  if (isStatic) {
    mass = 0;
    inertia = 0;
  } else if (shape === 'circle') {
    const r = opts.radius;
    mass = mass ?? Math.max(0.5, Math.PI * r * r * (opts.density ?? 0.002));
    inertia = inertia ?? 0.5 * mass * r * r;
  } else {
    const w = opts.width;
    const h = opts.height;
    mass = mass ?? Math.max(0.5, w * h * (opts.density ?? 0.0022));
    inertia = inertia ?? (mass * (w * w + h * h)) / 12;
  }

  return {
    id: opts.id,
    kind: opts.kind || 'block', // 'block' | 'pig' | 'bird' | 'egg' | 'static'
    shape,
    x: opts.x,
    y: opts.y,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    angle: opts.angle || 0,
    omega: opts.omega || 0,
    width: opts.width || 0,
    height: opts.height || 0,
    hw: (opts.width || 0) * 0.5,
    hh: (opts.height || 0) * 0.5,
    radius: opts.radius || 0,
    isStatic,
    mass,
    invMass: isStatic ? 0 : 1 / mass,
    inertia,
    invInertia: isStatic ? 0 : 1 / inertia,
    restitution: opts.restitution ?? 0.14,
    friction: opts.friction ?? 0.6,
    material: opts.material || 'wood',
    hp: opts.hp ?? 50,
    maxHp: opts.hp ?? 50,
    sleeping: !!opts.sleeping,
    sleepTimer: 0,
    dead: false,
    // Extra domain fields
    birdType: opts.birdType || null,
    pigType: opts.pigType || null,
    scoreValue: opts.scoreValue || 0,
    armor: opts.armor ?? 1,
    hasCollided: false,
    abilityUsed: false,
    fuseTimer: opts.fuseTimer ?? null,
    style: opts.style || null,
    flashTimer: 0,
    wobblePhase: Math.random() * Math.PI * 2,
    trail: opts.trail || null,
    age: 0,
  };
}

export function getBodyAABB(b) {
  if (b.shape === 'circle') {
    return {
      minX: b.x - b.radius,
      maxX: b.x + b.radius,
      minY: b.y - b.radius,
      maxY: b.y + b.radius,
    };
  }
  const c = Math.abs(Math.cos(b.angle));
  const s = Math.abs(Math.sin(b.angle));
  const ex = b.hw * c + b.hh * s;
  const ey = b.hw * s + b.hh * c;
  return {
    minX: b.x - ex,
    maxX: b.x + ex,
    minY: b.y - ey,
    maxY: b.y + ey,
  };
}

function aabbOverlap(a, b) {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

function getBoxAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return {
    ux: c,
    uy: s,
    vx: -s,
    vy: c,
  };
}

function projectBox(b, axes, ax, ay) {
  return (
    Math.abs(axes.ux * ax + axes.uy * ay) * b.hw +
    Math.abs(axes.vx * ax + axes.vy * ay) * b.hh
  );
}

// Clip a 2D line segment [p0, p1] against half-space dot(p, n) <= dist
function clipSegment(points, nx, ny, dist) {
  if (points.length === 0) return points;
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (points.length === 2 && i === 1) break;
    const da = a.x * nx + a.y * ny - dist;
    const db = b.x * nx + b.y * ny - dist;
    if (da <= 0) out.push(a);
    if ((da <= 0 && db > 0) || (da > 0 && db <= 0)) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
    if (points.length === 2 && db <= 0) out.push(b);
  }
  return out;
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rSum = a.radius + b.radius;
  const distSq = dx * dx + dy * dy;
  if (distSq >= rSum * rSum) return null;

  let dist = Math.sqrt(distSq);
  let nx = 1;
  let ny = 0;
  if (dist > 1e-6) {
    nx = dx / dist;
    ny = dy / dist;
  } else {
    dist = 0;
  }
  const depth = rSum - dist;
  const px = a.x + nx * (a.radius - depth * 0.5);
  const py = a.y + ny * (a.radius - depth * 0.5);
  return {
    a,
    b,
    nx,
    ny,
    contacts: [{ x: px, y: py, depth, normalImpulse: 0, tangentImpulse: 0 }],
  };
}

// Normal always points from a to b
function collideCircleBox(circle, box, flip) {
  const cos = Math.cos(box.angle);
  const sin = Math.sin(box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * cos + dy * sin;
  const ly = -dx * sin + dy * cos;

  const cx = clamp(lx, -box.hw, box.hw);
  const cy = clamp(ly, -box.hh, box.hh);

  let lnx = 0;
  let lny = 0;
  let depth = 0;
  let contactLx = cx;
  let contactLy = cy;

  const diffX = lx - cx;
  const diffY = ly - cy;
  const distSq = diffX * diffX + diffY * diffY;

  if (distSq > 1e-8) {
    if (distSq >= circle.radius * circle.radius) return null;
    const dist = Math.sqrt(distSq);
    // From box to circle
    lnx = diffX / dist;
    lny = diffY / dist;
    depth = circle.radius - dist;
  } else {
    // Circle center is inside the box
    const penX = box.hw - Math.abs(lx);
    const penY = box.hh - Math.abs(ly);
    if (penX < penY) {
      lnx = lx >= 0 ? 1 : -1;
      lny = 0;
      contactLx = lnx * box.hw;
      contactLy = ly;
      depth = circle.radius + penX;
    } else {
      lnx = 0;
      lny = ly >= 0 ? 1 : -1;
      contactLx = lx;
      contactLy = lny * box.hh;
      depth = circle.radius + penY;
    }
  }

  // Transform normal (box -> circle) and contact point to world space
  let nx = lnx * cos - lny * sin;
  let ny = lnx * sin + lny * cos;
  const px = box.x + contactLx * cos - contactLy * sin;
  const py = box.y + contactLx * sin + contactLy * cos;

  // If a is circle and b is box (flip = false), we want normal a -> b (circle -> box)
  if (!flip) {
    nx = -nx;
    ny = -ny;
    return {
      a: circle,
      b: box,
      nx,
      ny,
      contacts: [{ x: px, y: py, depth, normalImpulse: 0, tangentImpulse: 0 }],
    };
  }
  return {
    a: box,
    b: circle,
    nx,
    ny,
    contacts: [{ x: px, y: py, depth, normalImpulse: 0, tangentImpulse: 0 }],
  };
}

function collideBoxBox(a, b) {
  const axesA = getBoxAxes(a);
  const axesB = getBoxAxes(b);
  const dx = b.x - a.x;
  const dy = b.y - a.y;

  const tests = [
    { ax: axesA.ux, ay: axesA.uy, owner: 'a', axisIdx: 0 },
    { ax: axesA.vx, ay: axesA.vy, owner: 'a', axisIdx: 1 },
    { ax: axesB.ux, ay: axesB.uy, owner: 'b', axisIdx: 0 },
    { ax: axesB.vx, ay: axesB.vy, owner: 'b', axisIdx: 1 },
  ];

  let minPen = Infinity;
  let best = null;

  for (let i = 0; i < 4; i++) {
    const t = tests[i];
    const projA = projectBox(a, axesA, t.ax, t.ay);
    const projB = projectBox(b, axesB, t.ax, t.ay);
    const dist = Math.abs(dx * t.ax + dy * t.ay);
    const pen = projA + projB - dist;
    if (pen <= 0) return null;

    // Slight bias keeps horizontal/vertical resting faces stable across frames
    const weightedPen = t.owner === 'a' ? pen : pen * 1.002 + 0.01;
    if (weightedPen < minPen) {
      minPen = weightedPen;
      best = { ...t, pen };
    }
  }

  // Normal pointing from A to B
  let nx = best.ax;
  let ny = best.ay;
  if (dx * nx + dy * ny < 0) {
    nx = -nx;
    ny = -ny;
  }

  // Reference box owns the separating axis
  const refIsA = best.owner === 'a';
  const ref = refIsA ? a : b;
  const inc = refIsA ? b : a;
  const refAxes = refIsA ? axesA : axesB;
  const incAxes = refIsA ? axesB : axesA;

  // Outward normal of reference face (points from ref -> inc)
  const rnx = refIsA ? nx : -nx;
  const rny = refIsA ? ny : -ny;

  let sideX, sideY, sideExtent, refFaceExtent;
  if (best.axisIdx === 0) {
    refFaceExtent = ref.hw;
    sideX = refAxes.vx;
    sideY = refAxes.vy;
    sideExtent = ref.hh;
  } else {
    refFaceExtent = ref.hh;
    sideX = refAxes.ux;
    sideY = refAxes.uy;
    sideExtent = ref.hw;
  }

  // Find incident face on inc whose outward normal is most anti-parallel to refNormal
  const incFaces = [
    { nx: incAxes.ux, ny: incAxes.uy, ext: inc.hw, tx: incAxes.vx, ty: incAxes.vy, tExt: inc.hh },
    { nx: -incAxes.ux, ny: -incAxes.uy, ext: inc.hw, tx: incAxes.vx, ty: incAxes.vy, tExt: inc.hh },
    { nx: incAxes.vx, ny: incAxes.vy, ext: inc.hh, tx: incAxes.ux, ty: incAxes.uy, tExt: inc.hw },
    { nx: -incAxes.vx, ny: -incAxes.vy, ext: inc.hh, tx: incAxes.ux, ty: incAxes.uy, tExt: inc.hw },
  ];

  let incFace = incFaces[0];
  let minDot = Infinity;
  for (let i = 0; i < 4; i++) {
    const d = incFaces[i].nx * rnx + incFaces[i].ny * rny;
    if (d < minDot) {
      minDot = d;
      incFace = incFaces[i];
    }
  }

  const fcx = inc.x + incFace.nx * incFace.ext;
  const fcy = inc.y + incFace.ny * incFace.ext;
  let clipped = [
    { x: fcx - incFace.tx * incFace.tExt, y: fcy - incFace.ty * incFace.tExt },
    { x: fcx + incFace.tx * incFace.tExt, y: fcy + incFace.ty * incFace.tExt },
  ];

  // Clip incident edge against the two side planes of the reference face
  const sideCenter = ref.x * sideX + ref.y * sideY;
  clipped = clipSegment(clipped, sideX, sideY, sideCenter + sideExtent);
  if (clipped.length === 0) return null;
  clipped = clipSegment(clipped, -sideX, -sideY, -sideCenter + sideExtent);
  if (clipped.length === 0) return null;

  // Keep points behind the reference face plane
  const refPlaneDist = ref.x * rnx + ref.y * rny + refFaceExtent;
  const contacts = [];
  for (let i = 0; i < clipped.length; i++) {
    const p = clipped[i];
    const sep = p.x * rnx + p.y * rny - refPlaneDist;
    if (sep <= 0.15) {
      contacts.push({
        x: p.x,
        y: p.y,
        depth: Math.max(0, -sep),
        normalImpulse: 0,
        tangentImpulse: 0,
      });
    }
  }

  if (contacts.length === 0) return null;

  return { a, b, nx, ny, contacts };
}

export function detectCollision(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    return collideCircleCircle(a, b);
  }
  if (a.shape === 'circle' && b.shape === 'box') {
    return collideCircleBox(a, b, false);
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    return collideCircleBox(b, a, true);
  }
  return collideBoxBox(a, b);
}

export class PhysicsWorld {
  constructor() {
    this.bodies = [];
    this.groundBody = createBody({
      id: '__ground__',
      kind: 'static',
      shape: 'box',
      x: WORLD_WIDTH * 0.5,
      y: GROUND_Y + 200,
      width: WORLD_WIDTH * 4,
      height: 400,
      isStatic: true,
      material: 'static',
      restitution: 0.12,
      friction: 0.8,
    });
  }

  reset() {
    this.bodies = [];
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  wakeAll() {
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (!b.isStatic) {
        b.sleeping = false;
        b.sleepTimer = 0;
      }
    }
  }

  wakeNear(x, y, radius) {
    const rSq = radius * radius;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.isStatic || b.dead || !b.sleeping) continue;
      const dx = b.x - x;
      const dy = b.y - y;
      const pad = b.shape === 'circle' ? b.radius : Math.max(b.hw, b.hh);
      if (dx * dx + dy * dy <= (radius + pad) * (radius + pad)) {
        b.sleeping = false;
        b.sleepTimer = 0;
      }
    }
  }

  step(dt, onImpact) {
    // Choose adaptive substeps if a fast projectile (e.g. Chuck dash) is flying
    let maxSpeedSq = 0;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.isStatic || b.dead || b.sleeping) continue;
      const s2 = b.vx * b.vx + b.vy * b.vy;
      if (s2 > maxSpeedSq) maxSpeedSq = s2;
    }

    const substeps = maxSpeedSq > 680 * 680 ? 4 : 2;
    const subDt = dt / substeps;
    const iterations = substeps === 4 ? 8 : 10;

    // Collect highest impact per body pair across substeps so damage isn't double-counted
    const impactMap = new Map();

    for (let s = 0; s < substeps; s++) {
      this.stepSub(subDt, iterations, impactMap);
    }

    if (onImpact && impactMap.size > 0) {
      for (const hit of impactMap.values()) {
        onImpact(hit);
      }
    }

    // Update sleep timers once per full step
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.isStatic || b.dead) continue;
      b.age += dt;
      if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);

      if (b.sleeping) continue;
      const speedSq = b.vx * b.vx + b.vy * b.vy;
      if (speedSq < SLEEP_LIN_SQ && Math.abs(b.omega) < SLEEP_ANG && b.kind !== 'egg') {
        b.sleepTimer += dt;
        if (b.sleepTimer >= SLEEP_TIME_REQUIRED) {
          b.sleeping = true;
          b.vx = 0;
          b.vy = 0;
          b.omega = 0;
        }
      } else {
        b.sleepTimer = 0;
      }
    }
  }

  stepSub(dt, iterations, impactMap) {
    const active = [];
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (!b.dead) active.push(b);
    }

    // 1. Integrate forces -> velocities
    const linDamp = Math.max(0, 1 - LINEAR_DAMPING * dt);
    const angDamp = Math.max(0, 1 - ANGULAR_DAMPING * dt);
    for (let i = 0; i < active.length; i++) {
      const b = active[i];
      if (b.isStatic || b.sleeping) continue;
      b.vy += GRAVITY * dt;
      b.vx *= linDamp;
      b.vy *= linDamp;
      b.omega *= angDamp;
    }

    // 2. Broadphase AABBs & Narrowphase manifolds
    const n = active.length;
    const aabbs = new Array(n);
    for (let i = 0; i < n; i++) {
      aabbs[i] = getBodyAABB(active[i]);
    }

    const manifolds = [];

    // Ground collisions first
    for (let i = 0; i < n; i++) {
      const b = active[i];
      if (b.isStatic || b.sleeping) continue;
      if (aabbs[i].maxY >= GROUND_Y - 1) {
        const m = detectCollision(b, this.groundBody);
        if (m) manifolds.push(m);
      }
    }

    // Pairwise collisions
    for (let i = 0; i < n; i++) {
      const a = active[i];
      const boxA = aabbs[i];
      for (let j = i + 1; j < n; j++) {
        const b = active[j];
        if (a.isStatic && b.isStatic) continue;
        if ((a.isStatic || a.sleeping) && (b.isStatic || b.sleeping)) continue;
        // Skip friendly collisions between split birds in their first 0.25s
        if (a.kind === 'bird' && b.kind === 'bird' && (a.age < 0.3 || b.age < 0.3)) continue;
        // Skip egg colliding with Matilda immediately on drop
        if ((a.kind === 'egg' && b.kind === 'bird') || (b.kind === 'egg' && a.kind === 'bird')) continue;

        if (!aabbOverlap(boxA, aabbs[j])) continue;
        const m = detectCollision(a, b);
        if (m) {
          // Wake sleeping body if hit by an energetic moving body
          if (a.sleeping && !b.isStatic) {
            const spdSq = b.vx * b.vx + b.vy * b.vy;
            if (spdSq > 22 * 22 || Math.abs(b.omega) > 0.25) {
              a.sleeping = false;
              a.sleepTimer = 0;
            }
          } else if (b.sleeping && !a.isStatic) {
            const spdSq = a.vx * a.vx + a.vy * a.vy;
            if (spdSq > 22 * 22 || Math.abs(a.omega) > 0.25) {
              b.sleeping = false;
              b.sleepTimer = 0;
            }
          }
          manifolds.push(m);
        }
      }
    }

    // Record pre-solve closing speeds for clean impact damage calculation
    for (let i = 0; i < manifolds.length; i++) {
      const m = manifolds[i];
      const { a, b, nx, ny, contacts } = m;
      let maxClosing = 0;
      let hitX = contacts[0].x;
      let hitY = contacts[0].y;
      for (let c = 0; c < contacts.length; c++) {
        const cp = contacts[c];
        const rAx = cp.x - a.x;
        const rAy = cp.y - a.y;
        const rBx = cp.x - b.x;
        const rBy = cp.y - b.y;
        const rvx = (b.vx - b.omega * rBy) - (a.vx - a.omega * rAy);
        const rvy = (b.vy + b.omega * rBx) - (a.vy + a.omega * rAx);
        const closing = -(rvx * nx + rvy * ny);
        if (closing > maxClosing) {
          maxClosing = closing;
          hitX = cp.x;
          hitY = cp.y;
        }
      }
      m.preClosing = maxClosing;
      m.hitX = hitX;
      m.hitY = hitY;
      m.preVxA = a.vx;
      m.preVyA = a.vy;
      m.preVxB = b.vx;
      m.preVyB = b.vy;
    }

    // 3. Sequential impulse velocity solver
    for (let iter = 0; iter < iterations; iter++) {
      for (let i = 0; i < manifolds.length; i++) {
        const m = manifolds[i];
        const { a, b, nx, ny, contacts } = m;
        const eBase = Math.min(a.restitution, b.restitution);
        const mu = Math.sqrt(a.friction * b.friction);
        const tx = -ny;
        const ty = nx;

        for (let c = 0; c < contacts.length; c++) {
          const cp = contacts[c];
          const rAx = cp.x - a.x;
          const rAy = cp.y - a.y;
          const rBx = cp.x - b.x;
          const rBy = cp.y - b.y;

          // Normal impulse
          let rvx = (b.vx - b.omega * rBy) - (a.vx - a.omega * rAy);
          let rvy = (b.vy + b.omega * rBx) - (a.vy + a.omega * rAx);
          const vn = rvx * nx + rvy * ny;

          const rAxN = rAx * ny - rAy * nx;
          const rBxN = rBx * ny - rBy * nx;
          const invMassSum =
            a.invMass + b.invMass +
            rAxN * rAxN * a.invInertia +
            rBxN * rBxN * b.invInertia;

          if (invMassSum > 0) {
            const e = iter === 0 && m.preClosing > RESTITUTION_THRESHOLD ? eBase : 0;
            const j = -(1 + e) * vn / invMassSum;
            const oldImp = cp.normalImpulse;
            cp.normalImpulse = Math.max(oldImp + j, 0);
            const dJ = cp.normalImpulse - oldImp;

            const jx = dJ * nx;
            const jy = dJ * ny;

            if (!a.isStatic && !a.sleeping) {
              a.vx -= jx * a.invMass;
              a.vy -= jy * a.invMass;
              a.omega -= (rAx * jy - rAy * jx) * a.invInertia;
            }
            if (!b.isStatic && !b.sleeping) {
              b.vx += jx * b.invMass;
              b.vy += jy * b.invMass;
              b.omega += (rBx * jy - rBy * jx) * b.invInertia;
            }
          }

          // Friction (tangent) impulse
          rvx = (b.vx - b.omega * rBy) - (a.vx - a.omega * rAy);
          rvy = (b.vy + b.omega * rBx) - (a.vy + a.omega * rAx);
          const vt = rvx * tx + rvy * ty;

          const rAxT = rAx * ty - rAy * tx;
          const rBxT = rBx * ty - rBy * tx;
          const invMassSumT =
            a.invMass + b.invMass +
            rAxT * rAxT * a.invInertia +
            rBxT * rBxT * b.invInertia;

          if (invMassSumT > 0) {
            const jt = -vt / invMassSumT;
            const maxF = mu * cp.normalImpulse;
            const oldT = cp.tangentImpulse;
            cp.tangentImpulse = clamp(oldT + jt, -maxF, maxF);
            const dJt = cp.tangentImpulse - oldT;

            const jtx = dJt * tx;
            const jty = dJt * ty;

            if (!a.isStatic && !a.sleeping) {
              a.vx -= jtx * a.invMass;
              a.vy -= jty * a.invMass;
              a.omega -= (rAx * jty - rAy * jtx) * a.invInertia;
            }
            if (!b.isStatic && !b.sleeping) {
              b.vx += jtx * b.invMass;
              b.vy += jty * b.invMass;
              b.omega += (rBx * jty - rBy * jtx) * b.invInertia;
            }
          }
        }
      }
    }

    // 4. Integrate positions
    for (let i = 0; i < active.length; i++) {
      const b = active[i];
      if (b.isStatic || b.sleeping) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.omega * dt;
    }

    // 5. Positional correction (Baumgarte slop)
    for (let i = 0; i < manifolds.length; i++) {
      const m = manifolds[i];
      const { a, b, nx, ny, contacts } = m;
      const invA = a.isStatic || a.sleeping ? 0 : a.invMass;
      const invB = b.isStatic || b.sleeping ? 0 : b.invMass;
      const invSum = invA + invB;
      if (invSum <= 0) continue;

      const invCount = 1 / contacts.length;
      for (let c = 0; c < contacts.length; c++) {
        const pen = Math.max(contacts[c].depth - SLOP, 0);
        if (pen <= 0) continue;
        const corr = (pen / invSum) * BAUMGARTE_PERCENT * invCount;
        const cx = corr * nx;
        const cy = corr * ny;
        if (invA > 0) {
          a.x -= cx * invA;
          a.y -= cy * invA;
        }
        if (invB > 0) {
          b.x += cx * invB;
          b.y += cy * invB;
        }
      }
    }

    // 6. Report significant impacts
    for (let i = 0; i < manifolds.length; i++) {
      const m = manifolds[i];
      let totalImpulse = 0;
      for (let c = 0; c < m.contacts.length; c++) {
        totalImpulse += m.contacts[c].normalImpulse;
      }
      if (m.preClosing > 24 || totalImpulse > 40 || m.a.kind === 'egg' || m.b.kind === 'egg') {
        const idA = String(m.a.id);
        const idB = String(m.b.id);
        const key = idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
        const prev = impactMap.get(key);
        if (!prev || m.preClosing > prev.closingSpeed) {
          impactMap.set(key, {
            a: m.a,
            b: m.b,
            closingSpeed: m.preClosing,
            impulse: totalImpulse,
            x: m.hitX,
            y: m.hitY,
            nx: m.nx,
            ny: m.ny,
            preVxA: m.preVxA,
            preVyA: m.preVyA,
            preVxB: m.preVxB,
            preVyB: m.preVyB,
          });
        }
      }
    }
  }
}
