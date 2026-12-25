#!/usr/bin/env python3
"""
Stage 1: Full-Month Feed & Archive Collector
Input:  Curated 13 security blog RSS/Atom feeds + paginated archives/sitemaps/WP-JSON
Output: data/pipeline/01_rss_items.json

Default --since is 2026-12-01 (captures ALL articles from December 1st, 2026 till date).
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import hashlib
import html
import json
import re
import sys
import time
import urllib.parse
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

from pipeline_common import (
    DEFAULT_SINCE,
    FEEDS,
    MAX_FEED_BYTES,
    STAGE_FILES,
    fetch_url_bytes,
    now_iso,
    parse_date,
    record_stage_status,
    write_json_atomic,
)


def make_item(source: str, title: str, url: str, date_str: str, rss_html: str = "") -> dict[str, str]:
    clean_url = url.strip()
    clean_title = html.unescape(re.sub(r"\s+", " ", title.strip()))
    return {
        "id": hashlib.sha256(clean_url.encode("utf-8")).hexdigest()[:16],
        "source": source,
        "title": clean_title,
        "url": clean_url,
        "date": date_str[:10],
        "rssHtml": rss_html,
    }


def parse_xml_feed(source: str, raw: bytes, since: str) -> tuple[list[dict[str, str]], str]:
    items: list[dict[str, str]] = []
    oldest = "9999-99-99"
    root = ET.fromstring(raw)
    ns = {
        "atom": "http://www.w3.org/2005/Atom",
        "content": "http://purl.org/rss/1.0/modules/content/",
        "dc": "http://purl.org/dc/elements/1.1/",
    }
    rss_items = root.findall(".//item")
    if rss_items:
        for el in rss_items:
            title = (el.findtext("title") or "").strip()
            link = (el.findtext("link") or "").strip()
            pub = (el.findtext("pubDate") or el.findtext("dc:date", namespaces=ns) or "").strip()
            d = parse_date(pub)
            if d < oldest:
                oldest = d
            if d < since:
                continue
            desc = (el.findtext("description") or "").strip()
            encoded = (el.findtext("content:encoded", namespaces=ns) or "").strip()
            if title and link and link.startswith(("http://", "https://")):
                items.append(make_item(source, title, link, d, encoded if len(encoded) > len(desc) else desc))
    else:
        for el in root.findall(".//atom:entry", ns):
            title = (el.findtext("atom:title", namespaces=ns) or "").strip()
            link_el = el.find("atom:link[@rel='alternate']", ns)
            if link_el is None:
                link_el = el.find("atom:link", ns)
            link = (link_el.attrib.get("href", "") if link_el is not None else "").strip()
            pub = (el.findtext("atom:published", namespaces=ns) or el.findtext("atom:updated", namespaces=ns) or "").strip()
            d = parse_date(pub)
            if d < oldest:
                oldest = d
            if d < since:
                continue
            content = (el.findtext("atom:content", namespaces=ns) or el.findtext("atom:summary", namespaces=ns) or "").strip()
            if title and link and link.startswith(("http://", "https://")):
                items.append(make_item(source, title, link, d, content))
    return items, oldest


def parse_human_date(s: str) -> str:
    s = html.unescape(s).strip()
    for fmt in ("%B %d, %Y", "%b %d, %Y", "%Y-%m-%d"):
        try:
            return dt.datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return parse_date(s)


def fetch_standard_feed(source: str, feed_url: str, since: str) -> tuple[list[dict[str, str]], str | None]:
    try:
        raw = fetch_url_bytes(feed_url, MAX_FEED_BYTES, timeout=12)
        items, _oldest = parse_xml_feed(source, raw, since)
        return items, None
    except Exception as e:
        return [], f"{source} RSS: {e}"


def backfill_bleepingcomputer(since: str) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    for page in range(1, 15):
        url = "https://www.bleepingcomputer.com/news/" if page == 1 else f"https://www.bleepingcomputer.com/news/page/{page}/"
        try:
            body = fetch_url_bytes(url, 1_000_000, timeout=10).decode("utf-8", errors="ignore")
        except Exception:
            break
        matches = re.findall(
            r'<h4><a href="(https://www\.bleepingcomputer\.com/news/[^"]+)">([^<]+)</a></h4>(?:\s*<p>(.*?)</p>)?.*?<li class="bc_news_date">([^<]+)</li>',
            body,
            re.S,
        )
        if not matches:
            break
        oldest_on_page = "9999-99-99"
        for link, title, snippet, d_raw in matches:
            d = parse_human_date(d_raw)
            if d < oldest_on_page:
                oldest_on_page = d
            if d >= since:
                out.append(make_item("BleepingComputer", title, link, d, snippet or ""))
        if oldest_on_page < since:
            break
    return out


def backfill_thn(since: str) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    # Blogger feed returns up to 150 newest posts cleanly
    for max_res, start_idx in [(150, 1), (150, 151)]:
        url = f"https://thehackernews.com/feeds/posts/default?max-results={max_res}&start-index={start_idx}"
        try:
            raw = fetch_url_bytes(url, MAX_FEED_BYTES, timeout=12)
            items, oldest = parse_xml_feed("The Hacker News", raw, since)
            out.extend(items)
            if oldest < since or not items:
                break
        except Exception:
            break
    return out


def backfill_wp_json(source: str, base_url: str, since: str) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    for page in range(1, 5):
        url = f"{base_url}?per_page=100&page={page}&after={since}T00:00:00"
        try:
            raw = fetch_url_bytes(url, MAX_FEED_BYTES, timeout=12)
            posts = json.loads(raw.decode("utf-8", errors="ignore"))
            if not isinstance(posts, list) or not posts:
                break
            for p in posts:
                link = str(p.get("link") or "").strip()
                title = str((p.get("title") or {}).get("rendered") or "").strip()
                date_str = str(p.get("date_gmt") or p.get("date") or "")[:10]
                content = str((p.get("content") or {}).get("rendered") or "")
                if link and title and date_str >= since:
                    out.append(make_item(source, re.sub(r"<[^>]+>", "", title), link, date_str, content))
            if len(posts) < 100:
                break
        except Exception:
            break
    return out


def backfill_malwarebytes(since: str) -> list[dict[str, str]]:
    """Collect ALL Malwarebytes Labs articles for the target month via WordPress monthly archive + canonical ID URLs."""
    out: list[dict[str, str]] = []
    y, m = since[:4], since[5:7]
    post_ids: list[str] = []
    seen_ids: set[str] = set()
    for page in range(1, 12):
        url = f"https://www.malwarebytes.com/blog/{y}/{m}/" if page == 1 else f"https://www.malwarebytes.com/blog/{y}/{m}/page/{page}/"
        try:
            body = fetch_url_bytes(url, 1_500_000, timeout=10).decode("utf-8", errors="ignore")
        except Exception:
            break
        pids = re.findall(r'<article id="post-(\d+)"', body)
        if not pids:
            break
        added = 0
        for pid in pids:
            if pid not in seen_ids:
                seen_ids.add(pid)
                post_ids.append(pid)
                added += 1
        if added == 0:
            break
    # Note: WordPress ?p=<id> redirects directly to the canonical slug URL with full HTML article.
    # Stage 2 scrapes the full page and extracts the real <title>, canonical URL, and publish date.
    for pid in post_ids:
        out.append(make_item("Malwarebytes Labs", f"Malwarebytes Post {pid}", f"https://www.malwarebytes.com/blog/?p={pid}", since))
    return out


def backfill_rapid7_sitemap(since: str) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    try:
        raw = fetch_url_bytes("https://www.rapid7.com/blog/sitemap.xml", 4_000_000, timeout=12).decode("utf-8", errors="ignore")
        entries = re.findall(
            r'<loc>(https://www\.rapid7\.com/blog/post/[^<]+)</loc>\s*(?:<lastmod>(\d{4}-\d{2}-\d{2})[^<]*</lastmod>)?',
            raw,
        )
        for loc, lastmod in entries:
            if not lastmod or lastmod < since:
                continue
            slug = loc.rstrip("/").split("/")[-1]
            title_guess = slug.replace("-", " ").strip().title()
            out.append(make_item("Rapid7", title_guess, loc, lastmod))
    except Exception:
        pass
    return out


def backfill_cisa(since: str) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    for page in range(0, 8):
        url = f"https://www.cisa.gov/news-events/cybersecurity-advisories?page={page}"
        try:
            body = fetch_url_bytes(url, 1_500_000, timeout=12).decode("utf-8", errors="ignore")
        except Exception:
            break
        blocks = re.findall(r'<article[^>]*>(.*?)</article>', body, re.S)
        if not blocks:
            break
        oldest_on_page = "9999-99-99"
        for blk in blocks:
            dm = re.search(r'datetime="(\d{4}-\d{2}-\d{2})', blk)
            hm = re.search(r'<h3[^>]*>.*?<a href="(/news-events/[^"]+)"[^>]*>(.*?)</a>', blk, re.S)
            if not dm or not hm:
                continue
            d = dm.group(1)
            link = "https://www.cisa.gov" + hm.group(1)
            title = html.unescape(re.sub(r"<[^>]+>", "", hm.group(2))).strip()
            if d < oldest_on_page:
                oldest_on_page = d
            if d >= since and title:
                out.append(make_item("CISA Advisories", title, link, d))
        if oldest_on_page < since:
            break
    return out


def backfill_the_record(since: str) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    try:
        raw = fetch_url_bytes("https://therecord.media/sitemaps/page-1.xml", MAX_FEED_BYTES, timeout=12).decode("utf-8", errors="ignore")
        urls = re.findall(r'<loc>(https://therecord\.media/[^<]+)</loc>\s*<lastmod>(\d{4}-\d{2}-\d{2})', raw)
        SKIP_SLUGS = {"", "news", "cybercrime", "nation-state", "technology", "government", "about", "podcast", "newsletter", "podcasts", "contact", "privacy-policy", "terms-of-use", "search", "subscribe", "events"}
        for loc, lastmod in urls:
            if lastmod < since:
                continue
            slug = loc.rstrip("/").split("/")[-1]
            if slug in SKIP_SLUGS or loc.rstrip("/") == "https://therecord.media":
                continue
            title_guess = slug.replace("-", " ").strip().title()
            out.append(make_item("The Record", title_guess, loc, lastmod))
    except Exception:
        pass
    return out


def backfill_sans_isc(since: str) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    y, m = since[:4], str(int(since[5:7]))
    url = f"https://isc.sans.edu/diaryarchive.html?year={y}&month={m}"
    try:
        body = fetch_url_bytes(url, 1_500_000, timeout=12).decode("utf-8", errors="ignore")
        rows = re.findall(r'(\d{4}-\d{2}-\d{2}).*?href="\.\.(/diary/[^"]+)"[^>]*>([^<]+)</a>', body, re.S)
        for d, rel, title in rows:
            if d >= since:
                link = "https://isc.sans.edu" + rel
                out.append(make_item("SANS ISC", title, link, d))
    except Exception:
        pass
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--since", default=DEFAULT_SINCE, help="Collect all articles on/after YYYY-MM-DD")
    args = parser.parse_args()
    since = args.since.strip()[:10]

    t0 = time.time()
    all_items: dict[str, dict[str, str]] = {}
    warnings: list[str] = []

    def add_items(batch: list[dict[str, str]]) -> None:
        for it in batch:
            url_norm = it["url"].rstrip("/").replace("http://", "https://")
            # Deduplicate SANS ISC /diary/rss/<id> against /diary/<slug>/<id>/
            key = url_norm
            if it["source"] == "SANS ISC":
                sm = re.search(r"/diary/(?:rss/)?(?:[^/]+/)?(\d+)/?$", url_norm)
                if sm:
                    key = f"sans-isc:{sm.group(1)}"
            prev = all_items.get(key)
            if not prev:
                all_items[key] = it
            else:
                # Prefer canonical HTML URL over /diary/rss/<id>
                if "/diary/rss/" in prev["url"] and "/diary/rss/" not in it["url"]:
                    it["rssHtml"] = it["rssHtml"] if len(it.get("rssHtml", "")) >= len(prev.get("rssHtml", "")) else prev["rssHtml"]
                    all_items[key] = it
                    continue
                # Prefer richer RSS HTML or real title over sitemap slug title
                if len(it.get("rssHtml", "")) > len(prev.get("rssHtml", "")):
                    prev["rssHtml"] = it["rssHtml"]
                    if len(it["title"]) > 5 and "Post " not in it["title"]:
                        prev["title"] = it["title"]
                    if it.get("date", "") >= prev.get("date", ""):
                        prev["date"] = it["date"]
                if prev["source"] in ("The Record", "Rapid7", "Malwarebytes Labs") and not prev.get("rssHtml") and it.get("rssHtml"):
                    prev["title"] = it["title"]

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        # Standard RSS feeds
        rss_futs = [ex.submit(fetch_standard_feed, name, url, since) for name, url in FEEDS]
        # Full-month archive/API backfills for feeds that truncate before start of month
        backfill_futs = [
            ex.submit(backfill_bleepingcomputer, since),
            ex.submit(backfill_thn, since),
            ex.submit(backfill_wp_json, "Unit 42", "https://unit42.paloaltonetworks.com/wp-json/wp/v2/posts", since),
            ex.submit(backfill_wp_json, "Microsoft Security", "https://www.microsoft.com/en-us/security/blog/wp-json/wp/v2/posts", since),
            ex.submit(backfill_malwarebytes, since),
            ex.submit(backfill_rapid7_sitemap, since),
            ex.submit(backfill_cisa, since),
            ex.submit(backfill_the_record, since),
            ex.submit(backfill_sans_isc, since),
        ]
        for fut in concurrent.futures.as_completed(rss_futs):
            batch, err = fut.result()
            if err:
                warnings.append(err)
            add_items(batch)
        for fut in concurrent.futures.as_completed(backfill_futs):
            try:
                add_items(fut.result())
            except Exception as e:
                warnings.append(f"Backfill: {e}")

    items_list = sorted(all_items.values(), key=lambda x: (x["date"], x["source"]), reverse=True)
    by_source: dict[str, int] = {}
    for it in items_list:
        by_source[it["source"]] = by_source.get(it["source"], 0) + 1

    payload = {
        "stage": "rss-fetch",
        "since": since,
        "generatedAt": now_iso(),
        "sources": [name for name, _ in FEEDS],
        "countsBySource": dict(sorted(by_source.items(), key=lambda kv: -kv[1])),
        "warnings": warnings,
        "count": len(items_list),
        "items": items_list,
    }
    write_json_atomic(STAGE_FILES["rss"], payload)
    dur = int((time.time() - t0) * 1000)
    msg = f"Collected {len(items_list)} articles since {since} across {len(by_source)} active sites"
    record_stage_status("rss-fetch", True, len(items_list), dur, msg)
    print(f"[rss-fetch] {msg} ({dur}ms)")
    print(json.dumps(payload["countsBySource"], indent=2))
    for w in warnings:
        print(f"  WARN: {w}", file=sys.stderr)


if __name__ == "__main__":
    main()
