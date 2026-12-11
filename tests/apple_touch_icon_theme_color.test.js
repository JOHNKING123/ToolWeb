/* apple-touch-icon 与 theme-color 全站补齐（apple_touch_icon_theme_color）回归测试（零依赖）：
 * node tests/apple_touch_icon_theme_color.test.js
 * 缺陷：327 个活工具页中仅 38 页带 apple-touch-icon、289 页缺失，
 * 40 页带 theme-color #2563eb、287 页缺失（两项同缺 287 页，
 * watermark／doc-to-pdf 两页已有 theme-color 只缺 apple-touch-icon）。
 * iOS 添加到主屏幕时 289 页无品牌图标、退化为页面截图，287 页移动端
 * 浏览器地址栏／状态栏无品牌主题色，为 head 呈现链
 * （manifest→favicon→canonical→og→JSON-LD）最后一项。
 * 修法（体验打磨第 35 轮，PM 终选）：289 页各在 head 内最后一条
 * rel="icon" 行之后纯插入逐字 apple-touch-icon 行，287 页再插入
 * 逐字 theme-color 行（apple 在前、theme 在后，缩进随本页既有
 * icon 行 4 或 0 空格）；watermark／doc-to-pdf 只在 svg 行与既有
 * theme-color 行之间插入 apple 一行。合计 +576 行、删 0 行，既有
 * 行逐字不动；38 页完整档、index 与非工具模板 head 不动，
 * svg／32／16 三档统一维持第 29 轮口径不做。
 * 覆盖：categories.go 未注释 Path 推导 327 个活页（含三处异 slug
 * 映射 modbus_frame_tool／register_bitfield_editor／
 * model_3d_viewer），每页 head 内 apple 与 theme 逐字标签恰 1 处
 * 且全文计数与 head 内相等；顺序锚点（apple 在最后一条 rel="icon"
 * 之后、theme 在 apple 之后、两行均在 </head> 之前、独立成行且
 * 缩进随既有 icon 行）；38 页完整档名单逐字锚定且 6 行图标块
 * 计数不变；watermark／doc-to-pdf 逐字锚定为改前已有 theme、
 * 本轮只补 apple 的两页；新档位 ico＋apple＋theme 158、
 * ico＋svg＋apple＋theme 131、完整档 38；资产
 * static/apple-touch-icon.png 10,867 字节、PNG IHDR 180×180，
 * theme 值与 static/site.webmanifest 的 theme_color 对齐；
 * 全仓 templates 349 个文件、rel="apple-touch-icon" 出现 339 次
 * （改前 50＋289）、name="theme-color" 出现 339 次（改前 52＋287；
 * 逐字标签各 338 处，差 1 处为 base.html 的 icons/ 路径与
 * #ffffff 变体，本轮不动）；postman 留档模板不在活页集且两项
 * 仍 0；未注释 Path 327、sitemap <loc> 329＝327＋2 口径不变
 * （sitemap 实数沿用 seo_routes 锚点，本测试不起服务）。
 * 回退验证：删任一 289 页 apple 行、改任一 287 页 theme 值一字、
 * 把任一 289 页 apple 行移到 body，本测试均须失败。
 */
"use strict";
var fs = require("fs");
var path = require("path");

var pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; }
  else { fail++; console.error("FAIL:", name); }
}
function eq(a, b, name) { ok(a === b, name + "（期望 " + JSON.stringify(b) + "，实得 " + JSON.stringify(a) + "）"); }

var ROOT = path.join(__dirname, "..");
var TPL_DIR = path.join(ROOT, "templates");

var APPLE = '<link rel="apple-touch-icon" sizes="180x180" href="/tools/static/apple-touch-icon.png">';
var THEME = '<meta name="theme-color" content="#2563eb">';
var BLOCK_TAGS = [
  '<link rel="icon" type="image/x-icon" href="/tools/static/favicon.ico">',
  '<link rel="icon" type="image/svg+xml" href="/tools/static/favicon.svg">',
  '<link rel="icon" type="image/png" sizes="32x32" href="/tools/static/favicon-32x32.png">',
  '<link rel="icon" type="image/png" sizes="16x16" href="/tools/static/favicon-16x16.png">',
  APPLE,
  THEME
];
/* 完整档 38 个工具模板逐字名单（与 favicon_links FULL_TOOLS 一致，本轮 head 不动） */
var FULL_TOOLS = [
  "barcode_generator.html", "base64.html", "base64toimg.html",
  "calendar.html", "cron_parser.html", "dial_code_lookup.html",
  "dns_lookup.html", "domain_check.html", "er_diagram_generator.html",
  "gcode_viewer.html", "hanzi_stroke_order.html", "img2base64.html",
  "img_compress.html", "img_convert.html", "img_resize.html",
  "ip_lookup.html", "json_graph_viewer.html", "json_parser.html",
  "json_yaml_converter.html", "jwt_parser.html", "markdown_preview.html",
  "my_ip.html", "ping.html", "pinyin_converter.html", "port_scan.html",
  "qrcode.html", "quicksort.html", "regex_explainer.html",
  "regex_tester.html", "roman_numeral_converter.html", "shell_explainer.html",
  "shorturl.html", "sql_formatter.html", "ssl_check.html", "text_diff.html",
  "traditional_simplified_converter.html", "url_codec.html",
  "xml_formatter.html"
];
/* 改前已有 theme-color、本轮只补 apple 的两页（slug 逐字锚定） */
var THEME_PREEXISTING = ["watermark", "doc-to-pdf"];
/* 文件名异于 slug 的三处 define 映射 */
var ALIAS_FILES = {
  "modbus-frame": "modbus_frame_tool.html",
  "register-bitfield": "register_bitfield_editor.html",
  "3d-model-viewer": "model_3d_viewer.html"
};

function count(h, sub) { return h.split(sub).length - 1; }
function headOf(t) {
  var i = t.indexOf("</head>");
  return i === -1 ? "" : t.slice(0, i);
}
function indentOf(line) {
  var m = /^[ ]*/.exec(line);
  return m ? m[0] : "";
}

/* ---------- 1. Path 推导：活注册 327、define 唯一映射 ---------- */
var GO_SRC = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf8");
var activeSrc = GO_SRC.split("\n").filter(function (l) {
  return l.trim().indexOf("//") !== 0;
}).join("\n");
var slugRe = /"\/tools\/([^"]+)"/g, m;
var liveSlugs = [];
while ((m = slugRe.exec(activeSrc)) !== null) {
  if (liveSlugs.indexOf(m[1]) === -1) liveSlugs.push(m[1]);
}
eq(liveSlugs.length, 327, "活注册 Path 327 个（postman 注册已注释、不在活推导内）");
eq(liveSlugs.indexOf("postman"), -1, "postman 不在活页推导集内");
eq(liveSlugs.length + 2, 329, "sitemap <loc> 口径 329＝327 活页＋首页＋索引（实数见 seo_routes）");

var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return /\.html$/.test(f); }).sort();
eq(tplNames.length, 349, "模板文件 349 个");
var TPLS = {};
tplNames.forEach(function (f) { TPLS[f] = fs.readFileSync(path.join(TPL_DIR, f), "utf8"); });
var defineMap = {};
tplNames.forEach(function (f) {
  var re = /\{\{define "([^"]+)"\}\}/g, dm;
  while ((dm = re.exec(TPLS[f])) !== null) {
    if (!defineMap[dm[1]]) defineMap[dm[1]] = [];
    defineMap[dm[1]].push(f);
  }
});
var slugFile = {}, liveFiles = [];
liveSlugs.forEach(function (slug) {
  var name = slug.replace(/-/g, "_");
  var files = defineMap[name] || [];
  eq(files.length, 1, "工具 " + slug + " 的 define " + name + " 恰映射 1 个模板文件（实得 " + files.join("、") + "）");
  if (files.length === 1) { slugFile[slug] = files[0]; liveFiles.push(files[0]); }
});
eq(liveFiles.length, 327, "活工具模板映射 327 个文件");
Object.keys(ALIAS_FILES).forEach(function (slug) {
  eq(slugFile[slug], ALIAS_FILES[slug], "文件名异 slug 映射：" + slug + " → " + ALIAS_FILES[slug]);
});

/* ---------- 2. 名单锚点：完整档 38、只补 apple 两页 ---------- */
eq(FULL_TOOLS.length, 38, "完整档名单 38 个");
var fullSet = {};
FULL_TOOLS.forEach(function (f) {
  eq(!!fullSet[f], false, "完整档名单无重复：" + f);
  fullSet[f] = true;
  ok(liveFiles.indexOf(f) !== -1, "完整档模板在活推导内：" + f);
});
eq(THEME_PREEXISTING.length, 2, "只补 apple 名单 2 页");
THEME_PREEXISTING.forEach(function (slug) {
  ok(liveSlugs.indexOf(slug) !== -1, "只补 apple 页在 327 活页内：" + slug);
  eq(!!fullSet[slugFile[slug]], false, "只补 apple 页不在完整档内：" + slug);
});
eq(slugFile["watermark"], "watermark.html", "watermark 映射 watermark.html");
eq(slugFile["doc-to-pdf"], "doc_to_pdf.html", "doc-to-pdf 映射 doc_to_pdf.html");

/* ---------- 3. 327 活页：两标签恰 1、顺序、独立成行、档位 ---------- */
var tierIcoAppleTheme = 0, tierIcoSvgAppleTheme = 0, tierFull = 0, tierOther = [];
liveSlugs.forEach(function (slug) {
  var f = slugFile[slug];
  if (!f) return;
  var t = TPLS[f], head = headOf(t);
  ok(head !== "", f + " 含 </head>");
  eq(count(head, APPLE), 1, slug + "（" + f + "）head 内 apple-touch-icon 逐字标签恰 1 处");
  eq(count(t, APPLE), 1, slug + " 全文 apple-touch-icon 逐字标签恰 1 处（无 head 外引用）");
  eq(count(head, THEME), 1, slug + "（" + f + "）head 内 theme-color 逐字标签恰 1 处");
  eq(count(t, THEME), 1, slug + " 全文 theme-color 逐字标签恰 1 处（无 head 外引用）");
  eq(count(t, 'rel="apple-touch-icon"'), 1, slug + " apple-touch-icon 引用总数恰 1");
  eq(count(t, 'name="theme-color"'), 1, slug + " theme-color 引用总数恰 1");

  var lastIcon = head.lastIndexOf('rel="icon"');
  var appleIdx = head.indexOf(APPLE);
  var themeIdx = head.indexOf(THEME);
  ok(lastIcon !== -1, slug + " head 内有 rel=\"icon\" 行");
  ok(appleIdx > lastIcon, slug + " apple-touch-icon 在最后一条 rel=\"icon\" 之后");
  ok(themeIdx > appleIdx, slug + " theme-color 在 apple-touch-icon 之后");

  var lines = t.split("\n");
  var headEndLine = -1, appleLine = -1, themeLine = -1, lastIconLine = -1, i;
  for (i = 0; i < lines.length; i++) {
    if (lines[i].indexOf("</head>") !== -1) { headEndLine = i; break; }
  }
  for (i = 0; i < headEndLine; i++) {
    if (lines[i].indexOf('rel="icon"') !== -1) lastIconLine = i;
    if (lines[i].indexOf(APPLE) !== -1) appleLine = i;
    if (lines[i].indexOf(THEME) !== -1) themeLine = i;
  }
  ok(appleLine !== -1 && appleLine < headEndLine, slug + " apple 行在 </head> 之前");
  ok(themeLine !== -1 && themeLine < headEndLine, slug + " theme 行在 </head> 之前");
  if (appleLine !== -1) {
    eq(lines[appleLine].trim(), APPLE, slug + " apple 独立成行");
    eq(indentOf(lines[appleLine]), indentOf(lines[lastIconLine]), slug + " apple 缩进随既有 icon 行");
  }
  if (themeLine !== -1) {
    eq(lines[themeLine].trim(), THEME, slug + " theme 独立成行");
    eq(indentOf(lines[themeLine]), indentOf(lines[lastIconLine]), slug + " theme 缩进随既有 icon 行");
  }
  ok(appleLine > lastIconLine, slug + " apple 行在最后一条 icon 行之后");
  ok(themeLine > appleLine, slug + " theme 行在 apple 行之后");

  var cIco = count(head, "/tools/static/favicon.ico");
  var cSvg = count(head, "/tools/static/favicon.svg");
  var c32 = count(head, "/tools/static/favicon-32x32.png");
  var c16 = count(head, "/tools/static/favicon-16x16.png");
  if (cIco === 1 && cSvg === 0 && c32 === 0 && c16 === 0) tierIcoAppleTheme++;
  else if (cIco === 1 && cSvg === 1 && c32 === 0 && c16 === 0) tierIcoSvgAppleTheme++;
  else if (cIco === 1 && cSvg === 1 && c32 === 1 && c16 === 1) tierFull++;
  else tierOther.push(f);
});
eq(tierOther.length, 0, "活工具模板无三档外形态（" + tierOther.join("、") + "）");
eq(tierIcoAppleTheme, 158, "ico＋apple＋theme 档 158 个（改前仅 ico 档）");
eq(tierIcoSvgAppleTheme, 131, "ico＋svg＋apple＋theme 档 131 个（改前 ico＋svg 档，含 watermark／doc-to-pdf）");
eq(tierFull, 38, "完整档 38 个（本轮不动）");
eq(158 + 131 + 38, 327, "三档合计 327");

/* ---------- 4. 完整档 6 行块不变与只补 apple 两页形态 ---------- */
FULL_TOOLS.forEach(function (f) {
  var head = headOf(TPLS[f]);
  BLOCK_TAGS.forEach(function (tag) {
    eq(count(head, tag), 1, f + " head 内完整档逐字标签恰 1 处：" + tag);
  });
});
THEME_PREEXISTING.forEach(function (slug) {
  var f = slugFile[slug], head = headOf(TPLS[f]);
  eq(count(head, "/tools/static/favicon.svg"), 1, slug + " svg 图标在位（只补 apple 形态）");
  eq(count(head, "/tools/static/favicon-32x32.png"), 0, slug + " 无 32 图标（非完整档）");
  eq(count(head, "/tools/static/favicon-16x16.png"), 0, slug + " 无 16 图标（非完整档）");
  var svgIdx = head.indexOf("/tools/static/favicon.svg");
  var appleIdx = head.indexOf(APPLE);
  var themeIdx = head.indexOf(THEME);
  ok(svgIdx < appleIdx && appleIdx < themeIdx, slug + " apple 位于 svg 行与既有 theme 行之间");
});

/* ---------- 5. 资产与 manifest 对齐 ---------- */
var assetPath = path.join(ROOT, "static", "apple-touch-icon.png");
ok(fs.existsSync(assetPath), "static/apple-touch-icon.png 存在");
if (fs.existsSync(assetPath)) {
  var buf = fs.readFileSync(assetPath);
  eq(buf.length, 10867, "apple-touch-icon.png 字节数 10,867");
  var sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  var sigOk = sig.every(function (b, i) { return buf[i] === b; });
  ok(sigOk, "apple-touch-icon.png PNG 签名正确");
  eq(buf.toString("ascii", 12, 16), "IHDR", "apple-touch-icon.png 含 IHDR");
  eq(buf.readUInt32BE(16), 180, "apple-touch-icon.png IHDR 宽 180");
  eq(buf.readUInt32BE(20), 180, "apple-touch-icon.png IHDR 高 180");
}
var manifest = fs.readFileSync(path.join(ROOT, "static", "site.webmanifest"), "utf8");
ok(manifest.indexOf('"theme_color": "#2563eb"') !== -1, "site.webmanifest theme_color 为 #2563eb（与 theme-color 标签对齐）");

/* ---------- 6. 全仓计数与 postman 留档 ---------- */
var relAppleTotal = 0, themeNameTotal = 0, exactAppleTotal = 0, exactThemeTotal = 0;
tplNames.forEach(function (f) {
  relAppleTotal += count(TPLS[f], 'rel="apple-touch-icon"');
  themeNameTotal += count(TPLS[f], 'name="theme-color"');
  exactAppleTotal += count(TPLS[f], APPLE);
  exactThemeTotal += count(TPLS[f], THEME);
});
eq(relAppleTotal, 339, "全仓 rel=\"apple-touch-icon\" 出现 339 次（改前 50＋289）");
eq(themeNameTotal, 339, "全仓 name=\"theme-color\" 出现 339 次（改前 52＋287）");
eq(exactAppleTotal, 338, "全仓 apple 逐字标签 338 处（327 活页＋10 非工具＋index）");
eq(exactThemeTotal, 338, "全仓 theme 逐字标签 338 处（327 活页＋10 非工具＋index）");
eq(count(TPLS["base.html"] || "", 'href="/tools/static/icons/apple-touch-icon.png"'), 1,
  "base.html apple 变体 1 处（icons/ 路径，本轮不动，339 与 338 之差）");
eq(count(TPLS["base.html"] || "", '<meta name="theme-color" content="#ffffff">'), 1,
  "base.html theme 变体 1 处（#ffffff，本轮不动，339 与 338 之差）");
eq(liveFiles.indexOf("postman.html"), -1, "postman 模板不在活推导内");
eq(count(TPLS["postman.html"] || "", 'rel="apple-touch-icon"'), 0, "postman 留档模板 apple 仍 0");
eq(count(TPLS["postman.html"] || "", 'name="theme-color"'), 0, "postman 留档模板 theme 仍 0");

console.log("apple_touch_icon_theme_color: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
