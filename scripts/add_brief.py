"""
Add a new AI brief for today.

Usage:
    python scripts/add_brief.py
    python scripts/add_brief.py --date 2026-03-01   # backfill a specific date
"""

import json
import re
import sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).parent.parent


def prompt(label, default=""):
    suffix = f" [{default}]" if default else ""
    val = input(f"{label}{suffix}: ").strip()
    return val or default


def prompt_lines(label):
    print(f"{label}（每行一条，空行结束）:")
    lines = []
    while True:
        line = input("  - ").strip()
        if not line:
            break
        lines.append(line)
    return lines


def load_index():
    index_path = ROOT / "index.json"
    if index_path.exists() and index_path.stat().st_size > 0:
        return json.loads(index_path.read_text(encoding="utf-8"))
    return []


def save_index(entries):
    index_path = ROOT / "index.json"
    index_path.write_text(
        json.dumps(sorted(entries, key=lambda e: e["date"], reverse=True), indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def main():
    target_date = date.today()
    if "--date" in sys.argv:
        idx = sys.argv.index("--date")
        target_date = date.fromisoformat(sys.argv[idx + 1])

    date_str = target_date.isoformat()
    year_str = str(target_date.year)
    out_dir = ROOT / "briefs" / year_str
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / f"{date_str}.md"

    append_mode = False
    if out_file.exists():
        print(f"\n⚠️  {date_str} 的 brief 已存在。")
        print("  [o] 覆盖（重新写入全文）")
        print("  [a] 追加（保留原内容，末尾加补充块）")
        print("  [n] 取消（默认）")
        choice = input("请选择 [o/a/n]: ").strip().lower()
        if choice == "o":
            pass  # overwrite
        elif choice == "a":
            append_mode = True
        else:
            print("已取消。")
            sys.exit(0)

    mode_label = "追加到" if append_mode else "新建"
    print(f"\n=== {mode_label} Brief：{date_str} ===\n")
    if not append_mode:
        title    = prompt("标题（<=20字）")
        tags_raw = prompt("标签（逗号分隔，如 模型,安全,工具）")
        tags     = [t.strip() for t in tags_raw.split(",") if t.strip()]
        source   = prompt("来源（名称或 URL）", default="GPT简报")
        timezone = prompt("时区", default="+08:00")
    else:
        title = tags = tags_raw = source = timezone = None

    tldr = prompt("TL;DR（1–2句）")
    sentences = [s for s in re.split(r'[。！？.!?]', tldr) if s.strip()]
    if len(sentences) > 2:
        print(f"  ⚠️  TL;DR 超过 2 句（检测到 {len(sentences)} 句），建议精简后继续。已截断为前 2 句。")
        tldr = "。".join(sentences[:2]) + "。"
    points   = prompt_lines("今日推送要点")
    why      = prompt("为什么重要（1–3句）")
    actions  = prompt_lines("可行动项")
    links    = prompt_lines("Links（标题 + URL）")
    plans    = prompt_lines("我准备怎么用")

    points_md   = "\n".join(f"- {p}" for p in points)   if points  else "- "
    actions_md  = "\n".join(f"- {a}" for a in actions)  if actions else "- "
    links_md    = "\n".join(f"- {l}" for l in links)    if links   else "- "
    plans_md    = "\n".join(f"- {p}" for p in plans)    if plans   else "- "

    if append_mode:
        timestamp = datetime.now().strftime("%H:%M")
        addition = f"""

---

> 追加 {timestamp}

## TL;DR
{tldr}

## 今日推送要点
{points_md}

## 为什么重要
{why}

## 可行动项
{actions_md}

## Links
{links_md}

## 我准备怎么用
{plans_md}
"""
        existing = out_file.read_text(encoding="utf-8")
        out_file.write_text(existing.rstrip() + addition, encoding="utf-8")
    else:
        tags_yaml = '["' + '", "'.join(tags) + '"]' if tags else "[]"
        content = f"""---
date: {date_str}
title: "{title}"
tags: {tags_yaml}
source: "{source}"
timezone: "{timezone}"
---

## TL;DR
{tldr}

## 今日推送要点
{points_md}

## 为什么重要
{why}

## 可行动项
{actions_md}

## Links
{links_md}

---

## 我准备怎么用
{plans_md}
"""
        out_file.write_text(content, encoding="utf-8")

    print(f"\n已保存：{out_file.relative_to(ROOT)}")

    if not append_mode:
        entries = load_index()
        rel_path = out_file.relative_to(ROOT).as_posix()
        entries = [e for e in entries if e.get("file") != rel_path]
        entries.append({
            "date": date_str,
            "title": title,
            "tags": tags,
            "source": source,
            "tldr": tldr,
            "file": rel_path,
        })
        save_index(entries)
        print("index.json 已更新。")
    else:
        print("（追加模式：index.json 保持不变）")


if __name__ == "__main__":
    main()
