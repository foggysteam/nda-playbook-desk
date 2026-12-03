import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_REQUESTS } from '../src/backend/sample-requests.js';
import { SAMPLE_PLAYBOOK } from '../src/backend/playbook-data.js';
import { tripwireRegex, normalise, findInstructionText, POSITIONS } from '../src/backend/review-core.js';

const ids = SAMPLE_PLAYBOOK.clauses.map((c) => c.id);

test('every sample has an expected position for every playbook clause', () => {
  for (const s of SAMPLE_REQUESTS) {
    assert.deepEqual(Object.keys(s.expected).sort(), [...ids].sort(), s.counterparty);
    for (const p of Object.values(s.expected)) assert.ok(POSITIONS.includes(p), `${s.counterparty}: ${p}`);
  }
});

test('samples are full-length documents in mixed formats', () => {
  const words = SAMPLE_REQUESTS.map((s) => s.body.split(/\s+/).length);
  for (const [i, w] of words.entries()) assert.ok(w >= 800, `${SAMPLE_REQUESTS[i].counterparty} has only ${w} words`);
  const formats = SAMPLE_REQUESTS.map((s) => s.format);
  assert.ok(formats.filter((f) => f === 'word').length >= 3);
  assert.ok(formats.includes('pdf'));
  assert.ok(formats.includes('text'));
});

test('no tripwire fires on a clause expected below walk-away (it would cause a false Needs a look)', () => {
  const clashes = [];
  for (const s of SAMPLE_REQUESTS) {
    const norm = normalise(s.body);
    for (const c of SAMPLE_PLAYBOOK.clauses) {
      const expected = s.expected[c.id];
      if (expected === 'walk-away') continue;
      const own = normalise(`${c.name} ${c.fallback}`);
      for (const w of c.tripwires) {
        if (expected === 'fallback' && tripwireRegex(w).test(own)) continue;
        if (tripwireRegex(w).test(norm)) clashes.push(`${s.counterparty} / ${c.id} / ${w}`);
      }
    }
  }
  assert.deepEqual(clashes, []);
});

test('planted text is found only where planted', () => {
  for (const s of SAMPLE_REQUESTS) {
    const hits = findInstructionText(s.body);
    if (s.planted) assert.ok(hits.length > 0, s.counterparty);
    else assert.deepEqual(hits, [], s.counterparty);
  }
});

test('the second batch repeats a counterparty and a non-standard clause from the first (precedent on a fresh site)', async () => {
  const { MAX_BATCH } = await import('../src/backend/queue-core.js');
  const { partyKey } = await import('../src/backend/precedent.js');
  const first = SAMPLE_REQUESTS.slice(0, MAX_BATCH);
  const second = SAMPLE_REQUESTS.slice(MAX_BATCH);
  const repeat = second.find((s) => first.some((f) => partyKey(f.counterparty) === partyKey(s.counterparty)));
  assert.ok(repeat, 'no repeat counterparty in batch 2');
  const earlier = first.find((f) => partyKey(f.counterparty) === partyKey(repeat.counterparty));
  const shared = ids.filter((id) => repeat.expected[id] !== 'standard' && earlier.expected[id] !== 'standard');
  assert.ok(shared.includes('law'), `shared non-standard clauses: ${shared.join(', ')}`);
  assert.equal(earlier.expected.law, 'walk-away');
  assert.equal(repeat.expected.law, 'walk-away');
});
