// Quotes. `verified` entries are published quotations (in translation, where
// noted) with their source. `original` entries are written for FLOW-TIME and
// are never attributed to a historical figure.
export const QUOTES = [
  // --- Samurai / Japanese ---
  { type: 'verified', text: 'The Way is in training.', author: 'Miyamoto Musashi', source: 'The Book of Five Rings (Earth Book), translation' },
  { type: 'verified', text: 'Do nothing which is of no use.', author: 'Miyamoto Musashi', source: 'Dokkōdō, translation' },
  { type: 'verified', text: 'Matters of great concern should be treated lightly. Matters of small concern should be treated seriously.', author: 'Yamamoto Tsunetomo', source: 'Hagakure, translation' },
  // --- Stoics ---
  { type: 'verified', text: 'Waste no more time arguing about what a good man should be. Be one.', author: 'Marcus Aurelius', source: 'Meditations 10.16, Hays translation' },
  { type: 'verified', text: 'The impediment to action advances action. What stands in the way becomes the way.', author: 'Marcus Aurelius', source: 'Meditations 5.20, Hays translation' },
  { type: 'verified', text: 'It is not that we have a short time to live, but that we waste a lot of it.', author: 'Seneca', source: 'On the Shortness of Life, translation' },
  { type: 'verified', text: 'We suffer more often in imagination than in reality.', author: 'Seneca', source: 'Letters to Lucilius 13, translation' },
  { type: 'verified', text: 'No man is free who is not master of himself.', author: 'Epictetus', source: 'Fragments, translation' },
  // --- Other historical figures ---
  { type: 'verified', text: 'A journey of a thousand miles begins with a single step.', author: 'Laozi', source: 'Tao Te Ching 64, translation' },
  { type: 'verified', text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.', author: 'Will Durant', source: 'The Story of Philosophy, summarizing Aristotle' },
  // --- Original FLOW-TIME messages ---
  { type: 'original', text: 'Silence the noise. Sharpen the mind. Begin.' },
  { type: 'original', text: 'Discipline is a quiet promise you keep to yourself.' },
  { type: 'original', text: 'One focused hour beats a day of scattered ones.' },
  { type: 'original', text: 'The blade is forged by repetition. So is the mind.' },
  { type: 'original', text: 'Distraction is a door. Close it. Stay in the room.' },
  { type: 'original', text: 'Show up. Lock in. Let the work speak.' },
  { type: 'original', text: 'Small sessions, kept daily, build an unbreakable will.' },
  { type: 'original', text: 'Motivation visits. Discipline lives here.' },
];

const SEEN_KEY = 'flowtime:quotes-seen';

function loadSeen() {
  try { return JSON.parse(sessionStorage.getItem(SEEN_KEY)) || []; } catch { return []; }
}

/** Random quote, avoiding repeats within the browser session until all are shown. */
export function nextQuote() {
  let seen = loadSeen().filter((i) => i >= 0 && i < QUOTES.length);
  if (seen.length >= QUOTES.length) seen = [];
  const pool = QUOTES.map((_, i) => i).filter((i) => !seen.includes(i));
  const pick = pool[Math.floor(Math.random() * pool.length)];
  seen.push(pick);
  try { sessionStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* private mode */ }
  return QUOTES[pick];
}
