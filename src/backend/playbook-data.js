// Playbook data and validation. Pure (no Forge imports) so tests can load it.

// Invented sample playbook for a mutual NDA, written for a fictional UK company.
// Not legal advice. Teams replace it with their own positions on the settings page.
export const SAMPLE_PLAYBOOK = {
  name: 'Sample mutual NDA playbook (invented)',
  clauses: [
    {
      id: 'definition',
      name: 'Definition of Confidential Information',
      standard: 'Information disclosed for the Purpose that is marked confidential or that a reasonable person would understand to be confidential.',
      fallback: 'Marked information only, provided oral disclosures are confirmed in writing within 30 days.',
      walkAway: 'All information of any kind, whether or not confidential, with no limit to the Purpose.',
      escalate: false,
      tripwires: ['whether or not marked', 'whether or not designated', 'of whatever nature'],
    },
    {
      id: 'exclusions',
      name: 'Standard exclusions',
      standard: 'Four exclusions: already public, already known to the recipient, independently developed, received lawfully from a third party.',
      fallback: 'Independent development exclusion only where supported by written records.',
      walkAway: 'No exclusions, or exclusions removed for information already in the public domain.',
      escalate: true,
      tripwires: ['notwithstanding the exclusions', 'no exclusions'],
    },
    {
      id: 'term',
      name: 'Duration of obligations',
      standard: '3 years from the date of disclosure.',
      fallback: 'Up to 5 years; trade secrets protected for as long as they remain trade secrets.',
      walkAway: 'Perpetual obligations for all information.',
      escalate: false,
      tripwires: ['perpetu*', 'indefinitely', 'shall not expire', 'without limit of time'],
    },
    {
      id: 'purpose',
      name: 'Permitted use (Purpose)',
      standard: 'Use only to evaluate and discuss the proposed relationship or deal. A narrowly described evaluation (for example "to evaluate a possible data partnership") is still standard.',
      fallback: 'Use may also cover performing or delivering a named pilot or project, not only evaluating it.',
      walkAway: 'Use in connection with the recipient\'s business generally, for any business purpose, or with no limit on purpose, even if a project is also mentioned.',
      escalate: true,
      tripwires: ['in connection with its business', 'any business purpose', 'any purpose whatsoever'],
    },
    {
      id: 'non-solicit',
      name: 'Non-solicitation of staff',
      standard: 'No non-solicitation clause in an NDA.',
      fallback: '12 months, limited to staff met during the discussions, with an exception for general job adverts.',
      walkAway: 'More than 12 months, or covering all staff, or a no-hire clause.',
      escalate: true,
      tripwires: ['solicit*', 'no-hire', 'hire or engage'],
    },
    {
      id: 'return',
      name: 'Return or destruction',
      standard: 'Return or destroy on written request, with a carve-out for automatic backups and copies kept to meet legal obligations.',
      fallback: 'Written confirmation of destruction on request.',
      walkAway: 'Certified destruction of every copy, including backups, within 5 days.',
      escalate: false,
      tripwires: ['certify destruction', 'certified destruction', 'including all copies held in backup'],
    },
    {
      id: 'law',
      name: 'Governing law and jurisdiction',
      standard: 'Law of England and Wales, exclusive jurisdiction of the courts of England and Wales.',
      fallback: 'Law of Scotland or Ireland, or England and Wales with non-exclusive jurisdiction.',
      walkAway: 'Any US state law, a jury trial waiver in their favour, or arbitration seated outside the UK.',
      escalate: true,
      tripwires: ['jury', 'arbitration', 'new york', 'delaware', 'california', 'texas'],
    },
    {
      id: 'remedies',
      name: 'Remedies and liability',
      standard: 'Both parties may seek injunctive relief. No indemnity and no liquidated damages.',
      fallback: 'Mutual indemnity for breach, capped at a fixed amount.',
      walkAway: 'Uncapped or one-way indemnity, or liquidated damages.',
      escalate: true,
      tripwires: ['liquidated damages', 'indemni*', 'penalty', 'uncapped', 'unlimited liability'],
    },
    {
      id: 'residuals',
      name: 'Residuals',
      standard: 'No residuals clause.',
      fallback: 'No acceptable fallback: any residuals clause goes to senior counsel.',
      walkAway: 'Any clause letting the recipient use information retained in unaided memory.',
      escalate: true,
      tripwires: ['residual*', 'unaided memory', 'retained in memory'],
    },
  ],
};

const TEXT_FIELDS = ['name', 'standard', 'fallback', 'walkAway'];

export function validatePlaybook(input) {
  if (!input || !Array.isArray(input.clauses)) throw new Error('The playbook must contain a list of clauses.');
  if (input.clauses.length === 0) throw new Error('The playbook needs at least one clause.');
  if (input.clauses.length > 30) throw new Error('A playbook can have at most 30 clauses.');
  const seen = new Set();
  const clauses = input.clauses.map((c, i) => {
    const out = { id: String(c.id || `clause-${i + 1}`).trim().slice(0, 40), escalate: Boolean(c.escalate) };
    for (const f of TEXT_FIELDS) {
      const v = String(c[f] || '').trim();
      if (!v) throw new Error(`Clause ${i + 1} is missing "${f}".`);
      out[f] = v.slice(0, 1000);
    }
    const words = Array.isArray(c.tripwires) ? c.tripwires : String(c.tripwires || '').split(',');
    out.tripwires = words.map((w) => String(w).trim().toLowerCase()).filter(Boolean).slice(0, 20).map((w) => w.slice(0, 60));
    if (seen.has(out.id)) throw new Error(`Two clauses share the id "${out.id}".`);
    seen.add(out.id);
    return out;
  });
  return { name: String(input.name || 'NDA playbook').trim().slice(0, 100), clauses };
}

export function playbookAsText(playbook) {
  return playbook.clauses
    .map((c) => [
      `Clause id: ${c.id}`,
      `Clause: ${c.name}`,
      `Standard position: ${c.standard}`,
      `Acceptable fallback: ${c.fallback}`,
      `Walk-away: ${c.walkAway}`,
      `Escalate to senior counsel if walk-away: ${c.escalate ? 'yes' : 'no'}`,
    ].join('\n'))
    .join('\n\n');
}
