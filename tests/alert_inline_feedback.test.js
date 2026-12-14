/* alert() 弹窗改内联提示（alert_inline_feedback）回归测试（零依赖）：
 * node tests/alert_inline_feedback.test.js
 * 缺陷：19 个工具模板共 26 处 alert()＋static/js/image-preview.js
 * 1 处，字段校验与操作失败一律浏览器弹窗打断操作、移动端体验差；
 * 另 ping 页标题为 div、quicksort 为 h2、shorturl 为 h4，三页无
 * h1；qrcode 动态生成的 img 无 alt。
 * 修法（体验打磨第 36 轮，PM 终选）：
 *  1) static/css/style.css 末尾追加 .inline-error（#fecaca 边框／
 *     #fef2f2 背景／#991b1b 文字，循 percentage_calc .pc-error）与
 *     .inline-notice（#bfdbfe／#eff6ff／#1e40af）及 .show 显示态，
 *     既有规则逐字不动。
 *  2) 新增 static/js/inline-feedback.js：window.showInlineError／
 *     hideInlineError／showInlineNotice／hideInlineNotice(id, msg)，
 *     textContent 赋值（禁 innerHTML）、元素不存在静默返回；19 模板
 *     各在页内脚本前插入一行该 script 引用。
 *  3) 19 页逐页替换 27 处：每页加 inline-error 区（role="alert"
 *     aria-live="polite"），qrcode／my_test_app 另加 inline-notice
 *     区；alert 改助手调用、文案逐字保留、动态拼接原样、return／
 *     分支语义不变；每次新操作先 hide 旧错误／提示。
 *     error 25 处＋notice 2 处（qrcode Logo 未启用、my_test_app
 *     暂无详细信息）＝27，原 alert 全数转化。
 *  4) image-preview.js onerror 改在 wrap 后创建／复用 .inline-error
 *     写入「无法读取图片尺寸，请更换图片后重试」，change 时先清除，
 *     自包含不依赖助手加载顺序。
 *  5) h1：ping div.ping-title→h1.ping-title；quicksort h2→h1；
 *     shorturl h4.mb-0→h1.h4.mb-0。三页各恰 1 个 h1。
 *  6) qrcode 动态 img 加 alt="生成的二维码"。
 * 覆盖：templates 全文 alert( 恰 0；static/js alert( 恰 1
 * （html_to_markdown.js 演示串）；19 页错误区／提示区与调用次数
 * 逐页对应、27 条文案逐字在位；助手四函数且无 innerHTML；
 * style.css 新规则配色与尾部位置；image-preview 内联逻辑；
 * 三页 h1 文案与计数；qrcode alt；confirm( 总数不变（60）；
 * 活注册 Path 327、sitemap 口径 329、postman 不在活推导内。
 * 回退验证：恢复任一 alert、删 .inline-error 规则、去 qrcode
 * alt，本测试均须失败。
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
function count(s, sub) { return s.split(sub).length - 1; }

var ROOT = path.join(__dirname, "..");
var TPL_DIR = path.join(ROOT, "templates");
var JS_DIR = path.join(ROOT, "static", "js");

function walk(dir, out) {
  fs.readdirSync(dir).forEach(function (e) {
    var p = path.join(dir, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  });
  return out;
}

/* ---------- 1. alert 全量锚点 ---------- */
var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return /\.html$/.test(f); }).sort();
eq(tplNames.length, 349, "模板文件 349 个");
var TPLS = {};
var tplAlertTotal = 0;
tplNames.forEach(function (f) {
  TPLS[f] = fs.readFileSync(path.join(TPL_DIR, f), "utf8");
  tplAlertTotal += count(TPLS[f], "alert(");
});
eq(tplAlertTotal, 0, "templates 全文 alert( 恰 0");

var jsFiles = walk(JS_DIR, []).filter(function (p) { return /\.js$/.test(p); });
var jsAlertTotal = 0, jsAlertFiles = [];
jsFiles.forEach(function (p) {
  var c = count(fs.readFileSync(p, "utf8"), "alert(");
  if (c > 0) jsAlertFiles.push(path.basename(p));
  jsAlertTotal += c;
});
eq(jsAlertTotal, 1, "static/js alert( 恰 1（演示串）");
eq(jsAlertFiles.join(","), "html_to_markdown.js", "static/js 唯一 alert 在 html_to_markdown.js");
var H2M = fs.readFileSync(path.join(JS_DIR, "html_to_markdown.js"), "utf8");
eq(count(H2M, 'alert("x")'), 1, "html_to_markdown 演示串 alert(\"x\") 逐字在位");

/* ---------- 2. 19 页错误区与调用对应 ---------- */
var ERR_DIV = '<div class="inline-error" id="inline-error" role="alert" aria-live="polite"></div>';
var NOTICE_DIV = '<div class="inline-notice" id="inline-notice" role="status" aria-live="polite"></div>';
var SCRIPT_TAG = '<script src="/tools/static/js/inline-feedback.js"></script>';
/* 每页 showInlineError 调用次数（改前 alert 数减 notice 数） */
var ERR_CALLS = {
  "barcode_generator.html": 1, "base64toimg.html": 1, "dns_lookup.html": 1,
  "domain_check.html": 1, "img2base64.html": 1, "img_compress.html": 1,
  "img_convert.html": 1, "img_resize.html": 2, "ip_lookup.html": 1,
  "markdown_preview.html": 3, "my_test_app.html": 1, "ping.html": 1,
  "port_scan.html": 1, "qrcode.html": 1, "quicksort.html": 1,
  "rsa.html": 3, "shorturl.html": 2, "ssl_check.html": 1, "watermark.html": 1
};
var NOTICE_CALLS = { "my_test_app.html": 1, "qrcode.html": 1 };
var PAGES = Object.keys(ERR_CALLS);
eq(PAGES.length, 19, "本轮改造模板恰 19 页");
var errTotal = 0, noticeTotal = 0;
PAGES.forEach(function (f) {
  var s = TPLS[f];
  eq(count(s, ERR_DIV), 1, f + " inline-error 区逐字恰 1 处");
  eq(count(s, SCRIPT_TAG), 1, f + " inline-feedback.js 引用恰 1 处");
  ok(s.indexOf(SCRIPT_TAG) < s.indexOf("showInline"), f + " 助手引用在首次调用之前");
  /* 第 38 轮起复制失败另用 id copy-inline-error，本轮计数只锚 36 轮的 inline-error */
  eq(count(s, "showInlineError('inline-error'"), ERR_CALLS[f], f + " showInlineError(inline-error) 调用 " + ERR_CALLS[f] + " 处");
  eq(count(s, "showInlineNotice("), NOTICE_CALLS[f] || 0, f + " showInlineNotice 调用 " + (NOTICE_CALLS[f] || 0) + " 处");
  eq(count(s, NOTICE_DIV), NOTICE_CALLS[f] ? 1 : 0, f + " inline-notice 区 " + (NOTICE_CALLS[f] ? 1 : 0) + " 处");
  ok(count(s, "hideInlineError(") >= 1, f + " 新操作先 hide 旧错误（hideInlineError ≥1）");
  errTotal += ERR_CALLS[f];
  noticeTotal += NOTICE_CALLS[f] || 0;
});
eq(errTotal, 25, "showInlineError 合计 25 处");
eq(noticeTotal, 2, "showInlineNotice 合计 2 处");
eq(errTotal + noticeTotal, 27, "error 25＋notice 2＝27，原 alert 全数转化");
/* 非本轮页不得出现助手调用 */
tplNames.forEach(function (f) {
  if (PAGES.indexOf(f) === -1) {
    eq(count(TPLS[f], "showInlineError('inline-error'") + count(TPLS[f], "showInlineNotice("), 0, f + " 非本轮页无 36 轮助手调用（38 轮 copy-inline-error 除外）");
  }
});

/* ---------- 3. 27 条文案逐字在位 ---------- */
var TEXTS = {
  "barcode_generator.html": ["复制失败，请手动下载图片"],
  "base64toimg.html": ["请输入Base64字符串"],
  "dns_lookup.html": ["请输入域名"],
  "domain_check.html": ["请输入域名"],
  "img2base64.html": ["请先选择图片文件"],
  "img_compress.html": ["请先选择图片文件"],
  "img_convert.html": ["请先选择图片文件"],
  "img_resize.html": ["无法读取图片尺寸，请更换图片后重试", "请先选择图片文件"],
  "ip_lookup.html": ["请输入IP地址"],
  "markdown_preview.html": ["渲染出错：' + data.error", "服务器错误，请稍后重试", "导出失败，请稍后重试"],
  "my_test_app.html": ["暂无详细信息", "获取应用详情失败，请稍后重试"],
  "ping.html": ["请输入主机"],
  "port_scan.html": ["请输入主机和端口"],
  "qrcode.html": ["请输入内容", "提示：Logo 叠加暂未启用，本次将生成不带 Logo 的二维码"],
  "quicksort.html": ["请输入有效的整数数组"],
  "rsa.html": ["当前浏览器不支持Web Crypto API，无法生成RSA密钥对", "密钥导出失败: ' + e", "密钥对生成失败: ' + e"],
  "shorturl.html": ["data.error || '生成短链接失败'", "请求失败，请稍后重试"],
  "ssl_check.html": ["请输入域名"],
  "watermark.html": ["生成失败: ' + err.message"]
};
PAGES.forEach(function (f) {
  TEXTS[f].forEach(function (t) {
    ok(TPLS[f].indexOf(t) !== -1, f + " 文案逐字在位：「" + t + "」");
  });
});

/* ---------- 4. 助手与样式 ---------- */
var HELPER = fs.readFileSync(path.join(JS_DIR, "inline-feedback.js"), "utf8");
["window.showInlineError", "window.hideInlineError", "window.showInlineNotice", "window.hideInlineNotice"].forEach(function (fn) {
  eq(count(HELPER, fn + " = function"), 1, "助手函数 " + fn + " 恰 1 处定义");
});
eq(count(HELPER, "innerHTML"), 0, "助手无 innerHTML");
ok(HELPER.indexOf("textContent") !== -1, "助手以 textContent 赋值");
ok(HELPER.indexOf("if (!el) return;") !== -1, "助手元素不存在静默返回");

var CSS = fs.readFileSync(path.join(ROOT, "static", "css", "style.css"), "utf8");
ok(CSS.indexOf(".inline-error { display: none;") !== -1, "style.css .inline-error 规则在位");
ok(CSS.indexOf("border: 1px solid #fecaca; background: #fef2f2; color: #991b1b;") !== -1, ".inline-error 配色 #fecaca／#fef2f2／#991b1b");
ok(CSS.indexOf(".inline-error.show { display: block; }") !== -1, ".inline-error.show 显示态");
ok(CSS.indexOf(".inline-notice { display: none;") !== -1, "style.css .inline-notice 规则在位");
ok(CSS.indexOf("border: 1px solid #bfdbfe; background: #eff6ff; color: #1e40af;") !== -1, ".inline-notice 配色 #bfdbfe／#eff6ff／#1e40af");
ok(CSS.indexOf(".inline-notice.show { display: block; }") !== -1, ".inline-notice.show 显示态");
ok(CSS.indexOf(".inline-error") > CSS.lastIndexOf("@media (max-width: 768px)"), "新规则位于 style.css 尾部（末尾媒体查询之后）");

/* ---------- 5. image-preview.js 内联逻辑 ---------- */
var IP = fs.readFileSync(path.join(JS_DIR, "image-preview.js"), "utf8");
eq(count(IP, "alert("), 0, "image-preview.js alert 恰 0");
ok(IP.indexOf("document.createElement('div')") !== -1, "image-preview.js 创建内联错误元素");
ok(IP.indexOf("errEl.className = 'inline-error';") !== -1, "image-preview.js 错误元素类名 inline-error");
ok(IP.indexOf("errEl.textContent = '无法读取图片尺寸，请更换图片后重试';") !== -1, "image-preview.js 错误文案逐字");
ok(IP.indexOf("wrap.parentNode.insertBefore(errEl, wrap.nextSibling);") !== -1, "image-preview.js 错误元素插入 wrap 之后");
ok(IP.indexOf("prevErr.classList.remove('show');") !== -1, "image-preview.js change 时清除旧错误");

/* ---------- 6. h1 与 qrcode alt ---------- */
eq(count(TPLS["ping.html"], "<h1"), 1, "ping h1 恰 1 个");
ok(TPLS["ping.html"].indexOf('<h1 class="ping-title">Ping测试工具</h1>') !== -1, "ping h1 文案「Ping测试工具」");
eq(count(TPLS["quicksort.html"], "<h1"), 1, "quicksort h1 恰 1 个");
ok(TPLS["quicksort.html"].indexOf("<h1>快速排序算法可视化演示</h1>") !== -1, "quicksort h1 文案「快速排序算法可视化演示」");
eq(count(TPLS["quicksort.html"], "<h2>快速排序"), 0, "quicksort 旧 h2 标题已去除");
eq(count(TPLS["shorturl.html"], "<h1"), 1, "shorturl h1 恰 1 个");
ok(TPLS["shorturl.html"].indexOf('<h1 class="h4 mb-0">') !== -1, "shorturl h1 为 h1.h4.mb-0");
ok(TPLS["shorturl.html"].indexOf("短链接生成器") !== -1, "shorturl h1 文案「短链接生成器」");
eq(count(TPLS["qrcode.html"], 'alt="生成的二维码"'), 1, "qrcode 动态 img alt=\"生成的二维码\" 恰 1 处");

/* ---------- 6b. 评审小修锚点（第 36 轮复审） ---------- */
eq(count(TPLS["my_test_app.html"], "scrollIntoView({behavior:'smooth',block:'center'})"), 2, "my_test_app showAppInfo 两处提示后滚动入视口");
ok(TPLS["my_test_app.html"].indexOf("document.getElementById('inline-notice').scrollIntoView") !== -1, "my_test_app notice 滚动目标为 inline-notice");
ok(TPLS["my_test_app.html"].indexOf("document.getElementById('inline-error').scrollIntoView") !== -1, "my_test_app error 滚动目标为 inline-error");
var b64 = TPLS["base64toimg.html"];
ok(b64.indexOf(ERR_DIV) < b64.indexOf('<div class="form-actions"'), "base64toimg 错误区在 form-actions 之前（已移出 flex）");
ok(b64.indexOf('id="b64"') < b64.indexOf(ERR_DIV), "base64toimg 错误区紧邻 Base64 字段之后");
ok(TPLS["quicksort.html"].indexOf("main h1{font-size:1.5em;margin:.83em 0}") !== -1, "quicksort h1 同步原 h2 视觉（1.5em）");
ok(TPLS["shorturl.html"].indexOf(".card-header h1{font-size:1em}") !== -1, "shorturl h1 还原原 h4 视觉（1em）");

/* ---------- 7. confirm 不变与注册口径 ---------- */
var confirmTotal = 0;
tplNames.forEach(function (f) { confirmTotal += count(TPLS[f], "confirm("); });
jsFiles.forEach(function (p) { confirmTotal += count(fs.readFileSync(p, "utf8"), "confirm("); });
eq(confirmTotal, 60, "templates＋static/js confirm( 总数不变（60）");

var GO_SRC = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf8");
var activeSrc = GO_SRC.split("\n").filter(function (l) {
  return l.trim().indexOf("//") !== 0;
}).join("\n");
var slugRe = /"\/tools\/([^"]+)"/g, m, liveSlugs = [];
while ((m = slugRe.exec(activeSrc)) !== null) {
  if (liveSlugs.indexOf(m[1]) === -1) liveSlugs.push(m[1]);
}
eq(liveSlugs.length, 327, "活注册 Path 327 个");
eq(liveSlugs.length + 2, 329, "sitemap <loc> 口径 329＝327 活页＋首页＋索引（实数见 seo_routes）");
eq(liveSlugs.indexOf("postman"), -1, "postman 不在活推导内（/tools/postman 仍 404）");

console.log("alert_inline_feedback: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
