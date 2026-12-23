FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# O contexto do build é a raiz do repositório: requirements.txt único lá, código em backend/.
# O psycopg[binary] já traz a biblioteca cliente do PostgreSQL: nenhum pacote do sistema a instalar.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ .

EXPOSE 8000
# --no-access-log: a busca de pacientes leva nome ou CPF na URL; erros continuam no log.
CMD ["sh", "-c", "python manage.py ensure_db && python manage.py migrate && uvicorn config.asgi:application --host 0.0.0.0 --port 8000 --no-access-log"]
