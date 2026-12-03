// The agent prompt, name, description and the app.rovo block are frozen (30 Nov 2026): Rovo screens agents
// at deploy time, and these exact texts passed. If this test fails, the change was not meant to happen.
// On "Agent not allowed" at deploy, retry once before changing anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('the agent prompt is unchanged', () => {
  const hash = createHash('sha256').update(read('resource/agent/prompt.txt')).digest('hex');
  assert.equal(hash, '0303738312e35df6a6c0ff2a151d5afebe50915b49b9f02b3b8797903524a64b');
});

test('the agent name, description and app.rovo metadata are unchanged', () => {
  const m = read('manifest.yml');
  assert.ok(m.includes('      name: NDA Playbook Desk\n      description: Checks NDA review requests against your legal team\'s playbook, posts a clause-by-clause table and routes walk-away terms to senior counsel.\n'));
  assert.ok(m.includes('      prompt: resource:agent;prompt.txt\n'));
  assert.ok(m.includes('app:\n  rovo:\n    tag: ndadesk\n    description: Compare NDAs in Jira requests with your team\'s clause playbook and record the result\n'));
});
