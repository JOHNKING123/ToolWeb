/* label 未关联 for= 补齐（label_for_association）回归测试（零依赖）：
 * node tests/label_for_association.test.js
 * 缺陷：59 个活页模板共 250 处 label 无 for 属性、且不包裹控件，
 * 点击标签不能聚焦对应输入控件、辅助技术读不出字段名；表单密集
 * 的 CSS 生成器类页面受累最重（css_button_generator 与
 * css_shadow_radius_generator 各 18 处、quotation_generator 15 处）。
 * 修法（体验打磨第 37 轮，PM 终选）：250 处 label 各补
 * for="<紧邻控件既有 id>"，只增属性，不改控件 id／JS／样式／文案；
 * postman 留档模板 2 处不补（维持 404）。
 * 口径（紧邻）：label 不包裹控件，其后仅空白或 div／span 开标签，
 * 即紧邻带 id 的 input／select／textarea。
 * 覆盖：紧邻口径复算活页无 for 恰 0、postman 恰 2；59 页逐页
 * for 值清单逐字锚定（合计 250，每值恰出现一次且对应本页唯一
 * 控件 id）；全仓 label for 悬空恰 0；活注册 Path 327、sitemap
 * 口径 329、postman 不在活推导内。
 * 回退验证：去掉任一处新增 for、或把一处 for 改为不存在的 id，
 * 本测试均须失败。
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

/* 59 页本轮新增 for 值清单（逐页计数与 BACKLOG 第 37 轮计数表一致，
 * 合计 250；顺序为页内出现顺序） */
var EXPECTED = {
  "css_button_generator": ["cbg-bg-color", "cbg-bg-opacity", "cbg-border-width", "cbg-border-style", "cbg-border-color", "cbg-radius", "cbg-pad-y", "cbg-pad-x", "cbg-font-color", "cbg-font-size", "cbg-font-weight", "cbg-letter-spacing", "cbg-shadow-x", "cbg-shadow-y", "cbg-shadow-blur", "cbg-shadow-spread", "cbg-shadow-color", "cbg-shadow-opacity"],
  "css_shadow_radius_generator": ["csr-ox", "csr-oy", "csr-blur", "csr-spread", "csr-color", "csr-opacity", "csr-h-all", "csr-v-all", "csr-h-tl", "csr-h-tr", "csr-h-br", "csr-h-bl", "csr-v-tl", "csr-v-tr", "csr-v-br", "csr-v-bl", "csr-box-bg", "csr-page-bg"],
  "quotation_generator": ["qt-seller-company", "qt-seller-contact", "qt-seller-phone", "qt-seller-address", "qt-buyer-company", "qt-buyer-contact", "qt-buyer-phone", "qt-buyer-address", "qt-discount", "qt-tax", "qt-date", "qt-valid", "qt-no", "qt-remark", "qt-signer"],
  "countdown_timer": ["ct-cd-h", "ct-cd-m", "ct-cd-s", "ct-preset-name-cd", "ct-pomo-focus", "ct-pomo-short", "ct-pomo-long", "ct-pomo-rounds", "ct-preset-name-pomo", "ct-al-hour", "ct-al-min", "ct-al-repeat", "ct-sound"],
  "css_clip_path_generator": ["ccp-circle-radius", "ccp-circle-cx", "ccp-circle-cy", "ccp-ellipse-rx", "ccp-ellipse-ry", "ccp-ellipse-cx", "ccp-ellipse-cy", "ccp-inset-top", "ccp-inset-right", "ccp-inset-bottom", "ccp-inset-left", "ccp-inset-round", "ccp-bg-file"],
  "css_flexbox_generator": ["cfb-direction", "cfb-wrap", "cfb-justify", "cfb-align-items", "cfb-align-content", "cfb-gap", "cfb-item-count", "cfb-item-select", "cfb-grow", "cfb-shrink", "cfb-basis", "cfb-order", "cfb-align-self"],
  "invoice_generator": ["inv-seller-name", "inv-seller-tax", "inv-seller-addr", "inv-seller-bank", "inv-seller-drawer", "inv-buyer-name", "inv-buyer-tax", "inv-discount", "inv-date", "inv-no", "inv-remark"],
  "css_gradient_generator": ["cg-angle", "cg-radial-shape", "cg-radial-pos", "cg-radial-x", "cg-radial-y", "cg-conic-from", "cg-conic-pos", "cg-color", "cg-alpha", "cg-pos"],
  "img_retro_filter": ["rf-kodak-s", "rf-fuji-s", "rf-ccd-s", "rf-faded-s", "rf-bw-s", "rf-leak-s", "rf-leak-pos", "rf-vig-s", "rf-grain-int", "rf-grain-size"],
  "wedding_seating_chart": ["seat-couple1", "seat-couple2", "seat-date", "seat-venue", "seat-guests", "seat-tables", "seat-pertable", "seat-reserved"],
  "final_grade": ["fg-usual", "fg-w-usual", "fg-mid", "fg-w-mid", "fg-w-final", "fg-target"],
  "video_frame_extractor": ["vfe-even-n", "vfe-every-x", "vfe-exact-list", "vfe-scan-step", "vfe-scan-k", "vfe-quality"],
  "batch_random_generator": ["brg-min", "brg-max", "brg-decimals", "brg-count-input", "brg-sort"],
  "bcrypt_generator": ["bg-gen-password", "bg-cost", "bg-gen-salt", "bg-verify-password", "bg-verify-hash"],
  "css_grid_generator": ["cgd-cols", "cgd-rows", "cgd-col-gap", "cgd-row-gap", "cgd-area-name"],
  "placeholder_image_generator": ["ph-width", "ph-height", "ph-text", "ph-bg", "ph-fg"],
  "qrcode": ["qrText", "qrSize", "qrFgColor", "qrBgColor", "qrLogo"],
  "screenshot_3d_mockup": ["m3d-rotatex", "m3d-rotatey", "m3d-perspective", "m3d-scale", "m3d-shadow"],
  "og_card_preview": ["ogc-title", "ogc-url", "ogc-desc", "ogc-imgurl"],
  "teleprompter": ["tp-text", "tp-fontsize", "tp-lineheight", "tp-speed"],
  "text_to_card": ["tc-text", "tc-author", "tc-template", "tc-palette"],
  "whatsapp_link_generator": ["wlg-country", "wlg-country-custom", "wlg-phone", "wlg-message"],
  "cross_stitch_pattern": ["cs-w", "cs-h", "cs-colors"],
  "doc_bg_cleaner": ["dbc-thr", "dbc-strength", "dbc-pos"],
  "json_yaml": ["inputFormat", "outputFormat", "jsonIndent"],
  "paste_table_to_csv": ["ptc-input", "ptc-delim", "ptc-csv"],
  "running_pace_calc": ["rpc-time-h", "rpc-goal-h", "rpc-r1-h"],
  "serp_snippet_preview": ["ssp-title", "ssp-url", "ssp-desc"],
  "wcag_contrast_checker": ["wcc-fg-picker", "wcc-bg-picker", "wcc-target"],
  "enigma_simulator": ["em-ring-l", "em-pos-l"],
  "image_steganography": ["stg-pwd", "stg-ext-pwd"],
  "img_resize": ["mode", "format"],
  "meeting_invite_generator": ["mi-start-date", "mi-end-date"],
  "pindou_blueprint": ["pd-grid", "pd-palette"],
  "pixel_art_converter": ["px-width", "px-colors"],
  "resume_checker": ["rc-resume", "rc-jd"],
  "scan_effect_generator": ["sg-quality", "sg-tilt"],
  "scrolling_subtitle_generator": ["ssg-textcolor", "ssg-bgcolor"],
  "shorturl": ["shortUrl", "longUrl"],
  "slowed_reverb": ["sr-speed", "sr-wet"],
  "sql_formatter": ["dialect", "indent"],
  "big_sign_display": ["bsd-input"],
  "color_converter": ["color-picker"],
  "htaccess_generator": ["ha-hl-whitelist"],
  "img2base64": ["mode"],
  "json_parser": ["indent"],
  "json_yaml_converter": ["indent"],
  "jwt_parser": ["secretKey"],
  "long_image_slice": ["lis-cw"],
  "markdown": ["previewTheme"],
  "markdown_preview": ["theme"],
  "nat_type_detector": ["nt-stun-input"],
  "negative_film_restorer": ["nfr-file"],
  "random_decision": ["rd-batch"],
  "resume_builder": ["rb-intention-type"],
  "subnet_calculator": ["subnet-ip"],
  "url_codec": ["encoding"],
  "vocal_remover": ["vr-strength"],
  "xml_formatter": ["indent"]
};

/* 紧邻口径：label（不包裹控件）后仅空白／div／span 开标签，
 * 即紧邻带 id 的 input／select／textarea */
var TIGHT_RE = /<label((?:\s+[^>]*)?)>((?:(?!<\/label>)[\s\S])*?)<\/label>((?:\s|<(?:div|span)(?:\s[^>]*)?>)*)<(input|select|textarea)\b([^>]*)>/gi;

function attrVal(attrs, name) {
  var m = new RegExp("\\b" + name + "\\s*=\\s*\"([^\"]*)\"").exec(attrs || "");
  if (m) return m[1];
  m = new RegExp("\\b" + name + "\\s*=\\s*'([^']*)'").exec(attrs || "");
  return m ? m[1] : null;
}

var tplNames = fs.readdirSync(TPL_DIR).filter(function (f) { return /\.html$/.test(f); }).sort();
eq(tplNames.length, 349, "模板文件 349 个");
var TPLS = {};
tplNames.forEach(function (f) { TPLS[f] = fs.readFileSync(path.join(TPL_DIR, f), "utf8"); });

/* ---------- 1. 紧邻口径复算：活页无 for 恰 0、postman 恰 2 ---------- */
var liveNoFor = 0, liveNoForPages = [], postmanNoFor = 0;
tplNames.forEach(function (f) {
  var text = TPLS[f], m, n = 0;
  TIGHT_RE.lastIndex = 0;
  while ((m = TIGHT_RE.exec(text)) !== null) {
    if (/<(input|select|textarea)\b/i.test(m[2])) continue;
    if (!attrVal(m[5], "id")) continue;
    if (attrVal(m[1], "for")) continue;
    n++;
  }
  if (f === "postman.html") postmanNoFor = n;
  else if (n > 0) { liveNoFor += n; liveNoForPages.push(f + ":" + n); }
});
eq(liveNoFor, 0, "紧邻口径活页无 for label 恰 0（残留：" + liveNoForPages.join("、") + "）");
eq(postmanNoFor, 2, "postman 留档模板紧邻无 for label 仍恰 2（未动）");

/* ---------- 2. 59 页逐页 for 值清单锚定（合计 250） ---------- */
var pageNames = Object.keys(EXPECTED);
eq(pageNames.length, 59, "本轮补齐页数恰 59");
var totalExpected = 0;
pageNames.forEach(function (page) {
  var ids = EXPECTED[page];
  totalExpected += ids.length;
  var text = TPLS[page + ".html"];
  ok(typeof text === "string", page + ".html 模板存在");
  if (typeof text !== "string") return;
  /* 本页全部 id 计数（控件 id 唯一性） */
  var idCounts = {}, im, idRe = /\bid\s*=\s*"([^"]+)"/g;
  while ((im = idRe.exec(text)) !== null) idCounts[im[1]] = (idCounts[im[1]] || 0) + 1;
  var seen = {};
  ids.forEach(function (id) {
    ok(!seen[id], page + " 清单内 for 值不重复：" + id);
    seen[id] = true;
    var needle = '<label for="' + id + '"';
    eq(text.split(needle).length - 1, 1, page + " label for=\"" + id + "\" 恰 1 处");
    eq(idCounts[id] || 0, 1, page + " 控件 id=\"" + id + "\" 本页恰 1 处");
    ok(new RegExp('<(input|select|textarea)\\b[^>]*\\bid="' + id + '"').test(text),
      page + ' for="' + id + '" 对应 input／select／textarea 控件');
  });
});
eq(totalExpected, 250, "59 页新增 for 合计恰 250");

/* ---------- 3. 全仓 label for 悬空检查 ---------- */
var dangling = [], forTotal = 0;
tplNames.forEach(function (f) {
  var text = TPLS[f];
  var ids = {}, im, idRe = /\bid\s*=\s*"([^"]+)"/g;
  while ((im = idRe.exec(text)) !== null) ids[im[1]] = true;
  var fm, forRe = /<label\b[^>]*\bfor\s*=\s*"([^"]+)"/g;
  while ((fm = forRe.exec(text)) !== null) {
    forTotal++;
    if (!ids[fm[1]]) dangling.push(f + ":" + fm[1]);
  }
});
eq(dangling.length, 0, "全仓 label for 悬空恰 0（悬空：" + dangling.join("、") + "）");
ok(forTotal >= 250, "全仓 label for 总数不少于本轮新增 250（实得 " + forTotal + "）");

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

console.log("label_for_association: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
