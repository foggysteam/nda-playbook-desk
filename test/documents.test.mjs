import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractDocxText, makeDocx, extractPdfText, fileKind, extractText } from '../src/backend/documents.js';

test('Word: text survives a round trip, special characters decoded', () => {
  const bytes = makeDocx(['1. Term: three (3) years.', 'Governing law: England & Wales <exclusive>.']);
  const text = extractDocxText(bytes);
  assert.match(text, /1\. Term: three \(3\) years\./);
  assert.match(text, /England & Wales <exclusive>\./);
  assert.equal(text.split('\n').length, 2);
});

test('Word: a damaged file gives a clear error', () => {
  assert.throws(() => extractDocxText(new Uint8Array([1, 2, 3, 4])), /could not be opened/);
});

test('PDF: text from both pages is extracted', async () => {
  const bytes = readFileSync(new URL('./fixtures/sample-nda.pdf', import.meta.url));
  const text = await extractPdfText(bytes);
  assert.match(text, /five \(5\) years/);
  assert.match(text, /State of New York/);
  assert.match(text, /unaided memory/);
});

test('file kinds', () => {
  assert.equal(fileKind('NDA.DOCX'), 'word');
  assert.equal(fileKind('x', 'application/pdf'), 'pdf');
  assert.equal(fileKind('old.doc'), 'old-word');
  assert.equal(fileKind('logo.png', 'image/png'), 'other');
});

test('old .doc files are refused with a reason', async () => {
  await assert.rejects(() => extractText(new Uint8Array(), 'old-word'), /\.docx or PDF/);
});
