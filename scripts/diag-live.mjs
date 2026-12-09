
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
for (const url of ['https://zenless.tools/zh/comic-generator','https://zenless.tools/zh/chat-generator','https://zenless.tools/zh/leveling-calculator']) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0,200)));
  page.on('console', m => { if (m.type()==='error') errs.push('CONSOLE ' + m.text().slice(0,200)); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(6000);
  console.log(url, JSON.stringify([...new Set(errs)]));
  await page.close();
}
await browser.close();
