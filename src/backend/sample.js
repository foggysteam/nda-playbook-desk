import { SAMPLE_REQUESTS } from './sample-requests';
import { doc, paragraph, text } from './adf';
import { addAttachment, createIssue, findProject, getIssueTypes, searchIssues } from './jira';
import { makeDocx } from './documents';
import { SAMPLE_PDF_BASE64 } from './sample-files';
import { getSettings } from './settings';

// Sample requests go into a project the admin already has (the first one listed under
// "Projects with NDA requests"), so the app does not need permission to create projects.
function pickIssueType(types) {
  const usable = types.filter((t) => !t.subtask);
  const prefer = ['Request a contract review', 'Review a contract', 'Get legal advice', 'Task', 'Service request', 'General request', 'Request'];
  for (const name of prefer) {
    const t = usable.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (t) return t;
  }
  return usable[0];
}

export async function createSampleData() {
  const settings = await getSettings();
  const projectKey = settings.ndaProjects[0];
  if (!projectKey) {
    throw new Error('Add a project key under "Projects with NDA requests" and save routing first. If you have no suitable project, create one in Jira (a Jira Service Management legal project works best; any Jira project works).');
  }
  const project = await findProject(projectKey);
  if (!project) throw new Error(`Project ${projectKey} was not found, or you cannot see it.`);
  const existing = await searchIssues(`project = "${projectKey}" AND labels = nda-sample`, ['summary']);
  const have = new Set(existing.map((i) => i.fields.summary));
  const issueType = pickIssueType(await getIssueTypes(project.id));
  if (!issueType) throw new Error('The sample project has no usable work type.');

  const createdKeys = [];
  for (const r of SAMPLE_REQUESTS) {
    if (have.has(r.summary)) continue;
    const fields = {
      project: { id: project.id },
      issuetype: { id: issueType.id },
      summary: r.summary,
      labels: ['nda-sample'],
      description: r.attachment
        ? doc(paragraph(text(r.ask)), paragraph(text('(Invented sample. The NDA is in the attached file.)')))
        : doc(
          paragraph(text(r.ask)),
          paragraph(text('--- NDA text (invented sample) ---')),
          ...r.body.split('\n\n').map((p) => paragraph(text(p))),
        ),
    };
    let res;
    try {
      res = await createIssue({ ...fields, priority: { name: 'Medium' } });
    } catch (e) {
      res = await createIssue(fields); // priority is not on every project's create screen
    }
    if (r.attachment) {
      const isWord = r.attachment.kind === 'word';
      const bytes = isWord ? makeDocx(r.body.split('\n\n')) : Uint8Array.from(Buffer.from(SAMPLE_PDF_BASE64, 'base64'));
      const mime = isWord ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf';
      await addAttachment(res.key, r.attachment.filename, bytes, mime);
    }
    createdKeys.push(res.key);
  }
  return {
    projectKey,
    projectCreated: false,
    projectType: project.projectTypeKey,
    created: createdKeys,
    alreadyThere: existing.length,
  };
}
