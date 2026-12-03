import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Inline, LoadingButton, Lozenge, SectionMessage, Spinner, Stack, Text, Toggle, Label,
} from '@forge/react';
import { invoke, rovo } from '@forge/bridge';

const AGENT = { type: 'forge', agentKey: 'nda-playbook-agent', agentName: 'NDA Playbook Desk' };

const RISK = {
  low: { label: 'Low risk', appearance: 'success' },
  medium: { label: 'Medium risk', appearance: 'moved' },
  high: { label: 'High risk', appearance: 'removed' },
};
const POSITION = {
  standard: { label: 'Standard', appearance: 'success' },
  fallback: { label: 'Fallback', appearance: 'moved' },
  missing: { label: 'Missing', appearance: 'moved' },
  unclear: { label: 'Needs a look', appearance: 'default' },
  'walk-away': { label: 'Walk-away', appearance: 'removed' },
};
const ORDER = { 'walk-away': 0, missing: 1, unclear: 2, fallback: 3, standard: 4 };

const cardStyle = {
  borderRadius: 'border.radius',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
};

function sourceLine(review) {
  const src = review.sources;
  if (!src) return 'request description';
  if (src.used && src.used.length) return src.used.map((u) => u.name).join(', ');
  const readable = (src.read || []).filter((r) => !r.error).map((r) => r.name);
  return readable.length ? `${readable.join(', ')} (quotes not matched)` : 'no readable source';
}

function ClauseCard({ item, precedent }) {
  const pos = POSITION[item.position] || POSITION.unclear;
  return (
    <Box padding="space.150" xcss={cardStyle}>
      <Stack space="space.075">
        <Inline space="space.075" alignBlock="center" shouldWrap>
          <Text weight="semibold">{item.clause}</Text>
          <Lozenge appearance={pos.appearance}>{pos.label}</Lozenge>
          {item.escalate ? <Lozenge appearance="removed" isBold>Senior counsel</Lozenge> : null}
        </Inline>
        {item.found ? <Text color="color.text.subtle">{`NDA: ${item.found}`}</Text> : null}
        {(item.checks || []).map((c) => (
          <Text key={c.type} size="small" color="color.text.warning">
            {`Check: ${c.detail}${item.modelPosition ? ` The agent said ${item.modelPosition}.` : ''}`}
          </Text>
        ))}
        {item.suggestion ? <Text>{`Suggested: ${item.suggestion}`}</Text> : null}
        {(precedent || []).map((m) => (
          <Text key={m.key} size="small" color="color.text.subtlest">
            {`Before: ${m.key} ${m.counterparty}${m.date ? `, ${m.date}` : ''}: ${m.position}; ${m.decision}${m.decidedBy && m.decisionType !== 'open' ? ` by ${m.decidedBy}` : ''}`}
          </Text>
        ))}
      </Stack>
    </Box>
  );
}

function Review({ review }) {
  const [showAll, setShowAll] = useState(false);
  const sorted = [...review.items].sort((a, b) => ORDER[a.position] - ORDER[b.position]);
  const flagged = sorted.filter((i) => i.position !== 'standard');
  const standard = sorted.filter((i) => i.position === 'standard');
  const risk = RISK[review.overallRisk] || RISK.medium;
  return (
    <Stack space="space.150">
      <Inline space="space.075" alignBlock="center" shouldWrap>
        <Lozenge appearance={risk.appearance} isBold>{risk.label}</Lozenge>
        {review.escalate ? <Lozenge appearance="removed">Senior counsel</Lozenge> : null}
        {review.decision ? (
          <Lozenge appearance={review.decision.type === 'approved' ? 'success' : 'removed'} isBold>
            {review.decision.type === 'approved' ? 'Approved' : 'Escalated'}
          </Lozenge>
        ) : null}
      </Inline>
      <Text size="small" color="color.text.subtlest">
        {`Checked ${new Date(review.reviewedAt).toLocaleString()} against "${review.playbookName}". ${flagged.length} of ${review.items.length} clauses differ from the standard.`}
      </Text>
      {review.summary ? <Text>{review.summary}</Text> : null}
      <Text size="small" color="color.text.subtle">{`Read from: ${sourceLine(review)}`}</Text>
      {(review.decision && review.decision.routing) || review.routing ? (
        <Text size="small" color="color.text.subtle">
          {`Routing: ${[((review.decision && review.decision.routing) || review.routing).assignNote, ((review.decision && review.decision.routing) || review.routing).statusNote].filter(Boolean).join(' ')}`}
        </Text>
      ) : null}
      {review.precedent ? (
        <Text size="small" color="color.text.subtle">
          {review.precedent.sameCounterparty && review.precedent.sameCounterparty.length
            ? `Earlier NDAs with this counterparty: ${review.precedent.sameCounterparty.map((s) => `${s.key} (${s.decision})`).join(', ')}`
            : `No earlier NDA with this counterparty (${review.precedent.searched} earlier reviews searched).`}
        </Text>
      ) : null}
      {flagged.length === 0 ? (
        <SectionMessage appearance="success"><Text>Every clause matches the standard position.</Text></SectionMessage>
      ) : flagged.map((i) => <ClauseCard key={i.clauseId} item={i} precedent={review.precedent && review.precedent.byClause && review.precedent.byClause[i.clauseId]} />)}
      {standard.length > 0 && flagged.length > 0 ? (
        <Inline space="space.075" alignBlock="center">
          <Toggle id="show-standard" isChecked={showAll} onChange={() => setShowAll(!showAll)} />
          <Label labelFor="show-standard">{`Show the ${standard.length} clauses that match the standard`}</Label>
        </Inline>
      ) : null}
      {showAll || flagged.length === 0 ? standard.map((i) => <ClauseCard key={i.clauseId} item={i} />) : null}
    </Stack>
  );
}

const App = () => {
  const [state, setState] = useState({ loading: true });
  const [busy, setBusy] = useState(null);
  const [rovoOn, setRovoOn] = useState(true);

  const load = async () => {
    const res = await invoke('getReview');
    setState(res.ok ? { loading: false, ...res.data } : { loading: false, error: res.error });
  };
  useEffect(() => {
    load();
    rovo.isEnabled().then((on) => setRovoOn(Boolean(on))).catch(() => setRovoOn(true));
  }, []);

  const askRovo = async (rerun) => {
    const prompt = `${rerun ? 'Check again: ' : ''}check the NDA in ${state.issueKey} against our playbook and save the review.`;
    try {
      await rovo.open({ ...AGENT, prompt });
    } catch (e) {
      setState((s) => ({ ...s, error: `Could not open Rovo: ${e.message || e}` }));
    }
  };

  const [done, setDone] = useState(null);

  const decide = async (decision) => {
    setBusy(decision);
    setDone(null);
    const res = await invoke('decide', { decision });
    setBusy(null);
    if (!res.ok) return setState((s) => ({ ...s, error: res.error }));
    const { repeated, ...review } = res.data;
    setState((s) => ({ ...s, review, error: null }));
    const d = review.decision || {};
    const what = d.type === 'approved' ? 'Approved' : 'Escalated';
    const routing = d.routing ? [d.routing.assignNote, d.routing.statusNote].filter(Boolean).join(' ') : '';
    return setDone(repeated
      ? { appearance: 'information', text: `Already ${what.toLowerCase()}${d.byName ? ` by ${d.byName}` : ''}. Nothing was changed.` }
      : { appearance: 'success', text: `${what}. An internal note was added.${routing ? ` ${routing}` : ''} Refresh the page to see the new status in Jira.` });
  };

  if (state.loading) return <Spinner label="Loading review" />;

  const { review, error } = state;
  return (
    <Stack space="space.200">
      {error ? <SectionMessage appearance="error" title="Something went wrong"><Text>{error}</Text></SectionMessage> : null}
      {!rovoOn ? (
        <SectionMessage appearance="warning" title="Rovo is not turned on for this site">
          <Text>NDA Playbook Desk uses a Rovo agent to read the NDA. An organization admin can turn on Rovo in Atlassian Administration. Saved reviews still show here.</Text>
        </SectionMessage>
      ) : null}
      {review ? <Review review={review} /> : (
        <SectionMessage appearance="information" title="Not checked yet">
          <Text>Ask the NDA Playbook Desk agent to compare this NDA with your team's playbook. It adds an internal note with every clause, sets a risk label and flags walk-away terms for senior counsel.</Text>
        </SectionMessage>
      )}
      {done ? <SectionMessage appearance={done.appearance}><Text>{done.text}</Text></SectionMessage> : null}
      <Inline space="space.100" shouldWrap>
        {rovoOn ? (
          <Button appearance={review ? 'default' : 'rovo'} onClick={() => askRovo(Boolean(review))}>
            {review ? 'Check again with Rovo' : 'Check with Rovo'}
          </Button>
        ) : null}
        {review && !(review.decision && review.decision.type === 'approved') ? (
          <LoadingButton appearance="primary" isLoading={busy === 'approved'} isDisabled={Boolean(busy)} onClick={() => decide('approved')}>
            Approve with suggested changes
          </LoadingButton>
        ) : null}
        {review && !(review.decision && review.decision.type === 'escalated') ? (
          <LoadingButton appearance="warning" isLoading={busy === 'escalated'} isDisabled={Boolean(busy)} onClick={() => decide('escalated')}>
            Escalate
          </LoadingButton>
        ) : null}
        <Button appearance="subtle" onClick={() => { setDone(null); load(); }}>Refresh</Button>
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
