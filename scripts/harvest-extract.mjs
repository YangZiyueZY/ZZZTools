#!/usr/bin/env node
// 从本地镜像的 JS/HTML/RSC 中抽取资源文件名、目录字面量与完整路径
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = '/home/kingdove/米哈游工具/zzztool';
const SITE = path.join(ROOT, 'site');
const OUT = path.join(ROOT, 'work/harvest');

const EXT = '(?:webp|png|jpe?g|gif|svg|avif|mp3|ogg|wav|m4a|mp4|webm|woff2?|ttf|otf|json|ico|txt|xml|css|js)';

async function walk(dir, acc = []) {
  let ents;
  try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules') continue;
      await walk(p, acc);
    } else acc.push(p);
  }
  return acc;
}

const files = await walk(SITE);
const textFiles = files.filter(f => /\.(js|mjs|html|json|css|txt|map)$/i.test(f) || /__q/.test(f));
console.log('scanned text files:', textFiles.length);

const dirSet = new Map();     // dir -> count
const fileSet = new Map();    // filename -> count
const fullPaths = new Map();  // /a/b/c.webp -> count
const urlLiterals = new Map();// https://zenless.tools/... 
const extNames = new Map();   // basename-without-slash e.g. IconEmoji10001.webp
const rawNameTokens = new Map(); // 像 banner_v2_zh 这种无扩展名片段

const add = (m, k) => m.set(k, (m.get(k) || 0) + 1);

for (const f of textFiles) {
  let buf;
  try { buf = await fs.readFile(f); } catch { continue; }
  const s = buf.toString('utf8');

  // 1) 以 / 开头的引号内绝对路径（可能带扩展名或不带）
  for (const m of s.matchAll(/["'`](\/(?!\/)[A-Za-z0-9_@%+.~\-][A-Za-z0-9_@%+.~\/\-]*)["'`]/g)) {
    const p = m[1];
    if (new RegExp('\\.' + EXT + '$', 'i').test(p)) add(fullPaths, p);
    else if (/^\/images\//.test(p) || /^\/audio\//.test(p) || /^\/sounds\//.test(p)) add(dirSet, p.replace(/\/+$/, ''));
  }

  // 2) 模板字符串 / 拼接："/images/xxx/" + name
  for (const m of s.matchAll(/["'`](\/images\/[A-Za-z0-9_\-/]*)["'`]\s*\+/g)) add(dirSet, m[1].replace(/\/+$/, ''));
  for (const m of s.matchAll(/\`(\/images\/[^\`$]*)\$\{/g)) add(dirSet, m[1].replace(/\/+$/, ''));

  // 3) 裸文件名（带资源扩展名）
  for (const m of s.matchAll(new RegExp('[A-Za-z0-9_@.+-]{2,80}\\.' + EXT, 'gi'))) {
    const name = m[0].replace(/^[.]+/, '');
    if (!/^[A-Za-z0-9_]/.test(name)) continue;
    if (/^(https?|data|blob)/i.test(name)) continue;
    add(extNames, name);
    add(fileSet, name);
  }

  // 4) 任何含 / 并以扩展名结尾的完整路径（含相对）
  for (const m of s.matchAll(new RegExp('[A-Za-z0-9_@%+.~\\/-]*\\/?[A-Za-z0-9_@%+.~-]+\\.' + EXT + '\\b', 'gi'))) {
    const p = m[0];
    if (p.includes('node_modules')) continue;
    if (p.startsWith('/')) add(fullPaths, p);
  }

  // 5) 绝对 URL 字面量
  for (const m of s.matchAll(/https?:\/\/[A-Za-z0-9.\-]+\/[A-Za-z0-9_@%+.~\/\-]+/g)) {
    add(urlLiterals, m[0]);
  }

  // 6) 形如 /_next/static/chunks/xxx.js
  for (const m of s.matchAll(/["'`](\/_next\/[A-Za-z0-9_\-./]+)["'`]/g)) add(fullPaths, m[1]);
}

await fs.mkdir(OUT, { recursive: true });
const dump = {
  generatedAt: new Date().toISOString(),
  scannedFiles: textFiles.length,
  dirs: [...dirSet.entries()].sort((a, b) => b[1] - a[1]).map(([dir, n]) => ({ dir, n })),
  fullPaths: [...fullPaths.keys()].sort(),
  filenames: [...extNames.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })),
  urls: [...urlLiterals.keys()].sort(),
};
await fs.writeFile(path.join(OUT, 'extract-raw.json'), JSON.stringify(dump, null, 1));

console.log('dirs:', dump.dirs.length, 'fullPaths:', dump.fullPaths.length, 'filenames:', dump.filenames.length, 'urls:', dump.urls.length);
