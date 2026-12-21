/* canonical／og:url 域名统一与补齐（canonical_domain）回归测试（零依赖）：
 * node tests/canonical_domain.test.js
 * 缺陷：349 个模板中 301 个带 canonical 且全部指向旧域名（与实际服务
 * 域名 www.it-tool.eu.cc 不一致），og:url 209 处、JSON-LD "url" 301 处
 * 同为旧域名，模板内旧域名引用共 815 处／301 文件；挂载改写只换路径
 * 不换域名，公网渲染拼出不存在的 URL（如 /tool-web/aes 的 canonical
 * 为旧域名＋/tool-web/aes），297 个活工具页的搜索引擎规范 URL 与社交
 * 分享 URL 全站错位。另有 28 页 canonical 与 og:url 双缺（重复收录
 * 风险），首页 JSON-LD SearchAction target 指向旧域名 /search、微数据
 * target 为占位域名，而站内真实搜索路由 /tools/search（与 /search
 * 共用 handleSearch、参数 q）在位。
 * 修法（体验打磨第 30 轮，PM 终选）：
 *  1) templates/ 301 文件旧域名机械替换为 www.it-tool.eu.cc，路径
 *     逐字不动（canonical 路径与注册 Path 本就逐一对应，仅
 *     modbus-frame／register-bitfield／3d-model-viewer 三处文件名
 *     异于 slug、路径正确）；tests/ 135 文件同字面量同步替换
 *     （含转义正则形态；seo_routes 的「sitemap 无旧域名」负向锚点
 *     以字符串拼接保留语义，不留字面量）。
 *  2) 28 页双缺各补 canonical＋og:url 两行（postman 同补，其注册
 *     注释与 404 留档不变；28 页 JSON-LD 全块补齐记附记、不扩围）。
 *  3) 首页两处 SearchAction target 改真实搜索 URL
 *     https://www.it-tool.eu.cc/tools/search?q={search_term_string}
 *     与 ?q={query-input}（/tools/search 形态经挂载改写后 dev 为
 *     /tool-web/search、生产为 /tools/search，双形态可达）。
 *  4) static/js/launch_checklist.js 生成报告页脚 URL 换域名；
 *     tools/sitemap.go 注释去旧域名字面量（生成逻辑本就 host 派生）。
 * 口径说明（PM「28 页补 canonical＋og:url」与验收「每页 og:url 恰
 * 1 处」互斥，开发轮按验收锚点执行）：实测另有 92 页有 canonical
 * 无 og:url，本轮一并各补 og:url 1 行（插入 canonical 行之后，文件
 * 集仍在 301 个域名替换文件之内、不扩文件面）；208 页改前双全。
 * JSON-LD 例外：my_test_app.html 的 "url" 为模板变量
 * {{ .CurrentURL }}（运行时按请求派生、非写死域名），本测试将其
 * 锚定为唯一模板化例外，其余 301 处字面 url 均须以新域名开头。
 * 覆盖：categories.go 推导 328 个 Path（含注释的 postman 注册文本）
 * → define 映射（含三处文件名异 slug）→每页 canonical／og:url
 * 逐字标签 head 内恰 1 处、全文恰 1 处；index 专项；templates／
 * static／tests 全文零旧域名、零占位域名（本文件以拼接构造被禁
 * 字符串，扫描含自身）；ld+json url 前缀；搜索路由文本；Path 328。
 * 回退验证：把任一模板 canonical 域名改回旧域名、或删任一补齐页
 * og:url，本测试须失败。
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
var DOMAIN = "www.it-tool.eu.cc";
var OLD_DOMAIN = "johnking" + "zcq123";
var PLACEHOLDER = "your" + "website.com";

/* 28 页双缺补齐名单（PM 推导，逐字锚定） */
var FIXED_BOTH = [
  "xml-formatter", "sql-formatter", "url-codec", "qrcode",
  "barcode-generator", "shorturl", "postman", "regex-tester",
  "cron-parser", "calendar", "quicksort", "text-diff",
  "markdown-preview", "json-yaml-converter", "watermark", "img-convert",
  "img-compress", "img-resize", "img2base64", "base64toimg",
  "doc-to-pdf", "domain-check", "ip-lookup", "my-ip",
  "port-scan", "ping", "dns-lookup", "ssl-check"
];
/* 92 页有 canonical 无 og:url 补齐名单（开发轮实测，逐字锚定） */
var FIXED_OG_ONLY = [
  "json-parser", "json-schema-validator", "json-semantic-diff", "base64",
  "html-entities", "mermaid-diagram-renderer", "jwt-parser", "timestamp",
  "timezone-converter", "uuid-generator", "color-converter",
  "css-gradient-generator", "chmod-calculator", "favicon-generator",
  "base-converter", "code-minifier", "curl-to-requests",
  "text-privacy-masker", "text-tools", "gbt7714-reference-generator",
  "markdown-to-word", "font-license-check", "csv-json", "3d-model-viewer",
  "json-to-types", "heic-convert", "img-target-kb", "img-mosaic",
  "image-annotator", "img-stitch", "exif-strip", "image-steganography",
  "pixel-art-converter", "pindou-blueprint", "img-retro-filter",
  "cross-stitch-pattern", "youtube-thumbnail-downloader",
  "screenshot-3d-mockup", "url-note-share", "pdf-merge-split",
  "document-diff", "pdf-to-image", "pdf-watermark", "pdf-sign",
  "ocr-image-text", "images-to-pdf", "pdf-annotate",
  "pdf-metadata-cleaner", "pdf-form-maker", "pdf-manage", "pdf-encrypt",
  "pdf-compress", "pdf-to-word", "docx-repair", "pdf-to-ppt",
  "image-to-excel", "pdf-to-word-batch", "ocr-batch", "markdown-to-excel",
  "subnet-calculator", "md5", "sha1", "sha256", "aes", "des", "rsa",
  "password-generator", "ai-token-counter", "ai-text-cleaner",
  "unit-converter", "relationship-calculator", "random-decision",
  "fancy-fonts", "nine-grid", "mind-map", "aa-bill-splitter",
  "online-piano", "sheet-split", "sheet-merge", "score-stats",
  "chart-generator", "serp-snippet-preview", "og-card-preview",
  "robots-txt-generator", "resume-checker", "mail-signature-generator",
  "math-worksheet-generator", "pet-weight-tracker", "audio-trimmer",
  "voice-recorder", "video-to-audio", "lossless-audio-checker"
];
/* 文件名异于 slug 的三处 define 映射（canonical 路径为注册 Path） */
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
function canonTag(slug) { return '<link rel="canonical" href="https://' + DOMAIN + "/tools/" + slug + '">'; }
function ogTag(slug) { return '<meta property="og:url" content="https://' + DOMAIN + "/tools/" + slug + '">'; }

/* ---------- 1. Path 推导：总数 328、活注册 327 ---------- */
var GO_SRC = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf8");
var allSlugs = [];
var slugRe = /"\/tools\/([^"]+)"/g, m;
while ((m = slugRe.exec(GO_SRC)) !== null) {
  if (allSlugs.indexOf(m[1]) === -1) allSlugs.push(m[1]);
}
eq(allSlugs.length, 328, "注册 Path 总数保持 328（含注释的 postman 注册文本）");
var activeSrc = GO_SRC.split("\n").filter(function (l) {
  return l.trim().indexOf("//") !== 0;
}).join("\n");
var liveSlugs = [];
while ((m = slugRe.exec(activeSrc)) !== null) {
  if (liveSlugs.indexOf(m[1]) === -1) liveSlugs.push(m[1]);
}
eq(liveSlugs.length, 327, "活注册 Path 327 个（postman 注册已注释）");
eq(allSlugs.indexOf("postman") !== -1, true, "postman 在 328 推导内（模板同补 canonical／og）");

/* ---------- 2. define 名 → 模板文件唯一映射 ---------- */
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
var slugFile = {};
allSlugs.forEach(function (slug) {
  var name = slug.replace(/-/g, "_");
  var files = defineMap[name] || [];
  eq(files.length, 1, "工具 " + slug + " 的 define " + name + " 恰映射 1 个模板文件（实得 " + files.join("、") + "）");
  if (files.length === 1) slugFile[slug] = files[0];
});
Object.keys(ALIAS_FILES).forEach(function (slug) {
  eq(slugFile[slug], ALIAS_FILES[slug], "文件名异 slug 映射：" + slug + " → " + ALIAS_FILES[slug]);
});

/* ---------- 3. 每页 canonical／og:url 逐字恰 1 处且在 head 内 ---------- */
var totalCanon = 0, totalOg = 0;
tplNames.forEach(function (f) {
  totalCanon += count(TPLS[f], 'rel="canonical"');
  totalOg += count(TPLS[f], 'property="og:url"');
});
eq(totalCanon, 329, "全仓 canonical 标签 329 处（328 工具＋首页）");
eq(totalOg, 329, "全仓 og:url 标签 329 处（328 工具＋首页）");
allSlugs.forEach(function (slug) {
  var f = slugFile[slug];
  if (!f) return;
  var t = TPLS[f], head = headOf(t);
  ok(head !== "", f + " 含 </head>");
  eq(count(head, canonTag(slug)), 1, slug + "（" + f + "）head 内 canonical 逐字恰 1 处");
  eq(count(t, canonTag(slug)), 1, slug + " 全文 canonical 逐字恰 1 处（无 head 外重复）");
  eq(count(head, ogTag(slug)), 1, slug + "（" + f + "）head 内 og:url 逐字恰 1 处且与 canonical 同值");
  eq(count(t, ogTag(slug)), 1, slug + " 全文 og:url 逐字恰 1 处（无 head 外重复）");
  eq(count(t, 'rel="canonical"'), 1, slug + " canonical 标签总数恰 1");
  eq(count(t, 'property="og:url"'), 1, slug + " og:url 标签总数恰 1");
});

/* ---------- 4. 补齐名单锚点：28 双补＋92 补 og，互斥且并集 120 ---------- */
eq(FIXED_BOTH.length, 28, "双缺补齐名单 28 页");
eq(FIXED_OG_ONLY.length, 92, "补 og 名单 92 页");
var fixedSet = {};
FIXED_BOTH.concat(FIXED_OG_ONLY).forEach(function (s) {
  eq(!!fixedSet[s], false, "补齐名单无重复：" + s);
  fixedSet[s] = true;
  ok(allSlugs.indexOf(s) !== -1, "补齐页在 328 推导内：" + s);
});
eq(Object.keys(fixedSet).length, 120, "补齐并集 120 页（其余 208 页改前双全）");
eq(328 - Object.keys(fixedSet).length, 208, "改前 canonical／og 双全 208 页");

/* ---------- 5. 首页专项：canonical／og 与 SearchAction 两处 target ---------- */
var indexHead = headOf(TPLS["index.html"]);
eq(count(indexHead, '<link rel="canonical" href="https://' + DOMAIN + '/">'), 1, "index canonical 逐字为 https://" + DOMAIN + "/");
eq(count(indexHead, '<meta property="og:url" content="https://' + DOMAIN + '/">'), 1, "index og:url 逐字为 https://" + DOMAIN + "/");
eq(count(TPLS["index.html"], '"target": "https://' + DOMAIN + '/tools/search?q={search_term_string}"'), 1,
  "index JSON-LD SearchAction target 逐字为 /tools/search 形态");
eq(count(TPLS["index.html"], '<meta itemprop="target" content="https://' + DOMAIN + '/tools/search?q={query-input}">'), 1,
  "index 微数据 SearchAction target 逐字为 /tools/search 形态");
var MAIN_SRC = fs.readFileSync(path.join(ROOT, "main.go"), "utf8");
['router.GET("/search", handleSearch)', 'toolsGroup.GET("/search", handleSearch)', 'c.Query("q")'].forEach(function (s) {
  ok(MAIN_SRC.indexOf(s) !== -1, "main.go 含搜索路由文本：" + s);
});

/* ---------- 6. ld+json：url 值新域名前缀（唯一模板化例外） ----------
 * 第 34 轮补齐 28 页 JSON-LD 后计数同步：ldBlocks 301→329（301＋28）、
 * ldUrls 302→330（302＋28，每新块恰 1 处字面 url）；其余断言不变。 */
var ldBlocks = 0, ldUrls = 0, templated = [], blocksNoUrl = [];
tplNames.forEach(function (f) {
  var re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, bm;
  while ((bm = re.exec(TPLS[f])) !== null) {
    ldBlocks++;
    var urls = [], um, ure = /"url"\s*:\s*"([^"]*)"/g;
    while ((um = ure.exec(bm[1])) !== null) urls.push(um[1]);
    if (urls.length === 0) blocksNoUrl.push(f);
    urls.forEach(function (u) {
      ldUrls++;
      if (u === "{{ .CurrentURL }}") templated.push(f);
      else ok(u.indexOf("https://" + DOMAIN) === 0, f + " ld+json url 以新域名开头（实得 " + u + "）");
    });
  }
});
eq(ldBlocks, 329, "ld+json 块 329 个");
eq(ldUrls, 330, "ld+json url 值 330 处（329 字面＋1 模板化）");
eq(blocksNoUrl.length, 0, "ld+json 块均含 url（" + blocksNoUrl.join("、") + "）");
eq(templated.join(","), "my_test_app.html", "模板化 ld url 唯一例外为 my_test_app.html 的 {{ .CurrentURL }}");

/* ---------- 7. 全文零残留：templates／static／tests（含本文件） ---------- */
function walk(dir, out) {
  fs.readdirSync(dir).forEach(function (e) {
    var p = path.join(dir, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  });
  return out;
}
/* 第 34 轮新增 tests/json_ld_structured_data.test.js 后 tests 232→233、总覆盖 950→951；
 * 第 35 轮新增 tests/apple_touch_icon_theme_color.test.js 后 tests 233→234、总覆盖 951→952；
 * 第 36 轮新增 tests/alert_inline_feedback.test.js 与 static/js/inline-feedback.js
 * 后 tests 234→235、static 369→370、总覆盖 952→954；
 * 第 37 轮新增 tests/label_for_association.test.js 后 tests 235→236、总覆盖 954→955；
 * 第 38 轮新增 tests/clipboard_copy_fallback.test.js 后 tests 236→237、总覆盖 955→956；
 * 第 39 轮新增 tests/keyboard_clickable_entries.test.js 后 tests 237→238、总覆盖 956→957；
 * 第 40 轮新增 tests/label_unassociated_zero.test.js 后 tests 238→239、总覆盖 957→958；
 * 第 41 轮新增 tests/textarea_spellcheck.test.js 后 tests 239→240、总覆盖 958→959；
 * 第 42 轮新增 tests/canvas_aria_label.test.js 后 tests 240→241、总覆盖 959→960；
 * 第 43 轮新增 tests/icon_button_aria_label.test.js 后 tests 241→242、总覆盖 960→961；
 * 第 44 轮新增 tests/input_autocomplete.test.js 后 tests 242→243、总覆盖 961→962；
 * 第 45 轮新增 tests/number_input_inputmode.test.js 后 tests 243→244、总覆盖 962→963。 */
var scanDirs = [
  [path.join(ROOT, "templates"), 349],
  [path.join(ROOT, "static"), 370],
  [path.join(ROOT, "tests"), 244]
];
var scanned = 0;
scanDirs.forEach(function (pair) {
  var files = walk(pair[0], []);
  eq(files.length, pair[1], path.relative(ROOT, pair[0]) + " 扫描文件数 " + pair[1]);
  files.forEach(function (p) {
    scanned++;
    var data = fs.readFileSync(p);
    ok(!data.includes(Buffer.from(OLD_DOMAIN)), "零旧域名残留：" + path.relative(ROOT, p));
    ok(!data.includes(Buffer.from(PLACEHOLDER)), "零占位域名残留：" + path.relative(ROOT, p));
  });
});
eq(scanned, 963, "零残留扫描覆盖 963 个文件");

/* ---------- 8. 模板外两处与 sitemap 注释 ---------- */
var LC = fs.readFileSync(path.join(ROOT, "static", "js", "launch_checklist.js"), "utf8");
eq(count(LC, "https://" + DOMAIN + "/tools/launch-checklist"), 1, "launch_checklist 页脚 URL 为新域名逐字 1 处");
var SM = fs.readFileSync(path.join(ROOT, "tools", "sitemap.go"), "utf8");
eq(SM.indexOf(OLD_DOMAIN), -1, "tools/sitemap.go 无旧域名字面量");
ok(SM.indexOf("https://" + DOMAIN + "/tool-web") !== -1, "tools/sitemap.go 注释含公网规范地址新域名");
ok(SM.indexOf("func GenerateSitemap(base, toolURLPrefix string)") !== -1, "sitemap 生成逻辑签名未动（host 派生）");

console.log("canonical_domain: PASS " + pass + " / FAIL " + fail);
if (fail > 0) process.exit(1);
