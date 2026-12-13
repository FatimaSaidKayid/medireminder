import io, shutil
import pytest
from PIL import Image, ImageDraw, ImageFont
from app import ocr, ocr_parse

CAT = {"Paracetamol": "باراسيتامول", "Amoxicillin": "أموكسيسيلين", "Ibuprofen": "إيبوبروفين"}


def test_parse_english():
    p = ocr_parse.parse_medicine("PANADOL\nParacetamol 500 mg\n24 Tablets", CAT)
    assert p["name"] == "Paracetamol" and p["dose"] == "500 mg" and p["form"] == "tablet"


def test_parse_typo_correction():
    p = ocr_parse.parse_medicine("Paracetarnol 500mg capsules", CAT)
    assert p["name"] == "Paracetamol" and p["dose"] == "500 mg"


def test_parse_arabic():
    p = ocr_parse.parse_medicine("باراسيتامول 500 مجم أقراص", CAT)
    assert p["name"] == "Paracetamol" and p["dose"].startswith("500") and p["form"] == "tablet"


def test_parse_empty():
    p = ocr_parse.parse_medicine("", CAT)
    assert p["name"] == "" and p["dose"] == ""


def test_assess_low_quality():
    p = ocr_parse.parse_medicine("", CAT)
    q, w = ocr.assess(10, p, "", 55)
    assert q == "low" and "no_text" in w


def _img(text, size=60):
    f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", size)
    im = Image.new("RGB", (1100, 420), "white")
    d = ImageDraw.Draw(im)
    y = 30
    for line in text:
        d.text((40, y), line, font=f, fill="black")
        y += 110
    b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()


@pytest.mark.skipif(not shutil.which("tesseract"), reason="tesseract missing")
def test_ocr_english_image():
    r = ocr.read_image(_img(["Paracetamol", "500 mg Tablets"]))
    p = ocr_parse.parse_medicine(r["text"], CAT)
    assert p["name"] == "Paracetamol" and "500" in p["dose"]


@pytest.mark.skipif(not shutil.which("tesseract"), reason="tesseract missing")
def test_ocr_arabic_image():
    r = ocr.read_image(_img(["باراسيتامول", "500 mg"]))
    p = ocr_parse.parse_medicine(r["text"], CAT)
    assert p["name"] == "Paracetamol" and "500" in p["dose"]
