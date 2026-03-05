"""
Search briefs by keyword and/or tag.

Usage:
    python scripts/search.py "GPT-5"
    python scripts/search.py "agent" --tag 工具
    python scripts/search.py --tag 安全
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent


def parse_frontmatter(text):
    if not text.startswith("---"):
        return {}, text
    try:
        end = text.index("---", 3)
    except ValueError:
        return {}, text
    fm_text = text[3:end].strip()
    body = text[end + 3:].strip()
    meta = {}
    for line in fm_text.splitlines():
        if ":" not in line:
            continue
        key, _, val = line.partition(":")
        key = key.strip()
        val = val.strip()
        if val.startswith("[") and val.endswith("]"):
            inner = val[1:-1]
            meta[key] = [v.strip().strip("\"'") for v in inner.split(",") if v.strip()]
        else:
            meta[key] = val.strip("\"'")
    return meta, body


def main():
    args = sys.argv[1:]

    keyword = None
    tag_filter = None

    i = 0
    while i < len(args):
        if args[i] == "--tag" and i + 1 < len(args):
            tag_filter = args[i + 1].lower()
            i += 2
        else:
            keyword = args[i].lower()
            i += 1

    if not keyword and not tag_filter:
        print("Usage: python scripts/search.py [keyword] [--tag tagname]")
        sys.exit(1)

    brief_files = sorted(ROOT.glob("briefs/**/*.md"))
    results = []

    for path in brief_files:
        text = path.read_text(encoding="utf-8")
        meta, body = parse_frontmatter(text)
        tags = [t.lower() for t in meta.get("tags", [])]

        if tag_filter and tag_filter not in tags:
            continue

        if keyword and keyword not in text.lower():
            continue

        results.append((path, meta, body))

    if not results:
        print("No results found.")
        return

    print(f"\n{len(results)} result(s):\n")
    for path, meta, body in results:
        rel = path.relative_to(ROOT)
        print(f"  [{meta.get('date', '?')}] {meta.get('title', '(no title)')}")
        print(f"   File : {rel}")
        print(f"   Tags : {', '.join(meta.get('tags', []))}")

        # Show matching lines from body if keyword given
        if keyword:
            matches = [ln.strip() for ln in body.splitlines() if keyword in ln.lower() and ln.strip()]
            for m in matches[:3]:
                print(f"   > {m}")

        print()


if __name__ == "__main__":
    main()
