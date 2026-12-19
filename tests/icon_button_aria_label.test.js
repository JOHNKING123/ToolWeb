/* 图标/emoji-only 按钮无 aria-label/title 清零回归测试（零依赖）：
 * node tests/icon_button_aria_label.test.js
 * 缺陷：9 页共 21 个按钮内文仅 Material 图标名、单个 emoji、单位
 * 缩写或英文预设词，无 aria-label/title，读屏只播报英文图标名
 * 或 emoji 名称、悬停无提示，与全站按钮中文文案口径不一致。
 * 修法（体验打磨第 43 轮）：21 处逐个在既有 button 开标签内补
 * 中文 aria-label 与同文 title，可见文案/图标/其余属性逐字不动，
 * 不改 JS 与样式；同组其余按钮（ease-in、Googlebot、watch 等）
 * 不在本轮口径内。
 * 覆盖：21 处逐页计数表锚定（pet_weight_tracker 10、
 * json_yaml/css_easing_generator/img_resize 各 2、余 5 页各 1），
 * 每处 aria-label/title 存在、非空、含中文且同文；全仓图标名
 * （snake_case）/单 emoji·符号按钮无 aria-label 且无 title 普查
 * 恰 0（英文词预设类以逐处表锚定，不进普查口径）；成组标签
 * 互不相同；活注册 Path 327、sitemap 口径 329 不变。
 * 回退验证：去掉任一处新补 aria-label，或把任一处 title 改与
 * aria-label 不同文，本测试均须失败。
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

/* 引号感知的 button 提取：返回开标签与去标签后的内文 */
function buttons(text) {
  var out = [], re = /<button\b/gi, m;
  while ((m = re.exec(text)) !== null) {
    var i = re.lastIndex, q = null;
    while (i < text.length) {
      var c = text.charAt(i);
      if (q) { if (c === q) q = null; }
      else if (c === '"' || c === "'") q = c;
      else if (c === ">") break;
      i++;
    }
    var tag = text.slice(m.index, i + 1);
    var end = text.toLowerCase().indexOf("</button>", i);
    var inner = end === -1 ? "" : text.slice(i + 1, end);
    inner = inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    out.push({ tag: tag, inner: inner });
    re.lastIndex = i + 1;
  }
  return out;
}
function attr(tag, name) {
  var m = tag.match(new RegExp("\\b" + name + '="([^"]*)"'));
  return m ? m[1] : null;
}

/* ---------- 1. 21 处逐页计数表锚定 ---------- */
/* [按钮内文, 期望 aria-label（= title）]，内文在页内唯一 */
var EXPECTED = {
  "pet_weight_tracker.html": [
    ["🐱", "选择猫头像"], ["🐶", "选择狗头像"], ["🐰", "选择兔头像"],
    ["🐹", "选择仓鼠头像"], ["🐷", "选择猪头像"], ["🐥", "选择小鸡头像"],
    ["🦜", "选择鹦鹉头像"], ["🐢", "选择乌龟头像"],
    ["kg", "体重单位：千克（kg）"], ["lb", "体重单位：磅（lb）"]
  ],
  "json_yaml.html": [
    ["arrow_forward", "转换 JSON/YAML"], ["swap_vert", "交换输入与输出"]
  ],
  "css_easing_generator.html": [
    ["linear", "载入 linear 预设（匀速）"], ["ease", "载入 ease 预设（缓动）"]
  ],
  "img_resize.html": [
    ["px", "尺寸单位：像素（px）"], ["mm", "尺寸单位：毫米（mm）"]
  ],
  "shorturl.html": [["content_copy", "复制短链接"]],
  "youtube_thumbnail_downloader.html": [["embed", "填入 embed 嵌入链接示例"]],
  "user_agent_parser.html": [["curl", "载入 curl 的 User-Agent 示例"]],
  "css_clip_path_generator.html": [["chevron", "载入 chevron 箭头形预设"]],
  "robots_txt_validator.html": [["*", "选择所有爬虫（*）"]]
};
var EXPECTED_COUNTS = {
  "pet_weight_tracker.html": 10, "json_yaml.html": 2,
  "css_easing_generator.html": 2, "img_resize.html": 2,
  "shorturl.html": 1, "youtube_thumbnail_downloader.html": 1,
  "user_agent_parser.html": 1, "css_clip_path_generator.html": 1,
  "robots_txt_validator.html": 1
};
eq(Object.keys(EXPECTED).length, 9, "锚定恰 9 页");

var actual = {}; /* file -> { inner -> {label, title} } */
var total = 0;
Object.keys(EXPECTED).forEach(function (file) {
  eq(EXPECTED[file].length, EXPECTED_COUNTS[file], file + " 锚定计数 " + EXPECTED_COUNTS[file]);
  total += EXPECTED[file].length;
  var btns = buttons(fs.readFileSync(path.join(TPL_DIR, file), "utf8"));
  actual[file] = {};
  EXPECTED[file].forEach(function (pair) {
    var inner = pair[0], want = pair[1];
    var hits = btns.filter(function (b) { return b.inner === inner; });
    eq(hits.length, 1, file + " 内文「" + inner + "」按钮恰 1 个");
    if (hits.length !== 1) return;
    var label = attr(hits[0].tag, "aria-label");
    var title = attr(hits[0].tag, "title");
    actual[file][inner] = { label: label, title: title };
    ok(label !== null && label.trim().length > 0, file + "「" + inner + "」aria-label 存在非空");
    ok(title !== null && title.trim().length > 0, file + "「" + inner + "」title 存在非空");
    ok(label !== null && /[一-鿿]/.test(label), file + "「" + inner + "」aria-label 含中文");
    eq(title, label, file + "「" + inner + "」title 与 aria-label 同文");
    eq(label, want, file + "「" + inner + "」aria-label 文案");
  });
});
eq(total, 21, "本轮锚定合计 21 处");

/* ---------- 2. 成组标签互不相同 ---------- */
function groupDistinct(file, inners, name) {
  var labels = inners.map(function (inner) {
    return actual[file][inner] && actual[file][inner].label;
  });
  var uniq = labels.filter(function (v, i) { return labels.indexOf(v) === i; });
  eq(uniq.length, labels.length, name + " 成组标签互不相同");
  ok(labels.indexOf(null) === -1 && labels.indexOf(undefined) === -1, name + " 成组标签均存在");
}
groupDistinct("pet_weight_tracker.html",
  ["🐱", "🐶", "🐰", "🐹", "🐷", "🐥", "🦜", "🐢"], "8 个宠物头像");
groupDistinct("pet_weight_tracker.html", ["kg", "lb"], "体重单位 kg/lb");
groupDistinct("img_resize.html", ["px", "mm"], "尺寸单位 px/mm");
groupDistinct("css_easing_generator.html", ["linear", "ease"], "easing 预设 linear/ease");
groupDistinct("json_yaml.html", ["arrow_forward", "swap_vert"], "json_yaml 转换/交换");

/* ---------- 3. 全仓普查：图标名/单 emoji 无名按钮恰 0 ---------- */
var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return /\.html$/.test(f); }).sort();
var census = 0, unnamed = [];
tplNames.forEach(function (file) {
  buttons(fs.readFileSync(path.join(TPL_DIR, file), "utf8")).forEach(function (b) {
    var isIconName = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(b.inner);
    var isSingleEmoji = b.inner.length > 0 && b.inner.length <= 4 &&
      !/[A-Za-z0-9一-鿿]/.test(b.inner);
    if (!isIconName && !isSingleEmoji) return;
    census++;
    if (attr(b.tag, "aria-label") === null && attr(b.tag, "title") === null) {
      unnamed.push(file + "「" + b.inner + "」");
    }
  });
});
ok(census > 0, "普查口径命中按钮数 > 0（实得 " + census + "）");
eq(unnamed.length, 0, "图标名/单 emoji 无 aria-label 且无 title 按钮恰 0" +
  (unnamed.length ? "，残留：" + unnamed.join("、") : ""));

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
eq(liveSlugs.length + 2, 329, "sitemap <loc> 口径 329＝327 活页＋首页＋索引");
eq(liveSlugs.indexOf("postman"), -1, "postman 不在活推导内（/tools/postman 仍 404）");

console.log("icon_button_aria_label: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
