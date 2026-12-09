/* 全站导航下拉瘦身与懒加载（tools_nav_dropdown）回归测试：
 * 体验打磨第 33 轮：templates/nav.html 与 templates/index.html 删除下拉
 * 服务端 range 渲染（每页约 256KB 内联），改为静态骨架（搜索框＋状态区
 * ＋空列表＋空结果＋noscript 兜底）；main.go 新增 GET /tools/api/tools-nav
 * 同源 JSON 端点（tools.GetCategories() 派生、Cache-Control public,
 * max-age=3600）；static/js/tools-dropdown.js 重写为下拉唯一所有者（首次
 * 展开 fetch 建 DOM、内存缓存、失败重试、搜索过滤、Escape／外部点击
 * 关闭、aria-expanded 同步）；static/js/script.js 删除重复下拉接线段
 * （消除 5 页双 toggle 抵消）；static/css/style.css 新增下拉内部样式。
 *
 * 运行：node tests/tools_nav_dropdown.test.js（零依赖，静态锚点＋最小 DOM 桩行为测试）
 */
"use strict";
var fs = require("fs");
var path = require("path");
var vm = require("vm");

var ROOT = path.join(__dirname, "..");
function read(p) { return fs.readFileSync(path.join(ROOT, p), "utf-8"); }
var navHtml = read("templates/nav.html");
var indexHtml = read("templates/index.html");
var dropdownJs = read("static/js/tools-dropdown.js");
var scriptJs = read("static/js/script.js");
var mainGo = read("main.go");
var styleCss = read("static/css/style.css");
var categoriesGo = read("tools/categories.go");

var pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; }
  else { fail++; console.error("FAIL:", name, extra !== undefined ? "(" + extra + ")" : ""); }
}
function eq(a, b, name) { ok(a === b, name, "期望 " + JSON.stringify(b) + "，实得 " + JSON.stringify(a)); }
function count(hay, needle) { return hay.split(needle).length - 1; }

/* ---------- 静态锚点：nav.html 骨架 ---------- */
eq(count(navHtml, "{{range .Categories}}"), 0, "nav.html 下拉 range 渲染已删除（0 处）");
eq(count(navHtml, "tool-item"), 0, "nav.html 初始 HTML 无 tool-item（0 处）");
ok(navHtml.indexOf('aria-expanded="false"') !== -1, "nav.html 按钮 aria-expanded=false");
ok(navHtml.indexOf('aria-haspopup="true"') !== -1, "nav.html 按钮 aria-haspopup=true");
ok(navHtml.indexOf('aria-controls="toolsDropdownContent"') !== -1, "nav.html 按钮 aria-controls 指向内容区");
ok(navHtml.indexOf('id="toolsDropdownContent"') !== -1, "nav.html 内容区 id=toolsDropdownContent");
ok(navHtml.indexOf("tools-dropdown-search-input") !== -1, "nav.html 含下拉搜索框");
ok(navHtml.indexOf('placeholder="搜索工具…"') !== -1, "nav.html 搜索框 placeholder 搜索工具…");
ok(navHtml.indexOf('aria-label="搜索工具"') !== -1, "nav.html 搜索框 aria-label 搜索工具");
ok(navHtml.indexOf("tools-dropdown-status") !== -1 && navHtml.indexOf("加载中…") !== -1, "nav.html 状态区初始文案加载中…");
ok(navHtml.indexOf("tools-dropdown-list") !== -1, "nav.html 含空列表容器");
ok(navHtml.indexOf("tools-dropdown-empty") !== -1 && navHtml.indexOf("无匹配工具") !== -1, "nav.html 空结果区无匹配工具");
ok(/tools-dropdown-empty" hidden/.test(navHtml), "nav.html 空结果区初始 hidden");
ok(navHtml.indexOf("<noscript>") !== -1 && navHtml.indexOf('href="/tools/index"') !== -1 && navHtml.indexOf("查看全部工具") !== -1,
  "nav.html noscript 兜底链接 /tools/index 查看全部工具");

/* ---------- 静态锚点：index.html 下拉骨架＋卡片区保留 ---------- */
var ddStart = indexHtml.indexOf("tools-dropdown-content");
var ddEnd = indexHtml.indexOf("search-box", ddStart);
ok(ddStart !== -1 && ddEnd !== -1, "index.html 可定位下拉区");
var ddRegion = indexHtml.slice(ddStart, ddEnd);
eq(count(ddRegion, "{{range .Categories}}"), 0, "index.html 下拉区 range 已删除（0 处）");
eq(count(ddRegion, "tool-item"), 0, "index.html 下拉区无 tool-item（0 处）");
eq(count(indexHtml, "{{range .Categories}}"), 1, "index.html 首页卡片区 range 保留（全页恰 1 处）");
ok(indexHtml.indexOf('aria-expanded="false"') !== -1, "index.html 按钮 aria-expanded=false");
ok(indexHtml.indexOf("tools-dropdown-search-input") !== -1, "index.html 含下拉搜索框");
ok(indexHtml.indexOf("<noscript>") !== -1 && indexHtml.indexOf("查看全部工具") !== -1, "index.html noscript 兜底");
ok(indexHtml.indexOf('id="toolSearch"') !== -1 && indexHtml.indexOf('id="toolSearchLarge"') !== -1,
  "index.html 双搜索框 toolSearch/toolSearchLarge 保留");
ok(indexHtml.indexOf("search.js") !== -1, "index.html search.js 引用保留");

/* ---------- 静态锚点：tools-dropdown.js 唯一所有者 ---------- */
eq(count(dropdownJs, "console."), 0, "tools-dropdown.js console. 命中 0");
eq(count(dropdownJs, "innerHTML"), 0, "tools-dropdown.js innerHTML 命中 0（禁止拼数据）");
ok(dropdownJs.indexOf("fetch('/tools/api/tools-nav')") !== -1, "tools-dropdown.js 逐字 fetch('/tools/api/tools-nav')");
ok(dropdownJs.indexOf("aria-expanded") !== -1 && dropdownJs.indexOf("'true'") !== -1 && dropdownJs.indexOf("'false'") !== -1,
  "tools-dropdown.js 同步 aria-expanded true/false");
ok(dropdownJs.indexOf("Escape") !== -1, "tools-dropdown.js 处理 Escape 关闭");
ok(dropdownJs.indexOf("createElement") !== -1 && dropdownJs.indexOf("textContent") !== -1,
  "tools-dropdown.js 以 createElement+textContent 建 DOM");
ok(dropdownJs.indexOf("pointer: fine") !== -1, "tools-dropdown.js 仅 pointer:fine 自动聚焦");
["category-group", "category-header", "category-tools", "tool-item", "tool-info", "tool-name", "tool-desc", "badge-new", "tools-dropdown-retry", "加载失败", "重试"].forEach(function (s) {
  ok(dropdownJs.indexOf(s) !== -1, "tools-dropdown.js 含 " + s);
});

/* ---------- 静态锚点：script.js 收口、main.go 端点、style.css ---------- */
eq(count(scriptJs, "toolsDropdownBtn"), 0, "script.js toolsDropdownBtn 命中 0（双接线已删）");
ok(mainGo.indexOf('api.GET("/tools-nav"') !== -1, "main.go 含 api.GET(\"/tools-nav\"");
ok(mainGo.indexOf('"Cache-Control", "public, max-age=3600"') !== -1, "main.go Cache-Control 逐字 public, max-age=3600");
ok(styleCss.indexOf(".tools-dropdown-search") !== -1, "style.css 含 .tools-dropdown-search");
ok(styleCss.indexOf(".tools-dropdown-search-input") !== -1, "style.css 含 .tools-dropdown-search-input");
ok(styleCss.indexOf("position: sticky") !== -1, "style.css 搜索区 sticky 顶部");
ok(/\.tool-item\[hidden\]/.test(styleCss) && /\.category-group\[hidden\]/.test(styleCss) && styleCss.indexOf("display: none") !== -1,
  "style.css 含 [hidden] 隐藏规则");
ok(styleCss.indexOf("font-size: 16px") !== -1, "style.css 搜索 input 字号 16px（防 iOS 聚焦缩放）");

/* ---------- 数据基线：categories.go 活工具 327 ---------- */
var livePaths = [];
categoriesGo.split("\n").forEach(function (line) {
  var t = line.trim();
  if (t.indexOf("Path:") === 0) {
    var m = t.match(/"([^"]+)"/);
    if (m) livePaths.push(m[1]);
  }
});
eq(livePaths.length, 327, "categories.go 活工具 Path 总数 327（端点 tools 总数基线）");
eq(new Set(livePaths).size, livePaths.length, "categories.go Path 唯一");
ok(livePaths.every(function (p) { return p.indexOf("/tools/") === 0; }), "categories.go Path 均以 /tools/ 开头");

/* ---------- 行为测试：最小 DOM 桩 ---------- */
function makeDom() {
  function El(tag, cls) {
    this.tagName = tag.toUpperCase();
    this._className = cls || "";
    this.children = [];
    this.parent = null;
    this.listeners = {};
    this.attributes = {};
    this.hidden = false;
    this.value = "";
    this._text = "";
    this._classes = {};
    var self = this;
    (cls || "").split(" ").forEach(function (c) { if (c) self._classes[c] = true; });
    this.classList = {
      add: function (c) { self._classes[c] = true; },
      remove: function (c) { delete self._classes[c]; },
      contains: function (c) { return !!self._classes[c]; }
    };
  }
  Object.defineProperty(El.prototype, "className", {
    get: function () { return this._className; },
    set: function (v) {
      this._className = v;
      this._classes = {};
      var self = this;
      (v || "").split(" ").forEach(function (c) { if (c) self._classes[c] = true; });
    }
  });
  Object.defineProperty(El.prototype, "textContent", {
    get: function () {
      if (this.children.length) return this.children.map(function (c) { return c.textContent; }).join(" ");
      return this._text;
    },
    set: function (v) { this._text = v; this.children = []; }
  });
  Object.defineProperty(El.prototype, "firstChild", {
    get: function () { return this.children.length ? this.children[0] : null; }
  });
  El.prototype.appendChild = function (child) { child.parent = this; this.children.push(child); return child; };
  El.prototype.removeChild = function (child) {
    var i = this.children.indexOf(child);
    if (i !== -1) this.children.splice(i, 1);
    child.parent = null;
    return child;
  };
  El.prototype.setAttribute = function (k, v) { this.attributes[k] = v; };
  El.prototype.getAttribute = function (k) { return this.attributes[k]; };
  El.prototype.addEventListener = function (type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); };
  El.prototype.dispatchEvent = function (ev) {
    ev.target = ev.target || this;
    if (typeof ev.preventDefault !== "function") ev.preventDefault = function () {};
    if (typeof ev.stopPropagation !== "function") ev.stopPropagation = function () {};
    (this.listeners[ev.type] || []).slice().forEach(function (fn) { fn(ev); });
    return true;
  };
  El.prototype.focus = function () { document.activeElement = this; };
  El.prototype.contains = function (el) {
    var cur = el;
    while (cur) { if (cur === this) return true; cur = cur.parent; }
    return false;
  };
  El.prototype._matches = function (sel) {
    if (sel.charAt(0) === ".") return !!this._classes[sel.slice(1)];
    return this.tagName === sel.toUpperCase();
  };
  El.prototype.querySelectorAll = function (sel) {
    var out = [];
    (function walk(el) {
      el.children.forEach(function (ch) { if (ch._matches(sel)) out.push(ch); walk(ch); });
    })(this);
    return out;
  };
  El.prototype.querySelector = function (sel) {
    var all = this.querySelectorAll(sel);
    return all.length ? all[0] : null;
  };

  var document = {
    activeElement: null,
    listeners: {},
    addEventListener: function (type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
    dispatchEvent: function (ev) {
      ev.target = ev.target || this;
      if (typeof ev.preventDefault !== "function") ev.preventDefault = function () {};
      if (typeof ev.stopPropagation !== "function") ev.stopPropagation = function () {};
      (this.listeners[ev.type] || []).slice().forEach(function (fn) { fn(ev); });
      return true;
    },
    createElement: function (tag) { return new El(tag); },
    querySelector: function (sel) { return this.root.querySelector(sel); },
    querySelectorAll: function (sel) { return this.root.querySelectorAll(sel); }
  };
  var root = new El("div");
  document.root = root;
  document.activeElement = new El("body");

  var dropdown = new El("div", "tools-dropdown");
  var btn = new El("button", "tools-dropdown-btn");
  btn.setAttribute("aria-expanded", "false");
  var content = new El("div", "tools-dropdown-content");
  var searchWrap = new El("div", "tools-dropdown-search");
  var input = new El("input", "tools-dropdown-search-input");
  searchWrap.appendChild(input);
  var status = new El("div", "tools-dropdown-status");
  status._text = "加载中…";
  var list = new El("div", "tools-dropdown-list");
  var empty = new El("div", "tools-dropdown-empty");
  empty.hidden = true;
  empty._text = "无匹配工具";
  content.appendChild(searchWrap);
  content.appendChild(status);
  content.appendChild(list);
  content.appendChild(empty);
  dropdown.appendChild(btn);
  dropdown.appendChild(content);
  root.appendChild(dropdown);
  var outside = new El("div", "outside");
  root.appendChild(outside);

  return { document: document, dropdown: dropdown, btn: btn, content: content, input: input, status: status, list: list, empty: empty, outside: outside };
}

function loadDropdown(dom, fetchImpl) {
  var sandbox = {
    document: dom.document,
    fetch: fetchImpl,
    console: console,
    Promise: Promise,
    setTimeout: setTimeout
  };
  sandbox.window = sandbox;
  sandbox.matchMedia = function () { return { matches: true }; };
  vm.createContext(sandbox);
  vm.runInContext(dropdownJs, sandbox, { filename: "tools-dropdown.js" });
  dom.document.dispatchEvent({ type: "DOMContentLoaded" });
}

function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
function click(el) { el.dispatchEvent({ type: "click", preventDefault: function () {}, stopPropagation: function () {} }); }
function visibleItems(dom) { return dom.list.querySelectorAll(".tool-item").filter(function (i) { return !i.hidden; }); }

var payload = {
  categories: [
    { id: "format", name: "格式化工具", icon: "code", tools: [
      { name: "JSON 解析器", path: "/tools/json-parser", icon: "data_object", new: false, description: "格式化 JSON 数据" },
      { name: "XML 格式化", path: "/tools/xml-formatter", icon: "code", new: true, description: "格式化 XML" }
    ]},
    { id: "encode", name: "编码工具", icon: "key", tools: [
      { name: "Base64 编码", path: "/tools/base64", icon: "key", new: false, description: "Base64 编解码" }
    ]}
  ]
};

(async function behavior() {
  /* 场景 1：懒加载＋缓存＋过滤＋关闭路径 */
  var dom = makeDom();
  var fetchCount = 0;
  loadDropdown(dom, function () {
    fetchCount++;
    return Promise.resolve({ ok: true, json: function () { return Promise.resolve(payload); } });
  });
  eq(fetchCount, 0, "行为：未展开前不 fetch（懒加载）");
  click(dom.btn);
  eq(dom.btn.getAttribute("aria-expanded"), "true", "行为：展开后 aria-expanded=true");
  ok(dom.dropdown.classList.contains("active"), "行为：展开后 .active");
  await tick(); await tick();
  eq(fetchCount, 1, "行为：首次展开 fetch 恰 1 次");
  eq(dom.list.querySelectorAll(".tool-item").length, 3, "行为：展开后 tool-item 数等于载荷总数 3");
  eq(dom.list.querySelectorAll(".category-group").length, 2, "行为：分类组数等于载荷分类数 2");
  eq(dom.list.querySelectorAll(".badge-new").length, 1, "行为：new 工具带 badge-new");
  ok(dom.status.hidden, "行为：加载成功后状态区隐藏");
  ok(dom.document.activeElement === dom.input, "行为：pointer:fine 展开自动聚焦搜索框");
  var first = dom.list.querySelectorAll(".tool-item")[0];
  eq(first.getAttribute("href"), "/tools/json-parser", "行为：tool-item href=path");

  click(dom.btn);
  eq(dom.btn.getAttribute("aria-expanded"), "false", "行为：按钮关闭后 aria-expanded=false");
  click(dom.btn);
  await tick();
  eq(fetchCount, 1, "行为：重开不重发请求（内存缓存）");

  dom.input.value = "json";
  dom.input.dispatchEvent({ type: "input" });
  eq(visibleItems(dom).length, 1, "行为：搜索 json 仅 1 项可见");
  eq(visibleItems(dom)[0].getAttribute("href"), "/tools/json-parser", "行为：搜索 json 命中 JSON 解析器");
  ok(dom.empty.hidden, "行为：有命中时空结果区隐藏");
  var groups = dom.list.querySelectorAll(".category-group");
  ok(groups[1].hidden === true && groups[0].hidden === false, "行为：无命中分类组隐藏");

  dom.input.value = "格式化工具";
  dom.input.dispatchEvent({ type: "input" });
  eq(visibleItems(dom).length, 2, "行为：按分类名过滤命中整组 2 项");

  dom.input.value = "zzzqqq";
  dom.input.dispatchEvent({ type: "input" });
  eq(visibleItems(dom).length, 0, "行为：无命中可见项 0");
  ok(dom.empty.hidden === false, "行为：无命中显示空结果区");

  dom.input.value = "";
  dom.input.dispatchEvent({ type: "input" });
  eq(visibleItems(dom).length, 3, "行为：清空输入恢复全显");
  ok(dom.empty.hidden, "行为：清空后空结果区隐藏");

  dom.document.dispatchEvent({ type: "keydown", key: "Escape" });
  ok(!dom.dropdown.classList.contains("active"), "行为：Escape 关闭下拉");
  eq(dom.btn.getAttribute("aria-expanded"), "false", "行为：Escape 后 aria-expanded=false");
  ok(dom.document.activeElement === dom.btn, "行为：Escape 后焦点回按钮");

  click(dom.btn);
  dom.document.dispatchEvent({ type: "click", target: dom.outside });
  ok(!dom.dropdown.classList.contains("active"), "行为：外部点击关闭下拉");
  eq(dom.btn.getAttribute("aria-expanded"), "false", "行为：外部点击后 aria-expanded=false");

  /* 场景 2：失败＋重试（失败不缓存） */
  var dom2 = makeDom();
  var calls = 0;
  loadDropdown(dom2, function () {
    calls++;
    if (calls === 1) return Promise.reject(new Error("blocked"));
    return Promise.resolve({ ok: true, json: function () { return Promise.resolve(payload); } });
  });
  click(dom2.btn);
  await tick(); await tick();
  ok(dom2.status.textContent.indexOf("加载失败") !== -1, "行为：请求失败显示加载失败");
  var retry = dom2.status.querySelector(".tools-dropdown-retry");
  ok(!!retry, "行为：失败显示重试按钮");
  ok(!dom2.status.hidden, "行为：失败时状态区可见");
  click(retry);
  await tick(); await tick();
  eq(calls, 2, "行为：重试重新 fetch（失败不缓存）");
  eq(dom2.list.querySelectorAll(".tool-item").length, 3, "行为：重试成功后正常建 DOM");
  ok(dom2.status.hidden, "行为：重试成功后状态区隐藏");

  console.log("tools_nav_dropdown: pass=" + pass + " fail=" + fail);
  process.exit(fail ? 1 : 0);
})();
