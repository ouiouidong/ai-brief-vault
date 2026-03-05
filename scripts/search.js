#!/usr/bin/env node
/**
 * Search briefs by keyword and/or tag.
 *
 * Usage:
 *   node scripts/search.js "GPT-5"
 *   node scripts/search.js "agent" --tag 工具
 *   node scripts/search.js --tag 安全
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
  // Schema: tags must be an array
  if (meta.tags !== undefined && !Array.isArray(meta.tags)) {
    const label = filePath ? path.basename(filePath) : 'unknown';
    console.warn(`  ⚠️  [schema] ${label}: tags 应为数组，实际为字符串 "${meta.tags}"，已自动转换`);
    meta.tags = String(meta.tags).split(',').map(t => t.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  }
  if (!('tags' in meta)) meta.tags = [];
  return [meta, body];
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

function main() {
  const args = process.argv.slice(2);
  let keyword = null;
  let tagFilter = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--tag' && args[i + 1]) {
      tagFilter = args[++i].toLowerCase();
    } else {
      keyword = args[i].toLowerCase();
    }
  }

  if (!keyword && !tagFilter) {
    console.log('Usage: node scripts/search.js [keyword] [--tag tagname]');
    process.exit(1);
  }

  const files = globMd(path.join(ROOT, 'briefs'));
  const results = [];

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf-8');
    const [meta, body] = parseFrontmatter(text, file);
    const tags = (meta.tags || []).map(t => t.toLowerCase());

    if (tagFilter && !tags.includes(tagFilter)) continue;
    if (keyword && !text.toLowerCase().includes(keyword)) continue;

    results.push({ file, meta, body });
  }

  if (results.length === 0) {
    console.log('No results found.');
    return;
  }

  console.log(`\n${results.length} result(s):\n`);
  for (const { file, meta, body } of results) {
    const rel = path.relative(ROOT, file);
    console.log(`  [${meta.date || '?'}] ${meta.title || '(no title)'}`);
    console.log(`   File : ${rel}`);
    console.log(`   Tags : ${(meta.tags || []).join(', ')}`);
    if (keyword) {
      const matches = body.split('\n')
        .map(l => l.trim())
        .filter(l => l && l.toLowerCase().includes(keyword))
        .slice(0, 3);
      for (const m of matches) console.log(`   > ${m}`);
    }
    console.log();
  }
}

main();
