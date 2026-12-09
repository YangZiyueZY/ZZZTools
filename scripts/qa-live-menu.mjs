
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], proxy: { server: 'http://127.0.0.1:7897', bypass: '127.0.0.1,localhost,::1' } });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e).slice(0,120)));
await page.goto('https://zenless.tools/zh/chat-generator', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4000);
await page.getByText('菜单', { exact: true }).first().click();
await page.waitForTimeout(1500);
const res = { liveClick: null };
try {
  await page.locator('a[href="/zh"]').first().click({ timeout: 6000 });
  res.liveClick = 'ok';
} catch (e) { res.liveClick = e.message.split('\n')[0]; }
await page.waitForTimeout(2500);
res.liveUrl = page.url();
res.title = await page.title();
console.log(JSON.stringify(res, null, 1));
await browser.close();
