
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const base = process.argv[2] || 'http://127.0.0.1:8099';
const routes = process.argv.slice(3);
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await ctx.newPage();
const errs = [], fails = [];
page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0,200)); });
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0,200)));
page.on('response', r => { if (r.status() >= 400) fails.push(r.status() + ' ' + r.url()); });
for (const r of routes) {
  errs.length = 0; fails.length = 0;
  await page.goto(base + r, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await page.evaluate(async () => { const h = document.body.scrollHeight; for (let y=0;y<h;y+=600){window.scrollTo(0,y); await new Promise(r=>setTimeout(r,100));} window.scrollTo(0,0); });
  await page.waitForTimeout(1200);
  const name = r.replace(/[\/?=]/g, '_') || '_root';
  await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/local' + name + '.png', fullPage: true });
  console.log(JSON.stringify({ route: r, title: await page.title(), errors: [...new Set(errs)].slice(0,6), failedRequests: [...new Set(fails)].slice(0,15) }, null, 1));
}
await browser.close();
