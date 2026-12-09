#!/usr/bin/env node
/**
 * 把绝区零工具箱的运行时引导脚本注入到镜像里的每个 HTML 页面。
 * 幂等：已注入的页面会跳过。
 * 说明：__q/*.html 是 Next.js 的 RSC 数据（不是 HTML），不注入。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../site/', import.meta.url));
const TAG = '<script src="/zzz/boot.js"></script>';
const MARK = 'data-zzz-boot-src';

async function walk(dir, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === '_next' || e.name === 'images' || e.name === '__q' || e.name === 'zzz') continue;
      await walk(p, out);
    } else if (e.name.endsWith('.html')) {
      out.push(p);
    }
  }
  return out;
}

const files = await walk(ROOT);
let injected = 0;
let skipped = 0;
for (const f of files) {
  const src = await fs.readFile(f, 'utf8');
  if (!src.startsWith('<!DOCTYPE html') && !src.startsWith('<!doctype html')) { skipped++; continue; }
  if (src.includes(MARK)) { skipped++; continue; }
  const i = src.indexOf('<head>');
  if (i < 0) { skipped++; continue; }
  const out = src.slice(0, i + 6) + '<script ' + MARK + ' src="/zzz/boot.js"></script>' + src.slice(i + 6);
  await fs.writeFile(f, out);
  injected++;
}
console.log(JSON.stringify({ pages: files.length, injected, skipped }));
