#!/usr/bin/env python3
"""Apify Actor #7: Google News Scraper & Real-Time Media Intelligence (Pure-HTTP, 128MB RAM)."""

from __future__ import annotations

import asyncio
import email.utils
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any

USER_AGENT = "Mozilla/5.0 (compatible; AegisGoogleNewsIntel/1.0; +https://apify.com)"

POS_WORDS = {
    "surge", "surges", "soar", "soars", "rally", "rallies", "beats", "beat", "record",
    "growth", "profit", "profits", "upgrade", "launch", "launches", "breakthrough",
    "approval", "approved", "partnership", "raises", "wins", "bullish", "expansion", "strong",
}
NEG_WORDS = {
    "crash", "crashes", "plunge", "plunges", "drop", "drops", "falls", "slump", "lawsuit",
    "probe", "investigation", "hack", "breach", "recall", "layoffs", "cuts", "loss", "losses",
    "miss", "misses", "downgrade", "fine", "fined", "penalty", "warning", "bearish", "bankruptcy",
}
WORD_RE = re.compile(r"[a-z]+")


def score_sentiment(headline: str) -> tuple[float, str]:
    tokens = WORD_RE.findall(headline.lower())
    pos = sum(1 for t in tokens if t in POS_WORDS)
    neg = sum(1 for t in tokens if t in NEG_WORDS)
    score = round((pos - neg) / max(1, pos + neg), 2) if (pos + neg) else 0.0
    label = "positive" if score > 0 else ("negative" if score < 0 else "neutral")
    return score, label


def parse_pubdate(raw: str) -> str:
    if not raw:
        return ""
    try:
        dt = email.utils.parsedate_to_datetime(raw)
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        return raw


def fetch_google_news(query: str, time_window: str, country: str, lang: str, max_items: int) -> list[dict[str, Any]]:
    q_expr = query.strip()
    if time_window and time_window != "any":
        q_expr = f"{q_expr} when:{time_window}"
    cc = (country or "US").upper()
    lg = (lang or "en").lower()
    params = urllib.parse.urlencode({
        "q": q_expr,
        "hl": f"{lg}-{cc}",
        "gl": cc,
        "ceid": f"{cc}:{lg}",
    })
    url = f"https://news.google.com/rss/search?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/xml,text/xml,*/*"})
    with urllib.request.urlopen(req, timeout=15) as r:
        xml_bytes = r.read()

    root = ET.fromstring(xml_bytes)
    now_iso = datetime.now(timezone.utc).isoformat()
    items_out: list[dict[str, Any]] = []
    seen_titles: set[str] = set()

    for it in root.findall("./channel/item"):
        raw_title = html.unescape((it.findtext("title") or "").strip())
        src_el = it.find("source")
        source_name = (src_el.text or "").strip() if src_el is not None else ""
        source_url = (src_el.attrib.get("url") or "").strip() if src_el is not None else ""
        clean_title = raw_title
        if source_name and clean_title.endswith(f" - {source_name}"):
            clean_title = clean_title[: -(len(source_name) + 3)].strip()

        dedup_key = clean_title.lower()
        if not clean_title or dedup_key in seen_titles:
            continue
        seen_titles.add(dedup_key)

        sent_score, sent_label = score_sentiment(clean_title)
        items_out.append({
            "timestamp_utc": now_iso,
            "query": query,
            "title": clean_title,
            "source_name": source_name,
            "source_url": source_url,
            "published_utc": parse_pubdate((it.findtext("pubDate") or "").strip()),
            "google_news_url": (it.findtext("link") or "").strip(),
            "guid": (it.findtext("guid") or "").strip(),
            "sentiment_score": sent_score,
            "sentiment_label": sent_label,
            "country": cc,
            "language": lg,
        })
        if len(items_out) >= max_items:
            break
    return items_out


def collect_records(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    queries = cfg.get("queries") or ["artificial intelligence", "NVIDIA"]
    tw = str(cfg.get("timeWindow") or "7d")
    cc = str(cfg.get("country") or "US")
    lg = str(cfg.get("language") or "en")
    max_per = max(1, min(100, int(cfg.get("maxArticlesPerQuery", 50))))
    out: list[dict[str, Any]] = []
    for q in queries[:50]:
        try:
            out.extend(fetch_google_news(str(q), tw, cc, lg, max_per))
        except Exception:
            continue
    return out


async def run_apify() -> None:
    from apify import Actor  # type: ignore

    async with Actor:
        cfg = await Actor.get_input() or {}
        records = collect_records(cfg)
        if records:
            await Actor.push_data(records)
            try:
                await Actor.charge(event_name="article", count=len(records))
            except Exception:
                pass
        await Actor.set_status_message(f"Extracted {len(records)} structured Google News articles.")


def main() -> None:
    if "--local" in sys.argv or not os.environ.get("APIFY_IS_AT_HOME"):
        recs = collect_records({"queries": ["NVIDIA", "Apify"], "maxArticlesPerQuery": 5, "timeWindow": "7d"})
        print(json.dumps({"actor": "google-news-intelligence", "count": len(recs), "top3": recs[:3]}, indent=2))
    else:
        asyncio.run(run_apify())


if __name__ == "__main__":
    main()
