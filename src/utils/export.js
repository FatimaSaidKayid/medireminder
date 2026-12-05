export function download(name, content, type) {
  const blob = new Blob([type === 'text/csv' ? '﻿' : '', content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const toCsv = (rows) => rows.map((r) => r.map((v) => {
  const s = String(v);
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
}).join(',')).join('\n');
