#!/usr/bin/env python3
"""Apify Actor #6: Website Contact, Email, Phone, Social & Tech-Stack Extractor (Pure-HTTP, 128MB RAM)."""

from __future__ import annotations

import asyncio
import html
import json
import os
import re
import socket
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any

USER_AGENT = "Mozilla/5.0 (compatible; AegisContactEnricher/1.0; +https://apify.com)"

EMAIL_RE = re.compile(r"\b[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{2,120}\.[a-zA-Z]{2,14}\b")
PHONE_RE = re.compile(r"(?:tel:|href=['\"]tel:|\+1[\s.-]?|\+\d{1,3}[\s.-]?)\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}")
TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
META_DESC_RE = re.compile(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']', re.IGNORECASE)
JSONLD_RE = re.compile(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.IGNORECASE | re.DOTALL)
HREF_RE = re.compile(r'href=["\']([^"\'#]+)["\']', re.IGNORECASE)

JUNK_EMAIL_EXTS = (".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".woff", ".css", ".js")
JUNK_EMAIL_DOMAINS = (
    "example.com", "domain.com", "sentry.io", "sentry-next.wixpress.com",
    "wixpress.com", "w3.org", "schema.org", "yourdomain.com", "email.com", "test.com",
)

SOCIAL_PATTERNS: dict[str, re.Pattern[str]] = {
    "linkedin": re.compile(r"https?://(?:www\.)?linkedin\.com/(?:company|in)/[A-Za-z0-9_.-]+", re.IGNORECASE),
    "twitter_x": re.compile(r"https?://(?:www\.)?(?:twitter\.com|x\.com)/(?!intent|share|home|search)[A-Za-z0-9_]{1,30}", re.IGNORECASE),
    "instagram": re.compile(r"https?://(?:www\.)?instagram\.com/(?!p/|reel/|explore)[A-Za-z0-9_.]{1,40}", re.IGNORECASE),
    "facebook": re.compile(r"https?://(?:www\.)?facebook\.com/(?!sharer|dialog|tr)[A-Za-z0-9_.-]{2,60}", re.IGNORECASE),
    "youtube": re.compile(r"https?://(?:www\.)?youtube\.com/(?:@|channel/|c/|user/)[A-Za-z0-9_.-]+", re.IGNORECASE),
    "github": re.compile(r"https?://(?:www\.)?github\.com/[A-Za-z0-9_-]{2,40}", re.IGNORECASE),
    "tiktok": re.compile(r"https?://(?:www\.)?tiktok\.com/@[A-Za-z0-9_.]{1,40}", re.IGNORECASE),
}

TECH_SIGNATURES: list[tuple[str, tuple[str, ...]]] = [
    ("Shopify", ("cdn.shopify.com", "shopify.theme", "myshopify.com")),
    ("WooCommerce", ("woocommerce", "wc-block")),
    ("WordPress", ("/wp-content/", "/wp-includes/")),
    ("Webflow", ("website-files.com", "webflow.js", "data-wf-site")),
    ("Next.js", ("/_next/static/", "__NEXT_DATA__")),
    ("Nuxt", ("/_nuxt/", "__NUXT__")),
    ("React", ("react-dom", "data-reactroot")),
    ("Vercel", ("vercel", "x-vercel-id")),
    ("Cloudflare", ("cloudflare", "cf-ray", "challenges.cloudflare")),
    ("Stripe", ("js.stripe.com", "checkout.stripe.com")),
    ("HubSpot", ("js.hs-scripts.com", "hsforms.net", "hubspot")),
    ("Intercom", ("widget.intercom.io", "intercomcdn.com")),
    ("Zendesk", ("static.zdassets.com", "zendesk.com/embeddable")),
    ("Klaviyo", ("static.klaviyo.com", "klaviyo")),
    ("Segment", ("cdn.segment.com", "analytics.js")),
    ("PostHog", ("posthog.com", "us.i.posthog.com")),
    ("Google Analytics 4", ("googletagmanager.com/gtag", "gtag('config'")),
    ("Google Tag Manager", ("googletagmanager.com/gtm.js",)),
    ("Meta Pixel", ("connect.facebook.net/en_US/fbevents.js", "fbq(")),
    ("Salesforce / Pardot", ("pardot.com", "force.com", "salesforce")),
    ("Crisp Chat", ("client.crisp.chat",)),
    ("Drift", ("js.driftt.com",)),
    ("Hotjar", ("static.hotjar.com",)),
    ("Mixpanel", ("cdn.mxpnl.com",)),
    ("Sentry", ("browser.sentry-cdn.com", "sentry.io")),
    ("Tailwind CSS", ("tailwindcss",)),
    ("Squarespace", ("static1.squarespace.com",)),
    ("Wix", ("static.wixstatic.com",)),
    ("Ghost", ("ghost-sdk", "content=\"Ghost")),
    ("Substack", ("substackcdn.com",)),
    ("Plausible", ("plausible.io/js",)),
    ("Datadog RUM", ("datadoghq-browser-agent",)),
    ("LaunchDarkly", ("launchdarkly",)),
    ("Algolia", ("algoliasearch", "algolia.net")),
    ("AWS CloudFront", ("cloudfront.net",)),
]

SUBPAGE_HINTS = ("contact", "about", "team", "company", "support", "press", "legal", "imprint")


def normalize_url(raw: str) -> tuple[str, str]:
    s = raw.strip()
    if not s.startswith(("http://", "https://")):
        s = "https://" + s
    p = urllib.parse.urlparse(s)
    domain = (p.netloc or p.path).lower().removeprefix("www.").split("/")[0]
    base = f"{p.scheme or 'https'}://{p.netloc or domain}"
    return domain, base


def fetch_page(url: str, timeout: int = 10) -> tuple[int, dict[str, str], str]:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml,*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        hdrs = {k.lower(): v.lower() for k, v in r.headers.items()}
        body = r.read(600_000).decode("utf-8", errors="replace")
        return r.status, hdrs, body


def clean_emails(raw_html: str) -> list[str]:
    # Unescape JSON unicode escapes (\u003e, \u003c, \u0026) so inline Next.js script tags don't corrupt addresses
    normalized = re.sub(r"\\u00[0-9a-fA-F]{2}|u003[ce]", " ", raw_html)
    found = set()
    for em in EMAIL_RE.findall(normalized):
        low = em.lower().strip(".")
        if any(low.endswith(ext) for ext in JUNK_EMAIL_EXTS):
            continue
        dom = low.split("@")[-1]
        if dom in JUNK_EMAIL_DOMAINS or ".." in low or len(low) > 80:
            continue
        found.add(low)
    return sorted(found, key=lambda e: (e.startswith(("noreply", "no-reply", "donotreply")), e))


def clean_phones(raw_html: str) -> list[str]:
    phones = set()
    for m in PHONE_RE.findall(raw_html):
        cleaned = re.sub(r"^(?:tel:|href=['\"]tel:)", "", m, flags=re.IGNORECASE).strip()
        digits = re.sub(r"\D", "", cleaned)
        if 10 <= len(digits) <= 15:
            phones.add(cleaned)
    return sorted(phones)[:8]


def detect_tech(all_html_lower: str, hdrs_blob: str) -> list[str]:
    haystack = all_html_lower + "\n" + hdrs_blob
    hits = [name for name, sigs in TECH_SIGNATURES if any(sig.lower() in haystack for sig in sigs)]
    return sorted(hits)


def enrich_domain(raw_target: str, max_pages: int, check_dns: bool, timeout: int) -> dict[str, Any]:
    domain, base = normalize_url(raw_target)
    now_iso = datetime.now(timezone.utc).isoformat()
    dns_ok = False
    if check_dns:
        try:
            socket.getaddrinfo(domain, 443)
            dns_ok = True
        except Exception:
            dns_ok = False

    emails: set[str] = set()
    phones: set[str] = set()
    socials: dict[str, str] = {}
    html_blobs: list[str] = []
    hdr_blobs: list[str] = []
    json_ld_types: set[str] = set()
    title = ""
    meta_desc = ""
    pages_scanned = 0
    visited: set[str] = set()
    candidate_urls: list[str] = [base]

    try:
        st, hdrs, home_html = fetch_page(base, timeout=timeout)
        visited.add(base)
        pages_scanned += 1
        html_blobs.append(home_html)
        hdr_blobs.append(" ".join(f"{k}:{v}" for k, v in hdrs.items()))

        tm = TITLE_RE.search(home_html)
        if tm:
            title = html.unescape(re.sub(r"\s+", " ", tm.group(1))).strip()[:140]
        dm = META_DESC_RE.search(home_html)
        if dm:
            meta_desc = html.unescape(dm.group(1)).strip()[:240]

        # Discover high-signal internal links (/contact, /about, /team, /press)
        for href in HREF_RE.findall(home_html):
            low_h = href.lower()
            if any(hint in low_h for hint in SUBPAGE_HINTS):
                full = urllib.parse.urljoin(base + "/", href)
                parsed = urllib.parse.urlparse(full)
                if parsed.netloc.lower().removeprefix("www.") == domain and full not in visited and full not in candidate_urls:
                    candidate_urls.append(full)
        for fallback in ("/contact", "/about"):
            fb_url = base + fallback
            if fb_url not in candidate_urls:
                candidate_urls.append(fb_url)

        for sub_url in candidate_urls[1:]:
            if pages_scanned >= max_pages:
                break
            if sub_url in visited:
                continue
            visited.add(sub_url)
            try:
                _, sh, sb = fetch_page(sub_url, timeout=max(4, timeout - 2))
                pages_scanned += 1
                html_blobs.append(sb)
                hdr_blobs.append(" ".join(f"{k}:{v}" for k, v in sh.items()))
            except Exception:
                continue

        combined_html = "\n".join(html_blobs)
        emails.update(clean_emails(combined_html))
        phones.update(clean_phones(combined_html))

        for sname, pat in SOCIAL_PATTERNS.items():
            m = pat.search(combined_html)
            if m:
                socials[sname] = m.group(0).rstrip("/.,;)")

        for block in JSONLD_RE.findall(combined_html)[:5]:
            try:
                obj = json.loads(block)
                items = obj if isinstance(obj, list) else [obj]
                for it in items:
                    if isinstance(it, dict) and it.get("@type"):
                        tval = it["@type"]
                        if isinstance(tval, list):
                            json_ld_types.update(str(x) for x in tval)
                        else:
                            json_ld_types.add(str(tval))
            except Exception:
                pass

        tech_stack = detect_tech(combined_html.lower(), "\n".join(hdr_blobs))
        return {
            "timestamp_utc": now_iso,
            "domain": domain,
            "url": base,
            "status": "ok",
            "dns_resolves": dns_ok,
            "company_name": title,
            "meta_description": meta_desc,
            "emails": sorted(emails)[:15],
            "email_count": len(emails),
            "phones": sorted(phones),
            "linkedin": socials.get("linkedin", ""),
            "twitter_x": socials.get("twitter_x", ""),
            "instagram": socials.get("instagram", ""),
            "facebook": socials.get("facebook", ""),
            "youtube": socials.get("youtube", ""),
            "github": socials.get("github", ""),
            "tiktok": socials.get("tiktok", ""),
            "tech_stack": tech_stack,
            "json_ld_types": sorted(json_ld_types)[:8],
            "pages_scanned": pages_scanned,
        }
    except Exception as exc:
        return {
            "timestamp_utc": now_iso,
            "domain": domain,
            "url": base,
            "status": f"error: {type(exc).__name__}",
            "dns_resolves": dns_ok,
            "company_name": "",
            "meta_description": "",
            "emails": [],
            "email_count": 0,
            "phones": [],
            "linkedin": "",
            "twitter_x": "",
            "instagram": "",
            "facebook": "",
            "youtube": "",
            "github": "",
            "tiktok": "",
            "tech_stack": [],
            "json_ld_types": [],
            "pages_scanned": pages_scanned,
        }


def collect_records(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    domains = cfg.get("domains") or ["stripe.com", "linear.app", "apify.com"]
    max_pages = max(1, min(10, int(cfg.get("maxPagesPerDomain", 4))))
    check_dns = bool(cfg.get("checkDnsMx", True))
    timeout = max(3, min(30, int(cfg.get("timeoutSeconds", 10))))
    return [enrich_domain(str(d), max_pages, check_dns, timeout) for d in domains[:500]]


async def run_apify() -> None:
    from apify import Actor  # type: ignore

    async with Actor:
        cfg = await Actor.get_input() or {}
        records = collect_records(cfg)
        for rec in records:
            await Actor.push_data(rec)
            try:
                await Actor.charge(event_name="domain-enriched", count=1)
            except Exception:
                pass
        await Actor.set_status_message(f"Enriched {len(records)} domains cleanly.")


def main() -> None:
    if "--local" in sys.argv or not os.environ.get("APIFY_IS_AT_HOME"):
        recs = collect_records({"domains": ["stripe.com", "apify.com"], "maxPagesPerDomain": 3})
        print(json.dumps({"actor": "website-contact-email-tech-extractor", "count": len(recs), "results": recs}, indent=2))
    else:
        asyncio.run(run_apify())


if __name__ == "__main__":
    main()
