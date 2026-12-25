#!/usr/bin/env python3
"""
Cross-site bidirectional similarity & incident clustering for Threat Blog briefings.
Uses ONLY clean fields (title, summary, excerpt, extracted entities/IOCs) — never raw
full-page HTML sidebars — to prevent false cross-links across unrelated articles.
100% local Python stdlib (zero API calls, zero cost).
"""

from __future__ import annotations

import datetime as dt
import math
import re
from collections import Counter, defaultdict
from typing import Any

STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of", "with", "by",
    "from", "as", "is", "was", "are", "were", "be", "been", "being", "have", "has", "had",
    "do", "does", "did", "will", "would", "could", "should", "may", "might", "can", "that",
    "this", "these", "those", "it", "its", "they", "their", "them", "he", "his", "she", "her",
    "we", "our", "you", "your", "not", "no", "into", "about", "after", "before", "over", "under",
    "between", "through", "during", "than", "then", "also", "more", "most", "some", "such",
    "all", "any", "new", "now", "how", "why", "what", "when", "where", "who", "which",
    "says", "said", "warns", "warned", "reports", "reported", "confirms", "confirmed", "reveals",
    "revealed", "discloses", "disclosed", "details", "impact", "impacts", "million", "millions",
    "thousand", "users", "user", "customers", "customer", "data", "breach", "breached", "attack",
    "attacks", "attackers", "attacker", "hackers", "hacker", "hacked", "security", "cyber",
    "cyberattack", "flaw", "flaws", "vulnerability", "vulnerabilities", "critical", "update",
    "patch", "fixes", "fix", "fixed", "exploited", "exploit", "active", "actively", "exposed",
    "exposes", "stolen", "personal", "information", "records", "company", "companies", "firm",
    "firms", "organization", "organizations", "system", "systems", "network", "networks",
    "software", "service", "services", "platform", "app", "apps", "version", "versions",
    "release", "releases", "campaign", "threat", "actors", "actor", "group", "groups", "found",
    "using", "used", "uses", "allows", "allow", "remote", "code", "execution", "access",
    "credentials", "credential", "accounts", "account", "researchers", "researcher", "report",
    "week", "december", "2026", "2025", "2024", "news", "post", "blog", "article", "read",
    "could", "potentially", "including", "multiple", "across", "against", "target", "targets",
    "targeted", "targeting", "affecting", "affects", "affected", "known", "public", "private",
    "cisa", "adds", "catalog", "kev", "advisory", "alert",
}

GENERIC_VICTIM_TERMS = {
    "google", "microsoft", "apple", "amazon", "meta", "facebook", "instagram", "whatsapp",
    "chrome", "android", "windows", "linux", "ios", "macos", "adobe", "oracle", "cisco",
    "vmware", "fortinet", "ivanti", "citrix", "palo alto", "palo alto networks", "microsoft corp",
    "united states", "us government", "pentagon", "nsa", "fbi", "cisa", "eu", "uk", "china",
    "russia", "iran", "north korea", "ukraine", "israel", "india", "japan", "germany",
    "france", "canada", "australia", "openai", "anthropic", "cloudflare", "github", "wordpress",
    "apache", "nginx", "aws", "azure", "gcp", "linkedin", "twitter", "reddit", "youtube",
    "telegram", "discord", "zoom", "slack", "salesforce", "sap", "ibm", "intel", "amd", "nvidia",
    "samsung", "sony", "hp", "dell", "lenovo", "asus", "d-link", "tp-link", "netgear",
}

DEEP_SOURCES = {
    "The DFIR Report",
    "Unit 42",
    "Huntress",
    "Microsoft Security",
    "Rapid7",
    "Krebs on Security",
    "SANS ISC",
}

ROUNDUP_RE = re.compile(
    r"\b(a week in security|week in review|weekly roundup|wrapped|patch tuesday|stormcast for|"
    r"cisa adds .* known exploited vulnerabilities? to catalog)\b",
    re.I,
)


def _norm_token(tok: str) -> str:
    t = tok.lower()
    if len(t) > 5 and t.endswith("ies"):
        return t[:-3] + "y"
    if len(t) > 5 and t.endswith("ing"):
        return t[:-3]
    if len(t) > 4 and t.endswith("ed"):
        return t[:-2]
    if len(t) > 4 and t.endswith("es"):
        return t[:-2]
    if len(t) > 4 and t.endswith("s") and not t.endswith("ss"):
        return t[:-1]
    return t


def _tokenize(text: str) -> list[str]:
    raw = re.findall(r"\b[a-zA-Z0-9][a-zA-Z0-9-]{2,}\b", text or "")
    out: list[str] = []
    for tok in raw:
        tl = tok.lower()
        if tl in STOPWORDS or tl.isdigit():
            continue
        if re.match(r"^\d+[a-z]?$", tl):
            continue
        nt = _norm_token(tl)
        if len(nt) >= 3 and nt not in STOPWORDS:
            out.append(nt)
    return out


def _norm_victim(name: str) -> str:
    s = re.sub(r"\b(inc|corp|corporation|llc|ltd|limited|plc|gmbh|ag|sa|co|group|holdings|technologies|systems|solutions|services)\b\.?", "", name.lower())
    s = re.sub(r"[^a-z0-9\s]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _parse_day(d: str) -> int:
    try:
        return dt.date.fromisoformat(str(d)[:10]).toordinal()
    except Exception:
        return 0


def classify_article_role(source: str, category: str, char_len: int, title: str) -> str:
    if source == "CISA Advisories" or category == "Advisory":
        return "advisory"
    if ROUNDUP_RE.search(title or ""):
        return "roundup"
    if char_len >= 8000 or (source in DEEP_SOURCES and char_len >= 4500):
        return "deep-dive"
    return "news"


def _tfidf_vec(counts: Counter[str], idf: dict[str, float]) -> dict[str, float]:
    vec: dict[str, float] = {}
    norm_sq = 0.0
    for term, tf in counts.items():
        w = (1.0 + math.log(tf)) * idf.get(term, 1.0)
        vec[term] = w
        norm_sq += w * w
    if norm_sq <= 0.0:
        return {}
    inv = 1.0 / math.sqrt(norm_sq)
    return {t: w * inv for t, w in vec.items()}


def _cosine_shared(v1: dict[str, float], v2: dict[str, float]) -> tuple[float, list[tuple[str, float]]]:
    if not v1 or not v2:
        return 0.0, []
    if len(v1) > len(v2):
        v1, v2 = v2, v1
    score = 0.0
    contrib: list[tuple[str, float]] = []
    for t, w1 in v1.items():
        w2 = v2.get(t)
        if w2 is not None:
            c = w1 * w2
            score += c
            contrib.append((t, c))
    return score, contrib


def attach_related_articles(articles: list[dict[str, Any]], raw_lengths: dict[str, int]) -> dict[str, int]:
    """
    Mutates each article in place by adding:
      - role: 'deep-dive' | 'news' | 'advisory' | 'roundup'
      - wordCount: approx word count based on scraped article length
      - relatedArticles: list of up to 6 bidirectional related articles across sites
    Returns summary stats dict.
    """
    n = len(articles)
    if n == 0:
        return {"articlesWithRelated": 0, "totalRelatedLinks": 0, "crossSitePairs": 0}

    title_tfs: list[Counter[str]] = []
    body_tfs: list[Counter[str]] = []
    df_title: Counter[str] = Counter()
    df_body: Counter[str] = Counter()
    cve_df: Counter[str] = Counter()
    victim_df: Counter[str] = Counter()
    days: list[int] = []
    is_roundup: list[bool] = []
    cves_list: list[set[str]] = []
    victims_list: list[dict[str, str]] = []  # norm -> display
    actors_list: list[set[str]] = []
    malware_list: list[set[str]] = []
    tools_list: list[set[str]] = []

    for a in articles:
        title = a.get("title", "")
        summary = a.get("summary") or a.get("excerpt") or ""
        char_len = int(raw_lengths.get(a["id"], len(summary)))
        role = classify_article_role(a.get("source", ""), a.get("category", ""), char_len, title)
        a["role"] = role
        a["wordCount"] = max(25, round(char_len / 6.0))
        is_roundup.append(role == "roundup")
        days.append(_parse_day(a.get("date", "")))

        t_toks = _tokenize(title)
        b_toks = _tokenize(f"{title} {title} {summary}")
        tc = Counter(t_toks)
        bc = Counter(b_toks)
        title_tfs.append(tc)
        body_tfs.append(bc)
        for tok in tc:
            df_title[tok] += 1
        for tok in bc:
            df_body[tok] += 1

        cves = {c.upper() for c in (a.get("iocs", {}) or {}).get("cves", []) if c}
        cves_list.append(cves)
        for c in cves:
            cve_df[c] += 1

        vmap: dict[str, str] = {}
        for v in a.get("mentionedVictims", []) or []:
            nv = _norm_victim(str(v))
            if len(nv) >= 4 and nv not in GENERIC_VICTIM_TERMS:
                vmap[nv] = str(v).strip()
        victims_list.append(vmap)
        for nv in vmap:
            victim_df[nv] += 1

        actors = {
            x.lower()
            for x in list(a.get("ransomwareGroups", []) or []) + list(a.get("threatActors", []) or [])
            if x
        }
        actors_list.append(actors)
        malware_list.append({m.lower() for m in (a.get("malware", []) or []) if m})
        tools_list.append({t.lower() for t in (a.get("tools", []) or []) if t})

    idf_title = {t: math.log((n + 1.0) / (d + 1.0)) + 1.0 for t, d in df_title.items()}
    idf_body = {t: math.log((n + 1.0) / (d + 1.0)) + 1.0 for t, d in df_body.items()}
    title_vecs = [_tfidf_vec(tc, idf_title) for tc in title_tfs]
    body_vecs = [_tfidf_vec(bc, idf_body) for bc in body_tfs]

    # Build inverted index over rare terms, CVEs, and victims for fast candidate pairing
    cand_pairs: set[tuple[int, int]] = set()
    by_cve: dict[str, list[int]] = defaultdict(list)
    by_victim: dict[str, list[int]] = defaultdict(list)
    by_title_tok: dict[str, list[int]] = defaultdict(list)

    for i in range(n):
        for c in cves_list[i]:
            if cve_df[c] <= 12:
                by_cve[c].append(i)
        for nv in victims_list[i]:
            if victim_df[nv] <= 12:
                by_victim[nv].append(i)
        for tok in title_vecs[i]:
            if 2 <= df_title[tok] <= 24:
                by_title_tok[tok].append(i)

    def _add_bucket(idxs: list[int]) -> None:
        m = len(idxs)
        if m < 2 or m > 35:
            return
        for p in range(m):
            ip = idxs[p]
            for q in range(p + 1, m):
                iq = idxs[q]
                cand_pairs.add((ip, iq) if ip < iq else (iq, ip))

    for idxs in by_cve.values():
        _add_bucket(idxs)
    for idxs in by_victim.values():
        _add_bucket(idxs)
    for idxs in by_title_tok.values():
        _add_bucket(idxs)

    # Also add pairs sharing rare body tokens (df <= 10) for articles with different headlines
    by_body_tok: dict[str, list[int]] = defaultdict(list)
    for i in range(n):
        top_terms = sorted(body_vecs[i].items(), key=lambda kv: -kv[1])[:12]
        for tok, _w in top_terms:
            if 2 <= df_body[tok] <= 12:
                by_body_tok[tok].append(i)
    for idxs in by_body_tok.values():
        _add_bucket(idxs)

    adj: list[list[tuple[float, int, list[str], bool]]] = [[] for _ in range(n)]
    cross_site_pairs = 0

    for i, j in cand_pairs:
        ai, aj = articles[i], articles[j]
        same_site = ai["source"] == aj["source"]
        # Skip generic roundup-to-roundup links (e.g., two CISA KEV notices with unrelated CVEs)
        if is_roundup[i] and is_roundup[j]:
            shared_cves_check = cves_list[i] & cves_list[j]
            if not shared_cves_check:
                continue

        day_diff = abs(days[i] - days[j]) if days[i] and days[j] else 0
        if day_diff > 21:
            continue

        t_sim, t_shared = _cosine_shared(title_vecs[i], title_vecs[j])
        b_sim, b_shared = _cosine_shared(body_vecs[i], body_vecs[j])

        shared_cves = sorted(c for c in (cves_list[i] & cves_list[j]) if cve_df[c] <= 12)
        shared_victims = [
            victims_list[i][nv]
            for nv in sorted(set(victims_list[i]) & set(victims_list[j]))
            if victim_df[nv] <= 12
        ]
        shared_actors = sorted(actors_list[i] & actors_list[j])
        shared_malware = sorted(malware_list[i] & malware_list[j])
        shared_tools = sorted(tools_list[i] & tools_list[j])

        # Ignore generic PowerShell/Tor-only overlaps
        distinct_tools = [t for t in shared_tools if t not in {"powershell", "curl", "wget", "openssh", "shodan", "wireshark", "tor"}]

        # Require a meaningful incident anchor
        strong_anchor = bool(shared_cves or shared_victims)
        has_rare_title_overlap = any(df_title[tok] <= 12 for tok, _c in t_shared)

        if not strong_anchor:
            if t_sim < 0.28 and b_sim < 0.34:
                continue
            if not has_rare_title_overlap and b_sim < 0.40:
                continue
        else:
            # Even with a shared victim/CVE, reject completely unrelated low-overlap mentions unless rare
            if not shared_cves and t_sim < 0.14 and b_sim < 0.20:
                continue

        score = 0.50 * t_sim + 0.50 * b_sim
        if shared_cves:
            score += min(0.45, 0.30 + 0.08 * (len(shared_cves) - 1))
        if shared_victims:
            score += min(0.38, 0.25 + 0.06 * (len(shared_victims) - 1))
        if shared_actors:
            score += min(0.14, 0.07 * len(shared_actors))
        if shared_malware:
            score += min(0.14, 0.07 * len(shared_malware))
        if distinct_tools:
            score += min(0.10, 0.05 * len(distinct_tools))
        if day_diff <= 4:
            score += 0.06
        elif day_diff <= 10:
            score += 0.02

        min_score = 0.44 if same_site else 0.36
        if score < min_score:
            continue

        reasons: list[str] = []
        if shared_cves:
            reasons.append(f"CVE: {', '.join(shared_cves[:2])}")
        if shared_victims:
            reasons.append(f"Victim: {', '.join(shared_victims[:2])}")
        if shared_actors:
            reasons.append(f"Actor: {', '.join(x.title() for x in shared_actors[:2])}")
        if shared_malware:
            reasons.append(f"Malware: {', '.join(x.title() for x in shared_malware[:2])}")
        if distinct_tools:
            reasons.append(f"Tool: {', '.join(x.upper() if x == 'artex' else x.title() for x in distinct_tools[:2])}")
        if not reasons:
            top_kw = [tok for tok, _c in sorted(b_shared, key=lambda kv: -kv[1])[:3]]
            if top_kw:
                reasons.append(f"Similar topic: {', '.join(top_kw)}")

        final_score = round(min(0.99, score), 2)
        adj[i].append((final_score, j, reasons[:3], not same_site))
        adj[j].append((final_score, i, reasons[:3], not same_site))
        if not same_site:
            cross_site_pairs += 1

    # Ensure strictly visible bidirectional links (cross-site prioritized first, then score)
    with_related = 0
    total_links = 0
    for i, a in enumerate(articles):
        hits = adj[i]
        hits.sort(key=lambda x: (1 if x[3] else 0, x[0]), reverse=True)
        picked = hits[:10]
        rel_list = []
        for sc, j, reasons, cross in picked:
            b = articles[j]
            rel_list.append({
                "id": b["id"],
                "source": b["source"],
                "title": b["title"],
                "url": b["url"],
                "date": b["date"],
                "category": b.get("category", "Threat Intel"),
                "role": b.get("role", "news"),
                "wordCount": b.get("wordCount", 0),
                "score": sc,
                "crossSite": cross,
                "reasons": reasons,
            })
        a["relatedArticles"] = rel_list
        if rel_list:
            with_related += 1
            total_links += len(rel_list)

    return {
        "articlesWithRelated": with_related,
        "totalRelatedLinks": total_links,
        "crossSitePairs": cross_site_pairs,
    }
