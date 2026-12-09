
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8099/zh/chat-generator', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3500);
await page.getByText('菜单', { exact: true }).first().click();
await page.waitForTimeout(1000);
const items = await page.evaluate(() => [...document.querySelectorAll('a')].map(a => ({ text: a.innerText.trim().slice(0,20), href: a.getAttribute('href'), visible: !!(a.offsetWidth||a.offsetHeight) })).filter(x => x.visible && x.text));
console.log(JSON.stringify(items, null, 0).slice(0, 1500));
await browser.close();
