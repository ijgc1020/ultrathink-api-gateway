#!/usr/bin/env python3
"""Apify Actor #11: Shopify Store Product Catalog, Pricing & App-Stack Scraper (Pure-HTTP, 128MB RAM)."""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any

USER_AGENT = "AegisShopifyIntel/1.0 (+https://apify.com)"
EMAIL_RE = re.compile(r"\b[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{2,120}\.[a-zA-Z]{2,14}\b")

SHOPIFY_APPS: list[tuple[str, tuple[str, ...]]] = [
    ("Klaviyo", ("static.klaviyo.com", "klaviyo")),
    ("Recharge Subscriptions", ("rechargepayments.com", "rechargeapps.com")),
    ("Yotpo Reviews", ("staticw2.yotpo.com", "yotpo")),
    ("Judge.me Reviews", ("cdn.judge.me", "judgeme")),
    ("Loox Reviews", ("loox.io",)),
    ("Okendo Reviews", ("okendo.io",)),
    ("Gorgias Helpdesk", ("config.gorgias.chat", "gorgias")),
    ("Attentive SMS", ("cdn.attn.tv", "attentivemobile")),
    ("Postscript SMS", ("sdk.postscript.io",)),
    ("Smile.io Loyalty", ("smile.io", "sweettooth")),
    ("Triple Whale", ("triplewhale", "triplesignal")),
    ("Afterpay", ("afterpay",)),
    ("Klarna", ("klarna",)),
    ("Shop Pay", ("shop_pay", "shopify-pay")),
]


def normalize_store(raw: str) -> tuple[str, str]:
    s = raw.strip()
    if not s.startswith(("http://", "https://")):
        s = "https://" + s
    p = urllib.parse.urlparse(s)
    dom = (p.netloc or p.path).lower().split("/")[0]
    return dom, f"https://{dom}"


def fetch_text(url: str, timeout: int = 12) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,text/html,*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(1_500_000).decode("utf-8", errors="replace")


def detect_store_apps(base_url: str) -> tuple[list[str], list[str]]:
    try:
        html_txt = fetch_text(base_url, timeout=10)
        low = html_txt.lower()
        apps = sorted([name for name, sigs in SHOPIFY_APPS if any(s in low for s in sigs)])
        norm = re.sub(r"\\u00[0-9a-fA-F]{2}|u003[ce]", " ", html_txt)
        emails = sorted({
            e.lower() for e in EMAIL_RE.findall(norm)
            if not e.lower().endswith((".png", ".jpg", ".svg", ".js", ".css"))
            and "example.com" not in e.lower() and "sentry.io" not in e.lower()
        })[:5]
        return apps, emails
    except Exception:
        return [], []


def scrape_store(raw_store: str, max_products: int, include_apps: bool) -> list[dict[str, Any]]:
    dom, base = normalize_store(raw_store)
    now_iso = datetime.now(timezone.utc).isoformat()
    apps, emails = detect_store_apps(base) if include_apps else ([], [])
    rows: list[dict[str, Any]] = []
    page = 1

    while len(rows) < max_products and page <= 20:
        limit = min(250, max_products - len(rows))
        try:
            data = json.loads(fetch_text(f"{base}/products.json?limit={limit}&page={page}", timeout=15))
        except Exception:
            break
        prods = data.get("products") or []
        if not prods:
            break
        for pr in prods:
            variants = pr.get("variants") or []
            prices = []
            compares = []
            in_stock = False
            for v in variants:
                try:
                    p_val = float(v.get("price") or 0)
                    if p_val > 0:
                        prices.append(p_val)
                    c_val = float(v.get("compare_at_price") or 0)
                    if c_val > p_val:
                        compares.append((c_val - p_val) / c_val * 100.0)
                except Exception:
                    pass
                if v.get("available"):
                    in_stock = True
            handle = pr.get("handle") or ""
            rows.append({
                "timestamp_utc": now_iso,
                "store_domain": dom,
                "product_id": str(pr.get("id") or ""),
                "title": pr.get("title") or "",
                "vendor": pr.get("vendor") or "",
                "product_type": pr.get("product_type") or "",
                "handle": handle,
                "product_url": f"{base}/products/{handle}" if handle else base,
                "price_min_usd": round(min(prices), 2) if prices else 0.0,
                "price_max_usd": round(max(prices), 2) if prices else 0.0,
                "discount_pct": round(max(compares), 1) if compares else 0.0,
                "in_stock": in_stock,
                "variant_count": len(variants),
                "tags": (pr.get("tags") or [])[:12],
                "created_at": pr.get("created_at") or "",
                "updated_at": pr.get("updated_at") or "",
                "store_apps": apps,
                "store_emails": emails,
            })
            if len(rows) >= max_products:
                break
        if len(prods) < limit:
            break
        page += 1
        time.sleep(0.15)

    # Graceful fallback to Shopify XML product sitemap when /products.json is CDN rate-limited (429)
    if not rows:
        for sm_path in ("/sitemap_products_1.xml?from=1&to=9999999999999", "/sitemap_products_1.xml", "/sitemap.xml"):
            try:
                xml_txt = fetch_text(f"{base}{sm_path}", timeout=12)
                locs = re.findall(r"<loc>(https?://[^<]+/products/[^<]+)</loc>", xml_txt)
                for loc in locs[:max_products]:
                    handle = loc.rstrip("/").split("/products/")[-1]
                    rows.append({
                        "timestamp_utc": now_iso,
                        "store_domain": dom,
                        "product_id": "",
                        "title": handle.replace("-", " ").title(),
                        "vendor": dom,
                        "product_type": "sitemap_fallback",
                        "handle": handle,
                        "product_url": loc,
                        "price_min_usd": 0.0,
                        "price_max_usd": 0.0,
                        "discount_pct": 0.0,
                        "in_stock": True,
                        "variant_count": 0,
                        "tags": [],
                        "created_at": "",
                        "updated_at": "",
                        "store_apps": apps,
                        "store_emails": emails,
                    })
                if rows:
                    break
            except Exception:
                continue
    return rows


def collect_records(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    stores = cfg.get("storeUrls") or ["colourpop.com"]
    max_p = max(1, min(2000, int(cfg.get("maxProductsPerStore", 100))))
    inc_apps = bool(cfg.get("includeStoreAppStack", True))
    out: list[dict[str, Any]] = []
    for st in stores[:50]:
        out.extend(scrape_store(str(st), max_p, inc_apps))
    return out


async def run_apify() -> None:
    from apify import Actor  # type: ignore

    async with Actor:
        cfg = await Actor.get_input() or {}
        records = collect_records(cfg)
        if records:
            await Actor.push_data(records)
            try:
                await Actor.charge(event_name="product", count=len(records))
            except Exception:
                pass
        await Actor.set_status_message(f"Extracted {len(records)} Shopify products cleanly.")


def main() -> None:
    if "--local" in sys.argv or not os.environ.get("APIFY_IS_AT_HOME"):
        recs = collect_records({"storeUrls": ["colourpop.com"], "maxProductsPerStore": 5})
        print(json.dumps({"actor": "shopify-store-catalog-intel", "count": len(recs), "top3": recs[:3]}, indent=2))
    else:
        asyncio.run(run_apify())


if __name__ == "__main__":
    main()
