
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0,200)));
page.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,160)); });
await page.goto('http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3500);
const frame = page.frames().find(f => f.url().includes('chat-generator'));
console.log('frame url:', frame && frame.url());
// click 贴纸
const before = await frame.evaluate(() => document.body.innerText.length);
await frame.getByText('贴纸', { exact: true }).first().click({ timeout: 8000 }).catch(e => console.log('click err', e.message.slice(0,100)));
await page.waitForTimeout(1500);
const after = await frame.evaluate(() => document.body.innerText.length);
console.log('text len before/after:', before, after);
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/iframe-sticker.png' });
// switch tab to comic
await page.click('button.tab[data-id="comic"]');
await page.waitForTimeout(4000);
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/iframe-comic.png' });
console.log('errors:', [...new Set(errs)].slice(0,8));
console.log('frames:', page.frames().map(f=>f.url()));
await browser.close();
