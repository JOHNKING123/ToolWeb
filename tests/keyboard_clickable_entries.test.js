/* 非交互元素点击入口键盘可达化（keyboard_clickable_entries）回归测试（零依赖）：
 * node tests/keyboard_clickable_entries.test.js
 * 缺陷：4 个活页共 17 处 span/div onclick 入口无 role/tabindex/键盘
 * 事件，键盘 Tab 无法到达、Enter/Space 无法触发，读屏不播报为可
 * 操作元素——relationship_calculator 10 处 span.rel-example 示例、
 * random_decision 4 处 span.rd-preset 预设、domain_check 1 处 JS
 * 字符串 span.whois-raw-toggle、app_detail div.screenshot-item 开
 * 截图弹窗＋span.screenshot-modal-close 关弹窗；另 static/js/
 * random_decision.js renderChips 动态生成 span.rd-chip（点击编辑）
 * 嵌套 span.rd-del（× 删除）同缺陷。postman 2 处留档不计。
 * 修法（体验打磨第 39 轮，PM 终选）：17 处改原生
 * <button type="button">（不用 role/tabindex 模拟），保留原 class/
 * onclick/文案逐字，页内 <style> 原 class 规则补 button UA 重置
 * 保视觉不变，每类补 :focus-visible 轮廓（弹窗内白色）；芯片改
 * span.rd-chip 容器内含并列 button.rd-chip-edit 与 button.rd-del
 * （防嵌套 button，去 stopPropagation）；Whois 展开钮同步
 * aria-expanded；截图项/关闭钮/prev/next 补 aria-label，弹窗补
 * role="dialog" aria-modal="true" aria-label="应用截图"。
 * 覆盖：活页模板与 static/js span/div onclick 恰 0、postman 恰 2、
 * 逐页 button 计数与 aria 锚点、CSS focus-visible/重置锚点、
 * 未注释 Path 327、sitemap <loc> 329 不变。
 * 回退验证：任一处 button 改回 span、或删一处 aria-label，本测试
 * 须失败；恢复后全过。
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
function countRe(s, re) { var m = s.match(re); return m ? m.length : 0; }

var ROOT = path.join(__dirname, "..");
var TPL_DIR = path.join(ROOT, "templates");
var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return f.endsWith(".html"); });
var TPLS = {};
tplNames.forEach(function (f) { TPLS[f] = fs.readFileSync(path.join(TPL_DIR, f), "utf8"); });

function walk(dir, out) {
  fs.readdirSync(dir).forEach(function (e) {
    var p = path.join(dir, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  });
  return out;
}

/* ---------- 1. 全仓 span/div onclick：活页与 static/js 恰 0，postman 恰 2 ---------- */
var NONINTERACTIVE_ONCLICK = /<(?:span|div)\b[^>]*\bonclick\s*=/g;
var liveHits = [];
tplNames.forEach(function (f) {
  if (f === "postman.html") return;
  var n = countRe(TPLS[f], NONINTERACTIVE_ONCLICK);
  if (n > 0) liveHits.push(f + "×" + n);
});
eq(liveHits.join(","), "", "活页模板 span/div onclick 恰 0");
eq(countRe(TPLS["postman.html"], NONINTERACTIVE_ONCLICK), 2, "postman.html span/div onclick 恰 2（留档）");
eq(countRe(TPLS["postman.html"], /<span\b[^>]*\bonclick\s*=/g), 1, "postman span onclick 恰 1（留档）");
eq(countRe(TPLS["postman.html"], /<div\b[^>]*\bonclick\s*=/g), 1, "postman div onclick 恰 1（留档）");

var jsHits = [];
walk(path.join(ROOT, "static", "js"), []).forEach(function (p) {
  var s = fs.readFileSync(p, "utf8");
  var n = countRe(s, NONINTERACTIVE_ONCLICK);
  if (n > 0) jsHits.push(path.relative(ROOT, p) + "×" + n);
});
eq(jsHits.join(","), "", "static/js span/div onclick 恰 0");

/* ---------- 2. relationship_calculator：10 个 button.rel-example ---------- */
var rel = TPLS["relationship_calculator.html"];
eq(count(rel, '<button type="button" class="rel-example" onclick="fillExample('), 5,
  "rel-example fillExample button 恰 5");
eq(count(rel, '<button type="button" class="rel-example" onclick="fillRevExample('), 5,
  "rel-example fillRevExample button 恰 5");
eq(countRe(rel, /<button type="button" class="rel-example"/g), 10, "button.rel-example 恰 10");
["爸爸的爸爸", "妈妈的姐妹", "爸爸的哥哥", "妻子的弟弟", "老公的妈妈",
 "舅妈", "婆婆", "小舅子", "嫂子", "表哥"].forEach(function (w) {
  ok(rel.indexOf(">" + w + "</button>") !== -1, "rel-example 文案逐字保留：" + w);
});
ok(rel.indexOf(".rel-example { font-family:inherit; line-height:inherit;") !== -1,
  "rel-example button 字体重置在位");
eq(count(rel, ".rel-example:focus-visible { outline:2px solid #2563eb; outline-offset:2px; }"), 1,
  "rel-example :focus-visible 轮廓恰 1");

/* ---------- 3. random_decision 预设 4 + 动态芯片 ---------- */
var rd = TPLS["random_decision.html"];
eq(countRe(rd, /<button type="button" class="rd-preset" onclick="rdLoadPreset\(/g), 4,
  "button.rd-preset 恰 4");
["🍜 中餐", "🍔 西餐", "🥗 轻食", "🧋 奶茶店"].forEach(function (w) {
  ok(rd.indexOf(">" + w + "</button>") !== -1, "rd-preset 文案逐字保留：" + w);
});
ok(rd.indexOf(".rd-preset { font-family:inherit; line-height:inherit;") !== -1,
  "rd-preset button 字体重置在位");
eq(count(rd, ".rd-preset:focus-visible { outline:2px solid #2563eb; outline-offset:2px; }"), 1,
  "rd-preset :focus-visible 轮廓恰 1");
ok(rd.indexOf(".rd-chip { display:inline-block; background:#dbeafe; color:#1d4ed8; border-radius:999px; padding:.25rem .8rem; margin:.2rem; font-size:.95rem; }") !== -1,
  "rd-chip 容器外观逐字且去 cursor:pointer");
eq(count(rd, ".rd-chip-edit { background:none; border:none; padding:0; font:inherit; color:inherit; cursor:pointer; }"), 1,
  "rd-chip-edit button 重置恰 1");
eq(count(rd, ".rd-chip .rd-del { background:none; border:none; padding:0; font:inherit; color:#93c5fd; cursor:pointer; margin-left:.4rem; font-weight:700; }"), 1,
  "rd-del button 重置（保留 margin-left/色）恰 1");
eq(count(rd, ".rd-chip .rd-del:hover { color:#dc2626; }"), 1, "rd-del hover 色保留恰 1");
eq(count(rd, ".rd-chip-edit:focus-visible, .rd-chip .rd-del:focus-visible { outline:2px solid #2563eb; outline-offset:1px; }"), 1,
  "芯片两 button :focus-visible 轮廓恰 1");

var rdJs = fs.readFileSync(path.join(ROOT, "static", "js", "random_decision.js"), "utf8");
eq(count(rdJs, "'<span class=\"rd-chip\">'"), 1, "renderChips rd-chip 纯容器恰 1（无 onclick/title）");
eq(count(rdJs, "'<button type=\"button\" class=\"rd-chip-edit\" title=\"点击编辑\" aria-label=\"编辑选项：' + esc(o) + '\" onclick=\"rdEditOption(' + i + ')\">' + esc(o) + '</button>'"), 1,
  "renderChips button.rd-chip-edit 模板串恰 1（aria-label=编辑选项：+esc(o)）");
eq(count(rdJs, "'<button type=\"button\" class=\"rd-del\" title=\"删除\" aria-label=\"删除选项：' + esc(o) + '\" onclick=\"rdDelOption(' + i + ')\">×</button></span>'"), 1,
  "renderChips button.rd-del 模板串恰 1（aria-label=删除选项：+esc(o)）");
eq(count(rdJs, "stopPropagation"), 0, "renderChips 已去 stopPropagation（容器不可点）");

/* ---------- 4. domain_check：Whois 展开 button + aria-expanded 同步 ---------- */
var dc = TPLS["domain_check.html"];
eq(countRe(dc, /<button type="button" class="whois-raw-toggle"/g), 1, "button.whois-raw-toggle 恰 1");
eq(count(dc, 'aria-expanded="false"'), 1, "whois-raw-toggle 初始 aria-expanded=false 恰 1");
ok(dc.indexOf("var r=this.nextElementSibling;var open=r.style.display!==\\'block\\';r.style.display=open?\\'block\\':\\'none\\';this.setAttribute(\\'aria-expanded\\',open?\\'true\\':\\'false\\')") !== -1,
  "whois-raw-toggle onclick 同步 aria-expanded 逐字在位");
ok(dc.indexOf(">显示/隐藏原始Whois信息</button>") !== -1, "whois-raw-toggle 文案逐字保留");
ok(dc.indexOf(".whois-raw-toggle { background:none; border:none; padding:0; font-family:inherit; line-height:inherit; text-align:left;") !== -1,
  "whois-raw-toggle button 重置在位");
eq(count(dc, ".whois-raw-toggle:focus-visible { outline:2px solid #2563eb; outline-offset:2px; }"), 1,
  "whois-raw-toggle :focus-visible 轮廓恰 1");

/* ---------- 5. app_detail：截图项/关闭钮/导航/弹窗语义 ---------- */
var ad = TPLS["app_detail.html"];
eq(count(ad, '<button type="button" class="screenshot-item" aria-label="查看截图 {{ add $index 1 }}" onclick="openScreenshotModal(\'{{ $screenshot }}\', {{ $index }})">'), 1,
  "button.screenshot-item 恰 1（模板口径，aria-label 查看截图 N）");
eq(count(ad, '<div class="screenshot-overlay" aria-hidden="true">'), 1,
  "screenshot-overlay aria-hidden=true 恰 1");
ok(ad.indexOf('alt="截图 {{ add $index 1 }}"') !== -1, "截图 img alt 逐字保留");
eq(count(ad, '<button type="button" class="screenshot-modal-close" aria-label="关闭截图" onclick="closeScreenshotModal()">&times;</button>'), 1,
  "button.screenshot-modal-close 恰 1（aria-label 关闭截图）");
eq(count(ad, '<button type="button" class="screenshot-nav prev" aria-label="上一张截图" onclick="changeScreenshot(-1)">'), 1,
  "prev 导航 button type+aria-label 上一张截图恰 1");
eq(count(ad, '<button type="button" class="screenshot-nav next" aria-label="下一张截图" onclick="changeScreenshot(1)">'), 1,
  "next 导航 button type+aria-label 下一张截图恰 1");
eq(count(ad, '<div id="screenshotModal" class="screenshot-modal" role="dialog" aria-modal="true" aria-label="应用截图">'), 1,
  "screenshotModal role=dialog aria-modal aria-label 恰 1");
eq(count(ad, 'role="dialog"'), 1, "app_detail role=dialog 恰 1");
["display: block;", "width: 100%;", "padding: 0;", "border: none;", "font: inherit;", "text-align: left;"]
  .forEach(function (d) {
    var block = ad.slice(ad.indexOf(".screenshot-item {"), ad.indexOf(".screenshot-item:hover"));
    ok(block.indexOf(d) !== -1, "screenshot-item button 重置含 " + d);
  });
ok(ad.indexOf(".screenshot-item:hover,\n        .screenshot-item:focus-visible {") !== -1,
  "screenshot-item hover 规则扩 :focus-visible 并列");
ok(ad.indexOf(".screenshot-item:focus-visible {\n            outline: 2px solid #2563eb;\n            outline-offset: 2px;") !== -1,
  "screenshot-item :focus-visible 轮廓在位");
ok(ad.indexOf(".screenshot-item img {\n            display: block;") !== -1,
  "screenshot-item img display:block 防基线间隙");
ok(ad.indexOf(".screenshot-item:hover .screenshot-overlay,\n        .screenshot-item:focus-visible .screenshot-overlay {") !== -1,
  "overlay 显示规则 hover/:focus-visible 并列");
["background: none;", "border: none;", "padding: 0;", "font-family: inherit;", "line-height: 1;"]
  .forEach(function (d) {
    var block = ad.slice(ad.indexOf(".screenshot-modal-close {"), ad.indexOf(".screenshot-modal-close:hover"));
    ok(block.indexOf(d) !== -1, "screenshot-modal-close button 重置含 " + d);
  });
ok(ad.indexOf(".screenshot-modal-close:focus-visible {\n            outline: 2px solid #fff;\n            outline-offset: 2px;") !== -1,
  "screenshot-modal-close :focus-visible 白色轮廓在位");

/* ---------- 6. 注册口径不变：Path 327、sitemap 329 ---------- */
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

console.log("keyboard_clickable_entries: " + pass + " passed, " + fail + " failed");
if (fail > 0) process.exit(1);
