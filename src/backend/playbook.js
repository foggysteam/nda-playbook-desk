import { kvs } from '@forge/kvs';
import { SAMPLE_PLAYBOOK, validatePlaybook } from './playbook-data';

export { SAMPLE_PLAYBOOK, validatePlaybook, playbookAsText } from './playbook-data';

const KEY = 'playbook:v1';

export async function getPlaybook() {
  const stored = await kvs.get(KEY);
  return stored || SAMPLE_PLAYBOOK;
}

export async function isUsingSample() {
  return !(await kvs.get(KEY));
}

export async function savePlaybook(input) {
  const playbook = validatePlaybook(input);
  await kvs.set(KEY, playbook);
  return playbook;
}

export async function resetPlaybook() {
  await kvs.delete(KEY);
  return SAMPLE_PLAYBOOK;
}
