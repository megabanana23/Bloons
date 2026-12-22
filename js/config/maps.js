// Logical world coordinate space is fixed at 960 x 600 for 100% screen-size parity and zero multiplayer desync.

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 600;
export const TRACK_HALF_WIDTH = 22;

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    name: 'Easy',
    startCash: 750,
    startLives: 150,
    costMult: 0.9,
    speedMult: 0.92,
    winRound: 30,
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    startCash: 650,
    startLives: 100,
    costMult: 1.0,
    speedMult: 1.0,
    winRound: 40,
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    startCash: 550,
    startLives: 60,
    costMult: 1.12,
    speedMult: 1.12,
    winRound: 40,
  },
};

const TEAM_SCALING_TIERS = {
  1: {
    teamSize: 1,
    label: 'Solo',
    densityMult: 1.0,
    spacingMult: 1.0,
    speedMult: 1.0,
    hpMult: 1.0,
    costMult: 1.0,
    cashPerPopMult: 1.0,
    livesMult: 1.0,
    extraMoabs: 0,
  },
  2: {
    teamSize: 2,
    label: '2P Scaled',
    densityMult: 1.3,
    spacingMult: 0.86,
    speedMult: 1.08,
    hpMult: 1.35,
    costMult: 1.05,
    cashPerPopMult: 0.85,
    livesMult: 0.9,
    extraMoabs: 1,
  },
  3: {
    teamSize: 3,
    label: '3P Scaled',
    densityMult: 1.6,
    spacingMult: 0.76,
    speedMult: 1.15,
    hpMult: 1.75,
    costMult: 1.1,
    cashPerPopMult: 0.75,
    livesMult: 0.8,
    extraMoabs: 2,
  },
  4: {
    teamSize: 4,
    label: '4P Scaled',
    densityMult: 1.9,
    spacingMult: 0.68,
    speedMult: 1.22,
    hpMult: 2.2,
    costMult: 1.15,
    cashPerPopMult: 0.68,
    livesMult: 0.75,
    extraMoabs: 3,
  },
};

export function getTeamScaling(playerCount = 1) {
  const n = Math.max(1, Math.floor(playerCount || 1));
  if (TEAM_SCALING_TIERS[n]) return TEAM_SCALING_TIERS[n];
  const extra = n - 4;
  return {
    teamSize: n,
    label: `${n}P Scaled`,
    densityMult: Number((1.9 + extra * 0.3).toFixed(2)),
    spacingMult: Math.max(0.5, Number((0.68 - extra * 0.04).toFixed(2))),
    speedMult: Number((1.22 + extra * 0.06).toFixed(2)),
    hpMult: Number((2.2 + extra * 0.45).toFixed(2)),
    costMult: Number((1.15 + extra * 0.05).toFixed(2)),
    cashPerPopMult: Math.max(0.5, Number((0.68 - extra * 0.04).toFixed(2))),
    livesMult: Math.max(0.6, Number((0.75 - extra * 0.05).toFixed(2))),
    extraMoabs: 3 + extra,
  };
}

export function formatTeamScalingSummary(playerCount = 1) {
  const s = getTeamScaling(playerCount);
  if (s.teamSize <= 1) {
    return 'Solo (1P): Standard bloon count, speed & boss HP';
  }
  const bloonsPct = Math.round((s.densityMult - 1) * 100);
  const spdPct = Math.round((s.speedMult - 1) * 100);
  const costPct = Math.round((s.costMult - 1) * 100);
  const r40Moabs = 1 + s.extraMoabs;
  return `${s.teamSize}P Difficulty: +${bloonsPct}% bloons • +${spdPct}% speed • ${s.hpMult}x boss HP • +${costPct}% tower cost • ${r40Moabs} MOABs on R40`;
}

export const MAPS = {
  meadow: {
    id: 'meadow',
    name: 'Monkey Meadow',
    difficulty: 'Beginner',
    description: 'Classic sunny meadow with generous loops and plenty of room for combos.',
    theme: {
      grassA: '#6cc24a',
      grassB: '#62b542',
      pathOuter: '#b8945e',
      pathInner: '#dfc18e',
      pathDash: '#caa66f',
      water: '#3ea4e8',
    },
    paths: [
      [
        { x: -30, y: 120 },
        { x: 240, y: 120 },
        { x: 240, y: 455 },
        { x: 475, y: 455 },
        { x: 475, y: 155 },
        { x: 745, y: 155 },
        { x: 745, y: 375 },
        { x: 615, y: 375 },
        { x: 615, y: 525 },
        { x: 990, y: 525 },
      ],
    ],
    obstacles: [
      // Ponds / boulders that block tower placement
      { kind: 'pond', x: 112, y: 475, rx: 64, ry: 44 },
      { kind: 'rock', x: 855, y: 95, r: 26 },
      { kind: 'tree', x: 68, y: 240, r: 28 },
      { kind: 'tree', x: 358, y: 74, r: 28 },
      { kind: 'tree', x: 878, y: 270, r: 30 },
      { kind: 'tree', x: 872, y: 420, r: 24 },
      { kind: 'tree', x: 345, y: 545, r: 24 },
    ],
    decorations: [
      { kind: 'flower', x: 155, y: 215, color: '#fff4a3' },
      { kind: 'flower', x: 170, y: 310, color: '#ffd6e0' },
      { kind: 'flower', x: 340, y: 275, color: '#ffffff' },
      { kind: 'flower', x: 372, y: 340, color: '#fff4a3' },
      { kind: 'flower', x: 575, y: 245, color: '#ffd6e0' },
      { kind: 'flower', x: 670, y: 80, color: '#ffffff' },
      { kind: 'flower', x: 810, y: 225, color: '#fff4a3' },
      { kind: 'flower', x: 515, y: 535, color: '#ffffff' },
    ],
  },

  river: {
    id: 'river',
    name: 'River Crossing',
    difficulty: 'Intermediate',
    description: 'Bloons weave across a crystal stream with wooden bridges and tight switchbacks.',
    theme: {
      grassA: '#55b557',
      grassB: '#4da64f',
      pathOuter: '#9e7d56',
      pathInner: '#cfb082',
      pathDash: '#b99667',
      water: '#2b95d6',
    },
    riverStrip: [
      { x: 480, y: -20 },
      { x: 440, y: 170 },
      { x: 510, y: 360 },
      { x: 455, y: 620 },
    ],
    riverHalfWidth: 38,
    paths: [
      [
        { x: -30, y: 290 },
        { x: 150, y: 290 },
        { x: 150, y: 105 },
        { x: 350, y: 105 },
        { x: 350, y: 485 },
        { x: 625, y: 485 },
        { x: 625, y: 120 },
        { x: 815, y: 120 },
        { x: 815, y: 340 },
        { x: 990, y: 340 },
      ],
    ],
    obstacles: [
      { kind: 'tree', x: 65, y: 95, r: 28 },
      { kind: 'tree', x: 75, y: 495, r: 30 },
      { kind: 'tree', x: 240, y: 525, r: 24 },
      { kind: 'rock', x: 725, y: 255, r: 24 },
      { kind: 'tree', x: 895, y: 95, r: 26 },
      { kind: 'tree', x: 880, y: 495, r: 30 },
      { kind: 'tree', x: 555, y: 62, r: 22 },
    ],
    decorations: [
      { kind: 'lilypad', x: 465, y: 115 },
      { kind: 'lilypad', x: 492, y: 270 },
      { kind: 'lilypad', x: 482, y: 410 },
      { kind: 'flower', x: 245, y: 215, color: '#fff3a1' },
      { kind: 'flower', x: 255, y: 365, color: '#ffffff' },
      { kind: 'flower', x: 710, y: 415, color: '#ffd6e0' },
    ],
  },

  twintrails: {
    id: 'twintrails',
    name: 'Twin Trails',
    difficulty: 'Advanced',
    description: 'Two alternating paths cross through the heart of the valley. Cover the junction!',
    theme: {
      grassA: '#78b848',
      grassB: '#6da83f',
      pathOuter: '#a68255',
      pathInner: '#e3c796',
      pathDash: '#c8a875',
      water: '#3399db',
    },
    paths: [
      [
        { x: -30, y: 110 },
        { x: 220, y: 110 },
        { x: 390, y: 295 },
        { x: 570, y: 295 },
        { x: 730, y: 110 },
        { x: 990, y: 110 },
      ],
      [
        { x: -30, y: 490 },
        { x: 220, y: 490 },
        { x: 390, y: 305 },
        { x: 570, y: 305 },
        { x: 730, y: 490 },
        { x: 990, y: 490 },
      ],
    ],
    obstacles: [
      { kind: 'pond', x: 480, y: 95, rx: 66, ry: 38 },
      { kind: 'pond', x: 480, y: 505, rx: 66, ry: 38 },
      { kind: 'rock', x: 110, y: 300, r: 28 },
      { kind: 'rock', x: 855, y: 300, r: 28 },
      { kind: 'tree', x: 55, y: 220, r: 22 },
      { kind: 'tree', x: 55, y: 380, r: 22 },
      { kind: 'tree', x: 905, y: 220, r: 22 },
      { kind: 'tree', x: 905, y: 380, r: 22 },
    ],
    decorations: [
      { kind: 'flower', x: 270, y: 300, color: '#fff4a3' },
      { kind: 'flower', x: 690, y: 300, color: '#ffd6e0' },
      { kind: 'flower', x: 345, y: 135, color: '#ffffff' },
      { kind: 'flower', x: 615, y: 465, color: '#ffffff' },
    ],
  },

  castle: {
    id: 'castle',
    name: 'Castle Spiral',
    difficulty: 'Expert',
    description: 'Stone courtyard spiral converging toward the royal fountain. Short and intense!',
    theme: {
      grassA: '#6c7a89',
      grassB: '#626f7d',
      pathOuter: '#49525e',
      pathInner: '#aeb8c4',
      pathDash: '#8c97a6',
      water: '#3fa7e8',
      stone: true,
    },
    paths: [
      [
        { x: -30, y: 80 },
        { x: 855, y: 80 },
        { x: 855, y: 515 },
        { x: 115, y: 515 },
        { x: 115, y: 185 },
        { x: 735, y: 185 },
        { x: 735, y: 405 },
        { x: 255, y: 405 },
        { x: 255, y: 295 },
        { x: 480, y: 295 },
      ],
    ],
    obstacles: [
      { kind: 'pond', x: 480, y: 295, rx: 46, ry: 46 },
      { kind: 'rock', x: 48, y: 170, r: 20 },
      { kind: 'rock', x: 48, y: 430, r: 20 },
      { kind: 'rock', x: 916, y: 170, r: 20 },
      { kind: 'rock', x: 916, y: 430, r: 20 },
    ],
    decorations: [
      { kind: 'torch', x: 190, y: 130 },
      { kind: 'torch', x: 790, y: 130 },
      { kind: 'torch', x: 190, y: 460 },
      { kind: 'torch', x: 790, y: 460 },
    ],
  },
};

export const MAP_LIST = ['meadow', 'river', 'twintrails', 'castle'];

/**
 * Returns the allowed rectangular zone for a given player index (0..playerCount-1)
 * when Split Zones co-op mode is enabled.
 */
export function getCoopZone(playerIdx, playerCount) {
  if (playerCount <= 1) {
    return { x: 0, y: 0, w: WORLD_WIDTH, h: WORLD_HEIGHT };
  }
  if (playerCount === 2) {
    const halfW = WORLD_WIDTH / 2;
    return playerIdx === 0
      ? { x: 0, y: 0, w: halfW, h: WORLD_HEIGHT }
      : { x: halfW, y: 0, w: halfW, h: WORLD_HEIGHT };
  }
  if (playerCount === 3) {
    const thirdW = WORLD_WIDTH / 3;
    return { x: playerIdx * thirdW, y: 0, w: thirdW, h: WORLD_HEIGHT };
  }
  // 4 players: 2x2 quadrants
  const halfW = WORLD_WIDTH / 2;
  const halfH = WORLD_HEIGHT / 2;
  const col = playerIdx % 2;
  const row = Math.floor(playerIdx / 2);
  return { x: col * halfW, y: row * halfH, w: halfW, h: halfH };
}
