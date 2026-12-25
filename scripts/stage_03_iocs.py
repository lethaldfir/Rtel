#!/usr/bin/env python3
"""
Stage 3: Deterministic IOC Extraction (parallel worker)
Input:  data/pipeline/02_articles.json
Output: data/pipeline/03_iocs.json
Runs independently anytime, in parallel with entity-match and ai-summarize.
"""

from __future__ import annotations

import ipaddress
import re
import sys
import time

from pipeline_common import (
    FILE_EXT_FAKE_TLDS,
    STAGE_FILES,
    has_mixed_hex,
    is_benign_domain,
    now_iso,
    read_json,
    record_stage_status,
    refang,
    root_host,
    write_json_atomic,
)

COMMON_BENIGN_IPS = {"8.8.8.8", "8.8.4.4", "1.1.1.1", "1.0.0.1", "9.9.9.9", "208.67.222.222", "208.67.220.220"}
SUSP_TLDS = r"(?:onion|ru|su|top|xyz|icu|cfd|sbs|cyou|vip|click|link|lol|buzz|rest|pw|tk|ml|ga|cf|gq|info|biz|shop|online|site|store|cloud|club|fun|space|work|live)"


def extract_iocs(text: str, article_url: str) -> dict[str, list[str]]:
    article_host = root_host(article_url)

    defanged_urls: set[str] = set()
    for m in re.finditer(r"hxxps?://[^\s<>\"')\]}`]+", text, flags=re.I):
        defanged_urls.add(refang(m.group(0)).rstrip(".,;:"))

    ref = refang(text)

    urls: list[str] = []
    seen_u: set[str] = set()
    for u in list(defanged_urls) + re.findall(r"https?://[^\s<>\"')\]}`]{6,220}", ref, flags=re.I):
        u_clean = u.rstrip(".,;:!?\"')")
        host = root_host(u_clean)
        if not host:
            continue
        if u_clean.lower().endswith((".jpg", ".jpeg", ".png", ".gif", ".svg", ".webp", ".css", ".js", ".woff", ".woff2", ".ico")):
            continue
        if u not in defanged_urls and is_benign_domain(host, article_host):
            continue
        if u_clean not in seen_u:
            seen_u.add(u_clean)
            urls.append(u_clean)

    domains: list[str] = []
    seen_d: set[str] = set()
    for m in re.finditer(r"\b(?:[a-zA-Z0-9-]+\s*(?:\[\.\]|\(\.\)|\{\.\})\s*)+[a-zA-Z]{2,15}\b", text):
        d = refang(m.group(0)).lower().replace(" ", "").strip(".")
        if d.startswith("www."):
            d = d[4:]
        tld = d.rsplit(".", 1)[-1]
        if tld in FILE_EXT_FAKE_TLDS and tld != "onion":
            continue
        if not is_benign_domain(d, article_host) and d not in seen_d:
            seen_d.add(d)
            domains.append(d)

    for u in urls:
        h = root_host(u)
        if h and not re.match(r"^\d{1,3}(?:\.\d{1,3}){3}$", h):
            if not is_benign_domain(h, article_host) and h not in seen_d:
                seen_d.add(h)
                domains.append(h)

    for m in re.finditer(rf"\b([a-zA-Z0-9](?:[a-zA-Z0-9-]{{0,61}}[a-zA-Z0-9])?\.(?:[a-zA-Z0-9-]+\.)*{SUSP_TLDS})\b", ref):
        d = m.group(1).lower()
        if d.startswith("www."):
            d = d[4:]
        if len(d) < 5 or re.match(r"^\d+\.\d+", d):
            continue
        if not is_benign_domain(d, article_host) and d not in seen_d:
            seen_d.add(d)
            domains.append(d)

    ipv4: list[str] = []
    seen_ip: set[str] = set()
    for m in re.finditer(r"(?<![.\d])((?:\d{1,3}\.){3}\d{1,3})(?![.\d])", ref):
        cand = m.group(1)
        if cand in seen_ip or cand in COMMON_BENIGN_IPS:
            continue
        prefix = ref[max(0, m.start() - 12):m.start()].lower()
        if re.search(r"(?:version|ver\.?|build|release|cve|v)\s*$", prefix):
            continue
        try:
            ip_obj = ipaddress.ip_address(cand)
            if ip_obj.is_global and not ip_obj.is_multicast:
                seen_ip.add(cand)
                ipv4.append(cand)
        except ValueError:
            pass

    sha256 = sorted({h.lower() for h in re.findall(r"(?<![a-fA-F0-9])([a-fA-F0-9]{64})(?![a-fA-F0-9])", ref) if has_mixed_hex(h)})
    s256 = set(sha256)
    sha1 = sorted({h.lower() for h in re.findall(r"(?<![a-fA-F0-9])([a-fA-F0-9]{40})(?![a-fA-F0-9])", ref) if has_mixed_hex(h) and not any(h.lower() in s for s in s256)})
    s1 = set(sha1)
    md5 = sorted({h.lower() for h in re.findall(r"(?<![a-fA-F0-9])([a-fA-F0-9]{32})(?![a-fA-F0-9])", ref) if has_mixed_hex(h) and not any(h.lower() in s for s in s256) and not any(h.lower() in s for s in s1)})

    cves = sorted({c.upper() for c in re.findall(r"\bCVE-\d{4}-\d{4,7}\b", ref, flags=re.I)})
    mitre = sorted({t.upper() for t in re.findall(r"\bT1[0-6]\d{2}(?:\.\d{3})?\b", ref)})

    emails: list[str] = []
    seen_e: set[str] = set()
    for e in re.findall(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10}\b", ref):
        el = e.lower()
        dom = el.split("@", 1)[1]
        if is_benign_domain(dom, article_host):
            continue
        if any(p in el for p in ("noreply", "no-reply", "donotreply", "example.com", "press@", "tips@", "privacy@", "info@bleep")):
            continue
        if el not in seen_e:
            seen_e.add(el)
            emails.append(el)

    crypto: list[str] = []
    for w in re.findall(r"\bbc1[ac-hj-np-z02-9]{25,62}\b", ref):
        if w not in crypto:
            crypto.append(w)
    for w in re.findall(r"\b4[0-9AB][1-9A-HJ-NP-Za-km-z]{93}\b", ref):
        if w not in crypto:
            crypto.append(w)

    return {
        "urls": urls[:40],
        "domains": domains[:40],
        "ipv4": ipv4[:40],
        "sha256": sha256[:30],
        "sha1": sha1[:20],
        "md5": md5[:20],
        "cves": cves[:30],
        "mitre": mitre[:30],
        "emails": emails[:20],
        "crypto": crypto[:15],
    }


def main() -> None:
    t0 = time.time()
    src = read_json(STAGE_FILES["articles"])
    if not src or not src.get("articles"):
        record_stage_status("ioc-extract", False, 0, 0, "Missing input 02_articles.json — run article-scrape first")
        print("[ioc-extract] ERROR: Missing 02_articles.json", file=sys.stderr)
        sys.exit(1)

    results: dict[str, dict] = {}
    total_iocs = 0
    for a in src["articles"]:
        iocs = extract_iocs(f"{a.get('title', '')}\n{a.get('text', '')}", a.get("url", ""))
        cnt = sum(len(v) for v in iocs.values())
        total_iocs += cnt
        results[a["id"]] = {"iocs": iocs, "iocCount": cnt}

    payload = {
        "stage": "ioc-extract",
        "input": "data/pipeline/02_articles.json",
        "generatedAt": now_iso(),
        "totalIocs": total_iocs,
        "count": len(results),
        "byArticle": results,
    }
    write_json_atomic(STAGE_FILES["iocs"], payload)
    dur = int((time.time() - t0) * 1000)
    msg = f"Extracted {total_iocs} IOCs across {len(results)} articles"
    record_stage_status("ioc-extract", True, total_iocs, dur, msg)
    print(f"[ioc-extract] {msg} ({dur}ms) -> {STAGE_FILES['iocs'].name}")


if __name__ == "__main__":
    main()
