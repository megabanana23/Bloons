// 40 handcrafted classic Bloons TD rounds + endless Freeplay generator
// Each wave entry: { type, count, spacing, delay?, camo?, regrow?, path? }

import { getTeamScaling } from './maps.js?v=1.4';

const CURATED_ROUNDS = [
  // Round 1
  [{ type: 'red', count: 16, spacing: 0.65 }],
  // Round 2
  [{ type: 'red', count: 28, spacing: 0.5 }],
  // Round 3
  [
    { type: 'red', count: 14, spacing: 0.45 },
    { type: 'blue', count: 6, spacing: 0.6, delay: 1.5 },
    { type: 'red', count: 10, spacing: 0.4, delay: 4.5 },
  ],
  // Round 4
  [
    { type: 'red', count: 20, spacing: 0.35 },
    { type: 'blue', count: 15, spacing: 0.45, delay: 2.0 },
  ],
  // Round 5
  [
    { type: 'blue', count: 22, spacing: 0.42 },
    { type: 'red', count: 12, spacing: 0.28, delay: 4.0 },
  ],
  // Round 6
  [
    { type: 'green', count: 6, spacing: 0.7 },
    { type: 'blue', count: 16, spacing: 0.35, delay: 2.5 },
    { type: 'red', count: 14, spacing: 0.25, delay: 6.5 },
  ],
  // Round 7
  [
    { type: 'blue', count: 18, spacing: 0.32 },
    { type: 'green', count: 12, spacing: 0.5, delay: 2.0 },
  ],
  // Round 8
  [
    { type: 'green', count: 18, spacing: 0.42 },
    { type: 'blue', count: 20, spacing: 0.25, delay: 3.0 },
  ],
  // Round 9
  [{ type: 'green', count: 32, spacing: 0.32 }],
  // Round 10
  [
    { type: 'blue', count: 65, spacing: 0.14 },
    { type: 'green', count: 10, spacing: 0.35, delay: 4.0 },
  ],
  // Round 11
  [
    { type: 'yellow', count: 6, spacing: 0.65 },
    { type: 'green', count: 18, spacing: 0.3, delay: 2.0 },
  ],
  // Round 12
  [
    { type: 'green', count: 20, spacing: 0.28 },
    { type: 'yellow', count: 10, spacing: 0.48, delay: 2.5 },
    { type: 'blue', count: 18, spacing: 0.18, delay: 5.5 },
  ],
  // Round 13
  [
    { type: 'blue', count: 35, spacing: 0.16 },
    { type: 'green', count: 24, spacing: 0.22, delay: 2.2 },
  ],
  // Round 14
  [
    { type: 'yellow', count: 12, spacing: 0.38 },
    { type: 'green', count: 22, spacing: 0.24, delay: 1.8 },
    { type: 'red', count: 35, spacing: 0.12, delay: 5.0 },
  ],
  // Round 15 - Pink debut
  [
    { type: 'pink', count: 8, spacing: 0.52 },
    { type: 'yellow', count: 14, spacing: 0.3, delay: 2.5 },
    { type: 'green', count: 20, spacing: 0.22, delay: 5.0 },
  ],
  // Round 16
  [
    { type: 'green', count: 36, spacing: 0.18 },
    { type: 'yellow', count: 16, spacing: 0.26, delay: 3.0 },
  ],
  // Round 17 - Regrow yellow debut
  [
    { type: 'yellow', count: 16, spacing: 0.42, regrow: true },
    { type: 'green', count: 20, spacing: 0.22, delay: 3.0 },
  ],
  // Round 18
  [{ type: 'green', count: 75, spacing: 0.12 }],
  // Round 19
  [
    { type: 'pink', count: 16, spacing: 0.35 },
    { type: 'yellow', count: 14, spacing: 0.25, delay: 2.5 },
    { type: 'green', count: 20, spacing: 0.18, delay: 5.0 },
  ],
  // Round 20 - Black bloon debut!
  [
    { type: 'black', count: 8, spacing: 0.72 },
    { type: 'yellow', count: 18, spacing: 0.26, delay: 3.0 },
  ],
  // Round 21
  [
    { type: 'yellow', count: 36, spacing: 0.2 },
    { type: 'pink', count: 18, spacing: 0.24, delay: 3.5 },
  ],
  // Round 22 - White bloon debut!
  [
    { type: 'white', count: 12, spacing: 0.55 },
    { type: 'pink', count: 14, spacing: 0.26, delay: 2.5 },
  ],
  // Round 23
  [
    { type: 'black', count: 10, spacing: 0.52 },
    { type: 'white', count: 10, spacing: 0.52, delay: 2.5 },
  ],
  // Round 24 - Camo debut!
  [
    { type: 'green', count: 4, spacing: 0.7, camo: true },
    { type: 'blue', count: 24, spacing: 0.2, delay: 1.5 },
    { type: 'yellow', count: 16, spacing: 0.25, delay: 4.0 },
  ],
  // Round 25
  [
    { type: 'yellow', count: 26, spacing: 0.22, regrow: true },
    { type: 'pink', count: 18, spacing: 0.24, delay: 3.2 },
  ],
  // Round 26 - Zebra debut!
  [
    { type: 'pink', count: 24, spacing: 0.2 },
    { type: 'zebra', count: 6, spacing: 0.75, delay: 2.0 },
  ],
  // Round 27 - Classic rush wave
  [
    { type: 'red', count: 60, spacing: 0.08 },
    { type: 'blue', count: 50, spacing: 0.09, delay: 2.0 },
    { type: 'green', count: 40, spacing: 0.1, delay: 4.5 },
    { type: 'yellow', count: 35, spacing: 0.11, delay: 7.0 },
  ],
  // Round 28 - Lead debut!
  [
    { type: 'lead', count: 8, spacing: 0.85 },
    { type: 'yellow', count: 18, spacing: 0.22, delay: 2.0 },
  ],
  // Round 29
  [
    { type: 'yellow', count: 45, spacing: 0.16 },
    { type: 'yellow', count: 16, spacing: 0.28, regrow: true, delay: 4.0 },
  ],
  // Round 30
  [
    { type: 'lead', count: 12, spacing: 0.6 },
    { type: 'black', count: 12, spacing: 0.35, delay: 3.0 },
    { type: 'white', count: 12, spacing: 0.35, delay: 5.5 },
  ],
  // Round 31 - Rainbow debut!
  [
    { type: 'black', count: 12, spacing: 0.38 },
    { type: 'white', count: 12, spacing: 0.38, delay: 2.0 },
    { type: 'zebra', count: 10, spacing: 0.45, delay: 4.2 },
    { type: 'rainbow', count: 4, spacing: 0.9, delay: 7.0 },
  ],
  // Round 32
  [
    { type: 'black', count: 18, spacing: 0.28 },
    { type: 'white', count: 18, spacing: 0.28, delay: 2.5 },
    { type: 'lead', count: 12, spacing: 0.48, delay: 5.0 },
  ],
  // Round 33 - Camo check!
  [
    { type: 'red', count: 22, spacing: 0.2, camo: true },
    { type: 'yellow', count: 14, spacing: 0.42, camo: true, delay: 2.5 },
    { type: 'pink', count: 8, spacing: 0.5, camo: true, delay: 6.0 },
  ],
  // Round 34
  [
    { type: 'yellow', count: 110, spacing: 0.08 },
    { type: 'zebra', count: 10, spacing: 0.4, delay: 3.5 },
  ],
  // Round 35
  [
    { type: 'pink', count: 40, spacing: 0.14 },
    { type: 'black', count: 24, spacing: 0.22, delay: 2.5 },
    { type: 'white', count: 24, spacing: 0.22, delay: 4.5 },
    { type: 'rainbow', count: 8, spacing: 0.55, delay: 6.8 },
  ],
  // Round 36
  [
    { type: 'pink', count: 60, spacing: 0.12 },
    { type: 'green', count: 24, spacing: 0.2, camo: true, delay: 2.5 },
    { type: 'pink', count: 35, spacing: 0.14, regrow: true, delay: 5.5 },
  ],
  // Round 37
  [
    { type: 'black', count: 24, spacing: 0.24 },
    { type: 'white', count: 24, spacing: 0.24, delay: 2.0 },
    { type: 'white', count: 12, spacing: 0.38, camo: true, delay: 4.5 },
    { type: 'lead', count: 16, spacing: 0.4, delay: 6.0 },
    { type: 'zebra', count: 12, spacing: 0.35, delay: 8.5 },
  ],
  // Round 38 - Ceramic debut!
  [
    { type: 'pink', count: 42, spacing: 0.14 },
    { type: 'white', count: 18, spacing: 0.25, delay: 2.0 },
    { type: 'lead', count: 14, spacing: 0.4, delay: 4.0 },
    { type: 'rainbow', count: 10, spacing: 0.45, delay: 6.0 },
    { type: 'ceramic', count: 3, spacing: 1.35, delay: 8.5 },
  ],
  // Round 39
  [
    { type: 'black', count: 16, spacing: 0.22 },
    { type: 'white', count: 16, spacing: 0.22, delay: 1.8 },
    { type: 'zebra', count: 18, spacing: 0.25, delay: 3.5 },
    { type: 'rainbow', count: 18, spacing: 0.32, delay: 5.8 },
    { type: 'ceramic', count: 6, spacing: 0.9, delay: 9.0 },
  ],
  // Round 40 - M.O.A.B. Boss!
  [
    { type: 'moab', count: 1, spacing: 1.0 },
    { type: 'ceramic', count: 4, spacing: 1.1, delay: 4.5 },
  ],
];

export const ROUND_HINTS = {
  1: 'Place a Dart Monkey near a corner to cover two stretches of track!',
  15: 'Pink bloons are super fast — upgrades or Tack Shooters help!',
  20: 'Black bloons are immune to explosions!',
  22: 'White bloons resist Ice Monkeys!',
  24: 'Camo bloons incoming! Upgrade Dart (A2), Sniper (B1), or Super (B2).',
  28: 'Lead bloons deflect sharp darts! Use Bomb, Spike-o-pult, Sniper A1, or Red Hot Rangs.',
  33: 'All-Camo wave ahead — verify your Camo detection!',
  38: 'Ceramic bloons take 10 hits before cracking into Rainbows!',
  40: 'M.O.A.B. Boss approaching! MOAB Mauler Bombs & Deadly Precision Snipers shred blimps!',
};

/**
 * Build a flat, sorted spawn schedule for roundNumber (1-based).
 * Scales wave density, spacing, reinforcements, and boss MOABs with teamSize (1-4+ players).
 * Supports endless Freeplay scaling past Round 40.
 */
export function getRoundSpawns(roundNumber, pathCount = 1, teamSize = 1) {
  const scale = getTeamScaling(teamSize);
  let baseGroups;
  if (roundNumber >= 1 && roundNumber <= CURATED_ROUNDS.length) {
    baseGroups = CURATED_ROUNDS[roundNumber - 1];
  } else {
    // Freeplay scaling
    const extra = Math.max(1, roundNumber - CURATED_ROUNDS.length);
    const moabCount = Math.floor(1 + extra * 0.65);
    const ceramCount = Math.floor(8 + extra * 2.5);
    const rainCount = Math.floor(16 + extra * 3);
    baseGroups = [
      { type: 'rainbow', count: rainCount, spacing: Math.max(0.1, 0.26 - extra * 0.008), regrow: extra % 3 === 0 },
      { type: 'ceramic', count: ceramCount, spacing: Math.max(0.16, 0.45 - extra * 0.015), delay: 2.2, camo: extra % 4 === 0 },
      { type: 'lead', count: 10 + extra * 2, spacing: 0.28, delay: 3.5, camo: extra % 2 === 0 },
      { type: 'moab', count: moabCount, spacing: Math.max(1.2, 3.2 - extra * 0.12), delay: 4.0 },
    ];
  }

  // Clone & scale groups for co-op team sizes
  const groups = baseGroups.map((g) => {
    if (scale.teamSize <= 1) return g;
    const isMoab = g.type === 'moab';
    const scaledCount = isMoab
      ? g.count + scale.extraMoabs
      : Math.max(1, Math.round(g.count * scale.densityMult));
    const scaledSpacing = isMoab
      ? Math.max(1.3, (g.spacing || 1.0) * (g.count === 1 ? 2.4 : scale.spacingMult))
      : Math.max(0.06, g.spacing * scale.spacingMult);
    const scaledDelay = (g.delay || 0) * (0.55 + 0.45 * scale.spacingMult);
    return {
      ...g,
      count: scaledCount,
      spacing: scaledSpacing,
      delay: scaledDelay,
    };
  });

  // Add escalating co-op reinforcement squads on mid/late rounds for 2P-4P teams
  if (scale.teamSize >= 2 && roundNumber <= CURATED_ROUNDS.length) {
    const extraPlayers = scale.teamSize - 1;
    if (roundNumber >= 12 && roundNumber <= 19) {
      groups.push({
        type: roundNumber >= 16 ? 'pink' : 'yellow',
        count: 3 * extraPlayers,
        spacing: Math.max(0.14, 0.34 * scale.spacingMult),
        delay: 2.2,
      });
    } else if (roundNumber >= 20 && roundNumber <= 27) {
      groups.push({
        type: roundNumber % 2 === 0 ? 'black' : 'white',
        count: 3 * extraPlayers,
        spacing: Math.max(0.16, 0.38 * scale.spacingMult),
        delay: 2.6,
        camo: scale.teamSize >= 3 && roundNumber >= 24,
      });
    } else if (roundNumber >= 28 && roundNumber <= 34) {
      groups.push({
        type: roundNumber % 2 === 0 ? 'lead' : 'zebra',
        count: 3 * extraPlayers,
        spacing: Math.max(0.16, 0.36 * scale.spacingMult),
        delay: 2.4,
        camo: scale.teamSize >= 3 && roundNumber === 33,
      });
    } else if (roundNumber >= 35 && roundNumber <= 39) {
      groups.push({
        type: roundNumber >= 38 ? 'ceramic' : 'rainbow',
        count: 2 * extraPlayers,
        spacing: Math.max(0.24, 0.55 * scale.spacingMult),
        delay: 3.0,
        regrow: scale.teamSize >= 4 && roundNumber === 36,
      });
    }
  }

  const events = [];
  let spawnCounter = 0;
  for (const g of groups) {
    const startDelay = g.delay || 0;
    for (let i = 0; i < g.count; i++) {
      const pathIdx = typeof g.path === 'number'
        ? g.path % pathCount
        : spawnCounter % pathCount;
      events.push({
        time: startDelay + i * g.spacing,
        type: g.type,
        camo: Boolean(g.camo),
        regrow: Boolean(g.regrow),
        pathIdx,
      });
      spawnCounter++;
    }
  }
  events.sort((a, b) => a.time - b.time);
  return events;
}

export function getRoundBonusCash(roundNumber) {
  return 100 + roundNumber * 4;
}
