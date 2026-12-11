// Daily reminders.
//  * Preferred: Web Push via the optional FLOW-TIME server (works when the app is closed).
//  * Fallback (no server / push unsupported): a local scheduler that only fires while
//    FLOW-TIME is open in a tab. We never claim more than that.
import { getSettings } from './settings.js';

const MESSAGES = [
  'Time to lock in. Silence the noise.',
  'Your focus session is waiting. Begin.',
  'Discipline is a daily choice. Lock in.',
  'One focused session. That is all it takes.',
];
const LAST_KEY = 'flowtime:last-local-reminder';
let localTimer = null;

export const isSupported = () => 'Notification' in window && 'serviceWorker' in navigator;
export const pushSupported = () => isSupported() && 'PushManager' in window;
export const permission = () => (isSupported() ? Notification.permission : 'unsupported');
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

async function registration() {
  return navigator.serviceWorker.ready;
}

function urlBase64ToUint8Array(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function api(path, options) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

/** Subscribe (or update) on the push server. Returns 'push' or 'local'. */
async function syncPush(time) {
  if (!pushSupported()) return 'local';
  let key;
  try {
    const cfg = await api('api/vapid-public-key');
    key = cfg.publicKey;
    if (!key) return 'local';
  } catch { return 'local'; } // no backend deployed
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
  await api('api/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON(), time, timezone: timezone() }) });
  return 'push';
}

async function dropPush() {
  if (!pushSupported()) return;
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    try { await api('api/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }); } catch { /* server unreachable */ }
    await sub.unsubscribe();
  } catch { /* nothing to remove */ }
}

// ---- local fallback scheduler (page must be open) ----
function dayKey(d) { return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }

function checkLocal() {
  const { remindersEnabled, reminderTime } = getSettings();
  if (!remindersEnabled || Notification.permission !== 'granted') return;
  const now = new Date();
  const [h, m] = reminderTime.split(':').map(Number);
  const due = new Date(now); due.setHours(h, m, 0, 0);
  if (now >= due && localStorage.getItem(LAST_KEY) !== dayKey(now)) {
    // Only fire if we're within a few minutes of the time, not hours late.
    if (now - due < 5 * 60 * 1000) {
      registration().then((reg) => reg.showNotification('FLOW-TIME', {
        body: MESSAGES[Math.floor(Math.random() * MESSAGES.length)], icon: 'icons/icon-192.png', tag: 'flowtime-daily',
      })).catch(() => {});
    }
    localStorage.setItem(LAST_KEY, dayKey(now));
  }
}

function startLocal() { stopLocal(); checkLocal(); localTimer = setInterval(checkLocal, 15000); }
function stopLocal() { if (localTimer) clearInterval(localTimer); localTimer = null; }

/**
 * Send a test notification now. Uses the full server push path when a push subscription exists,
 * otherwise shows a local notification. Returns { ok, via: 'push'|'local', reason? }.
 */
export async function sendTest() {
  if (!isSupported()) return { ok: false, reason: 'unsupported' };
  let perm = Notification.permission;
  if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch { /* ignore */ } }
  if (perm !== 'granted') return { ok: false, reason: perm === 'denied' ? 'denied' : 'default' };
  const reg = await registration();
  if (pushSupported()) {
    const sub = await reg.pushManager.getSubscription().catch(() => null);
    if (sub) {
      try { await api('api/test', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }); return { ok: true, via: 'push' }; }
      catch { return { ok: false, reason: 'push-failed' }; }
    }
  }
  try {
    await reg.showNotification('FLOW-TIME', { body: 'Test notification. Lock in.', icon: 'icons/icon-192.png', tag: `flowtime-test-${Date.now()}`, renotify: true });
    return { ok: true, via: 'local' };
  } catch { return { ok: false, reason: 'show-failed' }; }
}

/**
 * Apply current settings. `requestPermission` should be true only from a user gesture.
 * Returns { ok, mode: 'push'|'local'|'off', reason?: 'unsupported'|'denied'|'default'|'error' }
 */
export async function applyReminders({ requestPermission = false } = {}) {
  const { remindersEnabled, reminderTime } = getSettings();
  if (!remindersEnabled) {
    stopLocal();
    await dropPush();
    return { ok: true, mode: 'off' };
  }
  if (!isSupported()) return { ok: false, mode: 'off', reason: 'unsupported' };
  let perm = Notification.permission;
  if (perm === 'default' && requestPermission) {
    try { perm = await Notification.requestPermission(); } catch { perm = 'default'; }
  }
  if (perm !== 'granted') { stopLocal(); return { ok: false, mode: 'off', reason: perm }; }
  try {
    const mode = await syncPush(reminderTime);
    if (mode === 'push') stopLocal(); else startLocal();
    return { ok: true, mode };
  } catch (err) {
    console.warn('Push subscription failed; using local reminders', err);
    startLocal();
    return { ok: true, mode: 'local', reason: 'error' };
  }
}
