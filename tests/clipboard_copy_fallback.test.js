/* 复制静默失败修复（clipboard_copy_fallback）回归测试（零依赖）：
 * node tests/clipboard_copy_fallback.test.js
 * 缺陷：8 个旗舰页共 10 处 navigator.clipboard.writeText 只有
 * .then(成功 tooltip) 单参、无失败处理——剪贴板权限被拒时
 * Promise rejection 无人处理（控制台 unhandled rejection、用户
 * 无任何提示、粘贴出旧内容）；非安全上下文下 navigator.clipboard
 * 为 undefined 更直接同步抛 TypeError。全仓模板 writeText 恰
 * 30 处／27 页，其中 20 处已有失败处理（await＋try/catch 7 处、
 * .then 双参 12 处、return 给调用方 try/catch 1 处），逐字不动。
 * 修法（体验打磨第 38 轮，PM 终选）：扩展
 * static/js/inline-feedback.js 新增 window.copyToClipboard(text)
 * 返回 Promise<boolean> 且永不 reject／抛错（clipboard.writeText
 * 优先，失败或不存在回退临时 textarea＋execCommand('copy') 以
 * 布尔返回值判定，两路皆败或空文本 resolve(false)）；8 页 10 处
 * 改为 copyToClipboard(X).then(ok => 成功 tooltip 逐字保留／失败
 * showInlineError('copy-inline-error', '复制失败，请手动复制')），
 * 尝试前 hideInlineError 清旧错误；每页加 copy-inline-error 错误
 * 区（复用 36 轮 inline-error 样式），7 页新增助手 script 引用
 * （markdown_preview 已引用）。顺带修复同页既有缺陷：jwt_parser
 * 缺 copy-tooltip 元素（copyTooltip 为 null）、xml_formatter 缺
 * 元素且 copyTooltip 变量未定义，成功回调原本必抛错，现补齐。
 * 覆盖：8 页名单与调用数逐字锚定（合计 10）、8 页 writeText 恰
 * 0、全仓模板 writeText 恰 20 且分布于已有处理的 19 页（名单
 * 逐字锚定）、助手锚点与 vm 模拟六路行为（成功／回退成功／双路
 * 失败／无 clipboard／空文本／同步抛错）、错误区与脚本引用顺序、
 * 活注册 Path 327、sitemap 口径 329、postman 不在活推导内。
 * 回退验证：把任一页一处 copyToClipboard 改回 writeText、或删
 * 一页错误区，本测试均须失败。
 */
"use strict";
var fs = require("fs");
var path = require("path");
var vm = require("vm");

var pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; }
  else { fail++; console.error("FAIL:", name); }
}
function eq(a, b, name) { ok(a === b, name + "（期望 " + JSON.stringify(b) + "，实得 " + JSON.stringify(a) + "）"); }
function count(s, sub) { return s.split(sub).length - 1; }

var ROOT = path.join(__dirname, "..");
var TPL_DIR = path.join(ROOT, "templates");
var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return f.endsWith(".html"); });
var TPLS = {};
tplNames.forEach(function (f) { TPLS[f] = fs.readFileSync(path.join(TPL_DIR, f), "utf8"); });

/* ---------- 1. 8 页 10 处改造锚点 ---------- */
var ERR_DIV = '<div class="inline-error" id="copy-inline-error" role="alert" aria-live="polite"></div>';
var SCRIPT_TAG = '<script src="/tools/static/js/inline-feedback.js"></script>';
var FAIL_CALL = "showInlineError('copy-inline-error', '复制失败，请手动复制')";
var HIDE_CALL = "hideInlineError('copy-inline-error')";
/* 每页 copyToClipboard 调用数（markdown_preview／xml_formatter 各 2，余 6 页各 1） */
var PAGES = {
  "base64.html": 1, "json_parser.html": 1, "json_yaml_converter.html": 1,
  "jwt_parser.html": 1, "markdown_preview.html": 2, "sql_formatter.html": 1,
  "url_codec.html": 1, "xml_formatter.html": 2
};
var callTotal = 0;
Object.keys(PAGES).forEach(function (f) {
  var s = TPLS[f];
  ok(typeof s === "string", f + " 模板存在");
  eq(count(s, "copyToClipboard("), PAGES[f], f + " copyToClipboard 调用 " + PAGES[f] + " 处");
  eq(count(s, "navigator.clipboard.writeText"), 0, f + " writeText 恰 0（静默失败已清除）");
  eq(count(s, FAIL_CALL), PAGES[f], f + " 复制失败内联提示 " + PAGES[f] + " 处");
  eq(count(s, HIDE_CALL), PAGES[f], f + " 尝试前 hide 旧错误 " + PAGES[f] + " 处");
  eq(count(s, ERR_DIV), 1, f + " copy-inline-error 错误区逐字恰 1 处");
  eq(count(s, SCRIPT_TAG), 1, f + " inline-feedback.js 引用恰 1 处");
  ok(s.indexOf(SCRIPT_TAG) < s.indexOf("copyToClipboard("), f + " 助手引用在首次复制调用之前");
  ok(s.indexOf(SCRIPT_TAG) < s.indexOf("\n    <script>\n"), f + " 助手引用在页内业务 script 之前");
  callTotal += PAGES[f];
});
eq(callTotal, 10, "8 页 copyToClipboard 调用合计恰 10");

/* jwt／xml 缺失的 copy-tooltip 元素已补齐（成功回调不再抛错） */
eq(count(TPLS["jwt_parser.html"], '<div class="copy-tooltip">已复制到剪贴板</div>'), 1,
  "jwt_parser copy-tooltip 元素恰 1 处");
eq(count(TPLS["xml_formatter.html"], '<div class="copy-tooltip">已复制到剪贴板</div>'), 1,
  "xml_formatter copy-tooltip 元素恰 1 处");
eq(count(TPLS["xml_formatter.html"], "const copyTooltip = document.querySelector('.copy-tooltip');"), 1,
  "xml_formatter copyTooltip 变量已定义恰 1 处");
/* markdown_preview 渲染错误区与复制错误区独立并存 */
eq(count(TPLS["markdown_preview.html"], 'id="inline-error"'), 1, "markdown_preview 渲染错误区仍恰 1 处");
eq(count(TPLS["markdown_preview.html"], 'id="copy-inline-error"'), 1, "markdown_preview 复制错误区恰 1 处");

/* ---------- 2. 全仓 writeText 恰 20，分布于已有处理的 19 页 ---------- */
var REMAINING = {
  "aes.html": 1, "chmod_calculator.html": 1, "color_converter.html": 1,
  "csv_json.html": 1, "des.html": 1, "html_entities.html": 1, "md5.html": 1,
  "og_card_preview.html": 1, "password_generator.html": 1,
  "personal_files.html": 1, "regex_tester.html": 1,
  "relationship_calculator.html": 1, "rsa.html": 2,
  "serp_snippet_preview.html": 1, "sha1.html": 1, "sha256.html": 1,
  "text_tools.html": 1, "timestamp.html": 1, "uuid_generator.html": 1
};
var writeTotal = 0, writePages = [];
tplNames.forEach(function (f) {
  var c = count(TPLS[f], "navigator.clipboard.writeText");
  if (c > 0) { writePages.push(f); writeTotal += c; }
  eq(c, REMAINING[f] || 0, f + " writeText " + (REMAINING[f] || 0) + " 处（已有处理逐字不动）");
});
eq(writeTotal, 20, "全仓模板 writeText 总数恰 20（30→20）");
eq(writePages.length, 19, "writeText 分布于已有处理的 19 页");

/* ---------- 3. 共享助手锚点 ---------- */
var HELPER = fs.readFileSync(path.join(ROOT, "static", "js", "inline-feedback.js"), "utf8");
["window.showInlineError", "window.hideInlineError", "window.showInlineNotice",
 "window.hideInlineNotice", "window.copyToClipboard"].forEach(function (fn) {
  eq(count(HELPER, fn + " = function"), 1, "助手函数 " + fn + " 恰 1 处定义");
});
eq(count(HELPER, "innerHTML"), 0, "助手无 innerHTML");
ok(HELPER.indexOf("navigator.clipboard && navigator.clipboard.writeText") !== -1,
  "助手 clipboard 存在性判断在位（非安全上下文不抛错）");
ok(HELPER.indexOf("document.createElement('textarea')") !== -1, "助手回退建临时 textarea");
eq(count(HELPER, "document.execCommand('copy')"), 1, "助手 execCommand('copy') 恰 1 处");
ok(HELPER.indexOf("resolve(document.execCommand('copy') === true)") !== -1,
  "助手以 execCommand 布尔返回值判定");
ok(HELPER.indexOf("text == null || text === ''") !== -1, "助手空文本守卫在位");
ok(HELPER.indexOf("resolve(true)") !== -1, "助手成功 resolve(true)");
ok(count(HELPER, "resolve(false)") >= 2, "助手失败 resolve(false)（空文本＋回退失败）");

/* ---------- 4. 助手行为模拟（vm 六路，永不 reject） ---------- */
function makeSandbox() {
  var sandbox = {};
  sandbox.window = sandbox;
  sandbox.navigator = {};
  sandbox.document = {
    createElement: function () {
      return {
        value: "", style: {}, parentNode: null,
        setAttribute: function () {}, select: function () {}
      };
    },
    body: {
      appendChild: function (el) { el.parentNode = this; },
      removeChild: function (el) { el.parentNode = null; }
    },
    execCommand: function () { return false; },
    getElementById: function () { return null; }
  };
  vm.createContext(sandbox);
  vm.runInContext(HELPER, sandbox);
  return sandbox;
}

async function behaviorTests() {
  var sb, unhandled = 0;
  process.on("unhandledRejection", function () { unhandled++; });

  sb = makeSandbox();
  sb.navigator.clipboard = { writeText: function () { return Promise.resolve(); } };
  eq(await sb.copyToClipboard("abc"), true, "行为：clipboard 成功 resolve(true)");

  sb = makeSandbox();
  sb.navigator.clipboard = { writeText: function () { return Promise.reject(new Error("denied")); } };
  sb.document.execCommand = function () { return true; };
  eq(await sb.copyToClipboard("abc"), true, "行为：clipboard 被拒＋execCommand 成功 resolve(true)");

  sb = makeSandbox();
  sb.navigator.clipboard = { writeText: function () { return Promise.reject(new Error("denied")); } };
  sb.document.execCommand = function () { return false; };
  eq(await sb.copyToClipboard("abc"), false, "行为：双路皆败 resolve(false) 不 reject");

  sb = makeSandbox();
  sb.document.execCommand = function () { return true; };
  eq(await sb.copyToClipboard("abc"), true, "行为：无 clipboard（非安全上下文）走 execCommand 成功");

  sb = makeSandbox();
  sb.navigator.clipboard = { writeText: function () { throw new Error("sync"); } };
  sb.document.execCommand = function () { return true; };
  eq(await sb.copyToClipboard("abc"), true, "行为：writeText 同步抛错回退 execCommand 成功");

  sb = makeSandbox();
  sb.navigator.clipboard = { writeText: function () { return Promise.resolve(); } };
  eq(await sb.copyToClipboard(""), false, "行为：空文本 resolve(false)");
  eq(await sb.copyToClipboard(null), false, "行为：null resolve(false)");
  eq(await sb.copyToClipboard(undefined), false, "行为：undefined resolve(false)");

  await new Promise(function (r) { setTimeout(r, 20); });
  eq(unhandled, 0, "行为：全程无 unhandled rejection");
}

/* ---------- 5. 注册口径不变 ---------- */
var GO_SRC = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf8");
var activeSrc = GO_SRC.split("\n").filter(function (l) {
  return l.trim().indexOf("//") !== 0;
}).join("\n");
var slugRe = /"\/tools\/([^"]+)"/g, m, liveSlugs = [];
while ((m = slugRe.exec(activeSrc)) !== null) {
  if (liveSlugs.indexOf(m[1]) === -1) liveSlugs.push(m[1]);
}
eq(liveSlugs.length, 327, "活注册 Path 327 个");
eq(liveSlugs.length + 2, 329, "sitemap <loc> 口径 329＝327 活页＋首页＋索引");
eq(liveSlugs.indexOf("postman"), -1, "postman 不在活推导内（/tools/postman 仍 404）");

behaviorTests().then(function () {
  console.log("clipboard_copy_fallback: " + pass + " passed, " + fail + " failed");
  process.exit(fail === 0 ? 0 : 1);
}).catch(function (e) {
  console.error("FAIL: 行为模拟抛错", e);
  process.exit(1);
});
