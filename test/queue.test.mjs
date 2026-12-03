import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderQueue, summariseQueue, parseBatch, nextBatch, MAX_BATCH } from '../src/backend/queue-core.js';

const row = (key, review, created = '2026-11-01') => ({ key, review, created });
const rows = [
  row('A-1', { overallRisk: 'low' }),
  row('A-2', null, '2026-11-03'),
  row('A-3', { overallRisk: 'high', escalate: true }),
  row('A-4', { overallRisk: 'medium' }),
  row('A-5', { overallRisk: 'high', escalate: true, decision: { type: 'approved' } }),
  row('A-6', { overallRisk: 'high' }),
  row('A-7', null, '2026-11-02'),
];

test('queue is worst first: escalated, high, medium, unchecked (oldest first), low, decided', () => {
  assert.deepEqual(orderQueue(rows).map((r) => r.key), ['A-3', 'A-6', 'A-4', 'A-7', 'A-2', 'A-1', 'A-5']);
});

test('summary counts', () => {
  assert.deepEqual(summariseQueue(rows), { total: 7, unchecked: 2, escalated: 1, high: 2, medium: 1, low: 1, decided: 1 });
});

test('next batch takes unchecked requests, oldest first, at most 5', () => {
  assert.deepEqual(nextBatch(rows), ['A-7', 'A-2']);
  const many = Array.from({ length: 8 }, (_, i) => row(`B-${i + 1}`, null, `2026-11-0${i + 1}`));
  assert.equal(nextBatch(many).length, MAX_BATCH);
});

test('batch parsing: array or {reviews}, keys validated, duplicates and oversize refused', () => {
  const one = { issueKey: 'nda-1', counterparty: 'X', items: [{ clauseId: 'term', position: 'standard' }] };
  assert.equal(parseBatch(JSON.stringify([one]))[0].key, 'NDA-1');
  assert.equal(parseBatch({ reviews: [one] }).length, 1);
  assert.throws(() => parseBatch('[]'), /non-empty/);
  assert.throws(() => parseBatch([{ items: [] }]), /issueKey/);
  assert.throws(() => parseBatch([one, one]), /twice/);
  assert.throws(() => parseBatch(Array.from({ length: 6 }, (_, i) => ({ ...one, issueKey: `N-${i + 1}` }))), /At most 5/);
  assert.throws(() => parseBatch('not json'), /not valid JSON/);
});
