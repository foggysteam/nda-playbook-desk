import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickTransition, resolutionFor } from '../src/backend/routing-core.js';

const t = (id, to, cat, fields) => ({ id, name: `to ${to}`, to: { name: to, statusCategory: { key: cat } }, fields: fields || {} });

test('contract review workflow: review and escalate go to In Review By Legal from To Do', () => {
  const tr = [t('11', 'In Review By Legal', 'indeterminate')];
  assert.equal(pickTransition(tr, 'review', 'new').transition.id, '11');
  assert.equal(pickTransition(tr, 'escalate', 'new').transition.id, '11');
  assert.equal(pickTransition(tr, 'review', 'indeterminate').skip, 'already in progress');
});

test('approve prefers With Other Party, then a done status', () => {
  assert.equal(pickTransition([t('21', 'Resolved', 'done'), t('31', 'With Other Party', 'indeterminate')], 'approve', 'indeterminate').transition.id, '31');
  assert.equal(pickTransition([t('61', 'Finished', 'done')], 'approve', 'new').transition.id, '61');
});

test('a transition that needs fields we cannot fill is skipped; a required resolution is filled', () => {
  const needsField = t('5', 'Done', 'done', { customfield_1: { required: true, name: 'Reason' } });
  assert.equal(pickTransition([needsField], 'approve', 'new').skip, 'no matching status in this workflow');
  const needsRes = t('61', 'Done', 'done', { resolution: { required: true, allowedValues: [{ name: "Won't Do" }, { name: 'Done' }] } });
  const pick = pickTransition([needsRes], 'approve', 'new');
  assert.equal(pick.transition.id, '61');
  assert.deepEqual(resolutionFor(pick.transition), { name: 'Done' });
});

test('no transitions means no move', () => {
  assert.equal(pickTransition([], 'approve', 'new').skip, 'no matching status in this workflow');
});
