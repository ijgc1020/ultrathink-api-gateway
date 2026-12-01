FROM python:3.12-slim
WORKDIR /app
COPY multi_marketplace/api_gateway/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY apify_actors ./apify_actors
COPY multi_marketplace/api_gateway ./multi_marketplace/api_gateway
ENV PYTHONPATH=/app
ENV PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "uvicorn multi_marketplace.api_gateway.server:app --host 0.0.0.0 --port ${PORT:-8080}"]
