import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partyKey, buildPrecedent, precedentLine } from '../src/backend/precedent.js';

test('counterparty names match despite suffixes and punctuation', () => {
  assert.equal(partyKey('Pellucid Robotics Inc.'), 'pellucid robotics');
  assert.equal(partyKey('PELLUCID ROBOTICS'), 'pellucid robotics');
  assert.equal(partyKey('Marrow & Finch Studio Ltd'), 'marrow and finch studio');
  assert.equal(partyKey('The Brightwater Co'), 'brightwater');
  assert.equal(partyKey(''), '');
});

const review = (counterparty, items, decision, reviewedAt = '2026-11-20T10:00:00Z') => ({ counterparty, items, decision, reviewedAt, overallRisk: 'high' });

test('precedent per non-standard clause, same counterparty and decided cases first', () => {
  const past = [
    { key: 'L-1', review: review('Other Co Ltd', [{ clauseId: 'law', position: 'walk-away', found: 'New York law' }], { type: 'approved', byName: 'Sam', at: '2026-11-21T09:00:00Z' }) },
    { key: 'L-2', review: review('Pellucid Robotics Inc', [{ clauseId: 'law', position: 'fallback', found: 'Scots law' }], null, '2026-11-25T09:00:00Z') },
    { key: 'L-3', review: review('Third Ltd', [{ clauseId: 'law', position: 'standard' }, { clauseId: 'term', position: 'fallback' }], { type: 'escalated', byName: 'Kim', at: '2026-11-22T09:00:00Z' }) },
    { key: 'L-9', review: review('Pellucid Robotics', [{ clauseId: 'law', position: 'walk-away' }], null) },
  ];
  const current = { issueKey: 'L-9', counterparty: 'Pellucid Robotics', items: [{ clauseId: 'law', position: 'walk-away' }, { clauseId: 'term', position: 'standard' }] };
  const p = buildPrecedent(current, past);
  assert.equal(p.searched, 3);
  assert.deepEqual(p.byClause.law.map((m) => m.key), ['L-2', 'L-1']);
  assert.equal(p.byClause.law[0].sameParty, true);
  assert.equal(p.byClause.term, undefined);
  assert.deepEqual(p.sameCounterparty.map((m) => m.key), ['L-2']);
  assert.equal(precedentLine(p.byClause.law[1]), 'L-1 (Other Co Ltd, 2026-11-21): walk-away; Approved with changes by Sam');
  assert.equal(precedentLine(p.byClause.law[0]), 'L-2 (Pellucid Robotics Inc, 2026-11-25): fallback; No decision yet');
});

test('no history gives empty precedent', () => {
  const p = buildPrecedent({ issueKey: 'A-1', counterparty: 'X Ltd', items: [{ clauseId: 'law', position: 'walk-away' }] }, []);
  assert.deepEqual(p, { searched: 0, sameCounterparty: [], byClause: {} });
});

test('refreshPrecedent brings decisions made after the check up to date', async () => {
  const { precedentKeys, refreshPrecedent } = await import('../src/backend/precedent.js');
  const stored = {
    searched: 2,
    sameCounterparty: [{ key: 'LEGAL-3', date: '2026-12-03', risk: 'high', decision: 'No decision yet', decidedBy: null }],
    byClause: { law: [{ key: 'LEGAL-3', position: 'walk-away', decision: 'No decision yet', decisionType: 'open', decidedBy: null, date: '2026-12-03' },
      { key: 'LEGAL-4', position: 'fallback', decision: 'No decision yet', decisionType: 'open', decidedBy: null, date: '2026-12-03' }] },
  };
  assert.deepEqual(precedentKeys(stored).sort(), ['LEGAL-3', 'LEGAL-4']);
  const fresh = refreshPrecedent(stored, { 'LEGAL-3': { reviewedAt: '2026-12-03T10:00:00Z', decision: { type: 'escalated', byName: 'Sam Reviewer', at: '2026-12-04T09:00:00Z' } } });
  assert.equal(fresh.sameCounterparty[0].decision, 'Escalated');
  assert.equal(fresh.sameCounterparty[0].decidedBy, 'Sam Reviewer');
  assert.equal(fresh.byClause.law[0].decisionType, 'escalated');
  assert.equal(fresh.byClause.law[0].date, '2026-12-04');
  assert.equal(fresh.byClause.law[1].decision, 'No decision yet');
});
