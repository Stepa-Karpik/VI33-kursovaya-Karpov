from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from .accounts import DB, User, require
from .models import Audit, Product
from .schemas import ProductInput, Quote, RecordId

router = APIRouter()


def product_view(p):
    return {
        "id": p.id,
        "name": p.name,
        "icon": p.icon,
        "description": p.description,
        "visible": p.visible,
        "rate": float(p.rate),
        "risk": float(p.risk),
        "version": p.version,
    }


def calculate(product: Product, form: Quote):
    premium = product.rate * product.risk * form.insured * form.months / 1200
    return premium.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def available(db, uid):
    item = db.get(Product, uid, with_for_update={"read": True})
    if not item or not item.visible:
        raise HTTPException(404, "Услуга недоступна. Обновите каталог.")
    return item


@router.get("/products")
def catalog(db: DB):
    return [
        product_view(p)
        for p in db.scalars(select(Product).where(Product.visible).order_by(Product.id))
    ]


@router.post("/quote")
def quote(form: Quote, db: DB):
    item = available(db, form.product_id)
    return {"premium": float(calculate(item, form)), "version": item.version}


@router.get("/admin/products")
def products(db: DB, user: User):
    require(user, "admin")
    return [product_view(p) for p in db.scalars(select(Product).order_by(Product.id))]


@router.post("/admin/products", status_code=201)
def create(form: ProductInput, db: DB, user: User):
    require(user, "admin")
    item = Product(**form.model_dump(exclude={"version"}))
    db.add(item)
    db.flush()
    db.add(Audit(actor=user.id, action="product:create", target=item.id))
    return product_view(item)


@router.put("/admin/products/{uid}")
def update(uid: RecordId, form: ProductInput, db: DB, user: User):
    require(user, "admin")
    item = db.get(Product, uid, with_for_update=True)
    if not item or item.version != form.version:
        raise HTTPException(409, "Тариф изменился. Обновите страницу.")
    for field, value in form.model_dump(exclude={"version"}).items():
        setattr(item, field, value)
    item.version += 1
    db.add(Audit(actor=user.id, action="product:update", target=item.id))
    return product_view(item)
