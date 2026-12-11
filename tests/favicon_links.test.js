/* favicon 链接补齐与根路径兜底（favicon_links）回归测试（零依赖）：
 * node tests/favicon_links.test.js
 * 缺陷：13 个活工具页（base64toimg／dns-lookup／domain-check／
 * img-compress／img-convert／img-resize／img2base64／ip-lookup／my-ip／
 * ping／port-scan／quicksort／ssl-check）与 10 个活非工具页（login／
 * ebook_index／personal_tools／personal_files／personal_clipboard／
 * personal_transfer／transfer_guest／tool_stats／my_test_app／
 * app_detail）的模板 head 内无 rel="icon" 链接，浏览器每访回落请求
 * /favicon.ico，而 main.go 无该路由，本地与公网实测均 404，标签页与
 * 书签显示通用图标、控制台多一条报错。
 * 修法（体验打磨第 29 轮，PM 终选）：
 *  1) 23 个活模板统一补完整图标块：以 templates/json_parser.html:15-20
 *     为逐字范本（5 行 icon 链接＋theme-color #2563eb，与第 28 轮
 *     manifest theme_color 对齐），插入 head 内紧随 viewport meta 之后；
 *     单行压缩 head 的 personal_clipboard／personal_transfer／
 *     transfer_guest 插入 </head> 之前。
 *  2) main.go 在静态服务注册附近新增 GET＋HEAD 两组兜底路由（沿
 *     headNoBody 先例）：/tools/favicon.ico 与 /favicon.ico 均直出
 *     static/favicon.ico，显式 Content-Type image/x-icon；挂载形态下
 *     /tool-web/favicon.ico 经 mount 改写自动受益。
 *  3) 删除重复 define 死文件 templates/base642img.html（与
 *     base64toimg.html 同 define "base64toimg"、LoadHTMLGlob 字典序
 *     后者覆盖；HandleBase642ImgTool 无路由注册，API
 *     /tools/api/base642img 不受影响）。
 * 档位说明（PM「不动已有 icon 模板」口径）：改前活工具模板分三档——
 * 158 个仅 ico、131 个 ico＋svg、25 个完整 5 行（另 index.html 完整
 * 档）；本轮只把 13 个无 icon 的活工具页补到完整档，不做三档统一。
 * 故本测试锚定：全部活工具页 ico 恰 1 处且在 head 内（浏览器不再
 * 回落请求根路径）、完整档集合恰为 38 个工具模板（25 个既有＋13 个
 * 本轮补齐，逐字名单）＋10 个非工具白名单＋index，三档计数
 * 158／131／38 逐字锚定——删任一活模板任一 icon 行、或改名
 * static/favicon.ico，本测试须失败。
 * 第 35 轮档位重定义（apple_touch_icon_theme_color 补齐后）：289 页
 * 各补 apple-touch-icon、287 页再补 theme-color，三档数字不变、
 * 含义更新为 ico＋apple＋theme 158、ico＋svg＋apple＋theme 131
 * （含 watermark／doc-to-pdf）、完整档 38 不变；第 3 节按新形态
 * 锚定（每活页 apple 与 theme 恰 1 处），第 4 节完整档逐字名单
 * 与 isFull 等价断言逐字不动，svg／32／16 三档统一仍不做。
 * 覆盖：categories.go 推导活 Path（剔除注释行后 327 个；含注释的
 * postman 注册文本 Path 总数 328 不变）→ define 名（连字符转下划线）
 * → 模板文件唯一映射；每活模板 head 内 5 类 href 计数与 theme-color
 * 计数、无 head 外 icon 引用；23 个补齐模板逐字 6 行标签；排除清单
 * （死模板／分片）不在活推导内、base642img.html 不存在、define
 * "base64toimg" 恰 1 处；5 个图标资产存在、favicon.ico 魔数
 * 00 00 01 00、16／32／180 PNG IHDR 尺寸一致；main.go 含两组
 * favicon.ico 路由注册文本。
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

var HREFS = [
  "/tools/static/favicon.ico",
  "/tools/static/favicon.svg",
  "/tools/static/favicon-32x32.png",
  "/tools/static/favicon-16x16.png",
  "/tools/static/apple-touch-icon.png"
];
var THEME = '<meta name="theme-color" content="#2563eb">';
var BLOCK_TAGS = [
  '<link rel="icon" type="image/x-icon" href="/tools/static/favicon.ico">',
  '<link rel="icon" type="image/svg+xml" href="/tools/static/favicon.svg">',
  '<link rel="icon" type="image/png" sizes="32x32" href="/tools/static/favicon-32x32.png">',
  '<link rel="icon" type="image/png" sizes="16x16" href="/tools/static/favicon-16x16.png">',
  '<link rel="apple-touch-icon" sizes="180x180" href="/tools/static/apple-touch-icon.png">',
  THEME
];
var FIXED_TOOLS = [
  "base64toimg.html", "dns_lookup.html", "domain_check.html",
  "img_compress.html", "img_convert.html", "img_resize.html",
  "img2base64.html", "ip_lookup.html", "my_ip.html", "ping.html",
  "port_scan.html", "quicksort.html", "ssl_check.html"
];
var NON_TOOL = [
  "login.html", "ebook_index.html", "personal_tools.html",
  "personal_files.html", "personal_clipboard.html", "personal_transfer.html",
  "transfer_guest.html", "tool_stats.html", "my_test_app.html",
  "app_detail.html"
];
/* 完整档工具模板逐字名单：改前既有 25 个＋本轮补齐 13 个 */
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
var EXCLUDED = [
  "postman.html", "json_yaml.html", "url_encode.html", "xml_parser.html",
  "markdown.html", "layout.html", "seo_base.html", "home.html",
  "image_preview_modal.html", "nav.html", "base642img.html"
];

function count(h, sub) { return h.split(sub).length - 1; }
function headOf(t) {
  var i = t.indexOf("</head>");
  return i === -1 ? "" : t.slice(0, i);
}
function readTpl(f) { return fs.readFileSync(path.join(TPL_DIR, f), "utf8"); }

/* ---------- 1. Path 推导：总数 328、活注册 327 ---------- */
var GO_SRC = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf8");
var pathRe = /"\/tools\/[^"]+"/g, seen = {}, m, pathCount = 0;
while ((m = pathRe.exec(GO_SRC)) !== null) { if (!seen[m[0]]) { seen[m[0]] = true; pathCount++; } }
eq(pathCount, 328, "注册 Path 总数保持 328（含注释的 postman 注册文本）");

var activeSrc = GO_SRC.split("\n").filter(function (l) {
  return l.trim().indexOf("//") !== 0;
}).join("\n");
var liveSlugs = [];
var slugRe = /"\/tools\/([^"]+)"/g;
while ((m = slugRe.exec(activeSrc)) !== null) {
  if (liveSlugs.indexOf(m[1]) === -1) liveSlugs.push(m[1]);
}
eq(liveSlugs.length, 327, "活注册 Path 327 个（postman 注册已注释、不在活推导内）");
eq(liveSlugs.indexOf("postman"), -1, "postman 不在活推导内");

/* ---------- 2. define 名 → 模板文件唯一映射 ---------- */
var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return /\.html$/.test(f); }).sort();
var TPLS = {};
tplNames.forEach(function (f) { TPLS[f] = readTpl(f); });
var defineMap = {};
tplNames.forEach(function (f) {
  var re = /\{\{define "([^"]+)"\}\}/g, dm;
  while ((dm = re.exec(TPLS[f])) !== null) {
    if (!defineMap[dm[1]]) defineMap[dm[1]] = [];
    defineMap[dm[1]].push(f);
  }
});
var liveFiles = [];
liveSlugs.forEach(function (slug) {
  var name = slug.replace(/-/g, "_");
  var files = defineMap[name] || [];
  eq(files.length, 1, "活工具 " + slug + " 的 define " + name + " 恰映射 1 个模板文件（实得 " + files.join("、") + "）");
  if (files.length === 1) liveFiles.push(files[0]);
});
eq(liveFiles.length, 327, "活工具模板映射 327 个文件");

/* ---------- 3. 每活模板：ico／apple／theme 恰 1 处在 head 内，其余 0/1 且无 head 外引用 ----------
 * 第 35 轮档位重定义：ico＋apple＋theme 158、ico＋svg＋apple＋theme 131、完整档 38。 */
var tierIcoAppleTheme = 0, tierIcoSvgAppleTheme = 0, tierFull = 0, tierOther = [];
liveFiles.forEach(function (f) {
  var t = TPLS[f], head = headOf(t);
  ok(head !== "", f + " 含 </head>");
  var c = HREFS.map(function (h) { return count(head, h); });
  var tc = count(head, THEME);
  eq(c[0], 1, f + " head 内 favicon.ico 恰 1 处");
  c.forEach(function (n, i) {
    ok(n === 0 || n === 1, f + " head 内 " + HREFS[i] + " 至多 1 处（实得 " + n + "）");
    eq(count(t, HREFS[i]), n, f + " 全文 " + HREFS[i] + " 与 head 内计数一致（无 head 外引用）");
  });
  eq(c[4], 1, f + " head 内 apple-touch-icon 恰 1 处（第 35 轮补齐）");
  eq(tc, 1, f + " head 内 theme-color #2563eb 恰 1 处（第 35 轮补齐）");
  eq(count(t, THEME), tc, f + " 全文 theme-color 与 head 内计数一致");
  if (c[0] === 1 && c[1] === 0 && c[2] === 0 && c[3] === 0 && c[4] === 1 && tc === 1) tierIcoAppleTheme++;
  else if (c[0] === 1 && c[1] === 1 && c[2] === 0 && c[3] === 0 && c[4] === 1 && tc === 1) tierIcoSvgAppleTheme++;
  else if (c[0] === 1 && c[1] === 1 && c[2] === 1 && c[3] === 1 && c[4] === 1 && tc === 1) tierFull++;
  else tierOther.push(f);
});
eq(tierOther.length, 0, "活工具模板无三档外形态（" + tierOther.join("、") + "）");
eq(tierIcoAppleTheme, 158, "ico＋apple＋theme 档 158 个（第 35 轮重定义，改前仅 ico 档）");
eq(tierIcoSvgAppleTheme, 131, "ico＋svg＋apple＋theme 档 131 个（第 35 轮重定义，改前 ico＋svg 档）");
eq(tierFull, 38, "完整档 38 个（既有 25＋第 29 轮补齐 13，第 35 轮不变）");

/* ---------- 4. 完整档逐字名单与逐字标签 ---------- */
var fullSet = {};
FULL_TOOLS.forEach(function (f) { fullSet[f] = true; });
liveFiles.forEach(function (f) {
  var head = headOf(TPLS[f]);
  var isFull = HREFS.every(function (h) { return count(head, h) === 1; }) && count(head, THEME) === 1;
  eq(isFull, !!fullSet[f], f + " 完整档归属与逐字名单一致");
});
FIXED_TOOLS.forEach(function (f) {
  ok(liveFiles.indexOf(f) !== -1, "本轮补齐工具模板在活推导内：" + f);
});
FIXED_TOOLS.concat(NON_TOOL).forEach(function (f) {
  var head = headOf(TPLS[f] || "");
  BLOCK_TAGS.forEach(function (tag) {
    eq(count(head, tag), 1, f + " head 内逐字标签恰 1 处：" + tag);
  });
});
/* 范本与首页回归：json_parser／index 完整档逐字标签 */
["json_parser.html", "index.html"].forEach(function (f) {
  var head = headOf(TPLS[f]);
  BLOCK_TAGS.forEach(function (tag) {
    eq(count(head, tag), 1, f + " head 内逐字标签恰 1 处：" + tag);
  });
});

/* ---------- 5. 非工具白名单与排除清单 ---------- */
NON_TOOL.forEach(function (f) {
  ok(fs.existsSync(path.join(TPL_DIR, f)), "非工具活模板存在：" + f);
  eq(liveFiles.indexOf(f), -1, "非工具活模板不在工具活推导内：" + f);
});
EXCLUDED.forEach(function (f) {
  eq(liveFiles.indexOf(f), -1, "排除清单模板不在活推导内：" + f);
});
eq(fs.existsSync(path.join(TPL_DIR, "base642img.html")), false, "base642img.html 已删除");
var base64Defines = 0;
tplNames.forEach(function (f) { base64Defines += count(TPLS[f], '{{define "base64toimg"}}'); });
eq(base64Defines, 1, '全仓 define "base64toimg" 恰 1 处');
eq((defineMap["base64toimg"] || []).join(","), "base64toimg.html", 'define "base64toimg" 映射 base64toimg.html');

/* ---------- 6. 图标资产：存在性、魔数与 IHDR ---------- */
function readIHDR(buf) {
  var sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (var i = 0; i < 8; i++) { if (buf[i] !== sig[i]) return null; }
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
var icoPath = path.join(ROOT, "static", "favicon.ico");
ok(fs.existsSync(icoPath), "static/favicon.ico 存在");
if (fs.existsSync(icoPath)) {
  var ico = fs.readFileSync(icoPath);
  ok(ico.length > 0, "favicon.ico 非空（实得 " + ico.length + " 字节）");
  eq(ico.slice(0, 4).toString("hex"), "00000100", "favicon.ico 魔数 00 00 01 00");
}
var svgPath = path.join(ROOT, "static", "favicon.svg");
ok(fs.existsSync(svgPath), "static/favicon.svg 存在");
if (fs.existsSync(svgPath)) {
  ok(fs.readFileSync(svgPath, "utf8").indexOf("<svg") !== -1, "favicon.svg 含 <svg");
}
[["favicon-16x16.png", 16], ["favicon-32x32.png", 32], ["apple-touch-icon.png", 180]].forEach(function (pair) {
  var p = path.join(ROOT, "static", pair[0]);
  ok(fs.existsSync(p), "static/" + pair[0] + " 存在");
  if (!fs.existsSync(p)) return;
  var ihdr = readIHDR(fs.readFileSync(p));
  ok(ihdr !== null, pair[0] + " PNG 签名与 IHDR 可读");
  if (ihdr) {
    eq(ihdr.width, pair[1], pair[0] + " IHDR 宽 " + pair[1]);
    eq(ihdr.height, pair[1], pair[0] + " IHDR 高 " + pair[1]);
  }
});

/* ---------- 7. main.go 兜底路由注册文本 ---------- */
var MAIN_SRC = fs.readFileSync(path.join(ROOT, "main.go"), "utf8");
['router.GET("/tools/favicon.ico"', 'router.HEAD("/tools/favicon.ico"',
 'router.GET("/favicon.ico"', 'router.HEAD("/favicon.ico"',
 '"image/x-icon"', '"./static/favicon.ico"'].forEach(function (s) {
  ok(MAIN_SRC.indexOf(s) !== -1, "main.go 含 " + s);
});

console.log("PASS " + pass + " / FAIL " + fail);
if (fail > 0) process.exit(1);
