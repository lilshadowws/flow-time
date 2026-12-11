// `npm run setup` — creates .env with fresh VAPID keys (never overwrites an existing one).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import webpush from 'web-push';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (fs.existsSync(file)) {
  console.log('.env already exists; leaving it unchanged (delete it to regenerate keys, which invalidates existing subscriptions).');
} else {
  const k = webpush.generateVAPIDKeys();
  fs.writeFileSync(file, `VAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PRIVATE_KEY=${k.privateKey}\nVAPID_SUBJECT=mailto:flowtime@example.com\n`);
  console.log('Created .env with new VAPID keys. Now run: npm start');
}
