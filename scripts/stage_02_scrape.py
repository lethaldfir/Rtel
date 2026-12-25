#!/usr/bin/env python3
"""
Stage 2: Scrape Article Bodies
Input:  data/pipeline/01_rss_items.json
Output: data/pipeline/02_articles.json
Runs independently anytime. Reuses cached full text for unchanged article IDs.
"""

from __future__ import annotations

import concurrent.futures
import html as _html
import re as _re
import sys
import time
from typing import Any

from pipeline_common import (
    MAX_ARTICLE_BYTES,
    STAGE_FILES,
    fetch_url_bytes,
    html_to_text,
    now_iso,
    read_json,
    record_stage_status,
    write_json_atomic,
)


def _extract_meta(raw_html: str) -> tuple[str | None, str | None, str | None]:
    title = None
    og = _re.search(r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)["\']', raw_html, _re.I)
    if not og:
        og = _re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:title["\']', raw_html, _re.I)
    if og:
        title = _html.unescape(og.group(1)).strip()
    if not title:
        tm = _re.search(r"<title[^>]*>([^<]+)</title>", raw_html, _re.I)
        if tm:
            title = _html.unescape(tm.group(1)).strip()
    if title:
        for sep in (" | ", " - The Record", " - Malwarebytes", " - Rapid7", " | Rapid7 Blog"):
            if sep in title:
                title = title.split(sep)[0].strip()

    canonical = None
    cm = _re.search(r'<link[^>]+rel=["\']canonical["\'][^>]+href=["\'](https://[^"\']+)["\']', raw_html, _re.I)
    if cm:
        canonical = cm.group(1).strip()

    pub_date = None
    dm = _re.search(r'<meta[^>]+property=["\']article:published_time["\'][^>]+content=["\'](\d{4}-\d{2}-\d{2})', raw_html, _re.I)
    if not dm:
        dm = _re.search(r'"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})', raw_html, _re.I)
    if dm:
        pub_date = dm.group(1)

    return title, canonical, pub_date


def scrape_one(item: dict[str, Any], cached_by_id: dict[str, dict[str, Any]]) -> dict[str, Any]:
    art_id = item["id"]
    prev = cached_by_id.get(art_id)
    needs_meta = item["title"].startswith("Malwarebytes Post ") or "?p=" in item["url"]
    if prev and len(prev.get("text", "")) >= 1200 and not prev.get("title", "").startswith("Malwarebytes Post ") and "?p=" not in prev.get("url", ""):
        return {
            "id": art_id,
            "source": item["source"],
            "title": prev.get("title") or item["title"],
            "url": prev.get("url") or item["url"],
            "date": prev.get("date") or item["date"],
            "excerpt": prev["excerpt"],
            "text": prev["text"],
            "fetchedFullPage": prev.get("fetchedFullPage", False),
        }

    rss_text = html_to_text(item.get("rssHtml", ""))
    full_text = rss_text
    fetched_full = False
    resolved_title = item["title"]
    resolved_url = item["url"]
    resolved_date = item["date"]
    if len(full_text) < 1400 or needs_meta:
        try:
            raw_html = fetch_url_bytes(item["url"], MAX_ARTICLE_BYTES, timeout=8).decode("utf-8", errors="ignore")
            if not item.get("rssHtml") or needs_meta:
                mt, mc, md = _extract_meta(raw_html)
                if mt and len(mt) > 8 and (item["source"] in ("The Record", "Rapid7", "Malwarebytes Labs") or needs_meta):
                    resolved_title = mt
                if mc and ("?p=" in resolved_url):
                    resolved_url = mc
                if md and (needs_meta or item["source"] == "Rapid7"):
                    resolved_date = md
            page_text = html_to_text(raw_html)
            if len(page_text) > len(full_text):
                full_text = page_text
                fetched_full = True
        except Exception:
            pass

    full_text = full_text[:28000]
    paras = [p.strip() for p in full_text.split("\n") if len(p.strip()) >= 80]
    excerpt = (paras[0][:420] + ("…" if len(paras[0]) > 420 else "")) if paras else full_text[:320]

    return {
        "id": art_id,
        "source": item["source"],
        "title": resolved_title,
        "url": resolved_url,
        "date": resolved_date,
        "excerpt": excerpt,
        "text": full_text,
        "fetchedFullPage": fetched_full,
    }


def main() -> None:
    t0 = time.time()
    rss_data = read_json(STAGE_FILES["rss"])
    if not rss_data or not rss_data.get("items"):
        record_stage_status("article-scrape", False, 0, 0, "Missing input 01_rss_items.json — run rss-fetch first")
        print("[article-scrape] ERROR: Missing 01_rss_items.json", file=sys.stderr)
        sys.exit(1)

    prev_data = read_json(STAGE_FILES["articles"], {"articles": []})
    cached_by_id = {a["id"]: a for a in prev_data.get("articles", []) if a.get("id")}

    articles: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=14) as ex:
        futs = [ex.submit(scrape_one, it, cached_by_id) for it in rss_data["items"]]
        for fut in concurrent.futures.as_completed(futs):
            articles.append(fut.result())

    # Deduplicate by canonical URL (e.g., Malwarebytes ?p=ID vs RSS canonical URL)
    since = rss_data.get("since", "2026-12-01")
    dedup: dict[str, dict[str, Any]] = {}
    for a in articles:
        if a["date"] < since:
            continue
        key = a["url"].rstrip("/").replace("http://", "https://")
        prev = dedup.get(key)
        if not prev or len(a.get("text", "")) > len(prev.get("text", "")):
            dedup[key] = a
    articles = list(dedup.values())

    articles.sort(key=lambda x: x["date"], reverse=True)
    payload = {
        "stage": "article-scrape",
        "input": "data/pipeline/01_rss_items.json",
        "generatedAt": now_iso(),
        "count": len(articles),
        "articles": articles,
    }
    write_json_atomic(STAGE_FILES["articles"], payload)
    dur = int((time.time() - t0) * 1000)
    full_ct = sum(1 for a in articles if a.get("fetchedFullPage"))
    msg = f"Scraped {len(articles)} articles ({full_ct} full HTML bodies)"
    record_stage_status("article-scrape", True, len(articles), dur, msg)
    print(f"[article-scrape] {msg} ({dur}ms) -> {STAGE_FILES['articles'].name}")


if __name__ == "__main__":
    main()
