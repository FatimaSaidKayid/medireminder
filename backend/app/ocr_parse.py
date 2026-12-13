# تحليل نص علبة الدواء: الاسم والتركيز والشكل الدوائي (عربي وإنجليزي)
import re
from difflib import SequenceMatcher

# أدوية شائعة (إنجليزي ← عربي) لتصحيح القراءة. دليل المسؤول يُضاف إليها وقت التشغيل.
BUILTIN = {
    "Paracetamol": "باراسيتامول", "Panadol": "بنادول", "Ibuprofen": "ايبوبروفين", "Brufen": "بروفين", "Amoxicillin": "اموكسيسيلين",
    "Augmentin": "اوجمنتين", "Aspirin": "اسبرين", "Cataflam": "كاتافلام", "Voltaren": "فولتارين", "Diclofenac": "ديكلوفيناك",
    "Metformin": "ميتفورمين", "Glucophage": "جلوكوفاج", "Omeprazole": "اوميبرازول", "Nexium": "نيكسيوم", "Concor": "كونكور",
    "Bisoprolol": "بيسوبرولول", "Atorvastatin": "اتورفاستاتين", "Lipitor": "ليبيتور", "Amlodipine": "املوديبين", "Losartan": "لوسارتان",
    "Azithromycin": "ازيثروميسين", "Ciprofloxacin": "سيبروفلوكساسين", "Cetirizine": "سيتريزين", "Loratadine": "لوراتادين",
    "Vitamin D": "فيتامين د", "Vitamin C": "فيتامين سي", "Levothyroxine": "ليفوثيروكسين", "Eltroxin": "التروكسين",
    "Pantoprazole": "بانتوبرازول", "Domperidone": "دومبيريدون", "Prednisolone": "بريدنيزولون", "Folic Acid": "حمض الفوليك",
    "Calcium": "كالسيوم", "Magnesium": "ماغنيسيوم", "Zinc": "زنك", "Insulin": "انسولين",
}
SKIP_EN = set("tablet tablets capsule capsules film coated each contains contain store keep below above exp expiry mfg batch lot made manufactured oral solution suspension syrup injection dose dosage only children reach use used for the and with per pack price ltd pharma pharmaceutical pharmaceuticals company www prescription".split())
SKIP_AR = set("اقراص أقراص قرص كبسولة كبسولات شراب محلول معلق حقن حقنة تاريخ الانتاج الإنتاج الصلاحية انتهاء شركة يحفظ بعيدا بعيداً عن متناول الاطفال الأطفال كل يحتوي على لعلاج استعمال حسب ارشادات إرشادات الطبيب رقم التشغيلة مصنع صنع في".split())
AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩٫", "0123456789.")
STRENGTH = re.compile(r"(\d{1,4}(?:[.,]\d{1,2})?)\s*(mg|mcg|µg|ug|iu|ml|g|%|ملجم|ملغم|ملغ|مجم|مج|ميكروجرام|وحدة|مل|جم|جرام)(?![A-Za-z])", re.I)
REVERSED = re.compile(r"(?<![A-Za-z])(mg|mcg|µg|ug|iu|ml|ملجم|ملغم|ملغ|مجم|مل|جم)\s*(\d{1,4}(?:[.,]\d{1,2})?)(?!\d)", re.I)
UNITS = {"mg": "mg", "ملجم": "mg", "ملغم": "mg", "ملغ": "mg", "مجم": "mg", "مج": "mg", "mcg": "mcg", "µg": "mcg", "ug": "mcg", "ميكروجرام": "mcg",
         "iu": "IU", "وحدة": "IU", "ml": "ml", "مل": "ml", "g": "g", "جم": "g", "جرام": "g", "%": "%"}
FORMS = [("syrup", r"syrup|suspension|solution|drops|شراب|معلق|محلول|قطرة|قطرات"), ("injection", r"inject|ampoule|vial|حقن|حقنة|امبول|أمبول"),
         ("capsule", r"capsule|caps\b|كبسولة|كبسولات"), ("tablet", r"tablet|tab\b|اقراص|أقراص|قرص")]


def _letters(word: str) -> str:
    return re.sub(r"[^A-Za-z؀-ۿ]", "", word)


def _norm_ar(s: str) -> str:
    # توحيد الهمزات والتاء المربوطة والتشكيل لتسهيل المطابقة
    s = re.sub(r"[ً-ْـ]", "", s)
    return s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ى", "ي").replace("ة", "ه")


def parse_medicine(text: str, extra_catalog: dict[str, str] | None = None) -> dict:
    """يعيد dict فيه name, dose, form, confident, matched (هل طابق دليلاً معروفاً)."""
    # نزيل علامات الاتجاه الخفية التي يضيفها Tesseract في النص العربي
    clean = re.sub("[\u200e\u200f\u202a-\u202e\u2066-\u2069]", "", text).translate(AR_DIGITS).replace("|", " ").replace("_", " ")
    catalog = {**BUILTIN, **(extra_catalog or {})}
    words = [w for w in (_letters(x) for x in re.split(r"\s+", clean)) if len(w) >= 3]
    low, low_ar = clean.lower(), _norm_ar(clean)

    name, matched = "", False
    # 1) تطابق مباشر مع الدليل (إنجليزي أو عربي)
    for en, ar in catalog.items():
        if en.lower() in low or (ar and _norm_ar(ar) in low_ar):
            name, matched = en, True
            break
    # 2) تطابق تقريبي لتصحيح أخطاء القراءة (حرف أو حرفان)
    if not name:
        best = (0.0, "")
        for w in words:
            wl = _norm_ar(w).lower()
            for en, ar in catalog.items():
                for cand in (en.lower(), _norm_ar(ar)):
                    if cand and abs(len(cand) - len(wl)) <= 2 and len(wl) >= 4:
                        r = SequenceMatcher(None, wl, cand).ratio()
                        if r > best[0]:
                            best = (r, en)
        if best[0] >= 0.84:
            name, matched = best[1], True
    # 3) تخمين: أطول كلمة غير شائعة في أول سطور العلبة
    if not name:
        lines = [l.strip() for l in clean.splitlines() if l.strip()][:8]
        cands = [_letters(w) for l in lines for w in l.split()]
        cands = [w for w in cands if len(w) >= 4 and w.lower() not in SKIP_EN and _norm_ar(w) not in {_norm_ar(s) for s in SKIP_AR}]
        if cands:
            top = max(cands, key=len)
            name = top.capitalize() if top.isascii() else top

    m = STRENGTH.search(clean)
    dose = ""
    if m:
        unit = UNITS.get(m.group(2).lower(), UNITS.get(m.group(2), m.group(2)))
        dose = f"{m.group(1).replace(',', '.')} {unit}"
    else:
        # في السطور العربية قد يعكس OCR الترتيب فتأتي الوحدة قبل الرقم (مثل: mg 500)
        r = REVERSED.search(clean)
        if r:
            unit = UNITS.get(r.group(1).lower(), UNITS.get(r.group(1), r.group(1)))
            dose = f"{r.group(2).replace(',', '.')} {unit}"
    form = next((f for f, pat in FORMS if re.search(pat, low) or re.search(pat, clean)), "tablet")
    return {"name": name, "dose": dose, "form": form, "matched": matched, "confident": matched and bool(dose)}
