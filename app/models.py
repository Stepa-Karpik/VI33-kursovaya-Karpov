from datetime import date, datetime
from decimal import Decimal
from typing import ClassVar

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, create_engine, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from .config import database_url

engine = create_engine(database_url, pool_pre_ping=True, hide_parameters=True)
Session = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    type_annotation_map: ClassVar = {datetime: DateTime(timezone=True)}


class Entity(Base):
    __abstract__ = True
    id: Mapped[int] = mapped_column(primary_key=True)
    created: Mapped[datetime] = mapped_column(server_default=func.now())


class Account(Entity):
    __tablename__ = "accounts"
    __table_args__ = (CheckConstraint("role IN ('client','manager','admin')"),)
    email_key: Mapped[bytes] = mapped_column(unique=True)
    identity: Mapped[bytes]
    password: Mapped[str]
    role: Mapped[str]
    active: Mapped[bool] = mapped_column(default=True)


class Login(Base):
    __tablename__ = "sessions"
    digest: Mapped[bytes] = mapped_column(primary_key=True)
    account: Mapped[int] = mapped_column(ForeignKey("accounts.id"), index=True)
    expires: Mapped[datetime] = mapped_column(index=True)


class Product(Entity):
    __tablename__ = "products"
    __table_args__ = (CheckConstraint("rate BETWEEN 0.01 AND 10 AND risk BETWEEN 0.1 AND 5"),)
    name: Mapped[str] = mapped_column(unique=True)
    description: Mapped[str]
    icon: Mapped[str]
    rate: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    risk: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    visible: Mapped[bool] = mapped_column(default=True)
    version: Mapped[int] = mapped_column(default=1)


class Ticket(Entity):
    __tablename__ = "tickets"
    __table_args__ = (
        CheckConstraint("kind IN ('application','claim','complaint','appeal')"),
        CheckConstraint("status IN ('new','review','waiting','approved','rejected','resolved')"),
    )
    kind: Mapped[str] = mapped_column(index=True)
    owner: Mapped[int] = mapped_column(ForeignKey("accounts.id"), index=True)
    handler: Mapped[int | None] = mapped_column(ForeignKey("accounts.id"), index=True)
    parent: Mapped[int | None] = mapped_column(ForeignKey("tickets.id"), index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"))
    details: Mapped[bytes]
    fingerprint: Mapped[bytes | None] = mapped_column(unique=True)
    status: Mapped[str] = mapped_column(default="new")
    version: Mapped[int] = mapped_column(default=1)


class Policy(Entity):
    __tablename__ = "policies"
    application: Mapped[int] = mapped_column(ForeignKey("tickets.id"), unique=True)
    owner: Mapped[int] = mapped_column(ForeignKey("accounts.id"), index=True)
    terms: Mapped[bytes]
    start: Mapped[date]
    end: Mapped[date]
    __table_args__ = (CheckConstraint('"end" >= start', name="policy_period"),)


class Event(Entity):
    __tablename__ = "events"
    ticket: Mapped[int] = mapped_column(ForeignKey("tickets.id"), index=True)
    actor: Mapped[int] = mapped_column(ForeignKey("accounts.id"))
    status: Mapped[str]
    body: Mapped[bytes]


class Document(Entity):
    __tablename__ = "documents"
    ticket: Mapped[int] = mapped_column(ForeignKey("tickets.id"), index=True)
    filename: Mapped[bytes]
    content: Mapped[bytes] = mapped_column(deferred=True)
    size: Mapped[int]


class Audit(Entity):
    __tablename__ = "audit"
    actor: Mapped[int] = mapped_column(ForeignKey("accounts.id"))
    action: Mapped[str]
    target: Mapped[int]


def transaction():
    with Session.begin() as session:
        yield session
