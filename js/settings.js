// Persistent user settings (localStorage), with change notification.
const KEY = 'flowtime:settings';
const DEFAULTS = Object.freeze({
  quotesEnabled: true,
  remindersEnabled: false,
  reminderTime: '09:00', // HH:MM, user's local time
});

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    const s = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.reminderTime)) s.reminderTime = DEFAULTS.reminderTime;
    s.quotesEnabled = !!s.quotesEnabled;
    s.remindersEnabled = !!s.remindersEnabled;
    return s;
  } catch { return { ...DEFAULTS }; }
}

export const getSettings = () => ({ ...state });

export function updateSettings(patch) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
  listeners.forEach((fn) => fn(getSettings()));
}

export function onSettingsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
