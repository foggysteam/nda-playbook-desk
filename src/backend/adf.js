// Helpers for Atlassian Document Format (ADF): read rich text as plain text, and build comments.

export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  const children = (node.content || []).map(adfToText).join('');
  const blocks = ['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock', 'tableRow', 'rule'];
  if (blocks.includes(node.type)) return `${children}\n`;
  if (node.type === 'tableCell' || node.type === 'tableHeader') return `${children.trim()} | `;
  return children;
}

export const text = (t, marks) => (marks ? { type: 'text', text: String(t), marks } : { type: 'text', text: String(t) });
export const strong = (t) => text(t, [{ type: 'strong' }]);
export const paragraph = (...content) => ({ type: 'paragraph', content: content.filter(Boolean) });
export const heading = (level, t) => ({ type: 'heading', attrs: { level }, content: [text(t)] });

const cell = (type, t, bold) => ({
  type,
  content: [paragraph(t ? (bold ? strong(t) : text(t)) : text('-'))],
});

export function table(headers, rows) {
  return {
    type: 'table',
    attrs: { isNumberColumnEnabled: false, layout: 'default' },
    content: [
      { type: 'tableRow', content: headers.map((h) => cell('tableHeader', h, true)) },
      ...rows.map((r) => ({ type: 'tableRow', content: r.map((v, i) => cell('tableCell', v, i === 0)) })),
    ],
  };
}

export function panel(panelType, ...content) {
  return { type: 'panel', attrs: { panelType }, content };
}

export const doc = (...content) => ({ type: 'doc', version: 1, content: content.filter(Boolean) });

export function bulletList(lines) {
  return {
    type: 'bulletList',
    content: lines.map((l) => ({ type: 'listItem', content: [paragraph(...(Array.isArray(l) ? l : [text(l)]))] })),
  };
}
