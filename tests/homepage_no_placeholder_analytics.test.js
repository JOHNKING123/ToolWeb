/* 首页占位统计脚本（homepage_no_placeholder_analytics）回归测试：
 * 缺陷：templates/index.html 尾部两个第三方统计脚本（Google 与百度）
 * 从未配置真实 ID，一直使用占位 ID；首页每次加载都多发 2 个无意义
 * 外站请求，控制台常驻 2 条报错，占位请求不产生任何统计收益。
 * 修复（体验打磨第 25 轮）：整块删除该统计代码（原 :335-354，
 * 含「网站统计」注释至百度统计脚本结束），不接入真实统计 ID
 * （用户未提供，日后提供时另立任务）；:332-333 两处本地脚本引用
 * 与文档尾结构一字不动，页脚服务端访客计数与前端统计无关、未动。
 * 删除前已核查：统计函数名与数据层变量名在 index.html 之外无业务
 * 调用方（仅一处既有测试注释提及、字体压缩库内同名前缀为字体
 * 表字段噪声，均非调用），故整块删除不牵动其他文件。
 *
 * 运行：node tests/homepage_no_placeholder_analytics.test.js
 * 零依赖：只做源码静态断言。断言口径与验收一致——业务代码范围
 * （templates/、tools/、根目录 Go 文件、static/js 与 static/css）
 * 内四占位串命中均为 0；BACKLOG.md 历史记录与本测试的动态拼接
 * 构造不在业务代码口径内。
 */
"use strict";
var fs = require("fs");
var path = require("path");

var ROOT = path.join(__dirname, "..");
var indexHtml = fs.readFileSync(path.join(ROOT, "templates/index.html"), "utf-8");

var pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; }
  else { fail++; console.error("FAIL:", name, extra !== undefined ? "(" + extra + ")" : ""); }
}
function countIn(hay, sub) { return hay.split(sub).length - 1; }

/* 四占位串以拼接构造，避免本测试文件自身成为命中源 */
var FORBIDDEN = [
  { label: "GA 占位 ID", needle: "GA_" + "MEASUREMENT_" + "ID" },
  { label: "百度占位 ID", needle: "YOUR_" + "BAIDU_" + "ANALYTICS_" + "ID" },
  { label: "Google 统计域名", needle: "googletag" + "manager" + ".com" },
  { label: "百度统计域名", needle: "hm." + "baidu" + ".com" }
];
/* 统计调用标识（同样拼接构造） */
var CALL_TOKENS = [
  { label: "统计函数名", needle: "g" + "tag" },
  { label: "数据层变量名", needle: "data" + "Layer" },
  { label: "百度队列变量名", needle: "_" + "hmt" }
];

/* ---------- 本轮锚点：index.html 占位归零 ---------- */
FORBIDDEN.forEach(function (f) {
  ok(countIn(indexHtml, f.needle) === 0,
    "templates/index.html 无「" + f.label + "」", "实得 " + countIn(indexHtml, f.needle) + " 处");
});
CALL_TOKENS.forEach(function (t) {
  ok(countIn(indexHtml, t.needle) === 0,
    "templates/index.html 无「" + t.label + "」残留", "实得 " + countIn(indexHtml, t.needle) + " 处");
});
ok(countIn(indexHtml, "网站统计") === 0, "「网站统计」注释已整块删除", "实得 " + countIn(indexHtml, "网站统计") + " 处");
ok(countIn(indexHtml, "百度统计") === 0, "「百度统计」注释已整块删除", "实得 " + countIn(indexHtml, "百度统计") + " 处");
ok(countIn(indexHtml, "Google Analytics") === 0, "Google 统计注释已整块删除", "实得 " + countIn(indexHtml, "Google Analytics") + " 处");
ok(!/<script[^>]+src="https?:\/\//.test(indexHtml), "index.html 无外站脚本引用（script src 均为本地）");

/* ---------- 本轮锚点：业务代码范围四占位串归零 ---------- */
function walk(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    var p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p, out); }
    else if (e.isFile()) { out.push(p); }
  });
  return out;
}
var bizFiles = [];
walk(path.join(ROOT, "templates"), bizFiles);
walk(path.join(ROOT, "tools"), bizFiles);
walk(path.join(ROOT, "static/js"), bizFiles);
walk(path.join(ROOT, "static/css"), bizFiles);
fs.readdirSync(ROOT).forEach(function (name) {
  if (/\.go$/.test(name)) { bizFiles.push(path.join(ROOT, name)); }
});
ok(bizFiles.length > 0, "业务代码扫描文件集非空", "实得 " + bizFiles.length + " 个");
FORBIDDEN.forEach(function (f) {
  var hits = [];
  bizFiles.forEach(function (p) {
    var text = fs.readFileSync(p, "utf-8");
    var n = countIn(text, f.needle);
    if (n > 0) { hits.push(path.relative(ROOT, p) + "×" + n); }
  });
  ok(hits.length === 0, "业务代码范围无「" + f.label + "」", hits.join("、"));
});

/* ---------- 反向守卫：本地引用与文档尾结构不动 ---------- */
var SEARCH_TAG = '<script src="/tools/static/js/search.js"></script>';
var DROPDOWN_TAG = '<script src="/tools/static/js/tools-dropdown.js"></script>';
ok(countIn(indexHtml, SEARCH_TAG) === 1, "search.js 本地引用保留且恰 1 处", "实得 " + countIn(indexHtml, SEARCH_TAG) + " 处");
ok(countIn(indexHtml, DROPDOWN_TAG) === 1, "tools-dropdown.js 本地引用保留且恰 1 处", "实得 " + countIn(indexHtml, DROPDOWN_TAG) + " 处");
var iSearch = indexHtml.indexOf(SEARCH_TAG);
var iDropdown = indexHtml.indexOf(DROPDOWN_TAG);
var iBodyEnd = indexHtml.indexOf("</body>");
ok(iSearch !== -1 && iDropdown !== -1 && iSearch < iDropdown, "两本地引用顺序未动（search.js 在前）");
ok(iDropdown !== -1 && iBodyEnd !== -1 && iDropdown < iBodyEnd, "两本地引用仍在 </body> 之前");
var between = iDropdown === -1 || iBodyEnd === -1 ? "?" :
  indexHtml.slice(iDropdown + DROPDOWN_TAG.length, iBodyEnd);
ok(/^\s*$/.test(between), "tools-dropdown.js 引用与 </body> 之间无代码残留（仅空白）", JSON.stringify(between));
ok(/<\/body>\s*<\/html>\s*\{\{end\}\}\s*$/.test(indexHtml), "文档尾 </body></html>{{end}} 结构完整");
ok(countIn(indexHtml, "{{.TodayVisitors}}") === 1, "页脚服务端访客计数未动", "实得 " + countIn(indexHtml, "{{.TodayVisitors}}") + " 处");
ok(indexHtml.indexOf('<footer class="footer">') !== -1, "页脚 footer 结构未动");

console.log("homepage_no_placeholder_analytics: pass=" + pass + " fail=" + fail);
process.exit(fail ? 1 : 0);
