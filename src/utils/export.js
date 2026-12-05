// دوال تصدير البيانات إلى ملفات

// تحمل نصاً كملف على جهاز المستخدم
export function download(name, content, type) {
  // علامة BOM تجعل برنامج Excel يقرأ العربية بشكل صحيح
  const blob = new Blob([type === 'text/csv' ? '﻿' : '', content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

// تحول مصفوفة صفوف إلى نص CSV مع حماية من صيغ Excel
export const toCsv = (rows) => rows.map((r) => r.map((v) => {
  const s = String(v);
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
}).join(',')).join('\n');
