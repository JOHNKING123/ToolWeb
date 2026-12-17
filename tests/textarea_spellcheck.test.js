/* 可编辑 textarea spellcheck 漏标清零（textarea_spellcheck）回归测试（零依赖）：
 * node tests/textarea_spellcheck.test.js
 * 缺陷：活页可编辑 textarea 175 个中仅 56 个带 spellcheck="false"、
 * 119 个无 spellcheck 属性（102 页），JSON/SQL/Base64/名单等代码
 * 数据类输入在开启拼写检查的浏览器里满屏红波浪线，与已标 false
 * 的同类页面不一致；全站既有 spellcheck 取值全为 false、无 true。
 * 修法（体验打磨第 41 轮，PM 终选＋开发轮实测校正）：逐处分类，
 * 116 处／99 页代码/数据/名单/转换/粘贴分析类输入在 textarea
 * 开标签内补 spellcheck="false"（其余属性逐字保留）；3 处长文
 * 写作保留浏览器默认不加属性（也不写 true）：focus_writer
 * #fw-body、study_notes #sn-e-body、teleprompter #tp-text。
 * 口径校正：PM 基线记 false 55／无属性 120／补标 117 处 100 页，
 * 开发轮逐字复测为 false 56／无属性 119——名单内
 * markdown_publish_formatter #mpf-src 本已带 spellcheck="false"
 * （不重复补），secret_santa_generator 实为 2 处（ss-names＋
 * ss-exclusions）；故本轮实际新补 116 处／99 页，改后终局锚点
 * 与 PM 规格逐字一致：可编辑 false 172、无属性 3（保留清单）、
 * true 0。只读/禁用 textarea（活页 53）、input 控件、postman
 * 留档（可编辑 2 处无属性）均不动。
 * 覆盖：全仓 templates textarea 普查（活页 228＝只读/禁用 53＋
 * 可编辑 175；false 172／无属性 3 逐字等于保留清单／true 0；
 * postman 可编辑无属性 2）；PM 名单 100 页可编辑 false 逐页计数
 * 表（合计 117＝本轮新补 116＋markdown_publish_formatter 既有
 * 1）；活注册 Path 327、sitemap 口径 329、postman 不在活推导内。
 * 回退验证：去掉任一处新补 spellcheck、或给保留清单任一处加
 * spellcheck="false"，本测试均须失败。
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

/* 引号感知的 textarea 开标签提取（placeholder 内可含 > 的转义形态） */
function textareaTags(text) {
  var tags = [], re = /<textarea\b/gi, m;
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
function attrVal(tag, name) {
  var m = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i").exec(tag);
  if (!m) return null;
  return m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3]);
}
function hasAttr(tag, name) {
  return new RegExp("\\b" + name + "(?=[\\s=>/])", "i").test(tag);
}

/* ---------- 1. 全仓普查：活页 228（只读/禁用 53＋可编辑 175） ---------- */
var RETAIN = ["focus_writer#fw-body", "study_notes#sn-e-body", "teleprompter#tp-text"];
var liveTotal = 0, liveReadonly = 0, liveEditable = 0;
var falseCount = 0, trueCount = 0, otherCount = 0, noAttr = [];
var postmanEditable = 0, postmanNoAttr = 0;
var editableFalseByPage = {};
tplNames.forEach(function (f) {
  var page = f.replace(/\.html$/, "");
  var tags = textareaTags(fs.readFileSync(path.join(TPL_DIR, f), "utf8"));
  tags.forEach(function (tag) {
    var readonly = hasAttr(tag, "readonly") || hasAttr(tag, "disabled");
    var sc = attrVal(tag, "spellcheck");
    if (page === "postman") {
      if (!readonly) { postmanEditable++; if (sc === null) postmanNoAttr++; }
      return;
    }
    liveTotal++;
    if (readonly) { liveReadonly++; return; }
    liveEditable++;
    if (sc === "false") {
      falseCount++;
      editableFalseByPage[page] = (editableFalseByPage[page] || 0) + 1;
    } else if (sc === "true") trueCount++;
    else if (sc === null) noAttr.push(page + "#" + attrVal(tag, "id"));
    else otherCount++;
  });
});
eq(liveTotal, 228, "活页 textarea 共 228 个");
eq(liveReadonly, 53, "活页只读/禁用 textarea 53 个（不补标）");
eq(liveEditable, 175, "活页可编辑 textarea 175 个");
eq(falseCount, 172, "活页可编辑 spellcheck=\"false\" 恰 172");
eq(noAttr.length, 3, "活页可编辑无 spellcheck 属性恰 3（实得：" + noAttr.join("、") + "）");
eq(noAttr.slice().sort().join(","), RETAIN.slice().sort().join(","),
  "无属性 3 处逐字等于长文写作保留清单");
eq(trueCount, 0, "活页可编辑 spellcheck=\"true\" 恰 0（保留清单不写 true）");
eq(otherCount, 0, "活页可编辑 spellcheck 其他取值恰 0");
eq(postmanEditable, 2, "postman 留档可编辑 textarea 2 个");
eq(postmanNoAttr, 2, "postman 可编辑无 spellcheck 属性仍 2（留档未动）");

/* ---------- 2. PM 名单 100 页可编辑 false 逐页计数（合计 117） ---------- */
/* 合计 117＝本轮新补 116（99 页）＋markdown_publish_formatter 既有 1；
 * secret_santa_generator 2 处（ss-names＋ss-exclusions）为实测值。 */
var PAGE_FALSE = {
  "bug_report_generator": 4, "prompt_builder": 3, "rsa": 3,
  "encoding_converter": 2, "envelope_printer": 2, "json_yaml_converter": 2,
  "llms_txt_generator": 2, "meeting_invite_generator": 2,
  "modbus_frame_tool": 2, "prompt_sanitizer": 2, "resume_builder": 2,
  "resume_checker": 2, "secret_santa_generator": 2, "ads_txt_validator": 1,
  "aes": 1, "annual_lottery": 1, "base64": 1, "base64toimg": 1,
  "batch_url_opener": 1, "big_sign_display": 1, "chart_generator": 1,
  "crc_checksum_calculator": 1, "css_specificity_calculator": 1,
  "css_to_tailwind": 1, "decision_wheel": 1, "des": 1, "enigma_simulator": 1,
  "env_parser": 1, "env_sanitizer": 1, "fancy_fonts": 1,
  "flashcard_maker": 1, "font_license_check": 1,
  "forbidden_word_detector": 1, "hex_c_array": 1, "hmac_generator": 1,
  "htaccess_generator": 1, "html_jsx_converter": 1, "html_to_markdown": 1,
  "http_header_analyzer": 1, "image_annotator": 1, "image_steganography": 1,
  "json_parser": 1, "json_string_escaper": 1, "json_yaml": 1,
  "jsonpath_tester": 1, "jwt_parser": 1, "kanban_board": 1,
  "map_memory_analyzer": 1, "markdown": 1, "markdown_preview": 1,
  "markdown_publish_formatter": 1, "mcp_config_doctor": 1, "md5": 1,
  "md_to_chat": 1, "morse_code_translator": 1, "nat_type_detector": 1,
  "ocr_image_text": 1, "og_card_preview": 1, "personal_clipboard": 1,
  "quotation_generator": 1, "rag_chunk_preview": 1, "random_decision": 1,
  "readability_analyzer": 1, "reading_time": 1, "regex_tester": 1,
  "robots_txt_validator": 1, "rss_feed_generator": 1, "score_stats": 1,
  "scrolling_subtitle_generator": 1, "serp_snippet_preview": 1, "sha1": 1,
  "sha256": 1, "skill_scanner": 1, "slug_generator": 1, "sql_formatter": 1,
  "sqlite_viewer": 1, "subtitle_editor": 1, "svg_compressor": 1,
  "svg_recolor": 1, "svg_to_font": 1, "text_fixed_width_wrapper": 1,
  "text_info_extractor": 1, "text_privacy_masker": 1, "text_reader_aloud": 1,
  "text_summarizer": 1, "text_to_card": 1, "text_to_pdf": 1, "text_tools": 1,
  "time_decimal": 1, "toml_formatter": 1, "url_codec": 1, "url_encode": 1,
  "url_note_share": 1, "url_parser": 1, "video_frame_extractor": 1,
  "wedding_seating_chart": 1, "whatsapp_link_generator": 1,
  "wordcloud_generator": 1, "xml_formatter": 1, "xml_parser": 1
};
var tableTotal = 0, tablePages = 0;
Object.keys(PAGE_FALSE).forEach(function (page) {
  eq(editableFalseByPage[page] || 0, PAGE_FALSE[page],
    page + " 可编辑 spellcheck=\"false\" 恰 " + PAGE_FALSE[page] + " 处");
  tableTotal += PAGE_FALSE[page];
  tablePages++;
});
eq(tablePages, 100, "逐页计数表覆盖 PM 名单 100 页");
eq(tableTotal, 117, "100 页可编辑 false 合计 117（新补 116＋既有 1）");

/* ---------- 3. 注册口径不变 ---------- */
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

console.log("textarea_spellcheck: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
