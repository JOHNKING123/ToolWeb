/* 工具页 og 分享卡片全站补齐（og_card）回归测试（零依赖）：
 * node tests/og_card.test.js
 * 缺陷：328 个工具页 og:image／og:site_name／twitter:card（head 内）
 * 均为 0，分享到微信／X／Telegram 时预览卡片全站无图；其中 120 页
 * og:title／og:description／og:type 三者全缺（活页 119＋postman
 * 留档模板），标题描述靠平台回退猜测；23 页连 meta description
 * 也缺（全站覆盖 305/328）。首页范本（index.html:15-27）与资产
 * static/images/og-image.png（53,789 字节，1200×630）俱备，工具页
 * 未跟进；30 轮已把 328 页 og:url 统一为插入锚点。
 * 修法（体验打磨第 31 轮，PM 终选）：
 *  1) 120 缺失页各在 og:url 行之后补 10 行：og:title（<title> 去
 *     尾随「 | 程序员工具箱」／「 - 程序员工具箱」后 trim 逐字，
 *     属性转义兜底）、og:description（规则 R）、og:type=website、
 *     og:image（既有 og-image.png 绝对 URL）、og:site_name、twitter
 *     五项（card=summary_large_image、url=canonical、title／
 *     description／image 镜像 og）。
 *  2) 208 既有页各在 og:url 行之后补 7 行（og:image／og:site_name
 *     ／twitter 五项，twitter 标题描述镜像既有 og 逐字），既有
 *     og:title／description／type／url 四行逐字不动（纯新增行）。
 *  3) 23 页另在 </title> 之后补 meta description 1 行，值＝
 *     categories.go Description 切「 · 」双语尾后逐字，与本页
 *     og:description 同值。
 * 规则 R（本测试独立复算）：源值＝meta description 原始属性文本
 * 逐字（保留既有转义），无 meta 者取 categories Description；先
 * 切「 · 」双语尾（取前段 trim）；JS .length≤200 逐字采用，>200
 * 取前 200 字符内最后一个「。」截至其后，无「。」取最后一个
 * 「；，、：」截至其前补「。」，皆无硬截 200 补「…」；截断点不
 * 落 &…; 实体内、不拆代理对（退至实体 & 之前／退一字符）。
 * 11 页源长>200（mermaid-diagram-renderer／code-minifier／
 * curl-to-requests／gbt7714-reference-generator／chart-generator／
 * serp-snippet-preview／og-card-preview／robots-txt-generator／
 * mail-signature-generator／math-worksheet-generator／
 * pet-weight-tracker），其中 pet-weight-tracker 切双语尾后 149
 * 字、不触发截断分支，其余 10 页按规则截断。
 * 覆盖：categories.go 推导 328 个 Path（含注释的 postman 注册文本）
 * → define 映射（含三处文件名异 slug）→每页 head 内 og／twitter
 * 十一项与 meta description 恰 1 处且取值合规、插入顺序锚定；
 * 120 页 og:title／og:description 规则复算；23／11 名单逐字锚定；
 * og-image.png PNG 签名与 IHDR 1200×630；index.html 范本逐字；
 * Path 328。注：og:image／twitter:card 在个别页正文（JS 示例文本）
 * 亦有出现，本测试一律以 head 内计数为准。
 * 回退验证：删任一页 og:image、改任一 120 页 og:description 一
 * 字、删任一 23 页 meta description，本测试均须失败。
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
var OG_IMAGE = "https://" + DOMAIN + "/tools/static/images/og-image.png";
var SITE_NAME = "程序员工具箱";

/* 120 页 og:title／description／type 全缺补齐名单（PM 普查，逐字锚定） */
var FIXED_120 = [
  "json-parser", "json-schema-validator", "json-semantic-diff", "xml-formatter",
  "sql-formatter", "base64", "url-codec", "qrcode",
  "barcode-generator", "shorturl", "html-entities", "postman",
  "mermaid-diagram-renderer", "regex-tester", "cron-parser", "jwt-parser",
  "calendar", "quicksort", "timestamp", "timezone-converter",
  "uuid-generator", "color-converter", "css-gradient-generator", "chmod-calculator",
  "favicon-generator", "base-converter", "code-minifier", "curl-to-requests",
  "text-diff", "text-privacy-masker", "markdown-preview", "text-tools",
  "gbt7714-reference-generator", "markdown-to-word", "font-license-check",
  "json-yaml-converter", "csv-json", "3d-model-viewer", "json-to-types",
  "watermark", "img-convert", "heic-convert", "img-compress",
  "img-target-kb", "img-resize", "img2base64", "img-mosaic",
  "image-annotator", "img-stitch", "exif-strip", "base64toimg",
  "image-steganography", "pixel-art-converter", "pindou-blueprint", "img-retro-filter",
  "cross-stitch-pattern", "youtube-thumbnail-downloader", "screenshot-3d-mockup",
  "url-note-share", "doc-to-pdf", "pdf-merge-split", "document-diff",
  "pdf-to-image", "pdf-watermark", "pdf-sign", "ocr-image-text",
  "images-to-pdf", "pdf-annotate", "pdf-metadata-cleaner", "pdf-form-maker",
  "pdf-manage", "pdf-encrypt", "pdf-compress", "pdf-to-word",
  "docx-repair", "pdf-to-ppt", "image-to-excel", "pdf-to-word-batch",
  "ocr-batch", "markdown-to-excel", "domain-check", "ip-lookup",
  "my-ip", "port-scan", "ping", "dns-lookup",
  "ssl-check", "subnet-calculator", "md5", "sha1",
  "sha256", "aes", "des", "rsa",
  "password-generator", "ai-token-counter", "ai-text-cleaner", "unit-converter",
  "relationship-calculator", "random-decision", "fancy-fonts", "nine-grid",
  "mind-map", "aa-bill-splitter", "online-piano", "sheet-split",
  "sheet-merge", "score-stats", "chart-generator", "serp-snippet-preview",
  "og-card-preview", "robots-txt-generator", "resume-checker", "mail-signature-generator",
  "math-worksheet-generator", "pet-weight-tracker", "audio-trimmer", "voice-recorder",
  "video-to-audio", "lossless-audio-checker"
];
/* 23 页 meta description 缺失兜底名单（逐字锚定） */
var NO_META_23 = [
  "xml-formatter", "sql-formatter", "url-codec", "qrcode",
  "barcode-generator", "shorturl", "regex-tester", "cron-parser",
  "jwt-parser", "calendar", "quicksort", "text-diff",
  "markdown-preview", "json-yaml-converter", "watermark", "doc-to-pdf",
  "domain-check", "ip-lookup", "my-ip", "port-scan",
  "ping", "dns-lookup", "ssl-check"
];
/* 11 页 og:description 源长>200 名单（逐字锚定） */
var OVER_200_11 = [
  "mermaid-diagram-renderer", "code-minifier", "curl-to-requests",
  "gbt7714-reference-generator", "chart-generator", "serp-snippet-preview",
  "og-card-preview", "robots-txt-generator", "mail-signature-generator",
  "math-worksheet-generator", "pet-weight-tracker"
];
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
function attrRaw(head, prop) {
  var r = new RegExp('<meta property="' + prop.replace(":", "\\:") + '" content="([^"]*)"');
  var x = r.exec(head);
  return x ? x[1] : null;
}
function goUnescape(s) {
  return s.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[0-7]{3}|.)/g, function (mm, g) {
    if (g[0] === "x") return String.fromCharCode(parseInt(g.slice(1), 16));
    if (g[0] === "u") return String.fromCharCode(parseInt(g.slice(1), 16));
    if (g[0] === "U") return String.fromCodePoint(parseInt(g.slice(1), 16));
    if (/^[0-7]{3}$/.test(g)) return String.fromCharCode(parseInt(g, 8));
    var map = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", "'": "'", '"': '"' };
    return map[g] !== undefined ? map[g] : g;
  });
}
function escapeAttr(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function cutBilingual(s) {
  var i = s.indexOf(" · ");
  return i === -1 ? s : s.slice(0, i).trim();
}
function guardCut(s, cut) {
  function sur(c) {
    if (c > 0) { var ch = s.charCodeAt(c - 1); if (ch >= 0xD800 && ch <= 0xDBFF) return c - 1; }
    return c;
  }
  cut = sur(cut);
  var re = /&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, m;
  while ((m = re.exec(s)) !== null) {
    if (m.index < cut && cut < m.index + m[0].length) { cut = m.index; break; }
    if (m.index >= cut) break;
  }
  return sur(cut);
}
function ruleR(src) {
  var s = cutBilingual(src);
  if (s.length <= 200) return s;
  var h = s.slice(0, 200), cut, mode;
  var i = h.lastIndexOf("。");
  if (i !== -1) { cut = i + 1; mode = "period"; }
  else {
    var best = -1;
    ["；", "，", "、", "："].forEach(function (p) { var j = h.lastIndexOf(p); if (j > best) best = j; });
    if (best !== -1) { cut = best; mode = "punct"; } else { cut = 200; mode = "hard"; }
  }
  cut = guardCut(s, cut);
  var out = s.slice(0, cut);
  if (mode === "punct") out += "。";
  if (mode === "hard") out += "…";
  return out;
}
function stripTitle(t) {
  var s = t;
  if (s.endsWith(" | 程序员工具箱")) s = s.slice(0, s.length - " | 程序员工具箱".length);
  else if (s.endsWith(" - 程序员工具箱")) s = s.slice(0, s.length - " - 程序员工具箱".length);
  return s.trim();
}

/* ---------- 1. Path 推导：总数 328、活注册 327、Description 全覆盖 ---------- */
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
var descMap = {};
var descRe = /Description:\s*"((?:[^"\\]|\\.)*)",\s*\n[ \t]*(?:\/\/[ \t]*)?Path:\s*"\/tools\/([^"]+)"/g;
while ((m = descRe.exec(GO_SRC)) !== null) { descMap[m[2]] = goUnescape(m[1]); }
eq(Object.keys(descMap).length, 328, "categories.go Description 解析 328 个（含注释的 postman）");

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

/* ---------- 3. 名单锚点：120／23／11 互斥与子集关系 ---------- */
eq(FIXED_120.length, 120, "og 三件套补齐名单 120 页");
eq(NO_META_23.length, 23, "meta description 兜底名单 23 页");
eq(OVER_200_11.length, 11, "源长超 200 名单 11 页");
var fixedSet = {}, noMetaSet = {}, overSet = {};
FIXED_120.forEach(function (s) {
  eq(!!fixedSet[s], false, "120 名单无重复：" + s);
  fixedSet[s] = true;
  ok(allSlugs.indexOf(s) !== -1, "120 页在 328 推导内：" + s);
});
NO_META_23.forEach(function (s) {
  eq(!!noMetaSet[s], false, "23 名单无重复：" + s);
  noMetaSet[s] = true;
  ok(!!fixedSet[s], "23 页为 120 子集：" + s);
});
OVER_200_11.forEach(function (s) {
  eq(!!overSet[s], false, "11 名单无重复：" + s);
  overSet[s] = true;
  ok(!!fixedSet[s], "11 页为 120 子集：" + s);
  eq(!!noMetaSet[s], false, "11 页与 23 页不重叠：" + s);
});
eq(328 - Object.keys(fixedSet).length, 208, "既有 og 三件套齐全 208 页");

/* ---------- 4. 每页 head 内 og／twitter 十一项＋meta description ---------- */
var PROPS = ["og:title", "og:description", "og:type", "og:url", "og:image", "og:site_name",
  "twitter:card", "twitter:url", "twitter:title", "twitter:description", "twitter:image"];
var NEW7_ORDER = ["og:image", "og:site_name", "twitter:card", "twitter:url",
  "twitter:title", "twitter:description", "twitter:image"];
allSlugs.forEach(function (slug) {
  var f = slugFile[slug];
  if (!f) return;
  var head = headOf(TPLS[f]);
  ok(head !== "", f + " 含 </head>");
  PROPS.forEach(function (p) {
    eq(count(head, 'property="' + p + '"'), 1, slug + "（" + f + "）head 内 " + p + " 恰 1 处");
    ok(attrRaw(head, p) !== null, slug + " " + p + " 为标准属性形态可解析");
  });
  eq(count(head, '<meta name="description"'), 1, slug + " head 内 meta description 恰 1 处");
  var metaM = /<meta name="description" content="([^"]*)"/.exec(head);
  ok(metaM !== null && metaM[1].length > 0, slug + " meta description 非空");
  var canonM = /<link rel="canonical" href="([^"]*)">/.exec(head);
  ok(canonM !== null, slug + " canonical 可解析");
  var canon = canonM ? canonM[1] : "";
  eq(canon, "https://" + DOMAIN + "/tools/" + slug, slug + " canonical 逐字（30 轮锚点回归）");
  var ogTitle = attrRaw(head, "og:title"), ogDesc = attrRaw(head, "og:description");
  ok(ogTitle !== null && ogTitle.length > 0, slug + " og:title 非空");
  ok(ogDesc !== null && ogDesc.length > 0, slug + " og:description 非空");
  ok(ogDesc !== null && ogDesc.length <= 201, slug + " og:description .length≤201（实得 " + (ogDesc ? ogDesc.length : -1) + "）");
  eq(attrRaw(head, "og:type"), "website", slug + " og:type 逐字 website");
  eq(attrRaw(head, "og:url"), canon, slug + " og:url 与 canonical 逐字相等");
  eq(attrRaw(head, "og:image"), OG_IMAGE, slug + " og:image 逐字为既有 og-image.png 绝对 URL");
  eq(attrRaw(head, "og:site_name"), SITE_NAME, slug + " og:site_name 逐字 程序员工具箱");
  eq(attrRaw(head, "twitter:card"), "summary_large_image", slug + " twitter:card 逐字 summary_large_image");
  eq(attrRaw(head, "twitter:url"), canon, slug + " twitter:url 与 canonical 逐字相等");
  eq(attrRaw(head, "twitter:title"), ogTitle, slug + " twitter:title 镜像 og:title 逐字");
  eq(attrRaw(head, "twitter:description"), ogDesc, slug + " twitter:description 镜像 og:description 逐字");
  eq(attrRaw(head, "twitter:image"), OG_IMAGE, slug + " twitter:image 与 og:image 逐字相等");
  /* 插入顺序：新增 7 行位于 og:url 之后且顺序固定 */
  var ogUrlPos = head.indexOf('property="og:url"');
  var prev = ogUrlPos;
  NEW7_ORDER.forEach(function (p) {
    var pos = head.indexOf('property="' + p + '"');
    ok(pos > prev, slug + " " + p + " 位于 og:url 之后且顺序固定");
    prev = pos;
  });
  if (fixedSet[slug]) {
    /* 120 页：og:title／description／type 三行亦在 og:url 之后、og:image 之前 */
    var pT = head.indexOf('property="og:title"');
    var pD = head.indexOf('property="og:description"');
    var pTy = head.indexOf('property="og:type"');
    var pI = head.indexOf('property="og:image"');
    ok(ogUrlPos < pT && pT < pD && pD < pTy && pTy < pI, slug + " 补齐 10 行顺序 og:url→title→description→type→image");
    var tm = /<title>([\s\S]*?)<\/title>/.exec(head);
    ok(tm !== null, slug + " <title> 可解析");
    if (tm) eq(ogTitle, escapeAttr(stripTitle(tm[1])), slug + " og:title＝title 去后缀规则复算值");
    if (noMetaSet[slug]) {
      var expectedMeta = escapeAttr(ruleR(descMap[slug]));
      eq(metaM ? metaM[1] : null, expectedMeta, slug + " 补行 meta description＝categories Description 切双语尾复算值");
      eq(ogDesc, expectedMeta, slug + " og:description 与补行 meta description 同值");
      ok(head.indexOf("</title>") < head.indexOf('<meta name="description"'), slug + " meta description 位于 </title> 之后");
      ok(cutBilingual(descMap[slug]).length <= 160, slug + " categories 兜底切尾后 ≤160 字（实得 " + cutBilingual(descMap[slug]).length + "）");
    } else {
      eq(ogDesc, ruleR(metaM ? metaM[1] : ""), slug + " og:description＝规则 R 复算值（meta 源）");
    }
    if (overSet[slug]) {
      var raw = metaM ? metaM[1] : "";
      ok(raw.length > 200, slug + " 11 页锚点：meta 源长>200（实得 " + raw.length + "）");
      var cut = cutBilingual(raw);
      if (slug === "pet-weight-tracker") {
        ok(cut.length <= 200, slug + " 切双语尾后 ≤200（实得 " + cut.length + "）");
        eq(ogDesc, cut, slug + " 切尾后未超限、og:description 逐字采用切尾段");
      } else {
        ok(cut.length > 200, slug + " 切双语尾后仍 >200（实得 " + cut.length + "）");
        ok(ogDesc !== cut && ogDesc.length < cut.length, slug + " 已按规则 R 截断（" + cut.length + "→" + ogDesc.length + "）");
        ok(/。$/.test(ogDesc) || /…$/.test(ogDesc), slug + " 截断结果以「。」或「…」收尾");
      }
    }
  }
});

/* ---------- 5. og-image.png 资产：签名、IHDR 1200×630、字节数 ---------- */
var png = fs.readFileSync(path.join(ROOT, "static", "images", "og-image.png"));
eq(png.length, 53789, "og-image.png 字节数 53789");
eq(png.slice(0, 8).toString("hex"), "89504e470d0a1a0a", "og-image.png PNG 签名正确");
eq(png.slice(12, 16).toString("ascii"), "IHDR", "og-image.png 首块为 IHDR");
eq(png.readUInt32BE(16), 1200, "og-image.png IHDR 宽 1200");
eq(png.readUInt32BE(20), 630, "og-image.png IHDR 高 630");

/* ---------- 6. 首页范本专项：index.html og／twitter 全集逐字不变 ---------- */
var indexHead = headOf(TPLS["index.html"]);
[
  '<meta property="og:type" content="website">',
  '<meta property="og:url" content="https://' + DOMAIN + '/">',
  '<meta property="og:title" content="程序员工具箱 - 免费在线开发工具集合">',
  '<meta property="og:description" content="提供JSON格式化、Base64编码解码、正则表达式测试等免费在线开发工具，提升编程效率。">',
  '<meta property="og:image" content="' + OG_IMAGE + '">',
  '<meta property="og:site_name" content="' + SITE_NAME + '">',
  '<meta property="twitter:card" content="summary_large_image">',
  '<meta property="twitter:url" content="https://' + DOMAIN + '/">',
  '<meta property="twitter:title" content="程序员工具箱 - 免费在线开发工具集合">',
  '<meta property="twitter:description" content="提供JSON格式化、Base64编码解码、正则表达式测试等免费在线开发工具，提升编程效率。">',
  '<meta property="twitter:image" content="' + OG_IMAGE + '">'
].forEach(function (tag) {
  eq(count(indexHead, tag), 1, "index 范本逐字恰 1 处：" + tag.slice(0, 60) + "…");
});

console.log("og_card: PASS " + pass + " / FAIL " + fail);
if (fail > 0) process.exit(1);
