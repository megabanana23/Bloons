// Illustrated Cartoon-Arcade Canvas Renderer with Parallax Worlds, Smooth Camera & Tactile Physics Visuals

import { WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y } from './physics.js';
import { MATERIALS, BIRD_TYPES } from './birds.js';
import { SLING_X, SLING_Y, SLING_BASE_TOP, MAX_PULL, MIN_PULL } from './simulation.js';

const THEMES = {
  sunset: {
    skyTop: '#e8587a',
    skyMid: '#f69a74',
    skyBot: '#ffd588',
    sunColor: '#fff3ba',
    sunGlow: 'rgba(255, 232, 148, 0.35)',
    cloudColor: 'rgba(255, 240, 210, 0.65)',
    farHill: '#c96f7b',
    midHill: '#9a536f',
    nearHill: '#6c3c60',
    grassTop: '#f0b83a',
    grassShade: '#cc8528',
    brickFill: '#6d4862',
    brickStroke: '#382035',
    brickHighlight: '#8b5e7c',
    dirtFill: '#4f324a',
  },
  meadow: {
    skyTop: '#2b95e8',
    skyMid: '#6fc5ff',
    skyBot: '#cbeeff',
    sunColor: '#fff7c2',
    sunGlow: 'rgba(255, 246, 173, 0.35)',
    cloudColor: 'rgba(255, 255, 255, 0.85)',
    farHill: '#79c28a',
    midHill: '#52a869',
    nearHill: '#398a52',
    grassTop: '#5fd455',
    grassShade: '#399e3d',
    brickFill: '#8b5e3c',
    brickStroke: '#4a2e1a',
    brickHighlight: '#a9774f',
    dirtFill: '#6a4429',
  },
  twilight: {
    skyTop: '#100d33',
    skyMid: '#261e5c',
    skyBot: '#56397d',
    sunColor: '#fff0c4',
    sunGlow: 'rgba(250, 187, 126, 0.25)',
    cloudColor: 'rgba(130, 112, 185, 0.32)',
    farHill: '#372a66',
    midHill: '#292052',
    nearHill: '#1d163d',
    grassTop: '#5a63a8',
    grassShade: '#3d4380',
    brickFill: '#453d6b',
    brickStroke: '#1d1836',
    brickHighlight: '#61578f',
    dirtFill: '#2c254a',
    stars: true,
  },
};

export class AngryBirdsRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.viewW = 1280;
    this.viewH = 720;
    this.dpr = 1;

    // Camera state (world coords at viewport left/bottom & scale)
    this.camX = 0;
    this.camY = 0;
    this.camZoom = 1;
    this.targetCamX = 0;
    this.targetCamZoom = 1;
    this.manualPan = false;
    this.manualPanTimer = 0;
    this.overviewMode = false;
    this.introTimer = 0;

    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.viewW = w;
    this.viewH = h;
  }

  startLevelIntro() {
    this.overviewMode = false;
    this.manualPan = false;
    this.introTimer = 1.65;
    // Start focused on the fortress, then glide smoothly back to slingshot
    const fitZoom = this.getFitAllZoom();
    this.camZoom = Math.max(fitZoom, this.getDefaultZoom());
    this.camX = Math.max(0, 1180 - (this.viewW / this.camZoom) * 0.55);
  }

  toggleOverview() {
    this.overviewMode = !this.overviewMode;
    this.manualPan = false;
    this.introTimer = 0;
    return this.overviewMode;
  }

  getFitAllZoom() {
    // Fit world width ~1600 and height 720 into current viewport
    const zx = this.viewW / 1600;
    const zy = this.viewH / WORLD_HEIGHT;
    return Math.min(zx, zy);
  }

  getDefaultZoom() {
    // Frame nicely so both slingshot and most/all of the fortress feel grand & legible
    const baseHeightZoom = this.viewH / WORLD_HEIGHT;
    const minWidthZoom = this.viewW / 1540;
    // On desktop widescreen, show almost the entire arena at once; on narrower phones, zoom slightly closer and pan
    return Math.max(minWidthZoom, Math.min(baseHeightZoom * 1.02, this.viewW / 1080));
  }

  panByScreenDelta(dxScreen) {
    this.manualPan = true;
    this.manualPanTimer = 4.0;
    this.introTimer = 0;
    this.targetCamX -= dxScreen / this.camZoom;
    this.clampCameraTargets();
    this.camX = this.targetCamX;
  }

  zoomByFactor(factor) {
    this.introTimer = 0;
    this.manualPan = true;
    this.manualPanTimer = 4.0;
    const minZ = this.getFitAllZoom() * 0.94;
    const maxZ = Math.max(minZ * 1.6, (this.viewH / WORLD_HEIGHT) * 1.35);
    this.targetCamZoom = Math.max(minZ, Math.min(maxZ, this.targetCamZoom * factor));
    this.clampCameraTargets();
  }

  clampCameraTargets() {
    const visibleW = this.viewW / this.targetCamZoom;
    const maxCamX = Math.max(0, WORLD_WIDTH - visibleW);
    if (visibleW >= WORLD_WIDTH) {
      this.targetCamX = (WORLD_WIDTH - visibleW) * 0.5;
    } else {
      this.targetCamX = Math.max(-40, Math.min(maxCamX + 40, this.targetCamX));
    }
  }

  screenToWorld(sx, sy) {
    const visibleH = this.viewH / this.camZoom;
    const baseY = WORLD_HEIGHT - visibleH;
    return {
      x: this.camX + sx / this.camZoom,
      y: baseY + sy / this.camZoom,
    };
  }

  worldToScreen(wx, wy) {
    const visibleH = this.viewH / this.camZoom;
    const baseY = WORLD_HEIGHT - visibleH;
    return {
      x: (wx - this.camX) * this.camZoom,
      y: (wy - baseY) * this.camZoom,
    };
  }

  updateCamera(sim, dt) {
    const fitZoom = this.getFitAllZoom();
    const defaultZoom = this.getDefaultZoom();

    if (this.introTimer > 0) {
      this.introTimer = Math.max(0, this.introTimer - dt);
      if (this.introTimer > 0.75) {
        this.targetCamZoom = defaultZoom;
        this.targetCamX = 1140 - (this.viewW / defaultZoom) * 0.52;
      } else {
        this.targetCamZoom = defaultZoom;
        this.targetCamX = 40;
      }
    } else if (this.overviewMode) {
      this.targetCamZoom = fitZoom;
      const visW = this.viewW / fitZoom;
      this.targetCamX = (1600 - visW) * 0.5;
    } else if (sim.state === 'flying' || sim.state === 'settling') {
      this.manualPan = false;
      this.targetCamZoom = Math.min(defaultZoom, this.viewH / WORLD_HEIGHT);
      const visW = this.viewW / this.targetCamZoom;
      let focusX = 1140;
      if (sim.activeBirds.length > 0) {
        const lead = sim.activeBirds[0];
        focusX = Math.max(SLING_X + 180, Math.min(1380, lead.x + 140));
      }
      this.targetCamX = focusX - visW * 0.48;
    } else if (sim.isAiming) {
      this.manualPan = false;
      this.targetCamZoom = defaultZoom;
      // Pull slightly right as the player aims so you see the target trajectory clearly
      const pullRatio = Math.min(1, Math.hypot(sim.pullX, sim.pullY) / MAX_PULL);
      this.targetCamX = 20 + pullRatio * 90;
    } else if (this.manualPan) {
      this.manualPanTimer -= dt;
      if (this.manualPanTimer <= 0) this.manualPan = false;
    } else {
      this.targetCamZoom = defaultZoom;
      this.targetCamX = 20;
    }

    this.clampCameraTargets();

    const lerpRate = Math.min(1, dt * 6.5);
    this.camX += (this.targetCamX - this.camX) * lerpRate;
    this.camZoom += (this.targetCamZoom - this.camZoom) * lerpRate;

    const visibleH = this.viewH / this.camZoom;
    this.camY = WORLD_HEIGHT - visibleH;
  }

  render(sim, dt = 1 / 60) {
    this.updateCamera(sim, dt);
    const ctx = this.ctx;
    const theme = THEMES[sim.level.world] || THEMES.sunset;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Sky & parallax backdrop (in screen coordinates)
    this.drawBackdrop(ctx, theme, sim.time);

    // 2. Camera transform + screen shake
    const shakeX = sim.screenShake > 0.2 ? (Math.random() - 0.5) * sim.screenShake : 0;
    const shakeY = sim.screenShake > 0.2 ? (Math.random() - 0.5) * sim.screenShake : 0;

    ctx.save();
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX + shakeX, -this.camY + shakeY);

    // 3. Ground terrain
    this.drawGround(ctx, theme);

    // 4. Static cliffs & slingshot pedestal
    for (let i = 0; i < sim.world.bodies.length; i++) {
      const b = sim.world.bodies[i];
      if (!b.dead && b.kind === 'static') {
        this.drawStaticPlatform(ctx, b, theme);
      }
    }

    // 5. Previous shot ghost trajectory + current flight trail
    this.drawDotTrail(ctx, sim.lastShotTrail, 'rgba(255, 255, 255, 0.34)', 'rgba(20, 14, 42, 0.25)');
    this.drawDotTrail(ctx, sim.currentTrail, 'rgba(255, 255, 255, 0.88)', 'rgba(20, 14, 42, 0.45)');

    // 6. Slingshot BACK fork & back rubber band
    const birdInSling = sim.state === 'aiming' && sim.currentBirdType;
    const pouchX = SLING_X + (birdInSling ? sim.pullX : 0);
    const pouchY = SLING_Y + (birdInSling ? sim.pullY : 0);
    this.drawSlingshotBack(ctx, pouchX, pouchY, !!birdInSling);

    // 7. Waiting birds queue behind slingshot
    this.drawWaitingQueue(ctx, sim);

    // 8. Aiming dotted trajectory preview
    if (birdInSling && Math.hypot(sim.pullX, sim.pullY) >= MIN_PULL) {
      const pts = sim.getTrajectoryPoints(sim.pullX, sim.pullY, 22, 0.048);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const alpha = Math.max(0.14, 1 - i / (pts.length + 2));
        const r = Math.max(2.6, 5.2 - i * 0.12);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(24, 15, 44, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 9. Bird currently seated in the slingshot
    if (birdInSling) {
      const aimAngle = sim.isAiming ? Math.atan2(-sim.pullY, -sim.pullX) * 0.28 : 0;
      this.drawBird(ctx, sim.currentBirdType, pouchX, pouchY, BIRD_TYPES[sim.currentBirdType].radius, aimAngle, {
        time: sim.time,
        angry: sim.isAiming,
        inFlight: false,
      });
    }

    // 10. Slingshot FRONT fork, leather pouch & front rubber band
    this.drawSlingshotFront(ctx, pouchX, pouchY, !!birdInSling);

    // 11. Blocks, Pigs, Eggs, and Flying Birds
    const lookTarget = sim.activeBirds[0] || (birdInSling ? { x: pouchX, y: pouchY } : null);
    for (let i = 0; i < sim.world.bodies.length; i++) {
      const b = sim.world.bodies[i];
      if (b.dead || b.kind === 'static') continue;
      if (b.kind === 'block') this.drawBlock(ctx, b, sim.time);
    }
    for (let i = 0; i < sim.world.bodies.length; i++) {
      const b = sim.world.bodies[i];
      if (b.dead || b.kind !== 'pig') continue;
      this.drawPig(ctx, b, sim.time, lookTarget);
    }
    for (let i = 0; i < sim.world.bodies.length; i++) {
      const b = sim.world.bodies[i];
      if (b.dead || b.kind !== 'egg') continue;
      this.drawEgg(ctx, b);
    }
    for (let i = 0; i < sim.world.bodies.length; i++) {
      const b = sim.world.bodies[i];
      if (b.dead || b.kind !== 'bird') continue;
      const rot = b.hasCollided ? b.angle : Math.atan2(b.vy, b.vx) * 0.45;
      this.drawBird(ctx, b.birdType, b.x, b.y, b.radius, rot, {
        time: sim.time,
        angry: true,
        inFlight: true,
        fuseTimer: b.fuseTimer,
        abilityUsed: b.abilityUsed,
      });
    }

    // 12. Shockwaves, Particles & Score Popups
    this.drawShockwaves(ctx, sim.shockwaves);
    this.drawParticles(ctx, sim.particles);
    this.drawPopups(ctx, sim.popups);

    ctx.restore();
    ctx.restore();
  }

  drawBackdrop(ctx, theme, time) {
    const w = this.viewW;
    const h = this.viewH;

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.55, theme.skyMid);
    sky.addColorStop(1, theme.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars in Twilight world
    if (theme.stars) {
      ctx.save();
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 197.3) % 1000) / 1000 * w;
        const sy = ((i * 83.7) % 1000) / 1000 * (h * 0.56);
        const tw = 0.45 + 0.55 * Math.sin(time * 2.2 + i * 1.7);
        ctx.fillStyle = `rgba(255, 248, 220, ${tw.toFixed(2)})`;
        const sz = i % 5 === 0 ? 3 : 2;
        ctx.fillRect(sx, sy, sz, sz);
      }
      ctx.restore();
    }

    // Sun / Crescent Moon with soft glow
    const sunX = w * 0.64 - this.camX * 0.04;
    const sunY = h * 0.38;
    const sunR = Math.min(w, h) * (theme.stars ? 0.08 : 0.16);
    const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 2.1);
    glow.addColorStop(0, theme.sunGlow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = theme.sunColor;
    if (theme.stars) {
      // Draw a crisp true crescent moon path without an opaque occluder circle
      ctx.save();
      ctx.translate(sunX, sunY);
      ctx.beginPath();
      ctx.arc(0, 0, sunR, 0.35 * Math.PI, 1.65 * Math.PI, false);
      ctx.quadraticCurveTo(-sunR * 0.28, 0, sunR * Math.cos(0.35 * Math.PI), sunR * Math.sin(0.35 * Math.PI));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft parallax clouds
    ctx.fillStyle = theme.cloudColor;
    for (let i = 0; i < 6; i++) {
      const cx = (((i * 310 + time * (8 + (i % 3) * 4) - this.camX * 0.09) % (w + 360)) + (w + 360)) % (w + 360) - 180;
      const cy = h * (0.14 + (i % 3) * 0.12);
      const cw = 90 + (i % 3) * 38;
      ctx.beginPath();
      ctx.moveTo(cx + cw * 0.55, cy);
      ctx.ellipse(cx, cy, cw * 0.55, 18, 0, 0, Math.PI * 2);
      ctx.moveTo(cx - cw * 0.28 + cw * 0.34, cy + 5);
      ctx.ellipse(cx - cw * 0.28, cy + 5, cw * 0.34, 14, 0, 0, Math.PI * 2);
      ctx.moveTo(cx + cw * 0.28 + cw * 0.32, cy + 6);
      ctx.ellipse(cx + cw * 0.28, cy + 6, cw * 0.32, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layered parallax hills
    const horizon = h * 0.86;
    this.drawHills(ctx, w, h, horizon - h * 0.14, 46, 0.0026, this.camX * 0.08, theme.farHill);
    this.drawHills(ctx, w, h, horizon - h * 0.08, 36, 0.0041, this.camX * 0.16 + 1.4, theme.midHill);
    this.drawHills(ctx, w, h, horizon - h * 0.02, 26, 0.0062, this.camX * 0.26 + 3.1, theme.nearHill);
  }

  drawHills(ctx, w, h, baseY, amp, freq, phase, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 24; x += 24) {
      const y = baseY - Math.sin(x * freq + phase * 0.01) * amp - Math.cos(x * freq * 1.7 + phase * 0.007) * (amp * 0.42);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  drawGround(ctx, theme) {
    const startX = -300;
    const width = WORLD_WIDTH + 600;
    const groundH = WORLD_HEIGHT - GROUND_Y + 260;

    // Brick / soil base
    ctx.fillStyle = theme.brickFill;
    ctx.fillRect(startX, GROUND_Y, width, groundH);

    // Masonry brick seams
    ctx.strokeStyle = theme.brickStroke;
    ctx.lineWidth = 2;
    const brickW = 54;
    const brickH = 26;
    for (let row = 0; row < 5; row++) {
      const y = GROUND_Y + 18 + row * brickH;
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(startX + width, y);
      ctx.stroke();

      const offset = (row % 2) * (brickW * 0.5);
      for (let x = startX + offset; x < startX + width; x += brickW) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + brickH);
        ctx.stroke();
      }
    }

    // Lush turf cap along GROUND_Y
    ctx.fillStyle = theme.grassShade;
    ctx.fillRect(startX, GROUND_Y, width, 18);
    ctx.fillStyle = theme.grassTop;
    ctx.fillRect(startX, GROUND_Y, width, 10);

    // Scalloped grass tufts
    ctx.fillStyle = theme.grassTop;
    for (let x = startX; x < startX + width; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 2);
      ctx.lineTo(x + 8, GROUND_Y - 6);
      ctx.lineTo(x + 15, GROUND_Y + 2);
      ctx.fill();
    }

    ctx.strokeStyle = theme.brickStroke;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(startX, GROUND_Y);
    ctx.lineTo(startX + width, GROUND_Y);
    ctx.stroke();
  }

  drawStaticPlatform(ctx, b, theme) {
    const x = b.x - b.hw;
    const y = b.y - b.hh;
    const w = b.width;
    const h = b.height;

    ctx.save();
    ctx.fillStyle = theme.brickFill;
    ctx.fillRect(x, y, w, h);

    // Brick detail inside platform
    ctx.strokeStyle = theme.brickStroke;
    ctx.lineWidth = 2;
    const rowH = 24;
    const colW = 48;
    for (let ry = y + 16; ry < y + h; ry += rowH) {
      ctx.beginPath();
      ctx.moveTo(x, ry);
      ctx.lineTo(x + w, ry);
      ctx.stroke();
      const rowIdx = Math.floor((ry - y) / rowH);
      const off = (rowIdx % 2) * (colW * 0.5);
      for (let rx = x + off + colW * 0.5; rx < x + w; rx += colW) {
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, Math.min(y + h, ry + rowH));
        ctx.stroke();
      }
    }

    // Grassy top trim
    ctx.fillStyle = theme.grassShade;
    ctx.fillRect(x - 3, y, w + 6, 15);
    ctx.fillStyle = theme.grassTop;
    ctx.fillRect(x - 3, y, w + 6, 9);

    ctx.strokeStyle = theme.brickStroke;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  drawDotTrail(ctx, trail, fill, stroke) {
    if (!trail || trail.length === 0) return;
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r || 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSlingshotBack(ctx, pouchX, pouchY, hasBird) {
    const baseX = SLING_X;
    const baseY = SLING_BASE_TOP;
    const backTipX = SLING_X + 16;
    const backTipY = SLING_Y - 4;

    ctx.save();
    // Back wooden prong
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#3b1c0a';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY + 2);
    ctx.lineTo(baseX, SLING_Y + 28);
    ctx.lineTo(backTipX, backTipY);
    ctx.stroke();

    ctx.strokeStyle = '#995424';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY + 2);
    ctx.lineTo(baseX, SLING_Y + 28);
    ctx.lineTo(backTipX, backTipY);
    ctx.stroke();

    // Back elastic band
    const stretch = Math.hypot(pouchX - SLING_X, pouchY - SLING_Y) / MAX_PULL;
    const bandW = Math.max(4.5, 9 - stretch * 3.5);
    const bandTargetX = hasBird ? pouchX : SLING_X - 4;
    const bandTargetY = hasBird ? pouchY : SLING_Y + 4;

    ctx.strokeStyle = '#2d1308';
    ctx.lineWidth = bandW + 3;
    ctx.beginPath();
    ctx.moveTo(backTipX, backTipY + 4);
    ctx.lineTo(bandTargetX, bandTargetY);
    ctx.stroke();

    ctx.strokeStyle = '#6d2c14';
    ctx.lineWidth = bandW;
    ctx.beginPath();
    ctx.moveTo(backTipX, backTipY + 4);
    ctx.lineTo(bandTargetX, bandTargetY);
    ctx.stroke();

    ctx.restore();
  }

  drawSlingshotFront(ctx, pouchX, pouchY, hasBird) {
    const baseX = SLING_X;
    const baseY = SLING_BASE_TOP;
    const frontTipX = SLING_X - 18;
    const frontTipY = SLING_Y - 2;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const stretch = Math.hypot(pouchX - SLING_X, pouchY - SLING_Y) / MAX_PULL;
    const bandW = Math.max(4.5, 9 - stretch * 3.5);

    // Leather pouch behind front band
    if (hasBird) {
      const ang = Math.atan2(SLING_Y - pouchY, SLING_X - pouchX);
      ctx.save();
      ctx.translate(pouchX - Math.cos(ang) * 10, pouchY - Math.sin(ang) * 10);
      ctx.rotate(ang);
      ctx.fillStyle = '#522310';
      ctx.strokeStyle = '#240c04';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Front elastic band
    const bandTargetX = hasBird ? pouchX : SLING_X - 4;
    const bandTargetY = hasBird ? pouchY : SLING_Y + 4;

    ctx.strokeStyle = '#2d1308';
    ctx.lineWidth = bandW + 3;
    ctx.beginPath();
    ctx.moveTo(frontTipX, frontTipY + 4);
    ctx.lineTo(bandTargetX, bandTargetY);
    ctx.stroke();

    ctx.strokeStyle = '#803418';
    ctx.lineWidth = bandW;
    ctx.beginPath();
    ctx.moveTo(frontTipX, frontTipY + 4);
    ctx.lineTo(bandTargetX, bandTargetY);
    ctx.stroke();

    // Front wooden fork + base trunk
    ctx.strokeStyle = '#3b1c0a';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY + 2);
    ctx.lineTo(baseX, SLING_Y + 28);
    ctx.lineTo(frontTipX, frontTipY);
    ctx.stroke();

    ctx.strokeStyle = '#c47434';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY + 2);
    ctx.lineTo(baseX, SLING_Y + 28);
    ctx.lineTo(frontTipX, frontTipY);
    ctx.stroke();

    // Specular timber highlight
    ctx.strokeStyle = '#e8a258';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(baseX - 3, baseY - 6);
    ctx.lineTo(baseX - 3, SLING_Y + 28);
    ctx.lineTo(frontTipX - 2, frontTipY + 4);
    ctx.stroke();

    // Rope bindings on fork & trunk (just like arcade/sling.png!)
    ctx.fillStyle = '#e09a4b';
    ctx.strokeStyle = '#3b1c0a';
    ctx.lineWidth = 2;
    ctx.fillRect(baseX - 11, SLING_Y + 34, 22, 12);
    ctx.strokeRect(baseX - 11, SLING_Y + 34, 22, 12);
    ctx.fillRect(frontTipX - 9, frontTipY - 2, 18, 9);
    ctx.strokeRect(frontTipX - 9, frontTipY - 2, 18, 9);

    ctx.restore();
  }

  drawWaitingQueue(ctx, sim) {
    const count = sim.birdQueue.length;
    if (count === 0) return;
    const spacing = Math.min(34, 126 / Math.max(1, count - 1 || 1));
    for (let i = 0; i < count; i++) {
      const type = sim.birdQueue[i];
      const def = BIRD_TYPES[type];
      const hop = Math.abs(Math.sin(sim.time * 2.8 + i * 1.4)) * (i === 0 ? 7 : 3);
      const bx = SLING_X - 54 - i * spacing;
      const by = SLING_BASE_TOP - def.radius * 0.9 - hop;
      this.drawBird(ctx, type, bx, by, def.radius * 0.88, 0, {
        time: sim.time + i * 0.9,
        angry: false,
        inFlight: false,
      });
    }
  }

  drawBlock(ctx, b, time) {
    const mat = MATERIALS[b.material] || MATERIALS.wood;
    const damageRatio = 1 - Math.max(0, b.hp / b.maxHp);

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    if (b.shape === 'circle') {
      // Rolling stone boulder
      const r = b.radius;
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
      grad.addColorStop(0, mat.colorLight);
      grad.addColorStop(0.65, mat.color);
      grad.addColorStop(1, mat.colorDark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = mat.stroke;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Facet speck + cracks
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, -r * 0.28, r * 0.28, r * 0.16, -0.5, 0, Math.PI * 2);
      ctx.fill();
      if (damageRatio > 0.25) {
        this.drawCracks(ctx, r * 0.7, r * 0.7, damageRatio);
      }
      ctx.restore();
      return;
    }

    const hw = b.hw;
    const hh = b.hh;

    if (b.material === 'glass') {
      ctx.fillStyle = 'rgba(140, 227, 255, 0.72)';
      ctx.fillRect(-hw, -hh, b.width, b.height);

      // Glossy diagonal glass sheen
      ctx.save();
      ctx.beginPath();
      ctx.rect(-hw, -hh, b.width, b.height);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.moveTo(-hw - 6, -hh);
      ctx.lineTo(-hw + 14, -hh);
      ctx.lineTo(-hw - 6, -hh + 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(-hw + 2, -hh + 2, b.width - 4, 4);
      ctx.restore();

      ctx.strokeStyle = mat.stroke;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-hw, -hh, b.width, b.height);
    } else if (b.material === 'tnt') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 7);
      ctx.fillStyle = mat.color;
      ctx.fillRect(-hw, -hh, b.width, b.height);

      // Timber frame
      ctx.strokeStyle = '#6e2c14';
      ctx.lineWidth = 5;
      ctx.strokeRect(-hw + 2.5, -hh + 2.5, b.width - 5, b.height - 5);

      // Yellow hazard band
      ctx.fillStyle = pulse > 0.5 ? '#ffe047' : '#ffcf24';
      ctx.fillRect(-hw + 4, -8, b.width - 8, 16);

      // Crisp TNT label
      ctx.fillStyle = '#2d0808';
      ctx.font = '900 12px "Fredoka", "Nunito", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 1);

      ctx.strokeStyle = mat.stroke;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-hw, -hh, b.width, b.height);
    } else if (b.material === 'stone') {
      ctx.fillStyle = mat.color;
      ctx.fillRect(-hw, -hh, b.width, b.height);
      // Bevel highlights
      ctx.fillStyle = mat.colorLight;
      ctx.fillRect(-hw + 2, -hh + 2, b.width - 4, 4);
      ctx.fillStyle = mat.colorDark;
      ctx.fillRect(-hw + 2, hh - 6, b.width - 4, 4);

      // Mortar line if wide or tall
      ctx.strokeStyle = 'rgba(35, 42, 54, 0.35)';
      ctx.lineWidth = 1.5;
      if (b.width > 56) {
        ctx.beginPath();
        ctx.moveTo(0, -hh + 3);
        ctx.lineTo(0, hh - 3);
        ctx.stroke();
      } else if (b.height > 56) {
        ctx.beginPath();
        ctx.moveTo(-hw + 3, 0);
        ctx.lineTo(hw - 3, 0);
        ctx.stroke();
      }

      ctx.strokeStyle = mat.stroke;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-hw, -hh, b.width, b.height);
    } else {
      // Wood plank
      ctx.fillStyle = mat.color;
      ctx.fillRect(-hw, -hh, b.width, b.height);
      // Top highlight & bottom shadow
      ctx.fillStyle = mat.colorLight;
      ctx.fillRect(-hw + 2, -hh + 2, b.width - 4, 3.5);
      ctx.fillStyle = mat.colorDark;
      ctx.fillRect(-hw + 2, hh - 5.5, b.width - 4, 3.5);

      // Subtle wood grain line
      ctx.strokeStyle = 'rgba(110, 54, 14, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (b.width >= b.height) {
        ctx.moveTo(-hw + 6, 0);
        ctx.lineTo(hw - 6, 0);
      } else {
        ctx.moveTo(0, -hh + 6);
        ctx.lineTo(0, hh - 6);
      }
      ctx.stroke();

      ctx.strokeStyle = mat.stroke;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-hw, -hh, b.width, b.height);
    }

    if (damageRatio > 0.25) {
      this.drawCracks(ctx, hw * 0.85, hh * 0.85, damageRatio);
    }

    if (b.flashTimer > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(-hw, -hh, b.width, b.height);
    }

    ctx.restore();
  }

  drawCracks(ctx, rx, ry, ratio) {
    ctx.save();
    ctx.strokeStyle = 'rgba(25, 20, 28, 0.72)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.4, -ry * 0.5);
    ctx.lineTo(0, -ry * 0.1);
    ctx.lineTo(rx * 0.35, ry * 0.4);
    if (ratio > 0.55) {
      ctx.moveTo(0, -ry * 0.1);
      ctx.lineTo(-rx * 0.45, ry * 0.45);
      ctx.moveTo(rx * 0.12, -ry * 0.48);
      ctx.lineTo(rx * 0.48, -ry * 0.05);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawBird(ctx, type, x, y, r, angle, opts = {}) {
    const def = BIRD_TYPES[type] || BIRD_TYPES.red;
    const time = opts.time || 0;
    const blinking = !opts.inFlight && Math.sin(time * 1.9 + x * 0.02) > 0.96;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Tail feathers (left side)
    ctx.fillStyle = '#1b1d24';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -3);
    ctx.lineTo(-r * 1.4, -9);
    ctx.lineTo(-r * 1.15, -1);
    ctx.lineTo(-r * 1.45, 5);
    ctx.lineTo(-r * 0.85, 4);
    ctx.closePath();
    ctx.fill();

    // Body silhouette (distinct per species!)
    ctx.strokeStyle = '#1e1620';
    ctx.lineWidth = 2.6;

    if (type === 'yellow') {
      // Chuck: iconic sharp triangular yellow bird
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.18);
      ctx.quadraticCurveTo(r * 1.05, -r * 0.15, r * 1.05, r * 0.88);
      ctx.quadraticCurveTo(0, r * 1.08, -r * 1.05, r * 0.88);
      ctx.quadraticCurveTo(-r * 1.05, -r * 0.15, 0, -r * 1.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Belly
      ctx.fillStyle = def.belly;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.62, r * 0.62, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'white') {
      // Matilda: plump oval egg-shaped bird
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.96, r * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pink rosy cheeks
      ctx.fillStyle = 'rgba(255, 140, 155, 0.55)';
      ctx.beginPath();
      ctx.arc(-r * 0.35, r * 0.22, r * 0.16, 0, Math.PI * 2);
      ctx.arc(r * 0.48, r * 0.22, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Round birds: Red, Blues, Bomb
      const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.15, 0, 0, r);
      grad.addColorStop(0, def.feather);
      grad.addColorStop(0.55, def.color);
      grad.addColorStop(1, def.colorDark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Fuse glow pulsing if Bomb is ticking!
      if (type === 'black' && opts.fuseTimer != null) {
        const flash = 0.5 + 0.5 * Math.sin(time * 26);
        ctx.fillStyle = `rgba(255, 70, 30, ${(0.25 + flash * 0.45).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.stroke();

      // Belly patch
      ctx.fillStyle = def.belly;
      ctx.beginPath();
      ctx.ellipse(r * 0.08, r * 0.55, r * 0.58, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crest / Fuse on top of head
    if (type === 'black') {
      // Bomb fuse + flickering spark
      ctx.strokeStyle = '#2c221e';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.95);
      ctx.quadraticCurveTo(4, -r * 1.45, 9, -r * 1.38);
      ctx.stroke();

      const sparkR = opts.fuseTimer != null ? 6.5 : 4;
      ctx.fillStyle = '#ffe047';
      ctx.beginPath();
      ctx.arc(10, -r * 1.38, sparkR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff5722';
      ctx.beginPath();
      ctx.arc(10, -r * 1.38, sparkR * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = def.color;
      ctx.strokeStyle = '#1e1620';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-2, -r * 1.05, r * 0.34, r * 0.16, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Eyes
    const ex1 = r * 0.12;
    const ex2 = r * 0.48;
    const ey = -r * 0.08;
    const er = r * 0.23;

    if (blinking) {
      ctx.strokeStyle = '#1d1620';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ex1 - er, ey);
      ctx.lineTo(ex1 + er, ey);
      ctx.moveTo(ex2 - er, ey);
      ctx.lineTo(ex2 + er, ey);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1d1620';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex1, ey, er, 0, Math.PI * 2);
      ctx.arc(ex2, ey, er * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pupils
      ctx.fillStyle = '#14121a';
      ctx.beginPath();
      ctx.arc(ex1 + er * 0.25, ey, er * 0.42, 0, Math.PI * 2);
      ctx.arc(ex2 + er * 0.22, ey, er * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Signature angry eyebrows!
    ctx.strokeStyle = type === 'black' ? '#ff9f43' : '#1b141c';
    ctx.lineWidth = Math.max(2.6, r * 0.21);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex1 - er * 1.25, ey - er * 1.2);
    ctx.lineTo(ex1 + er * 0.9, ey - er * 0.35);
    ctx.lineTo(ex2 + er * 1.2, ey - er * 1.15);
    ctx.stroke();

    // Beak
    ctx.fillStyle = '#ffae19';
    ctx.strokeStyle = '#3a2104';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(r * 0.34, r * 0.06);
    ctx.lineTo(r * 0.96, r * 0.22);
    ctx.lineTo(r * 0.36, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  drawPig(ctx, b, time, lookTarget) {
    const r = b.radius;
    const hurt = b.hp < b.maxHp * 0.6;
    const blinking = Math.sin(time * 2.1 + b.wobblePhase) > 0.965;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    // Ears
    ctx.fillStyle = '#7cd948';
    ctx.strokeStyle = '#245217';
    ctx.lineWidth = 2.2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * r * 0.68, -r * 0.72, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Main round green body
    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.15, 0, 0, r);
    grad.addColorStop(0, '#aef26f');
    grad.addColorStop(0.65, '#76d142');
    grad.addColorStop(1, '#4ca326');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#224f14';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Nervous pupil glance toward incoming bird
    let gx = 0;
    let gy = 0;
    if (lookTarget) {
      const dx = lookTarget.x - b.x;
      const dy = lookTarget.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      gx = (dx / d) * r * 0.08;
      gy = (dy / d) * r * 0.08;
    }

    // Eyes
    const eyeY = -r * 0.12;
    const eyeOff = r * 0.44;
    const eyeR = r * 0.22;
    for (const side of [-1, 1]) {
      if (blinking) {
        ctx.strokeStyle = '#1b3d12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(side * eyeOff - eyeR, eyeY);
        ctx.lineTo(side * eyeOff + eyeR, eyeY);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1f4714';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(side * eyeOff, eyeY, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#141a12';
        ctx.beginPath();
        ctx.arc(side * eyeOff + gx, eyeY + gy, eyeR * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Bruise / black eye when hurt
    if (hurt) {
      ctx.fillStyle = 'rgba(110, 62, 138, 0.42)';
      ctx.beginPath();
      ctx.arc(-eyeOff, eyeY + 2, eyeR * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iconic piggy snout
    ctx.fillStyle = '#a4eb63';
    ctx.strokeStyle = '#285719';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.12, r * 0.36, r * 0.27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Nostrils
    ctx.fillStyle = '#1c4211';
    ctx.beginPath();
    ctx.ellipse(-r * 0.13, r * 0.11, r * 0.08, r * 0.11, -0.2, 0, Math.PI * 2);
    ctx.ellipse(r * 0.13, r * 0.11, r * 0.08, r * 0.11, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Mouth (smug smile normally, worried O when hurt)
    ctx.strokeStyle = '#1f4714';
    ctx.lineWidth = 1.8;
    if (hurt) {
      ctx.fillStyle = '#2c171c';
      ctx.beginPath();
      ctx.arc(0, r * 0.56, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, r * 0.45, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    // Helmet Pig headgear
    if (b.pigType === 'helmet') {
      ctx.fillStyle = hurt ? '#8d96a3' : '#aeb8c6';
      ctx.strokeStyle = '#2d333d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 1.04, Math.PI * 1.06, Math.PI * 1.94);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Helmet rim + shine
      ctx.fillStyle = '#dce4ef';
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, -r * 0.72, r * 0.28, r * 0.1, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // King Pig Golden Crown
    if (b.pigType === 'king') {
      ctx.fillStyle = '#ffd633';
      ctx.strokeStyle = '#734a00';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, -r * 0.76);
      ctx.lineTo(-r * 0.72, -r * 1.38);
      ctx.lineTo(-r * 0.26, -r * 1.06);
      ctx.lineTo(0, -r * 1.52);
      ctx.lineTo(r * 0.26, -r * 1.06);
      ctx.lineTo(r * 0.72, -r * 1.38);
      ctx.lineTo(r * 0.62, -r * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crown jewels
      ctx.fillStyle = '#ef233c';
      ctx.beginPath();
      ctx.arc(0, -r * 0.96, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-r * 0.34, -r * 0.92, 3, 0, Math.PI * 2);
      ctx.arc(r * 0.34, -r * 0.92, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (b.flashTimer > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawEgg(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = '#fff9e6';
    ctx.strokeStyle = '#57421c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, b.radius * 0.82, b.radius * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawShockwaves(ctx, list) {
    for (let i = 0; i < list.length; i++) {
      const sw = list[i];
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4 + alpha * 6;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawParticles(ctx, list) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const alpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.45)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;

      if (p.kind === 'puff') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1.2 - alpha * 0.25), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'feather') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.7, p.size * 0.5);
        ctx.lineTo(-p.size * 0.6, p.size * 0.8);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
      }
      ctx.restore();
    }
  }

  drawPopups(ctx, list) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < list.length; i++) {
      const pop = list[i];
      const alpha = Math.max(0, Math.min(1, pop.life / (pop.maxLife * 0.35)));
      ctx.globalAlpha = alpha;
      const fontSize = Math.round(20 * (pop.scale || 1));
      ctx.font = `900 ${fontSize}px "Fredoka", "Nunito", sans-serif`;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(20, 12, 34, 0.85)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color || '#ffffff';
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }
}
