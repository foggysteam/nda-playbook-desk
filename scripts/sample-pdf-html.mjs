// Writes the HTML used to print the invented sample PDF (run: node scripts/sample-pdf-html.mjs out.html).
import { writeFileSync } from 'node:fs';
import { SAMPLE_REQUESTS } from '../src/backend/sample-requests.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pdf = SAMPLE_REQUESTS.find((r) => r.format === 'pdf');
const [title, ...rest] = pdf.paragraphs;
const html = `<html><head><meta charset="utf-8"><style>
body{font-family:Georgia,serif;font-size:11pt;line-height:1.45;margin:2.2cm}
h1{font-size:14pt;text-align:center;margin-bottom:1.2em} p{margin:0 0 .8em;text-align:justify}
</style></head><body><h1>${esc(title)}</h1>${rest.map((p) => `<p>${esc(p)}</p>`).join('')}
<p style="margin-top:2em;color:#666;font-size:9pt">Invented sample document for software testing.</p></body></html>`;
writeFileSync(process.argv[2], html);
console.log(`${pdf.filename}: ${rest.length} paragraphs`);
