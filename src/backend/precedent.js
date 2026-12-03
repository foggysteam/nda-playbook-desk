// Precedent: how the team handled the same clause, and the same counterparty, on earlier requests.
// Pure functions (no Forge imports) so they can be unit tested.

const SUFFIXES = new Set(['ltd', 'limited', 'inc', 'incorporated', 'llc', 'llp', 'lp', 'plc', 'gmbh', 'ag', 'sa', 'sas', 'bv', 'nv', 'corp', 'corporation', 'co', 'company', 'pty', 'the']);

export function partyKey(name) {
  const words = String(name || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  while (words.length > 1 && SUFFIXES.has(words[words.length - 1])) words.pop();
  while (words.length > 1 && SUFFIXES.has(words[0])) words.shift();
  return words.join(' ');
}

export const DECISION_TITLE = { approved: 'Approved with changes', escalated: 'Escalated' };

function outcome(review) {
  const d = review && review.decision;
  if (!d) return { type: 'open', label: 'No decision yet', by: null, at: null };
  return { type: d.type, label: DECISION_TITLE[d.type] || d.type, by: d.byName || null, at: d.at || null };
}

const day = (iso) => (iso ? String(iso).slice(0, 10) : '');

// current: { issueKey, counterparty, items }; past: [{ key, review }]
export function buildPrecedent(current, past, { perClause = 3, perParty = 5 } = {}) {
  const myParty = partyKey(current.counterparty);
  const others = past
    .filter((p) => p.key !== current.issueKey && p.review && Array.isArray(p.review.items))
    .map((p) => ({ ...p, party: partyKey(p.review.counterparty), outcome: outcome(p.review) }));

  const sameCounterparty = myParty
    ? others
      .filter((p) => p.party && p.party === myParty)
      .sort((a, b) => String(b.review.reviewedAt).localeCompare(String(a.review.reviewedAt)))
      .slice(0, perParty)
      .map((p) => ({
        key: p.key,
        date: day(p.review.reviewedAt),
        risk: p.review.overallRisk,
        decision: p.outcome.label,
        decidedBy: p.outcome.by,
      }))
    : [];

  const byClause = {};
  for (const item of current.items) {
    if (item.position === 'standard') continue;
    const matches = [];
    for (const p of others) {
      const prev = p.review.items.find((i) => i.clauseId === item.clauseId);
      if (!prev || prev.position === 'standard') continue;
      matches.push({
        key: p.key,
        counterparty: p.review.counterparty || 'unknown party',
        sameParty: Boolean(myParty) && p.party === myParty,
        position: prev.position,
        samePosition: prev.position === item.position,
        found: prev.found || '',
        decision: p.outcome.label,
        decisionType: p.outcome.type,
        decidedBy: p.outcome.by,
        date: day(p.outcome.at || p.review.reviewedAt),
      });
    }
    matches.sort((a, b) => (Number(b.sameParty) - Number(a.sameParty))
      || (Number(b.decisionType !== 'open') - Number(a.decisionType !== 'open'))
      || (Number(b.samePosition) - Number(a.samePosition))
      || b.date.localeCompare(a.date));
    if (matches.length) byClause[item.clauseId] = matches.slice(0, perClause);
  }
  return { searched: others.length, sameCounterparty, byClause };
}

export function precedentLine(m) {
  const who = m.decidedBy ? ` by ${m.decidedBy}` : '';
  const when = m.date ? `, ${m.date}` : '';
  return `${m.key} (${m.counterparty}${when}): ${m.position}; ${m.decision}${m.decisionType === 'open' ? '' : who}`;
}

export function precedentKeys(precedent) {
  if (!precedent) return [];
  const keys = new Set((precedent.sameCounterparty || []).map((x) => x.key));
  for (const ms of Object.values(precedent.byClause || {})) for (const m of ms) keys.add(m.key);
  return [...keys].filter(Boolean).slice(0, 20);
}

// reviews: { [key]: the current stored review }. Keys missing from it keep what was stored.
export function refreshPrecedent(precedent, reviews) {
  if (!precedent) return precedent;
  const now = (key) => (reviews[key] ? outcome(reviews[key]) : null);
  const sameCounterparty = (precedent.sameCounterparty || []).map((x) => {
    const o = now(x.key);
    return o ? { ...x, decision: o.label, decidedBy: o.by } : x;
  });
  const byClause = {};
  for (const [id, ms] of Object.entries(precedent.byClause || {})) {
    byClause[id] = ms.map((m) => {
      const o = now(m.key);
      if (!o) return m;
      return { ...m, decision: o.label, decisionType: o.type, decidedBy: o.by, date: day(o.at || (reviews[m.key] && reviews[m.key].reviewedAt)) || m.date };
    });
  }
  return { ...precedent, sameCounterparty, byClause };
}
