// Every 30s, send a push to each subscriber whose local time has reached their reminder time today.
import webpush from 'web-push';

const MESSAGES = [
  'Time to lock in. Silence the noise.',
  'Your focus session is waiting. Begin.',
  'Discipline is a daily choice. Lock in.',
  'One focused session. That is all it takes.',
];
const GRACE_MINUTES = 10; // don't send stale reminders after downtime

/** Local { date: 'YYYY-MM-DD', minutes } in an IANA timezone. */
export function localNow(timezone, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export function isDue(sub, now = new Date()) {
  let local;
  try { local = localNow(sub.timezone, now); } catch { return null; }
  const [h, m] = sub.time.split(':').map(Number);
  const diff = local.minutes - (h * 60 + m);
  if (diff < 0 || diff > GRACE_MINUTES || sub.lastSent === local.date) return null;
  return local.date;
}

export function startScheduler(store, log = console) {
  const tick = async () => {
    for (const sub of store.all()) {
      const date = isDue(sub);
      if (!date) continue;
      try {
        await webpush.sendNotification(sub.subscription, JSON.stringify({
          title: 'FLOW-TIME', body: MESSAGES[Math.floor(Math.random() * MESSAGES.length)], url: './',
        }));
        sub.lastSent = date; store.save();
        log.log(`daily push sent (${sub.time} ${sub.timezone})`);
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) { store.remove(sub.subscription.endpoint); }
        else log.error('push failed', err.statusCode || err.message);
      }
    }
  };
  const id = setInterval(tick, 30_000);
  tick();
  return () => clearInterval(id);
}
