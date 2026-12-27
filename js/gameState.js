// Story flags, inventory, settings and save/load (localStorage).
import { DEFAULTS } from './config.js';

const SAVE_KEY = 'thelasttoy_ch1_save_v1';
const SET_KEY = 'thelasttoy_ch1_settings_v1';

function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

export const state = {
  flags: {},
  inventory: [],
  docs: [],
  checkpoint: null,   // {x,z,yaw,name}
  objective: 'enter',
};

export function resetState() {
  state.flags = {};
  state.inventory = [];
  state.docs = [];
  state.checkpoint = null;
  state.objective = 'enter';
}

export const flag = (k) => !!state.flags[k];
export const setFlag = (k, v = true) => { state.flags[k] = v; };
export const has = (item) => state.inventory.includes(item);
export const give = (item) => { if (!has(item)) state.inventory.push(item); };
export const take = (item) => { state.inventory = state.inventory.filter((i) => i !== item); };

export function saveGame() {
  safeSet(SAVE_KEY, JSON.stringify({
    flags: state.flags, inventory: state.inventory, docs: state.docs,
    checkpoint: state.checkpoint, objective: state.objective,
  }));
}

export function hasSave() {
  try { const s = JSON.parse(safeGet(SAVE_KEY) || 'null'); return !!(s && s.checkpoint); } catch (e) { return false; }
}

export function loadGame() {
  try {
    const s = JSON.parse(safeGet(SAVE_KEY) || 'null');
    if (!s || !s.checkpoint) return false;
    const c = s.checkpoint;
    if (typeof c.x !== 'number' || typeof c.z !== 'number' || !isFinite(c.x) || !isFinite(c.z)) return false;
    state.flags = (s.flags && typeof s.flags === 'object') ? s.flags : {}; state.inventory = Array.isArray(s.inventory) ? s.inventory : []; state.docs = Array.isArray(s.docs) ? s.docs : [];
    state.checkpoint = c; state.objective = s.objective || 'enter';
    // Saves from earlier builds: the old chapter ended at the freight elevator ('elevator' checkpoint at z -108) and marked the first security
    // door as passed with 'sec1_closed' only. Keep that progress, but continue in the lower corridors where the expanded chapter starts.
    if (state.flags.sec1_closed) state.flags.l1_reached = true;
    if (c.name === 'elevator' && c.z < -104) {
      state.checkpoint = { x: 0, z: -66, yaw: Math.PI, name: 'corridor' }; state.flags.l1_reached = true; state.objective = 'lower';
      delete state.flags.elev_ready; delete state.flags.ending;
    }
    return true;
  } catch (e) { return false; }
}

export function loadSettings() {
  try { return { ...DEFAULTS, ...(JSON.parse(safeGet(SET_KEY) || '{}')) }; } catch (e) { return { ...DEFAULTS }; }
}
export function saveSettings(s) { safeSet(SET_KEY, JSON.stringify(s)); }
