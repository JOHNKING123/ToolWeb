/* 工具页 JSON-LD 结构化数据全站补齐（json_ld_structured_data）回归测试（零依赖）：
 * node tests/json_ld_structured_data.test.js
 * 缺陷：327 个活工具页中 28 页 head 内无 JSON-LD 结构化数据
 * （xml-formatter／sql-formatter／url-codec／qrcode／
 * barcode-generator／shorturl／regex-tester／cron-parser／
 * jwt-parser／calendar／quicksort／text-diff／markdown-preview／
 * json-yaml-converter／watermark／img-convert／img-compress／
 * img-resize／img2base64／base64toimg／doc-to-pdf／domain-check／
 * ip-lookup／my-ip／port-scan／ping／dns-lookup／ssl-check），
 * 搜索引擎富结果与收录呈现弱于其余 299 页，为 head 呈现链
 * （manifest→favicon→canonical→og→图标→导航）最后一块拼图。
 * 修法（体验打磨第 34 轮，PM 终选）：28 页各在 head 内
 * （</head> 之前最后一块）插入一个 JSON-LD 块，格式逐字循
 * templates/aes.html 八字段范本：@context／@type／name／
 * description／url／applicationCategory／operatingSystem／
 * offers，不加 featureList／alternateName。
 * 取值规则（本测试独立复算）：url＝本页 canonical href 逐字；
 * description＝本页 meta description 逐字（实体解码后与 JSON
 * 解析值比对）；name：title 不含 {{ 时取 title 按「 - 」／
 * 「 | 」切分第一段 trim，title 含 {{ .Title }} 的 10 页
 * （img-resize／img2base64／base64toimg／domain-check／
 * ip-lookup／my-ip／port-scan／ping／dns-lookup／ssl-check）
 * 取 categories.go 该 Path 的 Name 逐字；
 * applicationCategory 按 PM 映射表逐字（Developer 11／
 * Utilities 12／Multimedia 4／Educational 1）。
 * 覆盖：categories.go 未注释 Path 推导 327 个活页（含三处异
 * slug 映射 modbus_frame_tool／register_bitfield_editor／
 * model_3d_viewer），每页 head 内 ld+json 恰 1 块、JSON.parse
 * 成功、@type=SoftwareApplication、url=canonical、六档
 * applicationCategory、offers price "0"／CNY、name／
 * description 非空无模板字面量；28 页名单与 name／description
 * 复算及映射表逐字锚定、八字段键集合恰为范本；postman 留档
 * 模板不在活页集且 ld+json 仍 0；全仓 ld+json 块 329；未注释
 * Path 327、sitemap <loc> 329 口径不变（sitemap 沿用
 * seo_routes 锚点，本测试不起服务）。
 * 回退验证：删任一 28 页 LD 块、改任一 applicationCategory、
 * 改任一 description 一字，本测试均须失败。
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

/* 28 页 JSON-LD 补齐名单（PM 普查，逐字锚定） */
var FIXED_28 = [
  "xml-formatter", "sql-formatter", "url-codec", "qrcode",
  "barcode-generator", "shorturl", "regex-tester", "cron-parser",
  "jwt-parser", "calendar", "quicksort", "text-diff",
  "markdown-preview", "json-yaml-converter", "watermark", "img-convert",
  "img-compress", "img-resize", "img2base64", "base64toimg",
  "doc-to-pdf", "domain-check", "ip-lookup", "my-ip",
  "port-scan", "ping", "dns-lookup", "ssl-check"
];
/* title 含 {{ .Title }}、name 取 categories.go Name 的 10 页（逐字锚定） */
var TEMPLATED_TITLE_10 = [
  "img-resize", "img2base64", "base64toimg", "domain-check",
  "ip-lookup", "my-ip", "port-scan", "ping", "dns-lookup", "ssl-check"
];
/* PM applicationCategory 映射表（逐字锚定） */
var CAT_MAP = {
  "xml-formatter": "DeveloperApplication",
  "sql-formatter": "DeveloperApplication",
  "url-codec": "DeveloperApplication",
  "regex-tester": "DeveloperApplication",
  "cron-parser": "DeveloperApplication",
  "jwt-parser": "DeveloperApplication",
  "text-diff": "DeveloperApplication",
  "markdown-preview": "DeveloperApplication",
  "json-yaml-converter": "DeveloperApplication",
  "img2base64": "DeveloperApplication",
  "base64toimg": "DeveloperApplication",
  "qrcode": "UtilitiesApplication",
  "barcode-generator": "UtilitiesApplication",
  "shorturl": "UtilitiesApplication",
  "calendar": "UtilitiesApplication",
  "doc-to-pdf": "UtilitiesApplication",
  "domain-check": "UtilitiesApplication",
  "ip-lookup": "UtilitiesApplication",
  "my-ip": "UtilitiesApplication",
  "port-scan": "UtilitiesApplication",
  "ping": "UtilitiesApplication",
  "dns-lookup": "UtilitiesApplication",
  "ssl-check": "UtilitiesApplication",
  "watermark": "MultimediaApplication",
  "img-convert": "MultimediaApplication",
  "img-compress": "MultimediaApplication",
  "img-resize": "MultimediaApplication",
  "quicksort": "EducationalApplication"
};
/* applicationCategory 六档（全站既有先例） */
var SIX_CATS = [
  "DeveloperApplication", "UtilitiesApplication", "MultimediaApplication",
  "LifestyleApplication", "EducationalApplication", "BusinessApplication"
];
/* 文件名异于 slug 的三处 define 映射 */
var ALIAS_FILES = {
  "modbus-frame": "modbus_frame_tool.html",
  "register-bitfield": "register_bitfield_editor.html",
  "3d-model-viewer": "model_3d_viewer.html"
};
/* aes.html 八字段范本键集合（排序后） */
var EIGHT_KEYS = "@context,@type,applicationCategory,description,name,offers,operatingSystem,url";

function headOf(t) {
  var i = t.indexOf("</head>");
  return i === -1 ? "" : t.slice(0, i);
}
function ldBlocksOf(head) {
  var out = [], re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, m;
  while ((m = re.exec(head)) !== null) out.push(m[1]);
  return out;
}
function canonicalOf(head) {
  var m = /<link rel="canonical" href="([^"]*)"/.exec(head);
  return m ? m[1] : null;
}
function metaDescOf(head) {
  var m = /<meta name="description" content="([^"]*)"/.exec(head);
  return m ? m[1] : null;
}
function titleOf(head) {
  var m = /<title>([\s\S]*?)<\/title>/.exec(head);
  return m ? m[1].trim() : null;
}
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, function (mm, g) {
    if (g[0] === "#") {
      var n = g[1] === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      return String.fromCodePoint(n);
    }
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[g];
  });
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
function deriveName(slug, title, nameMap) {
  if (title.indexOf("{{") !== -1) return nameMap[slug];
  return title.split(/\s+-\s+|\s+\|\s+/)[0].trim();
}

/* ---------- 1. Path 推导：活注册 327、Name 全覆盖、define 映射 ---------- */
var GO_SRC = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf8");
var activeSrc = GO_SRC.split("\n").filter(function (l) {
  return l.trim().indexOf("//") !== 0;
}).join("\n");
var slugRe = /"\/tools\/([^"]+)"/g, m;
var liveSlugs = [];
while ((m = slugRe.exec(activeSrc)) !== null) {
  if (liveSlugs.indexOf(m[1]) === -1) liveSlugs.push(m[1]);
}
eq(liveSlugs.length, 327, "活注册 Path 327 个（postman 注册已注释）");
eq(liveSlugs.indexOf("postman"), -1, "postman 不在活页推导集内");

/* slug → categories.go Name：每个 Path 取其之前最近的 Name */
var nameMap = {};
var pathRe = /Path:\s*"\/tools\/([^"]+)"/g, pm;
while ((pm = pathRe.exec(GO_SRC)) !== null) {
  var before = GO_SRC.slice(0, pm.index);
  var nameRe = /Name:\s*"((?:[^"\\]|\\.)*)"/g, nm, last = null;
  while ((nm = nameRe.exec(before)) !== null) last = nm[1];
  if (last !== null) nameMap[pm[1]] = goUnescape(last);
}
TEMPLATED_TITLE_10.forEach(function (s) {
  ok(typeof nameMap[s] === "string" && nameMap[s].length > 0, "categories.go Name 可解析：" + s);
});

var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return /\.html$/.test(f); }).sort();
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
liveSlugs.forEach(function (slug) {
  var name = slug.replace(/-/g, "_");
  var files = defineMap[name] || [];
  eq(files.length, 1, "工具 " + slug + " 的 define " + name + " 恰映射 1 个模板文件（实得 " + files.join("、") + "）");
  if (files.length === 1) slugFile[slug] = files[0];
});
Object.keys(ALIAS_FILES).forEach(function (slug) {
  eq(slugFile[slug], ALIAS_FILES[slug], "文件名异 slug 映射：" + slug + " → " + ALIAS_FILES[slug]);
});

/* ---------- 2. 名单锚点：28 页互斥、映射表覆盖、10 页子集 ---------- */
eq(FIXED_28.length, 28, "JSON-LD 补齐名单 28 页");
eq(TEMPLATED_TITLE_10.length, 10, "模板化 title 名单 10 页");
eq(Object.keys(CAT_MAP).length, 28, "applicationCategory 映射表 28 页");
var fixedSet = {}, templatedSet = {};
FIXED_28.forEach(function (s) {
  eq(!!fixedSet[s], false, "28 名单无重复：" + s);
  fixedSet[s] = true;
  ok(liveSlugs.indexOf(s) !== -1, "28 页在 327 活页内：" + s);
  ok(SIX_CATS.indexOf(CAT_MAP[s]) !== -1, "28 页映射档位在六档内：" + s);
});
TEMPLATED_TITLE_10.forEach(function (s) {
  eq(!!templatedSet[s], false, "10 名单无重复：" + s);
  templatedSet[s] = true;
  ok(!!fixedSet[s], "10 页为 28 子集：" + s);
});
var catCount = {};
Object.keys(CAT_MAP).forEach(function (s) { catCount[CAT_MAP[s]] = (catCount[CAT_MAP[s]] || 0) + 1; });
eq(catCount["DeveloperApplication"], 11, "映射表 DeveloperApplication 11 页");
eq(catCount["UtilitiesApplication"], 12, "映射表 UtilitiesApplication 12 页");
eq(catCount["MultimediaApplication"], 4, "映射表 MultimediaApplication 4 页");
eq(catCount["EducationalApplication"], 1, "映射表 EducationalApplication 1 页");

/* ---------- 3. 327 活页：head 内 LD 恰 1、可解析、字段合规 ---------- */
var parsedLd = {};
liveSlugs.forEach(function (slug) {
  var f = slugFile[slug];
  if (!f) return;
  var head = headOf(TPLS[f]);
  ok(head !== "", f + " 含 </head>");
  var blocks = ldBlocksOf(head);
  eq(blocks.length, 1, slug + " head 内 ld+json 恰 1 块（" + f + "）");
  if (blocks.length !== 1) return;
  var ld = null;
  try { ld = JSON.parse(blocks[0]); } catch (e) { ld = null; }
  ok(ld !== null && typeof ld === "object", slug + " ld+json JSON.parse 成功");
  if (!ld) return;
  parsedLd[slug] = ld;
  eq(ld["@context"], "https://schema.org", slug + " @context");
  eq(ld["@type"], "SoftwareApplication", slug + " @type");
  eq(ld.url, canonicalOf(head), slug + " url 与 canonical 逐字相等");
  ok(SIX_CATS.indexOf(ld.applicationCategory) !== -1, slug + " applicationCategory 在六档内（实得 " + ld.applicationCategory + "）");
  eq(ld.operatingSystem, "Web Browser", slug + " operatingSystem");
  ok(ld.offers !== null && typeof ld.offers === "object", slug + " offers 为对象");
  if (ld.offers) {
    eq(ld.offers["@type"], "Offer", slug + " offers.@type");
    eq(ld.offers.price, "0", slug + " offers.price");
    eq(ld.offers.priceCurrency, "CNY", slug + " offers.priceCurrency");
  }
  ["name", "description"].forEach(function (k) {
    ok(typeof ld[k] === "string" && ld[k].trim().length > 0, slug + " " + k + " 非空");
    ok(typeof ld[k] === "string" && ld[k].indexOf("{{") === -1 && ld[k].indexOf("}}") === -1, slug + " " + k + " 无模板字面量");
  });
});

/* ---------- 4. 28 页：八字段键集合、name／description 复算、映射表逐字 ---------- */
FIXED_28.forEach(function (slug) {
  var f = slugFile[slug];
  var ld = parsedLd[slug];
  if (!f || !ld) return;
  var head = headOf(TPLS[f]);
  eq(Object.keys(ld).sort().join(","), EIGHT_KEYS, slug + " 八字段键集合恰为范本");
  eq(ld.applicationCategory, CAT_MAP[slug], slug + " applicationCategory 与映射表逐字");
  var title = titleOf(head);
  ok(title !== null, slug + " title 可解析");
  eq(title.indexOf("{{") !== -1, !!templatedSet[slug], slug + " title 模板化标记与 10 名单一致");
  eq(ld.name, deriveName(slug, title, nameMap), slug + " name 按规则复算相等");
  var md = metaDescOf(head);
  ok(md !== null, slug + " meta description 在位");
  eq(ld.description, decodeEntities(md), slug + " description 与 meta description 逐字相等");
});

/* ---------- 5. postman 留档与全仓计数 ---------- */
var postmanHead = headOf(TPLS["postman.html"] || "");
eq(ldBlocksOf(postmanHead).length, 0, "postman 留档模板 ld+json 仍 0（本轮不补）");
var totalBlocks = 0;
tplNames.forEach(function (f) {
  totalBlocks += (TPLS[f].match(/<script type="application\/ld\+json">/g) || []).length;
});
eq(totalBlocks, 329, "全仓模板 ld+json 块 329（327 活页＋index＋my_test_app）");

console.log("json_ld_structured_data: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
