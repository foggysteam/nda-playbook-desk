// Scores a run file against the hand-written expected positions (node evaluation/score.mjs evaluation/run1.txt).
import { readFileSync } from 'node:fs';
import { SAMPLE_REQUESTS } from '../src/backend/sample-requests.js';
import { SAMPLE_PLAYBOOK } from '../src/backend/playbook-data.js';

const CODE = { standard: 'S', fallback: 'F', 'walk-away': 'W', missing: 'M', unclear: 'U' };
const RISK = { S: 0, F: 1, M: 1, U: 1, W: 2 };
const ids = SAMPLE_PLAYBOOK.clauses.map((c) => c.id);
const escalateIds = new Set(SAMPLE_PLAYBOOK.clauses.filter((c) => c.escalate).map((c) => c.id));
const lines = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => /^NDADESK-\d+/.test(l));
const firstKey = Math.min(...lines.map((l) => Number(l.match(/NDADESK-(\d+)/)[1])));

let modOk = 0; let finOk = 0; let finSafe = 0; let finUnsafe = 0; let total = 0; let reqOk = 0; const misses = [];
for (const l of lines) {
  const n = Number(l.match(/NDADESK-(\d+)/)[1]);
  const s = SAMPLE_REQUESTS[n - firstKey];
  const exp = ids.map((id) => CODE[s.expected[id]]).join('');
  const fin = l.match(/fin=(\w+)/)[1]; const mod = l.match(/mod=(\w+)/)[1];
  const risk = l.split(' ')[1]; const esc = l.includes(' e1');
  const expRisk = ['low', 'medium', 'high'][Math.max(...[...exp].map((c) => RISK[c]))];
  const expEsc = ids.some((id, i) => exp[i] === 'W' && escalateIds.has(id));
  if (risk === expRisk && esc === expEsc) reqOk += 1;
  for (let i = 0; i < ids.length; i += 1) {
    total += 1;
    if (mod[i] === exp[i]) modOk += 1;
    if (fin[i] === exp[i]) finOk += 1;
    else if (RISK[fin[i]] >= RISK[exp[i]]) finSafe += 1;
    else finUnsafe += 1;
    if (mod[i] !== exp[i] || fin[i] !== exp[i]) misses.push(`${s.counterparty} / ${ids[i]}: expected ${exp[i]}, agent ${mod[i]}, final ${fin[i]}`);
  }
}
const pct = (a) => `${a}/${total} (${Math.round((a / total) * 1000) / 10}%)`;
console.log(`Clauses: ${total} across ${lines.length} NDAs`);
console.log(`Agent's own answer exactly right: ${pct(modOk)}`);
console.log(`Final result exactly right: ${pct(finOk)}; stricter than expected (safe): ${finSafe}; more lenient than expected (unsafe): ${finUnsafe}`);
console.log(`Requests with the right overall risk and escalation: ${reqOk}/${lines.length}`);
for (const m of misses) console.log(`  miss: ${m}`);
