import type { MailBlock, MailContent } from './mail-transport.port';

export interface MailBrand {
  /** A PNG of the P.R.I.S.M mark on a public origin. Mail clients do not show SVG. */
  logoUrl: string;
}

/** The brand palette from @prism/tokens, as literal hex: mail clients ignore CSS variables. */
const COLOR = {
  page: '#f6f5f3',
  surface: '#ffffff',
  line: '#e4e1dc',
  ink: '#171216',
  muted: '#5d5853',
  magenta: '#a3175a',
  orange: '#f06030',
  blue: '#40a0d0',
  tint: '#efede9',
} as const;
const FONT = "Manrope,'Segoe UI',Helvetica,Arial,sans-serif";
const HEADING_FONT = "Sora,'Segoe UI',Helvetica,Arial,sans-serif";
const FOOTER = 'Sent by P.R.I.S.M for PMCM Events Management. This is an automated message.';

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]!);
}

/**
 * Splits a plain-text notice into blocks: consecutive "- " lines become one list and every other line a
 * paragraph. Notices are written as plain text, so this is how a recap's lists survive into the layout.
 */
export function mailBlocksFromText(text: string): MailBlock[] {
  const blocks: MailBlock[] = [];
  for (const line of text.split('\n').map((value) => value.trim()).filter(Boolean)) {
    const item = /^[-•]\s+(.*)$/.exec(line)?.[1];
    const last = blocks[blocks.length - 1];
    if (item === undefined) blocks.push(line);
    else if (last && typeof last !== 'string') last.list.push(item);
    else blocks.push({ list: [item] });
  }
  return blocks;
}

/** A web address inside sender text; trailing sentence punctuation stays outside the link. */
const URL_IN_TEXT = /https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)]/g;

/** Escapes sender text and turns the web addresses in it into brand-coloured links. */
function richText(text: string) {
  let html = '';
  let last = 0;
  for (const match of text.matchAll(URL_IN_TEXT)) {
    const url = escapeHtml(match[0]);
    html += `${escapeHtml(text.slice(last, match.index))}<a href="${url}" target="_blank" style="color:${COLOR.magenta};font-weight:600;word-break:break-all">${url}</a>`;
    last = match.index + match[0].length;
  }
  return html + escapeHtml(text.slice(last));
}

function blockHtml(block: MailBlock) {
  if (typeof block === 'string') return `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${COLOR.ink}">${richText(block)}</p>`;
  const items = block.list.map((item) => `<li style="margin:0 0 6px">${richText(item)}</li>`).join('');
  return `<ul style="margin:0 0 14px;padding:0 0 0 20px;font-size:15px;line-height:1.55;color:${COLOR.ink}">${items}</ul>`;
}

function blockText(block: MailBlock) {
  return typeof block === 'string' ? block : block.list.map((item) => `- ${item}`).join('\n');
}

function buttonHtml(action: NonNullable<MailContent['action']>) {
  const href = escapeHtml(action.url);
  // A table cell carries the colour so Outlook, which ignores padding on links, still draws a button.
  return [
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 18px"><tr>',
    `<td bgcolor="${COLOR.magenta}" style="border-radius:8px;background:${COLOR.magenta}">`,
    `<a href="${href}" target="_blank" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:8px">${escapeHtml(action.label)}</a>`,
    '</td></tr></table>',
    `<p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:${COLOR.muted}">If the button does not open, copy this link into your browser:<br><a href="${href}" style="color:${COLOR.magenta};word-break:break-all">${href}</a></p>`,
  ].join('');
}

function codeHtml(code: string) {
  return `<p style="margin:4px 0 18px;padding:14px 18px;border-radius:8px;background:${COLOR.tint};font-family:Consolas,'Courier New',monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:${COLOR.ink};text-align:center">${escapeHtml(code)}</p>`;
}

/** The one P.R.I.S.M email layout: brand header, heading, body, optional code and button, footer. */
export function renderMail(content: MailContent, brand: MailBrand): { html: string; text: string } {
  const preview = content.preview ?? content.body.map(blockText).find(Boolean) ?? content.heading;
  const html = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">',
    `<title>${escapeHtml(content.heading)}</title></head>`,
    `<body style="margin:0;padding:0;background:${COLOR.page};font-family:${FONT};color:${COLOR.ink}">`,
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${COLOR.page}">${escapeHtml(preview)}</div>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.page}" style="background:${COLOR.page}"><tr><td align="center" style="padding:28px 12px">`,
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">',
    // Brand header: the mark and the wordmark, outside the card.
    '<tr><td style="padding:0 4px 16px">',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>',
    `<td style="padding-right:10px"><img src="${escapeHtml(brand.logoUrl)}" width="36" height="36" alt="" style="display:block;border:0"></td>`,
    `<td style="font-family:${HEADING_FONT};font-size:17px;font-weight:800;letter-spacing:0.5px;color:${COLOR.ink}">P.R.I.S.M.</td>`,
    '</tr></table></td></tr>',
    // Card with the brand gradient along its top edge.
    `<tr><td bgcolor="${COLOR.surface}" style="background:${COLOR.surface};border:1px solid ${COLOR.line};border-radius:12px;overflow:hidden">`,
    `<div style="height:4px;line-height:4px;font-size:0;background:${COLOR.magenta};background-image:linear-gradient(90deg,${COLOR.orange},${COLOR.magenta},${COLOR.blue})">&nbsp;</div>`,
    '<div style="padding:28px 28px 14px">',
    ...(content.context ? [`<p style="margin:0 0 6px;font-size:13px;font-weight:600;line-height:1.4;color:${COLOR.magenta}">${escapeHtml(content.context)}</p>`] : []),
    `<h1 style="margin:0 0 16px;font-family:${HEADING_FONT};font-size:21px;line-height:1.3;font-weight:700;color:${COLOR.ink}">${escapeHtml(content.heading)}</h1>`,
    ...content.body.map(blockHtml),
    ...(content.code ? [codeHtml(content.code)] : []),
    ...(content.action ? [buttonHtml(content.action)] : []),
    ...(content.footnote ? [`<p style="margin:0 0 14px;font-size:13px;line-height:1.5;color:${COLOR.muted}">${escapeHtml(content.footnote)}</p>`] : []),
    '</div></td></tr>',
    `<tr><td style="padding:18px 4px 0;font-size:12px;line-height:1.5;color:${COLOR.muted}">${escapeHtml(FOOTER)}</td></tr>`,
    '</table></td></tr></table></body></html>',
  ].join('');
  const text = [
    ...(content.context ? [content.context] : []),
    content.heading,
    ...content.body.map(blockText),
    ...(content.code ? [content.code] : []),
    ...(content.action ? [`${content.action.label}: ${content.action.url}`] : []),
    ...(content.footnote ? [content.footnote] : []),
    '--',
    FOOTER,
  ].join('\n\n');
  return { html, text };
}
