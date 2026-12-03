import Resolver from '@forge/resolver';
import { getPlaybook, isUsingSample, resetPlaybook, savePlaybook } from './playbook';
import { getReviewWithCurrentPrecedent, markDecision } from './review';
import { createSampleData } from './sample';
import { isJiraAdmin, getUserName } from './jira';
import { getSettings, saveSettings } from './settings';
import { hiddenProjects, searchQueue } from './jira';
import { orderQueue, summariseQueue, nextBatch } from './queue-core';

const resolver = new Resolver();

const wrap = (fn) => async (req) => {
  try {
    return { ok: true, data: await fn(req) };
  } catch (e) {
    console.error('resolver error', e && e.stack ? e.stack : e);
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
};

const adminOnly = (fn) => async (req) => {
  if (!(await isJiraAdmin())) throw new Error('Only Jira administrators can change the playbook or create sample data.');
  return fn(req);
};

const issueKeyOf = (req) => req.context && req.context.extension && req.context.extension.issue && req.context.extension.issue.key;

resolver.define('getReview', wrap(async (req) => ({ issueKey: issueKeyOf(req), review: await getReviewWithCurrentPrecedent(issueKeyOf(req)) })));
resolver.define('decide', wrap(async (req) => {
  const result = await markDecision(issueKeyOf(req), req.payload.decision, req.context.accountId);
  const review = await getReviewWithCurrentPrecedent(issueKeyOf(req)).catch(() => null);
  return { ...(review || result), repeated: Boolean(result.repeated) };
}));

resolver.define('getPlaybook', wrap(async () => ({ playbook: await getPlaybook(), isSample: await isUsingSample() })));
resolver.define('savePlaybook', wrap(adminOnly(async (req) => ({ playbook: await savePlaybook(req.payload.playbook), isSample: false }))));
resolver.define('resetPlaybook', wrap(adminOnly(async () => ({ playbook: await resetPlaybook(), isSample: true }))));
resolver.define('createSampleData', wrap(adminOnly(async () => createSampleData())));

resolver.define('getSettings', wrap(async () => {
  const settings = await getSettings();
  return { ...settings, seniorReviewerName: await getUserName(settings.seniorReviewerId) };
}));
resolver.define('saveSettings', wrap(adminOnly(async (req) => {
  const settings = await saveSettings(req.payload.settings);
  return { ...settings, seniorReviewerName: await getUserName(settings.seniorReviewerId) };
})));

resolver.define('getQueue', wrap(async () => {
  const settings = await getSettings();
  const [found, hidden] = await Promise.all([searchQueue(settings.ndaProjects), hiddenProjects(settings.ndaProjects).catch(() => [])]);
  const rows = orderQueue(found);
  return {
    projects: settings.ndaProjects,
    hidden,
    summary: summariseQueue(rows),
    next: nextBatch(rows),
    rows: rows.map((r) => ({
      key: r.key,
      summary: r.summary,
      status: r.status,
      assignee: r.assignee,
      created: r.created,
      counterparty: r.review ? r.review.counterparty : null,
      risk: r.review ? r.review.overallRisk : null,
      escalate: Boolean(r.review && r.review.escalate),
      decision: r.review && r.review.decision ? r.review.decision.type : null,
      checks: r.review ? r.review.checksTriggered || 0 : 0,
      reviewedAt: r.review ? r.review.reviewedAt : null,
    })),
  };
}));

export const handler = resolver.getDefinitions();
