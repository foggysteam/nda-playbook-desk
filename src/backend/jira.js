import api, { route } from '@forge/api';
import { adfToText } from './adf';

export const REVIEW_PROPERTY = 'nda-playbook-review';
export const RISK_LABELS = ['nda-risk-low', 'nda-risk-medium', 'nda-risk-high'];
export const ESCALATED_LABEL = 'nda-escalated';
export const APPROVED_LABEL = 'nda-approved';

const KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

export function checkIssueKey(key) {
  const k = String(key || '').trim().toUpperCase();
  if (!KEY_RE.test(k)) throw new Error(`"${key}" is not a Jira work item key (expected something like LEGAL-12).`);
  return k;
}

async function jira(path, options = {}) {
  const res = await api.asUser().requestJira(path, {
    ...options,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  if (res.status === 204) return null;
  const body = await res.text();
  let json = null;
  try {
    json = body ? JSON.parse(body) : null;
  } catch (e) {
    json = { raw: body };
  }
  if (!res.ok) {
    const msg = (json && (json.errorMessages || []).concat(Object.values(json.errors || {})).join('; ')) || body;
    const err = new Error(`Jira returned ${res.status}${msg ? `: ${msg}` : ''}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function getIssue(issueKey) {
  const key = checkIssueKey(issueKey);
  let issue;
  try {
    issue = await jira(route`/rest/api/3/issue/${key}?fields=summary,description,reporter,status,project,attachment,labels,created`);
  } catch (e) {
    if (e.status === 404 || e.status === 403) throw new Error(`${key} does not exist, or you do not have permission to see it.`);
    throw e;
  }
  const f = issue.fields || {};
  return {
    key: issue.key,
    id: issue.id,
    summary: f.summary || '',
    status: f.status && f.status.name,
    project: f.project && { key: f.project.key, name: f.project.name },
    requester: f.reporter && f.reporter.displayName,
    created: f.created,
    labels: f.labels || [],
    text: adfToText(f.description).replace(/\n{3,}/g, '\n\n').trim(),
    attachments: (f.attachment || []).map((a) => ({ id: a.id, filename: a.filename, mimeType: a.mimeType, size: a.size, created: a.created })),
  };
}

export async function addInternalComment(issueKey, body) {
  // The sd.public.comment property makes the comment internal in Jira Service Management.
  // In other Jira projects it is ignored and the comment is a normal comment.
  return jira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    body: JSON.stringify({ body, properties: [{ key: 'sd.public.comment', value: { internal: true } }] }),
  });
}

export async function setIssueProperty(issueKey, propertyKey, value) {
  return jira(route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`, { method: 'PUT', body: JSON.stringify(value) });
}

export async function getIssueProperty(issueKey, propertyKey) {
  try {
    const res = await jira(route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`);
    return res ? res.value : null;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

export async function updateLabels(issueKey, add = [], remove = []) {
  const ops = [...remove.filter((l) => !add.includes(l)).map((l) => ({ remove: l })), ...add.map((l) => ({ add: l }))];
  if (ops.length === 0) return null;
  return jira(route`/rest/api/3/issue/${issueKey}`, { method: 'PUT', body: JSON.stringify({ update: { labels: ops } }) });
}

const URGENT_PRIORITIES = ['highest', 'critical', 'blocker', 'urgent'];

export async function setPriority(issueKey, name) {
  try {
    // Never lower a priority that is already more urgent than the one we would set.
    const current = await jira(route`/rest/api/3/issue/${issueKey}?fields=priority`);
    const cur = current && current.fields && current.fields.priority && current.fields.priority.name;
    if (cur && (cur.toLowerCase() === name.toLowerCase() || URGENT_PRIORITIES.includes(cur.toLowerCase()))) return false;
    await jira(route`/rest/api/3/issue/${issueKey}`, { method: 'PUT', body: JSON.stringify({ fields: { priority: { name } } }) });
    return true;
  } catch (e) {
    // Some projects hide the priority field. Labels still carry the routing signal.
    return false;
  }
}

export async function assignIssue(issueKey, accountId) {
  return jira(route`/rest/api/3/issue/${issueKey}/assignee`, { method: 'PUT', body: JSON.stringify({ accountId }) });
}

export async function getMyself() {
  return jira(route`/rest/api/3/myself`);
}

export async function findProject(key) {
  try {
    return await jira(route`/rest/api/3/project/${key}`);
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

export async function getIssueTypes(projectIdOrKey) {
  const res = await jira(route`/rest/api/3/issue/createmeta/${projectIdOrKey}/issuetypes`);
  return (res && (res.issueTypes || res.values)) || [];
}

export async function createIssue(fields) {
  return jira(route`/rest/api/3/issue`, { method: 'POST', body: JSON.stringify({ fields }) });
}

export async function searchIssues(jql, fields = ['summary']) {
  const res = await jira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=50&fields=${fields.join(',')}`);
  return (res && res.issues) || [];
}

export async function isJiraAdmin() {
  const res = await jira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  return Boolean(res && res.permissions && res.permissions.ADMINISTER && res.permissions.ADMINISTER.havePermission);
}

export async function downloadAttachment(id) {
  const res = await api.asUser().requestJira(route`/rest/api/3/attachment/content/${String(id)}?redirect=false`, {
    headers: { Accept: '*/*' },
  });
  if (!res.ok) {
    const err = new Error(`Jira returned ${res.status} for the attachment`);
    err.status = res.status;
    throw err;
  }
  return new Uint8Array(await res.arrayBuffer());
}

export async function addAttachment(issueKey, filename, bytes, mimeType) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mimeType }), filename);
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/attachments`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'X-Atlassian-Token': 'no-check' },
    body: form,
  });
  if (!res.ok) throw new Error(`Jira returned ${res.status} when attaching ${filename}: ${await res.text()}`);
  return res.json();
}

// Earlier reviewed requests the current user can see, with the stored review attached.
// Earlier reviews, limited to the team's NDA projects when settings list any (keys are validated on save).
export async function searchReviewedRequests(max = 100, projects = []) {
  const keys = (projects || []).filter((k) => /^[A-Z][A-Z0-9_]+$/.test(k));
  const scope = keys.length ? `project in (${keys.map((k) => `"${k}"`).join(', ')}) AND ` : '';
  const jql = `${scope}labels in (nda-risk-low, nda-risk-medium, nda-risk-high) ORDER BY updated DESC`;
  const res = await jira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=${String(max)}&fields=summary&properties=${REVIEW_PROPERTY}`);
  return ((res && res.issues) || []).map((i) => ({
    key: i.key,
    summary: i.fields && i.fields.summary,
    review: i.properties && i.properties[REVIEW_PROPERTY],
  }));
}

export async function getUserName(accountId) {
  if (!accountId) return null;
  try {
    const u = await jira(route`/rest/api/3/user?accountId=${accountId}`);
    return (u && u.displayName) || null;
  } catch (e) {
    return null;
  }
}

export async function getTransitions(issueKey) {
  const res = await jira(route`/rest/api/3/issue/${issueKey}/transitions?expand=transitions.fields`);
  return (res && res.transitions) || [];
}

export async function doTransition(issueKey, transitionId, fields) {
  return jira(route`/rest/api/3/issue/${issueKey}/transitions`, {
    method: 'POST',
    body: JSON.stringify({ transition: { id: String(transitionId) }, ...(fields ? { fields } : {}) }),
  });
}

export async function getStatus(issueKey) {
  const res = await jira(route`/rest/api/3/issue/${issueKey}?fields=status,assignee`);
  const st = res.fields && res.fields.status;
  return {
    name: st && st.name,
    category: st && st.statusCategory && st.statusCategory.key,
    assigneeId: res.fields && res.fields.assignee && res.fields.assignee.accountId,
  };
}

// The NDA projects the current user cannot see (Jira answers 404 for a project hidden from them).
export async function hiddenProjects(projectKeys) {
  const keys = (projectKeys || []).filter((k) => /^[A-Z][A-Z0-9_]+$/.test(k));
  const seen = await Promise.all(keys.map(async (k) => {
    const res = await api.asUser().requestJira(route`/rest/api/3/project/${k}`, { headers: { Accept: 'application/json' } });
    return res.status === 404 ? k : null;
  }));
  return seen.filter(Boolean);
}

// Open requests in the NDA projects, with the stored review attached.
export async function searchQueue(projectKeys, max = 100) {
  if (!projectKeys.length) return [];
  const jql = `project in (${projectKeys.map((k) => `"${k}"`).join(', ')}) AND statusCategory != Done ORDER BY created ASC`;
  const res = await jira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=${String(max)}&fields=summary,status,assignee,created&properties=${REVIEW_PROPERTY}`);
  return ((res && res.issues) || []).map((i) => ({
    key: i.key,
    summary: i.fields.summary,
    status: i.fields.status && i.fields.status.name,
    assignee: i.fields.assignee && i.fields.assignee.displayName,
    created: i.fields.created,
    review: (i.properties && i.properties[REVIEW_PROPERTY]) || null,
  }));
}

// App property read by the issue panel's display condition (Jira expression), so the panel
// only shows in the projects chosen on the settings page. Must be called with asApp().
export async function setAppProjectsProperty(projectKeys) {
  const res = await api.asApp().requestJira(route`/rest/forge/1/app/properties/ndaProjects`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ projects: projectKeys }),
  });
  if (!res.ok) throw new Error(`Could not save the project list for the panel (Jira returned ${res.status}).`);
}
