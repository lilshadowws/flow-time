// Tiny JSON-file subscription store (swap for a database in multi-instance deployments).
import fs from 'node:fs';
import path from 'node:path';

export class Store {
  constructor(file) {
    this.file = file;
    this.subs = new Map(); // endpoint -> { subscription, time, timezone, lastSent }
    try {
      for (const s of JSON.parse(fs.readFileSync(file, 'utf8'))) this.subs.set(s.subscription.endpoint, s);
    } catch { /* first run */ }
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...this.subs.values()], null, 2));
    fs.renameSync(tmp, this.file);
  }
  upsert(subscription, time, timezone) {
    const prev = this.subs.get(subscription.endpoint);
    // changing the time re-arms today's reminder
    const lastSent = prev && prev.time === time && prev.timezone === timezone ? prev.lastSent : null;
    this.subs.set(subscription.endpoint, { subscription, time, timezone, lastSent });
    this.save();
  }
  remove(endpoint) { if (this.subs.delete(endpoint)) this.save(); }
  all() { return [...this.subs.values()]; }
}
