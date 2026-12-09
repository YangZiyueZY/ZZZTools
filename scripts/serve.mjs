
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

async function tryFile(p) { try { const st = await fs.stat(p); return st.isFile() ? p : null; } catch { return null; } }

const server = http.createServer(async (req, res) => {
  try {
    const full = 'https://zenless.tools' + req.url;
    if (req.url === '/cdn-cgi/rum' || req.url.startsWith('/cdn-cgi/')) { res.writeHead(204); return res.end(); }
    const u = new URL(req.url, 'https://zenless.tools');
    if (req.url.startsWith('/__mirror/')) { return sendFile(res, path.join(ROOT, req.url.replace('/__mirror/', ''))); }
    if (u.search && manifest[full]) {
      const rec = manifest[full];
      const body = await fs.readFile(path.join(ROOT, rec.file));
      res.writeHead(rec.status || 200, { 'content-type': rec.ctype || 'application/octet-stream', 'cache-control': 'no-store' });
      return res.end(body);
    }
    let p = decodeURIComponent(u.pathname);
    const cands = [];
    if (p.endsWith('/')) cands.push(path.join(ROOT, p, 'index.html'), path.join(ROOT, p));
    else cands.push(path.join(ROOT, p), path.join(ROOT, p, 'index.html'));
    for (const c of cands) { const f = await tryFile(c); if (f) return sendFile(res, f); }
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('404 ' + p);
  } catch (e) { res.writeHead(500); res.end('500 ' + e.message); }
});

async function sendFile(res, file) {
  const f = await tryFile(file);
  if (!f) { res.writeHead(404); return res.end('404'); }
  const data = await fs.readFile(f);
  const ext = path.extname(f).toLowerCase();
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(data);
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
server.on('clientError', (err, socket) => {
  // 浏览器预取大量图片时会主动断连（ECONNRESET/EPIPE），不应让服务端记录堆栈
  if (socket.writable && !socket.destroyed) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  else socket.destroy();
});
server.keepAliveTimeout = 3000;
server.headersTimeout = 12000;
listen();
