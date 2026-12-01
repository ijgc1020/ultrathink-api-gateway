#!/usr/bin/env python3
"""Apify Actor #10: Podcast Host Email, RSS Feed & Transcript Finder (Pure-HTTP, 128MB RAM)."""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any

USER_AGENT = "AegisPodcastIntel/1.0 (+https://apify.com)"
EMAIL_RE = re.compile(r"\b[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{2,120}\.[a-zA-Z]{2,14}\b")


def fetch_bytes(url: str, timeout: int = 12, max_bytes: int = 1_500_000) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(max_bytes)


def parse_rss_details(feed_url: str, max_eps: int) -> dict[str, Any]:
    out: dict[str, Any] = {
        "host_email": "",
        "owner_name": "",
        "website_url": "",
        "description": "",
        "latest_episode_date": "",
        "transcript_urls": [],
        "recent_episodes": [],
    }
    if not feed_url:
        return out
    try:
        raw = fetch_bytes(feed_url, timeout=10)
        root = ET.fromstring(raw)
        ch = root.find("channel")
        if ch is None:
            return out

        out["website_url"] = (ch.findtext("link") or "").strip()
        out["description"] = re.sub(r"<[^>]+>|\s+", " ", (ch.findtext("description") or "")).strip()[:280]

        # Extract <itunes:email> / <itunes:owner> across any XML namespace prefix
        for el in ch.iter():
            tag = el.tag.lower()
            if tag.endswith("}email") or tag == "email" or tag == "managingeditor":
                txt = (el.text or "").strip()
                m = EMAIL_RE.search(txt)
                if m and not out["host_email"]:
                    out["host_email"] = m.group(0).lower()
            elif tag.endswith("}name") and not out["owner_name"]:
                out["owner_name"] = (el.text or "").strip()

        if not out["host_email"]:
            m = EMAIL_RE.search(out["description"])
            if m:
                out["host_email"] = m.group(0).lower()

        t_urls: list[str] = []
        eps: list[dict[str, Any]] = []
        for item in ch.findall("item")[: max(1, max_eps)]:
            ep_title = (item.findtext("title") or "").strip()
            ep_date = (item.findtext("pubDate") or "").strip()
            if not out["latest_episode_date"] and ep_date:
                out["latest_episode_date"] = ep_date
            encl = item.find("enclosure")
            audio_url = encl.attrib.get("url", "") if encl is not None else ""
            ep_transcript = ""
            for child in item:
                if child.tag.lower().endswith("transcript"):
                    tu = child.attrib.get("url", "").strip()
                    if tu:
                        ep_transcript = tu
                        if tu not in t_urls:
                            t_urls.append(tu)
            if max_eps > 0:
                eps.append({
                    "title": ep_title[:140],
                    "pub_date": ep_date,
                    "audio_url": audio_url,
                    "transcript_url": ep_transcript,
                })
        out["transcript_urls"] = t_urls[:10]
        out["recent_episodes"] = eps
    except Exception:
        pass
    return out


def collect_records(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    keywords = cfg.get("keywords") or ["SaaS founders", "AI agents"]
    max_per = max(1, min(100, int(cfg.get("maxPodcastsPerKeyword", 10))))
    max_eps = max(0, min(20, int(cfg.get("maxRecentEpisodes", 3))))
    country = str(cfg.get("country") or "US").upper()
    now_iso = datetime.now(timezone.utc).isoformat()

    records: list[dict[str, Any]] = []
    seen_ids: set[int] = set()
    for kw in keywords[:20]:
        qs = urllib.parse.urlencode({"media": "podcast", "term": str(kw), "country": country, "limit": max_per})
        try:
            data = json.loads(fetch_bytes(f"https://itunes.apple.com/search?{qs}", timeout=12).decode("utf-8"))
        except Exception:
            continue
        for p in data.get("results") or []:
            cid = int(p.get("collectionId") or 0)
            if cid in seen_ids:
                continue
            seen_ids.add(cid)
            feed_url = p.get("feedUrl") or ""
            rss = parse_rss_details(feed_url, max_eps)
            records.append({
                "timestamp_utc": now_iso,
                "keyword": str(kw),
                "collection_id": cid,
                "podcast_name": p.get("collectionName") or "",
                "host_name": rss["owner_name"] or p.get("artistName") or "",
                "host_email": rss["host_email"],
                "website_url": rss["website_url"],
                "apple_url": p.get("collectionViewUrl") or "",
                "feed_url": feed_url,
                "primary_genre": p.get("primaryGenreName") or "",
                "episode_count": int(p.get("trackCount") or 0),
                "latest_episode_date": rss["latest_episode_date"] or p.get("releaseDate") or "",
                "has_transcript": len(rss["transcript_urls"]) > 0,
                "transcript_urls": rss["transcript_urls"],
                "description": rss["description"],
                "recent_episodes": rss["recent_episodes"],
            })
            time.sleep(0.08)
    return records


async def run_apify() -> None:
    from apify import Actor  # type: ignore

    async with Actor:
        cfg = await Actor.get_input() or {}
        records = collect_records(cfg)
        if records:
            await Actor.push_data(records)
            try:
                await Actor.charge(event_name="podcast-enriched", count=len(records))
            except Exception:
                pass
        await Actor.set_status_message(f"Enriched {len(records)} podcasts with host emails & RSS data.")


def main() -> None:
    if "--local" in sys.argv or not os.environ.get("APIFY_IS_AT_HOME"):
        recs = collect_records({"keywords": ["SaaS founders"], "maxPodcastsPerKeyword": 5, "maxRecentEpisodes": 2})
        print(json.dumps({"actor": "podcast-leads-transcript-finder", "count": len(recs), "top3": recs[:3]}, indent=2))
    else:
        asyncio.run(run_apify())


if __name__ == "__main__":
    main()
