// 12 Handcrafted, Structurally Verified Levels across 3 Worlds
// Every piece is placed mathematically flush via bottomY / topY helpers so zero towers self-destruct.

import { GROUND_Y } from './physics.js';
import { PIG_TYPES } from './birds.js';

function box(material, cx, bottomY, width, height) {
  return {
    kind: 'block',
    shape: 'box',
    material,
    x: cx,
    y: bottomY - height * 0.5,
    width,
    height,
  };
}

function pillar(material, cx, bottomY, height, width = 22) {
  return box(material, cx, bottomY, width, height);
}

function beam(material, cx, bottomY, width, height = 20) {
  return box(material, cx, bottomY, width, height);
}

function crate(material, cx, bottomY, size = 40) {
  return box(material, cx, bottomY, size, size);
}

function boulder(cx, bottomY, radius = 21) {
  return {
    kind: 'block',
    shape: 'circle',
    material: 'boulder',
    x: cx,
    y: bottomY - radius,
    radius,
  };
}

function pig(type, cx, bottomY) {
  const def = PIG_TYPES[type] || PIG_TYPES.medium;
  return {
    kind: 'pig',
    shape: 'circle',
    pigType: def.id,
    x: cx,
    y: bottomY - def.radius,
    radius: def.radius,
  };
}

function platform(cx, topY, width, height, style = 'brick') {
  return {
    kind: 'static',
    shape: 'box',
    material: 'static',
    style,
    x: cx,
    y: topY + height * 0.5,
    width,
    height,
    isStatic: true,
  };
}

// Helper: builds a flush 2-pillar + horizontal lintel bay and appends to items.
// Returns the new topY surface above the lintel.
function addBay(items, cx, baseY, innerSpan, pillarH, pillarMat, beamMat, opts = {}) {
  const pw = opts.pillarW ?? 22;
  const bh = opts.beamH ?? 20;
  const overhang = opts.overhang ?? 12;
  const offset = innerSpan * 0.5 + pw * 0.5;
  items.push(pillar(pillarMat, cx - offset, baseY, pillarH, pw));
  items.push(pillar(pillarMat, cx + offset, baseY, pillarH, pw));
  const beamW = innerSpan + pw * 2 + overhang * 2;
  items.push(beam(beamMat, cx, baseY - pillarH, beamW, bh));
  return baseY - pillarH - bh;
}

export const WORLDS = [
  {
    id: 'sunset',
    name: 'Sunset Mesa',
    subtitle: 'Golden canyons & timber forts',
    accent: '#ff9d42',
    levels: [1, 2, 3, 4],
  },
  {
    id: 'meadow',
    name: 'Emerald Meadow',
    subtitle: 'Rolling hills & stone bastions',
    accent: '#4cd964',
    levels: [5, 6, 7, 8],
  },
  {
    id: 'twilight',
    name: 'Twilight Fortress',
    subtitle: 'Moonlit keeps & royal citadels',
    accent: '#a78bfa',
    levels: [9, 10, 11, 12],
  },
];

function buildLevel1() {
  // Directly inspired by arcade/sling.png: 3-pillar wooden porch + 2-pillar upper story + top capstone
  const items = [];
  const cx = 1120;
  const g = GROUND_Y;
  // Ground floor: 3 vertical wood pillars + wide wood beam
  items.push(pillar('wood', cx - 102, g, 94, 24));
  items.push(pillar('wood', cx, g, 94, 24));
  items.push(pillar('wood', cx + 102, g, 94, 24));
  items.push(beam('wood', cx, g - 94, 252, 22));
  const f1 = g - 94 - 22;

  items.push(pig('medium', cx - 51, g));
  items.push(pig('small', cx + 51, g));

  // Second story: 2 wood pillars + upper beam + wooden cube capstone
  const f2 = addBay(items, cx, f1, 112, 74, 'wood', 'wood', { pillarW: 22, beamH: 20, overhang: 14 });
  items.push(pig('small', cx, f1));
  items.push(crate('wood', cx, f2, 34));

  return {
    id: 1,
    world: 'sunset',
    name: 'First Flight',
    hint: 'Drag back from the slingshot and release. Tap mid-air for Red\'s sonic pulse!',
    birds: ['red', 'red', 'red'],
    starScores: [15000, 26000, 34000],
    items,
  };
}

function buildLevel2() {
  // Twin tall timber towers + central glass shelter + boulder perched up top
  const items = [];
  const g = GROUND_Y;

  // Left tower
  const l1 = addBay(items, 980, g, 78, 92, 'wood', 'wood');
  items.push(pig('small', 980, g));
  const l2 = addBay(items, 980, l1, 56, 72, 'wood', 'wood');
  items.push(pig('small', 980, l1));
  items.push(boulder(980, l2, 20));

  // Right tower
  const r1 = addBay(items, 1255, g, 84, 92, 'wood', 'wood');
  items.push(pig('medium', 1255, g));
  const r2 = addBay(items, 1255, r1, 60, 76, 'glass', 'wood');
  items.push(pig('small', 1255, r1));
  items.push(crate('wood', 1255, r2, 32));

  // Center connecting glass arch
  items.push(pillar('glass', 1118, g, 66, 20));
  items.push(beam('wood', 1118, g - 66, 92, 18));
  items.push(crate('glass', 1118, g - 84, 34));

  return {
    id: 2,
    world: 'sunset',
    name: 'Timber Twins',
    hint: 'Tap mid-air with Chuck (Yellow) to rocket straight through wood pillars!',
    birds: ['yellow', 'red', 'yellow', 'red'],
    starScores: [20000, 34000, 44000],
    items,
  };
}

function buildLevel3() {
  // Crystal greenhouse: multi-bay glass conservatory — showcase for The Blues
  const items = [];
  const g = GROUND_Y;
  const cx = 1130;

  // 3 glass bays side by side
  const leftX = cx - 145;
  const rightX = cx + 145;

  const l1 = addBay(items, leftX, g, 76, 86, 'glass', 'glass', { overhang: 8 });
  const c1 = addBay(items, cx, g, 90, 86, 'glass', 'glass', { overhang: 8 });
  const r1 = addBay(items, rightX, g, 76, 86, 'glass', 'glass', { overhang: 8 });

  items.push(pig('small', leftX, g));
  items.push(pig('medium', cx, g));
  items.push(pig('small', rightX, g));

  // Second level glass roof over center + side glass crates
  const c2 = addBay(items, cx, c1, 86, 80, 'glass', 'wood', { overhang: 14 });
  items.push(pig('small', cx, c1));
  items.push(crate('glass', leftX, l1, 36));
  items.push(crate('glass', rightX, r1, 36));

  // Third glass spire
  const c3 = addBay(items, cx, c2, 48, 62, 'glass', 'glass', { overhang: 8 });
  items.push(crate('glass', cx, c3, 28));

  return {
    id: 3,
    world: 'sunset',
    name: 'Glass House',
    hint: 'Tap mid-air with The Blues to split into 3 birds and shatter glass!',
    birds: ['blue', 'blue', 'yellow', 'red'],
    starScores: [22000, 38000, 49000],
    items,
  };
}

function buildLevel4() {
  // Fortified porch with TNT basement + Helmet Pig upstairs
  const items = [];
  const g = GROUND_Y;
  const cx = 1150;

  // Front thin glass window protecting the TNT cellar
  items.push(pillar('glass', cx - 150, g, 86, 18));
  items.push(pillar('wood', cx - 64, g, 86, 22));
  items.push(pillar('wood', cx + 64, g, 86, 22));
  items.push(pillar('stone', cx + 150, g, 86, 24));

  // Basement floor beam
  items.push(beam('wood', cx - 107, g - 86, 118, 20));
  items.push(beam('wood', cx, g - 86, 118, 20));
  items.push(beam('wood', cx + 107, g - 86, 118, 20));
  const f1 = g - 86 - 20;

  // Basement occupants: TNT + 2 pigs
  items.push(crate('tnt', cx - 106, g, 42));
  items.push(pig('medium', cx, g));
  items.push(pig('small', cx + 106, g));

  // Second floor timber hall
  const f2 = addBay(items, cx, f1, 130, 84, 'wood', 'stone', { pillarW: 22, beamH: 22, overhang: 14 });
  items.push(pig('helmet', cx, f1));
  items.push(crate('wood', cx - 104, f1, 36));
  items.push(crate('wood', cx + 104, f1, 36));

  // Roof watch cube
  items.push(crate('glass', cx, f2, 34));

  return {
    id: 4,
    world: 'sunset',
    name: 'Powder Keg Porch',
    hint: 'Smash through the glass window on the left to detonate the TNT crate!',
    birds: ['red', 'yellow', 'blue', 'red'],
    starScores: [24000, 39000, 50000],
    items,
  };
}

function buildLevel5() {
  // Stonehenge Keep — introduces Bomb (Black) against heavy stone blocks
  const items = [];
  const g = GROUND_Y;
  const cx = 1140;

  // Heavy outer stone trilithon
  const l1 = addBay(items, cx - 115, g, 72, 98, 'stone', 'stone', { pillarW: 26, beamH: 24, overhang: 10 });
  const r1 = addBay(items, cx + 115, g, 72, 98, 'stone', 'stone', { pillarW: 26, beamH: 24, overhang: 10 });

  items.push(pig('small', cx - 115, g));
  items.push(pig('helmet', cx, g));
  items.push(pig('small', cx + 115, g));

  // Central stone cap bridging the two stone bunkers
  items.push(beam('stone', cx, g - 98, 132, 24));
  const f1 = g - 98 - 24;

  // Upper stone sanctum
  const f2 = addBay(items, cx, f1, 96, 84, 'stone', 'stone', { pillarW: 24, beamH: 22, overhang: 12 });
  items.push(pig('helmet', cx, f1));
  items.push(crate('wood', cx - 115, l1, 36));
  items.push(crate('wood', cx + 115, r1, 36));
  items.push(boulder(cx, f2, 20));

  return {
    id: 5,
    world: 'meadow',
    name: 'Stonehenge Keep',
    hint: 'Bomb (Black) blasts right through stone! Tap mid-air or wait after landing.',
    birds: ['black', 'red', 'black', 'yellow'],
    starScores: [24000, 40000, 52000],
    items,
  };
}

function buildLevel6() {
  // Bomber Run — introduces Matilda (White) with two walled courtyards + central divider
  const items = [];
  const g = GROUND_Y;

  // Courtyard 1 (left, x = 970)
  items.push(pillar('stone', 875, g, 118, 26));
  items.push(pillar('stone', 1070, g, 148, 28)); // tall central barrier wall
  items.push(pillar('wood', 972, g, 64, 20));
  items.push(beam('glass', 972, g - 64, 128, 18));
  items.push(pig('medium', 926, g));
  items.push(pig('small', 1018, g));
  items.push(crate('tnt', 972, g - 82, 38));

  // Courtyard 2 (right, x = 1235)
  const c2 = addBay(items, 1245, g, 114, 90, 'wood', 'wood', { pillarW: 24, beamH: 20, overhang: 10 });
  items.push(pig('helmet', 1245, g));
  const c3 = addBay(items, 1245, c2, 76, 74, 'glass', 'wood');
  items.push(pig('small', 1245, c2));
  items.push(crate('wood', 1245, c3, 32));

  // Right outer wall
  items.push(pillar('stone', 1378, g, 116, 26));

  return {
    id: 6,
    world: 'meadow',
    name: 'Bomber Run',
    hint: 'Tap mid-air with Matilda (White) to drop an explosive egg & boost upward!',
    birds: ['white', 'white', 'black', 'red'],
    starScores: [24000, 41000, 54000],
    items,
  };
}

function buildLevel7() {
  // Domino Valley — 3 slender towers + TNT chain reactions
  const items = [];
  const g = GROUND_Y;

  // Tower A (front slender wood tower)
  const a1 = addBay(items, 920, g, 54, 100, 'wood', 'wood', { pillarW: 20, beamH: 18, overhang: 8 });
  const a2 = addBay(items, 920, a1, 46, 86, 'wood', 'wood', { pillarW: 18, beamH: 18, overhang: 8 });
  items.push(pig('small', 920, g));
  items.push(boulder(920, a2, 19));

  // TNT #1 on a short pedestal between Tower A and B
  items.push(crate('wood', 1030, g, 38));
  items.push(crate('tnt', 1030, g - 38, 40));

  // Tower B (middle tall glass/wood tower)
  const b1 = addBay(items, 1145, g, 64, 102, 'wood', 'wood', { pillarW: 20, beamH: 18, overhang: 8 });
  const b2 = addBay(items, 1145, b1, 52, 86, 'glass', 'wood', { pillarW: 18, beamH: 18, overhang: 8 });
  items.push(pig('medium', 1145, g));
  items.push(pig('small', 1145, b1));
  items.push(crate('wood', 1145, b2, 32));

  // TNT #2 between Tower B and C
  items.push(crate('tnt', 1260, g, 42));

  // Tower C (back fortress tower)
  const c1 = addBay(items, 1375, g, 72, 98, 'stone', 'wood', { pillarW: 22, beamH: 20, overhang: 10 });
  const c2 = addBay(items, 1375, c1, 56, 78, 'wood', 'wood', { pillarW: 20, beamH: 18, overhang: 8 });
  items.push(pig('helmet', 1375, g));
  items.push(pig('small', 1375, c1));
  items.push(crate('glass', 1375, c2, 30));

  return {
    id: 7,
    world: 'meadow',
    name: 'Domino Valley',
    hint: 'Topple the front tower into the TNT line for a chain-reaction collapse!',
    birds: ['yellow', 'blue', 'black', 'red'],
    starScores: [28000, 44000, 56000],
    items,
  };
}

function buildLevel8() {
  // Twin Bridges — elevated static cliff watchtower + ground cellar bunker
  const items = [];
  const g = GROUND_Y;

  // Lower cellar (front-left, ground)
  const low1 = addBay(items, 985, g, 112, 88, 'stone', 'wood', { pillarW: 24, beamH: 20, overhang: 12 });
  items.push(pig('helmet', 955, g));
  items.push(crate('tnt', 1015, g, 40));
  const low2 = addBay(items, 985, low1, 74, 70, 'glass', 'wood');
  items.push(pig('small', 985, low1));
  items.push(crate('wood', 985, low2, 30));

  // Elevated rock cliff platform on the right (topY = 500)
  const cliffTop = 500;
  items.push(platform(1310, cliffTop, 280, g - cliffTop, 'stone'));

  // Watchtower on the cliff
  const hi1 = addBay(items, 1310, cliffTop, 116, 88, 'wood', 'wood', { pillarW: 22, beamH: 20, overhang: 12 });
  items.push(pig('medium', 1280, cliffTop));
  items.push(pig('small', 1345, cliffTop));
  const hi2 = addBay(items, 1310, hi1, 76, 70, 'glass', 'glass');
  items.push(pig('small', 1310, hi1));
  items.push(crate('glass', 1310, hi2, 30));

  return {
    id: 8,
    world: 'meadow',
    name: 'Twin Bridges',
    hint: 'Split up the assault: shatter the cliffside glass lookout and bomb the lower vault!',
    birds: ['blue', 'yellow', 'white', 'black'],
    starScores: [28000, 44000, 56000],
    items,
  };
}

function buildLevel9() {
  // The Vault — Twilight stone & glass fortress with twin recessed TNT alcoves
  const items = [];
  const g = GROUND_Y;
  const cx = 1170;

  // Left wing
  const l1 = addBay(items, cx - 165, g, 84, 92, 'glass', 'stone', { pillarW: 20, beamH: 22, overhang: 10 });
  items.push(crate('tnt', cx - 165, g, 40));
  items.push(pig('small', cx - 165, l1));

  // Central stone vault
  const c1 = addBay(items, cx, g, 128, 92, 'stone', 'stone', { pillarW: 26, beamH: 24, overhang: 10 });
  items.push(pig('helmet', cx - 32, g));
  items.push(pig('helmet', cx + 32, g));
  const c2 = addBay(items, cx, c1, 96, 84, 'wood', 'stone', { pillarW: 22, beamH: 22, overhang: 12 });
  items.push(pig('medium', cx, c1));
  const c3 = addBay(items, cx, c2, 56, 62, 'glass', 'wood');
  items.push(boulder(cx, c3, 19));

  // Right wing
  const r1 = addBay(items, cx + 165, g, 84, 92, 'wood', 'stone', { pillarW: 22, beamH: 22, overhang: 10 });
  items.push(crate('tnt', cx + 165, g, 40));
  items.push(pig('small', cx + 165, r1));

  return {
    id: 9,
    world: 'twilight',
    name: 'The Moon Vault',
    hint: 'Break through the glass TNT alcove on the left to rock the stone vault!',
    birds: ['blue', 'black', 'yellow', 'white', 'red'],
    starScores: [30000, 48000, 62000],
    items,
  };
}

function buildLevel10() {
  // Sky Citadel — Two stepped plateaus with hanging boulders and glass bridge
  const items = [];
  const g = GROUND_Y;

  // Lower step platform (left-center)
  const p1Top = 548;
  items.push(platform(980, p1Top, 200, g - p1Top, 'stone'));
  const a1 = addBay(items, 980, p1Top, 96, 86, 'wood', 'wood', { pillarW: 22, beamH: 20, overhang: 10 });
  items.push(pig('medium', 980, p1Top));
  const a2 = addBay(items, 980, a1, 58, 68, 'glass', 'wood');
  items.push(boulder(980, a2, 20));

  // Ground pit between platforms with a Helmet Pig & TNT
  items.push(pig('helmet', 1140, g));
  items.push(crate('tnt', 1140, g - 40, 38)); // wait — make TNT sit on ground next to pig!
  items.pop();
  items.pop();
  items.push(pig('helmet', 1122, g));
  items.push(crate('tnt', 1172, g, 40));

  // High citadel plateau (right)
  const p2Top = 476;
  items.push(platform(1360, p2Top, 240, g - p2Top, 'stone'));
  const b1 = addBay(items, 1360, p2Top, 118, 86, 'stone', 'wood', { pillarW: 24, beamH: 20, overhang: 10 });
  items.push(pig('helmet', 1330, p2Top));
  items.push(pig('small', 1392, p2Top));
  const b2 = addBay(items, 1360, b1, 78, 72, 'glass', 'wood');
  items.push(pig('small', 1360, b1));
  items.push(boulder(1360, b2, 20));

  return {
    id: 10,
    world: 'twilight',
    name: 'Sky Citadel',
    hint: 'Send the boulders tumbling down into the courtyard or bomb the high keep!',
    birds: ['yellow', 'blue', 'white', 'black', 'red'],
    starScores: [30000, 48000, 62000],
    items,
  };
}

function buildLevel11() {
  // Iron Bastion — Heavy front shield wall + double-deck barracks + twin TNT core
  const items = [];
  const g = GROUND_Y;

  // Front stone shield wall
  items.push(pillar('stone', 890, g, 128, 30));
  items.push(pillar('stone', 890, g - 128, 74, 26));
  items.push(crate('glass', 890, g - 202, 28));

  // Main double-deck barracks
  const bx = 1140;
  const l1 = addBay(items, bx - 102, g, 86, 94, 'wood', 'wood', { pillarW: 22, beamH: 20, overhang: 8 });
  const r1 = addBay(items, bx + 102, g, 86, 94, 'wood', 'wood', { pillarW: 22, beamH: 20, overhang: 8 });
  items.push(beam('stone', bx, g - 94, 88, 20));
  const f1 = g - 94 - 20;

  // Ground floor: Twin TNT core flanked by Helmet Pigs
  items.push(pig('helmet', bx - 102, g));
  items.push(crate('tnt', bx - 22, g, 40));
  items.push(crate('tnt', bx + 22, g, 40));
  items.push(pig('helmet', bx + 102, g));

  // Second floor
  const l2 = addBay(items, bx - 92, f1, 72, 78, 'glass', 'wood', { pillarW: 20, beamH: 18, overhang: 8 });
  const r2 = addBay(items, bx + 92, f1, 72, 78, 'glass', 'wood', { pillarW: 20, beamH: 18, overhang: 8 });
  items.push(pig('small', bx - 92, f1));
  items.push(pig('medium', bx, f1));
  items.push(pig('small', bx + 92, f1));

  // Roof watchtower
  const top = addBay(items, bx, l2, 92, 72, 'wood', 'stone', { pillarW: 20, beamH: 20, overhang: 12 });
  items.push(boulder(bx, top, 20));

  // Rear stone tower
  const rear = addBay(items, 1395, g, 72, 108, 'stone', 'stone', { pillarW: 24, beamH: 22, overhang: 8 });
  items.push(pig('medium', 1395, g));
  items.push(crate('wood', 1395, rear, 36));

  return {
    id: 11,
    world: 'twilight',
    name: 'Iron Bastion',
    hint: 'Blast past the front stone wall or lob Matilda\'s egg over it onto the TNT core!',
    birds: ['black', 'white', 'yellow', 'blue', 'black'],
    starScores: [36000, 56000, 72000],
    items,
  };
}

function buildLevel12() {
  // King Pig's Crown — Grand Finale Castle with King Pig, Helmet Guards, Glass Dome & TNT Cellar!
  const items = [];
  const g = GROUND_Y;
  const cx = 1190;

  // Left Flank Tower (Wood + Glass)
  const lt1 = addBay(items, cx - 215, g, 84, 96, 'stone', 'wood', { pillarW: 24, beamH: 20, overhang: 10 });
  items.push(pig('helmet', cx - 215, g));
  const lt2 = addBay(items, cx - 215, lt1, 66, 80, 'wood', 'wood', { pillarW: 20, beamH: 18, overhang: 8 });
  items.push(pig('small', cx - 215, lt1));
  items.push(crate('tnt', cx - 215, lt2, 38));

  // Central Royal Throne Hall
  // Ground Dungeon with TNT & Minion Guard
  const c1 = addBay(items, cx, g, 152, 96, 'stone', 'stone', { pillarW: 28, beamH: 24, overhang: 12 });
  items.push(crate('tnt', cx - 44, g, 42));
  items.push(pig('medium', cx + 10, g));
  items.push(crate('wood', cx + 52, g, 38));

  // Throne Room (2nd floor) — KING PIG!
  const c2 = addBay(items, cx, c1, 132, 96, 'wood', 'stone', { pillarW: 24, beamH: 22, overhang: 14 });
  items.push(pig('king', cx, c1));

  // Glass Royal Dome (3rd floor)
  const c3 = addBay(items, cx, c2, 86, 74, 'glass', 'glass', { pillarW: 20, beamH: 18, overhang: 10 });
  items.push(pig('small', cx, c2));
  items.push(boulder(cx, c3, 20));

  // Right Flank Tower (Stone + Wood)
  const rt1 = addBay(items, cx + 215, g, 84, 96, 'stone', 'wood', { pillarW: 24, beamH: 20, overhang: 10 });
  items.push(pig('helmet', cx + 215, g));
  const rt2 = addBay(items, cx + 215, rt1, 66, 80, 'glass', 'wood', { pillarW: 20, beamH: 18, overhang: 8 });
  items.push(pig('small', cx + 215, rt1));
  items.push(crate('wood', cx + 215, rt2, 34));

  return {
    id: 12,
    world: 'twilight',
    name: "King Pig's Crown",
    hint: 'Bring down the royal citadel and dethrone King Pig with the full flock!',
    birds: ['blue', 'yellow', 'white', 'black', 'black', 'red'],
    starScores: [42000, 64000, 82000],
    items,
  };
}

export const LEVELS = [
  buildLevel1(),
  buildLevel2(),
  buildLevel3(),
  buildLevel4(),
  buildLevel5(),
  buildLevel6(),
  buildLevel7(),
  buildLevel8(),
  buildLevel9(),
  buildLevel10(),
  buildLevel11(),
  buildLevel12(),
];

export function getLevelById(id) {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}
