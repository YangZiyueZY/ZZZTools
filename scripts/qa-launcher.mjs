
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1512, height: 900 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await ctx.newPage();
const errs = [], bad = [];
page.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,140)); });
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0,140)));
page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace('http://127.0.0.1:8099','')); });
await page.goto('http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4000);
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/final-chat.png' });
const out = { tabs: [] };
for (const id of ['comic', 'leveling']) {
  await page.click('button.tab[data-id="' + id + '"]');
  await page.waitForTimeout(4500);
  await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/final-' + id + '.png' });
  out.tabs.push(id);
}
// 回到 chat，测试菜单 → 所有工具（站内跳转）
await page.click('button.tab[data-id="chat"]');
await page.waitForTimeout(1500);
const chat = page.frames().find(f => f.url().includes('chat-generator'));
await chat.getByText('菜单', { exact: true }).first().click({ timeout: 8000 });
await page.waitForTimeout(900);
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/final-menu.png' });
const link = chat.locator('a[href="/zh"]').first();
await link.click({ timeout: 8000 }).catch(e => out.menuClickErr = e.message.split('\n')[0]);
await page.waitForTimeout(3000);
out.afterMenuUrl = chat.url();
await page.screenshot({ path: '/home/kingdove/米哈游工具/zzztool/shots/final-tools.png' });
out.errors = [...new Set(errs)].slice(0, 6);
out.bad = [...new Set(bad)].slice(0, 6);
console.log(JSON.stringify(out, null, 1));
await browser.close();
