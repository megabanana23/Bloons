// Crisp High-DPI HTML5 Canvas Renderer for Bloons Tower Defense
// Renders maps (cached offscreen), co-op zones, animated towers, glossy bloons, VFX, and cursors.

import { BLOON_TYPES } from '../config/bloons.js?v=1.4';
import { TOWER_DEFS, computeTowerStats } from '../config/towers.js?v=1.4';
import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  TRACK_HALF_WIDTH,
  getCoopZone,
} from '../config/maps.js?v=1.4';

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bgCache = null;
    this.cachedMapId = null;
    this.dpr = 1;
    this.scale = 1;
    this.resize();
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const parent = this.canvas.parentElement;
    const style = window.getComputedStyle(parent);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const availW = Math.max(220, parent.clientWidth - padX);
    const availH = Math.max(140, parent.clientHeight - padY);

    // Maintain exact 960:600 (16:10) aspect ratio inside padded content box
    const targetRatio = WORLD_WIDTH / WORLD_HEIGHT;
    let cssW = availW;
    let cssH = availW / targetRatio;
    if (cssH > availH) {
      cssH = availH;
      cssW = availH * targetRatio;
    }

    cssW = Math.floor(cssW);
    cssH = Math.floor(cssH);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.scale = this.canvas.width / WORLD_WIDTH;
  }

  clientToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
    const x = ((clientX - rect.left) / rect.width) * WORLD_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * WORLD_HEIGHT;
    return {
      x: Math.max(0, Math.min(WORLD_WIDTH, x)),
      y: Math.max(0, Math.min(WORLD_HEIGHT, y)),
    };
  }

  ensureMapCache(sim) {
    if (this.bgCache && this.cachedMapId === sim.mapId) return;
    this.cachedMapId = sim.mapId;

    const off = document.createElement('canvas');
    off.width = WORLD_WIDTH;
    off.height = WORLD_HEIGHT;
    const ctx = off.getContext('2d');
    this.drawStaticMap(ctx, sim);
    this.bgCache = off;
  }

  drawStaticMap(ctx, sim) {
    const map = sim.map;
    const theme = map.theme;

    // 1. Base lawn / courtyard checkerboard tiles
    ctx.fillStyle = theme.grassA;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    const tileSize = theme.stone ? 48 : 60;
    ctx.fillStyle = theme.grassB;
    for (let y = 0; y < WORLD_HEIGHT; y += tileSize) {
      for (let x = 0; x < WORLD_WIDTH; x += tileSize) {
        if (((x / tileSize) + (y / tileSize)) % 2 === 0) {
          ctx.fillRect(x, y, tileSize, tileSize);
        }
      }
    }

    // Subtle sunlight vignette for depth
    const grad = ctx.createRadialGradient(
      WORLD_WIDTH * 0.45,
      WORLD_HEIGHT * 0.35,
      80,
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_WIDTH * 0.72
    );
    grad.addColorStop(0, 'rgba(255,255,240,0.08)');
    grad.addColorStop(1, 'rgba(0,20,10,0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 2. River strip (if present)
    if (map.riverStrip && map.riverStrip.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Bank
      ctx.beginPath();
      map.riverStrip.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = '#c9b37e';
      ctx.lineWidth = (map.riverHalfWidth || 38) * 2 + 12;
      ctx.stroke();

      // Deep water
      ctx.strokeStyle = theme.water;
      ctx.lineWidth = (map.riverHalfWidth || 38) * 2;
      ctx.stroke();

      // Inner bright stream highlight
      ctx.strokeStyle = 'rgba(180,235,255,0.32)';
      ctx.lineWidth = (map.riverHalfWidth || 38) * 0.9;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Track paths (outer curb -> inner surface -> subtle dashed center)
    for (const path of sim.paths) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const tracePath = () => {
        ctx.beginPath();
        path.points.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      };

      // Drop shadow
      ctx.save();
      ctx.translate(0, 4);
      tracePath();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 10;
      ctx.stroke();
      ctx.restore();

      // Curb
      tracePath();
      ctx.strokeStyle = theme.pathOuter;
      ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 8;
      ctx.stroke();

      // Road bed
      tracePath();
      ctx.strokeStyle = theme.pathInner;
      ctx.lineWidth = TRACK_HALF_WIDTH * 2;
      ctx.stroke();

      // Center accent dashes
      tracePath();
      ctx.setLineDash([12, 18]);
      ctx.strokeStyle = theme.pathDash;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle directional chevrons along the track
      for (let d = 95; d < path.totalLength - 70; d += 190) {
        const sample = path.sampleAtDistance(d);
        ctx.save();
        ctx.translate(sample.x, sample.y);
        ctx.rotate(sample.angle);
        ctx.strokeStyle = 'rgba(255,255,255,0.38)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-6, -7);
        ctx.lineTo(4, 0);
        ctx.lineTo(-6, 7);
        ctx.stroke();
        ctx.restore();
      }

      // Entry marker (green arrow) & Exit marker (red warning flag)
      const entry = path.sampleAtDistance(34);
      this.drawTrackBadge(ctx, Math.max(22, entry.x), entry.y, '#28c74f', 'IN');
      const exit = path.sampleAtDistance(path.totalLength - 34);
      this.drawTrackBadge(ctx, Math.min(WORLD_WIDTH - 22, exit.x), exit.y, '#ef3340', 'OUT');
      ctx.restore();
    }

    // 4. Obstacles (Ponds, Rocks, Trees)
    for (const obs of map.obstacles || []) {
      if (obs.kind === 'pond') {
        this.drawPond(ctx, obs.x, obs.y, obs.rx, obs.ry, theme.water);
      } else if (obs.kind === 'rock') {
        this.drawRock(ctx, obs.x, obs.y, obs.r);
      } else if (obs.kind === 'tree') {
        this.drawTree(ctx, obs.x, obs.y, obs.r);
      }
    }

    // 5. Decorations (Flowers, Lilypads, Torches)
    for (const dec of map.decorations || []) {
      if (dec.kind === 'flower') {
        this.drawFlower(ctx, dec.x, dec.y, dec.color);
      } else if (dec.kind === 'lilypad') {
        ctx.save();
        ctx.translate(dec.x, dec.y);
        ctx.fillStyle = '#38a143';
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0.25, Math.PI * 2 - 0.25);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff9ec4';
        ctx.beginPath();
        ctx.arc(-2, -1, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (dec.kind === 'torch') {
        ctx.save();
        ctx.translate(dec.x, dec.y);
        ctx.fillStyle = '#3a332d';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff922b';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3bf';
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  drawTrackBadge(ctx, x, y, color, text) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(-17, -10, 34, 22, 7);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-17, -12, 34, 22, 7);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, -1);
    ctx.restore();
  }

  drawPond(ctx, x, y, rx, ry, waterColor) {
    ctx.save();
    ctx.translate(x, y);
    // Shore border
    ctx.fillStyle = '#c4b17c';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + 5, ry + 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Water
    ctx.fillStyle = waterColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Highlight ripple
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.18, -ry * 0.18, rx * 0.45, ry * 0.35, -0.2, 0, Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();
  }

  drawRock(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(3, 6, r, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7e8994';
    ctx.beginPath();
    ctx.moveTo(-r, 2);
    ctx.lineTo(-r * 0.65, -r * 0.85);
    ctx.lineTo(r * 0.45, -r * 0.9);
    ctx.lineTo(r, -r * 0.1);
    ctx.lineTo(r * 0.6, r * 0.78);
    ctx.lineTo(-r * 0.55, r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4c545c';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#aeb9c4';
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.6);
    ctx.lineTo(r * 0.25, -r * 0.65);
    ctx.lineTo(r * 0.1, -r * 0.15);
    ctx.lineTo(-r * 0.55, -r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawTree(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(5, 8, r * 1.05, r * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer foliage puffs
    const puffs = [
      [-r * 0.45, -r * 0.2, r * 0.62],
      [r * 0.48, -r * 0.15, r * 0.6],
      [0, -r * 0.48, r * 0.66],
      [-r * 0.28, r * 0.35, r * 0.58],
      [r * 0.32, r * 0.32, r * 0.56],
    ];
    ctx.fillStyle = '#2d7a2d';
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#3ea33e';
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px * 0.72, py * 0.72 - 2, pr * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#68cc52';
    ctx.beginPath();
    ctx.arc(-r * 0.18, -r * 0.22, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawFlower(ctx, x, y, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  render(sim, uiState) {
    this.ensureMapCache(sim);
    const ctx = this.ctx;

    ctx.save();
    ctx.scale(this.scale, this.scale);

    // 1. Static cached map background
    ctx.drawImage(this.bgCache, 0, 0);

    // 2. Co-op Split Zones overlay (if enabled)
    if (sim.splitZones && sim.players.length > 1) {
      this.drawCoopZones(ctx, sim, uiState.localPlayerId);
    }

    // 3. Selected tower range indicator (drawn underneath towers & bloons)
    const selectedTower = uiState.selectedTowerId
      ? sim.towers.find((t) => t.id === uiState.selectedTowerId)
      : null;
    if (selectedTower) {
      this.drawRangeCircle(
        ctx,
        selectedTower.x,
        selectedTower.y,
        selectedTower.stats.visualRange,
        true,
        selectedTower.type === 'sniper'
      );
    }

    // 4. Arctic Wind aura subtle rings
    for (const t of sim.towers) {
      if (t.stats.arcticWind) {
        ctx.save();
        ctx.fillStyle = 'rgba(130, 225, 255, 0.14)';
        ctx.strokeStyle = 'rgba(180, 240, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.stats.range, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Towers
    for (const tower of sim.towers) {
      const isSelected = selectedTower && selectedTower.id === tower.id;
      this.drawTower(ctx, tower, isSelected, sim.players.length > 1);
    }

    // 6. Bloons (draw MOABs on top of small bloons)
    const sortedBloons = [...sim.bloons].sort((a, b) => {
      const am = BLOON_TYPES[a.type]?.isMoab ? 1 : 0;
      const bm = BLOON_TYPES[b.type]?.isMoab ? 1 : 0;
      if (am !== bm) return am - bm;
      return a.dist - b.dist;
    });
    for (const bloon of sortedBloons) {
      this.drawBloon(ctx, bloon, sim.elapsedTime);
    }

    // 7. Projectiles
    for (const p of sim.projectiles) {
      this.drawProjectile(ctx, p);
    }

    // 8. Banana Farm pickups
    for (const pk of sim.pickups) {
      this.drawPickup(ctx, pk, sim.elapsedTime);
    }

    // 9. Visual Effects (explosions, pops, rings, sniper traces, pings, floating cash)
    for (const fx of sim.visualEffects) {
      this.drawEffect(ctx, fx);
    }

    // 10. Remote teammates' live cursors (in multiplayer)
    if (sim.players.length > 1) {
      for (const p of sim.players) {
        if (p.id === uiState.localPlayerId || !p.connected) continue;
        this.drawRemoteCursor(ctx, p);
      }
    }

    // 11. Placement ghost preview
    if (uiState.placingType) {
      this.drawPlacementPreview(ctx, sim, uiState);
    }

    // 12. Keyboard Reticle Cursor (always visible in keyboard mode!)
    if (uiState.showKeyboardCursor) {
      this.drawKeyboardReticle(ctx, uiState.cursorX, uiState.cursorY, uiState.placingType);
    }

    ctx.restore();
  }

  drawCoopZones(ctx, sim, localPlayerId) {
    const count = sim.players.length;
    sim.players.forEach((p, idx) => {
      const z = getCoopZone(idx, count);
      const isMine = p.id === localPlayerId;
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = isMine ? 3 : 2;
      ctx.setLineDash([10, 8]);
      ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
      ctx.setLineDash([]);

      if (!isMine) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(z.x, z.y, z.w, z.h);
      }

      // Corner label pill
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.86;
      ctx.beginPath();
      ctx.roundRect(z.x + 8, z.y + 8, Math.min(115, p.name.length * 7 + 22), 20, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(isMine ? `${p.name} (You)` : p.name, z.x + 15, z.y + 18);
      ctx.restore();
    });
  }

  drawRangeCircle(ctx, x, y, radius, valid, isInfinite = false) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = valid ? 'rgba(255, 255, 255, 0.16)' : 'rgba(239, 51, 64, 0.24)';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = valid ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 80, 90, 0.95)';
    if (isInfinite) ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  drawTower(ctx, t, isSelected, showOwnerRing) {
    const def = TOWER_DEFS[t.type];
    const r = t.stats.radius;
    const recoilOffset = (t.recoil || 0) * -3.5;

    ctx.save();
    ctx.translate(t.x, t.y);

    // Selection glow
    if (isSelected) {
      ctx.strokeStyle = '#ffe44d';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Multiplayer owner color ring
    if (showOwnerRing) {
      ctx.strokeStyle = t.ownerColor || '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ground drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 5, r * 0.95, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    // Base pedestal
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1f242c';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Tower-specific custom art
    if (t.type === 'dart') {
      ctx.save();
      ctx.rotate(t.angle);
      ctx.translate(recoilOffset, 0);
      // Ears
      ctx.fillStyle = '#8a5223';
      ctx.beginPath();
      ctx.arc(-2, -13, 5, 0, Math.PI * 2);
      ctx.arc(-2, 13, 5, 0, Math.PI * 2);
      ctx.fill();
      // Face / snout
      ctx.fillStyle = def.secondary;
      ctx.beginPath();
      ctx.arc(5, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      // Headband / goggles upgrade visual
      if (t.tierA >= 2) {
        ctx.fillStyle = '#ff3b4e';
        ctx.fillRect(-10, -11, 7, 22);
        ctx.fillStyle = '#4ef2a1';
        ctx.beginPath();
        ctx.arc(6, -4.5, 3.5, 0, Math.PI * 2);
        ctx.arc(6, 4.5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1d2028';
        ctx.beginPath();
        ctx.arc(7, -4, 2.3, 0, Math.PI * 2);
        ctx.arc(7, 4, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Dart or Spike-o-pult
      if (t.tierB >= 3) {
        ctx.fillStyle = '#5c6670';
        ctx.beginPath();
        ctx.arc(15, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1f242c';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = t.tierA >= 3 ? '#ffd23f' : '#e63946';
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(11, -4);
        ctx.lineTo(11, 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (t.type === 'tack') {
      // Octagon / flame / blade turret
      const isFire = t.tierA >= 3;
      const isBlade = t.tierB >= 3;
      ctx.fillStyle = isFire ? '#ff5400' : isBlade ? '#9fb3c8' : '#ff6b9d';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f242c';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Radial nozzles
      const nozzles = isBlade ? 12 : 8;
      ctx.strokeStyle = isFire ? '#ffe066' : '#262b36';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < nozzles; i++) {
        const a = (i / nozzles) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
        ctx.lineTo(Math.cos(a) * (r + 1), Math.sin(a) * (r + 1));
        ctx.stroke();
      }
      ctx.fillStyle = isFire ? '#fff3bf' : '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (t.type === 'sniper') {
      ctx.save();
      ctx.rotate(t.angle);
      ctx.translate(recoilOffset * 1.4, 0);
      // Helmet
      ctx.fillStyle = t.tierA >= 2 ? '#2b362b' : '#4a6b35';
      ctx.beginPath();
      ctx.arc(-1, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      // Night vision visor
      if (t.tierB >= 1) {
        ctx.fillStyle = '#38ff7a';
        ctx.fillRect(4, -7, 5, 14);
      }
      // Long rifle barrel
      ctx.fillStyle = '#252a33';
      ctx.fillRect(4, -3, 24, 6);
      ctx.fillStyle = '#5c677d';
      ctx.fillRect(10, -2, 14, 2);
      ctx.restore();
    } else if (t.type === 'bomb') {
      ctx.save();
      ctx.rotate(t.angle);
      ctx.translate(recoilOffset * 1.3, 0);
      // Wheels
      ctx.fillStyle = '#704214';
      ctx.fillRect(-9, -15, 12, 5);
      ctx.fillRect(-9, 10, 12, 5);
      // Cannon barrel
      const isMauler = t.tierB >= 3;
      ctx.fillStyle = isMauler ? '#1c2331' : '#313742';
      ctx.beginPath();
      ctx.roundRect(-10, -9, 28, 18, 5);
      ctx.fill();
      ctx.strokeStyle = '#11141a';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Accent stripes
      ctx.fillStyle = isMauler ? '#ff4d6d' : t.tierA >= 3 ? '#ff9f1c' : '#ff7b3b';
      ctx.fillRect(6, -8, 6, 16);
      ctx.restore();
    } else if (t.type === 'ice') {
      // Crystal snowflake core
      ctx.fillStyle = t.tierA >= 3 ? '#bdf5ff' : '#9ee8ff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (r * 0.7), Math.sin(a) * (r * 0.7));
        ctx.stroke();
      }
      if (t.tierB >= 3) {
        ctx.save();
        ctx.rotate(t.angle);
        ctx.fillStyle = '#1982c4';
        ctx.fillRect(4, -5, 16, 10);
        ctx.restore();
      }
    } else if (t.type === 'boomerang') {
      ctx.save();
      ctx.rotate(t.angle);
      ctx.translate(recoilOffset, 0);
      // Hood / helmet
      ctx.fillStyle = t.tierB >= 3 ? '#59687a' : '#d96b12';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe0a3';
      ctx.beginPath();
      ctx.arc(5, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      // Held boomerang / glaive
      ctx.strokeStyle = t.tierA >= 2 ? '#e2e8f0' : t.tierB >= 2 ? '#ff4d4d' : '#ffd166';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(12, 6, 9, -1.1, 1.1);
      ctx.stroke();
      ctx.restore();
    } else if (t.type === 'super') {
      ctx.save();
      ctx.rotate(t.angle);
      ctx.translate(recoilOffset * 0.5, 0);
      const isSun = t.tierA >= 3;
      const isRobo = t.tierB >= 3;
      // Cape
      ctx.fillStyle = isSun ? '#ffd700' : '#ef233c';
      ctx.beginPath();
      ctx.moveTo(-6, -12);
      ctx.lineTo(-20, -8);
      ctx.lineTo(-20, 8);
      ctx.lineTo(-6, 12);
      ctx.closePath();
      ctx.fill();
      // Head/crest
      ctx.fillStyle = isSun ? '#ffbe0b' : isRobo ? '#9aa5b1' : '#2c6bed';
      ctx.beginPath();
      ctx.arc(1, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      // Glowing eyes
      ctx.fillStyle = isSun ? '#ffffff' : t.tierA >= 2 ? '#ff00e6' : t.tierA >= 1 ? '#ff3b3b' : '#ffe44d';
      ctx.beginPath();
      ctx.arc(8, -4.5, 3, 0, Math.PI * 2);
      ctx.arc(8, 4.5, 3, 0, Math.PI * 2);
      ctx.fill();
      // Emblem
      ctx.fillStyle = '#ffe44d';
      ctx.beginPath();
      ctx.arc(-2, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (t.type === 'farm') {
      // Farm soil + palm fronds + bananas or bank
      const isBank = t.tierB >= 3;
      const isLab = t.tierA >= 3;
      ctx.fillStyle = isBank ? '#ffd166' : isLab ? '#e2e8f0' : '#85582d';
      ctx.beginPath();
      ctx.roundRect(-16, -16, 32, 32, 7);
      ctx.fill();
      ctx.strokeStyle = '#2d3748';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (isBank) {
        ctx.fillStyle = '#1b8a42';
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
      } else {
        // Palm fronds
        ctx.strokeStyle = isLab ? '#38bdf8' : '#2ea836';
        ctx.lineWidth = 4;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - 0.3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
          ctx.stroke();
        }
        // Golden banana bunch
        ctx.fillStyle = '#ffe44d';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#9e7700';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Upgrade pip dots along bottom edge (Path A = cyan/gold, Path B = orange/emerald)
    if (t.tierA > 0 || t.tierB > 0) {
      for (let i = 0; i < t.tierA; i++) {
        ctx.fillStyle = '#ffe44d';
        ctx.strokeStyle = '#1a1a1a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(-11 + i * 5.5, r - 1, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      for (let i = 0; i < t.tierB; i++) {
        ctx.fillStyle = '#4ef2a1';
        ctx.strokeStyle = '#1a1a1a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(11 - i * 5.5, r - 1, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawBloon(ctx, b, elapsedTime) {
    const def = BLOON_TYPES[b.type] || BLOON_TYPES.red;
    ctx.save();
    ctx.translate(b.x, b.y);

    if (def.isMoab) {
      this.drawMoab(ctx, b, def, elapsedTime);
      ctx.restore();
      return;
    }

    const r = def.radius;
    const bob = Math.sin(elapsedTime * 7 + b.id) * 1.4;
    ctx.translate(0, bob);

    // Shadow on track
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(2, r * 0.9, r * 0.72, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Camo slight translucency
    if (b.camo) {
      ctx.globalAlpha = 0.78;
    }

    // Knot tail at bottom
    ctx.fillStyle = def.color;
    ctx.strokeStyle = def.outline;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, r * 1.02);
    ctx.lineTo(-4, r * 1.32);
    ctx.lineTo(4, r * 1.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bloon body shape (heart-shaped if Regrow, classic oval pear otherwise)
    ctx.beginPath();
    if (b.regrow) {
      ctx.moveTo(0, r * 1.05);
      ctx.bezierCurveTo(-r * 1.35, r * 0.3, -r * 1.25, -r * 1.15, 0, -r * 0.45);
      ctx.bezierCurveTo(r * 1.25, -r * 1.15, r * 1.35, r * 0.3, 0, r * 1.05);
    } else {
      ctx.ellipse(0, 0, r * 0.92, r * 1.08, 0, 0, Math.PI * 2);
    }

    ctx.fillStyle = b.hitFlash > 0.3 ? '#ffffff' : def.color;
    ctx.fill();

    // Stripes / patterns clipped inside bloon silhouette
    if (def.striped === 'zebra' || def.striped === 'rainbow' || b.camo || def.metallic) {
      ctx.save();
      ctx.clip();

      if (def.striped === 'zebra') {
        ctx.fillStyle = '#1e2129';
        for (let sx = -r * 1.5; sx < r * 1.5; sx += 9) {
          ctx.beginPath();
          ctx.moveTo(sx, -r * 1.3);
          ctx.lineTo(sx + 4.5, -r * 1.3);
          ctx.lineTo(sx - 3.5, r * 1.3);
          ctx.lineTo(sx - 8, r * 1.3);
          ctx.closePath();
          ctx.fill();
        }
      } else if (def.striped === 'rainbow') {
        const bands = ['#ef3340', '#ff9f1c', '#ffd426', '#28c74f', '#2589ff', '#9b5de5'];
        const bh = (r * 2.2) / bands.length;
        bands.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.fillRect(-r * 1.2, -r * 1.1 + i * bh, r * 2.4, bh + 1);
        });
      } else if (def.metallic) {
        const mg = ctx.createLinearGradient(-r, -r, r, r);
        mg.addColorStop(0, '#cfd8e3');
        mg.addColorStop(0.5, '#687382');
        mg.addColorStop(1, '#363d47');
        ctx.fillStyle = mg;
        ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
      }

      if (b.camo) {
        ctx.fillStyle = 'rgba(28, 44, 24, 0.45)';
        ctx.beginPath();
        ctx.arc(-r * 0.35, -r * 0.25, r * 0.42, 0, Math.PI * 2);
        ctx.arc(r * 0.35, r * 0.28, r * 0.38, 0, Math.PI * 2);
        ctx.arc(r * 0.25, -r * 0.45, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Crisp outline
    ctx.strokeStyle = def.outline;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ceramic crack damage overlays
    if (def.armored && b.hp < b.maxHp) {
      ctx.strokeStyle = '#3b1d07';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-4, -8);
      ctx.lineTo(1, -1);
      ctx.lineTo(-3, 6);
      if (b.hp <= b.maxHp * 0.5) {
        ctx.moveTo(1, -1);
        ctx.lineTo(7, 4);
        ctx.moveTo(-6, 1);
        ctx.lineTo(4, -5);
      }
      ctx.stroke();
    }

    // Glossy specular reflection
    ctx.fillStyle = def.highlight;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.38, r * 0.22, r * 0.34, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Frozen crystal block overlay
    if (b.frozen > 0) {
      ctx.fillStyle = 'rgba(165, 238, 255, 0.52)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r * 1.1, -r * 1.15, r * 2.2, r * 2.3, 6);
      ctx.fill();
      ctx.stroke();
    } else if (b.permafrost || b.arcticSlow > 0) {
      ctx.strokeStyle = 'rgba(130, 230, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawMoab(ctx, b, def, elapsedTime) {
    ctx.save();
    ctx.rotate(b.angle);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(4, 14, 46, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail fins
    ctx.fillStyle = '#1a5bb8';
    ctx.strokeStyle = '#0e2d5c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-26, -14);
    ctx.lineTo(-46, -28);
    ctx.lineTo(-42, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-26, 14);
    ctx.lineTo(-46, 28);
    ctx.lineTo(-42, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main hull
    ctx.fillStyle = b.hitFlash > 0.3 ? '#bfe0ff' : def.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.outline;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Racing stripes & nose highlight
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-10, -21, 9, 42);
    ctx.fillStyle = '#79c2ff';
    ctx.beginPath();
    ctx.ellipse(12, -8, 18, 6, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Damage cracks based on HP ratio
    const ratio = b.hp / b.maxHp;
    if (ratio < 0.75) {
      ctx.strokeStyle = '#112540';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-18, -8);
      ctx.lineTo(-6, 3);
      ctx.lineTo(-14, 12);
      if (ratio < 0.4) {
        ctx.moveTo(8, -12);
        ctx.lineTo(18, 4);
        ctx.lineTo(6, 14);
      }
      ctx.stroke();
    }

    // Dual spinning propellers
    const propLen = 7 + Math.sin(elapsedTime * 35) * 4;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-43, -12 - propLen);
    ctx.lineTo(-43, -12 + propLen);
    ctx.moveTo(-43, 12 - propLen);
    ctx.lineTo(-43, 12 + propLen);
    ctx.stroke();

    ctx.restore();

    // Crisp overhead HP bar (unrotated)
    const barW = 68;
    const barH = 8;
    const hpPct = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2 - 2, -40, barW + 4, barH + 4, 4);
    ctx.fill();
    ctx.fillStyle = hpPct > 0.5 ? '#38d9a9' : hpPct > 0.25 ? '#ffd43b' : '#ff595e';
    ctx.beginPath();
    ctx.roundRect(-barW / 2, -38, barW * hpPct, barH, 3);
    ctx.fill();
  }

  drawProjectile(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);

    if (p.style === 'spikeball') {
      ctx.rotate(p.spin || 0);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
        ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.stroke();
      }
    } else if (p.style === 'bomb' || p.style === 'mauler') {
      ctx.rotate(p.angle);
      ctx.fillStyle = p.style === 'mauler' ? '#ef233c' : '#262b36';
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(-8, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.style === 'cryo') {
      ctx.fillStyle = '#74e8ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (p.style === 'boomerang' || p.style === 'redhot' || p.style === 'glaive' || p.style === 'blade') {
      ctx.rotate(p.spin || 0);
      if (p.style === 'glaive' || p.style === 'blade') {
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(10, -4, 12, 4);
          ctx.lineTo(0, 3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = p.style === 'redhot' ? '#ff4d4d' : '#ffd166';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 8, -1.2, 1.2);
        ctx.stroke();
      }
    } else if (p.style === 'laser' || p.style === 'plasma' || p.style === 'sun' || p.style === 'robo') {
      ctx.rotate(p.angle);
      const col =
        p.style === 'sun' ? '#ffd700' :
        p.style === 'plasma' ? '#e84dff' :
        p.style === 'robo' ? '#00f5d4' :
        '#ff3b3b';
      ctx.strokeStyle = col;
      ctx.lineWidth = p.style === 'sun' ? 6 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
    } else {
      // Crisp dart / tack / frag
      ctx.rotate(p.angle);
      ctx.fillStyle = p.style === 'frag' ? '#ff922b' : '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -3.5);
      ctx.lineTo(-2.5, 0);
      ctx.lineTo(-5, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  drawPickup(ctx, pk, elapsedTime) {
    const bob = Math.sin(elapsedTime * 8 + pk.id) * 3;
    ctx.save();
    ctx.translate(pk.x, pk.y + bob);

    // Glow
    ctx.fillStyle = 'rgba(255, 228, 77, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    if (pk.crate) {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-10, -10, 20, 20, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe44d';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 1);
    } else {
      ctx.fillStyle = '#ffe44d';
      ctx.strokeStyle = '#855800';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0.2, Math.PI * 1.4);
      ctx.quadraticCurveTo(0, 4, 8, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawEffect(ctx, fx) {
    const t = Math.min(1, fx.age / fx.maxAge);
    const inv = 1 - t;
    ctx.save();

    if (fx.kind === 'pop') {
      ctx.translate(fx.x, fx.y);
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = inv;
      ctx.lineWidth = 2.6;
      const spikes = 7;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        const r1 = fx.radius * (0.4 + t * 0.5);
        const r2 = fx.radius * (0.85 + t * 0.9);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.stroke();
      }
    } else if (fx.kind === 'explosion') {
      ctx.translate(fx.x, fx.y);
      ctx.globalAlpha = inv * 0.78;
      ctx.fillStyle = '#ff6b1a';
      ctx.beginPath();
      ctx.arc(0, 0, fx.radius * (0.35 + t * 0.72), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3bf';
      ctx.beginPath();
      ctx.arc(0, 0, fx.radius * (0.2 + t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'icePulse') {
      ctx.translate(fx.x, fx.y);
      ctx.globalAlpha = inv * 0.75;
      ctx.fillStyle = 'rgba(130, 232, 255, 0.35)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, fx.radius * (0.25 + t * 0.8), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (fx.kind === 'ringOfFire') {
      ctx.translate(fx.x, fx.y);
      ctx.globalAlpha = inv * 0.85;
      ctx.strokeStyle = '#ff6d00';
      ctx.lineWidth = 10 * inv + 2;
      ctx.beginPath();
      ctx.arc(0, 0, fx.radius * (0.3 + t * 0.72), 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'sniperTrace') {
      ctx.globalAlpha = inv;
      ctx.strokeStyle = '#fff3bf';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(fx.x1, fx.y1);
      ctx.lineTo(fx.x2, fx.y2);
      ctx.stroke();
    } else if (fx.kind === 'ring') {
      ctx.translate(fx.x, fx.y);
      ctx.globalAlpha = inv;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 12 + t * fx.radius, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'floatingText') {
      ctx.globalAlpha = inv;
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1b1f26';
      ctx.lineWidth = 3.5;
      ctx.strokeText(fx.text, fx.x, fx.y - t * 28);
      ctx.fillStyle = fx.color;
      ctx.fillText(fx.text, fx.x, fx.y - t * 28);
    } else if (fx.kind === 'ping') {
      const pulse = (fx.age * 2.2) % 1;
      ctx.translate(fx.x, fx.y);
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = (1 - pulse) * inv;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 12 + pulse * 36, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = Math.min(1, inv * 2);
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.roundRect(-24, -34, 48, 22, 8);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fx.label, 0, -23);
    }

    ctx.restore();
  }

  drawRemoteCursor(ctx, player) {
    ctx.save();
    ctx.translate(player.cursorX, player.cursorY);
    ctx.fillStyle = player.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Name tag
    ctx.font = '700 11px system-ui, sans-serif';
    const w = Math.max(36, ctx.measureText(player.name).width + 12);
    ctx.fillStyle = 'rgba(17, 24, 39, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-w / 2, 11, w, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(player.name, 0, 20);
    ctx.restore();
  }

  drawPlacementPreview(ctx, sim, uiState) {
    const x = uiState.cursorX;
    const y = uiState.cursorY;
    const typeId = uiState.placingType;
    const check = sim.canPlaceTower(typeId, x, y, uiState.localPlayerId);
    const stats = computeTowerStats(typeId, 0, 0);

    this.drawRangeCircle(ctx, x, y, stats.visualRange, check.ok, typeId === 'sniper');

    ctx.save();
    ctx.globalAlpha = check.ok ? 0.88 : 0.55;
    this.drawTower(
      ctx,
      {
        type: typeId,
        x,
        y,
        angle: 0,
        tierA: 0,
        tierB: 0,
        stats,
        ownerColor: '#ffffff',
        recoil: 0,
      },
      false,
      false
    );
    ctx.restore();

    if (!check.ok && check.reason) {
      ctx.save();
      ctx.font = '700 12px system-ui, sans-serif';
      const w = ctx.measureText(check.reason).width + 18;
      const py = y - stats.radius - 26;
      const clampedY = py < 12 ? y + stats.radius + 10 : py;
      ctx.fillStyle = 'rgba(185, 28, 28, 0.92)';
      ctx.beginPath();
      ctx.roundRect(x - w / 2, clampedY, w, 22, 7);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(check.reason, x, clampedY + 11);
      ctx.restore();
    }
  }

  drawKeyboardReticle(ctx, x, y, placingType) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = placingType ? '#ffe44d' : '#ffffff';
    ctx.lineWidth = 2.4;

    const s = 14;
    const g = 6;
    ctx.beginPath();
    ctx.moveTo(-s, 0); ctx.lineTo(-g, 0);
    ctx.moveTo(g, 0); ctx.lineTo(s, 0);
    ctx.moveTo(0, -s); ctx.lineTo(0, -g);
    ctx.moveTo(0, g); ctx.lineTo(0, s);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, g, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffe44d';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
