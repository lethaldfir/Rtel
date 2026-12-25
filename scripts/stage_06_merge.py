#!/usr/bin/env python3
"""
Stage 6: Merge & Publish to App
Input:  02_articles.json + 03_iocs.json + 04_entities.json + 05_summaries.json + snapshot-latest.json.gz
Output: public/assets/threat-blogs.json
Runs independently anytime, gracefully merging whichever stage outputs exist.
"""

from __future__ import annotations

import sys
import time
from typing import Any

from pipeline_common import (
    FEEDS,
    OUTPUT_PATH,
    STAGE_FILES,
    load_snapshot_index,
    norm_company_name,
    now_iso,
    read_json,
    record_stage_status,
    write_json_atomic,
)
from similarity import attach_related_articles


DROP_GENERIC_GROUPS = {"underground"}


def merge_unique(*lists: list[str], drop_set: set[str] | None = None) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for lst in lists:
        for item in lst or []:
            clean = str(item or "").strip()
            k = clean.lower()
            if drop_set and k in drop_set:
                continue
            if clean and k not in seen:
                seen.add(k)
                out.append(clean)
    return out


def main() -> None:
    t0 = time.time()
    articles_data = read_json(STAGE_FILES["articles"])
    if not articles_data or not articles_data.get("articles"):
        record_stage_status("merge-publish", False, 0, 0, "Missing input 02_articles.json — run article-scrape first")
        print("[merge-publish] ERROR: Missing 02_articles.json", file=sys.stderr)
        sys.exit(1)

    iocs_by = (read_json(STAGE_FILES["iocs"], {}) or {}).get("byArticle", {})
    entities_by = (read_json(STAGE_FILES["entities"], {}) or {}).get("byArticle", {})
    summaries_data = read_json(STAGE_FILES["summaries"], {}) or {}
    summaries_by = summaries_data.get("byArticle", {})

    _gnames, _by_domain, by_norm = load_snapshot_index()

    empty_iocs = {
        "urls": [], "domains": [], "ipv4": [], "sha256": [], "sha1": [],
        "md5": [], "cves": [], "mitre": [], "emails": [], "crypto": [],
    }

    merged: list[dict[str, Any]] = []
    raw_lengths: dict[str, int] = {}
    for a in articles_data["articles"]:
        aid = a["id"]
        raw_lengths[aid] = len(a.get("text") or a.get("excerpt") or "")
        io = iocs_by.get(aid, {})
        en = entities_by.get(aid, {})
        sm = summaries_by.get(aid, {})

        iocs = io.get("iocs", empty_iocs)
        ioc_count = int(io.get("iocCount", sum(len(v) for v in iocs.values())))

        groups = merge_unique(en.get("ransomwareGroups", []), sm.get("ransomwareGroups", []), drop_set=DROP_GENERIC_GROUPS)[:15]
        actors = merge_unique(en.get("threatActors", []), sm.get("threatActors", []), drop_set=DROP_GENERIC_GROUPS)[:20]
        malware = merge_unique(en.get("malware", []), sm.get("malware", []))[:20]
        tools = merge_unique(en.get("tools", []), sm.get("tools", []))[:20]
        mentioned = merge_unique(sm.get("mentionedVictims", []))[:12]

        linked: list[dict[str, str]] = []
        seen_lv: set[str] = set()
        for lv in en.get("linkedVictims", []):
            k = f"{str(lv.get('title', '')).lower()}|{str(lv.get('group', '')).lower()}"
            if k not in seen_lv:
                seen_lv.add(k)
                linked.append(lv)

        # Also cross-link AI-extracted victim names directly to our ransomware snapshot
        for v_name in mentioned:
            nk = norm_company_name(v_name)
            if len(nk) < 5:
                continue
            hit = by_norm.get(nk)
            if hit:
                lk = f"{hit['title'].lower()}|{hit['group'].lower()}"
                if lk not in seen_lv:
                    seen_lv.add(lk)
                    linked.append({**hit, "matchType": "name"})

        merged.append({
            "id": aid,
            "source": a["source"],
            "title": a["title"],
            "url": a["url"],
            "date": a["date"],
            "excerpt": a.get("excerpt", ""),
            "summary": sm.get("summary", ""),
            "category": sm.get("category", "Threat Intel"),
            "severity": sm.get("severity", "info"),
            "summarized": bool(sm.get("summary")),
            "iocs": iocs,
            "iocCount": ioc_count,
            "ransomwareGroups": groups,
            "threatActors": actors,
            "malware": malware,
            "tools": tools,
            "mentionedVictims": mentioned,
            "linkedVictims": linked[:12],
        })

    merged.sort(key=lambda x: (x["date"], x["iocCount"]), reverse=True)

    # Cross-site bidirectional similarity matching (uses only clean title/summary/entities/IOCs)
    sim_stats = attach_related_articles(merged, raw_lengths)

    counts_by_source: dict[str, int] = {}
    for x in merged:
        counts_by_source[x["source"]] = counts_by_source.get(x["source"], 0) + 1
    dates = [x["date"] for x in merged if x.get("date")]

    stats = {
        "totalArticles": len(merged),
        "totalIocs": sum(x["iocCount"] for x in merged),
        "articlesWithGroups": sum(1 for x in merged if x["ransomwareGroups"]),
        "articlesWithActors": sum(1 for x in merged if x["threatActors"]),
        "articlesWithMalware": sum(1 for x in merged if x["malware"]),
        "articlesWithTools": sum(1 for x in merged if x["tools"]),
        "totalLinkedVictims": sum(len(x["linkedVictims"]) for x in merged),
        "articlesWithRelated": sim_stats["articlesWithRelated"],
        "totalRelatedLinks": sim_stats["totalRelatedLinks"],
        "crossSitePairs": sim_stats["crossSitePairs"],
        "summarizedCount": sum(1 for x in merged if x["summarized"]),
        "dateFrom": min(dates) if dates else "",
        "dateTo": max(dates) if dates else "",
        "countsBySource": dict(sorted(counts_by_source.items(), key=lambda kv: -kv[1])),
    }

    payload = {
        "asOf": now_iso(),
        "summaryModel": summaries_data.get("model", "gemini-3.5-flash-lite"),
        "sources": [name for name, _ in FEEDS],
        "stats": stats,
        "articles": merged,
    }
    write_json_atomic(OUTPUT_PATH, payload)
    dur = int((time.time() - t0) * 1000)
    msg = (
        f"Published {len(merged)} briefings ({stats['totalIocs']} IOCs, "
        f"{stats['totalLinkedVictims']} linked victims, {sim_stats['crossSitePairs']} cross-site pairs)"
    )
    record_stage_status("merge-publish", True, len(merged), dur, msg)
    print(f"[merge-publish] {msg} ({dur}ms) -> {OUTPUT_PATH.relative_to(OUTPUT_PATH.parent.parent.parent)}")


if __name__ == "__main__":
    main()
