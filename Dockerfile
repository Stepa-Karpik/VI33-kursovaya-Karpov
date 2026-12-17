FROM node:26-bookworm AS frontend
WORKDIR /ui
RUN npm install -g pnpm@11.25.0
COPY web/ ./
RUN pnpm install --frozen-lockfile --ignore-scripts && pnpm build

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN useradd -u 10001 -m web && install -d -o web -m 700 /app/.local
COPY pyproject.toml uv.lock ./
RUN pip install --no-cache-dir uv && uv sync --frozen --no-dev --no-cache
ENV PATH="/app/.venv/bin:$PATH"
COPY app ./app
COPY migrations ./migrations
COPY alembic.ini .
COPY --from=frontend /ui/dist ./web/dist
USER web
CMD ["sh","-ec","umask 077; python -m app.demo && exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips '*'"]
