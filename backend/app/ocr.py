# قراءة الصور بواسطة Tesseract (عربي + إنجليزي) مع تحسين الصور غير المثالية
import io

from PIL import Image, ImageFilter, ImageOps

MAX_BYTES = 8 * 1024 * 1024


def _otsu(img: Image.Image) -> int:
    """حد العتبة المثالي للتحويل إلى أبيض وأسود (طريقة Otsu)."""
    hist = img.histogram()
    total = sum(hist)
    sum_all = sum(i * h for i, h in enumerate(hist))
    best, bg_w, bg_sum, thr = 0.0, 0, 0, 128
    for i, h in enumerate(hist):
        bg_w += h
        if not bg_w or bg_w == total:
            continue
        bg_sum += i * h
        between = bg_w * (total - bg_w) * (bg_sum / bg_w - (sum_all - bg_sum) / (total - bg_w)) ** 2
        if between > best:
            best, thr = between, i
    return thr


def variants(data: bytes) -> list[tuple[str, Image.Image]]:
    """نسخ محسّنة من الصورة: تدوير حسب EXIF، تدرج رمادي، تكبير الصغيرة، تباين، حدّة، وأبيض وأسود."""
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("L")
    longest = max(img.size)
    if longest < 1600:        # الصور الصغيرة تُكبَّر ليقرأها Tesseract أفضل
        k = 1600 / longest
        img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    elif longest > 3000:
        k = 3000 / longest
        img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    contrast = ImageOps.autocontrast(img, cutoff=2).filter(ImageFilter.SHARPEN)
    thr = _otsu(contrast)
    binary = contrast.point(lambda p: 255 if p > thr else 0)
    inverted = ImageOps.invert(binary)   # العلب ذات الخلفية الداكنة والكتابة الفاتحة
    return [("contrast", contrast), ("binary", binary), ("inverted", inverted)]


def _score(data: dict) -> tuple[float, float, str]:
    words, confs = [], []
    for txt, conf in zip(data["text"], data["conf"]):
        c = float(conf)
        if txt.strip() and c >= 0:
            words.append(txt)
            confs.append(c)
    if not words:
        return 0.0, 0.0, ""
    mean = sum(confs) / len(confs)
    good = sum(c for c in confs if c >= 40)       # يفضل النتيجة الأكثر كلمات موثوقة
    return good, mean, " ".join(words)


def read_image(data: bytes, lang: str = "ara+eng") -> dict:
    """يعيد {text, confidence} من أفضل محاولة بين عدة معالجات وأنماط قراءة."""
    import pytesseract
    from pytesseract import Output
    if len(data) > MAX_BYTES:
        raise ValueError("image too large")
    best = (-1.0, 0.0, "")
    for _, img in variants(data):
        for psm in (6, 11):
            raw = pytesseract.image_to_data(img, lang=lang, config=f"--psm {psm}", output_type=Output.DICT)
            good, mean, _ = _score(raw)
            if good > best[0]:
                # نحافظ على أسطر النص الأصلية لأن تحليل الاسم يعتمد على أول الأسطر
                text = pytesseract.image_to_string(img, lang=lang, config=f"--psm {psm}")
                best = (good, mean, text.strip())
    return {"text": best[2], "confidence": round(best[1], 1)}


def assess(confidence: float, parsed: dict, text: str, min_confidence: int) -> tuple[str, list[str]]:
    """يقيّم جودة القراءة ويعيد (good|fair|low, أكواد التحذيرات)."""
    warnings = []
    if not text.strip():
        warnings.append("no_text")
    if confidence < min_confidence:
        warnings.append("low_confidence")
    if not parsed["name"]:
        warnings.append("no_name")
    elif not parsed["matched"]:
        warnings.append("name_unverified")
    if not parsed["dose"]:
        warnings.append("no_strength")
    if not text.strip() or confidence < min_confidence or not parsed["name"]:
        quality = "low"
    elif parsed["confident"] and confidence >= 75:
        quality = "good"
    else:
        quality = "fair"
    return quality, warnings
