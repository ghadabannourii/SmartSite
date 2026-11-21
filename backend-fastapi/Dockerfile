# syntax=docker/dockerfile:1

# Runtime-only image: this is a simulated AI service, no build toolchain needed
# after the pinned requirements are installed. Python 3.11 matches CI.
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Copy the manifest first so dependency installation is cached independently
# of application source changes.
COPY requirements.txt ./
RUN python -m pip install --no-cache-dir --upgrade pip \
 && python -m pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Keep the shared rate-limit SQLite file writable by an unprivileged user.
RUN useradd --create-home --uid 10001 appuser \
 && mkdir -p /app/var \
 && chown -R appuser:appuser /app
USER appuser

EXPOSE 8001

# /api/v1/health is public and excluded from rate limiting. TrustedHostMiddleware
# accepts 127.0.0.1 by default, so the probe works without extra configuration.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import sys,urllib.request; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8001/api/v1/health', timeout=4).status == 200 else 1)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001", "--no-access-log"]
