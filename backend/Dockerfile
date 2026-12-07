FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
COPY models/requirements_model.txt models/requirements_model.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# The model artifact (models/wildfire_risk_model.pkl + metrics.json) is copied as-is.
# It is never trained or overwritten during the build.
# Database migrations run automatically at application startup (alembic upgrade head).

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
