"""
打印最近 7 天的 brief 摘要。

Usage:
    python scripts/weekly.py
    python scripts/weekly.py --days 14    # 扩展到 14 天
"""

import sys
from datetime import date, timedelta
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


def extract_section(body, heading):
    """Return the text under a given ## heading."""
    lines = body.splitlines()
    capture = False
    result = []
    for line in lines:
        if line.strip().lower() == f"## {heading.lower()}":
            capture = True
            continue
        if capture:
            if line.startswith("## "):
                break
            if line.strip():
                result.append(line.strip())
    return " ".join(result)


def main():
    days = 7
    if "--days" in sys.argv:
        idx = sys.argv.index("--days")
        days = int(sys.argv[idx + 1])

    cutoff = date.today() - timedelta(days=days - 1)
    brief_files = sorted(ROOT.glob("briefs/**/*.md"))

    window = []
    for path in brief_files:
        text = path.read_text(encoding="utf-8")
        meta, body = parse_frontmatter(text)
        raw_date = meta.get("date", "")
        try:
            brief_date = date.fromisoformat(raw_date)
        except ValueError:
            continue
        if brief_date >= cutoff:
            window.append((brief_date, meta, body, path))

    window.sort(key=lambda x: x[0])

    print(f"\n=== 每周摘要（{cutoff} → {date.today()}）===")
    print(f"    共 {len(window)} 条 brief\n")

    if not window:
        print("该时间段内没有 brief。")
        return

    for brief_date, meta, body, path in window:
        title  = meta.get("title", "(无标题)")
        tags   = ", ".join(meta.get("tags", []))
        source = meta.get("source", "")
        tldr   = extract_section(body, "TL;DR") or meta.get("tldr", "—")
        action = extract_section(body, "可行动项")

        print(f"  {brief_date}  {title}")
        if source:
            print(f"  来源   : {source}")
        if tags:
            print(f"  标签   : {tags}")
        print(f"  TL;DR  : {tldr}")
        if action:
            print(f"  可行动 : {action[:80]}")
        print()

    # Tag frequency
    tag_count = {}
    for _, meta, _, _ in window:
        for t in meta.get("tags", []):
            tag_count[t] = tag_count.get(t, 0) + 1

    if tag_count:
        top = sorted(tag_count.items(), key=lambda x: x[1], reverse=True)[:5]
        print("  本周高频标签：" + "  ".join(f"{t}×{n}" for t, n in top))
        print()


if __name__ == "__main__":
    main()
