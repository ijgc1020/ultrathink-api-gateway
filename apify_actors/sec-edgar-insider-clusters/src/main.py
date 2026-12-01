#!/usr/bin/env python3
"""Apify Actor #3: SEC EDGAR Form 4 Open-Market Insider Cluster Buys (Pure-HTTP, ~128MB RAM, ~78% PPE margin).

Unlike generic SEC filing-list scrapers, this actor parses raw official SEC Form 4 XML directly from
`sec.gov/Archives/edgar/data/...`, strips out noise (grants Code A, exercises Code M, tax withholding Code F),
and extracts ONLY true open-market cash purchases (`transactionCode == 'P'`) plus multi-insider cluster counts.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any

ATOM_URL = (
    "https://www.sec.gov/cgi-bin/browse-edgar"
    "?action=getcurrent&type=4&company=&dateb=&owner=only&start=0&count={count}&output=atom"
)
INDEX_LINK_RE = re.compile(r'https://www\.sec\.gov/Archives/edgar/data/(\d+)/(\d+)/([^"<>\s]+-index\.htm)')
XML_FILE_RE = re.compile(r'href="(/Archives/edgar/data/\d+/\d+/[^"/]+\.xml)"', re.IGNORECASE)


def fetch_text(url: str, user_agent: str, timeout: int = 15) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": user_agent,
            "Accept-Encoding": "identity",
            "Accept": "*/*",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", errors="replace")


def _txt(node: ET.Element | None, path: str) -> str:
    if node is None:
        return ""
    el = node.find(path)
    return (el.text or "").strip() if el is not None else ""


def parse_form4_xml(xml_text: str, filing_url: str) -> list[dict[str, Any]]:
    """Extract true open-market cash buys (Code P) from an official SEC Form 4 XML document."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []

    ticker = _txt(root, "./issuer/issuerTradingSymbol").upper()
    issuer = _txt(root, "./issuer/issuerName")
    cik = _txt(root, "./issuer/issuerCik")
    owner_name = _txt(root, "./reportingOwner/reportingOwnerId/rptOwnerName")
    title = _txt(root, "./reportingOwner/reportingOwnerRelationship/officerTitle")
    is_director = _txt(root, "./reportingOwner/reportingOwnerRelationship/isDirector") in ("1", "true", "True")
    is_officer = _txt(root, "./reportingOwner/reportingOwnerRelationship/isOfficer") in ("1", "true", "True")
    is_ten_pct = _txt(root, "./reportingOwner/reportingOwnerRelationship/isTenPercentOwner") in ("1", "true", "True")

    role_tags = []
    if is_officer and title:
        role_tags.append(title)
    elif is_officer:
        role_tags.append("Officer")
    if is_director:
        role_tags.append("Director")
    if is_ten_pct:
        role_tags.append("10%Owner")
    role_str = ", ".join(role_tags) or "Insider"
    is_c_suite = any(k in role_str.upper() for k in ("CEO", "CFO", "CHIEF EXECUTIVE", "CHIEF FINANCIAL", "PRESIDENT", "COO"))

    buys: list[dict[str, Any]] = []
    for tx in root.findall("./nonDerivativeTable/nonDerivativeTransaction"):
        code = _txt(tx, "./transactionCoding/transactionCode").upper()
        if code != "P":
            continue
        tx_date = _txt(tx, "./transactionDate/value")
        try:
            shares = float(_txt(tx, "./transactionAmounts/transactionShares/value") or 0)
            price = float(_txt(tx, "./transactionAmounts/transactionPricePerShare/value") or 0)
        except ValueError:
            continue
        total_usd = shares * price
        if shares <= 0 or price <= 0:
            continue
        buys.append({
            "ticker": ticker or "UNKNOWN",
            "issuer_name": issuer,
            "issuer_cik": cik,
            "insider_name": owner_name,
            "insider_role": role_str,
            "is_c_suite": is_c_suite,
            "transaction_code": "P",
            "transaction_date": tx_date,
            "shares_bought": round(shares, 2),
            "price_per_share_usd": round(price, 4),
            "total_usd": round(total_usd, 2),
            "filing_url": filing_url,
        })
    return buys


def collect_records(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    max_filings = min(100, max(5, int(cfg.get("maxFilingsToInspect", 35))))
    min_usd = float(cfg.get("minPurchaseUsd", 10_000.0))
    ua = str(cfg.get("secUserAgent") or "AegisSecIntel/1.0 (ops@aegis-data.local)")
    now_iso = datetime.now(timezone.utc).isoformat()

    atom_xml = fetch_text(ATOM_URL.format(count=max_filings), ua)
    matches = INDEX_LINK_RE.findall(atom_xml)
    seen_acc: set[str] = set()
    index_urls: list[str] = []
    for cik_num, acc_num, fname in matches:
        if acc_num in seen_acc:
            continue
        seen_acc.add(acc_num)
        index_urls.append(f"https://www.sec.gov/Archives/edgar/data/{cik_num}/{acc_num}/{fname}")
        if len(index_urls) >= max_filings:
            break

    raw_buys: list[dict[str, Any]] = []
    for idx_url in index_urls:
        time.sleep(0.12)  # Strictly under SEC 10 req/sec fair-access ceiling
        try:
            idx_html = fetch_text(idx_url, ua, timeout=12)
            # Pick raw Form 4 XML (skip XSLT-styled xslF345X05/ paths)
            xml_candidates = [m for m in XML_FILE_RE.findall(idx_html) if "/xsl" not in m.lower()]
            if not xml_candidates:
                continue
            xml_url = "https://www.sec.gov" + xml_candidates[0]
            time.sleep(0.12)
            xml_body = fetch_text(xml_url, ua, timeout=12)
            for b in parse_form4_xml(xml_body, idx_url):
                if b["total_usd"] >= min_usd:
                    b["timestamp_utc"] = now_iso
                    raw_buys.append(b)
        except Exception:
            continue

    # Annotate cluster counts across distinct insiders per ticker
    by_ticker_insiders: dict[str, set[str]] = {}
    by_ticker_usd: dict[str, float] = {}
    for b in raw_buys:
        tk = b["ticker"]
        by_ticker_insiders.setdefault(tk, set()).add(b["insider_name"])
        by_ticker_usd[tk] = by_ticker_usd.get(tk, 0.0) + b["total_usd"]

    for b in raw_buys:
        tk = b["ticker"]
        b["cluster_distinct_insiders"] = len(by_ticker_insiders.get(tk, set()))
        b["cluster_total_usd"] = round(by_ticker_usd.get(tk, b["total_usd"]), 2)

    raw_buys.sort(key=lambda x: (x["cluster_distinct_insiders"], x["total_usd"]), reverse=True)
    return raw_buys


async def run_apify() -> None:
    from apify import Actor  # type: ignore

    async with Actor:
        cfg = await Actor.get_input() or {}
        is_paying = os.environ.get("APIFY_USER_IS_PAYING") == "1"
        records = collect_records(cfg)
        if not is_paying and len(records) > 15:
            records = records[:15]
        for rec in records:
            await Actor.push_data(rec)
            try:
                res = await Actor.charge(event_name="insider-buy", count=1)
                if getattr(res, "event_charge_limit_reached", False):
                    break
            except Exception:
                pass
        await Actor.set_status_message(f"Extracted {len(records)} SEC Form 4 open-market cash buys.")


def main() -> None:
    if "--local" in sys.argv or not os.environ.get("APIFY_IS_AT_HOME"):
        recs = collect_records({"maxFilingsToInspect": 20, "minPurchaseUsd": 5000})
        print(json.dumps({"actor": "sec-edgar-insider-clusters", "count": len(recs), "top3": recs[:3]}, indent=2))
    else:
        asyncio.run(run_apify())


if __name__ == "__main__":
    main()
