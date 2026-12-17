"""Keep contract amounts and approved payouts inside the encrypted records."""

import sqlalchemy as sa
from alembic import op

from app.crypto import pack, unpack

revision = "91df5e71c05a"
down_revision = "bf0167a158c7"


def upgrade():
    db = op.get_bind()
    policies = sa.table(
        "policies", *map(sa.column, ("id", "application", "terms", "premium", "insured"))
    )
    tickets = sa.table("tickets", *map(sa.column, ("id", "owner", "details", "payout")))
    for row in db.execute(sa.select(policies)):
        label = f"policy:{row.application}"
        data = unpack(label, row.terms)
        data.update(insured=row.insured, premium=str(row.premium))
        db.execute(policies.update().where(policies.c.id == row.id).values(terms=pack(label, data)))
    for row in db.execute(sa.select(tickets).where(tickets.c.payout.is_not(None))):
        label = f"ticket:{row.owner}:claim"
        data = unpack(label, row.details)
        data["payout"] = str(row.payout)
        db.execute(tickets.update().where(tickets.c.id == row.id).values(details=pack(label, data)))
    op.drop_column("policies", "insured")
    op.drop_column("policies", "premium")
    op.create_check_constraint("policy_period", "policies", '"end" >= start')
    op.drop_column("tickets", "payout")


def downgrade():
    raise RuntimeError(
        "Для возврата к открытым суммам восстановите резервную копию предыдущей версии."
    )
