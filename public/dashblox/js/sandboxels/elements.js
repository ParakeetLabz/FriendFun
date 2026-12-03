// PixelLab (Sandboxels-style) element definitions, categories, and presets.

export const CATEGORIES = [
  { id: 'land', label: '⛰️ Land' },
  { id: 'liquids', label: '💧 Liquids' },
  { id: 'life', label: '🌱 Life' },
  { id: 'gases', label: '💨 Gases' },
  { id: 'energy', label: '⚡ Energy' },
  { id: 'tools', label: '🛠️ Tools' },
];

export const STATE_EMPTY = 0;
export const STATE_POWDER = 1;
export const STATE_LIQUID = 2;
export const STATE_SOLID = 3;
export const STATE_GAS = 4;
export const STATE_ENERGY = 5;

export const ELEMENTS = [
  { id: 0, key: 'empty', name: 'Empty', cat: 'tools', state: STATE_EMPTY, color: [5, 8, 20], temp: 20, density: 0, desc: 'Empty space' },
  { id: 1, key: 'sand', name: 'Sand', cat: 'land', state: STATE_POWDER, color: [236, 204, 104], temp: 20, density: 1.6, desc: 'Falls and piles. Melts into Glass at 1650°C.' },
  { id: 2, key: 'water', name: 'Water', cat: 'liquids', state: STATE_LIQUID, color: [42, 138, 245], temp: 20, density: 1.0, desc: 'Flows freely. Freezes at 0°C, boils into Steam at 100°C.' },
  { id: 3, key: 'stone', name: 'Stone', cat: 'land', state: STATE_SOLID, color: [120, 128, 140], temp: 20, density: 2.5, desc: 'Solid rock. Melts into Lava at 1100°C.' },
  { id: 4, key: 'wood', name: 'Wood', cat: 'life', state: STATE_SOLID, color: [139, 90, 43], temp: 20, density: 0.8, flammable: 0.08, desc: 'Burns into Fire and Ash.' },
  { id: 5, key: 'fire', name: 'Fire', cat: 'gases', state: STATE_GAS, color: [255, 112, 24], temp: 650, density: -0.5, life: 28, desc: 'Rises, heats surroundings, and ignites flammables.' },
  { id: 6, key: 'smoke', name: 'Smoke', cat: 'gases', state: STATE_GAS, color: [88, 95, 108], temp: 70, density: -0.3, life: 95, desc: 'Rises from fire and dissipates.' },
  { id: 7, key: 'steam', name: 'Steam', cat: 'gases', state: STATE_GAS, color: [204, 226, 246], temp: 120, density: -0.4, life: 160, desc: 'Rises and condenses back into Water when cooled below 95°C.' },
  { id: 8, key: 'lava', name: 'Lava', cat: 'liquids', state: STATE_LIQUID, color: [255, 78, 15], temp: 1250, density: 2.4, desc: 'Superheated molten rock. Turns to Stone when cooled.' },
  { id: 9, key: 'oil', name: 'Oil', cat: 'liquids', state: STATE_LIQUID, color: [84, 56, 34], temp: 20, density: 0.75, flammable: 0.25, desc: 'Floats on Water and burns intensely.' },
  { id: 10, key: 'acid', name: 'Acid', cat: 'liquids', state: STATE_LIQUID, color: [132, 245, 39], temp: 25, density: 1.1, desc: 'Corrodes Stone, Metal, Wood, and Plants. Glass resists it!' },
  { id: 11, key: 'plant', name: 'Plant', cat: 'life', state: STATE_SOLID, color: [46, 184, 82], temp: 20, density: 0.9, flammable: 0.14, desc: 'Grows upward when touching Water.' },
  { id: 12, key: 'seed', name: 'Seed', cat: 'life', state: STATE_POWDER, color: [176, 214, 72], temp: 20, density: 1.1, flammable: 0.12, desc: 'Sprouts into Plants when watered.' },
  { id: 13, key: 'dirt', name: 'Dirt', cat: 'land', state: STATE_POWDER, color: [122, 82, 48], temp: 20, density: 1.5, desc: 'Turns into Mud when mixed with Water.' },
  { id: 14, key: 'mud', name: 'Mud', cat: 'land', state: STATE_POWDER, color: [82, 54, 34], temp: 20, density: 1.7, desc: 'Wet soil. Helps Seeds sprout faster.' },
  { id: 15, key: 'ice', name: 'Ice', cat: 'land', state: STATE_SOLID, color: [168, 226, 255], temp: -15, density: 0.92, desc: 'Melts into Water above 0°C.' },
  { id: 16, key: 'snow', name: 'Snow', cat: 'land', state: STATE_POWDER, color: [240, 248, 255], temp: -10, density: 0.5, desc: 'Light frozen powder. Melts above 0°C.' },
  { id: 17, key: 'glass', name: 'Glass', cat: 'land', state: STATE_SOLID, color: [185, 238, 252], temp: 20, density: 2.2, desc: 'Created by superheating Sand. Immune to Acid.' },
  { id: 18, key: 'metal', name: 'Metal', cat: 'land', state: STATE_SOLID, color: [164, 174, 188], temp: 20, density: 4.0, conductive: true, desc: 'Strong conductor of Sparks and heat.' },
  { id: 19, key: 'salt', name: 'Salt', cat: 'land', state: STATE_POWDER, color: [244, 244, 248], temp: 20, density: 1.4, desc: 'Dissolves in Water to create Saltwater.' },
  { id: 20, key: 'saltwater', name: 'Saltwater', cat: 'liquids', state: STATE_LIQUID, color: [58, 166, 232], temp: 20, density: 1.12, conductive: true, desc: 'Salty water. Conducts electricity and freezes at -12°C.' },
  { id: 21, key: 'gunpowder', name: 'Gunpowder', cat: 'land', state: STATE_POWDER, color: [72, 72, 82], temp: 20, density: 1.35, flammable: 0.9, explosive: 4, desc: 'Explodes violently when ignited!' },
  { id: 22, key: 'tnt', name: 'TNT', cat: 'land', state: STATE_SOLID, color: [220, 48, 48], temp: 20, density: 2.0, flammable: 0.8, explosive: 8, desc: 'High-yield explosive block.' },
  { id: 23, key: 'ash', name: 'Ash', cat: 'land', state: STATE_POWDER, color: [130, 130, 138], temp: 35, density: 0.6, desc: 'Light residue left behind by burning Wood.' },
  { id: 24, key: 'hydrogen', name: 'Hydrogen', cat: 'gases', state: STATE_GAS, color: [198, 138, 255], temp: 20, density: -0.9, flammable: 0.95, explosive: 5, life: 260, desc: 'Ultra-light gas that explodes on contact with Fire or Spark.' },
  { id: 25, key: 'ln2', name: 'Liquid N2', cat: 'liquids', state: STATE_LIQUID, color: [120, 215, 255], temp: -196, density: 0.85, desc: 'Cryogenic liquid (-196°C). Freezes Water and cools Lava.' },
  { id: 26, key: 'wire', name: 'Wire', cat: 'energy', state: STATE_SOLID, color: [204, 128, 52], temp: 20, density: 3.5, conductive: true, desc: 'Copper wire. Carries Sparks across long distances.' },
  { id: 27, key: 'spark', name: 'Spark', cat: 'energy', state: STATE_ENERGY, color: [255, 240, 86], temp: 320, density: 0, life: 10, desc: 'Electric arc. Travels through Wire, Metal, and Saltwater.' },
  { id: 28, key: 'plasma', name: 'Plasma', cat: 'energy', state: STATE_GAS, color: [236, 72, 255], temp: 2400, density: -0.8, life: 22, desc: 'Extreme ionized energy (+2400°C). Melts almost anything.' },
  { id: 29, key: 'cloner', name: 'Cloner', cat: 'energy', state: STATE_SOLID, color: [245, 208, 25], temp: 20, density: 5.0, desc: 'Copies the first element that touches it.' },
  { id: 30, key: 'wall', name: 'Wall', cat: 'land', state: STATE_SOLID, color: [62, 68, 84], temp: 20, density: 9.9, desc: 'Indestructible barrier.' },
  { id: 31, key: 'ant', name: 'Ant', cat: 'life', state: STATE_POWDER, color: [239, 68, 68], temp: 20, density: 1.2, flammable: 0.3, desc: 'Living pixel critter! Wanders around and nibbles Plants.' },
];

export const TOOLS = [
  { key: 'heat', name: 'Heat', icon: '🔥', color: [255, 92, 34], desc: 'Heats cells (+120°C)' },
  { key: 'cool', name: 'Cool', icon: '❄️', color: [56, 189, 248], desc: 'Cools cells (-120°C)' },
  { key: 'smash', name: 'Smash', icon: '💥', color: [250, 204, 21], desc: 'Triggers an instant shockwave blast' },
  { key: 'erase', name: 'Erase', icon: '🧹', color: [148, 163, 184], desc: 'Clears cells back to empty space' },
];

export const EL_BY_KEY = Object.fromEntries(ELEMENTS.map((e) => [e.key, e]));
export const EL_BY_ID = Object.fromEntries(ELEMENTS.map((e) => [e.id, e]));
