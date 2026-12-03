/* json-parser 自托管与控件归真（json_parser_self_hosted）回归测试：
 * 缺陷（体验打磨第 26 轮）：templates/json_parser.html 从 cdnjs 加载
 * JSONEditor 9.10.2，DOMContentLoaded 内无守卫 new JSONEditor 且 5 个
 * 按钮绑定在其后，CDN 不可达时全页失效且无可见提示；后端接收
 * sortKeys／indent 却从未使用，排序与缩进为死控件；切换文本视图被
 * editor.getText() 覆盖成压缩版、树视图复制同样复制压缩版。
 * 修法：JSONEditor 9.10.2 JS／CSS 及 CSS 引用的图标资产自托管到
 * static/vendor/jsoneditor/（含 img/ 子目录）；按钮绑定先行、编辑器
 * 初始化加 typeof 守卫与 try/catch、失败时可见降级提示且纯文本路径
 * 不依赖编辑器；后端 ParseJSON／CompressJSON 真生效（保序、稳定
 * 排序、数字 lexeme 保精度、无 HTML 转义）；文本视图与复制按当前
 * 控件与当前结果形态归真。评审回修（第 2 轮）：降级时 toggleView
 * 开头加 editorAvailable 守卫停留文本视图，showTreeView 同步回落，
 * 修复降级点一次切换视图后结果面板空白。
 *
 * 运行：node tests/json_parser_self_hosted.test.js
 * 零依赖：只做源码静态断言。API 与真浏览器数值锚点由开发轮本地实测
 * 记录于 BACKLOG.md 第 26 轮开发记录，Go 侧行为由
 * tools/json_parser_test.go 锚定。
 */
"use strict";
var fs = require("fs");
var path = require("path");

var ROOT = path.join(__dirname, "..");
var TPL = fs.readFileSync(path.join(ROOT, "templates", "json_parser.html"), "utf-8");
var GO_SRC = fs.readFileSync(path.join(ROOT, "tools", "json_parser.go"), "utf-8");
var MAIN_SRC = fs.readFileSync(path.join(ROOT, "main.go"), "utf-8");
var CATEGORIES = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf-8");

var pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; }
  else { fail++; console.error("FAIL:", name, extra !== undefined ? "(" + extra + ")" : ""); }
}
function eq(a, b, name) { ok(a === b, name, "期望 " + JSON.stringify(b) + "，实得 " + JSON.stringify(a)); }
function countIn(hay, sub) { return hay.split(sub).length - 1; }

/* 外部主机名以拼接构造，避免本测试文件自身成为命中源 */
var CDNJS = "cdn" + "js";
var JSDELIVR = "js" + "delivr";

/* ---------- 1. 模板静态归零与本地引用 ---------- */
eq(countIn(TPL, CDNJS), 0, "templates/json_parser.html 正文 cdnjs 命中 0");
ok(!/<script[^>]+src="https?:\/\//.test(TPL), "模板无外站脚本引用");
var tplLinks = TPL.match(/<link[^>]*>/g) || [];
var extStylesheets = tplLinks.filter(function (t) {
  return /rel="stylesheet"/.test(t) && /href="https?:\/\//.test(t);
});
eq(extStylesheets.length, 0, "模板无外站样式表引用");
eq(countIn(TPL, "/tools/static/vendor/jsoneditor/jsoneditor.min.css?v=1"), 1, "JSONEditor CSS 本地引用恰 1 处");
eq(countIn(TPL, "/tools/static/vendor/jsoneditor/jsoneditor.min.js?v=1"), 1, "JSONEditor JS 本地引用恰 1 处");

/* ---------- 2. vendor 资产落盘与 CSS url() 齐全 ---------- */
var vendorDir = path.join(ROOT, "static", "vendor", "jsoneditor");
var jsPath = path.join(vendorDir, "jsoneditor.min.js");
var cssPath = path.join(vendorDir, "jsoneditor.min.css");
var svgPath = path.join(vendorDir, "img", "jsoneditor-icons.svg");
ok(fs.existsSync(jsPath), "static/vendor/jsoneditor/jsoneditor.min.js 存在");
ok(fs.existsSync(cssPath), "static/vendor/jsoneditor/jsoneditor.min.css 存在");
ok(fs.existsSync(svgPath), "static/vendor/jsoneditor/img/jsoneditor-icons.svg 存在");
var jsSrc = fs.readFileSync(jsPath, "utf-8");
var cssSrc = fs.readFileSync(cssPath, "utf-8");
ok(jsSrc.length > 500000, "vendor JS 体积为完整发行文件", "实得 " + jsSrc.length + " 字符");
ok(cssSrc.length > 10000, "vendor CSS 体积为完整发行文件", "实得 " + cssSrc.length + " 字符");
ok(jsSrc.indexOf("JSONEditor") !== -1, "vendor JS 含 JSONEditor 标识");
ok(jsSrc.indexOf("9.10.2") !== -1, "vendor JS 版本标记 9.10.2（同版本不升级）");
ok(jsSrc.indexOf("Apache License") !== -1, "vendor JS 保留许可头");
var cssUrls = (cssSrc.match(/url\([^)]*\)/g) || []).map(function (u) {
  return u.replace(/^url\(/, "").replace(/\)$/, "").replace(/["']/g, "").trim();
});
ok(cssUrls.length > 0, "vendor CSS 含 url() 引用（图标资产核查对象非空）", "实得 " + cssUrls.length + " 处");
var cssUrlSet = {};
cssUrls.forEach(function (u) { cssUrlSet[u] = true; });
eq(Object.keys(cssUrlSet).length, 1, "vendor CSS url() 目标去重后恰 1 个");
ok(cssUrlSet["./img/jsoneditor-icons.svg"] === true, "CSS url() 目标为 ./img/jsoneditor-icons.svg");
cssUrls.forEach(function (u) {
  ok(!/^https?:\/\//.test(u), "CSS url() 非外站：" + u);
  var rel = u.replace(/^\.\//, "").split("#")[0].split("?")[0];
  ok(fs.existsSync(path.join(vendorDir, rel)), "CSS url() 资产落盘：" + u);
});

/* ---------- 3. 初始化守卫与绑定解耦 ---------- */
ok(TPL.indexOf("typeof JSONEditor === 'undefined'") !== -1, "初始化含 typeof JSONEditor 守卫");
ok(TPL.indexOf("function initEditor()") !== -1, "初始化收敛为 initEditor()");
ok(countIn(TPL, "showEditorFallback()") >= 3, "降级函数在未定义与抛错两条路径均被调用", "实得 " + countIn(TPL, "showEditorFallback()") + " 处");
ok(TPL.indexOf("editorFallback") !== -1, "降级提示元素 id 存在");
ok(TPL.indexOf("树视图不可用") !== -1, "降级提示文案含「树视图不可用」");
ok(TPL.indexOf("文本格式化、压缩与复制仍可正常使用") !== -1, "降级提示文案说明文本路径仍可用");
ok(TPL.indexOf("json-editor-fallback") !== -1, "降级提示样式类存在");
var initIdx = TPL.indexOf("new JSONEditor");
ok(initIdx !== -1, "new JSONEditor 仍在（守卫内）");
/* 绑定顺序按执行序锚定：DOMContentLoaded 回调内先绑按钮、后调 initEditor()；
 * initEditor 函数定义在回调之前属源码排布，不构成执行序。 */
var domSlice = TPL.slice(TPL.indexOf("document.addEventListener('DOMContentLoaded'"), TPL.indexOf("async function toggleView()"));
var initCallIdx = domSlice.indexOf("initEditor();");
ok(initCallIdx !== -1, "DOMContentLoaded 内调用 initEditor()");
["formatBtn", "minifyBtn", "clearBtn", "toggleViewBtn", "demoBtn", "copyBtn"].forEach(function (id) {
  var bindIdx = domSlice.indexOf("getElementById('" + id + "').addEventListener");
  ok(bindIdx !== -1 && bindIdx < initCallIdx, "按钮绑定先于编辑器初始化（执行序）：" + id);
});
var initFnSlice = TPL.slice(TPL.indexOf("function initEditor()"), TPL.indexOf("document.addEventListener('DOMContentLoaded'"));
ok(initFnSlice.indexOf("typeof JSONEditor === 'undefined'") !== -1 &&
   initFnSlice.indexOf("typeof JSONEditor === 'undefined'") < initFnSlice.indexOf("new JSONEditor"),
  "typeof 守卫在 new JSONEditor 之前");
ok(initFnSlice.indexOf("try {") !== -1 &&
   initFnSlice.indexOf("try {") < initFnSlice.indexOf("new JSONEditor") &&
   initFnSlice.indexOf("catch (e)") > initFnSlice.indexOf("new JSONEditor"),
  "new JSONEditor 置于 try/catch 内");

/* ---------- 4. editor 调用守卫与纯文本路径独立 ---------- */
ok(countIn(TPL, "if (!editor) return;") >= 2, "同步助手含 editor 空守卫", "实得 " + countIn(TPL, "if (!editor) return;") + " 处");
ok(TPL.indexOf("function syncEditorFromText(") !== -1, "编辑器同步助手存在");
ok(TPL.indexOf("function syncEditorError(") !== -1, "编辑器错误同步助手存在");
ok(TPL.indexOf("function safeEditorText()") !== -1, "编辑器文本安全读取助手存在");
eq(countIn(TPL, "resultElement.value = editor.getText()"), 0, "旧 wart 已除：文本视图不再被 editor.getText() 覆盖");
eq(countIn(TPL, "isTreeView ? editor.getText()"), 0, "旧 wart 已除：复制不再直取 editor.getText()");
var fmtSlice = TPL.slice(TPL.indexOf("async function formatJSON()"), TPL.indexOf("async function minifyJSON()"));
ok(fmtSlice.indexOf("jsonResult.value = rendered") !== -1 &&
   fmtSlice.indexOf("jsonResult.value = rendered") < fmtSlice.indexOf("syncEditorFromText(rendered, true)"),
  "formatJSON 先写文本结果再同步编辑器");
ok(fmtSlice.indexOf("jsonResult.value = msg") !== -1 &&
   fmtSlice.indexOf("jsonResult.value = msg") < fmtSlice.indexOf("syncEditorError"),
  "formatJSON 错误路径先写文本提示再同步编辑器");
var minSlice = TPL.slice(TPL.indexOf("async function minifyJSON()"), TPL.indexOf("function loadDemo()"));
ok(minSlice.indexOf("jsonResult.value = rendered") !== -1 &&
   minSlice.indexOf("jsonResult.value = rendered") < minSlice.indexOf("syncEditorFromText(rendered, false)"),
  "minifyJSON 先写文本结果再同步编辑器");
ok(TPL.indexOf("syncEditorFromText('{}', false)") !== -1, "clearJSON 经守卫助手清空编辑器");

/* ---------- 5. 文本视图与复制归真 ---------- */
ok(TPL.indexOf("async function requestRender(") !== -1, "统一渲染请求助手存在");
ok(TPL.indexOf("async function renderCurrentFormatted()") !== -1, "按当前控件渲染格式化文本的助手存在");
ok(TPL.indexOf("requestRender(source, 'formatted')") !== -1, "文本视图渲染走格式化路径");
var togSlice = TPL.slice(TPL.indexOf("async function toggleView()"), TPL.indexOf("async function formatJSON()"));
ok(togSlice.indexOf("renderCurrentFormatted()") !== -1, "toggleView 经格式化渲染切换（非压缩版）");
/* 评审回修（第 2 轮）：降级时点一次切换视图不得进入空白态——
 * toggleView 开头须有 editorAvailable 守卫且位于 showTreeView() 之前，
 * 守卫内停留文本视图；showTreeView 自身亦回落文本视图作兜底。 */
var togGuardIdx = togSlice.indexOf("if (!editorAvailable)");
ok(togGuardIdx !== -1 && togGuardIdx < togSlice.indexOf("showTreeView()"),
  "toggleView 降级守卫存在且位于 showTreeView() 调用之前");
ok(togGuardIdx !== -1 && togSlice.indexOf("showTextView(); return;", togGuardIdx) !== -1 &&
   togSlice.indexOf("showTextView(); return;", togGuardIdx) < togSlice.indexOf("showTreeView()"),
  "toggleView 降级守卫停留文本视图并返回（不进空白态）");
var treeFnSlice = TPL.slice(TPL.indexOf("function showTreeView()"), TPL.indexOf("// 按当前控件"));
ok(treeFnSlice.indexOf("if (!editorAvailable) { showTextView(); return; }") !== -1 &&
   treeFnSlice.indexOf("if (!editorAvailable)") < treeFnSlice.indexOf("isTreeView = true"),
  "showTreeView 编辑器不可用时回落文本视图（兜底）");
ok(TPL.indexOf("async function copyResult()") !== -1, "复制收敛为 copyResult()");
var copySlice = TPL.slice(TPL.indexOf("async function copyResult()"), TPL.indexOf("// 快捷键支持"));
ok(TPL.indexOf("async function renderCurrentKind()") !== -1, "按当前形态重渲染助手存在");
ok(TPL.indexOf("currentKind === 'compressed' ? 'compressed' : 'formatted'") !== -1,
  "重渲染按当前结果形态取种类（压缩后仍压缩、格式化后仍格式化）");
ok(copySlice.indexOf("renderCurrentKind()") !== -1, "复制改动路径经形态保持重渲染");
ok(togSlice.indexOf("renderCurrentKind()") !== -1, "切回树视图改动路径经形态保持重渲染（不改变结果形态）");
ok(copySlice.indexOf("textToCopy = currentText") !== -1, "复制取当前结果文本");
ok(TPL.indexOf("editorDirty = true") !== -1, "编辑器改动标记存在");
ok(TPL.indexOf("onChange: function()") !== -1, "编辑器 onChange 标记改动");
ok(TPL.indexOf("suppressEditorChange") !== -1, "程序化同步抑制改动标记");
ok(copySlice.indexOf("editorDirty") !== -1, "复制反映编辑器改动");
ok(togSlice.indexOf("editorDirty") !== -1, "切换反映编辑器改动");

/* ---------- 6. 后端归真锚点 ---------- */
ok(GO_SRC.indexOf("func ParseJSON(input string, sortKeys bool, indent string)") !== -1,
  "ParseJSON 接收 sortKeys／indent");
ok(GO_SRC.indexOf("func CompressJSON(input string, sortKeys bool)") !== -1,
  "CompressJSON 接收 sortKeys");
ok(GO_SRC.indexOf("UseNumber()") !== -1, "后端以 UseNumber 保数字 lexeme 精度");
ok(GO_SRC.indexOf("SliceStable") !== -1, "后端稳定排序（重复键相对序稳定）");
ok(GO_SRC.indexOf("SetEscapeHTML(false)") !== -1, "后端禁用 HTML 转义");
ok(GO_SRC.indexOf('case "tab":') !== -1 && GO_SRC.indexOf('case "2":') !== -1 && GO_SRC.indexOf('case "4":') !== -1,
  "后端缩进映射 2／4／tab 齐全");
eq(countIn(GO_SRC, "json.Indent("), 0, "旧恒定 4 空格 json.Indent 调用已除");
eq(countIn(GO_SRC, "json.Compact("), 0, "旧恒定 json.Compact 调用已除");
ok(MAIN_SRC.indexOf("tools.ParseJSON(req.JSON, req.SortKeys, req.Indent)") !== -1,
  "main.go format 接口传参 sortKeys／indent");
ok(MAIN_SRC.indexOf("tools.CompressJSON(req.JSON, req.SortKeys)") !== -1,
  "main.go minify 接口传参 sortKeys");
var goTestPath = path.join(ROOT, "tools", "json_parser_test.go");
ok(fs.existsSync(goTestPath), "tools/json_parser_test.go 存在");
var goTestSrc = fs.readFileSync(goTestPath, "utf-8");
["TestParseJSONSortKeysAndIndent2", "TestParseJSONPreserveOrderAndIndent4",
 "TestParseJSONIndentTabAndFallback", "TestCompressJSONSortKeys",
 "TestParseJSONNumberLexemesPreserved", "TestParseJSONNoHTMLEscape",
 "TestParseJSONSortInsideArraysAndDuplicateKeys", "TestParseJSONInvalidInput"].forEach(function (name) {
  ok(goTestSrc.indexOf("func " + name) !== -1, "Go 单测存在：" + name);
});

/* ---------- 7. 控件默认值未动（修复后默认排序+2空格属归真） ---------- */
ok(TPL.indexOf('<input type="checkbox" id="sortKeys" checked>') !== -1, "排序复选框默认勾选未动");
var i2 = TPL.indexOf('<option value="2">');
var i4 = TPL.indexOf('<option value="4">');
var iTab = TPL.indexOf('<option value="tab">');
ok(i2 !== -1 && i4 !== -1 && iTab !== -1 && i2 < i4 && i4 < iTab, "缩进下拉默认 2空格（首项）未动");

/* ---------- 8. 反向守卫：其余外链未顺手改、全仓口径 ---------- */
var calendar = fs.readFileSync(path.join(ROOT, "templates", "calendar.html"), "utf-8");
var markdown = fs.readFileSync(path.join(ROOT, "templates", "markdown.html"), "utf-8");
eq(countIn(calendar, JSDELIVR), 2, "calendar jsdelivr×2 未动（下轮任务）");
eq(countIn(markdown, CDNJS), 1, "markdown cdnjs×1 未动（下轮任务）");
var extByFile = {};
fs.readdirSync(path.join(ROOT, "templates")).forEach(function (f) {
  if (!/\.html$/.test(f)) return;
  var src = fs.readFileSync(path.join(ROOT, "templates", f), "utf-8");
  var scripts = (src.match(/<script[^>]+src="https?:\/\/[^"]*"/g) || []).length;
  var styles = (src.match(/<link[^>]*>/g) || []).filter(function (t) {
    return /rel="stylesheet"/.test(t) && /href="https?:\/\//.test(t);
  }).length;
  if (scripts + styles > 0) { extByFile[f] = scripts + styles; }
});
eq(Object.keys(extByFile).length, 2, "全仓模板外部 CSS／JS 仅剩 2 页", JSON.stringify(extByFile));
eq(extByFile["calendar.html"], 2, "外部引用仅 calendar×2");
eq(extByFile["markdown.html"], 1, "外部引用仅 markdown×1");
eq(countIn(CATEGORIES, '"/tools/'), 328, "Path 总数 328 不变");

console.log("json_parser_self_hosted: " + pass + " 通过，" + fail + " 失败");
if (fail > 0) { process.exit(1); }
