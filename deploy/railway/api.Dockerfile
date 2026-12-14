FROM python:3.12-slim AS demo-migrations
COPY backend/migrations/*.sql /migrations/
# Use synthetic contacts in the hosted demo. Keep the local migrations intact.
RUN sed -Ei 's/[[:alnum:]._%+-]+@gmail\.com/demo-contacto@example.org/g' /migrations/023_multitenant_organizations.sql \
 && sed -Ei 's/[[:alnum:]._%+-]+@gmail\.com/demo-superadmin@example.org/g; s/[[:alnum:]._%+-]+@simoa\.org/demo-operador@example.org/g' /migrations/024_associate_existing_data_to_initial_org.sql

FROM python:3.12-slim
WORKDIR /workspace/backend
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app app
COPY --from=demo-migrations /migrations ./migrations
COPY deploy/railway/bootstrap_demo.py deploy/railway/demo_gateway.py deploy/railway/provision_demo.py .
CMD ["sh", "-c", "exec python -m uvicorn demo_gateway:app --host 0.0.0.0 --port ${PORT:-8000}"]
