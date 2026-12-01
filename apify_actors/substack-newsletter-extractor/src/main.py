#!/usr/bin/env python3
"""Apify Actor #12: Substack Newsletter Posts, Engagement & Markdown Scraper (Pure-HTTP, 128MB RAM)."""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any

USER_AGENT = "Mozilla/5.0 (compatible; AegisSubstackIntel/1.0; +https://apify.com)"


def normalize_pub(raw: str) -> tuple[str, str]:
    s = raw.strip().rstrip("/")
    if not s.startswith(("http://", "https://")):
        if "." not in s:
            s = f"https://{s}.substack.com"
        else:
            s = f"https://{s}"
    p = urllib.parse.urlparse(s)
    base = f"{p.scheme}://{p.netloc}"
    return p.netloc.lower().removeprefix("www."), base


def fetch_json(url: str, timeout: int = 15) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def scrape_publication(raw_pub: str, max_posts: int, sort_by: str) -> list[dict[str, Any]]:
    pub_name, base = normalize_pub(raw_pub)
    now_iso = datetime.now(timezone.utc).isoformat()
    rows: list[dict[str, Any]] = []
    offset = 0

    while len(rows) < max_posts:
        limit = min(50, max_posts - len(rows))
        # Substack rejects offset=0 with HTTP 400; omit offset on first page
        url = (
            f"{base}/api/v1/archive?sort={sort_by}&limit={limit}"
            if offset == 0
            else f"{base}/api/v1/archive?sort={sort_by}&offset={offset}&limit={limit}"
        )
        try:
            data = fetch_json(url, timeout=15)
        except Exception:
            break
        posts = data if isinstance(data, list) else (data.get("posts") or [])
        if not posts:
            break
        for p in posts:
            if not isinstance(p, dict):
                continue
            bylines = [b.get("name", "") for b in (p.get("publishedBylines") or []) if isinstance(b, dict) and b.get("name")]
            reactions = p.get("reactions") or {}
            react_count = int(p.get("reaction_count") or (sum(v for v in reactions.values() if isinstance(v, int)) if isinstance(reactions, dict) else 0))
            rows.append({
                "timestamp_utc": now_iso,
                "publication": pub_name,
                "post_id": p.get("id"),
                "slug": p.get("slug") or "",
                "title": p.get("title") or "",
                "subtitle": p.get("subtitle") or "",
                "authors": bylines,
                "post_date": p.get("post_date") or "",
                "audience": p.get("audience") or "everyone",
                "type": p.get("type") or "newsletter",
                "word_count": int(p.get("wordcount") or 0),
                "reactions": react_count,
                "comments": int(p.get("comment_count") or 0),
                "restacks": int(p.get("restacks") or 0),
                "canonical_url": p.get("canonical_url") or f"{base}/p/{p.get('slug', '')}",
                "excerpt": (p.get("truncated_body_text") or p.get("description") or "")[:500],
            })
            if len(rows) >= max_posts:
                break
        if len(posts) < limit:
            break
        offset += len(posts)
        time.sleep(0.15)
    return rows


def collect_records(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    pubs = cfg.get("publications") or ["https://www.lennysnewsletter.com"]
    max_p = max(1, min(200, int(cfg.get("maxPostsPerPublication", 25))))
    sort_by = "top" if str(cfg.get("sortBy")) == "top" else "new"
    out: list[dict[str, Any]] = []
    for pub in pubs[:30]:
        out.extend(scrape_publication(str(pub), max_p, sort_by))
    return out


async def run_apify() -> None:
    from apify import Actor  # type: ignore

    async with Actor:
        cfg = await Actor.get_input() or {}
        records = collect_records(cfg)
        if records:
            await Actor.push_data(records)
            try:
                await Actor.charge(event_name="post", count=len(records))
            except Exception:
                pass
        await Actor.set_status_message(f"Extracted {len(records)} Substack posts cleanly.")


def main() -> None:
    if "--local" in sys.argv or not os.environ.get("APIFY_IS_AT_HOME"):
        recs = collect_records({"publications": ["https://www.lennysnewsletter.com"], "maxPostsPerPublication": 5})
        print(json.dumps({"actor": "substack-newsletter-extractor", "count": len(recs), "top3": recs[:3]}, indent=2))
    else:
        asyncio.run(run_apify())


if __name__ == "__main__":
    main()
