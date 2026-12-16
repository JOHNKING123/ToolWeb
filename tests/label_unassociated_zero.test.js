/* 剩余 label 未关联清零（label_unassociated_zero）回归测试（零依赖）：
 * node tests/label_unassociated_zero.test.js
 * 缺陷：37 轮紧邻口径补齐后，活页仍有 78 处／43 页 label 无 for
 * 且不包裹控件（另 postman 留档 3 处）。逐处复核真实构成 13／63／2：
 * ①单控件标签 13 处（resume_builder 11 处控件无 id、gif_maker
 * 「循环播放」与 long_image_slice「智能微调」控件已有 id）；
 * ②组标签／区块标题 63 处／40 页（单选组、按钮组、预览标题等，
 * 盲配 for 反而错误）；③纯占位标签 2 处（countdown_timer 两处
 * &nbsp;，只为撑齐字段行高）。
 * 修法（体验打磨第 40 轮，PM 终选）：①13 处补 for（resume_builder
 * 11 控件补 id、data-rbf 逐字保留）；②63 处改
 * <span class="group-label">（meeting／search 保留 mi-label／
 * sr-label 合并 class），页内字段／行标题 label 规则加并列
 * .group-label 选择器保视觉零回归，17 个动态／独立容器补
 * role="group"＋aria-label；③占位 2 处改 span.group-label＋
 * aria-hidden。postman 3 处维持留档不动。
 * 覆盖：全仓 label 无 for 不包裹活页恰 0、postman 恰 3；13 处
 * for 逐字锚定且无悬空；group-label 合计恰 65 逐页计数锚定；
 * 17 容器 role／aria-label 锚点与既有组 aria 不变；活注册
 * Path 327、sitemap 口径 329、postman 不在活推导内。
 * 回退验证：把任一处 span.group-label 改回 label、或去掉
 * resume_builder 任一处 for，本测试均须失败。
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
function count(text, needle) { return text.split(needle).length - 1; }

var ROOT = path.join(__dirname, "..");
var TPL_DIR = path.join(ROOT, "templates");
var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return /\.html$/.test(f); }).sort();
eq(tplNames.length, 349, "模板文件 349 个");
var TPLS = {};
tplNames.forEach(function (f) { TPLS[f] = fs.readFileSync(path.join(TPL_DIR, f), "utf8"); });

/* ---------- 1. 全仓 label 无 for 且不包裹控件：活页 0、postman 3 ---------- */
var LABEL_RE = /<label\b([^>]*)>([\s\S]*?)<\/label>/gi;
var liveNoFor = 0, livePages = [], postmanNoFor = 0;
tplNames.forEach(function (f) {
  var m, n = 0;
  LABEL_RE.lastIndex = 0;
  while ((m = LABEL_RE.exec(TPLS[f])) !== null) {
    if (/\bfor\s*=/.test(m[1])) continue;
    if (/<(input|select|textarea)\b/i.test(m[2])) continue;
    n++;
  }
  if (f === "postman.html") postmanNoFor = n;
  else if (n > 0) { liveNoFor += n; livePages.push(f + ":" + n); }
});
eq(liveNoFor, 0, "活页 label 无 for 不包裹恰 0（残留：" + livePages.join("、") + "）");
eq(postmanNoFor, 3, "postman 留档模板无 for 不包裹 label 仍恰 3（未动）");

/* ---------- 2. 单控件 13 处 for 逐字锚定 ---------- */
/* resume_builder：[新 id, 控件标签, data-rbf] */
var RB = [
  ["rb-basic-name", "input", "basic.name"],
  ["rb-basic-gender", "input", "basic.gender"],
  ["rb-basic-birth", "input", "basic.birth"],
  ["rb-basic-city", "input", "basic.city"],
  ["rb-basic-phone", "input", "basic.phone"],
  ["rb-basic-email", "input", "basic.email"],
  ["rb-intention-position", "input", "intention.position"],
  ["rb-intention-city", "input", "intention.city"],
  ["rb-intention-salary", "input", "intention.salary"],
  ["rb-skills", "textarea", "skills"],
  ["rb-honors", "textarea", "honors"]
];
var rb = TPLS["resume_builder.html"];
RB.forEach(function (row) {
  eq(count(rb, '<label for="' + row[0] + '">'), 1, "resume_builder label for=\"" + row[0] + "\" 恰 1 处");
  eq(count(rb, 'id="' + row[0] + '"'), 1, "resume_builder 控件 id=\"" + row[0] + "\" 恰 1 处");
  ok(new RegExp("<" + row[1] + "\\b[^>]*\\bid=\"" + row[0] + "\"[^>]*\\bdata-rbf=\"" +
    row[2].replace(".", "\\.") + "\"").test(rb),
    "resume_builder " + row[0] + " 为 " + row[1] + " 且 data-rbf=\"" + row[2] + "\" 保留");
});
eq(count(TPLS["gif_maker.html"], '<label for="gm-loop">循环播放</label>'), 1,
  "gif_maker「循环播放」for=\"gm-loop\" 恰 1 处");
eq(count(TPLS["gif_maker.html"], 'id="gm-loop"'), 1, "gif_maker 控件 id=\"gm-loop\" 恰 1 处");
eq(count(TPLS["long_image_slice.html"], '<label for="lis-tune">智能微调</label>'), 1,
  "long_image_slice「智能微调」for=\"lis-tune\" 恰 1 处");
eq(count(TPLS["long_image_slice.html"], 'id="lis-tune"'), 1, "long_image_slice 控件 id=\"lis-tune\" 恰 1 处");

/* 三页全部 label for 对应本页唯一控件 id、无悬空 */
["resume_builder.html", "gif_maker.html", "long_image_slice.html"].forEach(function (f) {
  var text = TPLS[f], idCounts = {}, im, idRe = /\bid\s*=\s*"([^"]+)"/g;
  while ((im = idRe.exec(text)) !== null) idCounts[im[1]] = (idCounts[im[1]] || 0) + 1;
  var fm, forRe = /<label\b[^>]*\bfor\s*=\s*"([^"]+)"/g, dangling = [];
  while ((fm = forRe.exec(text)) !== null) {
    if (idCounts[fm[1]] !== 1) dangling.push(fm[1]);
  }
  eq(dangling.length, 0, f + " label for 均对应唯一控件 id（异常：" + dangling.join("、") + "）");
});

/* ---------- 3. group-label 合计 65（63 组／标题＋2 占位）逐页锚定 ---------- */
var GROUP_LABEL = {
  "img_stitch": 4, "lorem_ipsum_generator": 3, "metronome": 3, "pdf_to_word": 3,
  "text_to_card": 3, "aa_bill_splitter": 2, "barcode_generator": 2, "countdown_timer": 2,
  "doodle_board": 2, "img_resize": 2, "long_image_slice": 2, "mental_math_quiz": 2,
  "pdf_compress": 2, "pdf_encrypt": 2, "pdf_to_ppt": 2, "pdf_to_word_batch": 2,
  "pindou_blueprint": 2, "pixel_art_converter": 2, "big_sign_display": 1, "chart_generator": 1,
  "cross_stitch_pattern": 1, "csv_json": 1, "hanzi_stroke_order": 1, "html_entities": 1,
  "img2base64": 1, "img_compress": 1, "img_convert": 1, "img_retro_filter": 1,
  "llms_txt_generator": 1, "meeting_invite_generator": 1, "music_visualizer": 1, "og_card_preview": 1,
  "running_pace_calc": 1, "scrolling_subtitle_generator": 1, "search_router": 1, "signature_capture": 1,
  "slowed_reverb": 1, "timestamp": 1, "uuid_generator": 1, "vocal_remover": 1,
  "watermark": 1
};
var glTotal = 0, glPages = 0;
tplNames.forEach(function (f) {
  var name = f.replace(/\.html$/, "");
  var n = (TPLS[f].match(/<span class="[^"]*\bgroup-label\b[^"]*"/g) || []).length;
  eq(n, GROUP_LABEL[name] || 0, name + " group-label 恰 " + (GROUP_LABEL[name] || 0) + " 处");
  glTotal += n;
  if (n > 0) glPages++;
});
eq(glTotal, 65, "group-label 活页合计恰 65（63 组／标题＋2 占位）");
eq(glPages, 41, "group-label 分布 41 页（40 组／标题页＋countdown_timer 占位）");
eq(count(TPLS["countdown_timer.html"], '<span class="group-label" aria-hidden="true">&nbsp;</span>'), 2,
  "countdown_timer 两处占位 span.group-label＋aria-hidden");
eq(count(TPLS["meeting_invite_generator.html"], '<span class="mi-label group-label">提醒</span>'), 1,
  "meeting_invite_generator 保留 mi-label 合并 class");
eq(count(TPLS["search_router.html"], '<span class="sr-label group-label">社区板块</span>'), 1,
  "search_router 保留 sr-label 合并 class");

/* ---------- 4. 17 容器 role="group"＋aria-label 锚点 ---------- */
var CONTAINERS = {
  "aa_bill_splitter": [["aa-exp-parts", "参与分摊人"]],
  "barcode_generator": [["typeSelector", "条形码类型"]],
  "chart_generator": [["cg-vcols", "数值列（可多选，分组对比）"]],
  "cross_stitch_pattern": [["cs-viewmode", "预览模式"]],
  "img_retro_filter": [["rf-quality", "JPEG 质量"]],
  "llms_txt_generator": [["llg-sections", "内容分节"]],
  "meeting_invite_generator": [["mi-reminders", "提醒"]],
  "mental_math_quiz": [["mmq-grades", "年级"], ["mmq-counts", "题数"]],
  "metronome": [["mt-presets", "BPM 预设"], ["mt-sig", "拍号"], ["mt-timbre", "节拍音色"]],
  "pindou_blueprint": [["pd-beadsize", "豆子规格"], ["pd-view", "预览模式"]],
  "pixel_art_converter": [["px-scale", "导出放大倍数"]],
  "search_router": [["sr-boards", "社区板块"]],
  "slowed_reverb": [["sr-reverb-cards", "混响预设"]]
};
var containerTotal = 0;
Object.keys(CONTAINERS).forEach(function (page) {
  CONTAINERS[page].forEach(function (row) {
    containerTotal++;
    eq(count(TPLS[page + ".html"], 'id="' + row[0] + '" role="group" aria-label="' + row[1] + '"'), 1,
      page + " #" + row[0] + " role=\"group\" aria-label=\"" + row[1] + "\" 恰 1 处");
  });
});
eq(containerTotal, 17, "补组命名容器恰 17 个");
/* 既有组 aria-label 逐字不变 */
[["img_stitch", "拼接方向"], ["img_stitch", "背景色预设"], ["img_stitch", "对齐方式"],
 ["img_stitch", "导出格式"], ["long_image_slice", "目标比例"], ["long_image_slice", "导出格式"],
 ["img_resize", "尺寸单位"]].forEach(function (row) {
  eq(count(TPLS[row[0] + ".html"], 'role="group" aria-label="' + row[1] + '"'), 1,
    row[0] + " 既有 role=\"group\" aria-label=\"" + row[1] + "\" 不变");
});
eq(count(TPLS["pixel_art_converter.html"], 'role="radiogroup" aria-label="调色板选择"'), 1,
  "pixel_art_converter 既有 radiogroup 调色板选择不变");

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
eq(liveSlugs.length + 2, 329, "sitemap <loc> 口径 329＝327 活页＋首页＋索引（实数见 seo_routes）");
eq(liveSlugs.indexOf("postman"), -1, "postman 不在活推导内（/tools/postman 仍 404）");

console.log("label_unassociated_zero: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
