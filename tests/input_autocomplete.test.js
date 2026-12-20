/* 文本类 input 无 autocomplete 清零（input_autocomplete）回归测试（零依赖）：
 * node tests/input_autocomplete.test.js
 * 缺陷：活页 text/search/url/email/tel/password 输入共 299 个／
 * 104 页，其中 209 个无 autocomplete，浏览器自动填充下拉干扰
 * 工具输入（代码/URL/密钥/名单类字段弹历史建议遮挡输入、甚至
 * 误填个人信息）；全站既有口径以 off 为主（既有已标 90 中
 * off 85），只是 209 处漏标。
 * 修法（体验打磨第 44 轮，PM 终选）：本人信息 5 处补正确 token
 * ——resume_builder #rb-basic-name→name、#rb-basic-phone→tel、
 * #rb-basic-email→email，login #username→username、
 * #password→current-password；其余 204 处补 autocomplete="off"
 * （含 quotation/invoice 买卖双方、resume 其余 6 处、rss 频道
 * 邮箱、信封收寄件人、搜索框、shorturl 等第三方/工具数据，
 * 防串填）。仅在既有 input 开标签加属性，既有已标 90 处不动。
 * 口径：无 type 属性的 input 按 HTML 默认 text 计；script/style
 * 与注释内的 <input 字样是 JS 模板字符串/文本，不计入元素普查
 * （postman 死页静态 5 处仍无 autocomplete，维持留档 404）。
 * 覆盖：活页普查（299、逐类型计数、漏标 0）；token 计数
 * （off 289、new-password 3、current-password 2、tel 2、
 * name/email/username 各 1）；5 处 id 逐个锚定；头部页
 * quotation 10/invoice 9/resume 9/enigma 7 构成；postman 仍
 * 漏标 5；活注册 Path 327、sitemap 口径 329。
 * 回退验证：去掉任一处新补 autocomplete，或把 #rb-basic-email
 * 改为 off，本测试均须失败。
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

var TEXT_TYPES = { text: 1, search: 1, url: 1, email: 1, tel: 1, password: 1 };
var byType = {}, byToken = {}, liveTotal = 0, liveMissing = 0;
var postmanTotal = 0, postmanMissing = 0;
var byFileId = {}, byFile = {};
tplNames.forEach(function (f) {
  var text = staticHtml(fs.readFileSync(path.join(TPL_DIR, f), "utf8"));
  inputTags(text).forEach(function (tag) {
    var type = (attr(tag, "type") || "text").toLowerCase();
    if (!TEXT_TYPES[type]) return;
    var ac = attr(tag, "autocomplete");
    if (f === "postman.html") {
      postmanTotal++;
      if (ac === null) postmanMissing++;
      return;
    }
    liveTotal++;
    byType[type] = (byType[type] || 0) + 1;
    if (ac === null) {
      liveMissing++;
      ok(false, f + " 文本类 input 缺 autocomplete：" + tag);
    } else {
      var tok = ac.toLowerCase();
      byToken[tok] = (byToken[tok] || 0) + 1;
    }
    var id = attr(tag, "id");
    if (id) byFileId[f + "#" + id] = ac;
    if (!byFile[f]) byFile[f] = [];
    byFile[f].push({ id: id, type: type, ac: ac });
  });
});

/* ---------- 1. 活页普查锚点 ---------- */
eq(liveTotal, 299, "活页文本类 input 共 299 个");
eq(byType.text, 268, "活页 text 268（含无 type 默认 text）");
eq(byType.password, 14, "活页 password 14");
eq(byType.search, 10, "活页 search 10");
eq(byType.url, 4, "活页 url 4");
eq(byType.email, 2, "活页 email 2");
eq(byType.tel, 1, "活页 tel 1");
eq(liveMissing, 0, "活页无 autocomplete 者恰 0");

/* ---------- 2. token 计数锚点 ---------- */
eq(byToken.off, 289, 'autocomplete="off" 恰 289（既有 85＋本轮 204）');
eq(byToken["new-password"], 3, "new-password 恰 3（既有不动）");
eq(byToken["current-password"], 2, "current-password 恰 2（既有 1＋login 本轮 1）");
eq(byToken.tel, 2, "tel 恰 2（既有 1＋简历手机本轮 1）");
eq(byToken.name, 1, "name 恰 1（简历姓名）");
eq(byToken.email, 1, "email 恰 1（简历邮箱）");
eq(byToken.username, 1, "username 恰 1（登录用户名）");
eq(Object.keys(byToken).length, 7, "autocomplete token 种类恰 7");

/* ---------- 3. 本人信息 5 处 id 逐个锚定 ---------- */
eq(byFileId["resume_builder.html#rb-basic-name"], "name", "rb-basic-name→name");
eq(byFileId["resume_builder.html#rb-basic-phone"], "tel", "rb-basic-phone→tel");
eq(byFileId["resume_builder.html#rb-basic-email"], "email", "rb-basic-email→email");
eq(byFileId["login.html#username"], "username", "login username→username");
eq(byFileId["login.html#password"], "current-password", "login password→current-password");

/* ---------- 4. 头部页构成（第三方/工具数据全 off） ---------- */
function fileStats(f) {
  var rows = byFile[f] || [], off = 0;
  rows.forEach(function (r) { if (r.ac === "off") off++; });
  return { total: rows.length, off: off };
}
eq(fileStats("quotation_generator.html").total, 10, "quotation 文本类 input 10 个");
eq(fileStats("quotation_generator.html").off, 10, "quotation 买卖双方等 10 处全 off");
eq(fileStats("invoice_generator.html").total, 9, "invoice 文本类 input 9 个");
eq(fileStats("invoice_generator.html").off, 9, "invoice 买卖双方等 9 处全 off");
eq(fileStats("resume_builder.html").total, 9, "resume 文本类 input 9 个");
eq(fileStats("resume_builder.html").off, 6, "resume 其余 6 处 off（3 处本人信息 token）");
eq(fileStats("enigma_simulator.html").off, 7, "enigma 7 处全 off");

/* ---------- 5. postman 死页不动 ---------- */
eq(postmanTotal, 5, "postman 静态文本类 input 5 个");
eq(postmanMissing, 5, "postman 仍 5 处无 autocomplete（防顺手改死页）");

/* ---------- 6. 注册口径不变 ---------- */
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

console.log("input_autocomplete: " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
