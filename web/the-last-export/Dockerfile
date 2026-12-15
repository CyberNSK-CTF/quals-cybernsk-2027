FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DATA_DIR=/data
WORKDIR /srv/checkpoint
RUN groupadd --system challenge && useradd --system --gid challenge --home-dir /nonexistent challenge \
    && mkdir -p /data && chown challenge:challenge /data
COPY app/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY app/checkpoint ./checkpoint
COPY app/wsgi.py ./wsgi.py

FROM python:3.12-slim AS renderer
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv/renderer
RUN groupadd --system renderer && useradd --system --gid renderer --home-dir /nonexistent renderer
COPY app/renderer/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY app/renderer ./renderer
USER renderer
EXPOSE 8090
CMD ["gunicorn", "--no-control-socket", "--workers=1", "--threads=8", "--bind=0.0.0.0:8090", "--error-logfile=-", "--capture-output", "renderer.app:app"]

FROM base AS runtime
USER challenge
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/healthz',timeout=2)"
CMD ["gunicorn", "--no-control-socket", "--workers=1", "--threads=8", "--bind=0.0.0.0:8080", "--error-logfile=-", "--capture-output", "wsgi:app"]
