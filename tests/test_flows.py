import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from io import BytesIO
from uuid import uuid4

from PIL import Image
from sqlalchemy import select

from app.models import Account, Login, Session
from app.tickets import period_end

BASE = {"product_id": 1, "months": 12, "insured": 1000000}


def send(c, body):
    res = c.post("/api/tickets", json=body)
    assert res.status_code == 201, res.text
    return res.json()


def apply(c):
    return send(c, {**BASE, "version": 1, "location": "Дом " + uuid4().hex, "kind": "application"})


def call(c, t, verb, **fields):
    return c.post(f"/api/tickets/{t['id']}/{verb}", json={"version": t["version"], **fields})


def step(c, t, verb, **fields):
    res = call(c, t, verb, **fields)
    assert res.status_code == 200, res.text
    return res.json()


def decide(c, t, action, **fields):
    return step(
        c, t, "decision", action=action, message="Данные проверены.", verified=True, **fields
    )


def image():
    buf = BytesIO()
    Image.new("RGB", (8, 8)).save(buf, "PNG")
    return {"name": "фото.png", "data": base64.b64encode(buf.getvalue()).decode()}


def test_prices(browser):
    c = browser()
    for months, amount, premium in [
        (12, 1000000, 12000),
        (6, 1000000, 6000),
        (3, 500000, 1500),
        (12, 10000, 120),
        (12, 10000000, 120000),
    ]:
        assert (
            c.post("/api/quote", json={**BASE, "months": months, "insured": amount}).json()[
                "premium"
            ]
            == premium
        )
    for value in (9999, 10000001, True, "10000"):
        assert c.post("/api/quote", json={**BASE, "insured": value}).status_code == 422
    assert period_end(date(2024, 2, 29), 12) == date(2025, 2, 28)


def test_permissions_and_session(browser):
    guest = browser()
    assert guest.get("/api/users").status_code == 401
    assert (
        guest.post(
            "/api/register",
            json={
                "name": "Test",
                "password": "testpassword12",
                "email": "staff@example.org",
                "role": "admin",
            },
        ).status_code
        == 422
    )
    c = browser("client")
    assert c.get("/api/users").status_code == 403
    assert c.get("/api/admin/products").status_code == 403
    assert (
        c.post("/api/logout", json={}, headers={"origin": "https://example.org"}).status_code == 403
    )
    assert c.post("/api/logout", json={}, headers={"x-csrf-token": "wrong"}).status_code == 403
    assert c.post("/api/logout", json={}).status_code == 200
    assert c.get("/api/me").status_code == 401


def test_files_and_review(browser):
    c = browser("client")
    m = browser("manager")
    other = browser("other")
    t = apply(c)
    url = f"/api/tickets/{t['id']}"
    assert other.get(url).status_code == 404
    assert m.get(url).status_code == 404
    assert call(c, t, "take").status_code == 403
    assert call(browser("admin"), t, "take").status_code == 404
    t = step(m, t, "take")
    assert browser("second").get(url).status_code == 404
    t = decide(m, t, "request", deadline=str(date.today() + timedelta(days=3)))
    assert call(c, t, "documents", files=[{"name": "a.pdf", "data": "YWJj"}]).status_code == 422
    file = image()
    t = step(c, t, "documents", files=[file])
    f = "/api/files/" + str(c.get(url).json()["files"][0]["id"])
    assert other.get(f).status_code == 404
    assert m.get(f).content == base64.b64decode(file["data"])
    assert call(m, t, "decision", action="approve", message="Нет подтверждения").status_code == 422
    decide(m, t, "approve")
    assert (
        call(
            m, t, "decision", action="approve", verified=True, message="Повторная отправка"
        ).status_code
        == 409
    )
    policy = c.get("/api/policies").json()[0]
    body = {
        "kind": "claim",
        "policy_id": policy["id"],
        "location": "Кухня",
        "occurred": policy["start"],
        "message": "Протечка воды",
    }
    assert other.post("/api/tickets", json=body).status_code == 404
    assert c.post("/api/tickets", json={**body, "occurred": "2020-01-01"}).status_code == 422
    claim = send(c, body)
    assert c.post("/api/tickets", json=body).status_code == 409
    claim = step(m, claim, "take")
    decide(m, claim, "approve", payout=975000)
    refreshed = c.get("/api/policies").json()[0]
    assert refreshed["remaining"] == 25000
    assert refreshed["holder"] == "client"
    another = step(m, send(c, {**body, "message": "Повреждение окна"}), "take")
    assert (
        call(
            m,
            another,
            "decision",
            action="approve",
            verified=True,
            payout=30000,
            message="Сумма выплаты",
        ).status_code
        == 422
    )
    decide(m, another, "reject")
    appeal = send(
        c, {"kind": "appeal", "parent": another["id"], "message": "Прошу пересмотреть решение"}
    )
    a = browser("admin")
    assert call(m, appeal, "take").status_code == 404
    decide(a, step(a, appeal, "take"), "reopen")
    assert c.get("/api/tickets/" + str(another["id"])).json()["status"] == "new"
    complaint = send(c, {"kind": "complaint", "message": "Проверьте сроки ответа"})
    decide(a, step(a, complaint, "take"), "resolve")


def test_race(browser):
    t = apply(browser("client"))
    agents = [browser("manager"), browser("second")]
    with ThreadPoolExecutor(2) as pool:
        codes = list(pool.map(lambda c: call(c, t, "take").status_code, agents))
    assert codes.count(200) == 1


def test_encryption_and_block(browser):
    a = browser("admin")
    user = browser("other")
    uid = user.get("/api/me").json()["user"]["id"]
    with Session() as db:
        row = db.get(Account, uid)
        assert row.password.startswith("$argon2id$")
        assert b"other" not in row.identity
        assert all(len(v) == 32 for v in db.scalars(select(Login.digest)))
    assert (
        a.put("/api/users/" + str(uid), json={"role": "client", "active": False}).status_code == 200
    )
    assert user.get("/api/me").status_code == 401
    a.put("/api/users/" + str(uid), json={"role": "client", "active": True})


def test_products(browser):
    a = browser("admin")
    entry = {
        "name": "Новый продукт",
        "description": "Описание",
        "icon": "shield",
        "rate": 1,
        "risk": 1,
        "visible": True,
    }
    p = a.post("/api/admin/products", json=entry).json()
    payload = {**entry, "version": 1, "visible": False}
    assert a.put("/api/admin/products/" + str(p["id"]), json=payload).status_code == 200
    assert a.put("/api/admin/products/" + str(p["id"]), json=payload).status_code == 409
    assert browser().post("/api/quote", json={**BASE, "product_id": p["id"]}).status_code == 404
