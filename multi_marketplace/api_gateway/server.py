#!/usr/bin/env python3
"""Ultrathink Labs Unified Multi-Marketplace API + OpenAPI 3.1 + Remote MCP Gateway (Starlette ASGI).

Single high-speed HTTP codebase powering:
  - RapidAPI (Nokia API Hub) — 75% rev share (crushes slow browser scrapers on latency & uptime!)
  - Zyla API Hub — 80% rev share @ 99.9%+ uptime
  - APILayer — 85% rev share
  - Postman Public API Network — free top-of-funnel -> Polar.sh API keys
  - n8n Verified Community Node & CASA-Exempt Google Sheets Add-on -> Polar.sh metered/license billing
  - Remote MCP (`POST /mcp` JSON-RPC 2.0) — free discovery via Glama / Official MCP Registry -> Polar.sh
"""

from __future__ import annotations

import importlib.util
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from starlette.applications import Starlette
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

ROOT = Path(__file__).resolve().parent.parent.parent
ACTORS_DIR = ROOT / "apify_actors"

# TTL cache (seconds) for ultra-fast repeat responses (<5ms cached -> boosts RapidAPI Popularity Score!)
CACHE_TTL_SEC = int(os.environ.get("CACHE_TTL_SEC", "180"))
POLAR_CACHE_TTL_SEC = int(os.environ.get("POLAR_CACHE_TTL_SEC", "300"))
_CACHE: dict[str, tuple[float, Any]] = {}
_POLAR_KEY_CACHE: dict[str, tuple[float, bool]] = {}
_MODULE_CACHE: dict[str, Any] = {}


def load_engine(slug: str):
    if slug not in _MODULE_CACHE:
        src_path = ACTORS_DIR / slug / "src/main.py"
        spec = importlib.util.spec_from_file_location(f"engine_{slug.replace('-', '_')}", src_path)
        assert spec and spec.loader, f"Cannot load {src_path}"
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        _MODULE_CACHE[slug] = mod
    return _MODULE_CACHE[slug]


def run_cached(slug: str, cfg: dict[str, Any]) -> tuple[list[dict[str, Any]], bool, float]:
    key = f"{slug}:{json.dumps(cfg, sort_keys=True)}"
    now = time.monotonic()
    t0 = time.perf_counter()
    hit = _CACHE.get(key)
    if hit and (now - hit[0]) < CACHE_TTL_SEC:
        return hit[1], True, round((time.perf_counter() - t0) * 1000.0, 2)
    mod = load_engine(slug)
    rows = mod.collect_records(cfg)
    _CACHE[key] = (now, rows)
    if len(_CACHE) > 256:
        oldest = min(_CACHE.items(), key=lambda kv: kv[1][0])[0]
        _CACHE.pop(oldest, None)
    return rows, False, round((time.perf_counter() - t0) * 1000.0, 2)


def _validate_polar_license(key: str) -> bool:
    org_id = os.environ.get("POLAR_ORG_ID", "").strip()
    if not org_id or not key or len(key) < 8:
        return False
    now = time.monotonic()
    cached = _POLAR_KEY_CACHE.get(key)
    if cached and (now - cached[0]) < POLAR_CACHE_TTL_SEC:
        return cached[1]
    ok = False
    try:
        payload = json.dumps({"key": key, "organization_id": org_id}).encode("utf-8")
        req = urllib.request.Request(
            "https://api.polar.sh/v1/customer-portal/license-keys/validate",
            data=payload,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            if resp.status == 200:
                body = json.loads(resp.read().decode("utf-8"))
                ok = str(body.get("status", "granted")).lower() == "granted"
    except (urllib.error.URLError, TimeoutError, ValueError):
        ok = False
    _POLAR_KEY_CACHE[key] = (now, ok)
    if len(_POLAR_KEY_CACHE) > 512:
        oldest = min(_POLAR_KEY_CACHE.items(), key=lambda kv: kv[1][0])[0]
        _POLAR_KEY_CACHE.pop(oldest, None)
    return ok


def check_auth(request: Request) -> JSONResponse | None:
    """Enforces RapidAPI/Zyla proxy secret, static API key, OR live Polar.sh License Key."""
    mode = os.environ.get("GATEWAY_AUTH_MODE", "open").lower()
    if mode != "enforced":
        return None
    rapid_secret = os.environ.get("RAPIDAPI_PROXY_SECRET", "")
    zyla_secret = os.environ.get("ZYLA_PROXY_SECRET", "")
    valid_keys = {k.strip() for k in os.environ.get("GATEWAY_API_KEYS", "").split(",") if k.strip()}
    if rapid_secret and request.headers.get("x-rapidapi-proxy-secret") == rapid_secret:
        return None
    if zyla_secret and request.headers.get("x-zyla-secret") == zyla_secret:
        return None
    bearer = request.headers.get("authorization", "").removeprefix("Bearer ").strip()
    api_key = request.headers.get("x-api-key") or request.headers.get("x-polar-license-key") or bearer
    if api_key and (api_key in valid_keys or _validate_polar_license(api_key)):
        return None
    return JSONResponse(
        {"error": "Unauthorized. Supply X-API-Key, X-Polar-License-Key, or RapidAPI subscription headers."},
        status_code=401,
    )


def _envelope(slug: str, rows: list[dict[str, Any]], cached: bool, ms: float) -> JSONResponse:
    return JSONResponse({
        "provider": "ultrathink-labs",
        "engine": slug,
        "count": len(rows),
        "cached": cached,
        "latency_ms": ms,
        "data": rows,
    })


async def health(_: Request) -> JSONResponse:
    return JSONResponse({"status": "ok", "provider": "ultrathink-labs", "engines": 10, "cache_entries": len(_CACHE)})


async def ep_ats_jobs(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    companies = [c.strip() for c in (q.get("companies") or "greenhouse:stripe,ashby:linear").split(",") if c.strip()]
    kws = [k.strip() for k in (q.get("keywords") or "").split(",") if k.strip()]
    cfg = {
        "companies": companies[:20],
        "titleKeywords": kws,
        "remoteOnly": (q.get("remote_only") or "").lower() == "true",
        "maxJobsPerCompany": min(200, max(1, int(q.get("limit") or 20))),
    }
    rows, cached, ms = run_cached("ats-direct-jobs-api", cfg)
    return _envelope("ats-direct-jobs-api", rows, cached, ms)


async def ep_enrich_domain(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    domains = [d.strip() for d in (q.get("domains") or q.get("domain") or "apify.com").split(",") if d.strip()]
    cfg = {"domains": domains[:10], "maxPagesPerDomain": min(6, max(1, int(q.get("max_pages") or 3))), "checkDnsMx": True}
    rows, cached, ms = run_cached("website-contact-email-tech-extractor", cfg)
    return _envelope("website-contact-email-tech-extractor", rows, cached, ms)


async def ep_google_news(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    queries = [x.strip() for x in (q.get("q") or "NVIDIA").split(",") if x.strip()]
    cfg = {
        "queries": queries[:10],
        "timeWindow": q.get("when") or "7d",
        "country": q.get("country") or "US",
        "language": q.get("lang") or "en",
        "maxArticlesPerQuery": min(50, max(1, int(q.get("limit") or 15))),
    }
    rows, cached, ms = run_cached("google-news-intelligence", cfg)
    return _envelope("google-news-intelligence", rows, cached, ms)


async def ep_appstore_reviews(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    app_ids = [x.strip() for x in (q.get("app_ids") or q.get("app_id") or "").split(",") if x.strip()]
    countries = [x.strip() for x in (q.get("countries") or "us").split(",") if x.strip()]
    cfg = {"appIds": app_ids, "searchTerm": q.get("search") or "", "countries": countries[:5]}
    rows, cached, ms = run_cached("appstore-reviews-intelligence", cfg)
    return _envelope("appstore-reviews-intelligence", rows, cached, ms)


async def ep_seo_geo_audit(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    urls = [x.strip() for x in (q.get("urls") or q.get("url") or "https://apify.com").split(",") if x.strip()]
    cfg = {"urls": urls[:10], "checkRobotsAndLlmsTxt": (q.get("check_aux") or "true").lower() != "false"}
    rows, cached, ms = run_cached("technical-seo-audit-pro", cfg)
    return _envelope("technical-seo-audit-pro", rows, cached, ms)


async def ep_podcast_leads(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    kws = [x.strip() for x in (q.get("keywords") or q.get("q") or "SaaS founders").split(",") if x.strip()]
    cfg = {"keywords": kws[:5], "maxPodcastsPerKeyword": min(30, max(1, int(q.get("limit") or 8))), "maxRecentEpisodes": 2}
    rows, cached, ms = run_cached("podcast-leads-transcript-finder", cfg)
    return _envelope("podcast-leads-transcript-finder", rows, cached, ms)


async def ep_shopify_catalog(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    stores = [x.strip() for x in (q.get("stores") or q.get("store") or "colourpop.com").split(",") if x.strip()]
    cfg = {"storeUrls": stores[:5], "maxProductsPerStore": min(100, max(1, int(q.get("limit") or 20))), "includeStoreAppStack": True}
    rows, cached, ms = run_cached("shopify-store-catalog-intel", cfg)
    return _envelope("shopify-store-catalog-intel", rows, cached, ms)


async def ep_substack_posts(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    pubs = [x.strip() for x in (q.get("publications") or q.get("pub") or "https://www.lennysnewsletter.com").split(",") if x.strip()]
    cfg = {"publications": pubs[:5], "maxPostsPerPublication": min(50, max(1, int(q.get("limit") or 10))), "sortBy": q.get("sort") or "new"}
    rows, cached, ms = run_cached("substack-newsletter-extractor", cfg)
    return _envelope("substack-newsletter-extractor", rows, cached, ms)


async def ep_sec_form4(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    cfg = {"maxFilingsToInspect": min(50, max(5, int(q.get("filings") or 25))), "minPurchaseUsd": float(q.get("min_usd") or 10000)}
    rows, cached, ms = run_cached("sec-edgar-insider-clusters", cfg)
    return _envelope("sec-edgar-insider-clusters", rows, cached, ms)


async def ep_biotech_catalysts(request: Request) -> JSONResponse:
    if (err := check_auth(request)):
        return err
    q = request.query_params
    cfg = {"condition": q.get("condition") or "", "maxStudies": min(50, max(1, int(q.get("limit") or 15)))}
    rows, cached, ms = run_cached("biotech-fda-catalyst-radar", cfg)
    return _envelope("biotech-fda-catalyst-radar", rows, cached, ms)


MCP_TOOL_MAP = {
    "ats_direct_jobs": ("ats-direct-jobs-api", "Pull live open jobs directly from Greenhouse, Lever, and Ashby ATS APIs."),
    "enrich_domain_tech": ("website-contact-email-tech-extractor", "Extract verified emails, phones, socials, and 35+ tech-stack fingerprints from domains."),
    "google_news_intel": ("google-news-intelligence", "Fetch deduplicated Google News articles with publisher domains and sentiment."),
    "appstore_reviews": ("appstore-reviews-intelligence", "Extract live 2026 Apple App Store customer reviews with bug/paywall signal tags."),
    "seo_geo_audit": ("technical-seo-audit-pro", "Audit URLs for 0-100 Technical SEO and AI-Search (llms.txt / GEO) readiness."),
    "podcast_host_leads": ("podcast-leads-transcript-finder", "Find niche podcasts with verified <itunes:email> host booking emails and RSS transcripts."),
    "shopify_catalog_apps": ("shopify-store-catalog-intel", "Extract Shopify product catalogs, discounts, and installed apps (Klaviyo/Yotpo/Recharge)."),
    "substack_archive": ("substack-newsletter-extractor", "Pull Substack newsletter posts, likes/comments/restacks, and excerpts."),
    "sec_form4_cash_buys": ("sec-edgar-insider-clusters", "Parse SEC Form 4 XML for true Code P open-market executive cash stock purchases."),
    "biotech_phase3_catalysts": ("biotech-fda-catalyst-radar", "Surface active industry Phase-3 clinical trial primary completion catalysts."),
}


async def ep_mcp(request: Request) -> JSONResponse:
    """Lightweight JSON-RPC 2.0 Streamable HTTP MCP Endpoint (works with Claude, Cursor, Glama, Official MCP Registry)."""
    if (err := check_auth(request)):
        return err
    body = await request.json()
    req_id = body.get("id")
    method = body.get("method")
    if method == "initialize":
        return JSONResponse({
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": "2024-11-05",
                "serverInfo": {"name": "ultrathink-labs-mcp-gateway", "version": "1.0.0"},
                "capabilities": {"tools": {}},
            },
        })
    if method == "tools/list":
        tools = [
            {"name": name, "description": desc, "inputSchema": {"type": "object", "properties": {}}}
            for name, (_, desc) in MCP_TOOL_MAP.items()
        ]
        return JSONResponse({"jsonrpc": "2.0", "id": req_id, "result": {"tools": tools}})
    if method == "tools/call":
        params = body.get("params") or {}
        tname = params.get("name")
        args = params.get("arguments") or {}
        if tname not in MCP_TOOL_MAP:
            return JSONResponse({"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Unknown tool: {tname}"}})
        slug = MCP_TOOL_MAP[tname][0]
        rows, cached, ms = run_cached(slug, args)
        return JSONResponse({
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {"content": [{"type": "text", "text": json.dumps({"count": len(rows), "cached": cached, "latency_ms": ms, "data": rows[:25]})}]},
        })
    return JSONResponse({"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Unsupported method: {method}"}})


OPENAPI_SPEC: dict[str, Any] = {
    "openapi": "3.1.0",
    "info": {
        "title": "Ultrathink Labs High-Speed Pure-HTTP Data & AI Intelligence API",
        "version": "1.0.0",
        "description": "Sub-second pure-HTTP APIs for Direct ATS Jobs (Greenhouse/Lever/Ashby), B2B Domain Email & Tech-Stack Enrichment, Technical SEO + llms.txt GEO Auditing, Google News, Live 2026 Apple App Store Reviews, Podcast Host Emails, Shopify Catalogs, Substack, SEC Form 4 Cash Buys & Biotech Phase-3 Catalysts.",
    },
    "servers": [{"url": "https://api.ultrathink-labs.example", "description": "Replace with your Render / Fly.io / Cloudflare URL"}],
    "components": {
        "securitySchemes": {
            "ApiKeyAuth": {"type": "apiKey", "in": "header", "name": "X-API-Key"},
            "RapidAPIKey": {"type": "apiKey", "in": "header", "name": "X-RapidAPI-Key"},
        }
    },
    "paths": {
        "/v1/ats-jobs": {"get": {"operationId": "getAtsJobs", "summary": "Direct ATS Jobs (Greenhouse, Lever & Ashby)", "parameters": [{"name": "companies", "in": "query", "schema": {"type": "string", "default": "greenhouse:stripe,ashby:linear"}}, {"name": "keywords", "in": "query", "schema": {"type": "string"}}, {"name": "remote_only", "in": "query", "schema": {"type": "boolean"}}, {"name": "limit", "in": "query", "schema": {"type": "integer", "default": 20}}], "responses": {"200": {"description": "Normalized ATS jobs JSON"}}}},
        "/v1/enrich-domain": {"get": {"operationId": "enrichDomain", "summary": "B2B Domain Emails, Phones, Socials & 35+ Tech Stack", "parameters": [{"name": "domains", "in": "query", "schema": {"type": "string", "default": "stripe.com,apify.com"}}, {"name": "max_pages", "in": "query", "schema": {"type": "integer", "default": 3}}], "responses": {"200": {"description": "Enriched domains JSON"}}}},
        "/v1/google-news": {"get": {"operationId": "getGoogleNews", "summary": "Google News Real-Time Articles & Sentiment", "parameters": [{"name": "q", "in": "query", "schema": {"type": "string", "default": "NVIDIA"}}, {"name": "when", "in": "query", "schema": {"type": "string", "default": "7d"}}, {"name": "country", "in": "query", "schema": {"type": "string", "default": "US"}}, {"name": "limit", "in": "query", "schema": {"type": "integer", "default": 15}}], "responses": {"200": {"description": "Deduplicated articles JSON"}}}},
        "/v1/appstore-reviews": {"get": {"operationId": "getAppStoreReviews", "summary": "Live 2026 Apple App Store Reviews & Bug Signals", "parameters": [{"name": "app_ids", "in": "query", "schema": {"type": "string", "default": "1232780281"}}, {"name": "countries", "in": "query", "schema": {"type": "string", "default": "us"}}], "responses": {"200": {"description": "Reviews with bug/paywall signal tags"}}}},
        "/v1/seo-geo-audit": {"get": {"operationId": "auditSeoGeo", "summary": "Technical SEO & AI-Search (llms.txt / GEO) 0-100 Auditor", "parameters": [{"name": "urls", "in": "query", "schema": {"type": "string", "default": "https://apify.com,https://stripe.com"}}], "responses": {"200": {"description": "0-100 SEO & GEO audit reports"}}}},
        "/v1/podcast-leads": {"get": {"operationId": "getPodcastLeads", "summary": "Apple Podcasts Host Booking Emails & RSS Transcripts", "parameters": [{"name": "keywords", "in": "query", "schema": {"type": "string", "default": "SaaS founders"}}, {"name": "limit", "in": "query", "schema": {"type": "integer", "default": 8}}], "responses": {"200": {"description": "Podcast host leads JSON"}}}},
        "/v1/shopify-catalog": {"get": {"operationId": "getShopifyCatalog", "summary": "Shopify Store Product Catalog, Pricing & App Stack", "parameters": [{"name": "stores", "in": "query", "schema": {"type": "string", "default": "colourpop.com"}}, {"name": "limit", "in": "query", "schema": {"type": "integer", "default": 20}}], "responses": {"200": {"description": "Products & installed apps JSON"}}}},
        "/v1/substack-posts": {"get": {"operationId": "getSubstackPosts", "summary": "Substack Newsletter Archives & Engagement Velocity", "parameters": [{"name": "publications", "in": "query", "schema": {"type": "string", "default": "https://www.lennysnewsletter.com"}}, {"name": "limit", "in": "query", "schema": {"type": "integer", "default": 10}}], "responses": {"200": {"description": "Substack posts JSON"}}}},
        "/v1/sec-form4-buys": {"get": {"operationId": "getSecForm4Buys", "summary": "SEC EDGAR Form 4 Code-P Executive Open-Market Cash Buys", "parameters": [{"name": "filings", "in": "query", "schema": {"type": "integer", "default": 25}}, {"name": "min_usd", "in": "query", "schema": {"type": "number", "default": 10000}}], "responses": {"200": {"description": "Code P executive cash buys JSON"}}}},
        "/v1/biotech-catalysts": {"get": {"operationId": "getBiotechCatalysts", "summary": "Biotech Phase-3 Clinical Trial Completion Catalysts", "parameters": [{"name": "condition", "in": "query", "schema": {"type": "string"}}, {"name": "limit", "in": "query", "schema": {"type": "integer", "default": 15}}], "responses": {"200": {"description": "Phase-3 catalysts JSON"}}}},
    },
}


async def ep_openapi(_: Request) -> JSONResponse:
    return JSONResponse(OPENAPI_SPEC)


routes = [
    Route("/health", health, methods=["GET"]),
    Route("/openapi.json", ep_openapi, methods=["GET"]),
    Route("/mcp", ep_mcp, methods=["POST"]),
    Route("/v1/ats-jobs", ep_ats_jobs, methods=["GET"]),
    Route("/v1/enrich-domain", ep_enrich_domain, methods=["GET"]),
    Route("/v1/google-news", ep_google_news, methods=["GET"]),
    Route("/v1/appstore-reviews", ep_appstore_reviews, methods=["GET"]),
    Route("/v1/seo-geo-audit", ep_seo_geo_audit, methods=["GET"]),
    Route("/v1/podcast-leads", ep_podcast_leads, methods=["GET"]),
    Route("/v1/shopify-catalog", ep_shopify_catalog, methods=["GET"]),
    Route("/v1/substack-posts", ep_substack_posts, methods=["GET"]),
    Route("/v1/sec-form4-buys", ep_sec_form4, methods=["GET"]),
    Route("/v1/biotech-catalysts", ep_biotech_catalysts, methods=["GET"]),
]

app = Starlette(debug=False, routes=routes)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
