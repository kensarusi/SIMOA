FROM python:3.12-slim
WORKDIR /workspace/backend
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app app
COPY backend/certs certs
COPY backend/migrations/postgres migrations/postgres
COPY scripts/demo_invernadero.py /workspace/scripts/demo_invernadero.py
CMD ["sh", "-c", "python -m app.seed_admin && python -m app.seed_demo_users && exec python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
