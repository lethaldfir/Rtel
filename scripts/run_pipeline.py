#!/usr/bin/env python3
"""
Parallel Orchestrator for the LethalDFIR Daily Threat-Intel Pipeline.

DAG Execution Order:
  Wave 1: rss-fetch        (13 feeds fetched in parallel)
  Wave 2: article-scrape   (articles scraped in parallel)
  Wave 3: ioc-extract  ||  entity-match  ||  ai-summarize   (TRUE PARALLEL FAN-OUT)
  Wave 4: merge-publish    (combines all stage outputs -> public/assets/threat-blogs.json)

Usage:
  python3 scripts/run_pipeline.py                # Full daily parallel run
  python3 scripts/run_pipeline.py --wave3        # Re-run analysis fan-out + merge only
  python3 scripts/run_pipeline.py --stage ioc-extract   # Run a single stage independently
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
TSX_LOCAL = ROOT / "node_modules" / ".bin" / "tsx"


def stage_cmd(stage: str) -> list[str]:
    if stage == "rss-fetch":
        return [sys.executable, str(SCRIPTS / "stage_01_rss.py")]
    if stage == "article-scrape":
        return [sys.executable, str(SCRIPTS / "stage_02_scrape.py")]
    if stage == "ioc-extract":
        return [sys.executable, str(SCRIPTS / "stage_03_iocs.py")]
    if stage == "entity-match":
        return [sys.executable, str(SCRIPTS / "stage_04_entities.py")]
    if stage == "ai-summarize":
        runner = str(TSX_LOCAL) if TSX_LOCAL.exists() else (shutil.which("tsx") or "npx")
        base = [runner, "tsx"] if runner.endswith("npx") else [runner]
        return [*base, str(SCRIPTS / "stage_05_summarize.ts")]
    if stage == "merge-publish":
        return [sys.executable, str(SCRIPTS / "stage_06_merge.py")]
    raise ValueError(f"Unknown stage: {stage}")


def run_parallel(stages: list[str]) -> dict[str, int]:
    t0 = time.time()
    print(f"=== Running parallel wave: {', '.join(stages)} ===")
    procs: list[tuple[str, subprocess.Popen]] = []
    for st in stages:
        cmd = stage_cmd(st)
        p = subprocess.Popen(cmd, cwd=str(ROOT), env=os.environ.copy())
        procs.append((st, p))

    results: dict[str, int] = {}
    for st, p in procs:
        results[st] = p.wait()
    dur = int((time.time() - t0) * 1000)
    print(f"=== Wave complete in {dur}ms: {results} ===")
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description="LethalDFIR Modular Parallel Threat-Intel Pipeline")
    parser.add_argument(
        "--stage",
        choices=["rss-fetch", "article-scrape", "ioc-extract", "entity-match", "ai-summarize", "merge-publish"],
        help="Run a single independent stage only",
    )
    parser.add_argument("--wave3", action="store_true", help="Run parallel analysis wave (IOCs + Entities + AI) and merge")
    parser.add_argument("--skip-ai", action="store_true", help="Skip AI summarization (100% free Python-only run)")
    args = parser.parse_args()

    if args.stage:
        rc = run_parallel([args.stage])[args.stage]
        sys.exit(rc)

    t_all = time.time()
    if not args.wave3:
        r1 = run_parallel(["rss-fetch"])
        if r1["rss-fetch"] != 0:
            sys.exit(r1["rss-fetch"])
        r2 = run_parallel(["article-scrape"])
        if r2["article-scrape"] != 0:
            sys.exit(r2["article-scrape"])

    wave3 = ["ioc-extract", "entity-match"]
    if not args.skip_ai and os.environ.get("GEMINI_API_KEY"):
        wave3.append("ai-summarize")
    run_parallel(wave3)

    r4 = run_parallel(["merge-publish"])
    print(f"Pipeline finished in {int((time.time() - t_all) * 1000)}ms")
    sys.exit(r4["merge-publish"])


if __name__ == "__main__":
    main()
