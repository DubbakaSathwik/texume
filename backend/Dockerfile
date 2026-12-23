FROM python:3.13-slim-bookworm

RUN pip install --no-cache-dir uv==0.14.0 && useradd --system --uid 10001 texume

WORKDIR /srv
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-cache --no-python-downloads
COPY app ./app
COPY migrations ./migrations

ENV PATH="/srv/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
USER texume

# Set MIGRATE_ON_START=true to run pending migrations before the service starts.
CMD ["sh", "-c", "exec uvicorn app.main:create_app --factory --host 0.0.0.0 --port ${PORT:-10000} --no-access-log"]
