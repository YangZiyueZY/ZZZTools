/* ============================================================
   绝区零工具箱 · 运行时引导 (zzz-toolbox boot)
   在每个镜像页面 <head> 内同步执行，负责：
   1) 注入自定义主题 /zzz/theme.css（即使被 React 重排也会补回）
   2) 检测是否运行在工具箱外壳 iframe 中 -> 嵌入式模式
   3) 移除首页「很棒的社区项目 / 绝区零音应用」区块与调平计算器入口
   4) 文案兜底：漫画生成器 -> 漫画阅读器、zenless.tools -> 绝区零工具箱
   5) 移动端直接打开漫画阅读器时，转入工具箱外壳并强制横屏
   ============================================================ */
(function () {
  var doc = document;
  var html = doc.documentElement;
  if (html.hasAttribute('data-zzz-boot')) return;
  html.setAttribute('data-zzz-boot', '1');

  var embedded = false;
  try { embedded = window.self !== window.top; } catch (e) { embedded = true; }
  if (embedded) html.classList.add('zzz-embedded');

  // 静态托管（GitHub Pages 项目站点）会注入 /<repo> 前缀，运行时拼路径要用它
  var BASE = (typeof window !== 'undefined' && window.__ZZZ_BASE) || '';


  /* ---------- 1. 主题样式 ---------- */
  function ensureTheme() {
    if (doc.querySelector('link[data-zzz-theme]')) return;
    var link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = BASE + '/zzz/theme.css';
    link.setAttribute('data-zzz-theme', '');
    (doc.head || html).appendChild(link);
  }
  ensureTheme();

  /* ---------- 2. 文案兜底 ---------- */
  var BRAND = 'zenless.tools';
  var BRAND_CN = '绝区零工具箱';
  var TEXT_MAP = [
    ['漫画生成器', '漫画阅读器'],
    ['Генератор комиксов', 'Читалка комиксов'],
    ['генератор комиксов', 'читалка комиксов'],
    ['Comic generator', 'Comic Reader'],
    ['comic generator', 'comic reader']
  ];
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };

  function fixBrand(s) {
    if (s.indexOf(BRAND) === -1) return s;
    var out = '',
      idx = 0;
    for (;;) {
      var i = s.indexOf(BRAND, idx);
      if (i < 0) return out + s.slice(idx);
      var before = s.slice(Math.max(0, i - 8), i);
      var after = s.charAt(i + BRAND.length);
      var inUrl = /https?:\/\/$/.test(before) || after === '/' || /[\w-]/.test(after);
      out += s.slice(idx, i) + (inUrl ? BRAND : BRAND_CN);
      idx = i + BRAND.length;
    }
  }

  function fixString(s) {
    if (!s) return s;
    for (var i = 0; i < TEXT_MAP.length; i++) {
      if (s.indexOf(TEXT_MAP[i][0]) !== -1) s = s.split(TEXT_MAP[i][0]).join(TEXT_MAP[i][1]);
    }
    return fixBrand(s);
  }

  function fixText(root) {
    if (!root) return;
    // 我们自己注入的内容不做品牌替换（例如「基于 zenless.tools 二次修改」要保留原文）
    if (root.nodeType === 1) {
      if (root.hasAttribute && root.hasAttribute('data-zzz-origin')) return;
      if (root.closest && root.closest('[data-zzz-origin]')) return;
    }
    if (root.nodeType === 3) {
      var v = fixString(root.nodeValue);
      if (v !== root.nodeValue) root.nodeValue = v;
      return;
    }
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    if (root.nodeName === 'TITLE') {
      var t = fixString(root.textContent);
      if (t !== root.textContent) root.textContent = t;
      return;
    }
    var walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) {
      var v2 = fixString(n.nodeValue);
      if (v2 !== n.nodeValue) n.nodeValue = v2;
    }
  }

  /* ---------- 2.5 反馈页已删除：反馈入口统一改为邮件 ---------- */
  var CONTACT_EMAIL = 'anxueshan2022@outlook.com';
  // 只改 href（属性变更不会影响水合；文字统一由服务端改写，避免 hydration 报错）
  function fixFeedbackLinks(scope) {
    scope = scope || doc;
    if (!scope.querySelectorAll) return;
    var mailto = 'mailto:' + CONTACT_EMAIL;
    var anchors = scope.querySelectorAll('a[href*="/feedback"]');
    for (var i = 0; i < anchors.length; i++) {
      if (anchors[i].getAttribute('href') !== mailto) anchors[i].setAttribute('href', mailto);
    }
  }

  /* ---------- 2.6 静态托管（BASE 非空）：补全站内链接前缀 + 关闭 Next 客户端路由 ----------
     GitHub Pages 等纯静态托管没有服务端兜底，而镜像里的导航（语言抽屉、页脚、工具内链接）
     是运行时拼出来的、不带 /<repo> 前缀；Next 的客户端路由还会把已带前缀的 href 再拼一次 locale，
     变成 /zh/ZZZTools/xxx 之类的死链。这里统一补前缀，并让点击走整页跳转。 */
  function fixInternalLinks(scope) {
    if (!BASE) return;
    scope = scope || doc;
    if (!scope.querySelectorAll) return;
    var anchors = scope.querySelectorAll('a[href^="/"]');
    for (var i = 0; i < anchors.length; i++) {
      var h = anchors[i].getAttribute('href');
      if (!h || h.indexOf(BASE + '/') === 0 || h === BASE) continue;
      anchors[i].setAttribute('href', BASE + h);
    }
  }

  /* ---------- 3. 移除社区项目区块 / 调平计算器条目 ---------- */
  var LEVELING_LABEL = /^(调平计算器|Leveling calculator|Калькулятор)/i;
  function hideLeveling(scope) {
    scope = scope || doc;
    if (!scope.querySelectorAll) return;
    // 1) 关于页的折叠面板 / 列表 / 表格行
    var items = scope.querySelectorAll('details, li, tr');
    for (var i = 0; i < items.length; i++) {
      var head = items[i].querySelector('summary, h1, h2, h3, th, td') || items[i];
      if (LEVELING_LABEL.test((head.textContent || '').trim())) items[i].style.display = 'none';
    }
    // 2) 变更日志里以调平计算器为小标题的整段
    var heads = scope.querySelectorAll('h4, h5, h6');
    for (var j = 0; j < heads.length; j++) {
      if (!LEVELING_LABEL.test((heads[j].textContent || '').trim())) continue;
      var box = heads[j].parentElement;
      if (box && /flex/.test(box.className || '')) box.style.display = 'none';
      else heads[j].style.display = 'none';
    }
  }

  function hideCommunity(scope) {
    scope = scope || doc;
    if (!scope.querySelectorAll) return;
    var links = scope.querySelectorAll('a[href*="zenless-zone-zero-music"], a[href*="zzz-music"]');
    for (var i = 0; i < links.length; i++) {
      var sec = links[i].closest ? links[i].closest('section') : null;
      if (sec) {
        sec.classList.add('zzz-section-removed');
        sec.style.display = 'none';
      }
    }
  }

  /* ---------- 3.5 移动端顶栏显示品牌名 ---------- */
  function revealBrand() {
    var small = window.innerWidth <= 1023;
    var brands = doc.querySelectorAll('body > header a[href] h2');
    for (var i = 0; i < brands.length; i++) {
      var el = brands[i];
      el.setAttribute('data-zzz-brand', '');
      if (small) el.style.setProperty('display', 'block', 'important');
      else el.style.removeProperty('display');
    }
  }

  /* ---------- 3.6 关于页：注入「项目来历 / 开源信息」 ---------- */
  var ORIGINAL_URL = 'https://zenless.tools';
  var REPO_URL = 'https://github.com/YangZiyueZY/ZZZTools';
  var LICENSE_URL = REPO_URL + '/blob/main/LICENSE';
  var LINK_CLS = 'text-chartreuse underline decoration-chartreuse-700';
  function link(url, text) {
    return '<a class="' + LINK_CLS + '" href="' + url + '" target="_blank" rel="noopener">' + text + '</a>';
  }
  var ORIGINAL_NAME = 'zenless' + '.tools'; // 拆开写，避免被品牌替换改掉
  var ORIGIN_TEXT = {
    zh: {
      title: '项目来历与开源信息',
      lines: [
        '本工具箱是 ' + link(ORIGINAL_URL, ORIGINAL_NAME) + ' 的二次修改版本（开源改版）：保留了原项目的聊天生成器与漫画阅读器，删除了调平计算器，并重做了品牌与移动端交互（含漫画阅读器的强制横屏）。原项目由一位来自立陶宛的开发者制作，其内容与素材版权归原作者及 HoYoverse 所有。',
        '原项目：' + link(ORIGINAL_URL, ORIGINAL_NAME) + '　本项目源码：' + link(REPO_URL, 'github.com/YangZiyueZY/ZZZTools'),
        '本项目以 ' + link(LICENSE_URL, 'AGPL-3.0') + ' 协议开源：你可以自由使用、修改与再分发，但修改后的版本也必须以同样的协议开放源码。',
        '反馈与联系：' + link('mailto:' + CONTACT_EMAIL, CONTACT_EMAIL)
      ]
    },
    en: {
      title: 'Origin & open source',
      lines: [
        'This toolbox is a modified, open-source version of ' + link(ORIGINAL_URL, ORIGINAL_NAME) + ': it keeps the original chat generator and comic reader, drops the leveling calculator, and reworks the branding and the mobile experience (including forced landscape for the comic reader). The original project was built by a developer from Lithuania; its content and assets remain the property of the original author and HoYoverse.',
        'Original project: ' + link(ORIGINAL_URL, ORIGINAL_NAME) + ' &nbsp;·&nbsp; Source code: ' + link(REPO_URL, 'github.com/YangZiyueZY/ZZZTools'),
        'Released under the ' + link(LICENSE_URL, 'AGPL-3.0') + ' license: you may use, modify and redistribute it, but modified versions must also be open source under the same license.',
        'Feedback & contact: ' + link('mailto:' + CONTACT_EMAIL, CONTACT_EMAIL)
      ]
    },
    ru: {
      title: 'Происхождение и открытый код',
      lines: [
        'Этот набор инструментов — открытая модификация ' + link(ORIGINAL_URL, ORIGINAL_NAME) + ': сохранены генератор переписок и читалка комиксов, удалён калькулятор улучшений, переработаны брендинг и мобильный интерфейс (включая принудительный альбомный режим для читалки комиксов). Оригинальный проект создан разработчиком из Литвы; права на его содержимое и материалы принадлежат автору оригинала и HoYoverse.',
        'Оригинальный проект: ' + link(ORIGINAL_URL, ORIGINAL_NAME) + ' · Исходный код: ' + link(REPO_URL, 'github.com/YangZiyueZY/ZZZTools'),
        'Проект распространяется по лицензии ' + link(LICENSE_URL, 'AGPL-3.0') + ': вы можете использовать, изменять и распространять его, но изменённые версии также должны быть открытыми под той же лицензией.',
        'Обратная связь: ' + link('mailto:' + CONTACT_EMAIL, CONTACT_EMAIL)
      ]
    }
  };
  function injectOrigin() {
    var path = location.pathname.replace(/\/+$/, '');
    if (!/\/what-is-this$/.test(path)) return;
    if (doc.querySelector('[data-zzz-origin]')) return;
    var main = doc.querySelector('main');
    if (!main) return;
    var host = main.querySelector('div.mx-auto') || main;
    var lang = (doc.documentElement.lang || 'zh').slice(0, 2).toLowerCase();
    var t = ORIGIN_TEXT[lang] || ORIGIN_TEXT.zh;

    var sec = doc.createElement('section');
    sec.className = 'flex flex-col gap-4';
    sec.setAttribute('data-zzz-origin', '');
    var h = doc.createElement('h2');
    h.className = 'text-lg lg:text-xl font-zzz-comic antialiased text-white';
    h.textContent = t.title;
    sec.appendChild(h);
    for (var i = 0; i < t.lines.length; i++) {
      var d = doc.createElement('div');
      d.className = 'font-bold text-carbon-200';
      d.innerHTML = t.lines[i];
      sec.appendChild(d);
    }
    // 放在「反馈」与「返回首页」之前
    var sections = host.querySelectorAll(':scope > section');
    var anchor = null;
    for (var j = 0; j < sections.length; j++) {
      if (sections[j].querySelector('a[href^="mailto:"]')) { anchor = sections[j]; break; }
    }
    if (anchor) host.insertBefore(sec, anchor);
    else host.appendChild(sec);
  }

  /* ---------- 4. 层级与跳转：旧链接兼容 / 语言链接 / 漫画强制横屏 ---------- */
  function isCoarsePointer() {
    return (window.matchMedia && window.matchMedia('(pointer:coarse)').matches) ||
      /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent);
  }

  // 旧的 /#chat、/#comic（原先 / 是标签页工作台）转到 /app 对应标签
  function legacyWorkbenchRedirect() {
    if (embedded) return;
    var path = location.pathname.replace(/\/index\.html$/, '/');
    if (path !== '/') return;
    var m = location.hash.match(/^#(chat|comic)$/);
    var q = /[?&]tool=(chat|comic)\b/.exec(location.search);
    var tool = m ? m[1] : (q ? q[1] : null);
    if (!tool) return;
    var lang = '';
    var lq = /[?&]lang=(zh|ru|en)\b/.exec(location.search);
    if (lq) lang = '?lang=' + lq[1];
    location.replace(BASE + '/app' + lang + '#' + tool);
  }

  // 移动端竖屏直接打开漫画阅读器 -> 进工作台，由工作台强制横屏
  function comicRedirect() {
    if (embedded || !isCoarsePointer()) return;
    var path = location.pathname.replace(/\/+$/, '');
    if (path.indexOf('/comic-generator/') !== -1) return;
    if (!/\/comic-generator$/.test(path)) return;
    if (window.innerHeight <= window.innerWidth) return;
    var m = path.match(/^\/(zh|ru)\//);
    var lang = m ? '?lang=' + m[1] : '';
    location.replace(BASE + '/app' + lang + '#comic');
  }

  /* 语言切换：镜像里「English」指向 /（原本是英文首页），现在 / 会自动匹配语言，
     所以这里把 / 显式改写为 /en，并在点击时记住用户选择（cookie）。 */
  var LANG_LABELS = { 'English': 'en', '简体中文': 'zh', 'Русский': 'ru' };
  function fixLangLinks(scope) {
    scope = scope || doc;
    if (!scope.querySelectorAll) return;
    var anchors = scope.querySelectorAll('a[href="/"], a[href="' + BASE + '/"]');
    for (var i = 0; i < anchors.length; i++) {
      anchors[i].setAttribute('href', BASE + '/en');
      anchors[i].setAttribute('data-zzz-lang', 'en');
    }
    var all = scope.querySelectorAll('a');
    for (var j = 0; j < all.length; j++) {
      var label = (all[j].textContent || '').trim();
      if (LANG_LABELS[label]) all[j].setAttribute('data-zzz-lang', LANG_LABELS[label]);
    }
  }
  function rememberLangOnClick(e) {
    var el = e.target && e.target.closest ? e.target.closest('a[data-zzz-lang]') : null;
    if (!el) return;
    var lang = el.getAttribute('data-zzz-lang');
    if (!lang) return;
    try {
      doc.cookie = 'zzz_lang=' + lang + ';path=/;max-age=31536000;SameSite=Lax';
    } catch (err) {}
  }

  /* ---------- 5. 生命周期 ---------- */
  function onReady() {
    fixText(doc.body || doc);
    hideCommunity(doc);
    hideLeveling(doc);
    revealBrand();
    fixLangLinks(doc);
    fixFeedbackLinks(doc);
    fixInternalLinks(doc);
    // mailto 链接自己交给浏览器处理，别被 Next 的客户端路由接管
    doc.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href^="mailto:"]') : null;
      if (a) e.stopPropagation();
    }, true);
    // 静态托管下：站内链接一律整页跳转（Next 客户端路由会把带前缀的地址再拼一次 locale）
    if (BASE) {
      doc.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a) return;
        var h = a.getAttribute('href') || '';
        if (h.charAt(0) === '/') e.stopPropagation();
      }, true);
    }
    // 「项目来历」区块：等 React 水合完成（主线程空闲）后再插入，避免 hydration mismatch
    var originTries = 0;
    function ensureOrigin() {
      if (doc.querySelector('[data-zzz-origin]')) return;
      if (originTries > 8) return;
      originTries++;
      injectOrigin();
    }
    function scheduleOrigin() {
      if (window.requestIdleCallback) {
        window.requestIdleCallback(function () {
          ensureOrigin();
          setTimeout(ensureOrigin, 600);
        }, { timeout: 3000 });
      } else {
        setTimeout(function () { ensureOrigin(); setTimeout(ensureOrigin, 700); }, 700);
      }
    }
    if (doc.readyState === 'complete') scheduleOrigin();
    else window.addEventListener('load', scheduleOrigin, { once: true });
    doc.addEventListener('click', rememberLangOnClick, true);
    window.addEventListener('resize', revealBrand);
    legacyWorkbenchRedirect();
    comicRedirect();
    // 静态托管上 React 会因尾斜杠水合失败而整树重渲染，把我们在 head 里加的类/样式冲掉，这里持续兜底
    function reassert() {
      if (embedded && !html.classList.contains('zzz-embedded')) html.classList.add('zzz-embedded');
      ensureTheme();
    }
    setTimeout(reassert, 400);
    setTimeout(reassert, 1200);
    setTimeout(reassert, 2600);
    if (!window.MutationObserver || !doc.body) return;
    var queue = [];
    var scheduled = false;
    new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          if (added[j].nodeType === 1) queue.push(added[j]);
        }
      }
      if (!queue.length || scheduled) return;
      scheduled = true;
      requestAnimationFrame(function () {
        scheduled = false;
        var nodes = queue.splice(0, 40);
        for (var k = 0; k < nodes.length; k++) {
          try { fixText(nodes[k]); hideCommunity(nodes[k]); hideLeveling(nodes[k]); fixLangLinks(nodes[k]); fixFeedbackLinks(nodes[k]); fixInternalLinks(nodes[k]); } catch (e) {}
          reassert();
        }
      });
    }).observe(doc.body, { childList: true, subtree: true });

    var titleEl = doc.querySelector('title');
    if (titleEl) {
      new MutationObserver(function () { fixText(titleEl); })
        .observe(titleEl, { childList: true, characterData: true, subtree: true });
    }
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', onReady, { once: true });
  } else {
    onReady();
  }
})();
