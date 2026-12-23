#!/usr/bin/env python3
"""P0 documentation inventory scan for docs/audits/2026-12-documentation.

Read-only scan of doc-bearing files, link graph, stale-fact tokens.
Outputs JSON to scripts/docs-inventory-data.json and prints summary.
"""
import json
import os
import re
import subprocess
from collections import defaultdict

ROOT = "/home/z/my-project"
SCOPE_DIRS = ["docs", ".agents", ".specify", "outbox", ".github", "samples"]
DOC_EXT = {".md", ".pdf", ".txt", ".puml"}
ROOT_FILES = ["README.md", "AGENTS.md", "CHANGELOG.md", "LICENSE",
              "package.json", "package-lock.json", "bun.lock", "Makefile"]

EXCLUDE_PARTS = {".git", "node_modules", ".next", "out", "backup"}

LINK_RE = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True,
                          text=True).stdout.strip()


def last_commit(path):
    out = git("log", "-1", "--format=%as|%h|%s", "--", path)
    if "|" in out:
        d, h, s = out.split("|", 2)
        return {"date": d, "sha": h, "subject": s[:90]}
    return {"date": "", "sha": "", "subject": ""}


def collect_files():
    files = []
    for f in ROOT_FILES:
        p = os.path.join(ROOT, f)
        if os.path.isfile(p):
            files.append(f)
    for d in SCOPE_DIRS:
        base = os.path.join(ROOT, d)
        if not os.path.isdir(base):
            continue
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [x for x in dirnames if x not in EXCLUDE_PARTS
                           and not x.startswith(".next")]
            for name in filenames:
                rel = os.path.relpath(os.path.join(dirpath, name), ROOT)
                files.append(rel)
    return sorted(files)


def is_doc(rel):
    ext = os.path.splitext(rel)[1].lower()
    if rel == "LICENSE":
        return True
    if ext in DOC_EXT:
        return True
    if rel.startswith(".github/workflows/") and ext in (".yml", ".yaml"):
        return True
    if rel in ("package.json", "Makefile"):
        return True
    if ext == ".json" and rel.startswith((".agents", ".specify", ".github", "docs")):
        return True
    if ext in (".png", ".svg") and rel.startswith("docs/img"):
        return True
    if ext in (".yaml", ".yml") and rel.startswith("samples"):
        return True
    return False


STALE_PATTERNS = {
    "ver_0.03.0x": r"0\.03\.\d+[a-z]?",
    "MAX_LIFELINES": r"MAX_LIFELINES",
    "lifelines_24": r"(лине[йка][^.]{0,40}\b24\b|\b24\b[^.]{0,40}лине|24\s*lifelines?)",
    "lifelines_50": r"(\b50\b[^.]{0,40}лине|лине[йка][^.]{0,40}\b50\b|50\s*lifelines?)",
    "tests_637": r"\b637\b",
    "tests_638": r"\b638\b",
    "tests_651": r"\b651\b",
    "tests_667": r"\b667\b",
    "e2e_90": r"\b90\s*(E2E|e2e|энд)|E2E[^\d]{0,10}\b90\b",
    "issue_11": r"Issue\s*#?11\b|#11\b",
    "issue_12": r"Issue\s*#?12\b|#12\b",
    "sprint_1222": r"2026-12-22",
    "spec_v0.02": r"spec_v0\.02|spec_v0\.02\.0[13]",
}


def scan():
    files = [f for f in collect_files() if is_doc(f)]
    records = []
    out_links = {}          # rel -> [targets]
    in_links = defaultdict(list)
    broken = []

    for rel in files:
        full = os.path.join(ROOT, rel)
        ext = os.path.splitext(rel)[1].lower()
        try:
            size = os.path.getsize(full)
        except OSError:
            size = 0
        rec = {
            "path": rel,
            "ext": ext or "(none)",
            "size": size,
            "last_commit": last_commit(rel),
        }
        if ext == ".md":
            with open(full, encoding="utf-8", errors="replace") as fh:
                text = fh.read()
            m = re.search(r"^#\s+(.+)$", text, re.M)
            rec["h1"] = m.group(1).strip()[:110] if m else ""
            first = re.search(r"^(?!\s*$)(?!#)(.+)$", text, re.M)
            rec["snippet"] = (first.group(1).strip()[:160]) if first else ""
            links = [l for l in LINK_RE.findall(text)
                     if not l.startswith(("http", "mailto:", "#"))]
            clean = []
            base = os.path.dirname(rel)
            for l in links:
                tgt = l.split("#")[0].strip()
                if not tgt:
                    continue
                p = os.path.normpath(os.path.join(base, tgt))
                clean.append(p)
                if not os.path.exists(os.path.join(ROOT, p)):
                    broken.append({"from": rel, "link": l, "resolved": p})
            out_links[rel] = sorted(set(clean))
            for p in clean:
                in_links[p].append(rel)
            rec["out_n"] = len(set(clean))
            rec["stale"] = {k: len(re.findall(v, text, re.I))
                            for k, v in STALE_PATTERNS.items()}
            rec["stale"] = {k: v for k, v in rec["stale"].items() if v}
        else:
            rec["h1"] = ""
            rec["snippet"] = ""
            rec["out_n"] = 0
            out_links[rel] = []
        records.append(rec)

    for rec in records:
        rec["in_n"] = len(in_links.get(rec["path"], []))

    data = {
        "snapshot": {"sha": git("rev-parse", "--short", "HEAD"),
                     "date": git("log", "-1", "--format=%as"),
                     "branch": "main"},
        "total": len(records),
        "by_ext": dict(defaultdict(int, {
            e: sum(1 for r in records if r["ext"] == e)
            for e in {r["ext"] for r in records}})),
        "broken_links": broken,
        "records": records,
    }
    out = os.path.join(ROOT, "scripts", "docs-inventory-data.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print("snapshot:", data["snapshot"])
    print("total doc files:", len(records))
    print("by_ext:", dict(data["by_ext"]))
    print("broken links:", len(broken))
    for b in broken:
        print("  BROKEN:", b["from"], "->", b["link"])
    print("\n--- by top dir ---")
    cnt = defaultdict(int)
    for r in records:
        top = r["path"].split("/")[0] if "/" in r["path"] else "(root)"
        cnt[top] += 1
    for k, v in sorted(cnt.items()):
        print(f"  {k}: {v}")
    return data


if __name__ == "__main__":
    scan()
