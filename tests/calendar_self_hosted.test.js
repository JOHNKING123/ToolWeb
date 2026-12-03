/* calendar Bootstrap 外链自托管收尾（calendar_self_hosted）回归测试：
 * 缺陷（体验打磨第 27 轮）：templates/calendar.html 从 jsdelivr 加载
 * Bootstrap 5.1.3 CSS／JS，为全站活页面仅剩的外部 CSS／JS 引用；
 * CDN 不可达时 .card 背景透明、间距丢失且控制台 2 条资源失败报错。
 * 依赖面：页面仅用 7 个 Bootstrap 类（container／card／card-body／
 * btn／btn-outline-primary／mt-4／mb-0），JS 包零使用（data-bs- 0 处、
 * calendar.js 无 bootstrap API 调用、日程弹窗为自研 DOM 实现）。
 * 修法：本地规则路线——删两行外链，在 static/css/calendar.css 顶部
 * 补齐等价规则（.card 白底＋圆角、.card-body padding 1rem、
 * .btn-outline-primary 描边／hover、.mt-4／.mb-0 及 reboot 差异：
 * 标题行高、button 字体继承），数值经 Bootstrap fulfilled 对照臂
 * 逐项比对计算样式定稿；附带删死模板 markdown.html 的 cdnjs 行。
 * 做完后全仓模板外部 CSS／JS 引用归零。
 *
 * 运行：node tests/calendar_self_hosted.test.js
 * 零依赖：只做源码静态断言。真浏览器数值锚点由开发轮本地实测
 * 记录于 BACKLOG.md 第 27 轮开发记录。
 */
"use strict";
var fs = require("fs");
var path = require("path");

var ROOT = path.join(__dirname, "..");
var TPL = fs.readFileSync(path.join(ROOT, "templates", "calendar.html"), "utf-8");
var CSS = fs.readFileSync(path.join(ROOT, "static", "css", "calendar.css"), "utf-8");
var JS = fs.readFileSync(path.join(ROOT, "static", "js", "calendar.js"), "utf-8");
var MARKDOWN = fs.readFileSync(path.join(ROOT, "templates", "markdown.html"), "utf-8");
var CATEGORIES = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf-8");

var pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; }
  else { fail++; console.error("FAIL:", name, extra !== undefined ? "(" + extra + ")" : ""); }
}
function eq(a, b, name) { ok(a === b, name, "期望 " + JSON.stringify(b) + "，实得 " + JSON.stringify(a)); }
function countIn(hay, sub) { return hay.split(sub).length - 1; }

/* 外部主机名以拼接构造，避免本测试文件自身成为命中源 */
var JSDELIVR = "js" + "delivr";
var CDNJS = "cdn" + "js";
var BOOTSTRAP = "boot" + "strap";

/* ---------- 1. calendar 模板外链归零 ---------- */
eq(countIn(TPL, JSDELIVR), 0, "templates/calendar.html 正文 jsdelivr 命中 0");
eq(countIn(TPL, BOOTSTRAP), 0, "templates/calendar.html 正文 bootstrap（CDN 语境）命中 0");
ok(!/<script[^>]+src="https?:\/\//.test(TPL), "calendar 模板无外站脚本引用");
var tplLinks = TPL.match(/<link[^>]*>/g) || [];
var extStylesheets = tplLinks.filter(function (t) {
  return /rel="stylesheet"/.test(t) && /href="https?:\/\//.test(t);
});
eq(extStylesheets.length, 0, "calendar 模板无外站样式表引用");
eq(countIn(TPL, "data-bs-"), 0, "Bootstrap JS 零使用守卫：data-bs- 属性 0 处");
eq(countIn(JS, BOOTSTRAP), 0, "calendar.js 无 bootstrap API 调用");

/* ---------- 2. 本地引用完整性与顺序未动 ---------- */
var localRefs = [
  "/tools/static/css/style.css?v=1.0.1",
  "/tools/static/css/tools.css",
  "/tools/static/css/material-icons.css",
  "/tools/static/css/calendar.css",
  "/tools/static/js/solarlunar.min.js",
  "/tools/static/js/calendar.js"
];
localRefs.forEach(function (ref) {
  eq(countIn(TPL, ref), 1, "本地引用恰 1 处：" + ref);
});
var idx = localRefs.map(function (ref) { return TPL.indexOf(ref); });
var ordered = idx.every(function (v, i) { return i === 0 || v > idx[i - 1]; });
ok(ordered, "本地四样式表与两本地脚本顺序未动");

/* ---------- 3. calendar.css 等价本地规则存在 ---------- */
function ruleBody(selector) {
  var re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}");
  var m = CSS.match(re);
  return m ? m[1] : "";
}
var card = ruleBody(".card");
ok(/background-color:\s*(#fff|#ffffff|rgb\(255,\s*255,\s*255\))/.test(card), ".card 白底（computed rgb(255,255,255)）", card);
ok(/border-radius:\s*0\.25rem/.test(card), ".card 圆角 0.25rem（对照臂 4px）", card);
ok(/display:\s*flex/.test(card) && /flex-direction:\s*column/.test(card), ".card flex 纵列结构（对照臂 display flex）", card);
var cardBody = ruleBody(".card-body");
ok(/padding:\s*1rem/.test(cardBody), ".card-body padding 1rem（对照臂 16px）", cardBody);
var btn = ruleBody(".btn");
ok(/line-height:\s*1\.5/.test(btn) && /vertical-align:\s*middle/.test(btn) && /user-select:\s*none/.test(btn),
  ".btn 行高／对齐／不可选（对照臂 21px／middle／none）", btn);
var outline = ruleBody(".btn-outline-primary");
ok(/color:\s*#0d6efd/.test(outline) && /border-color:\s*#0d6efd/.test(outline),
  ".btn-outline-primary 主色描边", outline);
var outlineHover = ruleBody(".btn-outline-primary:hover");
ok(/background-color:\s*#0d6efd/.test(outlineHover) && /color:\s*#fff/.test(outlineHover),
  ".btn-outline-primary hover 填充", outlineHover);
ok(/margin-top:\s*1\.5rem\s*!important/.test(ruleBody(".mt-4")), ".mt-4 margin-top 1.5rem !important（对照臂 24px）", ruleBody(".mt-4"));
ok(/margin-bottom:\s*0\s*!important/.test(ruleBody(".mb-0")), ".mb-0 margin-bottom 0 !important", ruleBody(".mb-0"));
ok(/border:\s*1px solid transparent/.test(btn), ".btn 透明描边基底（弹窗添加按钮对照臂 1px solid）", btn);
ok(/border-color:\s*#0d6efd/.test(ruleBody(".btn-primary")), ".btn-primary 描边色（对照臂 rgb(13,110,253)）", ruleBody(".btn-primary"));
ok(/font-family:\s*inherit/.test(ruleBody("button, input, select, textarea")), "reboot 差异：表单元素字体继承", ruleBody("button, input, select, textarea"));
ok(/cursor:\s*pointer/.test(ruleBody("button:not(:disabled)")), "reboot 差异：button 指针光标", ruleBody("button:not(:disabled)"));
ok(/display:\s*flex/.test(ruleBody(".navbar")) && /padding:\s*0\.5rem 0/.test(ruleBody(".navbar")),
  "碰撞补齐：.navbar flex＋上下 0.5rem 内边距（对照臂 8px）", ruleBody(".navbar"));
ok(/width:\s*100%/.test(ruleBody(".container")), "碰撞补齐：.container width 100%（导航 flex 子项对照臂 1200px）", ruleBody(".container"));
ok(/margin-right:\s*1rem/.test(ruleBody(".navbar-brand")) && /padding-top:\s*0\.3125rem/.test(ruleBody(".navbar-brand")),
  "碰撞补齐：.navbar-brand 内边距与右间距（对照臂 5px／16px）", ruleBody(".navbar-brand"));
ok(/line-height:\s*1/.test(ruleBody(".badge")) && /white-space:\s*nowrap/.test(ruleBody(".badge")),
  "碰撞补齐：.badge 行高 1 与不换行（对照臂 12px）", ruleBody(".badge"));
ok(/line-height:\s*1\.2/.test(ruleBody("h1, h3, h4")), "reboot 差异：标题行高 1.2", ruleBody("h1, h3, h4"));
ok(/font-weight:\s*500/.test(ruleBody("h1, h3, h4")), "reboot 差异：标题字重 500（h1 对照臂 500）", ruleBody("h1, h3, h4"));

/* ---------- 4. 附带清理与全仓口径 ---------- */
eq(countIn(MARKDOWN, CDNJS), 0, "templates/markdown.html 正文 cdnjs 命中 0（死引用已删）");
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
eq(Object.keys(extByFile).length, 0, "全仓模板外部 CSS／JS 引用 0 处 0 页", JSON.stringify(extByFile));

/* ---------- 5. 反向守卫：不动项 ---------- */
ok(JS.indexOf("timor.tech") !== -1, "timor.tech 节假日数据接口未动");
eq(countIn(CATEGORIES, '"/tools/'), 328, "Path 总数 328 不变");

console.log("calendar_self_hosted: " + pass + " 通过，" + fail + " 失败");
if (fail > 0) { process.exit(1); }
