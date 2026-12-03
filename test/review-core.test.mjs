import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReview, normalisePosition, parseReviewJson } from '../src/backend/review-core.js';

const playbook = {
  name: 'Test playbook',
  clauses: [
    { id: 'term', name: 'Duration', standard: '3y', fallback: '5y', walkAway: 'perpetual', escalate: false },
    { id: 'law', name: 'Governing law', standard: 'E&W', fallback: 'Scotland', walkAway: 'US', escalate: true },
    { id: 'residuals', name: 'Residuals', standard: 'none', fallback: 'none', walkAway: 'any', escalate: true },
  ],
};

test('all standard gives low risk, no escalation', () => {
  const r = buildReview({ items: [
    { clauseId: 'term', position: 'standard', found: '3 years', suggestion: 'ignored' },
    { clauseId: 'law', position: 'standard' },
    { clauseId: 'residuals', position: 'standard' },
  ] }, playbook);
  assert.equal(r.overallRisk, 'low');
  assert.equal(r.escalate, false);
  assert.equal(r.items[0].suggestion, '');
});

test('walk-away on an escalate clause escalates; on a non-escalate clause it does not', () => {
  const a = buildReview({ items: [
    { clauseId: 'term', position: 'walk-away' },
    { clauseId: 'law', position: 'standard' },
    { clauseId: 'residuals', position: 'standard' },
  ] }, playbook);
  assert.equal(a.overallRisk, 'high');
  assert.equal(a.escalate, false);
  const b = buildReview({ items: [{ clauseId: 'law', position: 'Walk away' }] }, playbook);
  assert.equal(b.overallRisk, 'high');
  assert.equal(b.escalate, true);
});

test('clauses the agent skipped are added as needing a look', () => {
  const r = buildReview({ items: [{ clauseId: 'term', position: 'standard' }] }, playbook);
  assert.equal(r.items.length, 3);
  assert.equal(r.items.find((i) => i.clauseId === 'law').position, 'unclear');
  assert.equal(r.overallRisk, 'medium');
});

test('matches clauses by name, keeps order, ignores duplicates', () => {
  const r = buildReview({ items: [
    { clause: 'Residuals', position: 'standard' },
    { clause: 'duration', position: 'fallback' },
    { clauseId: 'term', position: 'walk-away' },
    { clauseId: 'law', position: 'standard' },
  ] }, playbook);
  assert.deepEqual(r.items.map((i) => i.clauseId), ['term', 'law', 'residuals']);
  assert.equal(r.items[0].position, 'fallback');
  assert.equal(r.overallRisk, 'medium');
});

test('parses JSON wrapped in a code fence and rejects junk', () => {
  assert.equal(parseReviewJson('```json\n{"items":[1]}\n```').items.length, 1);
  assert.throws(() => parseReviewJson('no json here'));
  assert.throws(() => buildReview({ items: [] }, playbook));
});

test('unknown positions become unclear', () => {
  assert.equal(normalisePosition('maybe'), 'unclear');
  assert.equal(normalisePosition('ACCEPTABLE'), 'fallback');
});

import { normalise, quoteInText, sourceUsage } from '../src/backend/review-core.js';

test('quotes match despite case, spacing, curly quotes and ellipses', () => {
  const norm = normalise('This Agreement shall be governed by the laws of the State of Delaware.  Each party irrevocably waives any right to a trial by jury.');
  assert.ok(quoteInText('governed by the laws of the state of Delaware', norm));
  assert.ok(quoteInText('“shall be governed by the laws ... waives any right to a trial by jury”', norm));
  assert.ok(!quoteInText('governed by the laws of England and Wales', norm));
  assert.ok(!quoteInText('Not addressed', norm));
});

test('source usage counts quotes per source', () => {
  const items = [{ found: 'obligations last for five (5) years' }, { found: 'waives trial by jury' }, { found: 'Not addressed' }];
  const usage = sourceUsage(items, [
    { name: 'Request description', kind: 'description', text: 'Please review the attached NDA, thanks.' },
    { name: 'nda.pdf', kind: 'pdf', text: 'The obligations last for five (5) years. Each party waives trial by jury.' },
    { name: 'scan.pdf', kind: 'pdf', error: 'no text' },
  ]);
  assert.deepEqual(usage.map((u) => [u.name, u.quotesFound]), [['Request description', 0], ['nda.pdf', 2]]);
});

test('a repeated save of the same input within the window is recognised, anything else is not', async () => {
  const { inputFingerprint, isRepeatSave, REPEAT_WINDOW_MS } = await import('../src/backend/review-core.js');
  const input = { counterparty: 'Acme', items: [{ clauseId: 'law', position: 'walk-away', found: 'Delaware' }] };
  const fp = inputFingerprint(input);
  assert.equal(fp, inputFingerprint(JSON.parse(JSON.stringify(input))));
  assert.notEqual(fp, inputFingerprint({ ...input, counterparty: 'Acme Ltd' }));
  assert.equal(inputFingerprint(JSON.stringify(input)), fp, 'string and object input give the same fingerprint');
  const now = Date.parse('2026-12-03T10:00:00Z');
  const stored = { inputFingerprint: fp, reviewedAt: '2026-12-03T09:59:40Z' };
  assert.equal(isRepeatSave(stored, fp, now), true);
  assert.equal(isRepeatSave(stored, inputFingerprint({ ...input, counterparty: 'Other' }), now), false);
  assert.equal(isRepeatSave({ ...stored, reviewedAt: new Date(now - REPEAT_WINDOW_MS - 1000).toISOString() }, fp, now), false);
  assert.equal(isRepeatSave({ ...stored, decision: { type: 'escalated' } }, fp, now), false, 'after a decision, a new check is a new save');
  assert.equal(isRepeatSave(null, fp, now), false);
  assert.equal(isRepeatSave({ reviewedAt: stored.reviewedAt }, fp, now), false, 'older reviews without a fingerprint never count as repeats');
});
