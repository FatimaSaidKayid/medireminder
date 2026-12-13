// تشفير كلمة المرور (تجزئة SHA-256) حتى لا تحفظ كنص صريح
// ملاحظة: في النسخة الإنتاجية يجب أن تتم الحماية على الخادم
export async function hashPassword(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
