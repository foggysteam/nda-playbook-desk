import { kvs } from '@forge/kvs';
import { setAppProjectsProperty } from './jira';

const KEY = 'settings:v1';
const DEFAULTS = { seniorReviewerId: null, moveStatus: true, ndaProjects: [] };
const PROJECT_RE = /^[A-Z][A-Z0-9_]{1,9}$/;

export async function getSettings() {
  return { ...DEFAULTS, ...((await kvs.get(KEY)) || {}) };
}

function cleanProjects(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(',');
  const keys = [...new Set(list.map((k) => String(k).trim().toUpperCase()).filter(Boolean))];
  const bad = keys.filter((k) => !PROJECT_RE.test(k));
  if (bad.length) throw new Error(`Not valid project keys: ${bad.join(', ')}`);
  return keys.slice(0, 20);
}

export async function saveSettings(input) {
  const current = await getSettings();
  const id = input && input.seniorReviewerId ? String(input.seniorReviewerId).trim() : null;
  if (id && !/^[a-zA-Z0-9:\-]{6,128}$/.test(id)) throw new Error('That does not look like an Atlassian account ID.');
  const settings = {
    seniorReviewerId: id,
    moveStatus: input ? input.moveStatus !== false : true,
    ndaProjects: input && 'ndaProjects' in input ? cleanProjects(input.ndaProjects) : current.ndaProjects,
  };
  await kvs.set(KEY, settings);
  await setAppProjectsProperty(settings.ndaProjects);
  return settings;
}

export async function addNdaProject(key) {
  const current = await getSettings();
  if (current.ndaProjects.includes(key)) return current;
  const settings = { ...current, ndaProjects: [...current.ndaProjects, key] };
  await kvs.set(KEY, settings);
  await setAppProjectsProperty(settings.ndaProjects);
  return settings;
}
