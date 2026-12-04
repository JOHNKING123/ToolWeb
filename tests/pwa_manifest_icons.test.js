/* PWA 清单图标补齐（pwa_manifest_icons）回归测试（零依赖）：
 * node tests/pwa_manifest_icons.test.js
 * 缺陷：static/site.webmanifest 声明 icon-192x192.png 与 icon-512x512.png，
 * 但 static/icons/ 下只有 apple-touch-icon 与 favicon-16/32，两图标全站
 * 404，浏览器评估首页可安装性时因缺 192/512 图标判定不可安装。
 * 修法（体验打磨第 28 轮，只补静态资产与清单文本，不动模板与 Go 代码）：
 *  1) 以 static/favicon.svg 为唯一源（源图不动，SHA-256 见下锚点）8 倍
 *     超采样渲染三图：icon-192x192.png / icon-512x512.png（any，蓝圆白
 *     字、圆外透明）、icon-maskable-512x512.png（maskable，全幅 #2563eb
 *     方底＋同比例字形居中；字形最远距中心 10/32=0.3125＜0.40 安全区）。
 *  2) manifest 四处微调：192/512 purpose 改 any、新增 maskable 512 条
 *     目、apple-touch 条目非法 purpose "apple-touch-icon" 改 any、
 *     theme_color #ffffff 改 #2563eb 与 index meta 对齐；name/start_url/
 *     scope/display/background_color 逐字不动。
 *  3) 不新增 service worker（全站无 SW，属独立决策）：本测试只锚定
 *     manifest/图标类合规，不宣称已可安装。
 * 覆盖：manifest 可解析且 icons 恰 4 条；每条 src 文件存在、sizes 与 PNG
 * IHDR 实测一致、type 为 image/png、purpose token ⊆ {any, maskable}；
 * any ≥192/≥512 门槛与 maskable 恰 1 条 ≥512；theme_color 与 index.html
 * meta theme-color 逐字一致；name/start_url/scope/display 与改前逐字一
 * 致；index.html rel="manifest" 恰 1 处；三新图标像素锚点（四角 alpha、
 * 顶边中点近 #2563eb ±4、近白字形占比 2%–20%、maskable 非蓝像素距中心
 * ≤204.8px）；三图标与 favicon.svg SHA-256 锚点；Path 总数 328 不变。
 * 移走任一图标文件本测试须失败（存在性断言）。
 */
"use strict";
var fs = require("fs");
var path = require("path");
var crypto = require("crypto");
var zlib = require("zlib");

var pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; }
  else { fail++; console.error("FAIL:", name); }
}
function eq(a, b, name) { ok(a === b, name + "（期望 " + JSON.stringify(b) + "，实得 " + JSON.stringify(a) + "）"); }

var ROOT = path.join(__dirname, "..");
var MANIFEST_PATH = path.join(ROOT, "static", "site.webmanifest");
var INDEX_SRC = fs.readFileSync(path.join(ROOT, "templates", "index.html"), "utf8");
var GO_SRC = fs.readFileSync(path.join(ROOT, "tools", "categories.go"), "utf8");

var BLUE = [0x25, 0x63, 0xeb];
var ICON_SHA = {
  "icon-192x192.png": "e28a901a57f58e43a5039b3e4b6a9133fddcd69a0ba49314c4d669d3e9c42b26",
  "icon-512x512.png": "a21cf0397072c8d70f74906bf563b140ea4d532bfa28acde40fae2d7006d1a4b",
  "icon-maskable-512x512.png": "4ee5803ded31d4b335eebc07db2ae26880707876c382611ab9bb0c42c050fd99"
};
var FAVICON_SVG_SHA = "edffe52bc1bb7d4ba21896ccbecd65a7a5f002852cec0aa790b0b966050fe02c";

function sha256(buf) { return crypto.createHash("sha256").update(buf).digest("hex"); }

/* PNG IHDR 读取（签名 + 首块 IHDR 宽高/位深/颜色类型） */
function readIHDR(buf) {
  var sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (var i = 0; i < 8; i++) { if (buf[i] !== sig[i]) return null; }
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    depth: buf[24],
    colorType: buf[25]
  };
}

/* 最小 PNG 解码（位深 8、颜色类型 6=RGBA / 2=RGB，非隔行），供像素锚点 */
function decodePNG(buf) {
  var ihdr = readIHDR(buf);
  if (!ihdr || ihdr.depth !== 8 || (ihdr.colorType !== 6 && ihdr.colorType !== 2)) return null;
  var bpp = ihdr.colorType === 6 ? 4 : 3;
  var idat = [], off = 8;
  while (off + 8 <= buf.length) {
    var len = buf.readUInt32BE(off);
    var type = buf.toString("ascii", off + 4, off + 8);
    if (type === "IDAT") idat.push(buf.slice(off + 8, off + 8 + len));
    off += 12 + len;
    if (type === "IEND") break;
  }
  var raw = zlib.inflateSync(Buffer.concat(idat));
  var w = ihdr.width, h = ihdr.height, stride = w * bpp;
  var out = Buffer.alloc(stride * h);
  var pos = 0;
  for (var y = 0; y < h; y++) {
    var filter = raw[pos++];
    var rowOff = y * stride, prevOff = (y - 1) * stride;
    for (var x = 0; x < stride; x++) {
      var v = raw[pos++];
      var a = x >= bpp ? out[rowOff + x - bpp] : 0;
      var b = y > 0 ? out[prevOff + x] : 0;
      var c = (x >= bpp && y > 0) ? out[prevOff + x - bpp] : 0;
      var recon;
      if (filter === 0) recon = v;
      else if (filter === 1) recon = v + a;
      else if (filter === 2) recon = v + b;
      else if (filter === 3) recon = v + ((a + b) >> 1);
      else if (filter === 4) {
        var p = a + b - c;
        var pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        var pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
        recon = v + pr;
      } else return null;
      out[rowOff + x] = recon & 0xff;
    }
  }
  return { width: w, height: h, bpp: bpp, data: out };
}

function pixel(img, x, y) {
  var i = (y * img.width + x) * img.bpp;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.bpp === 4 ? img.data[i + 3] : 255];
}
function nearBlue(px, tol) {
  return Math.abs(px[0] - BLUE[0]) <= tol && Math.abs(px[1] - BLUE[1]) <= tol && Math.abs(px[2] - BLUE[2]) <= tol;
}

/* ---------- 1. manifest 可解析与顶层字段 ---------- */
var manifest = null;
try { manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")); } catch (e) { manifest = null; }
ok(manifest !== null, "manifest JSON 可解析");
if (!manifest) { console.log("PASS " + pass + " / FAIL " + fail); process.exit(1); }

eq(manifest.name, "在线工具集", "name 与改前逐字一致");
eq(manifest.short_name, "工具集", "short_name 与改前逐字一致");
eq(manifest.description, "在线工具集 - 提供各种实用的在线工具", "description 与改前逐字一致");
eq(manifest.start_url, "/tools/index", "start_url 与改前逐字一致");
eq(manifest.scope, "/tools/", "scope 与改前逐字一致");
eq(manifest.display, "standalone", "display 与改前逐字一致");
eq(manifest.background_color, "#ffffff", "background_color 与改前逐字一致");
eq(manifest.theme_color, "#2563eb", "theme_color 已改 #2563eb");

var themeMatch = INDEX_SRC.match(/<meta name="theme-color" content="([^"]+)"/);
ok(themeMatch !== null, "index.html 含 meta theme-color");
if (themeMatch) eq(manifest.theme_color, themeMatch[1], "theme_color 与 index meta theme-color 逐字一致");

var manifestLinks = INDEX_SRC.split('rel="manifest"').length - 1;
eq(manifestLinks, 1, "index.html rel=manifest 恰 1 处");

/* ---------- 2. icons 恰 4 条与条目构成 ---------- */
ok(Array.isArray(manifest.icons), "icons 为数组");
eq(manifest.icons.length, 4, "icons 恰 4 条");

function tokens(icon) { return String(icon.purpose || "").split(/\s+/).filter(Boolean); }
function findIcon(size, purpose, srcPart) {
  for (var i = 0; i < manifest.icons.length; i++) {
    var ic = manifest.icons[i];
    if (ic.sizes === size && tokens(ic).indexOf(purpose) !== -1 &&
        (!srcPart || String(ic.src).indexOf(srcPart) !== -1)) return ic;
  }
  return null;
}
var any192 = findIcon("192x192", "any", "icon-192x192.png");
var any512 = findIcon("512x512", "any", "icon-512x512.png");
var mask512 = findIcon("512x512", "maskable", "icon-maskable-512x512.png");
var apple180 = findIcon("180x180", "any", "apple-touch-icon.png");
ok(any192 !== null, "含 192 any 条目");
ok(any512 !== null, "含 512 any 条目");
ok(mask512 !== null, "含 512 maskable 条目");
ok(apple180 !== null, "含 180 apple any 条目");

var anyCount = 0, maskCount = 0, anyMax = 0, maskMax = 0;
manifest.icons.forEach(function (ic) {
  var t = tokens(ic);
  var m = /^(\d+)x(\d+)$/.exec(String(ic.sizes || ""));
  var w = m ? parseInt(m[1], 10) : 0;
  if (t.indexOf("any") !== -1) { anyCount++; if (w > anyMax) anyMax = w; }
  if (t.indexOf("maskable") !== -1) { maskCount++; if (w > maskMax) maskMax = w; }
});
ok(anyMax >= 512, "至少一条 any ≥512（实得最大 " + anyMax + "）");
ok(anyMax >= 192, "至少一条 any ≥192（实得最大 " + anyMax + "）");
eq(maskCount, 1, "maskable 条目恰 1 条");
ok(maskMax >= 512, "maskable 条目 ≥512（实得 " + maskMax + "）");

/* ---------- 3. 每条 src↔文件↔IHDR 一致性 ---------- */
var decoded = {};
manifest.icons.forEach(function (ic, idx) {
  var label = "icons[" + idx + "] " + ic.src;
  eq(ic.type, "image/png", label + " type 为 image/png");
  var t = tokens(ic);
  ok(t.length >= 1 && t.every(function (x) { return x === "any" || x === "maskable"; }),
    label + " purpose token ⊆ {any, maskable}（实得 " + JSON.stringify(ic.purpose) + "）");
  ok(String(ic.src).indexOf("/tools/static/") === 0, label + " src 以 /tools/static/ 为前缀");
  var rel = String(ic.src).replace("/tools/static/", "");
  var filePath = path.join(ROOT, "static", rel);
  ok(fs.existsSync(filePath), label + " 对应 static 文件存在");
  if (!fs.existsSync(filePath)) return;
  var buf = fs.readFileSync(filePath);
  var ihdr = readIHDR(buf);
  ok(ihdr !== null, label + " PNG 签名与 IHDR 可读");
  if (!ihdr) return;
  eq(ihdr.width + "x" + ihdr.height, ic.sizes, label + " IHDR 实测尺寸与 sizes 一致");
  var img = decodePNG(buf);
  ok(img !== null, label + " PNG 可解码（位深 8）");
  if (img) decoded[path.basename(rel)] = img;
});

/* ---------- 4. 三新图标 SHA-256 与源图锚点 ---------- */
Object.keys(ICON_SHA).forEach(function (name) {
  var p = path.join(ROOT, "static", "icons", name);
  ok(fs.existsSync(p), name + " 存在");
  if (fs.existsSync(p)) eq(sha256(fs.readFileSync(p)), ICON_SHA[name], name + " SHA-256 锚点");
});
eq(sha256(fs.readFileSync(path.join(ROOT, "static", "favicon.svg"))), FAVICON_SVG_SHA,
  "favicon.svg 源图未动（SHA-256 锚点）");

/* ---------- 5. 像素锚点 ---------- */
function checkAnyPixels(name) {
  var img = decoded[name];
  ok(img !== undefined, name + " 已解码供像素检查");
  if (!img) return;
  var w = img.width, h = img.height;
  var corners = [pixel(img, 0, 0), pixel(img, w - 1, 0), pixel(img, 0, h - 1), pixel(img, w - 1, h - 1)];
  ok(corners.every(function (c) { return c[3] === 0; }), name + " 四角 alpha=0");
  var topMid = pixel(img, Math.floor(w / 2), 0);
  ok(nearBlue(topMid, 4), name + " 顶边中点近 #2563eb ±4（实得 " + topMid.slice(0, 3).join(",") + "）");
  var white = 0;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var px = pixel(img, x, y);
    if (px[3] === 255 && px[0] >= 240 && px[1] >= 240 && px[2] >= 240) white++;
  }
  var ratio = white / (w * h);
  ok(ratio >= 0.02 && ratio <= 0.20, name + " 近白字形占比 2%–20%（实得 " + (ratio * 100).toFixed(2) + "%）");
}
checkAnyPixels("icon-192x192.png");
checkAnyPixels("icon-512x512.png");

(function checkMaskable() {
  var img = decoded["icon-maskable-512x512.png"];
  ok(img !== undefined, "icon-maskable-512x512.png 已解码供像素检查");
  if (!img) return;
  var w = img.width, h = img.height;
  var corners = [pixel(img, 0, 0), pixel(img, w - 1, 0), pixel(img, 0, h - 1), pixel(img, w - 1, h - 1)];
  ok(corners.every(function (c) { return c[3] === 255 && nearBlue(c, 4); }),
    "maskable 四角 alpha=255 且近 #2563eb ±4");
  var white = 0, maxDist = 0;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var px = pixel(img, x, y);
    if (px[3] === 255 && px[0] >= 240 && px[1] >= 240 && px[2] >= 240) white++;
    var d = Math.sqrt(Math.pow(px[0] - BLUE[0], 2) + Math.pow(px[1] - BLUE[1], 2) + Math.pow(px[2] - BLUE[2], 2));
    if (px[3] > 0 && d > 30) {
      var dd = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2);
      if (dd > maxDist) maxDist = dd;
    }
  }
  var ratio = white / (w * h);
  ok(ratio >= 0.02 && ratio <= 0.20, "maskable 近白字形占比 2%–20%（实得 " + (ratio * 100).toFixed(2) + "%）");
  ok(maxDist <= 0.40 * w, "maskable 非蓝像素距中心 ≤" + (0.40 * w).toFixed(1) + "px（实得 " + maxDist.toFixed(2) + "px）");
})();

/* ---------- 6. 反向守卫：Path 总数不变 ---------- */
var pathRe = /"\/tools\/[^"]+"/g, seen = {}, m, pathCount = 0;
while ((m = pathRe.exec(GO_SRC)) !== null) { if (!seen[m[0]]) { seen[m[0]] = true; pathCount++; } }
eq(pathCount, 328, "注册 Path 总数保持 328");

console.log("PASS " + pass + " / FAIL " + fail);
if (fail > 0) process.exit(1);
