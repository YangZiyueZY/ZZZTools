/**
 * 绝区零工具箱 · 文案与路径改写层（可被本地服务与静态构建复用）
 *
 * 镜像内容保持原样，出站时统一改写品牌、工具名称、反馈入口。
 * rewriteText(s, isHtml) 同时作用于 HTML、RSC 数据与 JS chunk，
 * 保证服务端渲染与客户端水合拿到的文字一致。
 */

export const CONTACT_EMAIL = 'anxueshan2022@outlook.com';

/* 反馈页已删除，统一改成邮件联系：
   1) 所有指向 /feedback（含 /zh/feedback、/ru/feedback）的链接 -> mailto
   2) 首页 / 关于页里“在这里提交反馈”“听取你的意见”这类句子改成邮箱表述
   3) 清掉原作者 Discord 联系方式（alver_418）等反馈页残留信息
   HTML、RSC 数据、JS chunk 都会被改到，保证水合前后一致。 */
/* href 只在 HTML 里改写：RSC 数据里的 Link href 若改成 mailto，
   Next 的路由会去 prefetch「/zhmailto:...」导致 404，因此数据层保持原样，
   客户端由 boot.js 在 hydration 之后修正 href，并拦截点击交给浏览器打开邮件。 */
const FEEDBACK_HREF_RULES = [
  [/\/zh\/feedback/g, 'mailto:' + CONTACT_EMAIL],
  [/\/ru\/feedback/g, 'mailto:' + CONTACT_EMAIL],
  [/\/feedback(?![\w-])/g, 'mailto:' + CONTACT_EMAIL]
];

const FEEDBACK_RULES = [
  // 2) 正文措辞
  [/如果你有任何建议或问题，我很愿意/g, '如果你有任何建议或问题，欢迎发邮件到'],
  [/听取你的意见/g, CONTACT_EMAIL],
  [/提交反馈。我很期待听到您的意见！/g, '发邮件反馈。我很期待听到您的意见！'],
  // 关于页开头那句改为指向原项目，避免把原作者的介绍安到本项目头上
  [/绝区零工具箱 是一个兴趣项目，包含多个免费的工具/g, '原项目 zenless.tools 是一个兴趣项目，包含多个免费的工具'],
  [/绝区零工具箱 is a hobby project containing various free tools/g, 'The original zenless.tools is a hobby project containing various free tools'],
  [/绝区零工具箱 — это хобби-проект, содержащий различные бесплатные инструменты/g, 'Оригинальный zenless.tools — это хобби-проект, содержащий различные бесплатные инструменты'],
  [/You can submit your feedback/g, 'You can email me at'],
  [/Вы можете оставить свой отзыв/g, 'Вы можете написать на'],
  [/я хотел бы прочесть из через/g, 'напишите на'],
  [/форму обратной связи/g, CONTACT_EMAIL],
  // 3) 反馈页残留信息（Discord 账号等）
  [/您也可以通过 Discord 联系我 \(用户名: alver_418\)。我很难回复留下电子邮件的人（可能是因为这些邮件最终被归为垃圾邮件），所以如果您希望我回复，我更希望您在那里添加我。谢谢！/g, ''],
  [/You can also reach me on Discord \(username: alver_418\)\.[^`]*?Thank you!/g, ''],
  [/Вы также можете связаться со мной в Discord \(имя пользователя: alver_418\)\.[^`]*?Спасибо!/g, ''],
  [/电子邮件、Discord 用户名等/g, '电子邮件'],
  [/Email, Discord username etc\./g, 'Email'],
  [/Электронная почта, Discord и т\.д\./g, 'Электронная почта']
];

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


/* ============================================================
   图片资源 CDN 镜像
   所有站内图片改走 cdn.bili33.top 的 GitHub 镜像（/gh/{owner}/{repo}@{branch}/{path}），
   仓库里仍保留 site/images，CDN 直接从这里取图。
   需要离线时设置环境变量 ZZZ_CDN=off 关闭。
   ============================================================ */
const ASSET_CDN = (() => {
  const v = process.env.ZZZ_CDN;
  if (v === 'off' || v === '0' || v === 'false') return '';
  return (v || 'https://cdn.bili33.top/gh/YangZiyueZY/ZZZTools@main').replace(/\/+$/, '');
})();

function rewriteImages(s) {
  if (!ASSET_CDN || s.indexOf('/images/') === -1 && s.indexOf('zenless.tools/images/') === -1) return s;
  // 原站的绝对图片地址（og:image 等）
  s = s.replace(/https?:\/\/zenless\.tools\/images\//g, ASSET_CDN + '/site/images/');
  // 站内 `/images/...`：只匹配 url 起始位置（引号、括号、空格之后）
  s = s.replace(/(["'`(])\s*\/images\//g, '$1' + ASSET_CDN + '/site/images/');
  s = s.replace(/url\(\s*\/images\//g, 'url(' + ASSET_CDN + '/site/images/');
  return s;
}

function rewriteBrand(s) {
  if (s.indexOf('zenless.tools') === -1) return s;
  return s.replace(/(^|[^/\w])zenless\.tools(?![/\w-])/g, (m, p1) => p1 + '绝区零工具箱');
}

function rewriteText(s, isHtml) {
  for (const [re, to] of TEXT_RULES) s = s.replace(re, to);
  s = rewriteBrand(s);
  for (const [re, to] of FEEDBACK_RULES) s = s.replace(re, to);
  if (isHtml) for (const [re, to] of FEEDBACK_HREF_RULES) s = s.replace(re, to);
  s = rewriteImages(s);
  return s;
}

const REWRITABLE = /^(text\/html|text\/x-component|application\/javascript|text\/javascript)/i;

function maybeRewrite(body, ctype) {
  if (!REWRITABLE.test(ctype)) return body;
  const s = body.toString('utf8');
  const out = rewriteText(s, /^text\/html/i.test(ctype));
  return out === s ? body : Buffer.from(out, 'utf8');
}

export { rewriteText, rewriteBrand, rewriteImages, TEXT_RULES, FEEDBACK_RULES, FEEDBACK_HREF_RULES, ASSET_CDN };
