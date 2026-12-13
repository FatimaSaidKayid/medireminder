// قراءة النص من صورة علبة الدواء (OCR) واستخراج الاسم والتركيز

// مكتبة Tesseract.js تحمل عند أول استخدام فقط حتى لا تثقل التطبيق
const LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

function loadLib() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = LIB;
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => reject(new Error('load'));
    document.head.appendChild(s);
  });
}

// تصغر الصورة وتحولها إلى تدرج رمادي لتسريع القراءة وتحسين دقتها
export function prepare(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d');
      ctx.filter = 'grayscale(1) contrast(1.25)';
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('img'))), 'image/jpeg', 0.92);
    };
    img.onerror = () => reject(new Error('img'));
    img.src = URL.createObjectURL(file);
  });
}

// تشغل القراءة وتعيد النص الخام، وonProgress تستقبل نسبة من 0 إلى 100
export async function readText(blob, onProgress) {
  const T = await loadLib();
  const worker = await T.createWorker('ara+eng', 1, { logger: (m) => m.status === 'recognizing text' && onProgress?.(Math.round(m.progress * 100)) });
  try { return (await worker.recognize(blob)).data.text; } finally { await worker.terminate(); }
}

// أسماء أدوية شائعة نستخدمها لتصحيح القراءة ورفع الدقة
const KNOWN = ['Paracetamol', 'Panadol', 'Ibuprofen', 'Brufen', 'Amoxicillin', 'Augmentin', 'Aspirin', 'Cataflam', 'Voltaren', 'Diclofenac', 'Metformin', 'Glucophage', 'Omeprazole', 'Nexium', 'Concor', 'Bisoprolol', 'Atorvastatin', 'Lipitor', 'Amlodipine', 'Norvasc', 'Losartan', 'Cozaar', 'Azithromycin', 'Zithromax', 'Ciprofloxacin', 'Cetirizine', 'Zyrtec', 'Loratadine', 'Claritin', 'Vitamin D', 'Vitamin C', 'Levothyroxine', 'Eltroxin', 'Insulin', 'Lansoprazole', 'Pantoprazole', 'Ranitidine', 'Domperidone', 'Prednisolone', 'Clarithromycin', 'Cefixime', 'Folic Acid', 'Calcium', 'Magnesium', 'Zinc'];
// كلمات شائعة على العلب ليست اسم الدواء
const SKIP = /^(tablets?|capsules?|film|coated|each|contains?|store|keep|below|above|exp|expiry|mfg|batch|lot|made|manufactured|oral|solution|suspension|syrup|injection|dose|dosage|only|children|reach|use|used|for|the|and|with|per|pack|price|ltd|pharma|pharmaceuticals?|company|www|rx|prescription|each|ml|mg|mcg|usp|bp)$/i;

// المسافة بين كلمتين (لتصحيح أخطاء القراءة البسيطة)
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// تحول النص الخام إلى بيانات: الاسم، التركيز، الشكل الدوائي
export function parseMedicine(text) {
  const clean = text.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[|_]/g, ' ');
  const words = clean.split(/[^A-Za-z]+/).filter((w) => w.length >= 4);
  // أولاً: هل ظهر اسم معروف (مع سماح بخطأ قراءة واحد أو اثنين)؟
  let name = '', confident = false;
  for (const k of KNOWN) {
    const key = k.toLowerCase();
    if (clean.toLowerCase().includes(key)) { name = k; confident = true; break; }
    const hit = words.find((w) => Math.abs(w.length - key.length) <= 1 && distance(w.toLowerCase(), key) <= (key.length > 7 ? 2 : 1));
    if (hit) { name = k; confident = true; break; }
  }
  // ثانياً: أطول كلمة غير شائعة في أول سطور العلبة
  if (!name) {
    const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8);
    const cands = lines.flatMap((l) => l.split(/\s+/)).map((w) => w.replace(/[^A-Za-z]/g, '')).filter((w) => w.length >= 4 && !SKIP.test(w));
    name = cands.sort((a, b) => b.length - a.length)[0] || '';
    name = name && name[0].toUpperCase() + name.slice(1).toLowerCase();
  }
  // التركيز: رقم متبوع بوحدة
  const ar = { 'ملجم': 'mg', 'ملغم': 'mg', 'مجم': 'mg', 'ملغ': 'mg', 'مل': 'ml', 'جم': 'g' };
  const m = clean.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(mg|mcg|µg|ug|g|ml|iu|%|ملجم|ملغم|ملغ|مجم|مل|جم)(?![A-Za-z])/i)
    || (() => { const r = clean.match(/(?<![A-Za-z])(mg|mcg|ml|iu)\s*(\d{1,4}(?:[.,]\d{1,2})?)(?!\d)/i); return r && [r[0], r[2], r[1]]; })();
  const unit = m ? (ar[m[2]] || m[2]).replace(/^ug$|^µg$/i, 'mcg') : '';
  const dose = m ? `${m[1].replace(',', '.')} ${/^iu$/i.test(unit) ? 'IU' : unit.toLowerCase()}` : '';
  const l = clean.toLowerCase();
  const form = /syrup|suspension|solution|drops|شراب|معلق|قطرة/.test(l) ? 'syrup' : /inject|ampoule|vial|حقن|أمبول/.test(l) ? 'injection' : /capsule|caps\b|كبسول/.test(l) ? 'capsule' : 'tablet';
  return { name, dose, form, confident };
}
