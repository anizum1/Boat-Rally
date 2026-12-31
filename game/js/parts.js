// Garage data: hulls, upgrade parts, cosmetic mods and prices. Edit freely.
// Base stats are 0-100. Upgrades add `add` per level on top of the hull.
export const HULLS = [
  { id: 'skiff', name: 'Second Wind', kind: 'Runabout', price: 0, text: 'Grandma Odile’s old cedar runabout. Forgiving, honest, a little tired.', stats: { speed: 38, accel: 42, grip: 50, tough: 44, nitro: 38 } },
  { id: 'viper', name: 'Marlin V', kind: 'Deep-V racer', price: 5200, text: 'Sharp bow that cuts chop. The all-rounder most crews start winning with.', stats: { speed: 50, accel: 50, grip: 56, tough: 52, nitro: 46 } },
  { id: 'cat', name: 'Twin Manta', kind: 'Catamaran', price: 11500, text: 'Two hulls, huge grip. Holds a line through corners others skid out of.', stats: { speed: 56, accel: 56, grip: 72, tough: 58, nitro: 50 } },
  { id: 'hydro', name: 'Thunderhead', kind: 'Hydroplane', price: 21000, text: 'Rides on sponsons and air. The fastest thing on water, if you can aim it.', stats: { speed: 72, accel: 64, grip: 54, tough: 46, nitro: 64 } },
];
export const PARTS = [
  { id: 'engine', name: 'Engine', stat: 'speed', text: 'More top speed.', add: { speed: 7, accel: 1 }, levels: ['Stock outboard', 'Tuned 150', 'Twin-cam 220', 'Supercharged V6', 'Race V8', 'Meridian turbine'], prices: [900, 1700, 2900, 4600, 7000] },
  { id: 'prop', name: 'Propeller', stat: 'accel', text: 'Harder launch and pull out of corners.', add: { accel: 8 }, levels: ['Aluminum 3-blade', 'Steel 3-blade', 'Cupped 4-blade', 'Cleaver', 'Titanium cleaver', 'Surface drive'], prices: [700, 1300, 2200, 3500, 5400] },
  { id: 'rudder', name: 'Steering', stat: 'grip', text: 'Quicker turn-in and less sideways slip.', add: { grip: 7 }, levels: ['Cable helm', 'Hydraulic helm', 'Race rudder', 'Twin rudders', 'Skid fin kit', 'Active fins'], prices: [650, 1200, 2000, 3200, 5000] },
  { id: 'hull', name: 'Hull plating', stat: 'tough', text: 'Keeps speed through waves, walls and contact.', add: { tough: 9, speed: 1 }, levels: ['Cedar', 'Fiberglass skin', 'Kevlar weave', 'Carbon tub', 'Carbon honeycomb', 'Foil-assist hull'], prices: [600, 1100, 1900, 3000, 4700] },
  { id: 'nitro', name: 'Nitro system', stat: 'nitro', text: 'Bigger tank and stronger boost.', add: { nitro: 9 }, levels: ['Single shot', 'Twin bottle', 'Direct port', 'Progressive kit', 'Cryo tank', 'Comet injector'], prices: [800, 1500, 2500, 3900, 6000] },
];
export const STATS = [['speed', 'Top speed'], ['accel', 'Acceleration'], ['grip', 'Grip'], ['tough', 'Toughness'], ['nitro', 'Nitro']];
export const PAINTS = [['Coral', '#ee3d12'], ['Lagoon', '#0a8f8f'], ['Deep sea', '#0d3b66'], ['Sunflower', '#f5b301'], ['Bone', '#f1eadb'], ['Pitch', '#16181b'], ['Plum', '#6d2466'], ['Moss', '#48702c'], ['Sky', '#3aa0e0'], ['Rose', '#e8839b'], ['Copper', '#b0602c'], ['Lime', '#b6d63a']];
export const DECALS = [['none', 'Plain', 0], ['stripe', 'Racing stripes', 400], ['split', 'Two-tone', 500], ['flame', 'Flames', 900], ['camo', 'Noise camo', 900], ['wave', 'Breakers', 1100], ['scale', 'Fish scale', 1300], ['check', 'Chequers', 1300]];
export const FINISHES = [['gloss', 'Gloss', 0], ['satin', 'Satin', 300], ['metal', 'Metallic', 900], ['pearl', 'Pearl shift', 1800]];
export const WINGS = [['none', 'No wing', 0], ['low', 'Low foil', 1200], ['race', 'Race wing', 2400], ['twin', 'Twin deck wing', 3800]]; // wings add grip: 2 / 4 / 6
export const LIGHTS = [['none', 'No underglow', null, 0], ['teal', 'Teal glow', '#19ffd0', 700], ['ember', 'Ember glow', '#ff5a1a', 700], ['violet', 'Violet glow', '#a04bff', 700], ['ice', 'Ice glow', '#58b8ff', 700]];
export const WING_GRIP = { none: 0, low: 2, race: 4, twin: 6 };

export const newBuild = (hull = 'skiff') => ({ hull, parts: { engine: 0, prop: 0, rudder: 0, hull: 0, nitro: 0 }, paint: '#0a8f8f', accent: '#f1eadb', decal: 'stripe', finish: 'gloss', wing: 'none', light: 'none', number: 7, gear: 0, trim: 0 });
// gear: -1 (short, quick launch) .. 1 (tall, top speed). trim: -1 (bow down, grip) .. 1 (bow up, speed)
export function statsOf(b) {
  const s = { ...HULLS.find((h) => h.id === b.hull).stats }; for (const p of PARTS) for (const k in p.add) s[k] += p.add[k] * (b.parts[p.id] || 0);
  s.grip += WING_GRIP[b.wing] || 0; s.speed += b.gear * 4 + b.trim * 3; s.accel -= b.gear * 6; s.grip -= b.trim * 5; return s;
}
