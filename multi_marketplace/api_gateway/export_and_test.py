#!/usr/bin/env python3
"""Exports static OpenAPI 3.1 JSON (RapidAPI / Zyla / APILayer import) & Postman Collection v2.1 + live ASGI tests."""

from __future__ import annotations

import json
from pathlib import Path
from starlette.testclient import TestClient

from server import OPENAPI_SPEC, app

OUT_DIR = Path(__file__).resolve().parent


def export_postman() -> dict:
    items = []
    for path_str, methods in OPENAPI_SPEC["paths"].items():
        get_spec = methods["get"]
        q_params = [
            {"key": p["name"], "value": str(p.get("schema", {}).get("default", ""))}
            for p in get_spec.get("parameters", [])
        ]
        items.append({
            "name": get_spec["summary"],
            "request": {
                "method": "GET",
                "header": [{"key": "X-API-Key", "value": "{{ULTRATHINK_API_KEY}}"}],
                "url": {
                    "raw": "{{BASE_URL}}" + path_str,
                    "host": ["{{BASE_URL}}"],
                    "path": [seg for seg in path_str.strip("/").split("/") if seg],
                    "query": q_params,
                },
            },
        })
    return {
        "info": {
            "name": "Ultrathink Labs — 10 Pure-HTTP Data & AI Intelligence APIs",
            "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
            "description": OPENAPI_SPEC["info"]["description"],
        },
        "variable": [
            {"key": "BASE_URL", "value": "https://api.ultrathink-labs.example"},
            {"key": "ULTRATHINK_API_KEY", "value": "your_polar_or_rapidapi_key"},
        ],
        "item": items,
    }


def main() -> None:
    (OUT_DIR / "openapi.json").write_text(json.dumps(OPENAPI_SPEC, indent=2) + "\n", encoding="utf-8")
    (OUT_DIR / "postman_collection.json").write_text(json.dumps(export_postman(), indent=2) + "\n", encoding="utf-8")

    # Live end-to-end ASGI tests (including cache-hit latency verification + MCP JSON-RPC 2.0 test!)
    client = TestClient(app)
    r_health = client.get("/health")
    assert r_health.status_code == 200 and r_health.json()["engines"] == 10

    r_oa = client.get("/openapi.json")
    assert r_oa.status_code == 200 and len(r_oa.json()["paths"]) == 10

    # Test 3 live REST endpoints + verify 2nd call hits sub-5ms cache!
    for ep in [
        "/v1/ats-jobs?companies=ashby:linear&limit=3",
        "/v1/seo-geo-audit?urls=https://apify.com",
        "/v1/google-news?q=NVIDIA&limit=3",
    ]:
        r1 = client.get(ep)
        d1 = r1.json()
        assert r1.status_code == 200 and d1["count"] > 0 and d1["cached"] is False, f"Failed live {ep}: {d1}"
        r2 = client.get(ep)
        d2 = r2.json()
        assert r2.status_code == 200 and d2["cached"] is True and d2["latency_ms"] < 25.0, f"Cache failed {ep}: {d2}"
        print(f"  [PASS] {ep:46s} | items={d1['count']:2d} | cold={d1['latency_ms']:6.1f}ms -> cached={d2['latency_ms']:4.2f}ms")

    # Test Remote MCP JSON-RPC 2.0 `tools/list` + `tools/call`!
    m1 = client.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}).json()
    assert len(m1["result"]["tools"]) == 10
    m2 = client.post("/mcp", json={"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "seo_geo_audit", "arguments": {"urls": ["https://apify.com"]}}}).json()
    parsed = json.loads(m2["result"]["content"][0]["text"])
    assert parsed["count"] == 1 and parsed["data"][0]["seo_score"] == 100
    print(f"  [PASS] POST /mcp JSON-RPC 2.0 | 10 tools exposed | live seo_geo_audit score={parsed['data'][0]['seo_score']}/100")
    print("ALL GATEWAY REST, CACHE, OPENAPI 3.1, POSTMAN, AND MCP TESTS PASSED!")


if __name__ == "__main__":
    main()
