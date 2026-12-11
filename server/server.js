// FLOW-TIME server: serves the static app and provides the Web Push API + scheduler.
//   GET  /api/vapid-public-key
//   POST /api/subscribe    { subscription, time: "HH:MM", timezone: "Area/City" }
//   POST /api/unsubscribe  { endpoint }
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import webpush from 'web-push';
import { Store } from './store.js';
import { startScheduler } from './scheduler.js';
import { loadEnv } from './env.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadEnv(path.join(ROOT, '.env'));
const PORT = Number(process.env.PORT) || 3000;
const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
const pushEnabled = !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_SUBJECT);
const store = new Store(process.env.DATA_FILE || path.join(ROOT, 'server/data/subscriptions.json'));

if (pushEnabled) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  startScheduler(store);
} else {
  console.warn('VAPID_* env vars not set: push disabled. The app will fall back to in-page reminders. Run `npm run setup`, then restart.');
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const PUBLIC = /^\/(index\.html|sw\.js|manifest\.webmanifest|(css|js|fonts|icons)\/[\w.-]+)$/;

const testSent = new Map();
const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 10_000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

function validTimezone(tz) { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return typeof tz === 'string'; } catch { return false; } }

async function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/vapid-public-key') {
    return pushEnabled ? json(res, 200, { publicKey: VAPID_PUBLIC_KEY }) : json(res, 503, { error: 'push not configured' });
  }
  if (!pushEnabled) return json(res, 503, { error: 'push not configured' });
  if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' });
  let body;
  try { body = await readBody(req); } catch { return json(res, 400, { error: 'bad request' }); }
  if (pathname === '/api/subscribe') {
    const { subscription, time, timezone } = body;
    let host;
    try { host = new URL(subscription?.endpoint).protocol; } catch { host = null; }
    if (host !== 'https:' || !subscription.keys?.p256dh || !subscription.keys?.auth
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !validTimezone(timezone)) return json(res, 400, { error: 'invalid subscription' });
    store.upsert({ endpoint: subscription.endpoint, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } }, time, timezone);
    return json(res, 200, { ok: true });
  }
  if (pathname === '/api/test') {
    const rec = typeof body.endpoint === 'string' && store.subs.get(body.endpoint);
    if (!rec) return json(res, 404, { error: 'unknown subscription' });
    const last = testSent.get(body.endpoint) || 0;
    if (Date.now() - last < 3000) return json(res, 429, { error: 'slow down' });
    testSent.set(body.endpoint, Date.now());
    try {
      await webpush.sendNotification(rec.subscription, JSON.stringify({ title: 'FLOW-TIME', body: 'Test notification. Lock in.', url: './', tag: `flowtime-test-${Date.now()}` }));
      console.log('test push sent');
      return json(res, 200, { ok: true });
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) store.remove(body.endpoint);
      console.error('test push failed:', err.statusCode || err.message);
      return json(res, 502, { error: 'push failed', status: err.statusCode });
    }
  }
  if (pathname === '/api/unsubscribe') {
    if (typeof body.endpoint !== 'string') return json(res, 400, { error: 'invalid' });
    store.remove(body.endpoint);
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: 'not found' });
}

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname.startsWith('/api/')) return handleApi(req, res, pathname);
  const rel = pathname === '/' ? '/index.html' : pathname;
  if (!PUBLIC.test(rel)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(ROOT, rel), (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(rel)] || 'application/octet-stream',
      'Cache-Control': rel === '/sw.js' ? 'no-cache' : 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' });
    res.end(buf);
  });
}).listen(PORT, () => console.log(`FLOW-TIME on http://localhost:${PORT} (push ${pushEnabled ? 'enabled' : 'disabled'})`));
