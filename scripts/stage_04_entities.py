#!/usr/bin/env python3
"""
Stage 4: Threat Entity & Victim Domain Matching (parallel worker)
Input:  data/pipeline/02_articles.json + public/assets/snapshot-latest.json.gz
Output: data/pipeline/04_entities.json
Runs independently anytime, in parallel with ioc-extract and ai-summarize.
"""

from __future__ import annotations

import re
import sys
import time

from pipeline_common import (
    AMBIGUOUS_GROUPS,
    MALWARE_LIST,
    STAGE_FILES,
    THREAT_ACTORS_LIST,
    TOOLS_LIST,
    UNAMBIGUOUS_RANSOMWARE,
    is_benign_domain,
    load_snapshot_index,
    now_iso,
    read_json,
    record_stage_status,
    refang,
    write_json_atomic,
)


def match_one(title: str, text: str, gnames: list[str], by_domain: dict[str, list[dict[str, str]]]) -> dict:
    haystack = f"{title}\n{text}"
    hay_lower = haystack.lower()

    matched_groups: list[str] = []
    seen_g: set[str] = set()

    for g in gnames:
        gl = g.lower().strip()
        if len(gl) < 4 or gl in seen_g:
            continue
        if gl in AMBIGUOUS_GROUPS and gl not in UNAMBIGUOUS_RANSOMWARE:
            pat = re.compile(
                rf"\b{re.escape(g)}\s+(?:ransomware|gang|group|cartel|crew|extortion|threat actor|operators?|leak site|encryptor)\b",
                re.I,
            )
        elif gl in UNAMBIGUOUS_RANSOMWARE:
            pat = re.compile(rf"(?<![a-zA-Z0-9]){re.escape(g)}(?![a-zA-Z0-9])", re.I)
        elif " " not in gl and gl.isalpha() and len(gl) < 10:
            pat = re.compile(
                rf"\b{re.escape(g)}\s+(?:ransomware|gang|group|cartel|extortion|actor|operators?|leak site)\b",
                re.I,
            )
        else:
            pat = re.compile(rf"(?<![a-zA-Z0-9]){re.escape(g)}(?![a-zA-Z0-9])", re.I)
        if pat.search(haystack):
            seen_g.add(gl)
            matched_groups.append(g)

    for alias in sorted(UNAMBIGUOUS_RANSOMWARE):
        if alias in seen_g:
            continue
        if re.search(rf"(?<![a-zA-Z0-9]){re.escape(alias)}(?![a-zA-Z0-9])", hay_lower):
            canonical = alias.replace(" ransomware", "").replace(" ransom", "")
            if canonical not in seen_g:
                seen_g.add(canonical)
                match = next((g for g in gnames if g.lower() == canonical or g.lower() == alias), None)
                matched_groups.append(match or alias.title())

    matched_malware: list[str] = []
    seen_m: set[str] = set()
    for mw in MALWARE_LIST:
        ml = mw.lower()
        if ml in seen_m:
            continue
        if ml in ("play", "fog", "lynx", "amos", "koadic"):
            pat = re.compile(rf"\b{re.escape(mw)}\s+(?:ransomware|malware|stealer|trojan|rat|loader|family|strain)\b", re.I)
        else:
            pat = re.compile(rf"(?<![a-zA-Z0-9]){re.escape(mw)}(?![a-zA-Z0-9])", re.I)
        if pat.search(haystack):
            seen_m.add(ml)
            matched_malware.append(mw)

    matched_tools: list[str] = []
    seen_t: set[str] = set()
    for tool in TOOLS_LIST:
        tl = tool.lower()
        if tl in seen_t:
            continue
        if tl in ("tor", "frp", "iex", "curl", "wget", "katz", "freeze", "mangle", "empire", "mythic", "villain", "donut"):
            if tl == "tor":
                pat = re.compile(r"\bTor\s+(?:network|browser|hidden service|exit node|proxy|\.onion|site|leak)\b")
            else:
                pat = re.compile(rf"(?<![a-zA-Z0-9]){re.escape(tool)}(?![a-zA-Z0-9])")
        else:
            pat = re.compile(rf"(?<![a-zA-Z0-9]){re.escape(tool)}(?![a-zA-Z0-9])", re.I)
        if pat.search(haystack):
            seen_t.add(tl)
            matched_tools.append(tool)

    linked_victims: list[dict[str, str]] = []
    seen_v: set[str] = set()
    ref = refang(haystack).lower()
    # Extract domain-like tokens once for O(1) lookup instead of scanning 24k+ regexes per article
    candidate_domains = set(re.findall(r"(?<![a-z0-9-])([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?![a-z0-9-])", ref))
    for dom in candidate_domains:
        if len(dom) < 7 or is_benign_domain(dom):
            continue
        recs = by_domain.get(dom)
        if not recs:
            continue
        r = recs[0]
        vk = f"{r['title'].lower()}|{r['group'].lower()}"
        if vk not in seen_v:
            seen_v.add(vk)
            linked_victims.append({**r, "matchType": "domain"})
        if len(linked_victims) >= 8:
            break

    # Precompute fast actor/malware/tool patterns in match_one
    matched_actors: list[str] = []
    seen_a: set[str] = set()
    for actor in THREAT_ACTORS_LIST:
        al = actor.lower()
        if al in seen_a:
            continue
        if al in ("play", "fog", "lynx", "n0n", "dread", "xenon", "slick", "kamil"):
            pat = re.compile(rf"\b{re.escape(actor)}\s+(?:ransomware|gang|group|threat actor|hacker|breach|extortion)\b", re.I)
        elif al == "archetyp":
            pat = re.compile(r"(?<![a-zA-Z0-9])Archetyp(?![a-zA-Z0-9])", re.I)
        else:
            pat = re.compile(rf"(?<![a-zA-Z0-9]){re.escape(actor)}(?![a-zA-Z0-9])", re.I)
        if pat.search(haystack):
            seen_a.add(al)
            matched_actors.append(actor)

    return {
        "ransomwareGroups": matched_groups[:15],
        "threatActors": matched_actors[:20],
        "malware": matched_malware[:20],
        "tools": matched_tools[:20],
        "linkedVictims": linked_victims[:10],
    }


def main() -> None:
    t0 = time.time()
    src = read_json(STAGE_FILES["articles"])
    if not src or not src.get("articles"):
        record_stage_status("entity-match", False, 0, 0, "Missing input 02_articles.json — run article-scrape first")
        print("[entity-match] ERROR: Missing 02_articles.json", file=sys.stderr)
        sys.exit(1)

    gnames, by_domain, _by_norm = load_snapshot_index()
    results: dict[str, dict] = {}
    hits_total = 0
    for a in src["articles"]:
        res = match_one(a.get("title", ""), a.get("text", ""), gnames, by_domain)
        if res["ransomwareGroups"] or res["threatActors"] or res["malware"] or res["tools"] or res["linkedVictims"]:
            hits_total += 1
        results[a["id"]] = res

    payload = {
        "stage": "entity-match",
        "input": "data/pipeline/02_articles.json + snapshot-latest.json.gz",
        "generatedAt": now_iso(),
        "count": len(results),
        "articlesWithMatches": hits_total,
        "byArticle": results,
    }
    write_json_atomic(STAGE_FILES["entities"], payload)
    dur = int((time.time() - t0) * 1000)
    msg = f"Matched groups/malware/tools/victims in {hits_total}/{len(results)} articles"
    record_stage_status("entity-match", True, hits_total, dur, msg)
    print(f"[entity-match] {msg} ({dur}ms) -> {STAGE_FILES['entities'].name}")


if __name__ == "__main__":
    main()
