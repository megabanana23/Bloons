// 8 Classic Bloons Tower Defense Towers with Dual 3-Tier Upgrade Paths

export const TARGET_MODES = ['first', 'last', 'close', 'strong'];

export const TARGET_LABELS = {
  first: 'First',
  last: 'Last',
  close: 'Close',
  strong: 'Strong',
};

export const TOWER_LIST = [
  'dart',
  'tack',
  'sniper',
  'bomb',
  'ice',
  'boomerang',
  'super',
  'farm',
];

export const TOWER_DEFS = {
  dart: {
    id: 'dart',
    name: 'Dart Monkey',
    shortName: 'Dart',
    hotkey: '1',
    cost: 200,
    radius: 18,
    range: 118,
    fireRate: 1.25, // shots per second
    damage: 1,
    pierce: 2,
    projectileSpeed: 560,
    damageType: 'sharp',
    camo: false,
    accent: '#a86932',
    secondary: '#f2c18d',
    description: 'Reliable dart thrower. Upgrades into Camo Triple Shot or Lead-crushing Spike-o-pult.',
    upgrades: {
      a: [
        {
          name: 'Long Range Darts',
          cost: 90,
          desc: '+28 range and faster darts.',
          apply: (s) => { s.range += 28; s.projectileSpeed += 90; },
        },
        {
          name: 'Enhanced Eyesight',
          cost: 190,
          desc: 'Detects Camo bloons & +20 range.',
          apply: (s) => { s.camo = true; s.range += 20; },
        },
        {
          name: 'Triple Darts',
          cost: 420,
          desc: 'Fires 3 darts at once in a wide fan!',
          apply: (s) => { s.multishot = 3; s.spread = 0.24; s.fireRate *= 1.15; },
        },
      ],
      b: [
        {
          name: 'Sharp Shots',
          cost: 140,
          desc: '+2 pierce per dart.',
          apply: (s) => { s.pierce += 2; },
        },
        {
          name: 'Razor Sharp',
          cost: 220,
          desc: '+3 pierce & faster fire rate.',
          apply: (s) => { s.pierce += 3; s.fireRate *= 1.18; },
        },
        {
          name: 'Spike-o-pult',
          cost: 520,
          desc: 'Launches giant spiked balls that pop Lead & Frozen!',
          apply: (s) => {
            s.damage += 1;
            s.pierce += 12;
            s.damageType = 'normal';
            s.projectileStyle = 'spikeball';
            s.projectileSpeed = 430;
            s.fireRate *= 0.78;
            s.range += 24;
          },
        },
      ],
    },
  },

  tack: {
    id: 'tack',
    name: 'Tack Shooter',
    shortName: 'Tack',
    hotkey: '2',
    cost: 280,
    radius: 18,
    range: 86,
    fireRate: 0.95,
    damage: 1,
    pierce: 1,
    projectileSpeed: 460,
    damageType: 'sharp',
    camo: false,
    radialCount: 8,
    accent: '#e04877',
    secondary: '#ffc4d6',
    description: 'Sprays a 360-degree ring of tacks. Deadly on tight bends!',
    upgrades: {
      a: [
        {
          name: 'Faster Shooting',
          cost: 160,
          desc: '+35% firing speed.',
          apply: (s) => { s.fireRate *= 1.35; },
        },
        {
          name: 'Even Faster',
          cost: 280,
          desc: '+40% firing speed.',
          apply: (s) => { s.fireRate *= 1.4; },
        },
        {
          name: 'Ring of Fire',
          cost: 1450,
          desc: 'Erupts waves of fire that melt Lead & packs!',
          apply: (s) => {
            s.attackMode = 'ringOfFire';
            s.damage = 2;
            s.pierce = 30;
            s.damageType = 'fire';
            s.range += 16;
            s.fireRate = 2.6;
          },
        },
      ],
      b: [
        {
          name: 'Extra Range Tacks',
          cost: 110,
          desc: '+18 range.',
          apply: (s) => { s.range += 18; },
        },
        {
          name: 'Super Range',
          cost: 210,
          desc: '+22 range & +1 pierce.',
          apply: (s) => { s.range += 22; s.pierce += 1; },
        },
        {
          name: 'Blade Shooter',
          cost: 680,
          desc: 'Fires 12 razor blades with +4 pierce!',
          apply: (s) => {
            s.radialCount = 12;
            s.pierce += 4;
            s.projectileStyle = 'blade';
            s.damage += 1;
          },
        },
      ],
    },
  },

  sniper: {
    id: 'sniper',
    name: 'Sniper Monkey',
    shortName: 'Sniper',
    hotkey: '3',
    cost: 350,
    radius: 18,
    range: 9999, // Map-wide vision
    visualRange: 72,
    fireRate: 0.62,
    damage: 2,
    pierce: 1,
    projectileSpeed: 2000,
    damageType: 'sharp',
    attackMode: 'hitscan',
    camo: false,
    accent: '#4e7a3b',
    secondary: '#b9d696',
    description: 'Infinite range instant shot. Great on Strong targeting!',
    upgrades: {
      a: [
        {
          name: 'Full Metal Jacket',
          cost: 340,
          desc: '4 damage & pops Lead + Frozen bloons.',
          apply: (s) => { s.damage = 4; s.damageType = 'normal'; },
        },
        {
          name: 'Large Calibre',
          cost: 950,
          desc: '7 damage per shot. Shreds Rainbows!',
          apply: (s) => { s.damage = 7; },
        },
        {
          name: 'Deadly Precision',
          cost: 2100,
          desc: '18 damage! Crushes Ceramics & MOABs.',
          apply: (s) => { s.damage = 18; s.moabBonus += 8; },
        },
      ],
      b: [
        {
          name: 'Night Vision',
          cost: 250,
          desc: 'Detects Camo bloons & +1 Camo damage.',
          apply: (s) => { s.camo = true; s.camoBonus += 1; },
        },
        {
          name: 'Fast Firing',
          cost: 420,
          desc: '+55% faster reload.',
          apply: (s) => { s.fireRate *= 1.55; },
        },
        {
          name: 'Semi-Automatic',
          cost: 1650,
          desc: '3x blazing rifle speed!',
          apply: (s) => { s.fireRate *= 2.6; },
        },
      ],
    },
  },

  bomb: {
    id: 'bomb',
    name: 'Bomb Shooter',
    shortName: 'Bomb',
    hotkey: '4',
    cost: 525,
    radius: 19,
    range: 132,
    fireRate: 0.68,
    damage: 1,
    pierce: 16,
    blastRadius: 56,
    projectileSpeed: 420,
    damageType: 'explosion',
    attackMode: 'bomb',
    camo: false,
    accent: '#39404d',
    secondary: '#ff7b3b',
    description: 'Fires explosive shells that shatter Lead and grouped bloons.',
    upgrades: {
      a: [
        {
          name: 'Bigger Bombs',
          cost: 320,
          desc: '+22 blast radius & +8 pierce.',
          apply: (s) => { s.blastRadius += 22; s.pierce += 8; },
        },
        {
          name: 'Heavy Bombs',
          cost: 650,
          desc: '2 damage per explosion & +12 blast radius.',
          apply: (s) => { s.damage += 1; s.blastRadius += 12; },
        },
        {
          name: 'Cluster Bombs',
          cost: 1150,
          desc: 'Splits into 6 secondary mini-explosions!',
          apply: (s) => { s.clusterCount = 6; },
        },
      ],
      b: [
        {
          name: 'Extra Range',
          cost: 190,
          desc: '+34 range & faster reload.',
          apply: (s) => { s.range += 34; s.fireRate *= 1.15; },
        },
        {
          name: 'Frag Bombs',
          cost: 350,
          desc: 'Scatters 8 sharp frags that pop Black bloons.',
          apply: (s) => { s.fragCount = 8; },
        },
        {
          name: 'MOAB Mauler',
          cost: 920,
          desc: '+15 bonus damage to MOAB-class blimps!',
          apply: (s) => {
            s.moabBonus += 15;
            s.projectileStyle = 'mauler';
            s.projectileSpeed += 120;
            s.fireRate *= 1.18;
          },
        },
      ],
    },
  },

  ice: {
    id: 'ice',
    name: 'Ice Monkey',
    shortName: 'Ice',
    hotkey: '5',
    cost: 400,
    radius: 18,
    range: 92,
    fireRate: 0.56,
    damage: 1,
    pierce: 28,
    freezeDuration: 1.5,
    damageType: 'freeze',
    attackMode: 'icePulse',
    camo: false,
    accent: '#4cc9f0',
    secondary: '#e0fbff',
    description: 'Freezes nearby bloons in place. Pairs well with Bomb & Plasma!',
    upgrades: {
      a: [
        {
          name: 'Permafrost',
          cost: 180,
          desc: 'Bloons stay 40% slower after thawing.',
          apply: (s) => { s.permafrost = true; },
        },
        {
          name: 'Deep Freeze',
          cost: 340,
          desc: '+1 damage, longer freeze & hits Lead.',
          apply: (s) => { s.damage += 1; s.freezeDuration += 0.6; s.damageType = 'normal'; },
        },
        {
          name: 'Arctic Wind',
          cost: 1350,
          desc: 'Freezing aura slows all bloons & reveals Camo!',
          apply: (s) => {
            s.arcticWind = true;
            s.camo = true;
            s.range += 32;
          },
        },
      ],
      b: [
        {
          name: 'Enhanced Freeze',
          cost: 210,
          desc: '+35% faster pulse & +16 range.',
          apply: (s) => { s.fireRate *= 1.35; s.range += 16; },
        },
        {
          name: 'Snap Freeze',
          cost: 380,
          desc: '+1 damage & larger chill radius.',
          apply: (s) => { s.damage += 1; s.range += 18; s.pierce += 14; },
        },
        {
          name: 'Cryo Cannon',
          cost: 1200,
          desc: 'Shoots long-range freezing ice bombs!',
          apply: (s) => {
            s.attackMode = 'cryoCannon';
            s.range += 78;
            s.blastRadius = 52;
            s.fireRate *= 1.35;
            s.projectileSpeed = 460;
          },
        },
      ],
    },
  },

  boomerang: {
    id: 'boomerang',
    name: 'Boomerang Monkey',
    shortName: 'Boomer',
    hotkey: '6',
    cost: 325,
    radius: 18,
    range: 130,
    fireRate: 1.0,
    damage: 1,
    pierce: 4,
    projectileSpeed: 470,
    damageType: 'sharp',
    attackMode: 'boomerang',
    camo: false,
    accent: '#f08c24',
    secondary: '#ffe0a3',
    description: 'Throws curved boomerangs that carve through clumps of bloons.',
    upgrades: {
      a: [
        {
          name: 'Improved Rangs',
          cost: 210,
          desc: '+3 pierce & +14 range.',
          apply: (s) => { s.pierce += 3; s.range += 14; },
        },
        {
          name: 'Glaives',
          cost: 340,
          desc: 'Razor metal glaives with +5 pierce!',
          apply: (s) => { s.pierce += 5; s.projectileStyle = 'glaive'; s.damage += 1; },
        },
        {
          name: 'Glaive Ricochet',
          cost: 1250,
          desc: 'Glaives bounce automatically from bloon to bloon!',
          apply: (s) => {
            s.attackMode = 'ricochet';
            s.pierce = 22;
            s.damage = 2;
            s.projectileSpeed = 580;
          },
        },
      ],
      b: [
        {
          name: 'Faster Throwing',
          cost: 175,
          desc: '+35% throw speed.',
          apply: (s) => { s.fireRate *= 1.35; },
        },
        {
          name: 'Red Hot Rangs',
          cost: 320,
          desc: 'Pops Lead & Frozen bloons + +1 damage.',
          apply: (s) => { s.damageType = 'normal'; s.damage += 1; s.redHot = true; },
        },
        {
          name: 'Bionic Boomer',
          cost: 1280,
          desc: 'Cybernetic arm throws 2.4x faster + MOAB bonus!',
          apply: (s) => { s.fireRate *= 2.4; s.moabBonus += 3; },
        },
      ],
    },
  },

  super: {
    id: 'super',
    name: 'Super Monkey',
    shortName: 'Super',
    hotkey: '7',
    cost: 2200,
    radius: 21,
    range: 158,
    fireRate: 10.0,
    damage: 1,
    pierce: 1,
    projectileSpeed: 760,
    damageType: 'sharp',
    camo: false,
    accent: '#2c6bed',
    secondary: '#ffd23f',
    description: 'Fires an unstoppable stream of darts. Ultimate late-game hero!',
    upgrades: {
      a: [
        {
          name: 'Laser Blasts',
          cost: 1950,
          desc: 'Energy beams with +1 pierce & pop Frozen.',
          apply: (s) => { s.pierce += 1; s.damageType = 'shatter'; s.projectileStyle = 'laser'; },
        },
        {
          name: 'Plasma Blasts',
          cost: 3200,
          desc: 'Superheated plasma pops Lead & +45% speed!',
          apply: (s) => {
            s.damageType = 'plasma';
            s.fireRate *= 1.45;
            s.pierce += 1;
            s.projectileStyle = 'plasma';
          },
        },
        {
          name: 'Sun Avatar',
          cost: 7500,
          desc: 'Triple golden sun beams that obliterate MOABs!',
          apply: (s) => {
            s.multishot = 3;
            s.spread = 0.16;
            s.damage = 2;
            s.pierce += 4;
            s.projectileStyle = 'sun';
          },
        },
      ],
      b: [
        {
          name: 'Super Range',
          cost: 800,
          desc: '+42 range & +1 pierce.',
          apply: (s) => { s.range += 42; s.pierce += 1; },
        },
        {
          name: 'Epic Range',
          cost: 1250,
          desc: '+50 range & detects Camo bloons!',
          apply: (s) => { s.range += 50; s.camo = true; },
        },
        {
          name: 'Robo Monkey',
          cost: 4800,
          desc: 'Twin plasma arms fire double shots with +1 dmg!',
          apply: (s) => {
            s.multishot = Math.max(s.multishot || 1, 2);
            s.spread = 0.08;
            s.damage += 1;
            s.damageType = 'plasma';
            s.projectileStyle = 'robo';
          },
        },
      ],
    },
  },

  farm: {
    id: 'farm',
    name: 'Banana Farm',
    shortName: 'Farm',
    hotkey: '8',
    cost: 950,
    radius: 24,
    range: 64,
    fireRate: 0,
    damage: 0,
    pierce: 0,
    projectileSpeed: 0,
    damageType: 'none',
    attackMode: 'farm',
    camo: false,
    incomePerRound: 100, // 4 bunches x $25
    bunchesPerRound: 4,
    accent: '#49a832',
    secondary: '#ffe44d',
    description: 'Grows golden banana cash every round! Auto-collects for easy play.',
    upgrades: {
      a: [
        {
          name: 'More Bananas',
          cost: 420,
          desc: '+$60 cash generated each round.',
          apply: (s) => { s.incomePerRound += 60; s.bunchesPerRound += 2; },
        },
        {
          name: 'Banana Plantation',
          cost: 1250,
          desc: '+$160 cash generated each round.',
          apply: (s) => { s.incomePerRound += 160; s.bunchesPerRound += 3; },
        },
        {
          name: 'Research Facility',
          cost: 3600,
          desc: 'High-tech crates yield +$480 per round!',
          apply: (s) => { s.incomePerRound += 480; s.bunchesPerRound = 5; s.crateStyle = true; },
        },
      ],
      b: [
        {
          name: 'Valuable Bananas',
          cost: 550,
          desc: '+25% value on all farm payouts.',
          apply: (s) => { s.incomeMult *= 1.25; },
        },
        {
          name: 'Marketplace',
          cost: 1400,
          desc: '+35% payout & +$100 instant end-of-round bonus.',
          apply: (s) => { s.incomeMult *= 1.35; s.roundEndBonus += 100; },
        },
        {
          name: 'Monkey Bank',
          cost: 3200,
          desc: '+$450 end-of-round dividend + shares 20% to allies!',
          apply: (s) => { s.roundEndBonus += 450; s.allyShare = 0.2; },
        },
      ],
    },
  },
};

export function computeTowerStats(typeId, tierA = 0, tierB = 0) {
  const def = TOWER_DEFS[typeId];
  const stats = {
    type: typeId,
    radius: def.radius,
    range: def.range,
    visualRange: def.visualRange || def.range,
    fireRate: def.fireRate,
    damage: def.damage,
    pierce: def.pierce,
    projectileSpeed: def.projectileSpeed,
    damageType: def.damageType,
    attackMode: def.attackMode || 'projectile',
    projectileStyle: typeId,
    camo: Boolean(def.camo),
    camoBonus: 0,
    moabBonus: 0,
    multishot: 1,
    spread: 0,
    radialCount: def.radialCount || 0,
    blastRadius: def.blastRadius || 0,
    clusterCount: 0,
    fragCount: 0,
    freezeDuration: def.freezeDuration || 0,
    permafrost: false,
    arcticWind: false,
    redHot: false,
    incomePerRound: def.incomePerRound || 0,
    bunchesPerRound: def.bunchesPerRound || 0,
    incomeMult: 1,
    roundEndBonus: 0,
    allyShare: 0,
    crateStyle: false,
  };

  for (let i = 0; i < tierA; i++) {
    def.upgrades.a[i]?.apply(stats);
  }
  for (let i = 0; i < tierB; i++) {
    def.upgrades.b[i]?.apply(stats);
  }
  stats.visualRange = def.visualRange ? Math.max(def.visualRange, 72) : stats.range;
  return stats;
}
