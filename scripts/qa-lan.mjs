
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await ctx.newPage();
const errs = [], bad = [];
page.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,140)); });
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0,140)));
page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
await page.goto('http://192.168.0.24:8099/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4500);
await page.click('button.tab[data-id="comic"]');
await page.waitForTimeout(4500);
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/lan-comic.png' });
const frames = page.frames().map(f => f.url());
const imgs = await page.frames().find(f => f.url().includes('comic')).evaluate(() => {
  const all = [...document.images];
  return { total: all.length, broken: all.filter(i => i.complete && i.naturalWidth === 0).length };
});
console.log(JSON.stringify({ frames, imgs, errors: [...new Set(errs)], bad: [...new Set(bad)].slice(0,5) }, null, 1));
await browser.close();
