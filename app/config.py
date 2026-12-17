import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local"
testing = os.getenv("POLIS_TEST") == "1"
secure = os.getenv("POLIS_HTTPS") == "1"
origin = os.getenv("POLIS_ORIGIN", "http://127.0.0.1:8048").rstrip("/")

if os.getenv("POLIS_DATABASE_URL") and not testing:
    database_url = os.environ["POLIS_DATABASE_URL"]
    key = bytes.fromhex(os.environ["POLIS_KEY"]) if "POLIS_KEY" in os.environ else None
else:
    config = json.loads((LOCAL / "config.json").read_text())
    role = "test" if testing else "app"
    database_url = f"postgresql+psycopg://polis_{role}:{config[role]}@127.0.0.1:55438/polis_{role}"
    key = bytes.fromhex(config["test"] if testing else config["key"])
    del config

if secure and not origin.startswith("https://"):
    raise RuntimeError("Укажите POLIS_ORIGIN с https://")
