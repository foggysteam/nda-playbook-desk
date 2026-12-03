// Picks which workflow transition to use. Pure (no Forge imports) so it can be unit tested.

export const STATUS_PREFERENCES = {
  review: { names: ['in review by legal', 'in review', 'under review', 'in progress', 'work in progress'], category: 'indeterminate', onlyFromNew: true },
  escalate: { names: ['escalated', 'waiting for approval', 'in review by legal', 'in review', 'under review', 'in progress', 'work in progress'], category: 'indeterminate', onlyFromNew: true },
  approve: { names: ['with other party', 'approved', 'resolved', 'done', 'completed', 'closed'], category: 'done', onlyFromNew: false },
};

// transitions: [{ id, name, to: { name, statusCategory: { key } }, fields }]
export function pickTransition(transitions, purpose, currentCategory) {
  const pref = STATUS_PREFERENCES[purpose];
  if (!pref) throw new Error(`Unknown routing purpose "${purpose}".`);
  if (pref.onlyFromNew && currentCategory && currentCategory !== 'new') return { skip: 'already in progress' };
  const usable = (transitions || []).filter((t) => {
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
