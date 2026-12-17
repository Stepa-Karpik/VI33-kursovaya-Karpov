import base64
import re
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException
from PIL import Image
from pypdf import PdfReader
from sqlalchemy import func, select

from .crypto import decrypt, encrypt
from .models import Document


def validate(file):
    suffix = Path(file.name).suffix.lower()
    if re.search(
        r'[\x00-\x1f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]', file.name
    ) or file.name.startswith("."):
        raise HTTPException(422, "Недопустимое имя файла.")
    try:
        raw = base64.b64decode(file.data, validate=True)
        if not 0 < len(raw) <= 4 * 1024**2:
            raise ValueError
        if suffix == ".pdf":
            if not raw.startswith(b"%PDF-") or not raw.rstrip().endswith(b"%%EOF"):
                raise ValueError
            pdf = PdfReader(BytesIO(raw), strict=True)
            if pdf.is_encrypted or any(
                k in pdf.root_object for k in ("/AA", "/OpenAction", "/AcroForm", "/Names")
            ):
                raise ValueError
        else:
            fmt = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG"}[suffix]
            with Image.open(BytesIO(raw), formats=[fmt]) as image:
                if image.width * image.height > 20_000_000:
                    raise ValueError
                image.verify()
            with Image.open(BytesIO(raw), formats=[fmt]) as image:
                image.load()
    except Exception as exc:
        raise HTTPException(
            422, "Нужен обычный PDF, JPG или PNG до 4 МБ без активного содержимого."
        ) from exc
    return raw


def attach(db, item, files):
    if not files:
        return
    count = db.scalar(select(func.count()).select_from(Document).where(Document.ticket == item.id))
    if count + len(files) > 12:
        raise HTTPException(422, "Для одного обращения доступно до 12 документов.")
    for file in files:
        data = validate(file)
        doc = Document(ticket=item.id, size=len(data), filename=b"", content=b"")
        db.add(doc)
        db.flush()
        doc.filename = encrypt(f"name:{item.id}:{doc.id}", file.name.encode())
        doc.content = encrypt(f"file:{item.id}:{doc.id}", data)


def filename(doc):
    return decrypt(f"name:{doc.ticket}:{doc.id}", doc.filename).decode()
