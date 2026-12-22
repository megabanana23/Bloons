// Bloon definitions inspired by classic Bloons Tower Defense
// Each bloon has distinct visuals, speed, HP, immunities, and child spawns.

export const BLOON_ORDER = [
  'red',
  'blue',
  'green',
  'yellow',
  'pink',
  'black',
  'white',
  'lead',
  'zebra',
  'rainbow',
  'ceramic',
  'moab',
];

export const BLOON_TYPES = {
  red: {
    id: 'red',
    name: 'Red Bloon',
    hp: 1,
    speed: 62, // logical px/sec
    radius: 13,
    color: '#ef3340',
    highlight: '#ff8a92',
    outline: '#8c101a',
    children: [],
    rbe: 1,
    immunities: [],
    isMoab: false,
  },
  blue: {
    id: 'blue',
    name: 'Blue Bloon',
    hp: 1,
    speed: 84,
    radius: 14,
    color: '#2589ff',
    highlight: '#8cc4ff',
    outline: '#0d4185',
    children: ['red'],
    rbe: 2,
    immunities: [],
    isMoab: false,
  },
  green: {
    id: 'green',
    name: 'Green Bloon',
    hp: 1,
    speed: 108,
    radius: 15,
    color: '#28c74f',
    highlight: '#88f2a2',
    outline: '#116326',
    children: ['blue'],
    rbe: 3,
    immunities: [],
    isMoab: false,
  },
  yellow: {
    id: 'yellow',
    name: 'Yellow Bloon',
    hp: 1,
    speed: 145,
    radius: 15.5,
    color: '#ffd426',
    highlight: '#fff3a1',
    outline: '#946e00',
    children: ['green'],
    rbe: 4,
    immunities: [],
    isMoab: false,
  },
  pink: {
    id: 'pink',
    name: 'Pink Bloon',
    hp: 1,
    speed: 182,
    radius: 16,
    color: '#ff52a8',
    highlight: '#ffb3d9',
    outline: '#961254',
    children: ['yellow'],
    rbe: 5,
    immunities: [],
    isMoab: false,
  },
  black: {
    id: 'black',
    name: 'Black Bloon',
    hp: 1,
    speed: 112,
    radius: 13,
    color: '#262933',
    highlight: '#687085',
    outline: '#0b0c10',
    children: ['pink', 'pink'],
    rbe: 11,
    immunities: ['explosion'],
    isMoab: false,
  },
  white: {
    id: 'white',
    name: 'White Bloon',
    hp: 1,
    speed: 124,
    radius: 13,
    color: '#f2f6fc',
    highlight: '#ffffff',
    outline: '#7f8fa6',
    children: ['pink', 'pink'],
    rbe: 11,
    immunities: ['freeze'],
    isMoab: false,
  },
  lead: {
    id: 'lead',
    name: 'Lead Bloon',
    hp: 1,
    speed: 62,
    radius: 16,
    color: '#6b7585',
    highlight: '#bcc7d6',
    outline: '#2b3038',
    children: ['black', 'black'],
    rbe: 23,
    immunities: ['sharp'],
    isMoab: false,
    metallic: true,
  },
  zebra: {
    id: 'zebra',
    name: 'Zebra Bloon',
    hp: 1,
    speed: 115,
    radius: 15.5,
    color: '#f7f9fc',
    highlight: '#ffffff',
    outline: '#1d2028',
    children: ['black', 'white'],
    rbe: 23,
    immunities: ['explosion', 'freeze'],
    isMoab: false,
    striped: 'zebra',
  },
  rainbow: {
    id: 'rainbow',
    name: 'Rainbow Bloon',
    hp: 1,
    speed: 136,
    radius: 16.5,
    color: '#ff4d6d',
    highlight: '#fff2b2',
    outline: '#4a154b',
    children: ['zebra', 'zebra'],
    rbe: 47,
    immunities: [],
    isMoab: false,
    striped: 'rainbow',
  },
  ceramic: {
    id: 'ceramic',
    name: 'Ceramic Bloon',
    hp: 10,
    speed: 146,
    radius: 17,
    color: '#c97836',
    highlight: '#f2b880',
    outline: '#69360f',
    children: ['rainbow', 'rainbow'],
    rbe: 104,
    immunities: [],
    isMoab: false,
    armored: true,
  },
  moab: {
    id: 'moab',
    name: 'M.O.A.B.',
    hp: 200,
    speed: 52,
    radius: 34,
    color: '#2e90f5',
    highlight: '#9bd0ff',
    outline: '#123e73',
    children: ['ceramic', 'ceramic', 'ceramic', 'ceramic'],
    rbe: 616,
    immunities: ['freeze'],
    isMoab: true,
  },
};

export function getBloonIndex(typeId) {
  return BLOON_ORDER.indexOf(typeId);
}

export function getBloonByIndex(idx) {
  return BLOON_ORDER[idx] || 'red';
}

export function getRegrowParent(typeId) {
  const parents = {
    red: 'blue',
    blue: 'green',
    green: 'yellow',
    yellow: 'pink',
    pink: 'black',
    black: 'zebra',
    white: 'zebra',
    zebra: 'rainbow',
    rainbow: 'ceramic',
  };
  return parents[typeId] || null;
}

export function canDamageBloon(bloon, damageType, canDetectCamo) {
  if (bloon.camo && !canDetectCamo) return false;
  const def = BLOON_TYPES[bloon.type];
  if (!def) return false;
  if (damageType === 'normal' || damageType === 'plasma' || damageType === 'fire') {
    return true;
  }
  if (damageType === 'sharp') {
    if (bloon.frozen && !def.isMoab) return false;
    return !def.immunities.includes('sharp');
  }
  if (damageType === 'explosion') {
    return !def.immunities.includes('explosion');
  }
  if (damageType === 'freeze') {
    return !def.immunities.includes('freeze');
  }
  if (damageType === 'shatter') {
    // Pops frozen and lead (e.g. sonic boom / laser / metal)
    return !def.immunities.includes('sharp');
  }
  return true;
}
