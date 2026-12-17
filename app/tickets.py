import calendar
import json
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select

from .accounts import DB, User, limit, profile, require
from .crypto import decrypt, pack, sign, unpack
from .documents import attach, filename
from .models import Account, Audit, Document, Event, Policy, Ticket
from .products import available, calculate
from .schemas import Decision, RecordId, Submission, Supplement, Version

router = APIRouter()
operations = ("claim", "application")
oversight = ("appeal", "complaint")
prefix = {"claim": "CLM", "application": "APP", "complaint": "CMP", "appeal": "APL"}
missing = "Обращение не найдено."


def number(ticket):
    return f"{prefix[ticket.kind]}-{ticket.created.year}-{ticket.id:04d}"


def policy_number(policy):
    return f"POL-{policy.start.year}-{policy.id:04d}"


def period_end(start, months):
    year, month = divmod(start.year * 12 + start.month - 1 + months, 12)
    last = calendar.monthrange(year, month + 1)[1]
    if start.day > last:
        return date(year, month + 1, last)
    return date(year, month + 1, start.day) - timedelta(days=1)


def visible(user):
    if user.role == "client":
        return Ticket.owner == user.id
    kinds = operations if user.role == "manager" else oversight
    return Ticket.kind.in_(kinds) & ((Ticket.handler == user.id) | Ticket.handler.is_(None))


def fetch(db, user, uid, *, write=False, unassigned=False):
    stmt = select(Ticket).where(Ticket.id == uid, visible(user))
    if write:
        stmt = stmt.with_for_update()
    item = db.scalar(stmt)
    if not item or (user.role != "client" and not unassigned and item.handler != user.id):
        raise HTTPException(404, missing)
    return item


def check_version(item, form):
    if form.version != item.version:
        raise HTTPException(409, "Запись уже изменилась. Обновите список.")


def details(item):
    return unpack(f"ticket:{item.owner}:{item.kind}", item.details)


def summary(item):
    return {
        "id": item.id,
        "number": number(item),
        "kind": item.kind,
        "created": item.created,
        "status": item.status,
        "version": item.version,
        "assigned": item.handler is not None,
    }


def event(db, item, user, message, deadline=None):
    item.version += 1
    db.add(
        Event(
            ticket=item.id,
            actor=user.id,
            status=item.status,
            body=pack(
                f"event:{item.id}",
                {
                    "message": message,
                    "deadline": deadline.isoformat() if deadline else None,
                    "role": user.role,
                },
            ),
        )
    )
    db.add(Audit(actor=user.id, action="ticket:" + item.status, target=item.id))


def approved_totals(db, applications):
    totals = defaultdict(Decimal)
    if applications:
        approved = db.scalars(
            select(Ticket).where(
                Ticket.parent.in_(applications), Ticket.kind == "claim", Ticket.status == "approved"
            )
        )
        for claim in approved:
            totals[claim.parent] += Decimal(details(claim)["payout"])
    return totals


def view_policy(p, holder, paid):
    terms = unpack(f"policy:{p.application}", p.terms)
    return {
        **terms,
        "holder": holder,
        "remaining": float(terms["insured"] - paid),
        "id": p.id,
        "number": policy_number(p),
        "start": p.start,
        "end": p.end,
        "premium": float(terms["premium"]),
        "application": p.application,
    }


@router.get("/policies")
def policies(db: DB, user: User):
    require(user, "client")
    items = db.scalars(
        select(Policy).where(Policy.owner == user.id).order_by(Policy.id.desc())
    ).all()
    paid = approved_totals(db, [p.application for p in items])
    holder = profile(user)["name"]
    return [view_policy(p, holder, paid[p.application]) for p in items]


def submission_data(form, user, db):
    if form.kind == "application":
        product = available(db, form.product_id)
        if product.version != form.version:
            raise HTTPException(409, "Тариф изменился. Вернитесь к расчёту.")
        return None, {
            "product": product.name,
            "location": form.location,
            "insured": form.insured,
            "months": form.months,
            "rate": str(product.rate),
            "risk": str(product.risk),
            "premium": str(calculate(product, form)),
        }
    if form.kind == "claim":
        policy = db.get(Policy, form.policy_id)
        if not policy or policy.owner != user.id:
            raise HTTPException(404, "Полис не найден.")
        if not policy.start <= form.occurred <= min(date.today(), policy.end):
            raise HTTPException(422, "Проверьте срок действия полиса и дату события.")
        return policy.application, {
            "policy": policy_number(policy),
            "location": form.location,
            "occurred": form.occurred.isoformat(),
            "message": form.message,
        }
    parent = None
    if form.parent:
        parent = fetch(db, user, form.parent)
        if parent.kind not in operations:
            raise HTTPException(422, "Выберите заявку или страховой случай.")
    if form.kind == "appeal" and (not parent or parent.status != "rejected"):
        raise HTTPException(422, "Апелляция возможна только по отказу.")
    return form.parent, {"message": form.message, "reference": number(parent) if parent else None}


@router.post("/tickets", status_code=201)
def submit(form: Submission, db: DB, user: User):
    require(user, "client")
    limit(f"submit:{user.id}", 20)
    parent, data = submission_data(form, user, db)
    # Prevent concurrent appeals or repeated submission of the same incident.
    if form.kind == "appeal":
        unique = [user.id, form.kind, parent, db.get(Ticket, parent).version]
    else:
        unique = [user.id, form.kind, parent, data]
    fingerprint = sign("duplicate", json.dumps(unique, sort_keys=True).casefold())
    previous = db.scalar(select(Ticket).where(Ticket.fingerprint == fingerprint).with_for_update())
    if previous:
        expired = form.kind == "application" and db.scalar(
            select(Policy.id).where(Policy.application == previous.id, Policy.end < date.today())
        )
        if not expired:
            raise HTTPException(
                409, "Такое обращение уже зарегистрировано. Проверьте личный кабинет."
            )
        previous.fingerprint = None
        db.flush()
    item = Ticket(
        owner=user.id,
        parent=parent,
        kind=form.kind,
        fingerprint=fingerprint,
        product_id=getattr(form, "product_id", None),
        details=pack(f"ticket:{user.id}:{form.kind}", data),
    )
    db.add(item)
    db.flush()
    attach(db, item, form.files)
    event(db, item, user, "Обращение зарегистрировано")
    return summary(item)


@router.get("/tickets")
def tickets(db: DB, user: User):
    return [
        summary(item)
        for item in db.scalars(select(Ticket).where(visible(user)).order_by(Ticket.id.desc()))
    ]


@router.get("/tickets/{uid}")
def detail(uid: RecordId, db: DB, user: User):
    item = fetch(db, user, uid)
    view = summary(item) | details(item)
    owner = profile(db.get(Account, item.owner))
    view.update(client=owner["name"], email=owner["email"], parent=item.parent)
    if "payout" in view:
        view["payout"] = float(view["payout"])
    view["events"] = [
        {"status": e.status, "created": e.created, **unpack(f"event:{uid}", e.body)}
        for e in db.scalars(select(Event).where(Event.ticket == uid).order_by(Event.id.desc()))
    ]
    view["files"] = [
        {"id": d.id, "name": filename(d), "size": d.size}
        for d in db.scalars(select(Document).where(Document.ticket == uid).order_by(Document.id))
    ]
    if item.kind in operations:
        app_id = item.parent if item.kind == "claim" else item.id
        p = db.scalar(select(Policy).where(Policy.application == app_id))
        if p:
            paid = approved_totals(db, [app_id])
            view["contract"] = view_policy(p, owner["name"], paid[app_id])
    elif item.parent:
        source = db.get(Ticket, item.parent)
        review = db.scalar(
            select(Event).where(Event.ticket == item.parent).order_by(Event.id.desc())
        )
        view["original"] = {
            **summary(source),
            **details(source),
            "decision": unpack(f"event:{item.parent}", review.body)["message"],
        }
    return view


@router.get("/files/{uid}")
def download(uid: RecordId, db: DB, user: User):
    doc = db.get(Document, uid)
    if not doc:
        raise HTTPException(404, missing)
    fetch(db, user, doc.ticket)
    return Response(
        decrypt(f"file:{doc.ticket}:{uid}", doc.content),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": "attachment; filename*=UTF-8''" + quote(filename(doc), safe="")
        },
    )


@router.post("/tickets/{uid}/take")
def take(uid: RecordId, form: Version, db: DB, user: User):
    require(user, "manager", "admin")
    item = fetch(db, user, uid, write=True, unassigned=True)
    check_version(item, form)
    if item.handler or item.status != "new":
        raise HTTPException(409, "Дело уже в работе.")
    item.handler = user.id
    item.status = "review"
    event(db, item, user, "Принято на рассмотрение")
    return summary(item)


@router.post("/tickets/{uid}/documents")
def supplement(uid: RecordId, form: Supplement, db: DB, user: User):
    require(user, "client")
    item = fetch(db, user, uid, write=True)
    check_version(item, form)
    if item.status != "waiting" or not form.files:
        raise HTTPException(422, "Приложите запрошенные документы.")
    attach(db, item, form.files)
    item.status = "review" if item.handler else "new"
    event(db, item, user, form.message.strip() or "Клиент передал документы")
    return summary(item)


def approve(db, item, form):
    if item.kind == "application":
        data = details(item)
        start = date.today()
        db.add(
            Policy(
                owner=item.owner,
                application=item.id,
                start=start,
                end=period_end(start, data["months"]),
                terms=pack(f"policy:{item.id}", data),
            )
        )
    elif item.kind == "claim":
        p = db.scalar(select(Policy).where(Policy.application == item.parent).with_for_update())
        # The policy lock serializes concurrent approvals against the same limit.
        paid = approved_totals(db, [item.parent])
        remaining = unpack(f"policy:{item.parent}", p.terms)["insured"] - paid[item.parent]
        if not form.payout or form.payout > remaining:
            raise HTTPException(
                422, "Проверьте сумму. Остаток по полису: " + str(remaining) + " ₽."
            )
        item.details = pack(
            f"ticket:{item.owner}:claim", {**details(item), "payout": str(form.payout)}
        )
    item.status = "approved"


@router.post("/tickets/{uid}/decision")
def decide(uid: RecordId, form: Decision, db: DB, user: User):
    require(user, "manager", "admin")
    item = fetch(db, user, uid, write=True)
    check_version(item, form)
    if item.status != "review":
        raise HTTPException(409, "Сейчас нельзя принять решение.")
    allowed = {
        "application": {"approve", "reject", "request"},
        "claim": {"approve", "reject", "request"},
        "complaint": {"resolve", "reject"},
        "appeal": {"reopen", "reject"},
    }
    if form.action not in allowed[item.kind]:
        raise HTTPException(422, "Недопустимое действие.")
    if form.payout is not None and (form.action != "approve" or item.kind != "claim"):
        raise HTTPException(422, "Выплата возможна только по страховому случаю.")
    if form.action == "request":
        if form.deadline < date.today():
            raise HTTPException(422, "Срок уже истёк.")
        item.status = "waiting"
    else:
        if user.role == "manager" and not form.verified:
            raise HTTPException(422, "Подтвердите проверку данных и документов.")
        if form.action == "approve":
            approve(db, item, form)
        elif form.action == "reopen":
            parent = db.get(Ticket, item.parent, with_for_update=True)
            if parent.status != "rejected":
                raise HTTPException(409, "Дело уже пересматривается.")
            parent.handler = None
            parent.status = "new"
            event(db, parent, user, "Возвращено на пересмотр. " + form.message)
            item.status = "resolved"
        else:
            item.status = "resolved" if form.action == "resolve" else "rejected"
    event(db, item, user, form.message, form.deadline)
    return summary(item)
