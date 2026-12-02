'use strict';

function renderMeta(meta) {
  try {
    return JSON.stringify(meta) ?? String(meta);
  } catch {
    return String(meta);
  }
}

function describeDatabaseError(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (typeof error !== 'object' || error === null) return message;
  const { code, meta } = error;
  const parts = [message];
  if (typeof code === 'string' && code.length > 0) parts.push(`(code=${code})`);
  if (meta !== undefined && meta !== null) parts.push(`meta=${renderMeta(meta)}`);
  return parts.join(' ');
}

module.exports = { describeDatabaseError };
