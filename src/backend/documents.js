// Text extraction from attached files. Pure functions: no Forge imports, so they run in unit tests.
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TEXT_CHARS = 60000;

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function fileKind(filename = '', mimeType = '') {
  const name = filename.toLowerCase();
  if (mimeType === DOCX_MIME || name.endsWith('.docx')) return 'word';
  if (mimeType === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (mimeType.startsWith('text/plain') || name.endsWith('.txt')) return 'text';
  if (name.endsWith('.doc')) return 'old-word';
  return 'other';
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decodeXml(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] || m;
  });
}

export function tidyText(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Word (.docx): the body text lives in word/document.xml. Paragraphs are <w:p>, runs of text <w:t>.
export function extractDocxText(bytes) {
  let files;
  try {
    files = unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' });
  } catch (e) {
    throw new Error('The Word file could not be opened (it may be damaged or password protected).');
  }
  const xml = files['word/document.xml'];
  if (!xml) throw new Error('The Word file has no document body.');
  const body = strFromU8(xml);
  const text = body
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:(br|cr)\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, (m, t) => `\u0000${t}\u0001`)
    .replace(/<[^>]+>/g, '')
    .replace(/\u0000|\u0001/g, '');
  return tidyText(decodeXml(text));
}

// Builds a minimal .docx from paragraphs. Used for the invented sample attachments and in tests.
export function makeDocx(paragraphs) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = paragraphs
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>`)
    .join('');
  const files = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`),
  };
  return zipSync(files);
}

// PDF: uses the self-contained PDF.js build shipped by unpdf (no worker, no native modules).
export async function extractPdfText(bytes) {
  const { getDocument } = await import('unpdf/pdfjs');
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false });
  let pdf;
  try {
    pdf = await task.promise;
  } catch (e) {
    throw new Error('The PDF could not be opened (it may be damaged or password protected).');
  }
  try {
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n += 1) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      pages.push(content.items.map((i) => (i.str || '') + (i.hasEOL ? '\n' : '')).join(''));
      page.cleanup();
    }
    const clean = tidyText(pages.join('\n\n'));
    if (!clean) throw new Error(`The PDF has ${pdf.numPages} page(s) but no selectable text (it may be a scan). Ask for a Word file or pasted text.`);
    return clean;
  } finally {
    await task.destroy();
  }
}

export async function extractText(bytes, kind) {
  if (kind === 'word') return extractDocxText(bytes);
  if (kind === 'pdf') return extractPdfText(bytes);
  if (kind === 'text') return tidyText(new TextDecoder().decode(bytes));
  if (kind === 'old-word') throw new Error('Old .doc files are not supported. Ask for a .docx or PDF.');
  throw new Error('This file type is not read.');
}
