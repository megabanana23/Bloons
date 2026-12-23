// Cutting Up Racer — Complete Vehicle Catalog, Customization Parts, Maps & Stat Engine

export const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'street', label: 'Street' },
  { id: 'muscle', label: 'Muscle' },
  { id: 'sport', label: 'Sport' },
  { id: 'track', label: 'Track' },
  { id: 'bikes', label: 'Bikes' },
];

export const VEHICLES = [
  {
    id: 'hot_hatch',
    name: 'Hot Hatch',
    category: 'street',
    isBike: false,
    engine: '2.0L Turbo I4',
    engineType: 'i4',
    hp: 245,
    gears: 6,
    topSpeed: 258,
    grip: 86,
    accel: 10.6,
    redlineRpm: 7000,
    price: 0,
    scoreUnlock: 0,
    starter: true,
    upgradeScale: 1.0,
    bodyStyle: 'hatch',
    defaultPaint: 'pearl_white',
    dimensions: { width: 1.86, length: 4.18, height: 1.38 },
  },
  {
    id: 'ute',
    name: 'Ute',
    category: 'street',
    isBike: false,
    engine: '3.0L Turbo Diesel',
    engineType: 'diesel',
    hp: 255,
    gears: 5,
    topSpeed: 264,
    grip: 66,
    accel: 10.2,
    redlineRpm: 5600,
    price: 38000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 1.15,
    bodyStyle: 'ute',
    defaultPaint: 'ocean_blue',
    dimensions: { width: 1.94, length: 4.78, height: 1.44 },
  },
  {
    id: 'street_bike',
    name: 'Street Bike',
    category: 'bikes',
    isBike: true,
    engine: '650cc Parallel Twin',
    engineType: 'twin',
    hp: 76,
    gears: 6,
    topSpeed: 232,
    grip: 92,
    accel: 12.2,
    redlineRpm: 10500,
    price: 55000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 1.1,
    bodyStyle: 'street_bike',
    defaultPaint: 'crimson_red',
    dimensions: { width: 0.88, length: 2.18, height: 1.32 },
  },
  {
    id: 'classic',
    name: 'Classic',
    category: 'street',
    isBike: false,
    engine: '5.7L V8',
    engineType: 'v8',
    hp: 290,
    gears: 4,
    topSpeed: 276,
    grip: 69,
    accel: 11.1,
    redlineRpm: 6200,
    price: 62000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 1.25,
    bodyStyle: 'classic',
    defaultPaint: 'crimson_red',
    dimensions: { width: 1.92, length: 4.66, height: 1.32 },
  },
  {
    id: 'american_muscle',
    name: 'American Muscle',
    category: 'muscle',
    isBike: false,
    engine: '6.2L V8',
    engineType: 'v8',
    hp: 365,
    gears: 6,
    topSpeed: 296,
    grip: 65,
    accel: 12.3,
    redlineRpm: 6800,
    price: 95000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 1.4,
    bodyStyle: 'muscle',
    defaultPaint: 'stealth_matte',
    dimensions: { width: 1.98, length: 4.76, height: 1.34 },
  },
  {
    id: 'euro_sedan',
    name: 'Euro Sedan',
    category: 'sport',
    isBike: false,
    engine: '3.0L Twin-Turbo I6',
    engineType: 'i6',
    hp: 380,
    gears: 8,
    topSpeed: 308,
    grip: 84,
    accel: 13.0,
    redlineRpm: 7400,
    price: 135000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 1.55,
    bodyStyle: 'sedan',
    defaultPaint: 'ocean_blue',
    dimensions: { width: 1.92, length: 4.62, height: 1.36 },
  },
  {
    id: 'aussie_muscle',
    name: 'Aussie Muscle',
    category: 'muscle',
    isBike: false,
    engine: '4.0L Single-Turbo I6',
    engineType: 'i6',
    hp: 405,
    gears: 6,
    topSpeed: 318,
    grip: 74,
    accel: 13.4,
    redlineRpm: 7200,
    price: 165000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 1.65,
    bodyStyle: 'aussie',
    defaultPaint: 'solar_gold',
    dimensions: { width: 1.94, length: 4.74, height: 1.38 },
  },
  {
    id: 'four_by_four',
    name: '4x4',
    category: 'muscle',
    isBike: false,
    engine: '4.0L Twin-Turbo V8',
    engineType: 'v8',
    hp: 540,
    gears: 8,
    topSpeed: 292,
    grip: 70,
    accel: 12.8,
    redlineRpm: 6800,
    price: 240000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 1.85,
    bodyStyle: 'suv4x4',
    defaultPaint: 'stealth_matte',
    dimensions: { width: 2.06, length: 4.72, height: 1.78 },
  },
  {
    id: 'jdm',
    name: 'JDM',
    category: 'sport',
    isBike: false,
    engine: '3.0L Twin-Turbo I6',
    engineType: 'i6',
    hp: 430,
    gears: 7,
    topSpeed: 330,
    grip: 77,
    accel: 14.1,
    redlineRpm: 8000,
    price: 285000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 2.0,
    bodyStyle: 'jdm',
    defaultPaint: 'midnight_purple',
    dimensions: { width: 1.92, length: 4.54, height: 1.29 },
  },
  {
    id: 'rotary',
    name: 'Rotary',
    category: 'sport',
    isBike: false,
    engine: '1.3L Twin-Rotor Wankel',
    engineType: 'rotary',
    hp: 465,
    gears: 6,
    topSpeed: 336,
    grip: 91,
    accel: 14.6,
    redlineRpm: 9200,
    price: 365000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 2.2,
    bodyStyle: 'rotary',
    defaultPaint: 'crimson_red',
    dimensions: { width: 1.88, length: 4.38, height: 1.23 },
  },
  {
    id: 'superbike',
    name: 'Superbike',
    category: 'bikes',
    isBike: true,
    engine: '999cc Inline-4',
    engineType: 'i4_bike',
    hp: 208,
    gears: 6,
    topSpeed: 328,
    grip: 97,
    accel: 16.4,
    redlineRpm: 14000,
    price: 450000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 2.4,
    bodyStyle: 'superbike',
    defaultPaint: 'pearl_white',
    dimensions: { width: 0.86, length: 2.14, height: 1.26 },
  },
  {
    id: 'supercar',
    name: 'Supercar',
    category: 'track',
    isBike: false,
    engine: '5.2L V10',
    engineType: 'v10',
    hp: 660,
    gears: 10,
    topSpeed: 362,
    grip: 91,
    accel: 17.2,
    redlineRpm: 8800,
    price: 750000,
    scoreUnlock: 0,
    starter: false,
    upgradeScale: 2.8,
    bodyStyle: 'supercar',
    defaultPaint: 'solar_gold',
    dimensions: { width: 2.02, length: 4.56, height: 1.18 },
  },
  {
    id: 'track_rs',
    name: 'Track RS',
    category: 'track',
    isBike: false,
    engine: '4.0L NA Flat-6',
    engineType: 'flat6',
    hp: 518,
    gears: 7,
    topSpeed: 354,
    grip: 99,
    accel: 16.8,
    redlineRpm: 9000,
    price: 0,
    scoreUnlock: 1000000,
    starter: false,
    upgradeScale: 2.6,
    bodyStyle: 'track_rs',
    defaultPaint: 'liquid_chrome',
    dimensions: { width: 1.98, length: 4.52, height: 1.22 },
  },
];

export const VEHICLE_MAP = Object.fromEntries(VEHICLES.map((v) => [v.id, v]));

export const MAPS = {
  city: {
    id: 'city',
    name: 'City Night Highway',
    shortName: 'City',
    subtitle: 'Downtown Skyline & Neon Tunnels',
    skyTop: [0.04, 0.06, 0.14],
    skyHorizon: [0.13, 0.14, 0.24],
    fogColor: [0.09, 0.11, 0.19],
    fogStart: 42,
    fogEnd: 245,
    sunColor: [0.95, 0.94, 0.88],
    sunDir: [0.22, 0.25, 0.94],
    lightDir: [0.35, 0.82, 0.45],
    lightColor: [0.76, 0.82, 0.98],
    ambientColor: [0.26, 0.30, 0.42],
    roadColor: [0.12, 0.13, 0.18],
    groundColor: [0.05, 0.06, 0.11],
    barrierColor: [0.24, 0.27, 0.35],
    accent: '#48c8ff',
    lobbyWeather: 'rain',
    lobbyTraffic: 'oneway',
  },
  canyon: {
    id: 'canyon',
    name: 'Red Rock Canyon',
    shortName: 'Canyon',
    subtitle: 'Sunset Desert Cliffs & Open Straights',
    skyTop: [0.24, 0.15, 0.34],
    skyHorizon: [0.94, 0.47, 0.24],
    fogColor: [0.76, 0.43, 0.29],
    fogStart: 50,
    fogEnd: 270,
    sunColor: [1.0, 0.82, 0.48],
    sunDir: [-0.08, 0.16, 0.98],
    lightDir: [-0.38, 0.65, 0.65],
    lightColor: [1.0, 0.80, 0.58],
    ambientColor: [0.46, 0.30, 0.28],
    roadColor: [0.18, 0.17, 0.20],
    groundColor: [0.58, 0.29, 0.18],
    barrierColor: [0.44, 0.34, 0.28],
    accent: '#f58442',
    lobbyWeather: 'clear',
    lobbyTraffic: 'twoway',
  },
  alpine: {
    id: 'alpine',
    name: 'Alpine Mountain Pass',
    shortName: 'Alpine',
    subtitle: 'Snowy Peaks & Pine Valley Bridges',
    skyTop: [0.14, 0.22, 0.36],
    skyHorizon: [0.36, 0.45, 0.58],
    fogColor: [0.26, 0.34, 0.45],
    fogStart: 46,
    fogEnd: 255,
    sunColor: [0.96, 0.97, 1.0],
    sunDir: [0.26, 0.28, 0.92],
    lightDir: [0.42, 0.84, 0.34],
    lightColor: [0.88, 0.93, 1.0],
    ambientColor: [0.34, 0.40, 0.50],
    roadColor: [0.15, 0.17, 0.22],
    groundColor: [0.68, 0.75, 0.84],
    barrierColor: [0.34, 0.39, 0.47],
    accent: '#7cd4ff',
    lobbyWeather: 'clear',
    lobbyTraffic: 'oneway',
  },
};

export const TRAFFIC_MODES = {
  oneway: {
    id: 'oneway',
    name: 'One-Way · 3 Lanes',
    shortName: '1-way',
    subtitle: 'All 3 Lanes Same Direction · Fast Weaving',
    lanes: 3,
    oncomingLanes: 0,
    oncomingBonus: 1.0,
  },
  twoway: {
    id: 'twoway',
    name: 'Two-Way · 4 Lanes',
    shortName: '2-way',
    subtitle: '2 Forward + 2 Oncoming · 2× Oncoming Bonus',
    lanes: 4,
    oncomingLanes: 2,
    oncomingBonus: 2.0,
  },
};

export const WEATHERS = {
  clear: {
    id: 'clear',
    name: 'Clear Dry Tarmac',
    shortName: 'Clear',
    subtitle: '100% Dry Grip · Crisp Turn-In',
    gripMult: 1.0,
    cashMult: 1.0,
  },
  rain: {
    id: 'rain',
    name: 'RAIN',
    shortName: 'Rain',
    subtitle: '86% Wet Grip · 1.5× Cash',
    gripMult: 0.86,
    cashMult: 1.5,
  },
};

export const PAINT_FINISHES = [
  { id: 'pearl_white', name: 'Pearl White', hex: '#eceff6', rgb: [0.91, 0.93, 0.96], spec: 0.75, price: 0 },
  { id: 'crimson_red', name: 'Crimson Red', hex: '#dc2b38', rgb: [0.86, 0.16, 0.22], spec: 0.80, price: 0 },
  { id: 'ocean_blue', name: 'Ocean Blue', hex: '#1d75dc', rgb: [0.11, 0.45, 0.86], spec: 0.82, price: 4500 },
  { id: 'stealth_matte', name: 'Stealth Matte', hex: '#262933', rgb: [0.15, 0.16, 0.20], spec: 0.18, price: 7500 },
  { id: 'midnight_purple', name: 'Midnight Purple', hex: '#6d2ec4', rgb: [0.43, 0.18, 0.77], spec: 0.86, price: 11000 },
  { id: 'solar_gold', name: 'Solar Flare Gold', hex: '#eab026', rgb: [0.92, 0.69, 0.15], spec: 0.88, price: 14000 },
  { id: 'liquid_chrome', name: 'Liquid Chrome', hex: '#c8d6e8', rgb: [0.78, 0.84, 0.92], spec: 1.0, price: 24000 },
];

export const UNDERGLOW_OPTIONS = [
  { id: 'off', name: 'OFF', hex: '#2b3040', rgb: null, price: 0 },
  { id: 'cyan', name: 'Neon Cyan', hex: '#28e0ff', rgb: [0.16, 0.88, 1.0], price: 6500 },
  { id: 'violet', name: 'Hyper Violet', hex: '#a855f7', rgb: [0.66, 0.33, 0.97], price: 8500 },
  { id: 'amber', name: 'Solar Amber', hex: '#fb923c', rgb: [0.98, 0.57, 0.24], price: 8500 },
  { id: 'green', name: 'Acid Green', hex: '#34eb64', rgb: [0.20, 0.92, 0.39], price: 10000 },
];

export const RIM_FINISHES = [
  { id: 'silver', name: 'Alloy Silver', hex: '#cfd6e2', rgb: [0.80, 0.84, 0.89], price: 0 },
  { id: 'black', name: 'Matte Black', hex: '#1e212b', rgb: [0.12, 0.13, 0.17], price: 2000 },
  { id: 'bronze', name: 'Bronze', hex: '#a17347', rgb: [0.63, 0.45, 0.28], price: 3500 },
  { id: 'gold', name: 'Gold', hex: '#d8ab38', rgb: [0.85, 0.67, 0.22], price: 5000 },
  { id: 'gunmetal', name: 'Gunmetal', hex: '#586274', rgb: [0.35, 0.39, 0.46], price: 3500 },
  { id: 'chrome', name: 'Chrome', hex: '#eef4ff', rgb: [0.93, 0.96, 1.0], price: 6500 },
];

export const CAR_PARTS = {
  exhausts: [
    { id: 'stock', name: 'Stock Exhaust', desc: 'Factory mufflers', hpBonus: 0, speedBonus: 0, price: 0 },
    { id: 'straight', name: 'Straight-Pipe Exhaust', desc: '+5 HP · sharper bark', hpBonus: 5, speedBonus: 3, price: 5000 },
    { id: 'performance', name: 'Performance Exhaust', desc: '+12 HP · deep flow', hpBonus: 12, speedBonus: 7, price: 8000 },
    { id: 'titanium', name: 'Titanium Racing Exhaust', desc: '+20 HP · race note', hpBonus: 20, speedBonus: 12, price: 50000 },
  ],
  tunes: [
    { id: 'popsBangs', name: 'Pops & Bangs', desc: 'Overrun burbles, backfire cracks & 3D exhaust flames', hpBonus: 6, speedBonus: 2, price: 30000 },
    { id: 'stage2', name: 'Stage 2 Tune', desc: 'Stronger acceleration & +16 KM/H top speed', hpBonus: 42, speedBonus: 16, accelBonus: 1.8, price: 40000 },
  ],
  wheelStyles: [
    { id: 'split5', name: 'Split 5-Spoke Track', price: 0 },
    { id: 'tuner6', name: 'Tuner 6-Spoke', price: 8000 },
    { id: 'cragar5', name: 'Muscle Cragar 5-Spoke', price: 18000 },
    { id: 'mesh', name: 'Deep-Dish Mesh Lace', price: 22000 },
    { id: 'blade', name: 'Directional Forged Blade', price: 25000 },
    { id: 'turbofan', name: 'Aero Turbofan Disc', price: 28000 },
  ],
  fitments: [
    { id: 'stock', name: 'Stock', camber: 0, trackOut: 0, price: 0 },
    { id: 'street', name: 'Street', camber: 2, trackOut: 0.04, price: 1500 },
    { id: 'track', name: 'Track Flush', camber: 4, trackOut: 0.08, price: 3500 },
    { id: 'camber', name: 'Deep Camber', camber: 8, trackOut: 0.11, price: 6000 },
  ],
  suspensions: [
    { id: 'stock', name: 'Stock Suspension', desc: 'OEM balance', gripPct: 0, drop: 0, price: 0 },
    { id: 'springs', name: 'Street Lowering Springs', desc: '+3% Grip · mild drop', gripPct: 3, drop: 0.05, price: 2500 },
    { id: 'coilovers', name: 'Sport Coilovers', desc: '+12% Grip · crisp turn-in', gripPct: 12, drop: 0.09, price: 8000 },
    { id: 'airride', name: 'Adjustable Air Ride', desc: '+15% Grip · slammed stance', gripPct: 15, drop: 0.13, price: 75000 },
  ],
  spoilers: [
    { id: 'none', name: 'Factory Rear', price: 0 },
    { id: 'lip', name: 'Carbon Trunk Lip', price: 8000 },
    { id: 'ducktail', name: 'Street Ducktail Spoiler', price: 12000 },
    { id: 'gtwing', name: 'Big GT Racing Wing', price: 24000 },
  ],
  windowTints: [
    { id: 'clear', name: 'Clear Glass', rgb: [0.36, 0.45, 0.56], price: 0 },
    { id: 'med_smoke', name: 'Medium Smoke', rgb: [0.20, 0.24, 0.30], price: 750 },
    { id: 'dark_smoke', name: 'Dark Smoke', rgb: [0.11, 0.13, 0.18], price: 8000 },
    { id: 'limo', name: 'Dark Limo Black', rgb: [0.05, 0.06, 0.09], price: 10000 },
    { id: 'blue_mirror', name: 'Blue Mirror', rgb: [0.14, 0.38, 0.66], price: 15000 },
  ],
  groundEffectsPrice: 18000,
};

export const BIKE_PARTS = {
  exhausts: [
    { id: 'stock', name: 'Stock Muffler', desc: 'Factory slip-on', hpBonus: 0, speedBonus: 0, price: 0 },
    { id: 'straight', name: 'Shorty Slip-On', desc: '+5 HP · crisp bark', hpBonus: 5, speedBonus: 3, price: 5000 },
    { id: 'performance', name: 'Carbon Full System', desc: '+12 HP · high flow', hpBonus: 12, speedBonus: 7, price: 8000 },
    { id: 'titanium', name: 'Titanium GP Exhaust', desc: '+20 HP · MotoGP scream', hpBonus: 20, speedBonus: 12, price: 50000 },
  ],
  tunes: [
    { id: 'popsBangs', name: 'Stage 1 Flash + Quickshifter', desc: 'Pop-and-bang upshifts & exhaust flame bursts', hpBonus: 8, speedBonus: 4, price: 30000 },
    { id: 'stage2', name: 'Stage 2 Race ECU + Stacks', desc: 'Explosive midrange & +18 KM/H top speed', hpBonus: 28, speedBonus: 18, accelBonus: 2.0, price: 40000 },
  ],
  wheelStyles: [
    { id: 'split5', name: 'Stock Cast Alloy', price: 0 },
    { id: 'tuner6', name: 'Marchesini Mag + Wave', price: 8000 },
    { id: 'cragar5', name: 'OZ Gold + Wave', price: 18000 },
    { id: 'mesh', name: 'Forged 10-Spoke', price: 22000 },
    { id: 'blade', name: 'Rotobox Carbon GP', price: 25000 },
    { id: 'turbofan', name: 'Carbon Track Disc', price: 28000 },
  ],
  fitments: [
    { id: 'stock', name: 'Stock Geometry', camber: 0, trackOut: 0, price: 0 },
    { id: 'street', name: 'Aggressive Rake', camber: 0, trackOut: 0, price: 2000 },
    { id: 'track', name: 'GP Clip-Ons', camber: 0, trackOut: 0, price: 4500 },
    { id: 'camber', name: 'Track Rearsets', camber: 0, trackOut: 0, price: 6500 },
  ],
  suspensions: [
    { id: 'stock', name: 'Stock Forks', desc: 'OEM road setup', gripPct: 0, drop: 0, price: 0 },
    { id: 'springs', name: 'Lowering Link (-18mm)', desc: '+4% Grip · lower center', gripPct: 4, drop: 0.04, price: 3500 },
    { id: 'coilovers', name: 'Ohlins Track Forks', desc: '+12% Grip · laser apexes', gripPct: 12, drop: 0.07, price: 18000 },
  ],
  spoilers: [
    { id: 'none', name: 'Stock Tail', price: 0 },
    { id: 'lip', name: 'Tail Tidy', price: 8000 },
    { id: 'ducktail', name: 'Solo Seat Cowl', price: 12000 },
    { id: 'gtwing', name: 'Track Tail Aero', price: 24000 },
  ],
  windowTints: [
    { id: 'clear', name: 'Carbon Obsidian / Cyan', rgb: [0.12, 0.78, 0.92], shell: [0.14, 0.16, 0.20], price: 0 },
    { id: 'med_smoke', name: 'GP Pearl White / Smoke', rgb: [0.14, 0.16, 0.22], shell: [0.92, 0.94, 0.96], price: 1500 },
    { id: 'dark_smoke', name: 'Corsa Crimson / Gold', rgb: [0.92, 0.72, 0.22], shell: [0.84, 0.15, 0.20], price: 4500 },
    { id: 'limo', name: 'Stealth Blackout', rgb: [0.06, 0.07, 0.09], shell: [0.10, 0.11, 0.14], price: 7500 },
    { id: 'blue_mirror', name: 'Wangan Cobalt / Chrome', rgb: [0.76, 0.88, 0.98], shell: [0.12, 0.36, 0.82], price: 10000 },
    { id: 'titanium_amber', name: 'Forged Titanium / Amber', rgb: [0.98, 0.54, 0.16], shell: [0.56, 0.60, 0.68], price: 15000 },
  ],
  groundEffectsPrice: 18000,
};

export function getPartsForVehicle(vehicle) {
  return vehicle?.isBike ? BIKE_PARTS : CAR_PARTS;
}

export function getDefaultCustomization(vehicleId) {
  const v = VEHICLE_MAP[vehicleId] || VEHICLES[0];
  return {
    paint: v.defaultPaint || 'pearl_white',
    exhaust: 'stock',
    popsBangs: false,
    stage2: false,
    rimFinish: 'silver',
    wheelStyle: 'split5',
    fitment: 'stock',
    suspension: 'stock',
    groundEffects: false,
    spoiler: 'none',
    windowTint: 'clear',
    underglow: 'off',
  };
}

export function getUpgradePrice(vehicle, basePrice) {
  if (!basePrice) return 0;
  const raw = basePrice * (vehicle?.upgradeScale || 1.0);
  if (raw < 2000) return Math.round(raw / 50) * 50;
  return Math.round(raw / 250) * 250;
}

export function computeVehicleStats(vehicleId, custom = {}) {
  const v = VEHICLE_MAP[vehicleId] || VEHICLES[0];
  const parts = getPartsForVehicle(v);
  const c = { ...getDefaultCustomization(v.id), ...custom };

  const exhaust = parts.exhausts.find((e) => e.id === c.exhaust) || parts.exhausts[0];
  const susp = parts.suspensions.find((s) => s.id === c.suspension) || parts.suspensions[0];
  const fit = parts.fitments.find((f) => f.id === c.fitment) || parts.fitments[0];
  const popsTune = parts.tunes[0];
  const stage2Tune = parts.tunes[1];

  const hp = v.hp
    + exhaust.hpBonus
    + (c.popsBangs ? popsTune.hpBonus : 0)
    + (c.stage2 ? stage2Tune.hpBonus : 0);

  const topSpeed = Math.round(
    v.topSpeed
    + exhaust.speedBonus
    + (c.popsBangs ? popsTune.speedBonus : 0)
    + (c.stage2 ? stage2Tune.speedBonus : 0)
  );

  const grip = Math.min(100, Math.round(v.grip * (1 + susp.gripPct / 100) + (c.groundEffects ? 2 : 0)));
  const accel = v.accel
    + exhaust.hpBonus * 0.03
    + (c.stage2 ? (stage2Tune.accelBonus || 1.8) : 0);

  const tuneLabel = c.stage2
    ? (c.popsBangs ? 'Stage 2 + Pops' : 'Stage 2')
    : (c.popsBangs ? 'Pops & Bangs' : (c.exhaust !== 'stock' ? 'Exhaust' : 'Stock'));

  return {
    id: v.id,
    name: v.name,
    isBike: v.isBike,
    engine: v.engine,
    engineType: v.engineType,
    gears: v.gears,
    hp,
    topSpeed,
    grip,
    accel,
    redlineRpm: v.redlineRpm,
    rideHeightDrop: susp.drop || 0,
    camberDeg: fit.camber || 0,
    trackOut: fit.trackOut || 0,
    tuneLabel,
    dimensions: v.dimensions,
  };
}

export function formatSpeed(kmh, units = 'kmh') {
  if (units === 'mph') return Math.round(kmh * 0.621371);
  return Math.round(kmh);
}

export function speedUnitLabel(units = 'kmh') {
  return units === 'mph' ? 'MPH' : 'KM/H';
}

export function formatCash(amount) {
  return '$' + Math.floor(Math.max(0, amount)).toLocaleString('en-US');
}
