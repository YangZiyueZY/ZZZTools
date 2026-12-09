
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';
import { diff } from './imgdiff.mjs';

const ROOT = '/home/kingdove/米哈游工具/zzztool';
const LOCAL = 'http://127.0.0.1:8099';
const LIVE = 'https://zenless.tools';
const PROXY = { server: 'http://127.0.0.1:7897', bypass: '127.0.0.1,localhost,::1' };
const withLive = process.argv.includes('--live');

const PAGES = [
  {
    id: 'chat', path: '/zh/chat-generator', title: '绝区零聊天生成器',
    steps: [
      { label: '打开贴纸面板', click: '贴纸' },
      { label: '打开表情符号面板', click: '表情符号' },
      { label: '打开设置', click: '下载图片' },
    ],
  },
  {
    id: 'comic', path: '/zh/comic-generator', title: '绝区零漫画生成器',
    steps: [
      { label: '下一张', key: 'ArrowRight' },
      { label: '上一张', key: 'ArrowLeft' },
    ],
  },
  {
    id: 'leveling', path: '/zh/leveling-calculator', title: '绝区零调平计算器',
    steps: [
      { label: '选择第一个代理人', selector: '.grid img, [data-testid], img' },
    ],
  },
];

async function openPage(ctx, url, { shot, proxyLabel }) {
  const page = await ctx.newPage();
  const errs = [], fails = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  page.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0, 200)));
  page.on('response', r => { if (r.status() >= 400) fails.push(r.status() + ' ' + r.url().replace(LOCAL, '').replace(LIVE, '')); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(3500);
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await page.evaluate(async () => {
    const h = document.body.scrollHeight;
    for (let y = 0; y < h; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 90)); }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1200);
  let shotPath = null;
  if (shot) { await page.screenshot({ path: shot, fullPage: true }); shotPath = shot; }
  return { page, errs, fails, shotPath };
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  proxy: PROXY,
});
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const report = [];

for (const p of PAGES) {
  const localShot = path.join(ROOT, 'shots', 'verify-local' + p.path.replace(/\//g, '_') + '.png');
  const res = { id: p.id, path: p.path };
  const { page, errs, fails } = await openPage(ctx, LOCAL + p.path, { shot: localShot });
  res.localErrors = [...new Set(errs)];
  res.local404 = [...new Set(fails)];
  res.titleLocal = await page.title();
  res.titleExpected = p.title;

  // interaction proof: text length must change (or nav state) after steps
  const before = await page.evaluate(() => document.body.innerText.length);
  for (const s of p.steps) {
    try {
      if (s.click) await page.getByText(s.click, { exact: true }).first().click({ timeout: 6000 });
      if (s.key) await page.keyboard.press(s.key);
      if (s.selector) await page.locator(s.selector).first().click({ timeout: 6000 });
      await page.waitForTimeout(900);
    } catch (e) { res.stepIssues = [...(res.stepIssues || []), s.label + ': ' + e.message.split('\n')[0].slice(0, 120)]; }
  }
  const after = await page.evaluate(() => document.body.innerText.length);
  res.interactive = before !== after;
  res.textLen = [before, after];
  await page.screenshot({ path: path.join(ROOT, 'shots', 'verify-acted-' + p.id + '.png'), fullPage: true });
  await page.close();

  if (withLive) {
    const liveShot = path.join(ROOT, 'shots', 'verify-live' + p.path.replace(/\//g, '_') + '.png');
    const live = await openPage(ctx, LIVE.replace('', '') + p.path, { shot: liveShot });
    res.liveErrors = [...new Set(live.errs)];
    await live.page.close();
    try {
      res.pixelDiff = await diff(liveShot, localShot, path.join(ROOT, 'shots', 'verify-diff-' + p.id + '.png'));
    } catch (e) { res.pixelDiff = { error: e.message.slice(0, 150) }; }
  }
  report.push(res);
  console.log(JSON.stringify(res, null, 1));
}
await fs.writeFile(path.join(ROOT, 'work', 'verify.json'), JSON.stringify(report, null, 2));
await browser.close();
