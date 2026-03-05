#!/usr/bin/env node
/**
 * Add a new AI brief for today.
 *
 * Usage:
 *   node scripts/add_brief.js
 *   node scripts/add_brief.js --date 2026-03-01
 */

const fs   = require('fs');
const path = require('path');
const rl   = require('readline');

const ROOT = path.resolve(__dirname, '..');

const io = rl.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise(resolve => io.question(q, resolve));

async function prompt(label, def = '') {
  const suffix = def ? ` [${def}]` : '';
  const ans = (await ask(`${label}${suffix}: `)).trim();
  return ans || def;
}

async function promptLines(label) {
  console.log(`${label}（每行一条，空行结束）:`);
  const lines = [];
  while (true) {
    const line = (await ask('  - ')).trim();
    if (!line) break;
    lines.push(line);
  }
  return lines;
}

function loadIndex() {
  const p = path.join(ROOT, 'index.json');
  if (fs.existsSync(p)) {
    const raw = fs.readFileSync(p, 'utf-8').trim();
    if (raw) return JSON.parse(raw);
  }
  return [];
}

function saveIndex(entries) {
  entries.sort((a, b) => b.date.localeCompare(a.date));
  fs.writeFileSync(
    path.join(ROOT, 'index.json'),
    JSON.stringify(entries, null, 2),
    'utf-8'
  );
}

function countSentences(text) {
  return text.split(/[。！？.!?]/).filter(s => s.trim()).length;
}

async function main() {
  let targetDate = new Date().toISOString().slice(0, 10);
  const dateIdx = process.argv.indexOf('--date');
  if (dateIdx !== -1 && process.argv[dateIdx + 1]) {
    targetDate = process.argv[dateIdx + 1];
  }

  const year    = targetDate.slice(0, 4);
  const outDir  = path.join(ROOT, 'briefs', year);
  const outFile = path.join(outDir, `${targetDate}.md`);

  fs.mkdirSync(outDir, { recursive: true });

  let appendMode = false;
  if (fs.existsSync(outFile)) {
    console.log(`\n⚠️  ${targetDate} 的 brief 已存在。`);
    console.log('  [o] 覆盖（重新写入全文）');
    console.log('  [a] 追加（保留原内容，末尾加补充块）');
    console.log('  [n] 取消（默认）');
    const choice = (await ask('请选择 [o/a/n]: ')).trim().toLowerCase();
    if (choice === 'a') {
      appendMode = true;
    } else if (choice !== 'o') {
      console.log('已取消。');
      io.close();
      return;
    }
  }

  const modeLabel = appendMode ? '追加到' : '新建';
  console.log(`\n=== ${modeLabel} Brief：${targetDate} ===\n`);

  let title, tags, source, timezone;
  if (!appendMode) {
    title    = await prompt('标题（<=20字）');
    const tagsRaw = await prompt('标签（逗号分隔，如 模型,安全,工具）');
    tags     = tagsRaw.split(',').map(t => t.trim()).filter(Boolean);
    source   = await prompt('来源（名称或 URL）', 'GPT简报');
    timezone = await prompt('时区', '+08:00');
  }

  let tldr = await prompt('TL;DR（1–2句）');
  const sentCount = countSentences(tldr);
  if (sentCount > 2) {
    console.log(`  ⚠️  TL;DR 超过 2 句（检测到 ${sentCount} 句），已截断为前 2 句。`);
    const parts = tldr.split(/(?<=[。！？.!?])/);
    tldr = parts.slice(0, 2).join('').trim();
  }

  const points  = await promptLines('今日推送要点');
  const why     = await prompt('为什么重要（1–3句）');
  const actions = await promptLines('可行动项');
  const links   = await promptLines('Links（标题 + URL）');
  const plans   = await promptLines('我准备怎么用');

  const pointsMd  = points.length  ? points.map(p  => `- ${p}`).join('\n')  : '- ';
  const actionsMd = actions.length ? actions.map(a => `- ${a}`).join('\n') : '- ';
  const linksMd   = links.length   ? links.map(l   => `- ${l}`).join('\n')   : '- ';
  const plansMd   = plans.length   ? plans.map(p   => `- ${p}`).join('\n')   : '- ';

  if (appendMode) {
    const now = new Date();
    const ts  = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    const addition = `\n\n---\n\n> 追加 ${ts}\n\n## TL;DR\n${tldr}\n\n## 今日推送要点\n${pointsMd}\n\n## 为什么重要\n${why}\n\n## 可行动项\n${actionsMd}\n\n## Links\n${linksMd}\n\n## 我准备怎么用\n${plansMd}\n`;
    const existing = fs.readFileSync(outFile, 'utf-8');
    fs.writeFileSync(outFile, existing.trimEnd() + addition, 'utf-8');
  } else {
    const tagsYaml = tags.length ? `["${tags.join('", "')}"]` : '[]';
    const content = `---\ndate: ${targetDate}\ntitle: "${title}"\ntags: ${tagsYaml}\nsource: "${source}"\ntimezone: "${timezone}"\n---\n\n## TL;DR\n${tldr}\n\n## 今日推送要点\n${pointsMd}\n\n## 为什么重要\n${why}\n\n## 可行动项\n${actionsMd}\n\n## Links\n${linksMd}\n\n---\n\n## 我准备怎么用\n${plansMd}\n`;
    fs.writeFileSync(outFile, content, 'utf-8');

    const rel = path.relative(ROOT, outFile).replace(/\\/g, '/');
    let entries = loadIndex();
    entries = entries.filter(e => e.file !== rel);
    entries.push({ date: targetDate, title, tags, source, tldr, file: rel });
    saveIndex(entries);
    console.log('\nindex.json 已更新。');
  }

  const rel = path.relative(ROOT, outFile);
  console.log(`\n已保存：${rel}`);
  io.close();
}

main().catch(err => { console.error(err); io.close(); process.exit(1); });
