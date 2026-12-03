// Picks which workflow transition to use. Pure (no Forge imports) so it can be unit tested.

export const STATUS_PREFERENCES = {
  review: { names: ['in review by legal', 'in review', 'under review', 'in progress', 'work in progress'], category: 'indeterminate', onlyFromNew: true },
  escalate: { names: ['escalated', 'waiting for approval', 'in review by legal', 'in review', 'under review', 'in progress', 'work in progress'], category: 'indeterminate', onlyFromNew: true },
  approve: { names: ['with other party', 'approved', 'resolved', 'done', 'completed', 'closed'], category: 'done', onlyFromNew: false },
};

// Statuses that mean the request was dropped. The app never moves a request into one of these:
// an approval is not a cancellation, even when the workflow files both under "done".
export const NEGATIVE_STATUS = /cancel|declin|reject|won'?t|withdr[ae]w|obsolete|duplicate|abandon|lost|void/i;

// transitions: [{ id, name, to: { name, statusCategory: { key } }, fields }]
export function pickTransition(transitions, purpose, currentCategory, currentName) {
  const pref = STATUS_PREFERENCES[purpose];
  if (!pref) throw new Error(`Unknown routing purpose "${purpose}".`);
  if (pref.onlyFromNew && currentCategory && currentCategory !== 'new') return { skip: 'already in progress' };
  if (purpose === 'approve') {
    if (currentCategory === 'done') return { skip: 'already closed' };
    if (currentName && pref.names.includes(String(currentName).toLowerCase())) return { skip: 'already moved on' };
  }
  const usable = (transitions || []).filter((t) => !(t.to && NEGATIVE_STATUS.test(t.to.name))).filter((t) => {
    const required = Object.entries(t.fields || {}).filter(([, f]) => f.required && !f.hasDefaultValue);
    return required.every(([key, f]) => key === 'resolution' && Array.isArray(f.allowedValues) && f.allowedValues.length);
  });
  for (const name of pref.names) {
    const t = usable.find((x) => x.to && x.to.name.toLowerCase() === name);
    if (t) return { transition: t };
  }
  const byCategory = usable.find((x) => x.to && x.to.statusCategory && x.to.statusCategory.key === pref.category);
  if (byCategory) return { transition: byCategory };
  return { skip: 'no matching status in this workflow' };
}

export function resolutionFor(transition) {
  const f = transition.fields && transition.fields.resolution;
  if (!f || !f.required) return null;
  const values = f.allowedValues || [];
  const done = values.find((v) => /^(done|fixed|resolved|completed)$/i.test(v.name));
  return { name: (done || values[0]).name };
}
