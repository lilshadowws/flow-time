import { nextQuote } from './quotes.js';
import { getSettings, updateSettings } from './settings.js';
import { getSessionStart, startSession, endSession, runTimer } from './timer.js';
import { applyReminders, sendTest, permission, isSupported } from './reminders.js';

const $ = (id) => document.getElementById(id);
const el = {
  body: document.body, home: $('home'), settings: $('settings'),
  lockBtn: $('lock-btn'), lockLabel: $('lock-label'),
  quote: $('quote'), quoteText: $('quote-text'), quoteSource: $('quote-source'),
  settingsBtn: $('settings-btn'), backBtn: $('back-btn'),
  quotesToggle: $('quotes-toggle'), remToggle: $('reminders-toggle'), remTime: $('reminder-time'),
  testBtn: $('test-btn'), testResult: $('test-result'),
  remStatus: $('reminder-status'), remHelp: $('reminder-help'),
  confirm: $('confirm'), yes: $('confirm-yes'), no: $('confirm-no'),
};

let stopTimer = null;

/* ---------- quote ---------- */
function renderQuote() {
  const { quotesEnabled } = getSettings();
  el.quote.hidden = !quotesEnabled;
  if (!quotesEnabled) return;
  const q = nextQuote();
  el.quoteText.textContent = q.type === 'verified' ? `“${q.text}”` : q.text;
  el.quoteSource.textContent = '';
  if (q.type === 'verified') {
    el.quoteSource.append(`— ${q.author}, ${q.source}`);
  } else {
    el.quoteSource.append('— FLOW-TIME');
    const tag = document.createElement('span');
    tag.className = 'quote__tag'; tag.textContent = 'ORIGINAL';
    el.quoteSource.append(tag);
  }
}

/* ---------- focus mode ---------- */
function enterFocus(startedAt) {
  el.body.dataset.mode = 'focus';
  el.lockBtn.setAttribute('aria-label', 'Focus timer running. Activate to end the session.');
  stopTimer?.();
  stopTimer = runTimer(startedAt, (t) => {
    el.lockLabel.textContent = t;
    document.title = `${t} · FLOW-TIME`;
  });
}

function exitFocus() {
  stopTimer?.(); stopTimer = null;
  endSession();
  el.body.dataset.mode = 'idle';
  el.lockLabel.textContent = 'LOCK IN';
  el.lockBtn.removeAttribute('aria-label');
  document.title = 'FLOW-TIME';
  renderQuote();
  el.lockBtn.focus();
}

el.lockBtn.addEventListener('click', () => {
  if (el.body.dataset.mode === 'focus') {
    if (!el.confirm.open) el.confirm.showModal();
  } else {
    enterFocus(startSession());
  }
});

el.yes.addEventListener('click', () => { el.confirm.close('yes'); exitFocus(); });
el.no.addEventListener('click', () => { el.confirm.close('no'); el.lockBtn.focus(); });
// Esc / backdrop click behave like NO.
el.confirm.addEventListener('cancel', (e) => { e.preventDefault(); el.confirm.close('no'); el.lockBtn.focus(); });
el.confirm.addEventListener('click', (e) => { if (e.target === el.confirm) el.confirm.close('no'); });

/* ---------- views ---------- */
function showView(view) {
  const toSettings = view === 'settings';
  el.home.hidden = toSettings;
  el.settings.hidden = !toSettings;
  el.body.dataset.view = view;
  window.scrollTo(0, 0);
  (toSettings ? el.backBtn : el.settingsBtn).focus();
  if (toSettings) renderSettings();
}
el.settingsBtn.addEventListener('click', () => showView('settings'));
el.backBtn.addEventListener('click', () => showView('home'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && el.body.dataset.view === 'settings') showView('home');
});

/* ---------- settings ---------- */
function setStateLabel(input) {
  const label = document.querySelector(`.switch__state[data-for="${input.id}"]`);
  if (label) label.textContent = input.checked ? 'ON' : 'OFF';
}

function setStatus(text, state, help = '') {
  el.remStatus.textContent = text; el.remStatus.dataset.state = state; el.remHelp.textContent = help;
}

function describe(result) {
  const s = getSettings();
  const time = s.reminderTime;
  if (result && !result.ok) {
    if (result.reason === 'unsupported') return setStatus('NOT SUPPORTED', 'warn', 'This browser does not support notifications and service workers, so reminders are unavailable.');
    if (result.reason === 'denied') return setStatus('PERMISSION DENIED', 'warn', 'Notifications are blocked for this site. Allow them in your browser’s site settings, then switch reminders on again.');
    return setStatus('PERMISSION NEEDED', 'warn', 'Notification permission was not granted. Switch reminders on again and choose Allow when asked.');
  }
  if (!s.remindersEnabled) {
    if (!isSupported()) return setStatus('NOTIFICATIONS UNSUPPORTED', 'warn', 'This browser does not support notifications and service workers. Reminders are unavailable.');
    if (permission() === 'denied') return setStatus('REMINDERS OFF — BLOCKED', 'warn', 'Notifications are blocked for this site. Allow them in your browser’s site settings, then switch reminders on.');
    return setStatus('REMINDERS OFF', 'off', permission() === 'default' ? 'Turning this on will ask your browser for permission to send notifications.' : '');
  }
  if (result?.mode === 'push') return setStatus(`ON — DAILY AT ${time}`, 'on', 'Delivered by push, even when FLOW-TIME is closed.');
  if (result?.mode === 'local' && result.reason === 'error') return setStatus(`ON — DAILY AT ${time}`, 'on', 'Push registration failed in this browser, so this reminder only fires while FLOW-TIME is open in a browser tab.');
  if (result?.mode === 'local') return setStatus(`ON — DAILY AT ${time}`, 'on', 'No push server is connected, so this reminder only fires while FLOW-TIME is open in a browser tab.');
  setStatus(`ON — DAILY AT ${time}`, 'on');
}

function renderSettings() {
  const s = getSettings();
  el.quotesToggle.checked = s.quotesEnabled; setStateLabel(el.quotesToggle);
  el.remToggle.checked = s.remindersEnabled; setStateLabel(el.remToggle);
  el.remTime.value = s.reminderTime;
  el.remTime.disabled = !s.remindersEnabled;
  describe(lastResult);
}

let lastResult = null;
async function syncReminders(opts) {
  el.remToggle.disabled = true;
  try {
    lastResult = await applyReminders(opts);
    if (!lastResult.ok && getSettings().remindersEnabled) updateSettings({ remindersEnabled: false });
  } finally { el.remToggle.disabled = false; }
  renderSettings();
}

el.quotesToggle.addEventListener('change', () => {
  updateSettings({ quotesEnabled: el.quotesToggle.checked });
  setStateLabel(el.quotesToggle);
  renderQuote(); // visibility takes effect immediately
});

el.remToggle.addEventListener('change', () => {
  updateSettings({ remindersEnabled: el.remToggle.checked });
  syncReminders({ requestPermission: true });
});

el.remTime.addEventListener('change', () => {
  if (!el.remTime.validity.valid || !el.remTime.value) { el.remTime.value = getSettings().reminderTime; return; }
  updateSettings({ reminderTime: el.remTime.value });
  if (getSettings().remindersEnabled) syncReminders();
});

const TEST_MESSAGES = {
  unsupported: 'This browser does not support notifications.',
  denied: 'Blocked: allow notifications for this site in your browser settings (lock icon by the address bar).',
  default: 'Permission was not granted. Click again and choose Allow.',
  'push-failed': 'The push server could not deliver it. Check that it is running with VAPID keys, then switch reminders off and on.',
  'show-failed': 'The browser refused to show the notification. Check Windows/macOS notification settings and Focus Assist / Do Not Disturb.',
};
el.testBtn.addEventListener('click', async () => {
  el.testBtn.disabled = true; el.testResult.textContent = 'Sending…';
  try {
    const r = await sendTest();
    el.testResult.textContent = r.ok
      ? (r.via === 'push' ? 'Sent through the push server. If nothing appears, check your OS notification / Focus Assist settings.' : 'Shown locally. If nothing appears, check your OS notification / Focus Assist settings.')
      : TEST_MESSAGES[r.reason] || 'Could not send the test notification.';
  } catch { el.testResult.textContent = 'Could not send the test notification.'; }
  finally { el.testBtn.disabled = false; renderSettings(); }
});

/* ---------- boot ---------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker failed', e));
}

renderQuote();
const active = getSessionStart();
if (active) enterFocus(active);
if (getSettings().remindersEnabled) syncReminders();
else describe(null);
