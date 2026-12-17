import os

os.environ["POLIS_TEST"] = "1"

import pytest
from fastapi.testclient import TestClient

from app.accounts import create_account, traffic
from app.config import origin
from app.demo import CATALOG
from app.main import app
from app.models import Base, Session, engine
from app.products import Product
from app.schemas import Registration

PASSWORD = "example-password-for-tests"


@pytest.fixture(scope="session", autouse=True)
def database():
    assert engine.url.database == "polis_test"
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with Session.begin() as db:
        for name in ("client", "other", "manager", "second", "admin"):
            role = {"other": "client", "second": "manager"}.get(name, name)
            create_account(
                db, Registration(name=name, email=name + "@example.org", password=PASSWORD), role
            )
        for name, description, icon, rate, risk in CATALOG:
            db.add(Product(name=name, description=description, icon=icon, rate=rate, risk=risk))


@pytest.fixture
def browser():
    traffic.clear()

    def make(name=None):
        c = TestClient(app, base_url=origin, headers={"Origin": origin})
        if name:
            res = c.post("/api/login", json={"email": name + "@example.org", "password": PASSWORD})
            assert res.status_code == 200, res.text
            c.headers["x-csrf-token"] = res.json()["csrf"]
        return c

    return make
