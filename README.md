# 绝区零工具箱（ZZZ Toolbox）

> 本项目是 [zenless.tools](https://zenless.tools) 的**二次修改版 / 开源改版**：保留原项目的聊天生成器与漫画阅读器，删除调平计算器，重做品牌与移动端交互。
> 源码仓库：<https://github.com/YangZiyueZY/ZZZTools> ，以 **AGPL-3.0** 协议开源（见 [LICENSE](LICENSE)）。
> 反馈与联系：<anxueshan2022@outlook.com>

把 [zenless.tools](https://zenless.tools) 的工具页抓成本地静态镜像，再在上面做的一层**品牌化 + 移动端优化**的外壳。
项目根目录跑一个零依赖 Node 静态服务器，局域网内手机 / 平板 / 电脑都能直接打开。

> 仓库里已包含 `site/images/`（约 281 MB 的立绘、漫画章节图等素材），克隆下来即可直接运行；素材版权归原作者与 HoYoverse 所有。

## 站点结构（层级）

\`\`\`
/                 首页（按浏览器语言自动匹配：中文 / 俄文 / 英文，可用 ?lang= 或 cookie 覆盖）
├── /zh           中文首页          ├── /ru  俄文首页          ├── /en  英文首页
├── /zh/chat-generator      聊天生成器  ── 英文 /chat-generator、俄文 /ru/chat-generator
├── /zh/comic-generator     漫画阅读器  ── 手机竖屏打开会引导到 /app 并强制横屏
├── /zh/comic-generator/combiner  图片合并器
└── /app          标签页工作台（原有 iframe 切换器搬到这里；/#chat、/#comic 自动跳转过来）
\`\`\`

- **首页语言**：\`/ \` 优先看 \`?lang=zh|ru|en\`，其次 cookie \`zzz_lang\`（页内语言切换会写它），再按 \`Accept-Language\` 取第一个能识别的语言，都不匹配兜底中文；响应带 \`Content-Language\` 与 \`Vary: Accept-Language, Cookie\`。
- **语言前缀首页保留**：\`/zh\`、\`/ru\`、\`/en\` 仍可各自直接访问，工具页也保持各自路径，不改变原有可分享链接。
- **旧链接兼容**：\`/#chat\`、\`/#comic\`、\`/?tool=comic\` 会自动跳转到 \`/app\` 对应标签；\`/zigou\` 之类不存在的路径照常 404。

| 工具 | 路由 | 说明 |
| --- | --- | --- |
| 聊天生成器 | \`/zh/chat-generator\`（\`/chat-generator\`、\`/ru/chat-generator\`） | 1:1 镜像，支持 7 类聊天块、头像、canvas 导出 |
| 漫画阅读器 | \`/zh/comic-generator\`（同上三种前缀） | 1:1 镜像；移动端竖屏打开会**自动横屏** |
| 图片合并器 | \`/zh/comic-generator/combiner\` | 漫画阅读器的子页面 |

> 调平计算器（\`/leveling-calculator\`）已按需求**整体删除**：路由文件、清单（manifest）、sitemap、所有入口链接和文案引用都已清理。

## 运行

\`\`\`bash
cd /home/kingdove/米哈游工具/zzztool
npm run serve            # = node scripts/serve.mjs 8099
# 浏览器打开 http://127.0.0.1:8099/
\`\`\`

服务默认监听 \`0.0.0.0\`，局域网手机/平板可直接访问：

**在线预览（GitHub Pages）**：<https://yangziyuezy.github.io/ZZZTools/>
> Pages 是纯静态托管，首页由 JS 按浏览器语言跳转到 `/zh`、`/ru`、`/en`；本地 Node 服务则由 `Accept-Language` 直接返回对应语言。

### 本地 / 局域网

| 用途 | 链接 |
| --- | --- |
| 首页（自动语言） | http://192.168.0.24:8099/ |
| 中文 / 俄文 / 英文首页 | /zh · /ru · /en |
| 标签页工作台 | http://192.168.0.24:8099/app |
| 聊天生成器 | http://192.168.0.24:8099/zh/chat-generator |
| 漫画阅读器 | http://192.168.0.24:8099/zh/comic-generator |
| 本机 | http://127.0.0.1:8099/ |

常驻方式：systemd 用户服务 \`zzz-mirror.service\`（\`Linger=yes\`，开机/登录后自动起，崩溃自动重启）：

\`\`\`bash
systemctl --user status zzz-mirror      # 看状态
systemctl --user restart zzz-mirror     # 改了 serve.mjs / manifest 后重启
journalctl --user -u zzz-mirror -f      # 看日志
\`\`\`

必须走这个 Node 服务，不要双击 HTML、也不要用 python -m http.server：无扩展名路由解析、带 query 的 RSC 回放、出站文案改写都在服务端完成。

## 定制层（相对原始镜像改了什么）

镜像内容本身保持抓取时的原样，定制分 5 个部分，彼此独立、可单独回退：

| 层 | 文件 | 作用 |
| --- | --- | --- |
| 工作台 | \`site/app/index.html\` | 「绝区零工具箱」标签页工作台（原挂在 \`/\`）：两个工具标签、刷新 / 单独打开 / 全屏 / 更多菜单、移动端自适应、强制横屏 |
| 首页路由 | \`scripts/serve.mjs\` 的 \`pickHomeLang\` | \`/\` 按 \`?lang\` → cookie → \`Accept-Language\` 选 \`site/{zh,ru,en}/index.html\` 返回 |
| 英文首页 | \`site/en/index.html\` | 自建静态页（镜像里的英文首页早期被覆盖，这里按同样版式重做：英文横幅图 + 英文文案 + 语言切换） |
| 运行时引导 | \`site/zzz/boot.js\` | 由 \`scripts/apply-shell.mjs\` 注入每个页面 \`<head>\` 第一行：嵌入式模式、移除社区区块与调平入口、文案兜底、移动端品牌名、漫画页强制横屏跳转 |
| 主题样式 | \`site/zzz/theme.css\` | 隐藏调平计算器入口与「很棒的社区项目」区块、嵌入式模式隐藏页面自带顶栏/页脚、移动端自适应与安全区 |
| 出站改写 | \`scripts/serve.mjs\` 的 \`rewriteText\` | 服务端统一改写 HTML / RSC / JS chunk 文案，保证 SSR 与客户端水合文字一致（无闪烁、无 hydration 报错） |
| 注入脚本 | \`scripts/apply-shell.mjs\` | 幂等：给全部 HTML 页面（首页 / 工具页 / 工作台）注入 boot.js（重复执行安全） |

### 文案替换表

| 原文 | 现文 | 范围 |
| --- | --- | --- |
| zenless.tools | 绝区零工具箱 | 标题、<title>、meta、页头、图片水印（**不改 URL**，\`https://zenless.tools/images/...\` 保持原样） |
| 漫画生成器 / Comic generator / Генератор комиксов | 漫画阅读器 / Comic Reader / Читалка комиксов | 全站文案、导航抽屉、页面标题 |
| 「包括漫画生成器、聊天生成器、调平计算器」等工具列表 | 去掉调平计算器 | 首页/关于页 meta 描述 |
| 很棒的社区项目 + 绝区零音应用 | 整块删除 | 首页 |

### 移动端适配要点

- **布局**：\`≤820px\` 顶栏改为两行（品牌 + 动作按钮 / 等宽标签），按钮 ≥42px 触控区，\`viewport-fit=cover\` + 安全区变量；横屏手机自动收窄顶栏。
- **溢出**：镜像首页的卡片图固定 \`335px\` 宽，窄屏会溢出 → 改成 \`width:100%\`（\`max-width:335px\`）。所有页面 320/360/375/390/820/844 宽度实测无横向滚动。
- **单层导航**：嵌入外壳时隐藏镜像页面自带的顶栏和页脚，避免「双层导航」挤占屏幕。
- **品牌可见**：镜像页在 <1024px 会隐藏品牌名，这里用 JS 强制显示（Tailwind 的 \`hidden!\` 在 @layer 内，普通 !important 压不住，所以走行内样式）。
- **漫画阅读器强制横屏**：
  1. 点开漫画标签时先尝试 \`requestFullscreen()\` + \`screen.orientation.lock('landscape')\`（Android Chrome 可真正转屏，并隐藏浏览器 UI）；
  2. 系统不支持（如 iOS）则退化为「CSS 旋转」：把内容区旋转 90° 并换成横屏视口尺寸（例如 803×390），页面内的媒体查询随之按横屏渲染，镜像自带的「请旋转设备」遮罩自动消失；
  3. 顶栏保持正向并收窄，右侧出现「退出横屏」按钮；设备手动转成横屏后旋转会自动解除；
  4. 手机竖屏直接访问 \`/zh/comic-generator\` 会被引导到 \`/?lang=zh#comic\`，走同样的横屏流程。

### 改了定制层之后

\`\`\`bash
node scripts/apply-shell.mjs      # 重新注入 boot.js（幂等）
systemctl --user restart zzz-mirror
\`\`\`

如果重新抓取镜像（\`npm run mirror\`），记得再跑一次 \`apply-shell.mjs\`，并确认 \`serve.mjs\` 的改写表仍然适用。

## 目录

\`\`\`
site/                      # 站点镜像根
├── app/index.html         # ← 标签页工作台（原 / 的外壳）
├── en/index.html          # ← 英文首页（自建）
├── zh/index.html          # 中文首页（/ 命中中文时返回它）
├── ru/index.html          # 俄文首页
├── zzz/boot.js            # ← 定制：运行时引导（注入到每个页面）
├── zzz/theme.css          # ← 定制：主题 / 隐藏 / 移动端样式
├── zh/chat-generator/index.html
├── zh/comic-generator/index.html
├── zh/... ru/...          # 站点其它路由
├── _next/static/          # JS chunks / CSS / 字体
├── images/                # 立绘、漫画章节图、贴纸、表情…
└── __mirror_manifest.json # query URL → 本地文件 的回放表（已剔除 leveling 条目）
scripts/
├── serve.mjs              # 静态服务器 + 出站文案改写
├── apply-shell.mjs        # 注入 boot.js 到全部镜像页面
├── mirror.mjs             # Playwright 抓取任意路由（含 query）
├── start-server.sh        # 幂等启动
├── harvest-*.mjs          # 静态资源清点 / 探测 / 下载
├── shot.mjs / imgdiff.mjs / verify.mjs   # 截图、像素差分、历史终检脚本
work/                      # 探索脚本、截图、验证输出
shots/                     # 线上 / 本地 / 差分截图
\`\`\`

## 镜像规模

| 指标 | 数值 |
| --- | --- |
| 图片 | 3546 个 / 281 MB |
| _next 静态产物 | 58 个 / 5.1 MB |
| 镜像 HTML 路由 | 21 个（原 24 个，减去三个调平计算器路由）+ 自建的 /app 与 /en |
| query URL 回放表 | 237 条（原 250 条） |

## 已知限制

1. 本地必须用无尾斜杠 URL（\`/zh/chat-generator\`），带尾斜杠会触发 React #418 警告（页面仍可用）。
2. 第三方统计 / 错误上报脚本不落地，页面不会发出外网请求。
3. 源站自身就 404 的资源保持 404，不伪造。
4. 源站自身的 bug（漫画 S1 重复、章节名错位等）原样保留。
5. 强制横屏在 iOS Safari 上只能靠 CSS 旋转（系统不允许网页锁定屏幕方向）；「退出横屏」后仍会看到镜像自带的「请旋转设备」提示，这是预期行为。
6. 图片合并器（\`/comic-generator/combiner\`）未做横屏处理，移动端竖屏仍会提示旋转。

## 项目来历

- **原项目**：<https://zenless.tools> —— 由一位来自立陶宛的开发者制作的绝区零工具集（聊天生成器、漫画阅读器、调平计算器等）。
- **本改版**：在其静态镜像之上二次修改：删除调平计算器、品牌改为「绝区零工具箱」、漫画生成器更名为漫画阅读器、新增语言自适应首页与工作台（`/app`）、重做移动端（含漫画阅读器强制横屏）、反馈页替换为邮箱。
- 「关于项目」页（`/zh/what-is-this`、`/what-is-this`、`/ru/what-is-this`）也会显示这段来历与开源信息。

## 开源与许可

- 仓库：<https://github.com/YangZiyueZY/ZZZTools>
- 许可证：**GNU Affero General Public License v3.0**（全文见 [LICENSE](LICENSE)）。你可以自由使用、修改、再分发；修改后的版本也必须以同样协议开放源码。
- 依据 AGPL-3.0 §13，通过网络提供本程序（例如在局域网里跑这个服务）时，也应向使用者提供对应源码。
- **素材归属**：`site/` 下镜像自 zenless.tools 的页面内容、游戏立绘、漫画图、字体等素材，版权归原作者与 HoYoverse 所有，**不在本项目的 AGPL 授权范围内**；本项目只对自己写的代码（`scripts/`、`site/zzz/`、`site/app/`、`site/en/`、README 等）声明许可。
- 反馈与联系：<anxueshan2022@outlook.com>

## 部署（GitHub Pages）

推送到 `main` 会自动触发 `.github/workflows/pages.yml`：

1. `actions/checkout` + `setup-node`（静态构建只用 Node 内置模块，不装依赖）
2. `BASE_PATH=/<repo>` → `node scripts/build-static.mjs` 生成 `dist/`
3. `upload-pages-artifact` + `deploy-pages` 发布

也可以本地构建预览：

```bash
node scripts/build-static.mjs              # 输出 dist/，默认 BASE_PATH=/ZZZTools
BASE_PATH= node scripts/build-static.mjs   # 部署在根域名（<user>.github.io 仓库）
```

`scripts/build-static.mjs` 会做三件事：

- 按与本地服务相同的规则改写文案（品牌、漫画阅读器、反馈邮箱）；
- 给站内绝对路径加 `BASE_PATH` 前缀，并在 HTML 里注入 `window.__ZZZ_BASE`（工作台与 boot.js 的运行时跳转都用它）；
- 生成 `/` 的语言自适应跳转页、`404.html` 与 `.nojekyll`。

> 静态托管没有服务端兜底：RSC 预取（`?_rsc=`）与 `/feedback` 重定向不可用，页面间跳转会退化成整页刷新；反馈入口本身已是 mailto 链接。

## 图片资源（CDN 镜像）

站内所有图片（/images/...）在出站改写时统一指向 GitHub 镜像 CDN，仓库里的 site/images/ 仍作为源：

    https://cdn.bili33.top/gh/YangZiyueZY/ZZZTools@main/site/images/<原路径>

规则在 scripts/rewrite.mjs 的 rewriteImages()：本地服务与 build-static 共用同一套改写，HTML、RSC 数据、JS chunk 里的图片地址都会被替换为 CDN 链接。需要离线运行时用环境变量关闭：

    ZZZ_CDN=off npm run serve     # 本地直连 site/images/

> CDN 走 jsDelivr 类镜像，缓存较久：更新仓库里的图片后，新链接可能仍命中旧缓存，可等缓存刷新或给引用加版本后缀。

## GitHub Pages 的已知限制与处理

Pages 是纯静态托管，没有服务端，因此：

- / 用 JS 按浏览器语言跳到 /zh、/ru、/en（本地服务用 Accept-Language 直接返回）；
- 站点部署在 /ZZZTools/ 子路径下：构建时给 HTML 里的绝对路径加前缀，并在运行时注入 window.__ZZZ_BASE，由 site/zzz/boot.js 给运行时生成的链接（语言抽屉、菜单等）补前缀，并把站内点击改为整页跳转，绕开 Next 客户端路由（它会把前缀和 locale 拼成 /zh/ZZZTools/... 死链）；
- RSC 预取（?_rsc=）无法命中，控制台会看到少量预取 404，不影响页面访问；
- /feedback 已改成 mailto，静态站没有该路由。

### 关于控制台的 React #418（已知、非阻断）

镜像页面是 Next.js 的 SSR 产物，按「无尾斜杠」URL 渲染；GitHub Pages 的目录 URL 一定带尾斜杠（`/ZZZTools/zh/chat-generator/`），二者不一致时 React 会打一条 #418 水合警告并在客户端重渲染。**用未经改动的原始镜像放在带尾斜杠的地址上也会复现**，属于镜像本身的限制，不影响页面显示与交互。构建时已经注入一段脚本把 pathname 归一化（去掉尾斜杠），URL 更干净，但该警告无法完全消除。本地 Node 服务按无尾斜杠提供页面，所以没有这个警告。
