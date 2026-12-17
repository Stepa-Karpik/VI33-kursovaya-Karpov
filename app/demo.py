"""Create local, fictional demo records. Never overwrite existing users or passwords."""

import secrets
from datetime import date

from sqlalchemy import select

from .accounts import create_account
from .config import LOCAL, origin
from .models import Account, Product, Session
from .schemas import Application, Decision, Incident, Registration, Version
from .tickets import decide, submit, take

CATALOG = [
    ("Имущество", "Квартира, дом и личные вещи", "home", "1.00", "1.20"),
    ("Автострахование", "Автомобиль и ответственность", "car", "2.40", "1.10"),
    ("Путешествия", "Здоровье и багаж в поездке", "plane", "0.80", "1.00"),
]


def seed():
    accounts = []
    with Session.begin() as db:
        if db.scalar(select(Account.id)) or db.scalar(select(Product.id)):
            return
        for name, description, icon, rate, risk in CATALOG:
            db.add(Product(name=name, description=description, icon=icon, rate=rate, risk=risk))
        for role, name in [
            ("client", "Алексей Иванов"),
            ("manager", "Елена Орлова"),
            ("admin", "Михаил Волков"),
        ]:
            password = secrets.token_urlsafe(16)
            email = role + "@polis.example.org"
            account = create_account(
                db, Registration(name=name, email=email, password=password), role
            )
            accounts.append((account, f"{role}    {email}    {password}"))
        client, manager, _ = [pair[0] for pair in accounts]
        product = db.scalar(select(Product).where(Product.icon == "home"))
        location = "ул. Тестовая, д. 10, кв. 15"
        data = submit(
            Application(
                kind="application",
                product_id=product.id,
                insured=1000000,
                months=12,
                location=location,
                version=1,
            ),
            db,
            client,
        )
        row = take(data["id"], Version(version=data["version"]), db, manager)
        decide(
            row["id"],
            Decision(
                action="approve",
                message="Заявка проверена, полис оформлен.",
                verified=True,
                version=row["version"],
            ),
            db,
            manager,
        )
        from .models import Policy

        policy = db.scalar(select(Policy))
        submit(
            Incident(
                kind="claim",
                location=location,
                occurred=date.today(),
                policy_id=policy.id,
                message="После протечки сверху повреждена отделка потолка на кухне.",
            ),
            db,
            client,
        )
        dest = LOCAL / "Доступы.txt"
        with dest.open("x", encoding="utf-8-sig") as out:
            out.write(
                f"ПОЛИС  •  Аккаунты\n{origin}\n\nРоль    Почта    Начальный пароль\n"
            )
            out.write("\n".join(line for _, line in accounts))
            out.write("\n\nСмените пароли через профиль. Не публикуйте этот файл.\n")


if __name__ == "__main__":
    seed()

