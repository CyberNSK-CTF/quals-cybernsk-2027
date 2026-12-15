FROM python:3.14-slim

ENV POETRY_VERSION=2.4.2 \
    POETRY_VIRTUALENVS_CREATE=false \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN pip install --no-cache-dir "poetry==$POETRY_VERSION"

COPY libs/auth_lib /libs/auth_lib
COPY security_service/pyproject.toml security_service/poetry.lock ./

RUN poetry install --only main --no-root --no-interaction --no-ansi

COPY security_service/ .

EXPOSE 8000

CMD ["python", "main.py"]
