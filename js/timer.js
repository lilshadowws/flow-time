// Focus session. Elapsed time is derived from a persisted start timestamp, so
// it stays correct across background tabs, throttled timers and page reloads.
const KEY = 'flowtime:session';

export function getSessionStart() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return v && Number.isFinite(v.startedAt) && v.startedAt <= Date.now() + 60000 ? v.startedAt : null;
  } catch { return null; }
}

export function startSession() {
  const startedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify({ startedAt })); } catch { /* ignore */ }
  return startedAt;
}

export function endSession() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(total / 3600))}:${p(Math.floor((total % 3600) / 60))}:${p(total % 60)}`;
}

/** Ticks the callback with formatted elapsed time; returns a stop function. */
export function runTimer(startedAt, onTick) {
  const tick = () => onTick(formatElapsed(Date.now() - startedAt));
  tick();
  const id = setInterval(tick, 250);
  const onVisible = () => { if (!document.hidden) tick(); };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pageshow', onVisible);
  return () => {
    clearInterval(id);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pageshow', onVisible);
  };
}
