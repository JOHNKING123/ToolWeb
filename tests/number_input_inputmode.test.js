/* 数字 input 无 inputmode 清零（number_input_inputmode）回归测试（零依赖）：
 * node tests/number_input_inputmode.test.js
 * 缺陷：templates type="number" 共 216 个，仅 2 个带 inputmode
 * （img_target_kb #ikb-target、mental_math_quiz #mmq-answer，均
 * numeric），214 个／72 页无；其中 step="any" 37＋小数 step 37
 * （0.01×18、0.1×13、0.5×6）共 74 处明确需小数点，iOS 数字
 * 键盘常无小数点键、用户须切键盘或输不进小数，整数 step 与
 * 无 step 整数语义者亦无 numeric 键盘提示。
 * 修法（体验打磨第 45 轮，PM 终选）：78 处补 inputmode="decimal"
 * ——step="any" 37＋小数 step 37＋可负整数 4 处（css_button_generator
 * #cbg-shadow-x-num/#cbg-shadow-y-num/#cbg-shadow-spread-num、
 * css_flexbox_generator #cfb-order，借 decimal 键盘负号）；
 * 136 处补 inputmode="numeric"——其余整数 step 72＋无 step
 * 整数语义 64。仅在既有 input 开标签加属性，既有已标 2 处与
 * text 类 inputmode 不动；postman 死页无数字 input。
 * 口径：script/style 与注释内的 <input 字样不计入元素普查。
 * 覆盖：普查（216、漏标 0、decimal 78、numeric 138）；分类
 * 规则逐个断言（step=any/小数 step/min<0 必 decimal、其余必
 * numeric）；4 处可负整数逐 id；72 页逐页计数表；既有已标
 * 2 处；活注册 Path 327、sitemap 口径 329。
 * 回退验证：去掉任一处新补 inputmode，或把任一小数 step 处
 * 改 numeric，本测试均须失败。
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

/* 去掉注释与 script/style 内容，只留静态 HTML */
function staticHtml(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "");
}

/* 引号感知的 input 开标签提取 */
function inputTags(text) {
  var tags = [], re = /<input\b/gi, m;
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
  var m = tag.match(new RegExp("\\b" + name + '="([^"]*)"')) ||
          tag.match(new RegExp("\\b" + name + "='([^']*)'"));
  return m ? m[1] : null;
}

/* 分类规则：step=any／小数 step／min<0 必 decimal，其余必 numeric */
function expectedMode(tag) {
  var step = attr(tag, "step"), min = attr(tag, "min");
  if (step !== null && step.toLowerCase() === "any") return "decimal";
  if (step !== null && isFinite(parseFloat(step)) && parseFloat(step) % 1 !== 0) return "decimal";
  if (min !== null && isFinite(parseFloat(min)) && parseFloat(min) < 0) return "decimal";
  return "numeric";
}

var total = 0, missing = 0, byMode = {}, byFile = {}, byFileId = {};
tplNames.forEach(function (f) {
  var text = staticHtml(fs.readFileSync(path.join(TPL_DIR, f), "utf8"));
  inputTags(text).forEach(function (tag) {
    if ((attr(tag, "type") || "").toLowerCase() !== "number") return;
    total++;
    var mode = attr(tag, "inputmode");
    if (mode === null) {
      missing++;
      ok(false, f + " 数字 input 缺 inputmode：" + tag);
    } else {
      byMode[mode] = (byMode[mode] || 0) + 1;
      eq(mode, expectedMode(tag), f + " 分类规则：" + tag);
    }
    byFile[f] = (byFile[f] || 0) + 1;
    var id = attr(tag, "id");
    if (id) byFileId[f + "#" + id] = mode;
  });
});

/* ---------- 1. 普查锚点 ---------- */
eq(total, 216, "type=number 共 216 个");
eq(missing, 0, "无 inputmode 者恰 0");
eq(byMode.decimal, 78, 'inputmode="decimal" 恰 78（any 37＋小数 step 37＋可负整数 4）');
eq(byMode.numeric, 138, 'inputmode="numeric" 恰 138（本轮 136＋既有 2）');
eq(Object.keys(byMode).length, 2, "inputmode 取值种类恰 2");

/* ---------- 2. 可负整数 4 处逐 id（借 decimal 键盘负号） ---------- */
eq(byFileId["css_button_generator.html#cbg-shadow-x-num"], "decimal", "cbg-shadow-x-num→decimal");
eq(byFileId["css_button_generator.html#cbg-shadow-y-num"], "decimal", "cbg-shadow-y-num→decimal");
eq(byFileId["css_button_generator.html#cbg-shadow-spread-num"], "decimal", "cbg-shadow-spread-num→decimal");
eq(byFileId["css_flexbox_generator.html#cfb-order"], "decimal", "cfb-order→decimal");

/* ---------- 3. 既有已标 2 处不动 ---------- */
eq(byFileId["img_target_kb.html#ikb-target"], "numeric", "既有 ikb-target numeric 不动");
eq(byFileId["mental_math_quiz.html#mmq-answer"], "numeric", "既有 mmq-answer numeric 不动");
eq(byFile["postman.html"] || 0, 0, "postman 无数字 input（死页不动）");

/* ---------- 4. 本轮 72 页逐页计数表 ---------- */
var EXPECTED_PAGES = {
  "aa_bill_splitter.html": 2, "ai_token_counter.html": 1,
  "annual_leave_optimizer.html": 1, "audio_merger.html": 2,
  "audio_trimmer.html": 2, "barcode_generator.html": 2,
  "batch_random_generator.html": 3, "bmi_calc.html": 2,
  "bmr_tdee_calc.html": 3, "bulk_image_resizer.html": 1,
  "countdown_timer.html": 9, "cron_generator.html": 15,
  "cross_stitch_pattern.html": 3, "css_button_generator.html": 12,
  "css_clamp_calculator.html": 5, "css_easing_generator.html": 5,
  "css_flexbox_generator.html": 5, "css_grid_generator.html": 4,
  "css_keyframe_generator.html": 7, "css_loader_generator.html": 3,
  "css_text_shadow_generator.html": 1, "csv_editor.html": 2,
  "csv_table_viewer.html": 1, "distance_calc.html": 4,
  "doodle_board.html": 1, "envelope_printer.html": 6,
  "final_grade.html": 6, "fps_gpu_benchmark.html": 1,
  "gif_compress.html": 1, "gif_maker.html": 2,
  "heart_rate_zones.html": 3, "img_compress.html": 1,
  "img_resize.html": 3, "invoice_generator.html": 1,
  "long_image_slice.html": 2, "lorem_ipsum_generator.html": 2,
  "math_worksheet_generator.html": 2, "metronome.html": 1,
  "mock_data_generator.html": 2, "password_generator.html": 1,
  "pdf_annotate.html": 1, "pdf_sign.html": 1,
  "percentage_calc.html": 14, "pet_weight_tracker.html": 4,
  "placeholder_image_generator.html": 2, "prettier_config_generator.html": 2,
  "protein_intake_calc.html": 1, "qrcode.html": 1,
  "quotation_generator.html": 1, "rag_chunk_preview.html": 2,
  "reading_time.html": 4, "retro_text_fx.html": 1,
  "running_pace_calc.html": 11, "score_stats.html": 2,
  "sheet_split.html": 1, "skeleton_screen_generator.html": 1,
  "slug_generator.html": 1, "subnet_calculator.html": 1,
  "subtitle_editor.html": 1, "svg_background_generator.html": 3,
  "text_fixed_width_wrapper.html": 1, "time_decimal.html": 1,
  "triangle_solver.html": 6, "ulid_nanoid_generator.html": 2,
  "uuid_generator.html": 1, "video_frame_extractor.html": 5,
  "video_to_audio.html": 2, "watermark.html": 3,
  "wedding_seating_chart.html": 3, "white_noise_generator.html": 1,
  "wordcloud_generator.html": 3, "xlsx_viewer.html": 1
};
eq(Object.keys(EXPECTED_PAGES).length, 72, "本轮逐页计数表恰 72 页");
Object.keys(EXPECTED_PAGES).forEach(function (f) {
  eq(byFile[f], EXPECTED_PAGES[f], f + " 数字 input " + EXPECTED_PAGES[f] + " 个");
});
eq(Object.keys(byFile).length, 74, "含数字 input 的模板恰 74 个（本轮 72＋既有已标 2 页）");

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

console.log("number_input_inputmode: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
