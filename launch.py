"""Start or stop the local Windows demo without installing a system service."""

import argparse
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path
from urllib.request import ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parent
LOCAL = ROOT / ".local"
STOP = LOCAL / "stop.request"
LOG = LOCAL / "server.log"
HOST = "127.0.0.1"
PORT = 8048
URL = f"http://{HOST}:{PORT}"
PYTHON = [sys.executable, "-X", "utf8"]
http = build_opener(ProxyHandler({}))


def listening():
    with socket.socket() as sock:
        sock.settimeout(0.5)
        return sock.connect_ex((HOST, PORT)) == 0


def ready():
    try:
        with http.open(URL, timeout=1) as response:
            if b"/logo.svg" not in response.read(8192):
                return False
        with http.open(URL + "/api/products", timeout=2) as response:
            return response.status == 200
    except OSError:
        return False


def serve():
    import uvicorn

    server = uvicorn.Server(
        uvicorn.Config(
            "app.main:app",
            host=HOST,
            port=PORT,
            proxy_headers=False,
            access_log=False,
            limit_concurrency=48,
            timeout_graceful_shutdown=10,
        )
    )

    def watch_stop():
        while not STOP.exists():
            time.sleep(0.3)
        server.should_exit = True

    threading.Thread(target=watch_stop, daemon=True).start()
    server.run()


def start():
    if listening():
        if not ready():
            raise SystemExit("Порт 8048 занят или база недоступна. Проверьте .local/server.log.")
        return
    if not (ROOT / "web/dist/index.html").exists():
        pnpm = shutil.which("pnpm.cmd") or shutil.which("pnpm")
        if not pnpm:
            raise SystemExit("Для сборки web требуются Node.js и pnpm.")
        subprocess.run(
            [pnpm, "install", "--frozen-lockfile", "--ignore-scripts"], cwd="web", check=True
        )
        subprocess.run([pnpm, "build"], cwd="web", check=True)
    subprocess.run([*PYTHON, "local_db.py", "up"], check=True)
    subprocess.run([*PYTHON, "-m", "app.demo"], check=True)
    STOP.unlink(missing_ok=True)
    with LOG.open("ab") as log:
        process = subprocess.Popen(
            [*PYTHON, "launch.py", "serve"],
            stdin=subprocess.DEVNULL,
            stdout=log,
            stderr=log,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    for _ in range(100):
        if process.poll() is not None:
            break
        if listening() and ready():
            return
        time.sleep(0.2)
    raise SystemExit("Сервер не запустился. Проверьте .local/server.log.")


def stop():
    if not (LOCAL / "config.json").exists():
        return
    STOP.touch()
    for _ in range(80):
        if not listening():
            break
        time.sleep(0.25)
    else:
        raise SystemExit("Порт 8048 остался занят. База оставлена запущенной.")
    if (LOCAL / "pg/postmaster.pid").exists():
        subprocess.run([*PYTHON, "local_db.py", "stop"], check=True)


if __name__ == "__main__":
    os.chdir(ROOT)
    for name in ("POLIS_TEST", "POLIS_ORIGIN", "POLIS_HTTPS", "POLIS_DATABASE_URL", "POLIS_KEY"):
        os.environ.pop(name, None)
    cli = argparse.ArgumentParser()
    cli.add_argument("action", nargs="?", choices=["start", "serve", "stop"], default="start")
    cli.add_argument("--no-browser", action="store_true")
    args = cli.parse_args()
    if args.action == "serve":
        serve()
    elif args.action == "stop":
        stop()
    else:
        start()
        print(URL)
        if not args.no_browser:
            webbrowser.open(URL)
