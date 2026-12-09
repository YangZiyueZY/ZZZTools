
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const ROOT = process.argv[3] || '/home/kingdove/米哈游工具/zzztool/site';
const PORT = Number(process.argv[2] || 8099);
// 默认监听所有网卡，局域网可直接访问；需要只听本机时设 HOST=127.0.0.1
const HOST = process.env.HOST || '0.0.0.0';
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.woff2':'font/woff2', '.woff':'font/woff', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.gif':'image/gif', '.svg':'image/svg+xml', '.ico':'image/x-icon', '.mp3':'audio/mpeg', '.ogg':'audio/ogg', '.wav':'audio/wav', '.txt':'text/plain; charset=utf-8', '.map':'application/json' };

let manifest = {};
try { manifest = JSON.parse(await fs.readFile(path.join(ROOT, '__mirror_manifest.json'), 'utf8')); } catch {}

/* ============================================================
   首页与语言
   /            -> 按 浏览器语言 / cookie / ?lang= 选中文或俄文或英文首页
   /zh /ru /en  -> 对应语言首页（保留各自地址，工具页仍是 /zh/chat-generator 等）
   /app         -> 标签页工作台（漫画阅读器强制横屏依赖它）
   ============================================================ */
const HOME_FILES = { zh: 'zh/index.html', ru: 'ru/index.html', en: 'en/index.html' };
const HOME_CONTENT_LANG = { zh: 'zh-CN', ru: 'ru', en: 'en' };

function pickHomeLang(req, url) {
  const q = (url.searchParams.get('lang') || '').toLowerCase();
  if (HOME_FILES[q]) return q;
  const cookie = /(?:^|;\s*)zzz_lang=(zh|ru|en)\b/.exec(req.headers.cookie || '');
  if (cookie) return cookie[1];
  const al = String(req.headers['accept-language'] || '').toLowerCase();
  for (const part of al.split(',')) {
    const tag = part.trim().split(';')[0];
    if (!tag) continue;
    if (tag.startsWith('zh')) return 'zh';
    if (tag.startsWith('ru')) return 'ru';
    if (tag.startsWith('en')) return 'en';
  }
  return 'zh';
}

/* ============================================================
   绝区零工具箱 · 文案改写层
   镜像内容保持原样，出站时统一改写品牌与工具名称、并隐藏调平计算器。
   同时作用于 HTML、RSC 数据（text/x-component）与 JS chunk，
   这样服务端渲染与客户端水合拿到的文字始终一致。
   ============================================================ */
const TEXT_RULES = [
  [/漫画生成器/g, '漫画阅读器'],
  [/Генератор комиксов/g, 'Читалка комиксов'],
  [/генератор комиксов/g, 'читалка комиксов'],
  [/Comic image generator/g, 'Comic image reader'],
  [/comic image generator/g, 'comic image reader'],
  [/Comic generator/g, 'Comic Reader'],
  [/comic generator/g, 'comic reader'],
  // 工具列表里去掉调平计算器
  [/、调平计算器/g, ''],
  [/, leveling \(enhancement\) calculator/g, ''],
  [/, калькулятор уровней \(повышения\)/g, '']
];

function rewriteBrand(s) {
  if (s.indexOf('zenless.tools') === -1) return s;
  return s.replace(/(^|[^/\w])zenless\.tools(?![/\w-])/g, (m, p1) => p1 + '绝区零工具箱');
}

function rewriteText(s) {
  for (const [re, to] of TEXT_RULES) s = s.replace(re, to);
  return rewriteBrand(s);
}

const REWRITABLE = /^(text\/html|text\/x-component|application\/javascript|text\/javascript)/i;

function maybeRewrite(body, ctype) {
  if (!REWRITABLE.test(ctype)) return body;
  const s = body.toString('utf8');
  const out = rewriteText(s);
  return out === s ? body : Buffer.from(out, 'utf8');
}

async function tryFile(p) { try { const st = await fs.stat(p); return st.isFile() ? p : null; } catch { return null; } }

const server = http.createServer(async (req, res) => {
  try {
    const full = 'https://zenless.tools' + req.url;
    if (req.url === '/cdn-cgi/rum' || req.url.startsWith('/cdn-cgi/')) { res.writeHead(204); return res.end(); }
    const u = new URL(req.url, 'https://zenless.tools');
    if (req.url.startsWith('/__mirror/')) { return sendFile(res, path.join(ROOT, req.url.replace('/__mirror/', ''))); }
    if (u.search && manifest[full]) {
      const rec = manifest[full];
      const file = path.join(ROOT, rec.file);
      const raw = await fs.readFile(file);
      const ctype = rec.ctype || 'application/octet-stream';
      const body = maybeRewrite(raw, ctype);
      res.writeHead(rec.status || 200, { 'content-type': ctype, 'cache-control': 'no-store' });
      return res.end(body);
    }
    let p = decodeURIComponent(u.pathname);
    if (p === '/' || p === '/index.html') {
      const lang = pickHomeLang(req, u);
      return sendFile(res, path.join(ROOT, HOME_FILES[lang]), {
        'content-language': HOME_CONTENT_LANG[lang],
        'vary': 'Accept-Language, Cookie'
      });
    }
    const cands = [];
    if (p.endsWith('/')) cands.push(path.join(ROOT, p, 'index.html'), path.join(ROOT, p));
    else cands.push(path.join(ROOT, p), path.join(ROOT, p, 'index.html'));
    for (const c of cands) { const f = await tryFile(c); if (f) return sendFile(res, f); }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('404 ' + p);
  } catch (e) { res.writeHead(500); res.end('500 ' + e.message); }
});

async function sendFile(res, file, extraHeaders) {
  const f = await tryFile(file);
  if (!f) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('404'); }
  const raw = await fs.readFile(f);
  const ext = path.extname(f).toLowerCase();
  const ctype = MIME[ext] || 'application/octet-stream';
  const body = maybeRewrite(raw, ctype);
  res.writeHead(200, Object.assign({ 'content-type': ctype, 'cache-control': 'no-store' }, extraHeaders || {}));
  res.end(body);
}

function listen() {
  server.listen(PORT, HOST, () => {
    const nets = Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
    console.log('serving ' + ROOT);
    if (HOST === '0.0.0.0') {
      console.log('  local:   http://127.0.0.1:' + PORT + '/');
      for (const ip of nets) console.log('  LAN:     http://' + ip + ':' + PORT + '/');
    } else {
      console.log('  http://' + HOST + ':' + PORT + '/');
    }
  });
}
server.on('error', (e) => { if (e.code === 'EADDRINUSE') { setTimeout(listen, 1200); } else { throw e; } });
listen();
