#!/usr/bin/env node
// 下载候选资源：并发 8，重试 3 次，404 缓存；校验 content-type；落盘保持 URL 路径
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = '/home/kingdove/米哈游工具/zzztool';
const SITE = path.join(ROOT, 'site');
const OUT = path.join(ROOT, 'work/harvest');
const ORIGIN = 'https://zenless.tools';
const CONC = Number(process.env.CONC || 8);
const LIMIT = Number(process.env.LIMIT || 0);

const EXPECT = {
  '.webp': ['image/webp'], '.png': ['image/png'], '.jpg': ['image/jpeg'], '.jpeg': ['image/jpeg'],
  '.gif': ['image/gif'], '.svg': ['image/svg+xml'], '.avif': ['image/avif'],
  '.mp3': ['audio/mpeg', 'audio/mp3', 'application/octet-stream'], '.ogg': ['audio/ogg'], '.wav': ['audio/wav'],
  '.woff2': ['font/woff2', 'application/octet-stream'], '.woff': ['font/woff', 'application/octet-stream'],
  '.js': ['text/javascript', 'application/javascript', 'text/plain'],
  '.css': ['text/css'], '.json': ['application/json', 'text/plain'],
  '.txt': ['text/plain'], '.xml': ['application/xml', 'text/xml', 'application/rss+xml'],
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function freeMB() {
  const { statfs } = await import('node:fs/promises');
  try { const s = await statfs(ROOT); return (s.bavail * s.bsize) / 1048576; } catch { return 99999; }
}

async function fetchOne(item, attempt = 1) {
  const url = ORIGIN + item.url;
  const clean = item.url.split('?')[0].split('#')[0];
  const rel = decodeURIComponent(clean).replace(/^\/+/, '');
  const local = path.join(SITE, rel);
  try {
    const st = await fs.stat(local);
    if (st.isFile() && st.size > 0) return { ...item, status: 'existing', bytes: st.size, file: rel };
  } catch {}

  const ac = new AbortController();
  const to = setTimeout(() => ac.abort(), 45000);
  try {
    const res = await fetch(url, { signal: ac.signal, headers: { 'accept': '*/*', 'accept-language': 'zh-CN,zh;q=0.9' } });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (res.status === 404 || res.status === 410) { clearTimeout(to); return { ...item, status: 404 }; }
    if (!res.ok) {
      clearTimeout(to);
      if (attempt < 3) { await sleep(400 * attempt); return fetchOne(item, attempt + 1); }
      return { ...item, status: res.status, note: 'http' + res.status };
    }
    const buf = Buffer.from(await res.arrayBuffer());
    clearTimeout(to);
    const ext = path.extname(clean).toLowerCase();
    const allow = EXPECT[ext];
    if (ext === '.webp' || ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.gif' || ext === '.svg' || ext === '.woff2' || ext === '.woff' || ext === '.mp3') {
      if (allow && !allow.some(a => ct.startsWith(a.split(';')[0]))) {
        return { ...item, status: 'bad-ctype', ctype: ct, bytes: buf.length };
      }
    }
    if (buf.length === 0) return { ...item, status: 'empty' };
    await fs.mkdir(path.dirname(local), { recursive: true });
    await fs.writeFile(local, buf);
    return { ...item, status: 'ok', bytes: buf.length, ctype: ct, file: rel };
  } catch (e) {
    clearTimeout(to);
    if (attempt < 3) { await sleep(500 * attempt); return fetchOne(item, attempt + 1); }
    return { ...item, status: 'error', note: String(e && e.message || e).slice(0, 120) };
  }
}

const all = JSON.parse(await fs.readFile(path.join(OUT, 'candidates.json'), 'utf8'));
const queue = LIMIT ? all.slice(0, LIMIT) : all;
const results = [];
let idx = 0, done = 0, diskStop = false;

async function worker() {
  while (true) {
    if (diskStop) return;
    const i = idx++;
    if (i >= queue.length) return;
    if (done % 100 === 0) {
      const mb = await freeMB();
      if (mb < 500) { diskStop = true; console.error('LOW DISK, stopping:', mb.toFixed(0), 'MB'); return; }
    }
    const r = await fetchOne(queue[i]);
    results.push(r);
    done++;
    if (done % 50 === 0) {
      const ok = results.filter(x => x.status === 'ok').length;
      const ex = results.filter(x => x.status === 'existing').length;
      const nf = results.filter(x => x.status === 404).length;
      console.log('progress', done + '/' + queue.length, 'ok=' + ok, 'existing=' + ex, '404=' + nf);
    }
  }
}

const t0 = Date.now();
await Promise.all(Array.from({ length: CONC }, () => worker()));
const secs = ((Date.now() - t0) / 1000).toFixed(1);

await fs.writeFile(path.join(OUT, 'results.json'), JSON.stringify(results, null, 0));
const ok = results.filter(r => r.status === 'ok');
const existing = results.filter(r => r.status === 'existing');
const nf = results.filter(r => r.status === 404);
const bad = results.filter(r => !['ok', 'existing', '404'].includes(r.status));
const totalBytes = ok.reduce((a, b) => a + b.bytes, 0);
console.log(JSON.stringify({ tested: results.length, ok: ok.length, existing: existing.length, notFound: nf.length, other: bad.length, newBytesMB: +(totalBytes / 1048576).toFixed(2), seconds: +secs, diskStop }, null, 1));
