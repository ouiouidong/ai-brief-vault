#!/usr/bin/env node
/**
 * 打印最近 7 天的 brief 摘要。
 *
 * Usage:
 *   node scripts/weekly.js
 *   node scripts/weekly.js --days 14
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function parseFrontmatter(text, filePath) {
  if (!text.startsWith('---')) return [{}, text];
  const end = text.indexOf('---', 3);
  if (end === -1) return [{}, text];
  const fmText = text.slice(3, end).trim();
  const body = text.slice(end + 3).trim();
  const meta = {};
  for (const line of fmText.split('\n')) {
    if (!line.includes(':')) continue;
    const colonIdx = line.indexOf(':');
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1);
      meta[key] = inner
        ? inner.split(',').map(v => v.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
        : [];
    } else {
      meta[key] = val.replace(/^["']|["']$/g, '');
    }
  }
  if (meta.tags !== undefined && !Array.isArray(meta.tags)) {
    const label = filePath ? path.basename(filePath) : 'unknown';
    console.warn(`  ⚠️  [schema] ${label}: tags 应为数组，实际为字符串，已自动转换`);
    meta.tags = String(meta.tags).split(',').map(t => t.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  }
  if (!('tags' in meta)) meta.tags = [];
  return [meta, body];
}

function extractSection(body, heading) {
  const lines = body.split('\n');
  let capture = false;
  const result = [];
  for (const line of lines) {
    if (line.trim().toLowerCase() === `## ${heading.toLowerCase()}`) {
      capture = true;
      continue;
    }
    if (capture) {
      if (line.startsWith('## ') || line.startsWith('---')) break;
      if (line.trim()) result.push(line.trim());
    }
  }
  return result.join(' ');
}

function globMd(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...globMd(full));
    else if (entry.name.endsWith('.md')) results.push(full);
  }
  return results.sort();
}

function isoToday() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(isoDate, n) {
  const d = new Date(isoDate);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function main() {
  let days = 7;
  const daysIdx = process.argv.indexOf('--days');
  if (daysIdx !== -1 && process.argv[daysIdx + 1]) {
    days = parseInt(process.argv[daysIdx + 1], 10);
  }

  const today = isoToday();
  const cutoff = addDays(today, -(days - 1));

  const files = globMd(path.join(ROOT, 'briefs'));
  const window = [];

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf-8');
    const [meta, body] = parseFrontmatter(text, file);
    const briefDate = meta.date || '';
    if (!briefDate.match(/^\d{4}-\d{2}-\d{2}$/)) continue;
    if (briefDate >= cutoff && briefDate <= today) {
      window.push({ briefDate, meta, body, file });
    }
  }

  window.sort((a, b) => a.briefDate.localeCompare(b.briefDate));

  console.log(`\n=== 每周摘要（${cutoff} → ${today}）===`);
  console.log(`    共 ${window.length} 条 brief\n`);

  if (window.length === 0) {
    console.log('该时间段内没有 brief。');
    return;
  }

  for (const { briefDate, meta, body } of window) {
    const title  = meta.title  || '(无标题)';
    const source = meta.source || '';
    const tags   = (meta.tags || []).join(', ');
    const tldr   = extractSection(body, 'TL;DR') || meta.tldr || '—';
    const action = extractSection(body, '可行动项');

    console.log(`  ${briefDate}  ${title}`);
    if (source) console.log(`  来源   : ${source}`);
    if (tags)   console.log(`  标签   : ${tags}`);
    console.log(`  TL;DR  : ${tldr}`);
    if (action) console.log(`  可行动 : ${action.slice(0, 80)}`);
    console.log();
  }

  // Tag frequency
  const tagCount = {};
  for (const { meta } of window) {
    for (const t of (meta.tags || [])) {
      tagCount[t] = (tagCount[t] || 0) + 1;
    }
  }
  const top = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (top.length) {
    console.log('  本周高频标签：' + top.map(([t, n]) => `${t}×${n}`).join('  '));
    console.log();
  }
}

main();
