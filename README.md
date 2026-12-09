# zenless.tools 三页离线 1:1 复刻（单页整合）

把 [zenless.tools](https://zenless.tools) 的三个工具页完整抓取成本地静态镜像，并在**一个页面**里用标签切换（Alt+1/2/3）：

| 标签 | 线上地址 | 本地路由 |
| --- | --- | --- |
| 聊天生成器 | https://zenless.tools/zh/chat-generator | /zh/chat-generator |
| 漫画生成器 | https://zenless.tools/zh/comic-generator | /zh/comic-generator |
| 调平计算器 | https://zenless.tools/zh/leveling-calculator | /zh/leveling-calculator |

站内可点击跳转的页面也一并镜像了（24 个 HTML 路由）：/zh、/zh/what-is-this、/zh/whats-new、/zh/feedback、/zh/comic-generator/combiner，以及无语言前缀路由（/chat-generator …）与整套 /ru/*，因此页内「菜单 / 所有工具 / 关于项目 / 反馈 / 变更日志 / 图片合并器」都不会 404。

## 运行

```bash
cd /home/kingdove/米哈游工具/zzztool
npm run serve            # = node scripts/serve.mjs 8099
# 浏览器打开 http://127.0.0.1:8099/
```

服务默认监听 `0.0.0.0`（所有网卡），局域网里的手机/平板/其它电脑可直接访问：

| 用途 | 链接 |
| --- | --- |
| 单页入口（推荐） | http://192.168.0.24:8099/ |
| 聊天生成器 | http://192.168.0.24:8099/zh/chat-generator |
| 漫画生成器 | http://192.168.0.24:8099/zh/comic-generator |
| 调平计算器 | http://192.168.0.24:8099/zh/leveling-calculator |
| 本机 | http://127.0.0.1:8099/ |

常驻方式：已注册为 systemd 用户服务 `zzz-mirror.service`（`Linger=yes`，开机/登录后自动起，崩溃自动重启）：

```bash
systemctl --user status zzz-mirror      # 看状态
systemctl --user restart zzz-mirror     # 改了镜像内容/manifest 后重启以重新加载 manifest
systemctl --user stop zzz-mirror        # 停止
systemctl --user disable --now zzz-mirror  # 取消常驻
journalctl --user -u zzz-mirror -f      # 看日志
```

只想临时跑一次、且只允许本机访问：`HOST=127.0.0.1 node scripts/serve.mjs 8099`。

必须用这个 Node 服务，不要直接双击 HTML、也不要用 python -m http.server。原因：

1. 无扩展名路由（/zh/chat-generator）要解析到 site/zh/chat-generator/index.html；
2. 带 query 的请求（Next.js 的 ?_rsc= 客户端路由数据、?v=2/3 资源变体）要按 site/__mirror_manifest.json **精确回放**，否则站内跳转会失败；
3. 静默 Cloudflare 的 /cdn-cgi/rum 信标。

## 复刻规模

| 指标 | 数值 |
| --- | --- |
| 镜像总文件 | **3713** |
| 镜像总体积 | **290 MB** |
| 图片 | **3546 个 / 281 MB**（其中漫画章节底图 comic_images_new 2738 个 / 270 MB） |
| _next 静态产物 | 58 个 / 5.1 MB（47 个 JS chunk + 11 个 woff2 字体） |
| 镜像 HTML 路由 | 24 个（zh / ru / 无前缀） |
| query URL 回放表 | 250 条（RSC prefetch + ?v= 资源变体） |
| 截图证据 | 590 张（线上 / 本地 / 像素差分） |

## 目录

```
site/                      # 站点镜像根 —— 下载下来的全部静态资源都在这里
├── index.html             # ← 单页外壳：三个工具的标签页切换器
├── zh/chat-generator/index.html
├── zh/comic-generator/index.html
├── zh/leveling-calculator/index.html
├── zh/... ru/...          # 站点其它路由
├── _next/static/          # JS chunks / CSS / 字体
├── images/                # 立绘、漫画章节图、贴纸、表情、材料图标…
└── __mirror_manifest.json # query URL → 本地文件 的回放表
scripts/
├── mirror.mjs             # Playwright 走代理镜像任意路由（含 query 抓取）
├── serve.mjs              # 静态服务器（路由解析 + manifest 回放 + 信标静默）
├── start-server.sh        # 幂等启动
├── harvest-*.mjs          # 静态资源清点 / 探测 / 下载
├── shot.mjs               # 批量截图
├── imgdiff.mjs            # 像素级差分（pixelmatch）
├── verify.mjs             # 三页终检：404 / 控制台错误 / 交互 / 与线上像素差
└── qa-*.mjs               # 单页外壳与站内跳转 QA
work/                      # 子智能体的探索脚本、截图、REPORT.md
shots/                     # 线上 / 本地 / 差分截图
```

## 单页整合方式

site/index.html 是零依赖的深色外壳：顶部三个标签（Alt+1/2/3 切换，记住上次选择）、刷新、单独打开、全屏；下面是占满视口的 iframe 舞台。

每个工具的**原页面原封不动**跑在自己的 iframe 里（同源），所以样式、交互、canvas 导出、键盘快捷键都是 1:1；切换标签不会丢状态，站内链接也照常在 iframe 内跳转。

## 抓取方式

- **动态抓取**：Playwright（Chromium）+ page.route 拦截，所有同源请求的响应体原样落盘，URL 路径即本地路径；带 query 的响应另存 __q/<sha1>_<name> 并登记 manifest。
- **静态资源穷举**：从全部 JS chunk / HTML / RSC 里抽文件名与目录字面量，做「目录 × 文件名」组合探测（3978 条），命中即下载；字体从 CSS 的 url(../media/*.woff2) 补齐。
- 全程走本机代理 http://127.0.0.1:7897；第三方（Cloudflare Insights / Sentry / 访问统计）不抓取、不落盘。

## 终检结果（本地 vs 线上）

| 页面 | 像素差 | 本地 404 | 本地控制台错误 | 交互 |
| --- | --- | --- | --- | --- |
| 聊天生成器 | **0 像素** | 0 | 0 | 7 类聊天块 / 头像选择器 / 设置 / canvas 导出全通过 |
| 漫画生成器 | **0 像素** | 0 | 0 | 角色条 67 头像 + xN 徽标 / 章节跳转 / 翻页 / 键盘 |
| 调平计算器 | **0 像素** | 0 | 0 | 67 个代理人 × 满级，670 条材料数值 0 不一致 |

子智能体更细的验证：聊天生成器 48 步 × 线上/本地 96 张截图逐对比（46 步 ≤0.14%）、canvas 导出 JPEG 与线上**字节完全相同**；漫画生成器 36 个场景 36/36 一致；调平计算器 114 张截图 102 张逐像素全同、109 张 <0.05%。

## 已知限制 / 与线上的差异

1. **尾斜杠**：本地必须用无尾斜杠 URL（/zh/chat-generator）。带尾斜杠时 Next.js 路由与 SSR 文本不一致会触发 React #418 警告（页面仍可用）。
2. 第三方统计 / 错误上报脚本不落地，页面不会发出任何外网请求。
3. 源站自身就 404 的资源（如 JS 里引用但服务器没有的 /images/unknown_material_v2.webp）保持 404，不伪造，以维持 1:1。
4. 站点自身的 bug 一并保留（漫画 S1「独家视界」重复 3 次、S1 代理人秘闻章节名错位一格等）——原样复刻，不做修复。
5. 菜单抽屉的链接在 Playwright 里点击会被覆盖层拦截（线上同样如此），属源站自身交互瑕疵，非镜像问题。

## 子智能体分工

| 成员 | 产出 |
| --- | --- |
| harvester | 3978 条探针 → 3584 个资源落盘；work/harvest/REPORT.md |
| chat-page | 48 步 × 2 状态遍历；work/chat/REPORT.md |
| comic-page | 36 场景 + 2601 张漫画图逐条校验；work/comic/REPORT.md |
| leveling-page | 67 代理人 × 670 条数值断言；work/leveling/REPORT.md |

## 截图

shots/final-*.png 单页外壳成品；shots/verify-local_*.png / verify-live_*.png / verify-diff-*.png 为终检三件套。