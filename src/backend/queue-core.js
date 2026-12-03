// Queue ordering and batch parsing. Pure (no Forge imports) so they can be unit tested.
import { parseReviewJson } from './review-core.js';

export const MAX_BATCH = 5;
const KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

// Worst first: escalated and undecided, then high, medium, not yet checked, low, then decided.
export function queueRank(row) {
  const r = row.review;
  if (!r) return 3;
  if (r.decision) return 6;
  if (r.escalate) return 0;
  return { high: 1, medium: 2, low: 4 }[r.overallRisk] ?? 3;
}

export function orderQueue(rows) {
  return [...rows].sort((a, b) => (queueRank(a) - queueRank(b))
    || String(a.created || '').localeCompare(String(b.created || '')));
}

export function summariseQueue(rows) {
  const s = { total: rows.length, unchecked: 0, escalated: 0, high: 0, medium: 0, low: 0, decided: 0 };
  for (const row of rows) {
    const r = row.review;
    if (!r) s.unchecked += 1;
    else if (r.decision) s.decided += 1;
    else {
      if (r.escalate) s.escalated += 1;
      s[r.overallRisk] += 1;
    }
  }
  return s;
}

// reviewsJson: an array (or { reviews: [...] }) of { issueKey, counterparty, summary, items }.
export function parseBatch(input) {
  let parsed = input;
  if (typeof input === 'string') {
    const s = input.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    try {
      parsed = JSON.parse(s);
    } catch (e) {
      throw new Error(`reviewsJson is not valid JSON: ${e.message}`);
    }
  }
  const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.reviews) ? parsed.reviews : null;
  if (!list || list.length === 0) throw new Error('reviewsJson must be a non-empty JSON array of reviews.');
  if (list.length > MAX_BATCH) throw new Error(`At most ${MAX_BATCH} reviews can be saved in one batch; split the rest into another batch.`);
  const seen = new Set();
  return list.map((r, n) => {
    const key = String((r && (r.issueKey || r.key)) || '').trim().toUpperCase();
    if (!KEY_RE.test(key)) throw new Error(`Review ${n + 1} has no valid issueKey.`);
    if (seen.has(key)) throw new Error(`${key} appears twice in the batch.`);
    seen.add(key);
    return { key, review: parseReviewJson(r) };
  });
}

export function nextBatch(rows, size = MAX_BATCH) {
  return orderQueue(rows).filter((r) => !r.review).slice(0, size).map((r) => r.key);
}
