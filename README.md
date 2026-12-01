# Ultrathink Labs — High-Speed Pure-HTTP Data & Remote MCP API Gateway

Sub-second Starlette ASGI gateway serving 10 pure-HTTP intelligence APIs + Streamable JSON-RPC 2.0 Remote MCP (`POST /mcp`) + OpenAPI 3.1 (`GET /openapi.json`).

## Features
- **Zero Headless Browsers:** Pure Python stdlib HTTP engines with 180s in-memory TTL caching (`<1ms` cached responses).
- **Zero-Database Monetization:** Accepts `X-RapidAPI-Proxy-Secret`, `X-Zyla-Secret`, static `X-API-Key`, and **live Polar.sh License Keys** (`POLAR_ORG_ID`, auto-cached 5 mins).
- **1-Click Deploy:** Includes `render.yaml` Blueprint (`plan: free`, `healthCheckPath: /health`) and dynamic `${PORT:-8080}` `Dockerfile`.

## Endpoints
- `GET /health`
- `GET /openapi.json`
- `POST /mcp` (JSON-RPC 2.0: `initialize`, `tools/list`, `tools/call`)
- `GET /v1/ats-jobs`, `/v1/enrich-domain`, `/v1/google-news`, `/v1/appstore-reviews`, `/v1/seo-geo-audit`, `/v1/podcast-leads`, `/v1/shopify-catalog`, `/v1/substack-posts`, `/v1/sec-form4-buys`, `/v1/biotech-catalysts`
