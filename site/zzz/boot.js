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

  /* ---------- 1. 主题样式 ---------- */
  function ensureTheme() {
    if (doc.querySelector('link[data-zzz-theme]')) return;
    var link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/zzz/theme.css';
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
    location.replace('/app' + lang + '#' + tool);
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
    location.replace('/app' + lang + '#comic');
  }

  /* 语言切换：镜像里「English」指向 /（原本是英文首页），现在 / 会自动匹配语言，
     所以这里把 / 显式改写为 /en，并在点击时记住用户选择（cookie）。 */
  var LANG_LABELS = { 'English': 'en', '简体中文': 'zh', 'Русский': 'ru' };
  function fixLangLinks(scope) {
    scope = scope || doc;
    if (!scope.querySelectorAll) return;
    var anchors = scope.querySelectorAll('a[href="/"]');
    for (var i = 0; i < anchors.length; i++) {
      anchors[i].setAttribute('href', '/en');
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
    doc.addEventListener('click', rememberLangOnClick, true);
    window.addEventListener('resize', revealBrand);
    legacyWorkbenchRedirect();
    comicRedirect();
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
          try { fixText(nodes[k]); hideCommunity(nodes[k]); hideLeveling(nodes[k]); fixLangLinks(nodes[k]); } catch (e) {}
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
