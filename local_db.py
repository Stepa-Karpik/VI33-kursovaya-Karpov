"""Manage a private PostgreSQL cluster without touching the system service."""

import argparse
import json
import os
import secrets
import shutil
import subprocess
import sys
from pathlib import Path

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parent
LOCAL = ROOT / ".local"
CONFIG = LOCAL / "config.json"
PORT = 55438
BIN = Path(os.getenv("PG_BIN", r"C:\Program Files\PostgreSQL\17\bin"))
PG = ".exe" if os.name == "nt" else ""


def run(tool, *args, check=True):
    program = BIN / (tool + PG)
    if not program.exists():
        program = shutil.which(tool)
    if not program:
        raise SystemExit("Укажите PG_BIN — каталог bin PostgreSQL 17.")
    return subprocess.run(
        [str(program), *args],
        cwd=LOCAL,
        check=check,
        stdin=subprocess.DEVNULL,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def setup():
    LOCAL.mkdir(mode=0o700, exist_ok=True)
    if not CONFIG.exists():
        if (LOCAL / "pg").exists():
            raise SystemExit("Отсутствует config.json. Восстановите ключи из копии.")
        if os.name == "nt":
            owner = (
                subprocess.check_output(["whoami", "/user", "/fo", "csv", "/nh"])
                .decode("ascii", "ignore")
                .strip()
                .split(",")[-1]
                .strip('"')
            )
            subprocess.run(
                ["icacls", str(LOCAL), "/inheritance:r", "/grant:r", "*" + owner + ":(OI)(CI)F"],
                check=True,
            )
        data = {k: secrets.token_hex(32) for k in ("admin", "app", "key", "test")}
        CONFIG.write_text(json.dumps(data), encoding="utf8")
    cfg = json.loads(CONFIG.read_text())
    if not (LOCAL / "pg/PG_VERSION").exists():
        password_file = LOCAL / "initial-password"
        try:
            password_file.write_text(cfg["admin"] + "\n", encoding="ascii")
            run(
                "initdb",
                "-D",
                "pg",
                "-U",
                "polis_owner",
                "--pwfile=initial-password",
                "--auth=scram-sha-256",
                "--locale=C",
                "-E",
                "UTF8",
            )
        finally:
            password_file.unlink(missing_ok=True)
        with (LOCAL / "pg/postgresql.conf").open("a") as file:
            file.write(
                f"\nlisten_addresses='127.0.0.1'\nport={PORT}\nlog_statement='none'\nlog_min_error_statement='panic'\n"
            )
    if run("pg_ctl", "-D", "pg", "status", check=False).returncode:
        run("pg_ctl", "-D", "pg", "-l", "postgres.log", "-w", "start")
    owner = f"postgresql://polis_owner:{cfg['admin']}@127.0.0.1:{PORT}/"
    with psycopg.connect(owner + "postgres", autocommit=True) as db:
        for key in ("app", "test"):
            name = "polis_" + key
            role = sql.Identifier(name)
            if not db.execute("SELECT 1 FROM pg_roles WHERE rolname=%s", (name,)).fetchone():
                db.execute(
                    sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(role, sql.Literal(cfg[key]))
                )
            if not db.execute("SELECT 1 FROM pg_database WHERE datname=%s", (name,)).fetchone():
                db.execute(sql.SQL("CREATE DATABASE {}").format(role))
            db.execute(sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(role))
            db.execute(sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(role, role))
            with psycopg.connect(owner + name) as target:
                target.execute("REVOKE CREATE ON SCHEMA public FROM PUBLIC")
                if key == "test":
                    target.execute("GRANT CREATE ON SCHEMA public TO polis_test")
                else:
                    target.execute(
                        "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO polis_app"
                    )
                    target.execute(
                        "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO polis_app"
                    )


def upgrade():
    cfg = json.loads(CONFIG.read_text())
    uri = f"postgresql+psycopg://polis_owner:{cfg['admin']}@127.0.0.1:{PORT}/polis_app"
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=ROOT,
        check=True,
        env={**os.environ, "POLIS_DATABASE_URL": uri, "POLIS_KEY": cfg["key"], "POLIS_TEST": "0"},
    )
    with psycopg.connect(uri.replace("+psycopg", "")) as db:
        db.execute("REVOKE ALL ON alembic_version FROM polis_app")
        db.execute("REVOKE UPDATE, DELETE ON audit FROM polis_app")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["init", "up", "stop", "backup"])
    option = parser.parse_args().action
    if option == "stop":
        run("pg_ctl", "-D", "pg", "-m", "fast", "stop")
    elif option == "backup":
        import datetime

        os.environ["PGPASSWORD"] = json.loads(CONFIG.read_text())["admin"]
        run(
            "pg_dump",
            "-h",
            "127.0.0.1",
            "-p",
            str(PORT),
            "-U",
            "polis_owner",
            "-Fc",
            "-f",
            datetime.datetime.now().strftime("polis-%Y%m%d-%H%M%S.dump"),
            "polis_app",
        )
    else:
        setup()
        if option == "up":
            upgrade()
