
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', javaScriptEnabled: false });
const p1 = await ctx.newPage();
await p1.goto('http://127.0.0.1:8099/zh/chat-generator/', { waitUntil: 'domcontentloaded' });
const noJs = await p1.evaluate(() => document.body.innerText);
await p1.close();
await ctx.close();
const ctx2 = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const p2 = await ctx2.newPage();
await p2.goto('http://127.0.0.1:8099/zh/chat-generator/', { waitUntil: 'networkidle' });
await p2.waitForTimeout(2000);
const withJs = await p2.evaluate(() => document.body.innerText);
const a = noJs.split('\n'), b = withJs.split('\n');
const diff = [];
for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) diff.push({ i, srv: a[i], cli: b[i] });
console.log(JSON.stringify({ linesSrv: a.length, linesCli: b.length, diffs: diff.slice(0, 20) }, null, 1));
await browser.close();
