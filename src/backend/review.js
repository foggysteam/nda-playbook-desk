import { kvs } from '@forge/kvs';
import { buildReview, inputFingerprint, isRepeatSave, sourceUsage, RISK_TITLE, POSITION_TITLE } from './review-core';
import { getNdaSources, describeSource } from './sources';
import { getPlaybook } from './playbook';
import { getSettings } from './settings';
import { buildPrecedent, partyKey, precedentKeys, precedentLine, refreshPrecedent } from './precedent';
import { routeRequest, routingLine } from './routing';
import { bulletList, doc, heading, paragraph, panel, strong, table, text } from './adf';
import {
  REVIEW_PROPERTY, RISK_LABELS, ESCALATED_LABEL, APPROVED_LABEL,
  addInternalComment, checkIssueKey, getIssueProperty, getMyself, getUserName, searchReviewedRequests,
  setIssueProperty, setPriority, updateLabels,
} from './jira';

const PANEL_BY_RISK = { low: 'success', medium: 'warning', high: 'error' };

export function sourceLine(review) {
  const src = review.sources;
  if (!src) return 'request description';
  if (src.used.length) return src.used.map((u) => `${u.name} (${u.quotesFound} quoted clause${u.quotesFound === 1 ? '' : 's'} found there)`).join('; ');
  const readable = src.read.filter((r) => !r.error).map((r) => r.name);
  return readable.length ? `${readable.join('; ')} (no quote could be matched to a source)` : 'no readable source';
}

export function checksLine(review) {
  if (!review.checksRun) return 'not run.';
  if (!review.checksTriggered) return 'every quote was found in the NDA and no tripwire word overrode a result below walk-away.';
  return `${review.checksTriggered} clause(s) flagged: quotes not found in the NDA, tripwire words present, or text aimed at an AI. Flagged clauses are marked Needs a look or keep their stricter position; a check never lowers risk.`;
}

function precedentBlocks(review) {
  const p = review.precedent;
  if (!p) return [];
  const clauseNames = Object.fromEntries(review.items.map((i) => [i.clauseId, i.clause]));
  const blocks = [heading(4, 'Precedent from earlier requests')];
  if (p.searched === 0) {
    blocks.push(paragraph(text('No earlier reviewed requests were found (only requests you can see are searched).')));
    return blocks;
  }
  blocks.push(paragraph(text(p.sameCounterparty.length
    ? `Earlier NDAs with this counterparty: ${p.sameCounterparty.map((s) => `${s.key} (${s.date}, ${s.risk} risk, ${s.decision}${s.decidedBy ? ` by ${s.decidedBy}` : ''})`).join('; ')}.`
    : 'No earlier NDA with this counterparty.')));
  const lines = Object.entries(p.byClause).map(([id, matches]) => [strong(`${clauseNames[id] || id}: `), text(matches.map(precedentLine).join(' | '))]);
  blocks.push(lines.length
    ? bulletList(lines)
    : paragraph(text(`None of the flagged clauses came up in the ${p.searched} earlier reviewed request(s) searched.`)));
  return blocks;
}

export function reviewCommentAdf(review) {
  const headline = `NDA Playbook Desk: ${RISK_TITLE[review.overallRisk]}${review.escalate ? ', escalated to senior counsel' : ''}`;
  const changes = review.items.filter((i) => i.position !== 'standard');
  return doc(
    panel(PANEL_BY_RISK[review.overallRisk], paragraph(strong(headline))),
    review.summary ? paragraph(text(review.summary)) : null,
    paragraph(strong('Read from: '), text(sourceLine(review))),
    heading(4, 'Clause by clause'),
    table(
      ['Clause', 'Position', 'What the NDA says', 'Suggested change'],
      review.items.map((i) => [
        i.clause,
        POSITION_TITLE[i.position] + (i.escalate ? ' (escalate)' : '') + (i.modelPosition ? ` (agent said ${POSITION_TITLE[i.modelPosition].toLowerCase()})` : ''),
        i.found,
        [i.suggestion, ...(i.checks || []).map((c) => `Check: ${c.detail}`)].filter(Boolean).join(' '),
      ]),
    ),
    paragraph(strong('Automatic checks: '), text(checksLine(review))),
    paragraph(text(
      changes.length === 0
        ? 'No clause differs from the playbook\'s standard position. The decision stays with the legal team.'
        : `${changes.length} of ${review.items.length} clauses differ from the standard position.`,
    )),
    review.routing ? paragraph(strong('Routing: '), text(routingLine(review.routing))) : null,
    ...precedentBlocks(review),
    paragraph(text(`Checked against "${review.playbookName}". The agent classifies clauses; risk and escalation follow the playbook rules. A lawyer makes the final call.`, [{ type: 'em' }])),
  );
}

async function findPrecedent(key, review) {
  try {
    const settings = await getSettings().catch(() => ({ ndaProjects: [] }));
    const past = await searchReviewedRequests(100, settings.ndaProjects);
    const precedent = buildPrecedent({ issueKey: key, counterparty: review.counterparty, items: review.items }, past);
    // Fill in names for older decisions that only stored an account ID.
    const names = new Map();
    for (const p of past) {
      const d = p.review && p.review.decision;
      if (d && d.by && !d.byName && !names.has(d.by)) names.set(d.by, await getUserName(d.by));
    }
    const pastByKey = new Map(past.map((p) => [p.key, p.review]));
    for (const matches of Object.values(precedent.byClause)) {
      for (const m of matches) {
        const d = pastByKey.get(m.key) && pastByKey.get(m.key).decision;
        if (d && !m.decidedBy && d.by) m.decidedBy = names.get(d.by) || null;
      }
    }
    return precedent;
  } catch (e) {
    console.error('precedent lookup failed', e && e.message);
    return { searched: 0, sameCounterparty: [], byClause: {}, error: 'Precedent lookup failed.' };
  }
}

export async function saveReview(issueKey, reviewJson, accountId) {
  const key = checkIssueKey(issueKey);
  const fingerprint = inputFingerprint(reviewJson);
  const existing = await getIssueProperty(key, REVIEW_PROPERTY).catch(() => null);
  if (isRepeatSave(existing, fingerprint)) return { key, review: existing, priorityRaised: false, repeated: true };
  // Rovo can retry a slow action while the first call is still running, so two saves of the same review
  // can arrive at the same moment, before either has stored anything. Only the first to claim it saves.
  if (!(await claimSave(key, fingerprint))) {
    return { key, review: await waitForReview(key), priorityRaised: false, repeated: true };
  }
  const playbook = await getPlaybook();
  const [{ sources }, me] = await Promise.all([getNdaSources(key), getMyself().catch(() => null)]);
  const sourceText = sources.filter((x) => x.text).map((x) => x.text).join(String.fromCharCode(10, 10));
  const review = buildReview(reviewJson, playbook, { accountId, sourceText });
  review.counterpartyKey = partyKey(review.counterparty);
  review.inputFingerprint = fingerprint;
  review.reviewedByName = (me && me.displayName) || null;
  const usage = sourceUsage(review.items, sources);
  const used = usage.filter((u) => u.quotesFound > 0).sort((a, b) => b.quotesFound - a.quotesFound);
  review.sources = {
    read: sources.map((x) => ({ name: x.name, kind: x.kind, error: x.error || null, label: describeSource(x) })),
    used: used.map((u) => ({ name: u.name, kind: u.kind, quotesFound: u.quotesFound })),
  };
  review.precedent = await findPrecedent(key, review);

  const riskLabel = `nda-risk-${review.overallRisk}`;
  const add = [riskLabel, ...(review.escalate ? [ESCALATED_LABEL] : [])];
  await updateLabels(key, add, [...RISK_LABELS, APPROVED_LABEL]);
  let priority = false;
  if (review.escalate) priority = await setPriority(key, 'High');
  review.routing = await routeRequest(key, review.escalate ? 'escalate' : 'review', { assignSenior: review.escalate });

  await setIssueProperty(key, REVIEW_PROPERTY, review);
  await addInternalComment(key, reviewCommentAdf(review));

  return { key, review, priorityRaised: priority };
}

async function claimSave(key, fingerprint) {
  const lock = `save-claim:${key}:${fingerprint}`;
  try {
    await kvs.set(lock, Date.now(), { ttl: { unit: 'MINUTES', value: 10 }, keyPolicy: 'FAIL_IF_EXISTS' });
    return true;
  } catch (e) {
    const held = await kvs.get(lock).catch(() => undefined);
    if (held !== undefined && held !== null) return false;
    throw e;
  }
}

async function waitForReview(key) {
  for (let i = 0; i < 6; i += 1) {
    const r = await getIssueProperty(key, REVIEW_PROPERTY).catch(() => null);
    if (r) return r;
    await new Promise((done) => { setTimeout(done, 1500); });
  }
  return null;
}

export async function getReview(issueKey) {
  return getIssueProperty(checkIssueKey(issueKey), REVIEW_PROPERTY);
}

// For the panel: the stored review, with precedent decisions brought up to date. Precedent is captured
// when the NDA is checked; a request decided since then would otherwise still read "No decision yet".
export async function getReviewWithCurrentPrecedent(issueKey) {
  const review = await getReview(issueKey);
  const keys = precedentKeys(review && review.precedent);
  if (!keys.length) return review;
  const current = {};
  await Promise.all(keys.map(async (k) => {
    const r = await getIssueProperty(k, REVIEW_PROPERTY).catch(() => null);
    if (r) current[k] = r;
  }));
  return { ...review, precedent: refreshPrecedent(review.precedent, current) };
}

export async function markDecision(issueKey, decision, accountId) {
  const key = checkIssueKey(issueKey);
  const review = await getReview(key);
  if (!review) throw new Error('There is no playbook review on this work item yet.');
  if (!['approved', 'escalated'].includes(decision)) throw new Error(`Unknown decision "${decision}".`);
  // The same decision twice (a double click, or a second person) changes nothing: no second move, note or label change.
  if (review.decision && review.decision.type === decision) return { ...review, repeated: true };
  const me = await getMyself().catch(() => null);
  let routing;
  if (decision === 'approved') {
    await updateLabels(key, [APPROVED_LABEL], [ESCALATED_LABEL]);
    routing = await routeRequest(key, 'approve');
  } else {
    await updateLabels(key, [ESCALATED_LABEL], [APPROVED_LABEL]);
    await setPriority(key, 'High');
    routing = await routeRequest(key, 'escalate', { assignSenior: true });
  }
  const updated = { ...review, decision: { type: decision, by: accountId, byName: (me && me.displayName) || null, at: new Date().toISOString(), routing } };
  await setIssueProperty(key, REVIEW_PROPERTY, updated);
  const what = decision === 'approved'
    ? ' with the suggested changes from the playbook review.'
    : ' for a senior review.';
  await addInternalComment(key, doc(paragraph(strong(decision === 'approved' ? 'Approved' : 'Escalated'), text(what), text(` ${routingLine(routing)}`))));
  return updated;
}
