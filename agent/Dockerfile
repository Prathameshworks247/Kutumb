FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim
ENV PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1
RUN adduser --disabled-password --gecos "" --home /app --uid 10001 appuser
USER appuser
WORKDIR /app
COPY --chown=appuser pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev
COPY --chown=appuser *.py ./
CMD ["uv", "run", "--no-sync", "agent.py", "start"]
