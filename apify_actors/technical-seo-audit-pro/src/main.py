#!/usr/bin/env python3
"""Apify Actor #9: Technical SEO & AI-Search (GEO / llms.txt) Site Auditor (Pure-HTTP, 128MB RAM)."""

from __future__ import annotations

import asyncio
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any

USER_AGENT = "Mozilla/5.0 (compatible; AegisSEOAuditor/1.0; +https://apify.com)"

TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
H1_RE = re.compile(r"<h1[^>]*>(.*?)</h1>", re.IGNORECASE | re.DOTALL)
META_TAG_RE = re.compile(r"<meta\s+[^>]+>", re.IGNORECASE)
LINK_TAG_RE = re.compile(r"<link\s+[^>]+>", re.IGNORECASE)
IMG_TAG_RE = re.compile(r"<img\s+[^>]+>", re.IGNORECASE)
JSONLD_RE = re.compile(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.IGNORECASE | re.DOTALL)
ATTR_RE = re.compile(r'([a-zA-Z0-9_:-]+)\s*=\s*["\']([^"\']*)["\']')
TAG_STRIP_RE = re.compile(r"<script[^>]*>.*?</script>|<style[^>]*>.*?</style>|<[^>]+>", re.IGNORECASE | re.DOTALL)


def fetch_raw(url: str, timeout: int = 12, max_bytes: int = 500_000) -> tuple[int, str, float, dict[str, str], str]:
    t0 = time.perf_counter()
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml,*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read(max_bytes).decode("utf-8", errors="replace")
        ms = round((time.perf_counter() - t0) * 1000.0, 1)
        hdrs = {k.lower(): v for k, v in r.headers.items()}
        return r.status, r.geturl(), ms, hdrs, body


def parse_attrs(tag: str) -> dict[str, str]:
    return {k.lower(): html.unescape(v) for k, v in ATTR_RE.findall(tag)}


def check_ai_bots_blocked(robots_txt: str) -> list[str]:
    blocked: list[str] = []
    if not robots_txt:
        return blocked
    current_agents: list[str] = []
    ai_bots = ("gptbot", "claudebot", "anthropic-ai", "perplexitybot", "oai-searchbot", "google-extended")
    for raw in robots_txt.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line or ":" not in line:
            continue
        k, v = [x.strip() for x in line.split(":", 1)]
        kl = k.lower()
        if kl == "user-agent":
            current_agents.append(v.lower())
        elif kl == "disallow" and v == "/":
            for ag in current_agents:
                for bot in ai_bots:
                    if ag == bot and bot not in blocked:
                        blocked.append(bot)
        elif kl == "allow":
            pass
        if kl != "user-agent" and kl not in ("disallow", "allow", "crawl-delay"):
            current_agents = []
    return blocked


def audit_url(raw_url: str, check_aux: bool, timeout: int) -> dict[str, Any]:
    u = raw_url.strip()
    if not u.startswith(("http://", "https://")):
        u = "https://" + u
    p = urllib.parse.urlparse(u)
    origin = f"{p.scheme}://{p.netloc}"
    now_iso = datetime.now(timezone.utc).isoformat()
    issues: list[str] = []

    try:
        status, final_url, ttfb_ms, hdrs, body = fetch_raw(u, timeout=timeout)
    except Exception as exc:
        return {
            "timestamp_utc": now_iso,
            "url": u,
            "final_url": u,
            "http_status": 0,
            "ttfb_ms": 0.0,
            "seo_score": 0,
            "ai_geo_score": 0,
            "issues": [f"FETCH_FAILED: {type(exc).__name__}"],
        }

    title_m = TITLE_RE.search(body)
    title = html.unescape(re.sub(r"\s+", " ", title_m.group(1))).strip() if title_m else ""
    h1s = [html.unescape(re.sub(r"<[^>]+>|\s+", " ", x)).strip() for x in H1_RE.findall(body)]
    h1s = [x for x in h1s if x]

    meta_desc = ""
    has_viewport = False
    robots_meta = ""
    og_tags = 0
    tw_tags = 0
    for tag in META_TAG_RE.findall(body):
        a = parse_attrs(tag)
        nm = a.get("name", "").lower()
        prop = a.get("property", "").lower()
        if nm == "description":
            meta_desc = a.get("content", "").strip()
        elif nm == "viewport":
            has_viewport = True
        elif nm == "robots":
            robots_meta = a.get("content", "").lower()
        if prop.startswith("og:"):
            og_tags += 1
        if nm.startswith("twitter:"):
            tw_tags += 1

    canonical = ""
    for tag in LINK_TAG_RE.findall(body):
        a = parse_attrs(tag)
        if a.get("rel", "").lower() == "canonical":
            canonical = a.get("href", "").strip()
            break

    imgs = IMG_TAG_RE.findall(body)
    imgs_missing_alt = sum(1 for t in imgs if not parse_attrs(t).get("alt", "").strip())

    jsonld_types: list[str] = []
    for blk in JSONLD_RE.findall(body)[:8]:
        try:
            obj = json.loads(blk)
            items = obj if isinstance(obj, list) else [obj]
            for it in items:
                if isinstance(it, dict) and it.get("@type"):
                    jsonld_types.append(str(it["@type"]))
        except Exception:
            pass

    visible_text = re.sub(r"\s+", " ", TAG_STRIP_RE.sub(" ", body)).strip()
    word_count = len(visible_text.split())

    has_robots_txt = False
    has_sitemap = False
    has_llms_txt = False
    blocked_ai_bots: list[str] = []
    if check_aux:
        try:
            rs, _, _, _, rbody = fetch_raw(f"{origin}/robots.txt", timeout=6, max_bytes=100_000)
            if rs == 200 and ("user-agent" in rbody.lower() or "sitemap" in rbody.lower()):
                has_robots_txt = True
                if "sitemap:" in rbody.lower():
                    has_sitemap = True
                blocked_ai_bots = check_ai_bots_blocked(rbody)
        except Exception:
            pass
        if not has_sitemap:
            try:
                ss, _, _, _, sbody = fetch_raw(f"{origin}/sitemap.xml", timeout=6, max_bytes=50_000)
                has_sitemap = ss == 200 and ("<urlset" in sbody.lower() or "<sitemapindex" in sbody.lower())
            except Exception:
                pass
        try:
            ls, _, _, _, lbody = fetch_raw(f"{origin}/llms.txt", timeout=6, max_bytes=50_000)
            has_llms_txt = ls == 200 and len(lbody.strip()) > 20 and "<html" not in lbody[:200].lower()
        except Exception:
            pass

    # Deterministic 0-100 Technical SEO Score
    seo_score = 100
    if not final_url.startswith("https://"):
        seo_score -= 15
        issues.append("NO_HTTPS")
    if not title:
        seo_score -= 15
        issues.append("MISSING_TITLE")
    elif not (25 <= len(title) <= 68):
        seo_score -= 5
        issues.append(f"TITLE_LENGTH_{len(title)}_CHARS")
    if not meta_desc:
        seo_score -= 12
        issues.append("MISSING_META_DESCRIPTION")
    elif not (70 <= len(meta_desc) <= 170):
        seo_score -= 4
        issues.append(f"META_DESC_LENGTH_{len(meta_desc)}_CHARS")
    if len(h1s) == 0:
        seo_score -= 12
        issues.append("MISSING_H1")
    elif len(h1s) > 1:
        seo_score -= 4
        issues.append(f"MULTIPLE_H1_TAGS_{len(h1s)}")
    if not canonical:
        seo_score -= 8
        issues.append("MISSING_CANONICAL")
    if not has_viewport:
        seo_score -= 8
        issues.append("MISSING_MOBILE_VIEWPORT")
    if "noindex" in robots_meta:
        seo_score -= 20
        issues.append("META_ROBOTS_NOINDEX")
    if og_tags < 2:
        seo_score -= 5
        issues.append("MISSING_OPENGRAPH_TAGS")
    if imgs and imgs_missing_alt > 0:
        seo_score -= min(8, imgs_missing_alt * 2)
        issues.append(f"IMAGES_MISSING_ALT_{imgs_missing_alt}/{len(imgs)}")
    if ttfb_ms > 1200:
        seo_score -= 8
        issues.append(f"SLOW_TTFB_{int(ttfb_ms)}MS")
    if check_aux and not has_sitemap:
        seo_score -= 5
        issues.append("NO_XML_SITEMAP")

    # Deterministic 0-100 AI-Search / GEO Readiness Score
    geo_score = 40
    if has_llms_txt:
        geo_score += 25
    else:
        issues.append("MISSING_LLMS_TXT_FOR_AI_SEARCH")
    if jsonld_types:
        geo_score += 20
    else:
        issues.append("MISSING_JSON_LD_STRUCTURED_DATA")
    if word_count >= 250:
        geo_score += 15
    if blocked_ai_bots:
        geo_score -= min(30, len(blocked_ai_bots) * 10)
        issues.append(f"AI_BOTS_BLOCKED:{','.join(blocked_ai_bots)}")

    return {
        "timestamp_utc": now_iso,
        "url": u,
        "final_url": final_url,
        "http_status": status,
        "ttfb_ms": ttfb_ms,
        "seo_score": max(0, min(100, seo_score)),
        "ai_geo_score": max(0, min(100, geo_score)),
        "title": title,
        "title_len": len(title),
        "meta_description_len": len(meta_desc),
        "h1_count": len(h1s),
        "first_h1": h1s[0][:120] if h1s else "",
        "canonical": canonical,
        "has_viewport": has_viewport,
        "open_graph_tags": og_tags,
        "twitter_tags": tw_tags,
        "json_ld_types": jsonld_types[:8],
        "images_total": len(imgs),
        "images_missing_alt": imgs_missing_alt,
        "word_count": word_count,
        "has_robots_txt": has_robots_txt,
        "has_sitemap": has_sitemap,
        "has_llms_txt": has_llms_txt,
        "blocked_ai_bots": blocked_ai_bots,
        "issues": issues,
    }


def collect_records(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    urls = cfg.get("urls") or ["https://apify.com", "https://stripe.com"]
    check_aux = bool(cfg.get("checkRobotsAndLlmsTxt", True))
    timeout = max(3, min(30, int(cfg.get("timeoutSeconds", 12))))
    return [audit_url(str(u), check_aux, timeout) for u in urls[:300]]


async def run_apify() -> None:
    from apify import Actor  # type: ignore

    async with Actor:
        cfg = await Actor.get_input() or {}
        records = collect_records(cfg)
        for rec in records:
            await Actor.push_data(rec)
            try:
                await Actor.charge(event_name="url-audited", count=1)
            except Exception:
                pass
        await Actor.set_status_message(f"Completed SEO & GEO audit on {len(records)} URLs.")


def main() -> None:
    if "--local" in sys.argv or not os.environ.get("APIFY_IS_AT_HOME"):
        recs = collect_records({"urls": ["https://apify.com", "https://stripe.com"]})
        print(json.dumps({"actor": "technical-seo-audit-pro", "count": len(recs), "results": recs}, indent=2))
    else:
        asyncio.run(run_apify())


if __name__ == "__main__":
    main()
