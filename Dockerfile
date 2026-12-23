# The whole of Texume in one image: the website, the API and the LaTeX compiler.
# scripts/start.sh explains how they are kept apart while running.
#   docker build -t texume .
#   docker build -t texume-compiler --target compiler .   (the compiler alone, for tests)

FROM node:22-bookworm-slim AS site
WORKDIR /site
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
ENV NEXT_PUBLIC_API_BASE_URL=same-origin NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM ubuntu:26.04 AS compiler
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      ca-certificates python3 python3-venv \
      texlive-latex-recommended texlive-latex-extra texlive-fonts-recommended lmodern tex-gyre \
 && rm -rf /var/lib/apt/lists/* /usr/share/doc /usr/share/man
RUN python3 -m venv /opt/uv && /opt/uv/bin/pip install --no-cache-dir uv==0.14.0
WORKDIR /srv/compiler
COPY compiler/pyproject.toml compiler/uv.lock ./
RUN /opt/uv/bin/uv sync --frozen --no-dev --no-cache --no-python-downloads
COPY compiler/app ./app
RUN chmod 700 /srv/compiler
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
# Starts as root only so it can hand LaTeX to a weaker user (see app/latex.py).
CMD ["sh", "-c", "exec .venv/bin/uvicorn app.main:create_app --factory --host 0.0.0.0 --port ${PORT:-10000} --no-access-log"]

FROM compiler
WORKDIR /srv/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN UV_PYTHON_INSTALL_DIR=/opt/python /opt/uv/bin/uv sync --frozen --no-dev --no-cache \
      --managed-python --python 3.13
COPY backend/app ./app
COPY backend/migrations ./migrations
COPY --from=site /site/out /srv/site
# 10002 is the API's user. LaTeX's user, 10001, cannot open this folder.
RUN chgrp -R 10002 /srv/backend && chmod 750 /srv/backend
COPY scripts/start.sh /srv/start.sh
WORKDIR /srv
CMD ["/srv/start.sh"]
