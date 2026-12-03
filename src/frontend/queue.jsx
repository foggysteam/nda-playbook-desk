import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Text,
} from '@forge/react';
import { invoke, rovo, router } from '@forge/bridge';

const AGENT = { type: 'forge', agentKey: 'nda-playbook-agent', agentName: 'NDA Playbook Desk' };
const RISK = {
  high: { label: 'High risk', appearance: 'removed' },
  medium: { label: 'Medium risk', appearance: 'moved' },
  low: { label: 'Low risk', appearance: 'success' },
};

const head = {
  cells: [
    { key: 'request', content: 'Request' },
    { key: 'counterparty', content: 'Counterparty' },
    { key: 'risk', content: 'Result' },
    { key: 'decision', content: 'Decision' },
    { key: 'status', content: 'Status' },
    { key: 'assignee', content: 'Assignee' },
  ],
};

function Result({ row }) {
  if (!row.risk) return <Lozenge>Not checked</Lozenge>;
  return (
    <Inline space="space.050" shouldWrap>
      <Lozenge appearance={RISK[row.risk].appearance} isBold>{RISK[row.risk].label}</Lozenge>
      {row.escalate ? <Lozenge appearance="removed">Senior review</Lozenge> : null}
      {row.checks ? <Lozenge appearance="moved">{`${row.checks} check${row.checks === 1 ? '' : 's'}`}</Lozenge> : null}
    </Inline>
  );
}

const App = () => {
  const [state, setState] = useState({ loading: true });
  const [rovoOn, setRovoOn] = useState(true);

  const load = async () => {
    setState((s) => ({ ...s, loading: true }));
    const res = await invoke('getQueue');
    setState(res.ok ? { loading: false, ...res.data } : { loading: false, error: res.error });
  };
  useEffect(() => {
    load();
    rovo.isEnabled().then((on) => setRovoOn(Boolean(on))).catch(() => setRovoOn(true));
  }, []);

  const checkBatch = async () => {
    const keys = state.next.join(', ');
    await rovo.open({
      ...AGENT,
      prompt: `Check these NDA requests against our playbook and save all the reviews in one batch with save-reviews: ${keys}.`,
    });
  };

  if (state.loading && !state.rows) return <Spinner label="Loading NDA requests" />;
  if (state.error) return <SectionMessage appearance="error" title="Could not load the queue"><Text>{state.error}</Text></SectionMessage>;

  const { rows = [], summary, projects = [], hidden = [], next = [] } = state;
  if (!projects.length) {
    return (
      <SectionMessage
        appearance="information"
        title="Choose where NDA requests arrive"
        actions={[<Button key="s" onClick={() => router.navigate({ target: 'module', moduleKey: 'nda-playbook-settings' })}>Open settings</Button>]}
      >
        <Text>Add the Jira projects that hold NDA review requests on the NDA Playbook Desk settings page, or create the sample requests there.</Text>
      </SectionMessage>
    );
  }

  const tableRows = rows.map((r) => ({
    key: r.key,
    cells: [
      {
        key: 'request',
        content: (
          <Stack space="space.025" alignInline="start">
            <Button appearance="subtle" spacing="compact" onClick={() => router.open({ target: 'issue', issueKey: r.key })}>{r.key}</Button>
            <Text size="small">{r.summary}</Text>
          </Stack>
        ),
      },
      { key: 'counterparty', content: <Text>{r.counterparty || '-'}</Text> },
      { key: 'risk', content: <Result row={r} /> },
      { key: 'decision', content: r.decision ? <Lozenge appearance={r.decision === 'approved' ? 'success' : 'removed'}>{r.decision === 'approved' ? 'Approved' : 'Escalated'}</Lozenge> : <Text>-</Text> },
      { key: 'status', content: <Text>{r.status || '-'}</Text> },
      { key: 'assignee', content: <Text>{r.assignee || 'Unassigned'}</Text> },
    ],
  }));

  return (
    <Stack space="space.200">
      <Stack space="space.075">
        <Heading as="h2">NDA queue</Heading>
        <Text>{`${summary.total} open request(s) in ${projects.join(', ')}: ${summary.escalated} for senior review, ${summary.high} high, ${summary.medium} medium, ${summary.low} low, ${summary.unchecked} not checked, ${summary.decided} decided. Worst first.`}</Text>
      </Stack>
      {hidden.length ? (
        <SectionMessage appearance="warning" title={`You cannot see ${hidden.join(', ')}`}>
          <Text>{`The queue only lists requests you can open in Jira, so ${hidden.length === 1 ? 'this project is' : 'these projects are'} left out. Ask a Jira admin or the project's admin to add you to the project (for a service project, as an agent).`}</Text>
        </SectionMessage>
      ) : null}
      {!rovoOn ? <SectionMessage appearance="warning"><Text>Rovo is not turned on for this site, so requests cannot be checked from here.</Text></SectionMessage> : null}
      <Box>
        <Inline space="space.100" alignBlock="center" shouldWrap>
          {rovoOn && next.length ? (
            <Button appearance="rovo" onClick={checkBatch}>{`Check ${next.length} unchecked request${next.length === 1 ? '' : 's'} with Rovo`}</Button>
          ) : null}
          {rovoOn && next.length ? <Text size="small" color="color.text.subtle">{`One confirmation saves the whole batch (${next.join(', ')}). Batches hold up to 5.`}</Text> : null}
          {!next.length && rows.length ? <Text size="small" color="color.text.subtle">Every open request has been checked.</Text> : null}
          <Button appearance="subtle" onClick={load}>Refresh</Button>
        </Inline>
      </Box>
      <DynamicTable head={head} rows={tableRows} isLoading={state.loading} label="Open NDA requests, worst first" emptyView={<Text>No open requests.</Text>} />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
