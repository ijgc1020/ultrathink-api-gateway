#!/usr/bin/env python3
"""Apify Actor #8: Apple App Store Reviews, Ratings & Bug-Signal Scraper (Pure-HTTP, 128MB RAM).

Uses Apple's live 2026 `apps.apple.com` `serialized-server-data` JSON payload (works after Apple
deprecated legacy iTunes RSS feeds) combined with official iTunes Search & Lookup APIs.
"""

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

USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
SERIALIZED_RE = re.compile(r'<script[^>]+id="serialized-server-data"[^>]*>(.*?)</script>', re.DOTALL)

SIGNAL_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("BUG_CRASH", ("crash", "crashes", "freeze", "freezes", "bug", "broken", "glitch", "stuck", "won't open", "blank screen")),
    ("BILLING_PAYWALL", ("subscription", "paywall", "charge", "charged", "refund", "expensive", "price", "cancel", "scam", "billing")),
    ("FEATURE_REQUEST", ("wish", "please add", "would love", "missing", "feature", "should allow", "need a way", "dark mode")),
    ("SLOW_PERFORMANCE", ("slow", "lag", "laggy", "loading", "battery", "drain", "overheat", "memory")),
    ("LOGIN_AUTH", ("login", "log in", "sign in", "password", "verification", "account locked", "2fa")),
]


def fetch_text(url: str, timeout: int = 15) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/json,*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(2_500_000).decode("utf-8", errors="replace")


def tag_signals(title: str, body: str) -> list[str]:
    low = f"{title} {body}".lower()
    return [tag for tag, kws in SIGNAL_RULES if any(k in low for k in kws)]


def lookup_app_meta(app_id: str, country: str) -> dict[str, Any]:
    try:
        d = json.loads(fetch_text(f"https://itunes.apple.com/lookup?id={urllib.parse.quote(app_id)}&country={country}", timeout=12))
        res = (d.get("results") or [{}])[0]
        return {
            "app_name": res.get("trackName") or "",
            "developer": res.get("artistName") or "",
            "bundle_id": res.get("bundleId") or "",
            "version": res.get("version") or "",
            "avg_rating": round(float(res.get("averageUserRating") or 0.0), 3),
            "rating_count": int(res.get("userRatingCount") or 0),
            "price_usd": float(res.get("price") or 0.0),
            "primary_genre": res.get("primaryGenreName") or "",
        }
    except Exception:
        return {}


def search_app_ids(term: str, country: str, limit: int = 3) -> list[str]:
    qs = urllib.parse.urlencode({"term": term, "country": country, "entity": "software", "limit": limit})
    d = json.loads(fetch_text(f"https://itunes.apple.com/search?{qs}", timeout=12))
    return [str(r["trackId"]) for r in (d.get("results") or []) if r.get("trackId")]


def extract_serialized_reviews(obj: Any, out: list[dict[str, Any]]) -> None:
    if isinstance(obj, dict):
        if obj.get("$kind") == "Review" and obj.get("id") and (obj.get("contents") or obj.get("title")):
            out.append(obj)
            return
        for v in obj.values():
            extract_serialized_reviews(v, out)
    elif isinstance(obj, list):
        for it in obj:
            extract_serialized_reviews(it, out)


def fetch_reviews(app_id: str, country: str) -> list[dict[str, Any]]:
    meta = lookup_app_meta(app_id, country)
    now_iso = datetime.now(timezone.utc).isoformat()
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()

    try:
        page_html = fetch_text(f"https://apps.apple.com/{country}/app/id{app_id}?see-all=reviews", timeout=15)
        m = SERIALIZED_RE.search(page_html)
        if m:
            raw_json = json.loads(m.group(1))
            found: list[dict[str, Any]] = []
            extract_serialized_reviews(raw_json, found)
            for rv in found:
                rid = str(rv.get("id") or "")
                if not rid or rid in seen:
                    continue
                seen.add(rid)
                title = str(rv.get("title") or "").strip()
                content = str(rv.get("contents") or "").strip()
                rows.append({
                    "timestamp_utc": now_iso,
                    "app_id": str(app_id),
                    "app_name": meta.get("app_name", ""),
                    "developer": meta.get("developer", ""),
                    "app_avg_rating": meta.get("avg_rating", 0.0),
                    "app_rating_count": meta.get("rating_count", 0),
                    "app_version": meta.get("version", ""),
                    "country": country.lower(),
                    "review_id": rid,
                    "author": str(rv.get("reviewerName") or ""),
                    "rating": int(rv.get("rating") or 0),
                    "updated_utc": str(rv.get("date") or ""),
                    "title": title,
                    "content": content[:2000],
                    "signal_tags": tag_signals(title, content),
                })
    except Exception:
        pass
    return rows


def collect_records(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    countries = [str(c).lower().strip() for c in (cfg.get("countries") or ["us"]) if str(c).strip()]
    app_ids = [str(a).strip() for a in (cfg.get("appIds") or []) if str(a).strip()]
    search_term = str(cfg.get("searchTerm") or "").strip()

    if not app_ids and search_term:
        try:
            app_ids = search_app_ids(search_term, countries[0] if countries else "us", limit=3)
        except Exception:
            app_ids = []
    if not app_ids:
        app_ids = ["1232780281"]

    out: list[dict[str, Any]] = []
    for aid in app_ids[:20]:
        for cc in countries[:10]:
            out.extend(fetch_reviews(aid, cc))
            time.sleep(0.15)
    return out


async def run_apify() -> None:
    from apify import Actor  # type: ignore

    async with Actor:
        cfg = await Actor.get_input() or {}
        is_paying = os.environ.get("APIFY_USER_IS_PAYING") == "1"
        records = collect_records(cfg)
        if not is_paying and len(records) > 20:
            records = records[:20]
        for rec in records:
            await Actor.push_data(rec)
            try:
                res = await Actor.charge(event_name="review", count=1)
                if getattr(res, "event_charge_limit_reached", False):
                    break
            except Exception:
                pass
        await Actor.set_status_message(f"Extracted {len(records)} live Apple App Store reviews.")


def main() -> None:
    if "--local" in sys.argv or not os.environ.get("APIFY_IS_AT_HOME"):
        recs = collect_records({"appIds": ["1232780281"], "countries": ["us"]})
        print(json.dumps({"actor": "appstore-reviews-intelligence", "count": len(recs), "top3": recs[:3]}, indent=2))
    else:
        asyncio.run(run_apify())


if __name__ == "__main__":
    main()
