import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Checkbox, Heading, Inline, Label, LoadingButton, SectionMessage, Spinner, Stack, Text, TextArea, Textfield, UserPicker,
} from '@forge/react';
import { invoke, rovo } from '@forge/bridge';

const FIELDS = [
  { key: 'name', label: 'Clause', rows: 1 },
  { key: 'standard', label: 'Standard position', rows: 2 },
  { key: 'fallback', label: 'Acceptable fallback', rows: 2 },
  { key: 'walkAway', label: 'Walk-away', rows: 2 },
  { key: 'tripwires', label: 'Words that always need a person (comma separated). If one appears in the NDA, any result below walk-away becomes "Needs a look" (a fallback answer stays when the fallback text above uses the word).', rows: 1 },
];

const blankClause = (n) => ({ id: `clause-${Date.now()}-${n}`, name: '', standard: '', fallback: '', walkAway: '', tripwires: '', escalate: false });
const fieldValue = (c, key) => (Array.isArray(c[key]) ? c[key].join(', ') : (c[key] || ''));

const App = () => {
  const [loading, setLoading] = useState(true);
  const [playbook, setPlaybook] = useState(null);
  const [isSample, setIsSample] = useState(true);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(null);
  const [settings, setSettings] = useState(null);
  const [rovoOn, setRovoOn] = useState(true);
  // Text fields are uncontrolled (defaultValue): a controlled field round-trips every keystroke through the
  // bridge and loses characters or jumps the cursor when typing fast. formVersion remounts them when a fresh
  // copy arrives from the server (load, reset, save).
  const [formVersion, setFormVersion] = useState(0);

  const apply = (res, okText) => {
    if (!res.ok) return setMsg({ appearance: 'error', text: res.error });
    if (res.data.playbook) {
      setPlaybook(res.data.playbook);
      setIsSample(res.data.isSample);
      setFormVersion((v) => v + 1);
    }
    if (okText) setMsg({ appearance: 'success', text: okText });
    return null;
  };

  useEffect(() => {
    invoke('getPlaybook').then((res) => { apply(res); setLoading(false); });
    invoke('getSettings').then((res) => { if (res.ok) setSettings(res.data); });
    rovo.isEnabled().then((on) => setRovoOn(Boolean(on))).catch(() => setRovoOn(true));
  }, []);

  const setField = (i, key, value) => setPlaybook((p) => ({
    ...p,
    clauses: p.clauses.map((c, n) => (n === i ? { ...c, [key]: value } : c)),
  }));

  const run = async (name, call, payload, okText) => {
    setBusy(name);
    setMsg(null);
    const res = await invoke(call, payload);
    setBusy(null);
    return apply(res, typeof okText === 'function' ? (res.ok ? okText(res.data) : null) : okText);
  };

  const saveRouting = async () => {
    setBusy('settings');
    setMsg(null);
    const res = await invoke('saveSettings', { settings });
    setBusy(null);
    if (!res.ok) return setMsg({ appearance: 'error', text: res.error });
    setSettings(res.data);
    setFormVersion((v) => v + 1);
    return setMsg({ appearance: 'success', text: res.data.seniorReviewerId ? `Routing saved. Escalations go to ${res.data.seniorReviewerName || 'the chosen person'}.` : 'Routing saved. No senior reviewer set: escalations are labelled but not assigned.' });
  };

  if (loading) return <Spinner label="Loading playbook" />;

  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading as="h2">NDA Playbook Desk</Heading>
        <Text>Your team's positions for each NDA clause. The Rovo agent checks every NDA request against this playbook: standard is fine, fallback is acceptable, walk-away is not. Walk-away on a clause marked for escalation assigns the request to the senior reviewer set under Routing.</Text>
      </Stack>

      {msg ? <SectionMessage appearance={msg.appearance}><Text>{msg.text}</Text></SectionMessage> : null}
      {!rovoOn ? (
        <SectionMessage appearance="warning" title="Rovo is not turned on for this site">
          <Text>You can set up the playbook and routing and create the sample requests here, but checking an NDA needs Rovo: the NDA Playbook Desk agent does the reading. An organization admin can turn on Rovo in Atlassian Administration.</Text>
        </SectionMessage>
      ) : null}

      <SectionMessage appearance="discovery" title="Try it with sample data">
        <Text>Adds nine invented NDA review requests (two to three pages each; some as Word or PDF attachments, one with planted text aimed at an AI, and two from the same counterparty) to the first project listed under "Projects with NDA requests" below. If you have no suitable project, create one in Jira first: a Jira Service Management legal project works best, but any Jira project works. Then open the NDA queue from the Apps menu and click "Check with Rovo".</Text>
        <Box paddingBlockStart="space.100">
          <LoadingButton
            appearance="primary"
            isLoading={busy === 'sample'}
            onClick={() => run('sample', 'createSampleData', {}, (d) => (
              d.created.length
                ? `Created ${d.created.join(', ')} in project ${d.projectKey}${d.projectCreated ? ` (new ${d.projectType} project)` : ''}.`
                : `Sample requests already exist in ${d.projectKey}. Nothing new created.`
            ))}
          >
            Create sample requests
          </LoadingButton>
        </Box>
      </SectionMessage>

      <Stack space="space.150">
        <Heading as="h3">Routing</Heading>
        <Text>When a request is escalated (by the agent, for a walk-away on a clause marked for escalation, or by the Escalate button), it is assigned to the senior reviewer, who gets Jira's normal assignment notification.</Text>
        {settings ? (
          <Stack space="space.100">
            <UserPicker
              label="Senior reviewer"
              name="seniorReviewer"
              placeholder="Choose a person"
              defaultValue={settings.seniorReviewerId || undefined}
              onChange={(u) => setSettings((x) => ({ ...x, seniorReviewerId: u && u.id ? u.id : null }))}
            />
            <Box>
              <Label labelFor="nda-projects">Projects with NDA requests (keys, comma separated). The NDA queue page lists their open requests.</Label>
              <Textfield
                id="nda-projects"
                key={`projects-${formVersion}`}
                defaultValue={Array.isArray(settings.ndaProjects) ? settings.ndaProjects.join(', ') : (settings.ndaProjects || '')}
                onChange={(e) => setSettings((x) => ({ ...x, ndaProjects: e.target.value }))}
              />
            </Box>
            <Checkbox
              label="Move requests through the workflow: a checked request goes to an in-review status, Approve moves it on (for example to With Other Party), Escalate starts the review if it has not started."
              isChecked={settings.moveStatus !== false}
              onChange={(e) => setSettings((x) => ({ ...x, moveStatus: e.target.checked }))}
            />
            <Box>
              <LoadingButton appearance="primary" isLoading={busy === 'settings'} onClick={saveRouting}>Save routing</LoadingButton>
            </Box>
          </Stack>
        ) : <Spinner size="small" label="Loading routing settings" />}
      </Stack>

      <Inline spread="space-between" alignBlock="center">
        <Heading as="h3">{isSample ? 'Playbook (sample, not yet saved)' : 'Playbook'}</Heading>
        <Inline space="space.100">
          <Button onClick={() => setPlaybook((p) => ({ ...p, clauses: [...p.clauses, blankClause(p.clauses.length)] }))}>Add clause</Button>
          <LoadingButton isLoading={busy === 'reset'} onClick={() => run('reset', 'resetPlaybook', {}, 'Playbook reset to the sample.')}>
            Reset to sample
          </LoadingButton>
          <LoadingButton appearance="primary" isLoading={busy === 'save'} onClick={() => run('save', 'savePlaybook', { playbook }, 'Playbook saved.')}>
            Save playbook
          </LoadingButton>
        </Inline>
      </Inline>

      <Box>
        <Label labelFor="playbook-name">Playbook name</Label>
        <Textfield id="playbook-name" key={`name-${formVersion}`} defaultValue={playbook.name} onChange={(e) => setPlaybook((p) => ({ ...p, name: e.target.value }))} />
      </Box>

      {playbook.clauses.map((c, i) => (
        <Box key={c.id} padding="space.200" backgroundColor="color.background.neutral.subtle" xcss={{ borderRadius: 'border.radius' }}>
          <Stack space="space.100">
            {FIELDS.map((f) => (
              <Box key={f.key}>
                <Label labelFor={`${c.id}-${f.key}`}>{f.label}</Label>
                {f.rows === 1 ? (
                  <Textfield id={`${c.id}-${f.key}`} key={`${formVersion}-${f.key}`} defaultValue={fieldValue(c, f.key)} onChange={(e) => setField(i, f.key, e.target.value)} />
                ) : (
                  <TextArea id={`${c.id}-${f.key}`} key={`${formVersion}-${f.key}`} defaultValue={c[f.key]} minimumRows={f.rows} onChange={(e) => setField(i, f.key, e.target.value)} />
                )}
              </Box>
            ))}
            <Inline spread="space-between" alignBlock="center">
              <Checkbox
                label="Escalate to senior counsel when the NDA hits the walk-away position"
                isChecked={Boolean(c.escalate)}
                onChange={(e) => setField(i, 'escalate', e.target.checked)}
              />
              <Button appearance="subtle" onClick={() => setPlaybook((p) => ({ ...p, clauses: p.clauses.filter((_, n) => n !== i) }))}>
                Remove clause
              </Button>
            </Inline>
          </Stack>
        </Box>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
