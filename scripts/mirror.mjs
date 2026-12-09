
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = '/home/kingdove/米哈游工具/zzztool';
const SITE = path.join(ROOT, 'site');
const ORIGIN = 'https://zenless.tools';
const HOSTS = new Set(['zenless.tools', 'www.zenless.tools']);
const routes = process.argv.slice(2).filter(a => a.startsWith('/'));
if (!routes.length) { console.error('usage: node scripts/mirror.mjs /zh/foo [...]'); process.exit(1); }

const manifestFile = path.join(SITE, '__mirror_manifest.json');
let manifest = {};
try { manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8')); } catch {}

const sha = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

function localPathFor(u) {
  const url = new URL(u);
  const p = decodeURIComponent(url.pathname);
  const hasExt = /\/[^/]*\.[a-zA-Z0-9]{1,8}$/.test(p);
  let rel;
  if (p.endsWith('/')) rel = p + 'index.html';
  else if (hasExt) rel = p;
  else rel = p + '/index.html';
  if (url.search) {
    const dir = path.posix.dirname(rel);
    const base = path.posix.basename(rel);
    rel = path.posix.join(dir, '__q', sha(u) + '_' + base);
  }
  return rel.replace(/^\/+/, '');
}

const saved = new Map(); // url -> {file, status, ctype}
const thirdParty = new Set();
let bytesSaved = 0;

async function saveBody(url, status, headers, body) {
  const rel = localPathFor(url);
  const abs = path.join(SITE, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, body);
  saved.set(url, { file: rel, status, ctype: headers['content-type'] || '' });
  bytesSaved += body.length;
  return rel;
}

const PROXY = process.env.MIRROR_PROXY || 'http://127.0.0.1:7897';
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--disable-features=Translate,BackForwardCache'],
  proxy: { server: PROXY, bypass: '127.0.0.1,localhost,::1' },
});
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });

await ctx.route('**/*', async route => {
  const req = route.request();
  let u; try { u = new URL(req.url()); } catch { return route.continue(); }
  if (!HOSTS.has(u.hostname)) { thirdParty.add(req.url()); return route.fulfill({ status: 200, body: '', contentType: 'text/plain' }).catch(() => {}); }
  if (req.resourceType() === 'eventsource') return route.abort().catch(() => {});
  try {
    const resp = await route.fetch({ timeout: 90000 });
    const body = await resp.body();
    const headers = resp.headers();
    await saveBody(req.url(), resp.status(), headers, body);
    await route.fulfill({ response: resp, body });
  } catch (e) {
    console.log('  [fail]', req.url(), e.message.slice(0, 120));
    await route.abort().catch(() => {});
  }
});

const report = { pages: [], thirdParty: [] };
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => consoleErrors.push('PAGEERROR ' + String(e).slice(0, 300)));

for (const r of routes) {
  const url = ORIGIN + r;
  consoleErrors.length = 0;
  console.log('\n=== ' + url);
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => console.log('  networkidle timeout'));
  await page.waitForTimeout(2500);
  // gentle scroll to trigger lazy media
  await page.evaluate(async () => {
    const h = document.body.scrollHeight;
    for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(ROOT, 'shots', 'live' + r.replace(/\//g, '_') + '.png'), fullPage: true });
  report.pages.push({ route: r, status: resp && resp.status(), title: await page.title(), consoleErrors: [...consoleErrors] });
  console.log('  status', resp && resp.status(), '| title', await page.title());
  if (consoleErrors.length) console.log('  console errors:', consoleErrors.slice(0, 5));
}

report.thirdParty = [...thirdParty];
await fs.writeFile(path.join(ROOT, 'shots', 'report.json'), JSON.stringify(report, null, 2));
for (const [u, v] of saved) manifest[u] = v;
await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 1));
console.log('\nsaved', saved.size, 'urls,', (bytesSaved / 1048576).toFixed(1), 'MB');
console.log('third-party blocked:', [...thirdParty].slice(0, 15));
await browser.close();
