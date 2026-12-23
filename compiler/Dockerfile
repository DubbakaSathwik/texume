FROM ubuntu:24.04

RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      python3 python3-venv texlive-latex-recommended texlive-latex-extra texlive-fonts-recommended \
      lmodern tex-gyre \
 && rm -rf /var/lib/apt/lists/* /usr/share/doc /usr/share/man

RUN python3 -m venv /opt/uv && /opt/uv/bin/pip install --no-cache-dir uv==0.14.0

WORKDIR /srv
COPY pyproject.toml uv.lock ./
RUN /opt/uv/bin/uv sync --frozen --no-dev --no-cache --no-python-downloads
COPY app ./app
RUN chmod 700 /srv

ENV PATH="/srv/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

# The service itself starts as root only so it can hand LaTeX to a weaker user (see app/latex.py).
CMD ["sh", "-c", "exec uvicorn app.main:create_app --factory --host 0.0.0.0 --port ${PORT:-10000} --no-access-log"]
