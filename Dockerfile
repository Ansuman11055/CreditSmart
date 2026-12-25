FROM node:24-slim AS website
WORKDIR /site
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM python:3.12-slim
# scikit-learn needs the OpenMP library
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app app
COPY src src
COPY models models
COPY --from=website /site/dist dist
RUN useradd --create-home web
USER web
ENV ENVIRONMENT=production PORT=7860
EXPOSE 7860
# Visitors could fake their address through proxy headers, so app/core/limits.py reads the one that is safe
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port $PORT --no-proxy-headers"]
