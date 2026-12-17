import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from argon2.low_level import Type
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from . import config
from .crypto import pack, session_id, sign, unpack
from .models import Account, Audit, Login, Ticket, transaction
from .schemas import Access, ChangePassword, Credentials, RecordId, Registration, StaffInput

router = APIRouter()
DB = Annotated[Session, Depends(transaction, scope="function")]
hasher = PasswordHasher(memory_cost=65536, time_cost=3, parallelism=2, type=Type.ID)
dummy = hasher.hash(secrets.token_urlsafe(32))
cookie = "__Host-polis" if config.secure else "polis_sid"
lifetime = timedelta(hours=8)
traffic: dict[str, deque] = defaultdict(deque)
lock = threading.Lock()
hash_slots = threading.BoundedSemaphore(3)


def limit(key: str, cap: int, seconds: int = 60):
    now = time.monotonic()
    with lock:
        if len(traffic) > 5000:
            for k in list(traffic):
                if not traffic[k] or traffic[k][-1] < now - 900:
                    del traffic[k]
        window = traffic[key]
        while window and window[0] <= now - seconds:
            window.popleft()
        if len(window) >= cap:
            raise HTTPException(429, "Слишком много попыток. Повторите позднее.")
        window.append(now)


def email_key(email):
    return sign("email", email.strip().casefold())


def profile(account: Account):
    return {
        "id": account.id,
        "role": account.role,
        "active": account.active,
        **unpack("account:" + account.email_key.hex(), account.identity),
    }


def hash_password(password):
    if len(password.strip()) < 12:
        raise HTTPException(422, "Используйте минимум 12 символов без крайних пробелов.")
    with hash_slots:
        return hasher.hash(password)


def valid_password(user: Account | None, password: str):
    try:
        with hash_slots:
            return hasher.verify(user.password if user else dummy, password)
    except VerificationError:
        return False


def create_account(db: Session, form: Registration, role="client"):
    key = email_key(form.email)
    password = hash_password(form.password)
    if db.scalar(select(Account.id).where(Account.email_key == key)):
        raise HTTPException(409, "Не удалось создать аккаунт. Проверьте адрес или войдите.")
    item = Account(
        email_key=key,
        password=password,
        role=role,
        identity=pack("account:" + key.hex(), {"email": form.email, "name": form.name}),
    )
    db.add(item)
    db.flush()
    return item


def revoke(db, account):
    db.execute(delete(Login).where(Login.account == account))


def current(db: DB, request: Request):
    token = request.cookies.get(cookie, "")
    user = db.scalar(
        select(Account)
        .join(Login, Login.account == Account.id)
        .where(
            Login.digest == session_id(token),
            Login.expires > datetime.now(UTC),
            Account.active,
        )
        .with_for_update(read=True, of=Account)
    )
    if user is None:
        raise HTTPException(401, "Войдите в систему.")
    if request.method != "GET":
        csrf = request.headers.get("x-csrf-token", "")
        if not secrets.compare_digest(csrf.encode(), sign("csrf", token).hex().encode()):
            raise HTTPException(403, "Обновите страницу и повторите запрос.")
    return user


User = Annotated[Account, Depends(current)]


def require(user, *roles):
    if user.role not in roles:
        raise HTTPException(403, "Недостаточно прав.")


def auth_data(user, token):
    return {"user": profile(user), "csrf": sign("csrf", token).hex()}


@router.post("/register", status_code=201)
def register(form: Registration, request: Request, db: DB):
    limit("register:" + request.client.host, 10)
    account = create_account(db, form)
    db.add(Audit(actor=account.id, action="register", target=account.id))
    return {"ok": True}


@router.post("/login")
def login(form: Credentials, db: DB, request: Request, response: Response):
    key = email_key(form.email)
    limit("ip:" + request.client.host, 32)
    limit("login:" + key.hex(), 10, 300)
    user = db.scalar(select(Account).where(Account.email_key == key).with_for_update())
    if not valid_password(user, form.password) or not user or not user.active:
        raise HTTPException(401, "Неверные данные для входа или доступ закрыт.")
    if hasher.check_needs_rehash(user.password):
        user.password = hash_password(form.password)
    now = datetime.now(UTC)
    db.execute(
        delete(Login).where(
            (Login.expires <= now) | (Login.digest == session_id(request.cookies.get(cookie, "")))
        )
    )
    token = secrets.token_urlsafe(32)
    db.add(Login(account=user.id, digest=session_id(token), expires=now + lifetime))
    response.set_cookie(
        cookie,
        token,
        httponly=True,
        secure=config.secure,
        samesite="strict",
        path="/",
        max_age=int(lifetime.total_seconds()),
    )
    return auth_data(user, token)


@router.get("/me")
def me(user: User, request: Request):
    return auth_data(user, request.cookies[cookie])


@router.post("/logout")
def logout(db: DB, request: Request, response: Response, user: User):
    db.execute(delete(Login).where(Login.digest == session_id(request.cookies[cookie])))
    response.delete_cookie(cookie, path="/", secure=config.secure, httponly=True, samesite="strict")
    return {"ok": True}


@router.post("/password")
def change_password(form: ChangePassword, db: DB, user: User, response: Response):
    limit(f"password:{user.id}", 5, 300)
    if not valid_password(user, form.current):
        raise HTTPException(400, "Текущий пароль не совпадает.")
    user.password = hash_password(form.password)
    revoke(db, user.id)
    db.add(Audit(actor=user.id, action="password", target=user.id))
    response.delete_cookie(cookie, path="/", secure=config.secure, httponly=True, samesite="strict")
    return {"ok": True}


@router.get("/users")
def users(db: DB, user: User):
    require(user, "admin")
    return [profile(u) for u in db.scalars(select(Account).order_by(Account.id.desc()))]


@router.post("/users", status_code=201)
def add_user(form: StaffInput, db: DB, user: User):
    require(user, "admin")
    item = create_account(db, form, form.role)
    db.add(Audit(actor=user.id, action="create:" + form.role, target=item.id))
    return profile(item)


@router.put("/users/{uid}")
def access(uid: RecordId, form: Access, db: DB, user: User):
    require(user, "admin")
    if user.id == uid:
        raise HTTPException(409, "Нельзя изменить собственную роль или доступ.")
    target = db.get(Account, uid, with_for_update=True)
    if not target:
        raise HTTPException(404, "Пользователь не найден.")
    if form.role != target.role and db.scalar(select(Ticket.id).where(Ticket.owner == uid)):
        raise HTTPException(409, "У клиента есть обращения. Создайте отдельную запись сотрудника.")
    if target.role != form.role or not form.active:
        tickets = db.scalars(
            select(Ticket)
            .where(Ticket.handler == uid, Ticket.status.in_(["review", "waiting"]))
            .with_for_update()
        )
        for item in tickets:
            item.handler = None
            if item.status == "review":
                item.status = "new"
            item.version += 1
    target.role = form.role
    target.active = form.active
    revoke(db, uid)
    db.add(Audit(actor=user.id, action=f"access:{form.role}:{form.active}", target=uid))
    return profile(target)


@router.get("/audit")
def history(db: DB, user: User):
    require(user, "admin")
    return [
        {"id": a.id, "actor": a.actor, "action": a.action, "target": a.target, "created": a.created}
        for a in db.scalars(select(Audit).order_by(Audit.id.desc()).limit(200))
    ]
