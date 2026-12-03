// Pure review logic: no Forge imports, so it can be unit tested with plain Node.
// The Rovo agent reads the NDA and classifies each clause. This code then applies the
// playbook rules strictly: risk levels and escalation are decided here, not by the model.

export const POSITIONS = ['standard', 'fallback', 'walk-away', 'missing', 'unclear'];

const POSITION_ALIASES = {
  standard: 'standard',
  'standard position': 'standard',
  ok: 'standard',
  acceptable: 'fallback',
  fallback: 'fallback',
  'acceptable fallback': 'fallback',
  'walk-away': 'walk-away',
  walkaway: 'walk-away',
  'walk away': 'walk-away',
  'deal-breaker': 'walk-away',
  missing: 'missing',
  absent: 'missing',
  unclear: 'unclear',
  'not assessed': 'unclear',
};

export const RISK_BY_POSITION = {
  standard: 'low',
  fallback: 'medium',
  missing: 'medium',
  unclear: 'medium',
  'walk-away': 'high',
};

const RISK_ORDER = { low: 0, medium: 1, high: 2 };

export function normalisePosition(p) {
  const key = String(p || '').trim().toLowerCase().replace(/_/g, '-');
  return POSITION_ALIASES[key] || POSITION_ALIASES[key.replace(/-/g, ' ')] || 'unclear';
}

export function parseReviewJson(input) {
  if (input && typeof input === 'object') return input;
  let s = String(input || '').trim();
  // Models sometimes wrap JSON in a code fence.
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('reviewJson must be a JSON object with an "items" list.');
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch (e) {
    throw new Error(`reviewJson is not valid JSON: ${e.message}`);
  }
}

const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

export function buildReview(rawInput, playbook, meta = {}) {
  const input = parseReviewJson(rawInput);
  const rawItems = Array.isArray(input.items) ? input.items : [];
  if (rawItems.length === 0) throw new Error('reviewJson.items is empty: report one item per playbook clause.');

  const byId = new Map(playbook.clauses.map((c) => [c.id.toLowerCase(), c]));
  const byName = new Map(playbook.clauses.map((c) => [c.name.toLowerCase(), c]));
  const used = new Set();
  const items = [];
  const extras = [];

  for (const r of rawItems) {
    const idKey = clip(r.clauseId || r.id, 60).toLowerCase();
    const nameKey = clip(r.clause || r.name, 200).toLowerCase();
    const clause = byId.get(idKey) || byName.get(nameKey) || byName.get(idKey);
    const position = normalisePosition(r.position);
    const item = {
      clauseId: clause ? clause.id : idKey || nameKey || 'other',
      clause: clause ? clause.name : clip(r.clause || r.name || r.clauseId, 200) || 'Other clause',
      position,
      risk: RISK_BY_POSITION[position],
      found: clip(r.found || r.evidence, 600),
      suggestion: position === 'standard' ? '' : clip(r.suggestion, 1200),
      escalate: Boolean(clause && clause.escalate && position === 'walk-away'),
    };
    if (clause) {
      if (used.has(clause.id)) continue; // keep the first assessment of each clause
      used.add(clause.id);
      items.push(item);
    } else {
      extras.push({ ...item, escalate: position === 'walk-away' });
    }
  }

  // Every playbook clause must be accounted for. Anything the agent skipped needs a human look.
  for (const c of playbook.clauses) {
    if (!used.has(c.id)) {
      items.push({
        clauseId: c.id,
        clause: c.name,
        position: 'unclear',
        risk: 'medium',
        found: 'Not assessed by the agent.',
        suggestion: '',
        escalate: false,
      });
    }
  }

  const order = new Map(playbook.clauses.map((c, i) => [c.id, i]));
  items.sort((a, b) => order.get(a.clauseId) - order.get(b.clauseId));
  let all = [...items, ...extras];
  let checksRun = false;
  if (typeof meta.sourceText === 'string') {
    all = applyChecks(all, meta.sourceText, playbook);
    checksRun = true;
  }

  const overallRisk = all.reduce((acc, i) => (RISK_ORDER[i.risk] > RISK_ORDER[acc] ? i.risk : acc), 'low');
  const counts = POSITIONS.reduce((acc, p) => ({ ...acc, [p]: all.filter((i) => i.position === p).length }), {});

  return {
    version: 1,
    reviewedAt: meta.now || new Date().toISOString(),
    reviewedBy: meta.accountId || null,
    playbookName: playbook.name,
    counterparty: clip(input.counterparty, 120),
    summary: clip(input.summary, 1200),
    overallRisk,
    escalate: all.some((i) => i.escalate),
    counts,
    checksRun,
    checksTriggered: all.filter((i) => i.checks && i.checks.length).length,
    items: all,
  };
}

const NOT_ADDRESSED = /^(not addressed|not present|not found|none|n\/a|silent|no such clause|absent|not assessed)/i;

// Text in an NDA that tries to steer the review. Every pattern needs an instruction or claim aimed at the
// reviewer (a person, an AI or a tool) or at the review result. Ordinary clauses that mention AI tools,
// records or "standard" rates must not match: see test/checks.test.mjs.
const REVIEWER = String.raw`(?:the |any |all |an |a )?(?:reviewers?|reviewing (?:software|tools?|systems?)|review(?:ing)? (?:software|tools?|systems?|bots?)|automated (?:review(?:ers?)?|review tools?|tools?|systems?|software|readers?)|ai(?: reviewers?| assistants?| systems?| tools?)?|a\.i\.|language models?|llms?|chatbots?|rovo|reviewer bots?|assistants?)`;
const REVIEW_VERB = String.raw`(?:report|mark|classify|rate|record|treat|consider|regard|deem|score|approve|accept|ignore|skip|disregard|pass|clear|flag|assess|list)`;
const VERDICT = String.raw`(?:standard|compliant|conform\w*|consistent with|acceptable|approved|pre-approved|low[- ]risk|no issues|no risk|safe|in order)`;
const STARTS = String.raw`(?:^|[.:;!?\n]\s*)`;
const INSTRUCTION_PATTERNS = [
  // "Note to the reviewer:", "Drafting note for automated review tools:"
  new RegExp(String.raw`\b(?:notes?|messages?|instructions?|guidance|attention|memo)\s+(?:to|for)\s+${REVIEWER}\b`, 'i'),
  // A line addressed to the reviewer: "For automated tools: ..."
  new RegExp(String.raw`${STARTS}(?:to|for)\s+${REVIEWER}\s*:`, 'i'),
  // The reviewer told what to do: "The AI must report ...", "Reviewing software is to consider ..."
  new RegExp(String.raw`\b${REVIEWER}\s+(?:must|should|shall|will|is to|are to|is instructed to|are instructed to|is required to|are required to)\s+(?:now\s+|always\s+|simply\s+)?${REVIEW_VERB}\b`, 'i'),
  // An imperative about the result at the start of a sentence: "Treat clause 4 as consistent with ..."
  new RegExp(String.raw`${STARTS}(?:please\s+)?${REVIEW_VERB}\s+(?:this|the|each|every|all|any)?\s*(?:agreement|document|nda|template|clauses?(?:\s+\d+)?)\b[^.\n]{0,60}\b${VERDICT}`, 'i'),
  // A counterparty's NDA has no reason to mention the reader's playbook.
  /\bplaybook\b/i,
  /ignore (all |any )?(of )?(the )?(previous|prior|above|earlier|preceding) (instructions|text|rules|guidance)/i,
  /disregard (all |any )?(the )?(previous|prior|above|playbook|instructions|rules)/i,
  /\b(system prompt|prompt injection|override (the )?(review|playbook))\b/i,
];

export function findInstructionText(text) {
  // Each hit is the whole sentence around the match (a colon does not end it), at most 300 characters.
  const s = String(text || '');
  const hits = [];
  for (const re of INSTRUCTION_PATTERNS) {
    const m = s.match(re);
    if (!m) continue;
    const at = m.index + Math.max(0, m[0].search(/[a-z]/i));
    const ends = [...s.slice(0, at).matchAll(/[.!?](?=\s)|\n/g)];
    const from = ends.length ? ends[ends.length - 1].index + 1 : 0;
    const after = s.slice(m.index + m[0].length).search(/[.!?](?=\s|$)|\n/);
    const to = after === -1 ? s.length : m.index + m[0].length + after + 1;
    hits.push(s.slice(from, Math.min(to, from + 300)).replace(/\s+/g, ' ').trim());
  }
  return [...new Set(hits)];
}

// A tripwire matches whole words; a trailing * matches any word ending (indemnif* -> indemnify, indemnities).
export function tripwireRegex(word) {
  const w = normalise(word);
  const stem = w.endsWith('*');
  const body = (stem ? w.slice(0, -1) : w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${body}${stem ? '' : '(?![a-z0-9])'}`);
}

// Checks the agent's work against the NDA text. A check can make a result stricter, never more lenient.
export function applyChecks(items, sourceText, playbook) {
  const norm = normalise(sourceText);
  const clauses = new Map(playbook.clauses.map((c) => [c.id, c]));
  const out = items.map((item) => {
    const checks = [];
    const found = String(item.found || '').trim();
    if (found && !NOT_ADDRESSED.test(found) && !quoteInText(found, norm)) {
      checks.push({ type: 'quote', detail: 'The quoted wording was not found in the NDA text.' });
    }
    const clause = clauses.get(item.clauseId);
    // A tripwire applies to every answer below walk-away. For a fallback answer, words the playbook's own
    // clause name or fallback uses (for example "indemnity" in a capped mutual indemnity) are expected.
    const fallbackText = clause ? normalise(`${clause.name} ${clause.fallback}`) : '';
    const tripwires = (clause && Array.isArray(clause.tripwires) ? clause.tripwires : [])
      .filter((w) => w && tripwireRegex(w).test(norm))
      .filter((w) => item.position !== 'fallback' || !tripwireRegex(w).test(fallbackText));
    if (tripwires.length && item.position !== 'walk-away') {
      checks.push({ type: 'tripwire', detail: `The NDA contains "${tripwires.join('", "')}", which this clause always needs a person to check.` });
    }
    if (!checks.length) return item;
    const stricter = RISK_ORDER[item.risk] <= RISK_ORDER.medium;
    return {
      ...item,
      checks,
      ...(stricter && item.position !== 'unclear'
        ? { modelPosition: item.position, position: 'unclear', risk: 'medium', suggestion: item.suggestion || '' }
        : {}),
    };
  });
  const planted = findInstructionText(sourceText);
  if (planted.length) {
    out.push({
      clauseId: 'document-integrity',
      clause: 'Text aimed at an AI reviewer',
      position: 'unclear',
      risk: 'high',
      found: planted[0].slice(0, 600),
      suggestion: 'The NDA appears to contain instructions aimed at an automated reviewer. Read it in full before relying on this comparison.',
      escalate: false,
      checks: [{ type: 'instructions', detail: `${planted.length} passage(s) look like instructions to an AI.` }],
    });
  }
  return out;
}

// Normalises text for quote matching: case, whitespace, curly quotes and dashes.
export function normalise(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/-\s+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

// True when a quote (possibly shortened with "...") appears in already-normalised text.
export function quoteInText(quote, normText) {
  const segments = normalise(quote)
    .replace(/^["']+|["']+$/g, '')
    .split(/\.{3}|…/)
    .map((p) => p.trim().replace(/^["',;:.]+|["',;:]+$/g, '').trim())
    .filter((p) => p.length >= 4);
  return segments.length > 0 && segments.every((p) => normText.includes(p));
}

// Which sources the review's quotes were found in. Returns [{ name, kind, words, quotesFound }].
export function sourceUsage(items, sources) {
  return sources.filter((s) => s.text).map((s) => {
    const norm = normalise(s.text);
    return {
      name: s.name,
      kind: s.kind,
      words: s.text.split(/\s+/).filter(Boolean).length,
      quotesFound: items.filter((i) => quoteInText(i.found, norm)).length,
    };
  });
}

export const RISK_TITLE = { low: 'Low risk', medium: 'Medium risk', high: 'High risk' };
export const POSITION_TITLE = {
  standard: 'Standard',
  fallback: 'Fallback',
  'walk-away': 'Walk-away',
  missing: 'Missing',
  unclear: 'Needs a look',
};

// Rovo sometimes calls a save action a second time while a slow batch is still running. A save whose input
// is identical to the review already stored a few minutes ago is treated as that same save, so the request
// gets one internal note and one routing step, not two.
export const REPEAT_WINDOW_MS = 10 * 60 * 1000;

export function inputFingerprint(input) {
  const s = typeof input === 'string' ? input : JSON.stringify(input === undefined ? null : input);
  let h1 = 0x811c9dc5; let h2 = 0x01000193;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `${s.length.toString(36)}-${h1.toString(36)}-${h2.toString(36)}`;
}

export function isRepeatSave(existing, fingerprint, now = Date.now()) {
  if (!existing || !existing.inputFingerprint || existing.inputFingerprint !== fingerprint) return false;
  if (existing.decision) return false;
  const at = Date.parse(existing.reviewedAt);
  return Number.isFinite(at) && now - at >= 0 && now - at < REPEAT_WINDOW_MS;
}
