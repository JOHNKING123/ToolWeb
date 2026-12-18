/* 无名 canvas 清零（canvas_aria_label）回归测试（零依赖）：
 * node tests/canvas_aria_label.test.js
 * 缺陷：templates 共 66 个 canvas／45 页，其中 54 个／35 页无
 * role/aria-label/aria-hidden，读屏用户分不清预览、图表还是
 * 可操作区，与 img 已全量补 alt 的口径不一致。
 * 修法（体验打磨第 42 轮，PM 终选＋开发轮实测校正）：逐个分类
 * ——信息型补 role="img"＋中文 aria-label（标签说清内容、成对
 * 可区分）；交互型只补含操作方式的中文 aria-label（不加
 * role="img"、不加 tabindex，无键盘绘制等价操作不新增无效
 * 焦点停靠）；纯 overlay/隐藏补 aria-hidden="true"；既有 12 个
 * 已标注 canvas 逐字不动。
 * 口径校正：PM 分类信息型 40／交互型 11／隐藏 3，开发轮实测
 * pwm-overlay（pdf_watermark 水印叠加层）无任何指针处理——
 * pdf-watermark.js 仅 redrawOverlay 重绘水印、无 pointer/mouse/
 * touch/click 绑定，并非可拖拽层；按 PM 条款「实测无指针处理
 * 改归信息型并记录 id 与理由」改归信息型（role="img"＋
 * 「水印效果预览层」）。故实际信息型 41／交互型 10／隐藏 3，
 * 总数守恒 54、无名归零不变；改后终局 role="img" 恰 43
 * （既有 2＋本轮 41）、仅 aria-label 恰 20（既有 10＋本轮 10）、
 * aria-hidden 恰 3。
 * 覆盖：全仓 templates canvas 普查（总数 66、无名 0、分类计数
 * 43/20/3）；本轮 54 个 id 逐个分类锚定；每处 aria-label 非空、
 * 成对画布标签互不相同；活注册 Path 327、sitemap 口径 329、
 * postman 不在活推导内。
 * 回退验证：去掉任一处新补 aria-label，或把 ocr-overlay 改成
 * aria-label 去掉 aria-hidden，本测试均须失败。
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
var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return /\.html$/.test(f); }).sort();
eq(tplNames.length, 349, "模板文件 349 个");

/* 引号感知的 canvas 开标签提取 */
function canvasTags(text) {
  var tags = [], re = /<canvas\b/gi, m;
  while ((m = re.exec(text)) !== null) {
    var i = re.lastIndex, q = null;
    while (i < text.length) {
      var c = text.charAt(i);
      if (q) { if (c === q) q = null; }
      else if (c === '"' || c === "'") q = c;
      else if (c === ">") break;
      i++;
    }
    tags.push(text.slice(m.index, i + 1));
    re.lastIndex = i + 1;
  }
  return tags;
}
function attr(tag, name) {
  var m = tag.match(new RegExp("\\b" + name + '="([^"]*)"'));
  return m ? m[1] : null;
}

var byId = {}, total = 0, unnamed = 0, roleImg = 0, labelOnly = 0, hidden = 0, pages = {};
tplNames.forEach(function (f) {
  var text = fs.readFileSync(path.join(TPL_DIR, f), "utf8");
  canvasTags(text).forEach(function (tag) {
    total++; pages[f] = true;
    var id = attr(tag, "id");
    ok(!!id, f + " canvas 带 id：" + tag);
    ok(!byId[id], "canvas id 全仓唯一：" + id);
    byId[id] = { file: f, tag: tag, role: attr(tag, "role"),
      label: attr(tag, "aria-label"), hidden: attr(tag, "aria-hidden") };
    if (byId[id].role === "img") roleImg++;
    else if (byId[id].label !== null) labelOnly++;
    if (byId[id].hidden !== null) hidden++;
    if (!byId[id].role && byId[id].label === null && byId[id].hidden === null) unnamed++;
    if (byId[id].label !== null) ok(byId[id].label.trim().length > 0, id + " aria-label 非空");
  });
});

/* ---------- 1. 普查锚点 ---------- */
eq(total, 66, "templates canvas 总数恰 66");
eq(Object.keys(pages).length, 45, "含 canvas 模板恰 45 页");
eq(unnamed, 0, "无 role/aria-label/aria-hidden 的 canvas 恰 0");
eq(roleImg, 43, 'role="img" 恰 43（既有 2＋本轮信息型 41）');
eq(labelOnly, 20, "仅 aria-label 恰 20（既有 10＋本轮交互型 10）");
eq(hidden, 3, "aria-hidden 恰 3");

/* ---------- 2. 本轮 54 个 id 逐个分类锚定 ---------- */
var INFO = ["st-preview", "pwm-page", "pwm-overlay", "pan-page", "pcz-prev-before", "pcz-prev-after", "pgs-page", "stg-cmp-carrier", "stg-cmp-stego", "px-src-canvas", "px-out-canvas", "cs-canvas", "cs-print-canvas", "rf-orig-canvas", "rf-eff-canvas", "ipm-sheet", "pwt-chart", "st-curve-dl", "st-curve-ul", "wc-canvas", "gc-prev-orig", "gc-prev-new", "sg-canvas", "ph-canvas", "tc-canvas", "nfr-canvas-orig", "nfr-canvas-restored", "qrs-canvas", "fgb-gl", "fgb-hist", "gm-preview", "pd-src-canvas", "pd-bp-canvas", "pc-preview", "dc-wave", "rt-canvas", "sig-orig", "sig-result", "vr-wave-orig", "vr-wave-result", "vr-wave"];
var INTER = ["im-canvas", "pan-overlay", "ia-canvas", "pgs-pad", "ipm-crop", "icp-canvas", "sig-pad", "db-canvas", "at-canvas", "lis-overview"];
var HIDDEN = ["ocr-overlay", "icp-mag", "sig-src"];
eq(INFO.length, 41, "信息型表 41 个（含实测改归的 pwm-overlay）");
eq(INTER.length, 10, "交互型表 10 个");
eq(HIDDEN.length, 3, "隐藏表 3 个");
eq(INFO.length + INTER.length + HIDDEN.length, 54, "本轮处置合计 54");
INFO.forEach(function (id) {
  var c = byId[id];
  ok(!!c, "信息型 canvas 存在：" + id);
  if (!c) return;
  eq(c.role, "img", id + ' role="img"');
  ok(c.label !== null && c.label.trim().length > 0, id + " 带非空 aria-label");
  eq(c.hidden, null, id + " 不带 aria-hidden");
});
INTER.forEach(function (id) {
  var c = byId[id];
  ok(!!c, "交互型 canvas 存在：" + id);
  if (!c) return;
  ok(c.label !== null && c.label.trim().length > 0, id + " 带非空 aria-label");
  eq(c.role, null, id + " 交互型不加 role");
  eq(c.hidden, null, id + " 不带 aria-hidden");
  eq(attr(c.tag, "tabindex"), null, id + " 不加 tabindex");
});
HIDDEN.forEach(function (id) {
  var c = byId[id];
  ok(!!c, "隐藏 canvas 存在：" + id);
  if (!c) return;
  eq(c.hidden, "true", id + ' aria-hidden="true"');
  eq(c.label, null, id + " 不带 aria-label（避免重复播报）");
});

/* ---------- 3. 成对画布标签互不相同 ---------- */
var PAIRS = [["pcz-prev-before","pcz-prev-after"], ["stg-cmp-carrier","stg-cmp-stego"], ["px-src-canvas","px-out-canvas"], ["cs-canvas","cs-print-canvas"], ["rf-orig-canvas","rf-eff-canvas"], ["st-curve-dl","st-curve-ul"], ["gc-prev-orig","gc-prev-new"], ["nfr-canvas-orig","nfr-canvas-restored"], ["pd-src-canvas","pd-bp-canvas"], ["sig-orig","sig-result"], ["vr-wave-orig","vr-wave-result"], ["pwm-page","pwm-overlay"], ["pan-page","pan-overlay"], ["fgb-gl","fgb-hist"]];
PAIRS.forEach(function (p) {
  ok(byId[p[0]] && byId[p[1]] && byId[p[0]].label !== byId[p[1]].label,
    "成对标签不同：" + p[0] + " / " + p[1]);
});

/* ---------- 4. 注册口径不变 ---------- */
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

console.log("canvas_aria_label: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
