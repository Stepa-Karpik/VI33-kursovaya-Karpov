import json
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import DBAPIError, IntegrityError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import accounts, config, products, tickets

app = FastAPI(title="Полис", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=[urlsplit(config.origin).hostname])
for module in (accounts, products, tickets):
    app.include_router(module.router, prefix="/api")

MAX_BYTES = 17 * 1024 * 1024


def error(message, status):
    return JSONResponse({"detail": message}, status_code=status)


@app.exception_handler(RequestValidationError)
async def validation(request, exc):
    return error("Проверьте формат и допустимые значения полей.", 422)


@app.exception_handler(IntegrityError)
async def conflict(request, exc):
    return error("Такая запись уже существует. Обновите список.", 409)


@app.exception_handler(DBAPIError)
async def db_error(request, exc):
    return error("Не удалось выполнить операцию. Обновите страницу и проверьте результат.", 503)


def valid_strings(value):
    if isinstance(value, str):
        if not value.isascii():
            value.encode("utf-8")
        return "\x00" not in value
    if isinstance(value, dict):
        return all(valid_strings(k) and valid_strings(v) for k, v in value.items())
    if isinstance(value, list):
        return all(map(valid_strings, value))
    return True


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD"):
        if request.headers.get("origin") != config.origin:
            return error("Источник запроса не разрешён.", 403)
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return error("Ожидается JSON.", 415)
        size = request.headers.get("content-length", "")
        if not size.isdecimal() or len(size) > 9 or int(size) > MAX_BYTES:
            return error("Недопустимый размер запроса.", 413)
        try:
            raw = await request.body()
            if len(raw) > MAX_BYTES or not valid_strings(json.loads(raw)):
                return error("Недопустимые данные.", 422)
        except (ValueError, RecursionError):
            return error("Проверьте формат данных.", 400)
    response = await call_next(request)
    response.headers.update(
        {
            "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
            "X-Frame-Options": "DENY",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "Cache-Control": "no-store"
            if not request.url.path.startswith("/assets/")
            else "public, max-age=31536000, immutable",
        }
    )
    if config.secure:
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response


dist = config.ROOT / "web" / "dist"
app.mount("/assets", StaticFiles(directory=dist / "assets", check_dir=False), name="assets")


@app.get("/logo.svg")
def icon():
    return FileResponse(dist / "logo.svg")


@app.get("/")
def index():
    if not (dist / "index.html").exists():
        return error("Выполните сборку React.", 503)
    return FileResponse(dist / "index.html")
