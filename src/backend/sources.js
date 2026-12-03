// Collects the NDA text a request carries: the description first, then readable attachments.
import { getIssue, downloadAttachment } from './jira';
import { fileKind, extractText, MAX_FILE_BYTES, MAX_TEXT_CHARS } from './documents';

const MAX_ATTACHMENTS = 3;
const KIND_LABEL = { description: 'request description', word: 'Word file', pdf: 'PDF', text: 'text file' };

export const wordCount = (t) => (t ? t.split(/\s+/).filter(Boolean).length : 0);

export async function getNdaSources(issueKey) {
  const issue = await getIssue(issueKey);
  const sources = [];
  if (issue.text) sources.push({ name: 'Request description', kind: 'description', text: issue.text.slice(0, MAX_TEXT_CHARS) });

  const candidates = issue.attachments
    .map((a) => ({ ...a, kind: fileKind(a.filename, a.mimeType) }))
    .filter((a) => a.kind !== 'other')
    .sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')));

  for (const a of candidates.slice(0, MAX_ATTACHMENTS)) {
    if (a.size > MAX_FILE_BYTES) {
      sources.push({ name: a.filename, kind: a.kind, error: `larger than ${MAX_FILE_BYTES / 1024 / 1024} MB, not read` });
      continue;
    }
    try {
      const bytes = await downloadAttachment(a.id);
      const text = await extractText(bytes, a.kind);
      sources.push({ name: a.filename, kind: a.kind, text: text.slice(0, MAX_TEXT_CHARS), truncated: text.length > MAX_TEXT_CHARS });
    } catch (e) {
      sources.push({ name: a.filename, kind: a.kind, error: e.message });
    }
  }
  const skipped = candidates.length > MAX_ATTACHMENTS ? candidates.length - MAX_ATTACHMENTS : 0;
  return { issue, sources, skipped, otherFiles: issue.attachments.filter((a) => fileKind(a.filename, a.mimeType) === 'other').map((a) => a.filename) };
}

export function describeSource(s) {
  const label = KIND_LABEL[s.kind] || s.kind;
  if (s.error) return `${s.name} (${label}): not read, ${s.error}`;
  return `${s.name} (${label}, ${wordCount(s.text)} words${s.truncated ? ', cut to the first 60,000 characters' : ''})`;
}
