// Cutting Up Racer — Persistent Local Save, Garage Purchases & Weekly Leaderboard

import {
  VEHICLES,
  VEHICLE_MAP,
  PAINT_FINISHES,
  UNDERGLOW_OPTIONS,
  RIM_FINISHES,
  getPartsForVehicle,
  getDefaultCustomization,
  getUpgradePrice,
} from './vehicles.js';

export const STORAGE_KEY = 'pixel-arcade-cutting-up-v1';

export const DEFAULT_SETTINGS = {
  units: 'kmh',
  quality: 'high',
  fpsCap: 'auto',
  baseFov: 65,
  senseOfSpeed: 'arcade', // 'off' | 'subtle' | 'arcade' | 'intense'
  hoodHeightCm: 0,
  compactHud: false,
  reducedMotion: false,
  showFps: false,
  masterVol: 0.85,
  engineVol: 0.90,
  windVol: 0.75,
  fxVol: 0.80,
  muted: false,
  steerSensitivity: 1.0,
  steerLinearity: 1.25,
};

const SEEDED_LEADERBOARD = [
  { driver: 'WanganGhost', map: 'city', car: 'Track RS', score: 612400, topSpeed: 368, cuts: 88, weather: 'rain', traffic: 'twoway', isPlayer: false },
  { driver: 'ShutoKai', map: 'city', car: 'Supercar', score: 428900, topSpeed: 364, cuts: 64, weather: 'rain', traffic: 'oneway', isPlayer: false },
  { driver: 'ApexRotary', map: 'canyon', car: 'Rotary', score: 356200, topSpeed: 342, cuts: 53, weather: 'clear', traffic: 'twoway', isPlayer: false },
  { driver: 'C1_Midnight', map: 'city', car: 'JDM', score: 274500, topSpeed: 334, cuts: 49, weather: 'clear', traffic: 'oneway', isPlayer: false },
  { driver: 'DesertV8', map: 'canyon', car: 'American Muscle', score: 218400, topSpeed: 312, cuts: 38, weather: 'clear', traffic: 'twoway', isPlayer: false },
  { driver: 'AlpineSplit', map: 'alpine', car: 'Superbike', score: 312700, topSpeed: 339, cuts: 61, weather: 'clear', traffic: 'oneway', isPlayer: false },
  { driver: 'SnowDrift99', map: 'alpine', car: 'Euro Sedan', score: 192300, topSpeed: 316, cuts: 34, weather: 'rain', traffic: 'oneway', isPlayer: false },
  { driver: 'TurboHatch', map: 'city', car: 'Hot Hatch', score: 124800, topSpeed: 268, cuts: 27, weather: 'clear', traffic: 'oneway', isPlayer: false },
  { driver: 'RedRockRun', map: 'canyon', car: 'Aussie Muscle', score: 164900, topSpeed: 322, cuts: 29, weather: 'clear', traffic: 'oneway', isPlayer: false },
  { driver: 'PinePasser', map: 'alpine', car: 'Classic', score: 108400, topSpeed: 281, cuts: 22, weather: 'clear', traffic: 'twoway', isPlayer: false },
];

export function createInitialProfile() {
  return {
    cash: 25000,
    highScore: 0,
    topSpeed: 0,
    totalDistanceKm: 0,
    totalCleanCuts: 0,
    runsCompleted: 0,
    driverName: 'racer',
    activeVehicleId: 'hot_hatch',
    ownedVehicles: ['hot_hatch'],
    ownedUpgrades: {
      hot_hatch: [
        'paint:pearl_white',
        'paint:crimson_red',
        'exhaust:stock',
        'rimFinish:silver',
        'wheelStyle:split5',
        'fitment:stock',
        'suspension:stock',
        'spoiler:none',
        'windowTint:clear',
        'underglow:off',
      ],
    },
    sharedWheels: ['split5'],
    customizations: {
      hot_hatch: getDefaultCustomization('hot_hatch'),
    },
    runConfig: {
      map: 'city',
      traffic: 'oneway',
      weather: 'clear',
    },
    settings: { ...DEFAULT_SETTINGS },
    playerRecords: [],
  };
}

function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Storage disabled in private browsing or headless tests
  }
  return null;
}

export function loadProfile() {
  const base = createInitialProfile();
  const storage = getStorage();
  if (!storage) return base;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    const merged = {
      ...base,
      ...parsed,
      runConfig: { ...base.runConfig, ...(parsed.runConfig || {}) },
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      ownedVehicles: Array.isArray(parsed.ownedVehicles) && parsed.ownedVehicles.length
        ? [...new Set(['hot_hatch', ...parsed.ownedVehicles.filter((id) => VEHICLE_MAP[id])])]
        : ['hot_hatch'],
      ownedUpgrades: { ...base.ownedUpgrades, ...(parsed.ownedUpgrades || {}) },
      sharedWheels: Array.isArray(parsed.sharedWheels) ? [...new Set(['split5', ...parsed.sharedWheels])] : ['split5'],
      customizations: { ...base.customizations, ...(parsed.customizations || {}) },
      playerRecords: Array.isArray(parsed.playerRecords) ? parsed.playerRecords.slice(0, 30) : [],
    };
    if (!VEHICLE_MAP[merged.activeVehicleId] || !merged.ownedVehicles.includes(merged.activeVehicleId)) {
      merged.activeVehicleId = 'hot_hatch';
    }
    return merged;
  } catch {
    return base;
  }
}

export function saveProfile(profile) {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function getVehicleCustom(profile, vehicleId) {
  const base = getDefaultCustomization(vehicleId);
  return { ...base, ...(profile.customizations?.[vehicleId] || {}) };
}

export function isVehicleOwned(profile, vehicleId) {
  return profile.ownedVehicles.includes(vehicleId);
}

export function isVehicleUnlockedByScore(profile, vehicleId) {
  const v = VEHICLE_MAP[vehicleId];
  if (!v || !v.scoreUnlock) return true;
  return profile.highScore >= v.scoreUnlock;
}

export function buyVehicle(profile, vehicleId) {
  const v = VEHICLE_MAP[vehicleId];
  if (!v) return { ok: false, reason: 'Unknown vehicle' };
  if (isVehicleOwned(profile, vehicleId)) return { ok: true, alreadyOwned: true };
  if (v.scoreUnlock > 0) {
    if (profile.highScore < v.scoreUnlock) {
      return { ok: false, reason: `Score ${v.scoreUnlock.toLocaleString('en-US')} required` };
    }
    profile.ownedVehicles.push(vehicleId);
    profile.customizations[vehicleId] = getDefaultCustomization(vehicleId);
    profile.activeVehicleId = vehicleId;
    saveProfile(profile);
    return { ok: true };
  }
  if (profile.cash < v.price) {
    return { ok: false, reason: 'Not enough cash' };
  }
  profile.cash -= v.price;
  profile.ownedVehicles.push(vehicleId);
  profile.customizations[vehicleId] = getDefaultCustomization(vehicleId);
  profile.activeVehicleId = vehicleId;
  saveProfile(profile);
  return { ok: true };
}

export function getPartCost(vehicleId, category, itemId) {
  const v = VEHICLE_MAP[vehicleId] || VEHICLES[0];
  const parts = getPartsForVehicle(v);

  if (category === 'paint') {
    const item = PAINT_FINISHES.find((p) => p.id === itemId);
    return item ? getUpgradePrice(v, item.price) : 0;
  }
  if (category === 'underglow') {
    const item = UNDERGLOW_OPTIONS.find((u) => u.id === itemId);
    return item ? getUpgradePrice(v, item.price) : 0;
  }
  if (category === 'rimFinish') {
    const item = RIM_FINISHES.find((r) => r.id === itemId);
    return item ? getUpgradePrice(v, item.price) : 0;
  }
  if (category === 'wheelStyle') {
    const item = parts.wheelStyles.find((w) => w.id === itemId);
    return item ? item.price : 0; // Shared across cars
  }
  if (category === 'exhaust') {
    const item = parts.exhausts.find((e) => e.id === itemId);
    return item ? getUpgradePrice(v, item.price) : 0;
  }
  if (category === 'fitment') {
    const item = parts.fitments.find((f) => f.id === itemId);
    return item ? getUpgradePrice(v, item.price) : 0;
  }
  if (category === 'suspension') {
    const item = parts.suspensions.find((s) => s.id === itemId);
    return item ? getUpgradePrice(v, item.price) : 0;
  }
  if (category === 'spoiler') {
    const item = parts.spoilers.find((s) => s.id === itemId);
    return item ? getUpgradePrice(v, item.price) : 0;
  }
  if (category === 'windowTint') {
    const item = parts.windowTints.find((w) => w.id === itemId);
    return item ? getUpgradePrice(v, item.price) : 0;
  }
  if (category === 'popsBangs') {
    return getUpgradePrice(v, parts.tunes[0].price);
  }
  if (category === 'stage2') {
    return getUpgradePrice(v, parts.tunes[1].price);
  }
  if (category === 'groundEffects') {
    return getUpgradePrice(v, parts.groundEffectsPrice);
  }
  return 0;
}

export function isPartOwned(profile, vehicleId, category, itemId) {
  const cost = getPartCost(vehicleId, category, itemId);
  if (cost === 0 && category !== 'popsBangs' && category !== 'stage2' && category !== 'groundEffects') {
    return true;
  }
  if (category === 'wheelStyle') {
    return profile.sharedWheels.includes(itemId);
  }
  const key = `${category}:${itemId}`;
  const list = profile.ownedUpgrades?.[vehicleId] || [];
  return list.includes(key);
}

export function buyOrEquipPart(profile, vehicleId, category, itemId) {
  if (!isVehicleOwned(profile, vehicleId)) {
    return { ok: false, reason: 'Buy this vehicle first' };
  }
  const owned = isPartOwned(profile, vehicleId, category, itemId);
  const cost = owned ? 0 : getPartCost(vehicleId, category, itemId);

  if (!owned && profile.cash < cost) {
    return { ok: false, reason: 'Not enough cash' };
  }

  if (!owned) {
    profile.cash -= cost;
    if (category === 'wheelStyle') {
      if (!profile.sharedWheels.includes(itemId)) profile.sharedWheels.push(itemId);
    } else {
      profile.ownedUpgrades[vehicleId] ||= [];
      profile.ownedUpgrades[vehicleId].push(`${category}:${itemId}`);
    }
  }

  const custom = getVehicleCustom(profile, vehicleId);
  if (category === 'popsBangs' || category === 'stage2' || category === 'groundEffects') {
    // Allow toggling once owned, or always enable on purchase
    custom[category] = owned ? !custom[category] : true;
  } else {
    custom[category] = itemId;
  }
  profile.customizations[vehicleId] = custom;
  saveProfile(profile);
  return { ok: true, purchased: !owned, cost };
}

export function recordRunResult(profile, summary) {
  const prevBest = profile.highScore || 0;
  const isNewBest = summary.score > prevBest && summary.score > 0;

  profile.cash += summary.cashEarned;
  profile.highScore = Math.max(prevBest, summary.score);
  profile.topSpeed = Math.max(profile.topSpeed || 0, Math.round(summary.topSpeedKmh));
  profile.totalDistanceKm = Number(((profile.totalDistanceKm || 0) + summary.distanceKm).toFixed(2));
  profile.totalCleanCuts = (profile.totalCleanCuts || 0) + summary.cleanCuts;
  profile.runsCompleted = (profile.runsCompleted || 0) + 1;

  // Auto-unlock Track RS upon hitting 1,000,000 score!
  let newlyUnlockedTrackRS = false;
  if (profile.highScore >= 1000000 && !profile.ownedVehicles.includes('track_rs')) {
    profile.ownedVehicles.push('track_rs');
    profile.customizations.track_rs = getDefaultCustomization('track_rs');
    newlyUnlockedTrackRS = true;
  }

  if (summary.score > 0) {
    const car = VEHICLE_MAP[summary.vehicleId]?.name || 'Hot Hatch';
    profile.playerRecords.push({
      driver: profile.driverName || 'racer',
      map: summary.map,
      car,
      score: summary.score,
      topSpeed: Math.round(summary.topSpeedKmh),
      cuts: summary.cleanCuts,
      weather: summary.weather,
      traffic: summary.traffic,
      isPlayer: true,
      timestamp: Date.now(),
    });
    profile.playerRecords.sort((a, b) => b.score - a.score);
    profile.playerRecords = profile.playerRecords.slice(0, 20);
  }

  saveProfile(profile);
  return { isNewBest, newlyUnlockedTrackRS };
}

export function getLeaderboard(profile, mapFilter = 'all') {
  const combined = [...SEEDED_LEADERBOARD, ...(profile.playerRecords || [])];
  const filtered = mapFilter === 'all'
    ? combined
    : combined.filter((entry) => entry.map === mapFilter);
  filtered.sort((a, b) => b.score - a.score);
  return filtered.slice(0, 15);
}
