#!/usr/bin/env node
/**
 * 把 site/ 打包成可以丢到 GitHub Pages / 任意静态托管的 dist/
 *
 * - 对所有 HTML / JS / RSC 文案做与本地服务一致的改写（品牌、工具名、反馈邮箱）
 * - 把站内绝对路径加上 BASE_PATH 前缀（GitHub Pages 项目站点在 /<repo>/ 下）
 * - 生成 / 的「语言自适应跳转页」、404.html 与 .nojekyll
 *
 * 用法：
 *   node scripts/build-static.mjs                 # 默认 BASE_PATH=/ZZZTools, 输出 dist/
 *   BASE_PATH= node scripts/build-static.mjs      # 部署在根域名（如 <user>.github.io 仓库）
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rewriteText, ASSET_CDN } from './rewrite.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC = path.join(ROOT, 'site');
const OUT_ARG = process.argv.indexOf('--out');
const OUT = OUT_ARG > -1 ? path.resolve(process.argv[OUT_ARG + 1]) : path.join(ROOT, 'dist');
const RAW_BASE = process.env.BASE_PATH === undefined ? '/ZZZTools' : process.env.BASE_PATH;
const BASE = RAW_BASE.replace(/\/+$/, ''); // '' = 根路径

const COPY_AS_IS = new Set(['.webp', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.woff2', '.woff', '.mp3', '.ogg', '.wav', '.map']);
const TEXT = new Set(['.html', '.js', '.css', '.mjs', '.json', '.xml', '.txt', '.svg']);

// 站内绝对路径前缀表（只处理这些一级目录/文件，避免误伤）
// 只处理“静态资源”路径：路由链接（/zh、/app、工具页…）在 HTML 里保持原样，
// 由 site/zzz/boot.js 在 hydration 之后统一补前缀，否则会与 RSC 数据不一致触发 React #418。
const ASSET_PREFIXES = ['_next', 'zzz', 'favicon.ico', 'eye-of-sauron.min.js'];
const ABS_PREFIXES = ASSET_PREFIXES;

// kind: 'html' | 'js' | 'css' | 'none'
function prefixPaths(s, kind) {
  if (!BASE || kind === 'none') return s;
  const alts = ABS_PREFIXES.map((p) => p.replace(/\./g, '\\.')).join('|');
  if (kind === 'css') return s.replace(/url\(\s*\/(?!\/)/g, 'url(' + BASE + '/');
  // 引号里的绝对路径（HTML 属性与 JS/RSC 字符串通用）
  const reQuoted = new RegExp('(["\'\x60])/(' + alts + ')(?=[/"\'\x60?#\\\\])', 'g');
  return s.replace(reQuoted, (m, q, seg) => q + BASE + '/' + seg);
}

function prefixNextAssets(s) {
  if (!BASE) return s;
  return s.replace(/(["'`])\/_next\//g, '$1' + BASE + '/_next/');
}

function prefixHtmlOutsideScripts(html) {
  if (!BASE) return html;
  let out = '';
  let i = 0;
  for (;;) {
    const open = html.indexOf('<script', i);
    if (open < 0) { out += prefixPaths(html.slice(i), 'html'); break; }
    out += prefixPaths(html.slice(i, open), 'html');
    const tagEnd = html.indexOf('>', open);
    if (tagEnd < 0) { out += prefixPaths(html.slice(open), 'html'); break; }
    out += prefixPaths(html.slice(open, tagEnd + 1), 'html');
    const close = html.indexOf('</script>', tagEnd);
    if (close < 0) { out += html.slice(tagEnd + 1); break; }
    // 脚本内容（RSC 数据）：只给 /_next 资源地址加前缀；路由 href 保持原样，
    // 否则 Next 的客户端路由会把 locale 再拼一次（/zh/ZZZTools/... 死链）。
    out += prefixNextAssets(html.slice(tagEnd + 1, close));
    out += '</script>';
    i = close + '</script>'.length;
  }
  return out;
}

function transformText(s, kind) {
  let out = rewriteText(s, kind === 'html');
  out = prefixPaths(out, kind);
  return out;
}

async function walk(dir, rel = '') {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const abs = path.join(dir, e.name);
    const relPath = path.posix.join(rel, e.name);
    if (e.isDirectory()) {
      // RSC 预取数据依赖 ?query 回放，静态托管无法命中，跳过
      if (e.name === '__q') continue;
      // 图片走 CDN 时不再打包进产物（CDN 直接从 GitHub 仓库取图）
      if (e.name === 'images' && ASSET_CDN) { skipped.images++; continue; }
      await walk(abs, relPath);
      continue;
    }
    if (e.name === '__mirror_manifest.json') continue;
    const ext = path.extname(e.name).toLowerCase();
    const dest = path.join(OUT, relPath);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    if (COPY_AS_IS.has(ext) || !TEXT.has(ext)) {
      await fs.copyFile(abs, dest);
      continue;
    }
    const raw = await fs.readFile(abs, 'utf8');
    // 自己写的运行时脚本自己处理 BASE 前缀，构建时不要再加一次
    const kind = relPath.startsWith('zzz/') ? 'none' : ext === '.html' ? 'html' : ext === '.css' ? 'css' : 'js';
    let out = transformText(raw, kind);
    if (kind === 'html') out = prefixHtmlOutsideScripts(out);
    if (kind === 'html') {
      // GitHub Pages 以目录形式提供页面，URL 一定带尾斜杠；而镜像（Next 的 SSR 输出）是按无尾斜杠生成的，
      // 带斜杠会让客户端路由判定路由不一致并抛 React #418。这里在任何脚本之前把 pathname 归一化。
      out = out.replace(/<head>/, '<head><script>' + STRIP_SLASH_JS + '</script>');
    }

    if (ext === '.html' && BASE) {
      // 让运行时脚本知道静态托管的根前缀
      out = out.replace(/<head>/, '<head><script>window.__ZZZ_BASE=' + JSON.stringify(BASE) + ';</script>');
    }
    await fs.writeFile(dest, out);
    stats.files++;
  }
}

// 去掉尾斜杠（Pages 的目录 URL 一定带 /，而镜像按无斜杠渲染）
const STRIP_SLASH_JS = [
  '(function(){try{var p=location.pathname;',
  'if(p.length>1&&p.slice(-1)==="/"){p=p.replace(/\\/+$/,"");',
  'if(!p)p="/";',
  'history.replaceState(null,"",p+location.search+location.hash);}}catch(e){}})();'
].join('');

const stats = { files: 0 };
const skipped = { images: 0 };

function redirectPage(title) {
  const base = BASE || '';
  return '<!DOCTYPE html>\n<html lang="zh">\n<head>\n<meta charset="utf-8"/>\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>\n' +
    '<meta name="theme-color" content="#080808"/>\n' +
    '<title>' + title + '</title>\n' +
    '<link rel="icon" href="' + (ASSET_CDN ? ASSET_CDN + '/site/images/icons/Chat-Icon-Small.webp' : base + '/images/icons/Chat-Icon-Small.webp') + '"/>\n' +
    '<script>\n' +
    '(function () {\n' +
    '  var BASE = ' + JSON.stringify(base) + ';\n' +
    '  var lang = (navigator.languages && navigator.languages[0]) || navigator.language || "zh";\n' +
    '  lang = String(lang).toLowerCase();\n' +
    '  var pick = lang.indexOf("zh") === 0 ? "zh" : lang.indexOf("ru") === 0 ? "ru" : "en";\n' +
    '  try {\n' +
    '    var m = document.cookie.match(/(?:^|;\\s*)zzz_lang=(zh|ru|en)\\b/);\n' +
    '    if (m) pick = m[1];\n' +
    '  } catch (e) {}\n' +
    '  location.replace(BASE + "/" + pick);\n' +
    '})();\n' +
    '</script>\n' +
    '<noscript><style>body{background:#080808;color:#efefef;font:15px/1.7 system-ui;padding:48px;text-align:center}a{color:#d9fa00}</style>' +
    '<p><a href="' + base + '/zh">简体中文</a> · <a href="' + base + '/en">English</a> · <a href="' + base + '/ru">Русский</a></p></noscript>\n' +
    '</head>\n<body></body>\n</html>\n';
}

// 语言自适应入口 + 404
async function writeEntryPages() {
  const entry = redirectPage('绝区零工具箱');
  await fs.writeFile(path.join(OUT, 'index.html'), entry);
  await fs.writeFile(path.join(OUT, '404.html'), entry);
  await fs.writeFile(path.join(OUT, '.nojekyll'), '');
  // 静默 Cloudflare 的 /cdn-cgi/rum 信标（原始镜像里也有同类请求）
  await fs.mkdir(path.join(OUT, 'cdn-cgi'), { recursive: true });
  await fs.writeFile(path.join(OUT, 'cdn-cgi', 'rum'), '');
}

async function main() {
  await fs.rm(OUT, { recursive: true, force: true });
  await fs.mkdir(OUT, { recursive: true });
  console.log('building ' + SRC + ' -> ' + OUT + ' (BASE_PATH=' + (BASE || '""') + ')');
  await walk(SRC);
  await writeEntryPages();
  const total = await fs.readdir(OUT, { recursive: true });
  console.log(JSON.stringify({ out: OUT, basePath: BASE || '/', entries: total.length, transformed: stats.files, cdn: ASSET_CDN || 'off', skippedImages: skipped.images }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
