
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await ctx.newPage();
const errs = []; const bad = [];
page.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,160)); });
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0,160)));
page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace('http://127.0.0.1:8099','')); });
await page.goto('http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4000);
const chat = page.frames().find(f => f.url().includes('chat-generator'));
await chat.getByText('菜单', { exact: true }).first().click();
await page.waitForTimeout(800);
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/final-menu.png' });
await chat.locator('a[href="/zh"]').first().click();
await page.waitForTimeout(2500);
const out = { afterUrl: chat.url(), title: await chat.title(), h1: await chat.evaluate(() => document.body.innerText.slice(0, 80).replace(/\n/g, ' | ')) };
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/final-tools.png' });
// 再从 /zh 点进漫画生成器
await chat.getByText('漫画生成器', { exact: true }).first().click({ timeout: 8000 }).catch(e => out.err2 = e.message.split('\n')[0]);
await page.waitForTimeout(2500);
out.afterUrl2 = chat.url();
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/final-nav-comic.png' });
out.errors = [...new Set(errs)].slice(0, 6); out.bad = [...new Set(bad)].slice(0, 6);
console.log(JSON.stringify(out, null, 1));
await browser.close();
