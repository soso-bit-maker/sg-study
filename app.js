/* SG Study — 情報セキュリティマネジメント試験 学習アプリ */
"use strict";
var APP_VERSION = "1.8.1";
var EMB = window.SG_EMBED || null;          // スタンドアロン版ではデータが埋め込まれる
var PFX = EMB ? "sgo_" : "sg_";             // 保存領域の名前（オンライン版とスタンドアロン版で分ける）
var API = "https://api.github.com";
var RAW = "application/vnd.github.raw+json";

var $ = function (i) { return document.getElementById(i); };
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function shuf(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function now() { return Date.now(); }
function fmtTime(ms) { if (!ms) return "—"; var d = new Date(ms); return (d.getMonth() + 1) + "/" + d.getDate() + " " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"); }
var LS = {
  get: function (k, d) { try { var v = localStorage.getItem(PFX + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem(PFX + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
var toastT;
function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("on"); }, 2600); }

/* 消えない警告の帯。key ごとに1つ。btns = [[文字, 処理]…] */
var WARN = {};
function warn(key, msg, btns) { if (msg) WARN[key] = [msg, btns || []]; else if (WARN[key]) delete WARN[key]; else return; drawWarn(); }
function drawWarn() {
  var w = $("warn"); if (!w) { w = document.createElement("div"); w.id = "warn"; w.setAttribute("role", "alert"); $("top").parentNode.insertBefore(w, $("top").nextSibling); }
  w.innerHTML = "";
  Object.keys(WARN).forEach(function (k) {
    var d = document.createElement("div"), p = document.createElement("p"); d.className = "wb"; p.textContent = WARN[k][0]; d.appendChild(p);
    WARN[k][1].concat([["閉じる", function () { warn(k); }]]).forEach(function (b, i, all) { var x = document.createElement("button"); x.className = "btn" + (i === all.length - 1 ? " alt" : ""); x.textContent = b[0]; x.onclick = b[1]; d.appendChild(x); });
    w.appendChild(d);
  });
}

/* ---------- 教材データ ---------- */
var META, TERMS = [], AB = {}, BYID = {}, ABRE = null, CH = {}, EX = {}, QA = [], QB = [], YM = {}, TQ = {};
var IMPS = ["無印", "○", "◎"], IMPL = ["無印（余裕があれば）", "○ 重要", "◎ 最重要"], SRCS = ["テキスト", "徹底攻略", "テキスト・徹底攻略"];
function bookLong(b) {
  var B = META.books.map(function (x) { return x.short + "（『" + x.title + "』）"; });
  return b === 2 ? B.join("／") : B[b];
}
function applyContent(c) {
  META = c.meta; TERMS = c.terms; AB = c.abbr || {}; CH = META.chapters;
  BYID = {}; TERMS.forEach(function (t) { BYID[t.id] = t; });
  var keys = Object.keys(AB).sort(function (a, b) { return b.length - a.length; }).map(function (s) { return s.replace(/[.*+?^${}()|[\]\\\/&]/g, "\\$&"); });
  ABRE = keys.length ? new RegExp("(^|[^A-Za-z0-9])(" + keys.join("|") + ")(?![A-Za-z0-9])", "g") : null;
  EX = (c.explain && c.explain.items) || {};
  QA = (c.qa && c.qa.items) || [];
  QB = (c.qb && c.qb.items) || [];
  YM = {}; var ym = (c.yomi && c.yomi.items) || {}; Object.keys(ym).forEach(function (k) { YM[k] = ym[k].split("|").map(normQ); });
  buildLinks(); buildCloze(); buildTQ();
  initFilters();
}
function abbrs(text) {
  if (!ABRE) return [];
  var f = {}, m; ABRE.lastIndex = 0;
  while ((m = ABRE.exec(text))) { f[m[2]] = 1; ABRE.lastIndex = m.index + m[1].length + m[2].length; }
  return Object.keys(f);
}
function star(t) { return t.imp ? '<span class="imp">' + IMPS[t.imp] + '</span> ' : ''; }
function place(t) { return esc(CH[t.ch]) + " ＞ " + esc(META.sections[t.sec]); }

/* ---------- 接続設定 ---------- */
function guessOwner() { var h = location.hostname; return /\.github\.io$/.test(h) ? h.split(".")[0] : ""; }
var cfg = LS.get("cfg", null) || { owner: guessOwner(), repo: "sg-study-data", branch: "main", token: "" };
function saveCfg() { LS.set("cfg", cfg); }

function gh(path, o) {
  o = o || {};
  var h = { "Authorization": "Bearer " + cfg.token, "Accept": o.accept || "application/vnd.github+json" };
  if (o.headers) Object.keys(o.headers).forEach(function (k) { h[k] = o.headers[k]; });
  if (o.body) h["Content-Type"] = "application/json";
  return fetch(API + "/repos/" + encodeURIComponent(cfg.owner) + "/" + encodeURIComponent(cfg.repo) + (path ? "/" + path : ""),
    { method: o.method || "GET", headers: h, body: o.body, cache: "no-store" });
}
function httpErr(r, what) {
  var m = r.status === 401 ? "トークンが正しくないか、期限切れです" :
    r.status === 403 ? "アクセスが拒否されました（トークンの権限か利用回数の上限）" :
    r.status === 404 ? "リポジトリかファイルが見つかりません（名前・トークンの対象リポジトリを確認）" : "GitHubの応答エラー " + r.status;
  var e = new Error((what ? what + "：" : "") + m); e.status = r.status; return e;
}
function b64(s) {
  var b = new TextEncoder().encode(s), o = "";
  for (var i = 0; i < b.length; i += 0x8000) o += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(o);
}
function putFile(path, text, sha, msg) {
  var body = { message: msg, content: b64(text), branch: cfg.branch };
  if (sha) body.sha = sha;
  return gh("contents/" + path, { method: "PUT", body: JSON.stringify(body) });
}
async function fileSha(path) {   // 1MBを超えるファイルでも取れるように、フォルダの一覧から調べる
  var i = path.lastIndexOf("/"), r = await gh("contents/" + path.slice(0, i) + "?ref=" + encodeURIComponent(cfg.branch));
  if (r.status === 404) return null;
  if (!r.ok) throw httpErr(r);
  var f = (await r.json()).filter(function (x) { return x.name === path.slice(i + 1); })[0]; return f ? f.sha : null;
}
async function putFileSafe(path, text, sha, msg) {   // 学習記録には使わない（上書きになるため）
  var r = await putFile(path, text, sha, msg);
  if (r.status === 409 || r.status === 422) { r = await putFile(path, text, await fileSha(path), msg); }
  if (!r.ok) throw httpErr(r, "保存");
  return (await r.json()).content.sha;
}

/* 教材ファイル：端末内（Cache Storage）に保存し、オフラインでも使う */
var CFILES = ["meta", "terms", "abbr", "explain", "qa", "qb", "yomi"], OPTIONAL = { explain: '{"version":0,"items":{}}', qa: '{"version":0,"items":[]}', qb: '{"version":0,"items":[]}', yomi: '{"version":0,"items":{}}' };
function ckey(f) { return new Request(location.origin + "/__sg-content/" + f + ".json"); }
/* 教材の形の検査。直し間違えた教材を取り込んで、アプリが起動できなくなるのを防ぐ */
function checkContent(f, d) {
  var bad = function (m) { throw new Error("教材 " + f + ".json：" + m); }, S = function (x) { return typeof x === "string" && x; };
  if (!d || typeof d !== "object") bad("中身がありません");
  if (f === "meta") { if (!d.chapters || !Array.isArray(d.sections) || !Array.isArray(d.books)) bad("chapters・sections・books のどれかがありません"); }
  else if (f === "terms") {
    if (!Array.isArray(d) || !d.length) bad("用語の一覧がありません");
    var seen = {};
    d.forEach(function (t, i) { var w = (i + 1) + "番目（" + (t && (t.id || t.term) || "?") + "）"; if (!t) bad(w + "が空です"); ["id", "term", "key", "mean"].forEach(function (k) { if (!S(t[k])) bad(w + "に " + k + " がありません"); }); if (typeof t.ch !== "number" || typeof t.sec !== "number") bad(w + "の ch か sec が数字ではありません"); if (seen[t.id]) bad(w + "の id が重複しています"); seen[t.id] = 1; });
  } else if (f === "qa" || f === "qb") {
    if (!Array.isArray(d.items)) bad("items がありません");
    var ids = {};
    d.items.forEach(function (q, i) {
      var w = (i + 1) + "番目（" + (q && q.id || "?") + "）";
      if (!q || !S(q.id) || !S(q.q)) bad(w + "に id か q がありません");
      if (ids[q.id]) bad(w + "の id が重複しています"); ids[q.id] = 1;
      if (!Array.isArray(q.c) || q.c.length < 2 || !q.c.every(S)) bad(w + "の選択肢 c が正しくありません");
      if (!(q.a >= 0 && q.a < q.c.length)) bad(w + "の正解 a が選択肢の数に合いません");
      if (f === "qa" ? !Array.isArray(q.e) || q.e.length !== q.c.length || typeof q.sec !== "number" : !S(q.s) || !S(q.th) || !S(q.ti) || !Array.isArray(q.x)) bad(w + "の解説などの項目が足りません");
    });
  } else if (f === "explain") {
    if (!d.items || typeof d.items !== "object") bad("items がありません");
    Object.keys(d.items).forEach(function (k) { if (!d.items[k] || !S(d.items[k].short)) bad(k + " に short がありません"); });
  } else if (f === "yomi") { if (!d.items || !Object.keys(d.items).every(function (k) { return S(d.items[k]); })) bad("items が正しくありません"); }
}
async function loadCached() {
  if (!window.caches) return null;
  var c = await caches.open("sg-content"), out = {};
  for (var i = 0; i < CFILES.length; i++) {
    var r = await c.match(ckey(CFILES[i]));
    if (!r) { if (OPTIONAL[CFILES[i]]) { out[CFILES[i]] = JSON.parse(OPTIONAL[CFILES[i]]); continue; } return null; }
    out[CFILES[i]] = await r.json();
  }
  return out;
}
async function fetchContent() {
  var c = await caches.open("sg-content"), changed = false, errs = [];
  for (var i = 0; i < CFILES.length; i++) {
    var f = CFILES[i], old = await c.match(ckey(f)), et = old && old.headers.get("x-etag");
    var r = await gh("contents/content/" + f + ".json?ref=" + encodeURIComponent(cfg.branch), { accept: RAW, headers: et ? { "If-None-Match": et } : null });
    if (r.status === 304) continue;
    var txt;
    if (r.status === 404 && OPTIONAL[f]) { if (old) continue; txt = OPTIONAL[f]; }
    else { if (!r.ok) throw httpErr(r, "教材 " + f + ".json の取得"); txt = await r.text(); }
    try {
      var js; try { js = JSON.parse(txt); } catch (e) { throw new Error("教材 " + f + ".json：書き方に誤りがあります（" + e.message + "）"); }
      checkContent(f, js);
    } catch (e) { if (!old) throw e; errs.push(e.message); continue; }
    await c.put(ckey(f), new Response(txt, { headers: { "content-type": "application/json", "x-etag": r.headers.get("etag") || "" } }));
    changed = true;
  }
  warn("content", errs.length ? "教材に誤りがあるため、前の版の教材を使っています。" + errs.join("／") : "");
  return changed;
}

/* ---------- 学習記録 ----------
   端末ごとに1ファイル（progress/<端末ID>.json）。各端末は自分のファイルだけを書き換え、
   ほかの端末のファイルは読むだけ。表示する数字は全端末を合算する。
   terms[id] = {s:解答回数, m:間違い回数, mt:最後に間違えた時刻, x:復習リストから外した時刻,
                w:間違いの累計, lv:間隔反復の段階, due:次に出す時刻, lt:段階を更新した時刻}
   days["YYYY-MM-DD"] = [解答数, 正解数]   conf["正解ID>選んだID"] = 取り違えた回数
   set = {exam:"YYYY-MM-DD", goal:1日の目標問題数, t:変更時刻}
   fav[用語または問題のid] = [1=お気に入り/0=外した, 変更時刻]   memo[id] = [メモ本文, 変更時刻]（どちらも最後に変更した端末のものを使う）
   G = 復習リストを空にした時刻
   間隔反復の段階は、全端末のうち最後に更新した端末のものを使う */
var DEV = LS.get("dev", null);
if (!DEV) { DEV = { id: "d" + now().toString(36) + Math.random().toString(36).slice(2, 8), name: guessName() }; LS.set("dev", DEV); }
function guessName() { var u = navigator.userAgent; return (EMB ? "スタンドアロン " : "") + (/iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows PC" : "この端末"); }
var PBAD = (function () { try { var v = localStorage.getItem(PFX + "prog"); if (v == null) return false; JSON.parse(v).terms.x; return false; } catch (e) { try { localStorage.setItem(PFX + "prog_bad", localStorage.getItem(PFX + "prog")); } catch (e2) { } return true; } })();
var P = (!PBAD && LS.get("prog", null)) || { fmt: "sg-progress", v: 1, dev: DEV.id, name: DEV.name, u: 0, G: 0, legacy: [], terms: {} };
var OTH = LS.get("oth", {});                 // 他端末: {端末ID: {sha, data}}
var SY = LS.get("sync", { mySha: null, dirty: false, last: 0 });
if (!P.u) SY.mySha = null;                  // 端末内の記録がない・壊れている：GitHubにある自分の記録を必ず読み直す
/* 記録の形を整える（数字以外が混ざっても壊れない・画面に埋め込まれないようにする。時計が進んだ端末の未来の時刻は現在に直す） */
function cleanP(d) {
  var N = function (v) { v = Number(v); return isFinite(v) && v > 0 ? v : 0; }, lim = now() + 6e5, T = function (v) { v = N(v); return v > lim ? now() : v; };
  var D = function (v) { return Math.min(N(v), now() + 130 * DAY); }, each = function (o, re, f) { var r = {}; Object.keys(o && typeof o === "object" ? o : {}).forEach(function (k) { if (re.test(k)) { var v = f(o[k]); if (v) r[k] = v; } }); return r; };
  var ID = /^[\w-]+$/, srs = function (r, F) { if (!r || typeof r !== "object") return null; var o = {}; Object.keys(F).forEach(function (k) { if (r[k] != null) o[k] = F[k](r[k]); }); return o; };
  var pair = function (a) { return Array.isArray(a) ? [N(a[0]), N(a[1])] : null; };
  var o = { fmt: "sg-progress", v: 1, dev: String(d.dev || "").replace(/[^a-z0-9]/g, ""), name: String(d.name || "").slice(0, 60), u: N(d.u), G: T(d.G), legacy: (Array.isArray(d.legacy) ? d.legacy : []).map(Number).filter(isFinite) };
  o.terms = each(d.terms, ID, function (r) { return srs(r, { s: N, m: N, mt: T, x: T, w: N, lv: function (v) { return Math.min(7, Math.floor(N(v))); }, due: D, lt: T }); });
  o.days = each(d.days, /^\d{4}-\d\d-\d\d$/, pair); o.conf = each(d.conf, /^[\w-]+>[\w-]+$/, N);
  if (d.set) o.set = { exam: /^\d{4}-\d\d-\d\d$/.test(d.set.exam) ? d.set.exam : "", goal: N(d.set.goal) || 30, t: T(d.set.t) };
  o.fav = each(d.fav, ID, function (a) { return Array.isArray(a) ? [a[0] ? 1 : 0, T(a[1])] : null; });
  o.memo = each(d.memo, ID, function (a) { return Array.isArray(a) ? [String(a[0]), T(a[1])] : null; });
  o.qa = each(d.qa, ID, function (r) { return srs(r, { s: N, w: N, ok: function (v) { return v ? 1 : 0; }, lt: T, lv: function (v) { return Math.min(7, Math.floor(N(v))); }, due: D }); });
  o.mock = (Array.isArray(d.mock) ? d.mock : []).filter(function (m) { return m && m.t; }).map(function (m) { var r = {}; ["t", "a", "an", "b", "bn", "min", "lm", "un", "to", "old"].forEach(function (k) { if (m[k] != null) r[k] = N(m[k]); }); r.ch = each(m.ch, /^\d+$/, pair); r.th = each(m.th, /./, pair); return r; });
  return o;
}
/* 同じ端末の記録の2つの控えを合わせる（回数は大きいほう、状態は新しいほう）。どちらの記録も減らさない */
function mergeP(a, b) {
  var o = cleanP(a), c = cleanP(b), mx = function (x, y) { return Math.max(x || 0, y || 0); };
  var keys = function (x, y, f) { Object.keys(y).forEach(function (k) { x[k] = x[k] == null ? y[k] : f(x[k], y[k]); }); };
  var newer = function (x, y) { return y[1] > x[1] ? y : x; }, pmax = function (x, y) { return [mx(x[0], y[0]), mx(x[1], y[1])]; };
  if (c.u > o.u) o.name = c.name;
  o.u = mx(o.u, c.u); o.G = mx(o.G, c.G); c.legacy.forEach(function (h) { if (o.legacy.indexOf(h) < 0) o.legacy.push(h); });
  keys(o.terms, c.terms, function (x, y) {
    var r = {}, nx = (y.lt || 0) > (x.lt || 0) ? y : x, my = mx(y.mt, y.x), mm = mx(x.mt, x.x);
    ["s", "w", "x"].forEach(function (k) { if (x[k] != null || y[k] != null) r[k] = mx(x[k], y[k]); });
    var q = my > mm || (my === mm && (y.m || 0) > (x.m || 0)) ? y : x; if (q.m != null) r.m = q.m; if (q.mt) r.mt = q.mt;
    ["lv", "due", "lt"].forEach(function (k) { if (nx[k] != null) r[k] = nx[k]; }); return r;
  });
  keys(o.days, c.days, pmax); keys(o.conf, c.conf, mx); keys(o.fav, c.fav, newer); keys(o.memo, c.memo, newer);
  keys(o.qa, c.qa, function (x, y) { var n = (y.lt || 0) > (x.lt || 0) ? y : x, r = {}; Object.keys(n).forEach(function (k) { r[k] = n[k]; }); r.s = mx(x.s, y.s); r.w = mx(x.w, y.w); return r; });
  if (c.set && (!o.set || c.set.t > o.set.t)) o.set = c.set;
  c.mock.forEach(function (m) { if (!o.mock.some(function (n) { return n.t === m.t; })) o.mock.push(m); });
  return o;
}
var MS = {}, MM = {};                        // 合算した解答回数・間違い回数
var QS = {}, QL = {}, QW = {}, QR = {};      // QR：科目A・Bの復習 {lv, due}
var SR = {}, WW = {}, DAYS = {}, CONF = {}, SET = { exam: "", goal: 30 }, FAV = {}, QFAV = {}, MEMO = {}, MOCKS = [];
function devs() { var a = [P]; Object.keys(OTH).forEach(function (k) { a.push(OTH[k].data); }); return a; }
function clearTime(id, ds) { var x = 0; ds.forEach(function (d) { var r = d.terms[id]; if ((d.G || 0) > x) x = d.G; if (r && r.x > x) x = r.x; }); return x; }
function recompute() {
  var ds = devs(), st = null, fv = {}, mm = {}; MS = {}; MM = {}; SR = {}; WW = {}; DAYS = {}; CONF = {}; FAV = {}; QFAV = {}; MEMO = {};
  ds.forEach(function (d) { if (d.set && (!st || (d.set.t || 0) > (st.t || 0))) st = d.set; });
  SET = { exam: (st && st.exam) || "", goal: (st && +st.goal) || 30 };
  TERMS.forEach(function (t) {
    var id = t.id, s = 0, m = 0, w = 0, b = null, x = clearTime(id, ds);
    ds.forEach(function (d) {
      var r = d.terms[id]; if (!r) return;
      s += r.s || 0; w += r.w != null ? r.w : (r.m || 0);
      if (r.m && r.mt > x) m += r.m;
      if (r.lt && (!b || r.lt > b.lt)) b = r;
    });
    if (s) MS[id] = s; if (m) MM[id] = m; if (w) WW[id] = w;
    if (b) SR[id] = { lv: b.lv || 0, due: capDue(id, b.due || 0, b.lt) };
    else if (m) SR[id] = { lv: 0, due: 0 };              // 前の版で間違えた用語：すぐ復習
    else if (s) SR[id] = { lv: 1, due: 0, old: 1 };      // 前の版で正解だけの用語：一度確認
  });
  QS = {}; QL = {}; QW = {}; QR = {}; var qlt = {};
  ds.forEach(function (d) {
    var qa = d.qa || {};
    Object.keys(qa).forEach(function (k) { var r = qa[k]; QS[k] = (QS[k] || 0) + (r.s || 0); QW[k] = (QW[k] || 0) + (r.w || 0); if (r.lt && !(qlt[k] >= r.lt)) { qlt[k] = r.lt; QL[k] = !!r.ok; if (r.lv != null) { if (r.lv < 3) QR[k] = { lv: r.lv, due: capDue(k, r.due || 0, r.lt) }; else delete QR[k]; } else if (!r.ok) QR[k] = { lv: 0, due: 0 }; else delete QR[k]; } });
  });
  ds.forEach(function (d) {
    var dy = d.days || {}, cf = d.conf || {};
    Object.keys(dy).forEach(function (k) { var a = DAYS[k] || (DAYS[k] = [0, 0]); a[0] += dy[k][0] || 0; a[1] += dy[k][1] || 0; });
    Object.keys(cf).forEach(function (k) { CONF[k] = (CONF[k] || 0) + cf[k]; });
    [[d.fav, fv], [d.memo, mm]].forEach(function (x) { var src = x[0] || {}; Object.keys(src).forEach(function (k) { if (!x[1][k] || src[k][1] > x[1][k][1]) x[1][k] = src[k]; }); });
  });
  Object.keys(fv).forEach(function (k) { if (!fv[k][0]) return; if (BYID[k]) FAV[k] = 1; else if (qById(k)) QFAV[k] = 1; });
  Object.keys(mm).forEach(function (k) { if (mm[k][0] && BYID[k]) MEMO[k] = mm[k][0]; });
  MOCKS = []; ds.forEach(function (d) { MOCKS = MOCKS.concat(d.mock || []); }); MOCKS.sort(function (a, b) { return b.t - a.t; });
}

/* ---------- 間隔反復 ----------
   正解するたびに 3日後→7日後→14日後→30日後→60日後→120日後 と間隔を広げる。
   間違えたら段階0に戻し、すぐ（その回の最後に）もう一度出す。段階0から正解したら翌日。 */
var DAY = 864e5, IV = [0, 1, 3, 7, 14, 30, 60, 120];
function sod(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
function dkey(t) { var d = new Date(t || now()); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
/* 復習日が試験日より後になるときは、試験の1〜14日前に散らして前倒しする */
function capDue(id, due, lt) {
  if (!SET.exam) return due; var ex = new Date(SET.exam + "T00:00:00").getTime(); if (!(ex > now()) || due < ex) return due;
  var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 14;
  var t = ex - (1 + h) * DAY; return t > sod(lt || 0) + DAY ? t : due;
}
function isDue(id) { var r = SR[id]; return !!r && (r.due || 0) <= now(); }
function srsSet(id, lv, due) { var r = mine(id); r.lv = lv; r.due = due; r.lt = now(); }
function srsAns(id, ok, weak) {   // weak：○×など、まぐれで当たりやすい形式。初めての正解でも翌日にもう一度出す
  var c = SR[id], t = now();
  if (!ok) { srsSet(id, 0, t); return; }
  if (c && !c.old && c.due > t) return;               // 期日より前に正解しても間隔は変えない
  var lv = !c || c.old ? (weak ? 1 : 2) : c.lv === 0 ? 1 : Math.min(c.lv + 1, IV.length - 1);
  srsSet(id, lv, sod(t) + IV[lv] * DAY);
}
function dueText(id) {
  var r = SR[id]; if (!r) return "まだ解いていません";
  if ((r.due || 0) <= now()) return "今日（復習の対象）";
  var n = Math.round((sod(r.due) - sod(now())) / DAY), d = new Date(r.due);
  return n + "日後（" + (d.getMonth() + 1) + "/" + d.getDate() + "）";
}
function dueSort(a, b) { var x = SR[a.id], y = SR[b.id]; return (x.lv ? 1 : 0) - (y.lv ? 1 : 0) || b.imp - a.imp || (x.due || 0) - (y.due || 0); }
/* 新しい用語の順番：重要度（◎→○→無印）を先に、同じ重要度の中では模擬試験の章の配分に近くなるように選ぶ */
function newSort(a) {
  var c = {}, k = {}; a.forEach(function (t) { var g = t.imp + "/" + t.ch; c[g] = (c[g] || 0) + 1; });
  a.forEach(function (t) { k[t.id] = Math.pow(Math.random(), c[t.imp + "/" + t.ch] / (MKA[t.ch] || 1)); });
  return a.slice().sort(function (x, y) { return y.imp - x.imp || k[y.id] - k[x.id]; });
}
/* 今日の学習：復習を約6割、新しい用語を約4割。どちらかが足りなければ、もう一方で埋める。
   復習が目標の2日分を超えてたまったら復習を8割に、4日分を超えたら復習だけにする */
function daily(n) {
  var due = shuf(TERMS.filter(function (t) { return isDue(t.id); })).sort(dueSort), nw = newSort(TERMS.filter(function (t) { return !SR[t.id]; }));
  var a = Math.min(due.length, Math.ceil(n * (due.length > SET.goal * 4 ? 1 : due.length > SET.goal * 2 ? 0.8 : 0.6))), b = Math.min(nw.length, n - a); a = Math.min(due.length, n - b);
  return { r: due.slice(0, a), n: nw.slice(0, b), due: due.length };
}
function dueQ() { return QA.concat(QB).filter(function (q) { return QR[q.id] && QR[q.id].due <= now(); }); }
/* 試験日までに n 語を覚えるのに必要な、1日あたりの問題数の目安（復習と間違い直しを含む） */
function pace(list, L) {
  var cnt = function (x) { return [3, 10, 24, 54, 114].filter(function (g) { return g <= x; }).length; }, avg = 0, i;
  for (i = 0; i < L; i++) avg += cnt(i) / L;
  var nw = list.filter(function (t) { return !SR[t.id]; }).length;
  return Math.ceil((nw * (1.4 + 1.2 * avg) + (list.length - nw) * 1.2 * cnt(L)) / L);
}
/* 習熟度（0〜1）：未解答0、段階が上がるほど高い */
var MLV = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1, 1];
function mastery(id) { var r = SR[id]; return !r ? 0 : r.old ? 0.3 : MLV[r.lv] || 0; }
function mine(id) { return P.terms[id] || (P.terms[id] = {}); }
function addMiss(id) {
  var r = mine(id), t = now();
  if (!(r.mt > clearTime(id, devs()))) r.m = 0;
  r.m = (r.m || 0) + 1; r.mt = t;
}
function rec(id, ok, pick, weak) {
  var r = mine(id); r.s = (r.s || 0) + 1;
  if (!ok) { if (r.w == null) r.w = r.m || 0; r.w++; addMiss(id); }
  srsAns(id, ok, weak);
  var dy = P.days || (P.days = {}), a = dy[dkey()] || (dy[dkey()] = [0, 0]); a[0]++; if (ok) a[1]++;
  if (pick) { var cf = P.conf || (P.conf = {}), k = id + ">" + pick; cf[k] = (cf[k] || 0) + 1; }
  touch();
}
function setFav(id, on) { (P.fav || (P.fav = {}))[id] = [on ? 1 : 0, now()]; touch(); }
function setMemo(id, text) { text = String(text).trim(); if ((MEMO[id] || "") === text) return false; (P.memo || (P.memo = {}))[id] = [text, now()]; touch(); return true; }
function isFav(id) { return !!(FAV[id] || QFAV[id]); }
function favBtn(id) { var on = isFav(id); return '<button class="btn alt fav' + (on ? ' on' : '') + '" data-fav="' + id + '" aria-pressed="' + on + '">' + (on ? '★ お気に入り' : '☆ お気に入りに入れる') + '</button>'; }
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-fav]"); if (!b) return;
  var id = b.dataset.fav, on = !isFav(id); setFav(id, on);
  document.querySelectorAll('[data-fav="' + id + '"]').forEach(function (x) { x.outerHTML = favBtn(id); });
  toast(on ? "お気に入りに入れました" : "お気に入りから外しました");
});
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-rvt]"); if (!b) return;
  b.dataset.rvt.split(",").forEach(function (id) { srsSet(id, 0, now()); }); touch(); b.disabled = true; b.textContent = "今日の復習に入れました";
});
function clearMiss(id) { var r = mine(id); r.x = now(); r.m = 0; srsSet(id, 5, sod(now()) + IV[5] * DAY); touch(); }
function clearAllMiss() { P.G = now(); Object.keys(P.terms).forEach(function (k) { P.terms[k].m = 0; }); touch(); }
var PU = P.u;   // この画面が最後に読み書きした記録の時刻。違っていたら、別のタブが書き込んでいる
function reloadP(v) {   // v：別のタブが書いた内容（storageイベントで届いたもの）。ほぼ同時に書いて上書きし合っても、両方を残すために使う
  var s = v || LS.get("prog", null); if (!s || !s.terms || s.u === PU) return false;
  P = mergeP(P, s); PU = s.u;
  var y = LS.get("sync", null), d = SY.dirty || JSON.stringify(P) !== JSON.stringify(cleanP(s));
  if (y && y.last > SY.last) { d = d || y.dirty; SY = y; }
  SY.dirty = d; return true;
}
function persist() {
  reloadP();
  var ok = LS.set("prog", P); if (ok) PU = P.u; ok = LS.set("sync", SY) && ok;
  warn("save", ok ? "" : "この端末に記録を保存できませんでした（保存領域がいっぱいの可能性があります）。アプリを閉じる前に、記録を書き出してください。", [["記録を書き出す", function () { download("SG-Study-progress-" + stamp() + ".json", JSON.stringify(bundle())); }]]);
}
function otherTab(v) { if (!reloadP(v)) return; if (v && SY.dirty) scheduleSync(); recompute(); showSync(); redrawHome(); }
window.addEventListener("storage", function (e) { if (e.key !== PFX + "prog") return; var v = null; try { v = JSON.parse(e.newValue); } catch (x) { } otherTab(v); });
window.addEventListener("pageshow", function () { if (META) otherTab(); });
/* ホームの描き直し。入力中や設定欄を開いている間はしない */
function redrawHome() {
  if (view !== "home") return; var a = document.activeElement;
  if (($("goalf") && !$("goalf").hidden) || (a && $("box").contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) return;
  home();
}
function touch() { P.u = now(); P.name = DEV.name; SY.dirty = true; persist(); recompute(); scheduleSync(); }

/* ---------- 同期 ---------- */
var syncing = false, syncT = null, syncErr = null;
function canSync() { return !EMB && cfg.token && cfg.owner && navigator.onLine !== false; }
function myPath() { return "progress/" + DEV.id + ".json"; }
function showSync() {
  var s = $("sync"); if (!s) return;
  var cls = "sync", txt;
  if (EMB) txt = "スタンドアロン版（同期なし）";
  else if (!cfg.token) txt = "未接続";
  else if (syncing) txt = "同期中…";
  else if (navigator.onLine === false) { txt = "オフライン" + (SY.dirty ? "・未送信あり" : ""); cls += " warn"; }
  else if (syncErr) { txt = "同期エラー"; cls += " err"; }
  else if (SY.dirty) { txt = "未送信あり"; cls += " warn"; }
  else { txt = "同期済 " + fmtTime(SY.last); cls += " ok"; }
  s.className = cls; s.textContent = txt;
}
/* 解答が止まって20秒後、かつ前回の送信から2分以上あけて送る（画面を離れるときはすぐ送る） */
var lastPush = 0;
function scheduleSync() { showSync(); if (EMB) return; clearTimeout(syncT); syncT = setTimeout(sync, Math.max(20000, lastPush + 120000 - now())); }
function syncWarn() {
  var s = syncErr && syncErr.status;
  warn("sync", s === 401 || s === 403 || s === 404 ? "GitHubと同期できていません。" + syncErr.message + "。記録はこの端末に残っています。" : "", [["トークンを入れ直す", function () { setup(); scrollTo(0, 0); }]]);
}
function expWarn() {
  var d = cfg.exp ? Math.ceil((new Date(cfg.exp + "T00:00:00").getTime() - now()) / DAY) : null;
  warn("exp", !EMB && d != null && d >= 0 && d <= 14 && !syncErr ? "トークンの期限があと" + d + "日で切れます。GitHubで新しいトークンを作って、入れ直してください。" : "", [["入れ直す", function () { setup(); scrollTo(0, 0); }]]);
}
async function pull() {
  var r = await gh("contents/progress?ref=" + encodeURIComponent(cfg.branch)), list = [];
  if (r.status !== 404) { if (!r.ok) throw httpErr(r, "記録の取得"); list = await r.json(); }
  var found = {}, ownFound = false;
  for (var i = 0; i < list.length; i++) {
    var f = list[i]; if (!/^[a-z0-9]+\.json$/.test(f.name)) continue;
    var id = f.name.slice(0, -5);
    if (id === DEV.id) { ownFound = true; if (SY.mySha !== f.sha) await pullOwn(f.sha); continue; }
    found[id] = 1;
    if (OTH[id] && OTH[id].sha === f.sha) continue;
    var rr = await gh("contents/" + f.path + "?ref=" + encodeURIComponent(cfg.branch), { accept: RAW });
    if (!rr.ok) continue;
    try { var d = JSON.parse(await rr.text()); if (d.fmt === "sg-progress" && d.terms) { d.dev = id; OTH[id] = { sha: f.sha, data: cleanP(d) }; } } catch (e) { }
  }
  Object.keys(OTH).forEach(function (k) { if (!found[k]) delete OTH[k]; });
  if (!ownFound) { SY.mySha = null; if (P.u) SY.dirty = true; }
  LS.set("oth", OTH);
}
/* GitHub上の自分の記録が、この端末の知らないうちに変わっていたとき：中身を読んで合わせる（消さない） */
async function pullOwn(sha) {
  var r = await gh("contents/" + myPath() + "?ref=" + encodeURIComponent(cfg.branch), { accept: RAW }); if (!r.ok) throw httpErr(r, "記録の取得");
  var d = null; try { d = JSON.parse(await r.text()); } catch (e) { }
  if (d && d.terms) { P = mergeP(P, d); if (JSON.stringify(P) !== JSON.stringify(cleanP(d))) SY.dirty = true; }
  SY.mySha = sha; persist();
}
async function push() {
  if (!SY.dirty) return;
  for (var i = 0; i < 3; i++) {
    var u = P.u, o = P, r = await putFile(myPath(), JSON.stringify(P), SY.mySha, "記録: " + DEV.name);
    if (r.status === 409 || r.status === 422) { var s = await fileSha(myPath()); if (s) await pullOwn(s); else SY.mySha = null; SY.dirty = true; continue; }
    if (!r.ok) throw httpErr(r, "記録の保存");
    SY.mySha = (await r.json()).content.sha; lastPush = now(); if (P === o && P.u === u) SY.dirty = false; return;   // 送信中に別のタブの記録が加わったときは、次の同期で送る
  }
  throw new Error("記録の保存が重なりました。少し待ってから、もう一度同期してください");
}
async function sync() {
  clearTimeout(syncT);
  if (!canSync()) { showSync(); return; }
  if (syncing) { scheduleSync(); return; }
  syncing = true; showSync();
  try { await pull(); await push(); SY.last = now(); syncErr = null; }
  catch (e) { syncErr = e; }
  finally { syncing = false; persist(); recompute(); showSync(); syncWarn(); expWarn(); }
  redrawHome();
  if (view === "settings" && $("syncmsg")) $("syncmsg").textContent = syncErr ? syncErr.message : "同期しました（" + fmtTime(SY.last) + "）";
}
var today = dkey();
function dayTurn() { if (dkey() !== today) { today = dkey(); if (META) { recompute(); redrawHome(); } } }
document.addEventListener("visibilitychange", function () { if (document.hidden) { if (SY.dirty) sync(); return; } if (META) otherTab(); dayTurn(); if (now() - SY.last > 60000) sync(); });
setInterval(dayTurn, 60000);
$("sync").onclick = function () { if (EMB) return; toast(syncErr ? syncErr.message : SY.dirty ? "まだGitHubに送っていない記録があります。いま送ります" : "最後の同期：" + fmtTime(SY.last)); sync(); };
window.addEventListener("online", function () { sync(); });
window.addEventListener("offline", showSync);
setInterval(function () { if (!document.hidden) sync(); }, 300000);

/* ---------- 記録のバックアップ・読み込み ---------- */
function bundle() { return { fmt: "sg-progress-bundle", v: 1, exported: now(), devices: devs() }; }
async function importProgress(text) {
  var d = JSON.parse(text), list = d.fmt === "sg-progress-bundle" ? d.devices : d.fmt === "sg-progress" ? [d] : null;
  if (!list) throw new Error("SG Studyの記録ファイルではありません");
  var n = 0;
  if (!EMB && cfg.token) await pull();   // GitHub上の最新の記録と比べる（古いバックアップで上書きしないため）
  for (var i = 0; i < list.length; i++) {
    var x = list[i];
    if (!x || x.fmt !== "sg-progress" || !x.terms || !/^[a-z0-9]+$/.test(x.dev)) continue;
    x = cleanP(x);
    if (x.dev === DEV.id) { var b = JSON.stringify(cleanP(P)), m = mergeP(P, x); if (JSON.stringify(m) !== b) { P = m; touch(); n++; } continue; }
    var had = OTH[x.dev]; if (had && (had.data.u || 0) >= x.u) continue;
    if (had) x = mergeP(had.data, x);
    var sha = null;
    if (!EMB && cfg.token) {
      var r = await putFile("progress/" + x.dev + ".json", JSON.stringify(x), had ? had.sha : null, "記録の読み込み: " + (x.name || x.dev));
      if (!r.ok) throw httpErr(r, "記録の保存"); sha = (await r.json()).content.sha;
    }
    OTH[x.dev] = { sha: sha, data: x }; n++;
  }
  LS.set("oth", OTH); recompute();
  return n;
}
function download(name, text, type) {
  var a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: type || "application/json" }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}
function stamp() { var d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0"); }

/* 旧版HTMLの引き継ぎコード（SGG1:…:END）。行番号は旧データの順＝固定IDの順 */
function importLegacy(text) {
  var code = String(text).replace(/\s/g, ""), r = /^SGG1:([0-9a-z.,]*):END$/.exec(code);
  if (!r) return "コードを読み取れませんでした。「SGG1:」から最後の「:END」まで全部貼り付けてください。";
  var h = 0; for (var i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) | 0;
  P.legacy = P.legacy || [];
  if (devs().some(function (d) { return (d.legacy || []).indexOf(h) >= 0; })) return "このコードはすでに読み込み済みです。";
  var rows = r[1] ? r[1].split(",").map(function (x) { return x.split(".").map(function (n) { return parseInt(n, 36); }); }) : [];
  if (!rows.every(function (x) { return x.length === 3 && TERMS[x[0]] && x[1] >= 0 && x[2] >= 0; })) return "コードの中身が正しくありません。";
  rows.forEach(function (x) {
    var id = TERMS[x[0]].id, rr = mine(id);
    rr.s = (rr.s || 0) + x[1];
    if (x[2]) { addMiss(id); rr.m += x[2] - 1; }
  });
  P.legacy.push(h); touch();
  return "読み込みました（" + rows.length + "語分の記録）。";
}

/* ---------- スタンドアロン版（1ファイルのHTML）を作る ---------- */
function assemble(html, css, js, emb) {
  var data = JSON.stringify(emb).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return html
    .replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n?/g, "").replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, "")
    .replace('<link rel="stylesheet" href="style.css">', function () { return "<style>\n" + css + "\n</style>"; })
    .replace('<script src="app.js"></' + 'script>', function () { return "<script>window.SG_EMBED=" + data + ";</" + "script>\n<script>\n" + js + "\n</" + "script>"; });
}
async function buildOffline() {
  async function get(p) { var r = await fetch(p, { cache: "no-cache" }); if (!r.ok) throw new Error(p + " を読み込めません"); return r.text(); }
  var c = EMB ? EMB.content : await loadCached();
  if (!c) throw new Error("教材データがまだ端末にありません");
  return assemble(await get("index.html"), await get("style.css"), await get("app.js"), { built: now(), version: APP_VERSION, content: c, progress: bundle() });
}

/* ---------- 出題条件 ---------- */
var QF = LS.get("qfmt", "def"), QFN = { def: "説明→用語", rev: "用語→説明", cloze: "穴埋め", tf: "○×", mix: "ミックス" };
var view = "home", tab = "n", F, size = LS.get("qsize", "5"), list, idx, right, wrong, mode, done;
function initFilters() {
  F = LS.get("filters", null) || { n: { ch: {}, imp: { 2: true, 1: true, 0: true }, unseen: false }, r: { ch: {}, imp: { 2: true, 1: true, 0: true }, min: 1 }, v: { ch: {}, imp: { 2: true, 1: true, 0: true }, range: "all", min: 1 } };
  if (!F.f) F.f = { ch: {}, imp: { 2: true, 1: true, 0: true } };
  Object.keys(CH).forEach(function (k) { ["n", "r", "f", "v"].forEach(function (t) { if (!(k in F[t].ch)) F[t].ch[k] = true; }); });
}
function saveF() { LS.set("filters", F); }
function pool(t) {
  var f = F[t];
  return TERMS.filter(function (q) {
    if (!f.ch[q.ch] || !f.imp[q.imp]) return false;
    if (t === "n") return (!f.unseen || !MS[q.id]) && (QF !== "cloze" || !!CLZ[q.id]);
    if (t === "v") return f.range === "all" || (f.range === "unseen" ? !MS[q.id] : f.range === "fav" ? FAV[q.id] : isDue(q.id));
    if (t !== "v" && QF === "cloze" && !CLZ[q.id]) return false;
    if (t === "f") return !!FAV[q.id];
    return isDue(q.id);
  });
}

/* ---------- メニュー ---------- */
function home() {
  if (VP) { stopSpeech(); VP = null; }
  view = "home";
  $("no").textContent = "ホーム（全" + TERMS.length + "語）"; $("sc").textContent = "";
  var f = F[tab], nd = TERMS.filter(function (q) { return isDue(q.id); }).length;
  var h = dash(nd);
  h += '<details id="cond"' + (LS.get("cond", false) ? " open" : "") + '><summary>条件を選んで解く・音声で聞く</summary><div class="tabs"><button class="tab' + (tab === "n" ? " on" : "") + '" data-t="n">通常モード</button><button class="tab' + (tab === "r" ? " on" : "") + '" data-t="r">復習（' + nd + '）</button><button class="tab' + (tab === "f" ? " on" : "") + '" data-t="f">お気に入り（' + Object.keys(FAV).length + '）</button><button class="tab' + (tab === "v" ? " on" : "") + '" data-t="v">音声</button></div>';
  h += '<h2>章</h2>';
  Object.keys(CH).forEach(function (k) {
    var a = TERMS.filter(function (q) { return String(q.ch) === k; }), s = a.filter(function (q) { return MS[q.id]; }).length, m = a.filter(function (q) { return isDue(q.id); }).length;
    h += '<label class="row"><input type="checkbox" data-k="' + esc(k) + '"' + (f.ch[k] ? " checked" : "") + '>' + esc(CH[k]) + ' <span>' + a.length + '語・解答済 ' + s + (m ? '・今日の復習 ' + m : '') + '</span></label>';
  });
  h += '<button class="btn alt" id="all">章をすべて選ぶ／外す</button>';
  h += '<h2>重要度</h2><div class="chips">';
  [2, 1, 0].forEach(function (v) { h += '<label><input type="checkbox" data-i="' + v + '"' + (f.imp[v] ? " checked" : "") + '>' + IMPL[v] + ' <span class="src">' + TERMS.filter(function (q) { return q.imp === v; }).length + '語</span></label>'; });
  h += '</div>';
  if (tab === "v") {
    h += '<h2>聞く範囲</h2><p class="row"><select id="range"><option value="all">すべて</option><option value="unseen">まだ解答していない用語</option><option value="miss">今日の復習（間隔反復）</option><option value="fav">お気に入り</option></select></p>';
    h += '<h2>音声の種類</h2><label class="row"><input type="radio" name="kind" value="recall"' + (V.kind === "recall" ? " checked" : "") + '>思い出し型：概要 → 考える間 → 答え（用語）</label><label class="row"><input type="radio" name="kind" value="flow"' + (V.kind === "flow" ? " checked" : "") + '>聞き流し：用語 → 概要</label>';
    h += '<h2>読み上げの設定</h2><p class="row">速さ <select id="rate"><option value="0.8">ゆっくり</option><option value="1">ふつう</option><option value="1.2">やや速い</option><option value="1.5">速い</option></select>　考える間 <select id="gap"><option value="3">3秒</option><option value="4">4秒</option><option value="6">6秒</option><option value="8">8秒</option></select></p>';
    h += '<p class="row">繰り返し <select id="rep"><option value="1">1回</option><option value="2">2回</option></select>　順番 <select id="order"><option value="rand">ランダム</option><option value="seq">章・節の順</option></select>　件数 <select id="num"><option value="10">10語</option><option value="20">20語</option><option value="50">50語</option><option value="0">全部</option></select></p>';
    h += '<p class="row">声 <select id="voice"><option value="">端末の標準</option></select></p>';
    h += '<p class="count" id="cnt"></p><button class="btn" id="go">再生する</button>';
    h += '<p class="note">端末のブラウザの読み上げ機能を使います。声の質は端末によって違います。画面を消したりほかのアプリに切り替えたりすると、止まることがあります。思い出し型で「思い出せなかった」を押した用語は、すぐ復習の対象になります。</p>';
  } else if (tab === "n") h += '<h2>出題する問題</h2><label class="row"><input type="checkbox" id="unseen"' + (f.unseen ? " checked" : "") + '>まだ解答していない問題だけ出す</label>';
  if (tab !== "v") {
    h += '<h2>出題形式</h2><div class="chips fmts">' + Object.keys(QFN).map(function (k) { return '<label><input type="radio" name="qf" value="' + k + '"' + (QF === k ? ' checked' : '') + '>' + QFN[k] + '</label>'; }).join("") + '</div>';
    h += '<p class="note" id="qfnote"></p>';
    h += '<p class="row">1回の問題数 <select id="size"><option value="5">5問</option><option value="10">10問</option><option value="20">20問</option></select></p>';
    h += '<p class="count" id="cnt"></p><button class="btn" id="go">始める</button>';
    h += '<p class="note">' + (tab === "n" ? '「まだ解答していない問題だけ」を外したときも、解いた回数が少ない用語から優先して出題します。新しい用語は、◎→○→無印の順に出ます。復習も混ぜるには、ホームの「今日の問題」を使います。' : tab === "f" ? 'お気に入りに入れた用語を出します（復習の日が来たもの、解いた回数が少ないものを優先）。お気に入りは、解答後の画面か用語辞典の「☆」で入れられます。' : '復習の日が来た用語を出します（間隔反復）。正解すると次は3日後、7日後、14日後…と間隔が広がります。間違えた用語は、その回の最後にもう一度出し、翌日以降も早めに戻ってきます。') + '</p>';
  }
  h += '</details><p class="note">' + (EMB ? '記録はこのブラウザに保存されます。オンライン版と合わせるには「設定」の書き出し・読み込みを使います。' : '記録は自動でGitHubに保存され、ほかの端末と同期します。') + '</p>';
  $("box").innerHTML = h;
  dashWire(); $("cond").ontoggle = function () { LS.set("cond", this.open); };
  $("box").querySelectorAll(".tab").forEach(function (b) { b.onclick = function () { tab = b.dataset.t; home(); }; });
  var cbs = $("box").querySelectorAll("input[data-k]");
  cbs.forEach(function (c) { c.onchange = function () { f.ch[c.dataset.k] = c.checked; saveF(); cnt(); }; });
  $("box").querySelectorAll("input[data-i]").forEach(function (c) { c.onchange = function () { f.imp[c.dataset.i] = c.checked; saveF(); cnt(); }; });
  $("all").onclick = function () { var on = ![].every.call(cbs, function (c) { return c.checked; }); cbs.forEach(function (c) { c.checked = on; f.ch[c.dataset.k] = on; }); saveF(); cnt(); };
  if ($("unseen")) $("unseen").onchange = function () { f.unseen = this.checked; saveF(); cnt(); };
  if ($("size")) { $("size").value = size; $("size").onchange = function () { size = this.value; LS.set("qsize", size); }; }
  $("go").onclick = function () { tab === "v" ? startVoice() : start(tab); };
  $("box").querySelectorAll("input[name=qf]").forEach(function (r) { r.onchange = function () { QF = r.value; LS.set("qfmt", QF); qfNote(); cnt(); }; });
  qfNote();
  if (tab === "v") {
    $("range").value = f.range; $("range").onchange = function () { f.range = this.value; saveF(); cnt(); };
    $("box").querySelectorAll("input[name=kind]").forEach(function (r) { r.onchange = function () { V.kind = r.value; saveV(); }; });
    ["rate", "gap", "rep", "order", "num"].forEach(function (k) { $(k).value = String(V[k]); $(k).onchange = function () { V[k] = k === "order" || k === "num" ? this.value : +this.value; saveV(); }; });
    fillVoices(); $("voice").onchange = function () { V.voice = this.value; saveV(); };
    if (!window.speechSynthesis) { $("go").disabled = true; $("cnt").textContent = "このブラウザは読み上げに対応していません。"; return; }
  }
  cnt();
}

/* ---------- ホームの上部：試験日・今日の目標・習熟度マップ ---------- */
var MAPSEL = null;
function daysLeft() { if (!SET.exam) return null; var e = new Date(SET.exam + "T00:00:00").getTime(); return isNaN(e) ? null : Math.round((e - sod(now())) / DAY); }
function secs() {   // 章ごとの節（教材の並び順）
  var out = {};
  TERMS.forEach(function (t) { var a = out[t.ch] || (out[t.ch] = []); if (a.indexOf(t.sec) < 0) a.push(t.sec); });
  return out;
}
function secStat(sec) {
  var a = TERMS.filter(function (t) { return t.sec === sec; }), seen = 0, due = 0, sum = 0, good = 0;
  a.forEach(function (t) { if (MS[t.id]) seen++; if (isDue(t.id)) due++; var m = mastery(t.id); sum += m; if (m >= 0.75) good++; });
  var avg = a.length ? sum / a.length : 0;
  return { terms: a, n: a.length, seen: seen, due: due, good: good, avg: avg, step: !seen ? 0 : avg < 0.25 ? 1 : avg < 0.5 ? 2 : avg < 0.75 ? 3 : 4 };
}
var STEPS = ["未着手", "学習中", "定着しはじめ", "ほぼ定着", "定着"];
function secName(sec) { return META.sections[sec] || ""; }
function paceNote() {
  var L = daysLeft(), un = L == null, sum = function (v) { return TERMS.filter(function (t) { return t.imp === v; }); }, seen = function (a) { return a.filter(function (t) { return SR[t.id]; }).length; }, a = sum(2), b = a.concat(sum(1));
  if (un) L = 90; if (L < 1) return '';
  return '<p class="note">解いた用語：◎ 最重要 <b>' + seen(a) + ' / ' + a.length + '語</b>・○ 重要 <b>' + seen(sum(1)) + ' / ' + sum(1).length + '語</b><br>' + (un ? '試験日が90日後だとすると' : '試験日まで' + L + '日') + '、必要な1日の目安（復習込み）は、◎だけなら約' + pace(a, L) + '問、◎と○で約' + pace(b, L) + '問、全' + TERMS.length + '語で約' + pace(TERMS, L) + '問です。</p>';
}
function dash(nd) {
  var td = DAYS[dkey()] || [0, 0], goal = SET.goal, left = daysLeft(), D = daily(+size), dq = dueQ(), qa = dq.filter(function (q) { return !isB(q); }).length, ss = getSess(), n = D.r.length + D.n.length;
  var h = '<div class="tiles">';
  h += '<button class="tile" id="texam"><span class="tl1">試験まで</span><span class="tv">' + (left == null ? '未定' : left > 0 ? left + '<small>日</small>' : left === 0 ? '今日' : '終了') + '</span><span class="tl2">' + (left == null ? '日付を決めたら設定' : esc(SET.exam.replace(/-/g, "/"))) + '</span></button>';
  h += '<div class="tile"><span class="tl1">今日の回答</span><span class="tv">' + td[0] + '<small> / ' + goal + '問</small></span><span class="bar" role="img" aria-label="目標の' + Math.min(100, Math.round(td[0] / goal * 100)) + '%"><i style="width:' + Math.min(100, td[0] / goal * 100) + '%"></i></span><span class="tl2">' + (td[0] >= goal ? '目標達成' : 'あと' + (goal - td[0]) + '問') + '</span></div>';
  h += '<button class="tile" id="tdue"' + (nd ? '' : ' disabled') + '><span class="tl1">今日の復習</span><span class="tv">' + nd + '<small>語</small></span><span class="tl2">' + (nd ? 'タップで復習だけ' : 'いまはありません') + '</span></button>';
  h += '</div>';
  if (ss) h += '<button class="btn wide big alt" id="tores">続きから（' + (ss.i + 1) + ' / ' + ss.ids.length + '問目）</button>';
  if (n) h += '<button class="btn wide big" id="today">今日の' + n + '問を始める<small>' + [D.r.length ? '復習 ' + D.r.length : '', D.n.length ? '新しい用語 ' + D.n.length : ''].filter(Boolean).join("・") + '</small></button>';
  if (dq.length) h += '<button class="btn wide big alt" id="todq">まちがえた問題の復習<small>' + [qa ? '科目A ' + qa + '問' : '', dq.length - qa ? '科目B ' + (dq.length - qa) + '問' : ''].filter(Boolean).join("・") + '</small></button>';
  if (MK && mockReady() && mockOk(MK)) h += '<button class="btn wide big alt" id="tomk">' + mockHome() + '</button>';
  h += paceNote();
  h += '<div class="nav"><button class="btn alt" id="todict">用語辞典</button><button class="btn alt" id="torec">学習記録</button>' + (QA.length ? '<button class="btn alt" id="toka">科目A演習（' + QA.length + '問）</button>' : '') + (QB.length ? '<button class="btn alt" id="tokb">科目B演習（' + QB.length + '問）</button>' : '') + (mockReady() ? '<button class="btn alt" id="tomock">' + (MK && mockOk(MK) ? '模擬試験' : mockHome()) + '</button>' : '') + '<button class="btn alt" id="toset">試験日・目標</button></div>';
  h += '<div id="goalf" hidden class="box"><label class="f" for="exd">試験日（未定なら空のまま）</label><input type="date" id="exd" value="' + esc(SET.exam) + '"> <button class="btn alt" id="exclr" type="button">未定にする</button>';
  h += '<label class="f" for="gl">1日の目標（回答数）</label><select id="gl">' + [10, 20, 30, 50, 80, 100].map(function (v) { return '<option value="' + v + '"' + (v === goal ? ' selected' : '') + '>' + v + '問</option>'; }).join("") + '</select><br><button class="btn" id="gsave">保存</button><p class="note">ほかの端末にも同期されます。</p></div>';
  h += '<h2>習熟度マップ（9章・' + META.sections.length + '節）</h2><div class="map" role="group" aria-label="節ごとの習熟度">';
  var S = secs();
  Object.keys(CH).forEach(function (k) {
    h += '<div class="mrow"><span class="mch">' + k + '章</span><span class="mcells">';
    (S[k] || []).forEach(function (sec) {
      var st = secStat(sec), nm = secName(sec), num = nm.split(" ")[0];
      h += '<button class="mc s' + st.step + (MAPSEL === sec ? ' sel' : '') + '" data-sec="' + sec + '" title="' + esc(nm + "：" + STEPS[st.step] + "（解答済 " + st.seen + "/" + st.n + "語）") + '" aria-label="' + esc(nm + " " + STEPS[st.step]) + '">' + esc(num.split("-")[1] || num) + '</button>';
    });
    h += '</span></div>';
  });
  h += '</div><div class="legend">' + STEPS.map(function (n, i) { return '<span><i class="mc s' + i + '"></i>' + n + '</span>'; }).join("") + '</div>';
  h += '<div id="msel"></div><p class="note">数字は節の番号です。マスをタップすると、節の名前と状況、その節だけの出題ボタンが出ます。色は、正解を重ねて復習の間隔が広がるほど濃くなります。</p>';
  return h;
}
function mapSel(sec) {
  MAPSEL = sec;
  $("box").querySelectorAll(".mc[data-sec]").forEach(function (b) { b.classList.toggle("sel", +b.dataset.sec === sec); });
  var st = secStat(sec);
  var h = '<div class="box"><p><b>' + esc(secName(sec)) + '</b>（' + esc(CH[st.terms[0].ch]) + '）</p><p>' + STEPS[st.step] + '・全' + st.n + '語／解答済 ' + st.seen + '語／定着 ' + st.good + '語／今日の復習 ' + st.due + '語</p>';
  h += '<button class="btn" id="secgo">この節を' + Math.min(+size, st.n) + '問解く</button><button class="btn alt" id="secx">閉じる</button></div>';
  $("msel").innerHTML = h;
  $("secgo").onclick = function () { start("s", st.terms); };
  $("secx").onclick = function () { MAPSEL = null; $("msel").innerHTML = ""; $("box").querySelectorAll(".mc.sel").forEach(function (b) { b.classList.remove("sel"); }); };
}
function dashWire() {
  $("todict").onclick = dict; $("torec").onclick = records; if ($("toka")) $("toka").onclick = kamokuA; if ($("tokb")) $("tokb").onclick = kamokuB; if ($("tomock")) $("tomock").onclick = mockMenu;
  if ($("today")) $("today").onclick = function () { start("d"); }; $("tdue").onclick = function () { start("r"); }; if ($("tores")) $("tores").onclick = resume; if ($("todq")) $("todq").onclick = reviewQ; if ($("tomk")) $("tomk").onclick = mockMenu;
  $("texam").onclick = function () { $("goalf").hidden = false; $("exd").focus(); };
  $("toset").onclick = function () { $("goalf").hidden = !$("goalf").hidden; };
  $("exclr").onclick = function () { $("exd").value = ""; };
  $("gsave").onclick = function () { P.set = { exam: $("exd").value || "", goal: +$("gl").value, t: now() }; touch(); home(); toast("保存しました"); };
  $("box").querySelectorAll(".mc[data-sec]").forEach(function (b) { b.onclick = function () { mapSel(+b.dataset.sec); }; });
  if (MAPSEL != null) mapSel(MAPSEL);
}
function qfNote() {
  var n = $("qfnote"); if (!n) return;
  n.textContent = { def: "説明文を読んで、当てはまる用語を4つから選びます。", rev: "用語を見て、正しい説明を4つから選びます。", cloze: "ほかの用語の解説文から、〇〇に入る用語を4つから選びます（材料がある約" + Object.keys(CLZ).length + "語が対象）。", tf: "用語と説明の組み合わせが正しいか（○）、誤りか（×）を答えます。誤りの説明は、同じ節のよく似た用語のものです。", mix: "4つの形式を1問ずつ混ぜて出します。" }[QF];
}
function cnt() { if (tab === "v" && !window.speechSynthesis) return; var n = pool(tab).length; $("cnt").textContent = tab === "v" ? "条件に合う用語：" + n + "語" : "条件に合う問題：" + n + "問"; $("go").disabled = !n; }

/* ---------- 一問一答（説明→用語／用語→説明／穴埋め／○×） ---------- */
var base, retried, custom, cur;
function prio(a, b) { var x = isDue(a.id) ? 0 : !MS[a.id] ? 1 : 2, y = isDue(b.id) ? 0 : !MS[b.id] ? 1 : 2; return x - y || (MS[a.id] || 0) - (MS[b.id] || 0); }
function start(t, sec) {
  mode = sec ? "s" : t; custom = sec || null;
  var p = t === "d" ? [] : shuf(sec || pool(t));
  if (t === "r") p.sort(dueSort); else if (sec || t === "f") p.sort(prio); else if (t === "d") { var dd = daily(+size); p = dd.r.concat(dd.n); } else { p = newSort(p); p.sort(function (a, b) { return (MS[a.id] || 0) - (MS[b.id] || 0); }); }
  if (!p.length) return;
  list = shuf(p.slice(0, +size)); base = list.length; retried = {}; idx = 0; right = 0; wrong = []; show();
}
function choices(q) {
  var out = [q];
  function add(a) { shuf(a).forEach(function (x) { if (out.length < 4 && out.every(function (o) { return o.term !== x.term && o.mean !== x.mean; })) out.push(x); }); }
  add(TERMS.filter(function (x) { return x.sec === q.sec; }));
  add(TERMS.filter(function (x) { return x.ch === q.ch; }));
  add(TERMS);
  return shuf(out);
}
function selfNamed(o) { return termNames(o).some(function (n) { return n.length >= 2 && o.mean.indexOf(n) >= 0; }); }
function optText(o) { return o.cloze || o.mean; }
function makeQ(q) {
  var f = QF;
  if (f === "mix") { var a = ["def", "rev", "tf"]; if (CLZ[q.id]) a.push("cloze"); f = a[Math.floor(Math.random() * a.length)]; }
  if (f === "cloze" && !CLZ[q.id]) f = "def";
  var c = { q: q, f: f };
  if (f === "tf") {
    c.truth = Math.random() < 0.5;
    if (!c.truth) { c.d = choices(q).filter(function (o) { return o !== q && !selfNamed(o); })[0]; if (!c.d) c.truth = true; }
    c.stmt = c.truth ? q.mean : c.d.mean;
  } else {
    c.opts = choices(q);
    if (f === "cloze") { var m = CLZ[q.id]; c.cz = m[Math.floor(Math.random() * m.length)]; }
  }
  return c;
}
/* 途中の出題を端末に残し、ホームの「続きから」で再開できるようにする（その日のうちだけ） */
function saveSess(i) { LS.set("sess", { day: dkey(), mode: mode, ids: list.map(function (q) { return q.id; }), i: i, base: base, right: right, wrong: wrong.map(function (q) { return q.id; }), re: retried, cu: custom ? custom.map(function (q) { return q.id; }) : null }); }
function getSess() { var s = LS.get("sess", null); return s && s.day === dkey() && s.i < s.ids.length && s.ids.every(function (k) { return BYID[k]; }) ? s : null; }
function resume() {
  var s = getSess(), T = function (a) { return a.map(function (k) { return BYID[k]; }).filter(Boolean); }; if (!s) return;
  mode = s.mode; list = T(s.ids); idx = s.i; base = s.base; right = s.right; wrong = T(s.wrong); retried = s.re; custom = s.cu ? T(s.cu) : null; show();
}
function show() {
  view = "quiz"; saveSess(idx);
  var q = list[idx], again = idx >= base, c = cur = makeQ(q); done = false;
  $("no").textContent = (mode === "d" ? "今日の学習 " : mode === "r" ? "復習 " : mode === "s" ? "節 " : mode === "f" ? "お気に入り " : "") + "問 " + (idx + 1) + " / " + list.length; $("sc").textContent = "正解 " + right + " / " + base;
  var h = '<p class="ch"><span class="fmt">' + QFN[c.f] + '</span>' + place(q) + (MM[q.id] ? "（これまでの間違い " + MM[q.id] + "回）" : "") + '</p>';
  if (again) h += '<p class="again">さっき間違えた用語です。もう一度</p>';
  if (c.f === "def") h += '<p class="q">次の説明に当てはまる用語は？<br>' + esc(q.cloze || q.mean) + '</p>';
  else if (c.f === "rev") h += '<p class="q">次の用語の説明として正しいものは？</p><p class="qterm">' + esc(q.term) + '</p>';
  else if (c.f === "cloze") h += '<p class="q">〇〇に入る用語は？</p><div class="box clz"><p>' + esc(c.cz.s).replace(/〇〇/g, '<span class="blank">〇〇</span>') + '</p></div>';
  else h += '<p class="q">次の説明は正しい？</p><p class="qterm">' + esc(q.term) + '</p><div class="box clz"><p>' + esc(c.stmt) + '</p></div>';
  if (c.f === "tf") h += '<div class="tfrow"><button class="opt tf" data-i="0">1. ○ 正しい</button><button class="opt tf" data-i="1">2. × 誤り</button></div>';
  else c.opts.forEach(function (o, i) { h += '<button class="opt' + (c.f === "rev" ? ' long' : '') + '" data-i="' + i + '">' + (i + 1) + '. ' + esc(c.f === "rev" ? optText(o) : o.term) + '</button>'; });
  h += '<div id="fb"><button class="btn alt" id="idk">わからない</button></div><button class="btn alt" id="quit">ホームへ</button>';
  $("box").innerHTML = h;
  $("box").querySelectorAll(".opt").forEach(function (b) { b.onclick = function () { answer(c, +b.dataset.i); }; });
  $("idk").onclick = function () { answer(c, -1); }; $("quit").onclick = home;
  scrollTo(0, 0);
}
function answer(c, i) {
  if (done) return; done = true;
  var q = c.q, ok, pick = null, again = idx >= base, good;
  if (c.f === "tf") { ok = i >= 0 && (i === 0) === c.truth; if (!ok && i === 0 && c.d) pick = c.d.id; good = c.truth ? 0 : 1; }
  else { ok = i >= 0 && c.opts[i] === q; if (!ok && i >= 0) pick = c.opts[i].id; good = c.opts.indexOf(q); }
  rec(q.id, ok, pick, c.f === "tf");
  if (!again) { if (ok) right++; else wrong.push(q); }
  if (!ok && !retried[q.id]) { retried[q.id] = 1; list.push(q); }
  saveSess(idx + 1);
  $("sc").textContent = "正解 " + right + " / " + base;
  $("box").querySelectorAll(".opt").forEach(function (b, k) { b.disabled = true; if (k === good) b.classList.add("ok"); else if (k === i) b.classList.add("ng"); });
  var h = '<p class="res ' + (ok ? 'ok">○ 正解' : 'ng">× 不正解') + '　' + (c.f === "tf" ? (c.truth ? 'この説明は正しい（○）' : 'この説明は誤り（×）') : '答え：' + esc(q.term)) + '</p>';
  h += '<p class="nextdue">次の復習：' + (!ok && retried[q.id] && !again ? 'この回の最後にもう一度出します' : esc(dueText(q.id))) + '</p>';
  h += '<div class="abtns"><button class="btn alt" data-dict="' + q.id + '">' + esc(q.term) + ' を辞典で見る</button>' + favBtn(q.id) + (ok && SR[q.id] && SR[q.id].lv >= 2 ? '<button class="btn alt" id="unsure">自信なし（明日もう一度）</button>' : '') + '</div>';
  if (c.f === "tf" && c.d) h += '<p class="tfinfo">問題の説明は「' + tlink(c.d) + '」のものです。</p>';
  if (c.f === "cloze" && c.cz.from) h += '<p class="tfinfo">問題文は「' + tlink(BYID[c.cz.from]) + '」の解説から取りました。</p>';
  h += '<div class="box"><p><b>' + esc(q.term) + '</b></p><p><b>キーワード：</b>' + esc(q.key) + '</p><p><b>意味：</b>' + esc(q.mean) + '</p><p><b>分類：</b>' + place(q) + '</p><p><b>重要度：</b>' + IMPL[q.imp] + '</p><p><b>出典：</b>' + esc(bookLong(q.book)) + '</p></div>';
  if (MEMO[q.id]) h += '<h2>自分のメモ</h2><div class="box memo"><p>' + esc(MEMO[q.id]).replace(/\n/g, "<br>") + '</p></div>';
  var others = c.f === "tf" ? (c.d ? [c.d] : []) : c.opts.filter(function (o) { return o !== q; });
  if (others.length) {
    h += '<details' + (ok ? '' : ' open') + '><summary>' + (c.f === "tf" ? '問題の説明の用語' : 'ほかの選択肢との違い') + '</summary><div class="box"><dl>';
    others.forEach(function (o) { h += '<dt>' + star(o) + tlink(o) + '</dt><dd><b>' + esc(o.key) + '</b>。' + esc(o.mean) + '<br><span class="src">出典：' + SRCS[o.book] + '</span></dd>'; });
    h += '</dl></div></details>';
  }
  var a = abbrs([q].concat(others).map(function (o) { return o.term + " " + o.key + " " + o.mean; }).join(" "));
  if (a.length) { h += '<details' + (ok ? '' : ' open') + '><summary>略語の正式な書き方</summary><div class="box"><dl>'; a.forEach(function (k) { h += '<dt>' + esc(k) + '</dt><dd>' + esc(AB[k]) + '</dd>'; }); h += '</dl></div></details>'; }
  h += askBtn(termAskText(q));
  h += '<button class="btn" id="next">' + (idx + 1 < list.length ? "次の問題" : "結果を見る") + '</button>';
  if (ok && MM[q.id]) h += '<button class="btn alt" id="drop">覚えたので復習を30日後まで延ばす</button>';
  $("fb").innerHTML = h;
  seeRes(); if ($("unsure")) $("unsure").onclick = function () { srsSet(q.id, 1, sod(now()) + DAY); touch(); this.disabled = true; this.textContent = "明日もう一度出します"; $("box").querySelector(".nextdue").textContent = "次の復習：" + dueText(q.id); };
  $("next").onclick = function () { idx++; idx < list.length ? show() : result(); };
  if ($("drop")) $("drop").onclick = function () { clearMiss(q.id); this.disabled = true; this.textContent = "30日後にしました"; var n = $("box").querySelector(".nextdue"); if (n) n.textContent = "次の復習：" + dueText(q.id); };
}
/* 解答後、正誤が画面の外なら見える位置まで動かす */
function seeRes() { var e = $("box").querySelector(".res"); if (!e) return; var t = e.getBoundingClientRect(); if (t.bottom > innerHeight - 90) window.scrollBy({ top: t.top - innerHeight * 0.45, behavior: "smooth" }); }
function result() {
  view = "result"; LS.set("sess", null);
  $("no").textContent = "結果"; $("sc").textContent = "";
  var td = DAYS[dkey()] || [0, 0];
  var h = '<p class="score">' + right + ' / ' + base + '</p><p>正答率 ' + Math.round(right / base * 100) + '%（1回目の解答で数えています）</p>';
  h += '<p class="note">今日の回答 ' + td[0] + ' / 目標 ' + SET.goal + '問' + (td[0] >= SET.goal ? '（目標達成）' : '') + '</p>';
  if (wrong.length) { h += '<h2>今回間違えた用語</h2><dl>'; wrong.forEach(function (q) { h += '<dt>' + star(q) + tlink(q) + '</dt><dd>' + esc(q.key) + '<br><span class="src">次の復習：' + esc(dueText(q.id)) + '</span></dd>'; }); h += '</dl>'; }
  h += '<button class="btn" id="again">' + (mode === "d" ? "もう" + size + "問続ける" : "同じ条件で続ける") + '</button><button class="btn alt" id="home">ホームへ</button>';
  $("box").innerHTML = h;
  $("again").onclick = function () { if (mode === "s") start("s", custom); else if (mode === "d") start("d"); else pool(mode).length ? start(mode) : home(); }; $("home").onclick = home;
  scrollTo(0, 0);
}
document.addEventListener("keydown", function (e) {
  if (e.ctrlKey || e.metaKey || e.altKey || /TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName)) return;
  if (DS.length) { if (e.key === "Escape") closeTerm(); return; }
  if (VP && $("vp")) { if (e.key === " ") { e.preventDefault(); $("vp").click(); } else if (e.key === "ArrowRight") $("vnext").click(); else if (e.key === "ArrowLeft" && !$("vprev").disabled) $("vprev").click(); return; }
  if (view === "mock" && e.key === "ArrowRight" && $("mnext")) { if (MK.i + 1 < mockIds(MK).length) $("mnext").click(); return; }
  if (view === "mock" && e.key === "ArrowLeft" && $("mprev")) { $("mprev").click(); return; }
  if ((e.key === "Enter" || e.key === "ArrowRight") && $("next")) { var ac = document.activeElement; if (e.key === "Enter" && ac && /^(A|BUTTON|SUMMARY)$/.test(ac.tagName) && !ac.disabled) return; e.preventDefault(); $("next").click(); return; }
  if (["quiz", "kaq", "kbq", "mock"].indexOf(view) < 0) return;
  var b = $("box").querySelectorAll(".opt")[+e.key - 1];
  if (b && !b.disabled) b.click();
});

/* ---------- 学習記録 ---------- */
function lastDays(n) {
  var out = [], t = sod(now());
  for (var i = n - 1; i >= 0; i--) { var d = new Date(t - i * DAY + 12 * 36e5), k = dkey(d.getTime()), v = DAYS[k] || [0, 0]; out.push({ k: k, md: (d.getMonth() + 1) + "/" + d.getDate(), n: v[0], ok: v[1] }); }
  return out;
}
function niceMax(m) { if (m <= 5) return 5; var p = Math.pow(10, Math.floor(Math.log10(m))), u = [1, 2, 2.5, 5, 10]; for (var i = 0; i < u.length; i++) if (u[i] * p >= m) return u[i] * p; return 10 * p; }
/* 棒グラフ（回答数）と折れ線（正答率）は別の図にする（軸は1本ずつ） */
function chartSVG(D, kind, W) {
  var H = 170, L = 34, R = 8, T = 12, B = 24, pw = W - L - R, ph = H - T - B, n = D.length, cw = pw / n;
  var max = kind === "bar" ? niceMax(Math.max.apply(null, D.map(function (d) { return d.n; }))) : 100;
  var y = function (v) { return T + ph - v / max * ph; };
  var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" class="chart" role="img" aria-label="' + (kind === "bar" ? "日ごとの回答数" : "日ごとの正答率") + '（直近' + n + '日）">';
  [0, max / 2, max].forEach(function (v) { s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="ax" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + (kind === "bar" ? "" : "%") + '</text>'; });
  D.forEach(function (d, i) { if (i % 7 === (n - 1) % 7) s += '<text class="ax" x="' + (i === n - 1 ? W - R : L + cw * i + cw / 2) + '" y="' + (H - 6) + '" text-anchor="' + (i === n - 1 ? 'end' : 'middle') + '">' + d.md + '</text>'; });
  if (kind === "bar") {
    D.forEach(function (d, i) {
      if (!d.n) return;
      var x = L + cw * i + 1, w = cw - 2, h = ph * d.n / max, yt = T + ph - h, r = Math.min(4, w / 2, h);
      s += '<path class="mk" d="M' + x + ',' + (T + ph) + 'V' + (yt + r) + 'Q' + x + ',' + yt + ' ' + (x + r) + ',' + yt + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + yt + ' ' + (x + w) + ',' + (yt + r) + 'V' + (T + ph) + 'Z"/>';
    });
  } else {
    var pts = D.map(function (d, i) { return d.n ? [L + cw * i + cw / 2, y(Math.round(d.ok / d.n * 100))] : null; }), path = "";
    pts.forEach(function (p, i) { if (!p) return; path += (i && pts[i - 1] ? "L" : "M") + p[0] + "," + p[1]; });
    if (path) s += '<path class="ln" d="' + path + '"/>';
    pts.forEach(function (p) { if (p) s += '<circle class="dot" cx="' + p[0] + '" cy="' + p[1] + '" r="4"/>'; });
  }
  s += '<line class="base" x1="' + L + '" x2="' + (W - R) + '" y1="' + (T + ph) + '" y2="' + (T + ph) + '"/>';
  D.forEach(function (d, i) { s += '<rect class="hit" data-i="' + i + '" x="' + (L + cw * i) + '" y="' + T + '" width="' + cw + '" height="' + ph + '"/>'; });
  return s + '</svg>';
}
function dayCap(d) { return d.md + "：" + (d.n ? "回答 " + d.n + "問・正解 " + d.ok + "問・正答率 " + Math.round(d.ok / d.n * 100) + "%" : "回答なし"); }
function records() {
  if (VP) { stopSpeech(); VP = null; }
  view = "records";
  $("no").textContent = "学習記録"; $("sc").textContent = "";
  var tot = 0, okt = 0; Object.keys(DAYS).forEach(function (k) { tot += DAYS[k][0]; okt += DAYS[k][1]; });
  var seen = Object.keys(MS).length, good = TERMS.filter(function (t) { return mastery(t.id) >= 0.75; }).length;
  var CW = Math.max(280, Math.min(640, $("box").clientWidth - 36)), D = lastDays(30), act = D.filter(function (d) { return d.n; }).length;
  var h = '<div class="tiles"><div class="tile"><span class="tl1">解答済みの用語</span><span class="tv">' + seen + '<small> / ' + TERMS.length + '</small></span></div>';
  h += '<div class="tile"><span class="tl1">定着した用語</span><span class="tv">' + good + '<small>語</small></span><span class="tl2">復習の間隔が14日以上</span></div>';
  h += '<div class="tile"><span class="tl1">記録した回答</span><span class="tv">' + tot + '<small>問</small></span><span class="tl2">' + (tot ? '正答率 ' + Math.round(okt / tot * 100) + '%' : '') + '</span></div></div>';
  h += '<p class="note">旧版から引き継いだ解答は、用語ごとの回数にだけ入っています。</p>';
  h += '<h2>日ごとの回答数（直近30日・学習した日 ' + act + '日）</h2>' + chartSVG(D, "bar", CW) + '<p class="cap" id="cap1">棒をタップすると、その日の数字が出ます。</p>';
  h += '<h2>日ごとの正答率（直近30日）</h2>' + chartSVG(D, "line", CW) + '<p class="cap" id="cap2">点をタップすると、その日の数字が出ます。</p>';
  h += '<details><summary>表で見る</summary><table class="dev"><tr><td>日付</td><td>回答</td><td>正解</td><td>正答率</td></tr>' + D.filter(function (d) { return d.n; }).reverse().map(function (d) { return '<tr><td>' + d.md + '</td><td>' + d.n + '</td><td>' + d.ok + '</td><td>' + Math.round(d.ok / d.n * 100) + '%</td></tr>'; }).join("") + '</table></details>';
  /* 苦手な節：間違いの累計 ÷ 解答回数 が大きい順（解答5回以上の節） */
  var S = []; META.sections.forEach(function (nm, sec) {
    var a = TERMS.filter(function (t) { return t.sec === sec; }), s = 0, w = 0;
    a.forEach(function (t) { s += MS[t.id] || 0; w += WW[t.id] || 0; });
    if (s >= 5 && w) S.push({ sec: sec, nm: nm, s: s, w: w, r: w / s, terms: a });
  });
  S.sort(function (a, b) { return b.r - a.r; });
  h += '<h2>苦手な節（間違えた割合が高い順）</h2>';
  h += S.length ? '<div class="wk">' + S.slice(0, 5).map(function (x, i) { return '<div class="wkr"><span><b>' + esc(x.nm) + '</b><br><span class="src">間違えた割合 ' + Math.round(x.r * 100) + '%（解答 ' + x.s + '回中 ' + x.w + '回）</span></span><button class="btn alt" data-wk="' + i + '">この節を解く</button></div>'; }).join("") + '</div>' : '<p class="note">解答が5回以上ある節で、間違えたものがまだありません。</p>';
  /* 取り違えやすい組み合わせ：向きを問わずまとめる */
  var C = {}; Object.keys(CONF).forEach(function (k) { var ab = k.split(">"); if (!BYID[ab[0]] || !BYID[ab[1]]) return; var key = ab.slice().sort().join("|"); C[key] = (C[key] || 0) + CONF[k]; });
  var CK = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).slice(0, 10);
  h += '<h2>取り違えやすい組み合わせ</h2>';
  h += CK.length ? '<dl>' + CK.map(function (k) { var ab = k.split("|"); return '<dt>' + tlink(BYID[ab[0]]) + ' と ' + tlink(BYID[ab[1]]) + '</dt><dd>' + C[k] + '回 取り違え</dd>'; }).join("") + '</dl>' : '<p class="note">4択で別の用語を選んだときに記録します。</p>';
  var WK = Object.keys(WW).sort(function (a, b) { return WW[b] - WW[a]; }).slice(0, 10);
  if (QA.length) {
    h += '<h2>科目A演習（章ごと）</h2><table class="dev"><tr><td>章</td><td>解いた問題</td><td>前回正解</td></tr>';
    Object.keys(CH).forEach(function (k) { var a = QA.filter(function (q) { return String(q.ch) === k; }); if (!a.length) return; var s2 = a.filter(function (q) { return QS[q.id]; }), o2 = s2.filter(function (q) { return QL[q.id]; }).length; h += '<tr><td>' + esc(CH[k]) + '</td><td>' + s2.length + ' / ' + a.length + '</td><td>' + (s2.length ? Math.round(o2 / s2.length * 100) + '%' : '—') + '</td></tr>'; });
    h += '</table>';
  }
  if (QB.length) {
    h += '<h2>科目B演習（テーマごと）</h2><table class="dev"><tr><td>テーマ</td><td>解いた問題</td><td>前回正解</td></tr>';
    kbThemes().forEach(function (t) { var a = QB.filter(function (q) { return q.th === t; }), s2 = a.filter(function (q) { return QS[q.id]; }), o2 = s2.filter(function (q) { return QL[q.id]; }).length; h += '<tr><td>' + esc(t) + '</td><td>' + s2.length + ' / ' + a.length + '</td><td>' + (s2.length ? Math.round(o2 / s2.length * 100) + '%' : '—') + '</td></tr>'; });
    h += '</table>';
  }
  h += mockHist();
  h += '<h2>間違いの多い用語</h2>' + (WK.length ? '<dl>' + WK.map(function (id) { return '<dt>' + star(BYID[id]) + tlink(BYID[id]) + '</dt><dd>間違い ' + WW[id] + '回・解答 ' + (MS[id] || 0) + '回・次の復習 ' + esc(dueText(id)) + '</dd>'; }).join("") + '</dl>' : '<p class="note">まだありません。</p>');
  h += '<button class="btn" id="rback">ホームへ戻る</button>';
  $("box").innerHTML = h;
  $("box").querySelectorAll("svg.chart").forEach(function (svg, j) {
    var cap = $("cap" + (j + 1));
    svg.querySelectorAll(".hit").forEach(function (r) {
      var f = function () { svg.querySelectorAll(".hit.on").forEach(function (o) { o.classList.remove("on"); }); r.classList.add("on"); cap.textContent = dayCap(D[+r.dataset.i]); };
      r.addEventListener("pointerenter", f); r.addEventListener("click", f);
    });
  });
  $("box").querySelectorAll("[data-wk]").forEach(function (b) { b.onclick = function () { start("s", S[+b.dataset.wk].terms); }; });
  $("rback").onclick = home;
  scrollTo(0, 0);
}

/* ---------- 科目A演習（本番に近い文章題の4択） ----------
   qa[id] = {s:解答回数, w:間違い回数, ok:前回正解したか, lt:前回の時刻}（前回の結果は最後に解いた端末のもの） */
var KA = LS.get("ka", { ch: {}, mode: "new", size: "5" }), KL, KI, KR, KW, KDONE, KP = null;
function kaStat(q) { return { s: QS[q.id] || 0, last: QL[q.id] }; }
function kaPool() {
  return QA.filter(function (q) {
    if (KA.ch[q.ch] === false) return false;
    if (KA.mode === "miss") return QL[q.id] === false;
    if (KA.mode === "fav") return QFAV[q.id];
    return true;
  });
}
function kamokuA() {
  if (VP) { stopSpeech(); VP = null; }
  view = "ka"; KP = null;
  $("no").textContent = "科目A演習（全" + QA.length + "問）"; $("sc").textContent = "";
  var tot = 0, ok = 0; QA.forEach(function (q) { if (QS[q.id]) { tot++; if (QL[q.id]) ok++; } });
  var h = '<p>本番の科目Aに近い形の4択問題です。用語の意味だけでなく、場面にあてはめて判断する力を確かめます。問題はすべてこのアプリ用のオリジナルです。</p>';
  h += '<p class="note">解いた問題 ' + tot + ' / ' + QA.length + '問・前回正解 ' + ok + '問・前回不正解 ' + (tot - ok) + '問</p>';
  h += '<h2>章</h2>';
  Object.keys(CH).forEach(function (k) {
    var a = QA.filter(function (q) { return String(q.ch) === k; }); if (!a.length) return;
    var s = a.filter(function (q) { return QS[q.id]; }).length, m = a.filter(function (q) { return QL[q.id] === false; }).length;
    h += '<label class="row"><input type="checkbox" data-kc="' + k + '"' + (KA.ch[k] !== false ? ' checked' : '') + '>' + esc(CH[k]) + ' <span>' + a.length + '問・解答済 ' + s + (m ? '・前回不正解 ' + m : '') + '</span></label>';
  });
  h += '<h2>出し方</h2><label class="row"><input type="radio" name="km" value="new"' + (KA.mode === "new" ? ' checked' : '') + '>まだ解いていない問題から順に（解き終えたら回数が少ない順）</label>';
  h += '<label class="row"><input type="radio" name="km" value="miss"' + (KA.mode === "miss" ? ' checked' : '') + '>前回まちがえた問題だけ</label>';
  h += '<label class="row"><input type="radio" name="km" value="fav"' + (KA.mode === "fav" ? ' checked' : '') + '>お気に入りの問題だけ（' + QA.filter(function (q) { return QFAV[q.id]; }).length + '問）</label>';
  h += '<label class="row"><input type="radio" name="km" value="rand"' + (KA.mode === "rand" ? ' checked' : '') + '>すべてからランダム</label>';
  h += '<p class="row">1回の問題数 <select id="ksize"><option value="5">5問</option><option value="10">10問</option><option value="20">20問</option></select></p>';
  h += '<p class="count" id="kcnt"></p><button class="btn" id="kgo">始める</button><button class="btn alt" id="kback">ホームへ</button>';
  $("box").innerHTML = h;
  var cntK = function () { var n = kaPool().length; $("kcnt").textContent = "条件に合う問題：" + n + "問"; $("kgo").disabled = !n; };
  $("box").querySelectorAll("input[data-kc]").forEach(function (c) { c.onchange = function () { KA.ch[c.dataset.kc] = c.checked; LS.set("ka", KA); cntK(); }; });
  $("box").querySelectorAll("input[name=km]").forEach(function (r) { r.onchange = function () { KA.mode = r.value; LS.set("ka", KA); cntK(); }; });
  $("ksize").value = KA.size; $("ksize").onchange = function () { KA.size = this.value; LS.set("ka", KA); };
  $("kgo").onclick = function () { kaStart(); }; $("kback").onclick = home;
  cntK(); scrollTo(0, 0);
}
function kaStart(pool) {   // pool：模擬試験の弱点から始めるときの問題
  KP = pool || null; RETS = [];
  var p = shuf(pool || kaPool()); if (!p.length) return;
  if (KA.mode !== "rand" || pool) p.sort(function (a, b) { return (QS[a.id] || 0) - (QS[b.id] || 0); });
  KL = shuf(p.slice(0, +KA.size)); KI = 0; KR = 0; KW = []; kaShow();
}
var KANA = ["ア", "イ", "ウ", "エ", "オ", "カ", "キ", "ク", "ケ", "コ"];
function kaShow() {
  view = "kaq"; KDONE = false;
  var q = KL[KI], ord = shuf([0, 1, 2, 3]);
  $("no").textContent = "科目A 問 " + (KI + 1) + " / " + KL.length; $("sc").textContent = "正解 " + KR;
  var h = '<p class="ch">' + esc(CH[q.ch]) + ' ＞ ' + esc(secName(q.sec)) + (QS[q.id] ? '（解いた回数 ' + QS[q.id] + '回・前回 ' + (QL[q.id] ? '正解' : '不正解') + '）' : '') + '</p>';
  h += '<p class="q kq">' + esc(q.q).replace(/\n/g, "<br>") + '</p>';
  ord.forEach(function (o, i) { h += '<button class="opt" data-i="' + i + '"><b>' + KANA[i] + '</b>　' + esc(q.c[o]) + '</button>'; });
  h += '<div id="fb"><button class="btn alt" id="idk">わからない</button></div><button class="btn alt" id="quit">' + (RETS.length ? '用語の解説に戻る' : 'やめる') + '</button>';
  $("box").innerHTML = h;
  $("box").querySelectorAll(".opt").forEach(function (b) { b.onclick = function () { kaAnswer(q, ord, +b.dataset.i); }; });
  $("idk").onclick = function () { kaAnswer(q, ord, -1); }; $("quit").onclick = RETS.length ? retBack : kamokuA;
  scrollTo(0, 0);
}
var QV = [1, 7, 21];
function qRec(id, ok) {   // 科目A・科目Bの解答を記録する（このあと touch() を呼ぶ）。間違えた問題は翌日→7日後→21日後に出し、3回続けて正解したら復習から外す
  var r = (P.qa || (P.qa = {}))[id] || (P.qa[id] = {}), c = QR[id], t = now(); r.s = (r.s || 0) + 1; if (!ok) r.w = (r.w || 0) + 1; r.ok = ok ? 1 : 0; r.lt = t;
  if (!ok) { r.lv = 0; r.due = sod(t) + DAY; }
  else if (c && c.due <= t) { r.lv = c.lv + 1; r.due = r.lv < 3 ? sod(t) + QV[r.lv] * DAY : 0; }
  else if (c) { r.lv = c.lv; r.due = c.due; } else { r.lv = 3; r.due = 0; }
  var dy = P.days || (P.days = {}), a = dy[dkey()] || (dy[dkey()] = [0, 0]); a[0]++; if (ok) a[1]++;
}
function qDue(id) { var r = QR[id]; return r ? '<p class="nextdue">次の復習：' + (r.due <= now() ? '今日' : Math.round((sod(r.due) - sod(now())) / DAY) + '日後') + '（3回続けて正解すると、復習から外れます）</p>' : ''; }
function reviewQ() {   // 復習の期日が来た科目A・Bの問題。科目Aを先に、続けて科目B
  var d = shuf(dueQ()), a = d.filter(function (q) { return !isB(q); }), b = d.filter(isB);
  if (a.length) { kaStart(a); } else if (b.length) kbStart(b);
}
function markOpts(good, i) { $("box").querySelectorAll(".opt").forEach(function (b, k) { b.disabled = true; if (k === good) b.classList.add("ok"); else if (k === i) b.classList.add("ng"); }); }
function kaExplain(q, ord, i) {
  var h = "";
  h += '<h2>選択肢ごとの解説</h2><div class="box"><dl>';
  ord.forEach(function (o, k) { h += '<dt>' + KANA[k] + (o === q.a ? ' <span class="okm">○ 正しい</span>' : ' <span class="ngm">× 誤り</span>') + '　' + esc(q.c[o]) + '</dt><dd>' + linkify(q.e[o], null, {}) + '</dd>'; });
  h += '</dl></div>';
  return h + qTail(q, kaAskText(q, ord, i));
}
function qTail(q, ask) {   // ポイント・関係する用語・質問文のコピー
  var h = "";
  if (q.p) h += '<h2>ポイント</h2><div class="box exam"><p>' + linkify(q.p, null, {}) + '</p></div>';
  var rel = (q.t || []).filter(function (id) { return BYID[id]; });
  if (rel.length) h += '<h2>関係する用語</h2><p class="sib">' + rel.map(function (id) { return star(BYID[id]) + tlink(BYID[id]); }).join("　") + '</p><button class="btn alt" data-rvt="' + rel.join(",") + '">関係する用語を今日の復習に入れる</button>';
  return h + favBtn(q.id) + askBtn(ask);
}
function kaAnswer(q, ord, i) {
  if (KDONE) return; KDONE = true;
  var good = ord.indexOf(q.a), ok = i === good;
  qRec(q.id, ok); touch();
  if (ok) KR++; else KW.push(q);
  $("sc").textContent = "正解 " + KR;
  markOpts(good, i);
  var h = '<p class="res ' + (ok ? 'ok">○ 正解' : 'ng">× 不正解') + '　正解は ' + KANA[good] + '</p>' + qDue(q.id) + kaExplain(q, ord, i);
  h += '<button class="btn" id="next">' + (KI + 1 < KL.length ? "次の問題" : RETS.length ? "用語の解説に戻る" : "結果を見る") + '</button>';
  $("fb").innerHTML = h; wireAsk();
  seeRes(); $("next").onclick = function () { KI++; KI < KL.length ? kaShow() : kaResult(); };
}
function rvMore() { var n = dueQ().length; return n ? '<button class="btn" data-rvq>まちがえた問題の復習を続ける（残り' + n + '問）</button>' : ""; }
document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-rvq]")) reviewQ(); });
function kaResult() {
  if (RETS.length) { retBack(); return; }
  view = "kares"; $("no").textContent = "科目A 結果"; $("sc").textContent = "";
  var h = '<p class="score">' + KR + ' / ' + KL.length + '</p><p>正答率 ' + Math.round(KR / KL.length * 100) + '%</p>';
  if (KW.length) { h += '<h2>まちがえた問題</h2><dl>'; KW.forEach(function (q) { h += '<dt>' + esc(secName(q.sec)) + '</dt><dd>' + esc(q.q.length > 70 ? q.q.slice(0, 70) + "…" : q.q) + '</dd>'; }); h += '</dl>'; }
  h += rvMore() + '<button class="btn" id="kagain">続けて解く</button><button class="btn alt" id="kmenu">科目Aのメニューへ</button><button class="btn alt" id="home">ホームへ</button>';
  $("box").innerHTML = h;
  $("kagain").onclick = function () { KP || kaPool().length ? kaStart(KP) : kamokuA(); }; $("kmenu").onclick = kamokuA; $("home").onclick = home;
  scrollTo(0, 0);
}

/* ---------- 科目B演習（会社の状況説明を読んで答える事例問題） ----------
   記録は科目Aと同じ qa[id] に入れる。解説が「ア」「イ」で選択肢を指すので、選択肢は並べ替えない */
var KB = LS.get("kb", { th: {}, mode: "new", size: "5" }), BL, BI, BR, BW, BDONE, BP = null;
function kbThemes() { var a = []; QB.forEach(function (q) { if (a.indexOf(q.th) < 0) a.push(q.th); }); return a; }
function kbPool() { return QB.filter(function (q) { return KB.th[q.th] !== false && (KB.mode !== "miss" || QL[q.id] === false) && (KB.mode !== "fav" || QFAV[q.id]); }); }
function qStat(q) { return !QS[q.id] ? '未解答' : QL[q.id] ? '<span class="okm">○ 前回正解</span>' : '<span class="ngm">× 前回不正解</span>'; }
function kbScene(s) {
  var out = "", tb = null, ls = String(s).split("\n");
  var flush = function () {
    if (!tb) return;
    if (tb[0].length > 5) out += '<p class="note swp">表は横に動かせます →</p>';
    out += '<div class="tw"><table class="sc"><tr>' + tb[0].map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join("") + '</tr>' + tb.slice(1).map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join("") + '</tr>'; }).join("") + '</table></div>';
    tb = null;
  };
  ls.forEach(function (l) {
    if (l.charAt(0) === "|") { (tb || (tb = [])).push(l.replace(/^\||\|$/g, "").split("|")); return; }
    flush(); if (!l) return;
    if (/^\[.+\]$/.test(l)) out += '<p class="sch">' + esc(l.slice(1, -1)) + '</p>';
    else if (/^・/.test(l)) out += '<p class="sci">' + esc(l) + '</p>';
    else if (/^(\d+\.|（[一二三四五六七八九]）)/.test(l)) out += '<p class="sci w">' + esc(l) + '</p>';
    else out += '<p>' + esc(l) + '</p>';
  });
  flush(); return '<div class="box scene">' + out + '</div>';
}
function kamokuB() {
  if (VP) { stopSpeech(); VP = null; }
  view = "kb"; BP = null;
  $("no").textContent = "科目B演習（全" + QB.length + "問）"; $("sc").textContent = "";
  var tot = 0, ok = 0; QB.forEach(function (q) { if (QS[q.id]) { tot++; if (QL[q.id]) ok++; } });
  var h = '<p>会社の状況説明（事例）を読んで答える問題です。本文の決まりや数字を、設問にあてはめて考えます。問題はすべてこのアプリ用のオリジナルです。</p>';
  h += '<p class="note">解いた問題 ' + tot + ' / ' + QB.length + '問・前回正解 ' + ok + '問・前回不正解 ' + (tot - ok) + '問</p><h2>テーマ</h2>';
  kbThemes().forEach(function (t, i) {
    var a = QB.filter(function (q) { return q.th === t; }), s = a.filter(function (q) { return QS[q.id]; }).length, m = a.filter(function (q) { return QL[q.id] === false; }).length;
    h += '<label class="row"><input type="checkbox" data-bt="' + i + '"' + (KB.th[t] !== false ? ' checked' : '') + '>' + esc(t) + ' <span>' + a.length + '問・解答済 ' + s + (m ? '・前回不正解 ' + m : '') + '</span></label>';
  });
  h += '<h2>出し方</h2>' + [["new", "まだ解いていない問題から順に（解き終えたら回数が少ない順）"], ["miss", "前回まちがえた問題だけ"], ["fav", "お気に入りの問題だけ（" + QB.filter(function (q) { return QFAV[q.id]; }).length + "問）"], ["rand", "すべてからランダム"]].map(function (x) { return '<label class="row"><input type="radio" name="bm" value="' + x[0] + '"' + (KB.mode === x[0] ? ' checked' : '') + '>' + x[1] + '</label>'; }).join("");
  h += '<p class="row">1回の問題数 <select id="bsize"><option value="1">1問</option><option value="3">3問</option><option value="5">5問</option></select></p>';
  h += '<p class="count" id="bcnt"></p><button class="btn" id="bgo">始める</button><button class="btn alt" id="bback">ホームへ</button>';
  h += '<h2>事例を選んで解く</h2>' + QB.map(function (q, i) { return '<button class="drow" data-bq="' + i + '"><span class="dt">' + (QFAV[q.id] ? '<span class="fv" aria-label="お気に入り">★</span> ' : '') + esc(q.ti) + '</span><span class="dk">' + esc(q.th) + '・' + qStat(q) + '</span></button>'; }).join("");
  $("box").innerHTML = h;
  var T = kbThemes(), cntB = function () { var n = kbPool().length; $("bcnt").textContent = "条件に合う問題：" + n + "問"; $("bgo").disabled = !n; };
  $("box").querySelectorAll("input[data-bt]").forEach(function (c) { c.onchange = function () { KB.th[T[+c.dataset.bt]] = c.checked; LS.set("kb", KB); cntB(); }; });
  $("box").querySelectorAll("input[name=bm]").forEach(function (r) { r.onchange = function () { KB.mode = r.value; LS.set("kb", KB); cntB(); }; });
  $("bsize").value = KB.size; $("bsize").onchange = function () { KB.size = this.value; LS.set("kb", KB); };
  $("bgo").onclick = function () { kbStart(); }; $("bback").onclick = home;
  $("box").querySelectorAll("[data-bq]").forEach(function (b) { b.onclick = function () { RETS = []; BL = [QB[+b.dataset.bq]]; BI = 0; BR = 0; BW = []; kbShow(); }; });
  cntB(); scrollTo(0, 0);
}
function lessSeen(a) { return shuf(a).sort(function (x, y) { return (QS[x.id] || 0) - (QS[y.id] || 0); }); }
function kbStart(pool) {
  BP = pool || null; RETS = [];
  var p = pool || kbPool(); if (!p.length) return;
  p = KB.mode === "rand" && !pool ? shuf(p) : lessSeen(p);
  BL = shuf(p.slice(0, +KB.size)); BI = 0; BR = 0; BW = []; kbShow();
}
function kbShow() {
  view = "kbq"; BDONE = false;
  var q = BL[BI];
  $("no").textContent = "科目B 問 " + (BI + 1) + " / " + BL.length; $("sc").textContent = "正解 " + BR;
  var h = '<p class="ch">' + esc(q.th) + '：' + esc(q.ti) + (QS[q.id] ? '（解いた回数 ' + QS[q.id] + '回・前回 ' + (QL[q.id] ? '正解' : '不正解') + '）' : '') + '</p>' + kbScene(q.s);
  h += '<p class="q kq sq"><span class="fmt">設問</span>' + esc(q.q) + '</p>';
  q.c.forEach(function (c, i) { h += '<button class="opt" data-i="' + i + '"><b>' + KANA[i] + '</b>　' + esc(c) + '</button>'; });
  h += '<div id="fb"><button class="btn alt" id="idk">わからない</button></div><button class="btn alt" id="quit">' + (RETS.length ? '用語の解説に戻る' : 'やめる') + '</button>';
  $("box").innerHTML = h;
  $("box").querySelectorAll(".opt").forEach(function (b) { b.onclick = function () { kbAnswer(q, +b.dataset.i); }; });
  $("idk").onclick = function () { kbAnswer(q, -1); }; $("quit").onclick = RETS.length ? retBack : kamokuB;
  scrollTo(0, 0);
}
function kbExplain(q, i) {
  var u = {}, h = '<h2>解説</h2><div class="box">' + q.x.map(function (l) { return '<p>' + linkify(l, null, u) + '</p>'; }).join("") + '</div>';
  return h + qTail(q, "情報セキュリティマネジメント試験の勉強中です。次の科目Bの事例問題について、本文のどこに注目すればよいか、正解の理由、ほかの選択肢が誤りである理由を、初心者にもわかるように説明してください。\n\n【事例】" + q.s + "\n\n【設問】" + q.q + "\n" + q.c.map(function (c, k) { return KANA[k] + "　" + c; }).join("\n") + "\n\n【正解】" + KANA[q.a] + "\n【自分の答え】" + (i >= 0 ? KANA[i] : "わからなかった"));
}
function kbAnswer(q, i) {
  if (BDONE) return; BDONE = true;
  var ok = i === q.a;
  qRec(q.id, ok); touch();
  if (ok) BR++; else BW.push(q);
  $("sc").textContent = "正解 " + BR;
  markOpts(q.a, i);
  $("fb").innerHTML = '<p class="res ' + (ok ? 'ok">○ 正解' : 'ng">× 不正解') + '　正解は ' + KANA[q.a] + '</p>' + qDue(q.id) + kbExplain(q, i) + '<button class="btn" id="next">' + (BI + 1 < BL.length ? "次の問題" : RETS.length ? "用語の解説に戻る" : "結果を見る") + '</button>';
  seeRes(); $("next").onclick = function () { BI++; BI < BL.length ? kbShow() : kbResult(); };
}
function kbResult() {
  if (RETS.length) { retBack(); return; }
  view = "kbres"; $("no").textContent = "科目B 結果"; $("sc").textContent = "";
  var h = '<p class="score">' + BR + ' / ' + BL.length + '</p><p>正答率 ' + Math.round(BR / BL.length * 100) + '%</p>';
  if (BW.length) h += '<h2>まちがえた問題</h2><dl>' + BW.map(function (q) { return '<dt>' + esc(q.ti) + '</dt><dd>' + esc(q.th) + '</dd>'; }).join("") + '</dl>';
  h += rvMore() + '<button class="btn" id="bagain">続けて解く</button><button class="btn alt" id="bmenu">科目Bのメニューへ</button><button class="btn alt" id="home">ホームへ</button>';
  $("box").innerHTML = h;
  $("bagain").onclick = function () { BP || kbPool().length ? kbStart(BP) : kamokuB(); }; $("bmenu").onclick = kamokuB; $("home").onclick = home;
  scrollTo(0, 0);
}

/* ---------- 模擬試験（60問・120分／30問・60分） ----------
   途中の状態は端末内の "mock" に保存（同期しない）。時間は問題の画面を表示している間だけ進む。
   MK = {t:開始時刻, a:[[id, 選択肢の並び]…], b:[id…], ans:{id:選んだ選択肢（元の番号）}, fl:{id:1}, i:表示中の問題, el:経過ミリ秒, m:制限時間（分。ないものは120）}
   採点後は、結果を mock=[{t, a, an, b, bn, min, lm:制限時間（分）, un, to, ch:{章:[正解,問題数]}, th:{テーマ:[正解,問題数]}}] として記録し、端末間で合わせる */
var MKA = { 1: 8, 2: 7, 3: 7, 4: 6, 5: 5, 6: 5, 7: 4, 8: 3, 9: 3 }, MKN = 48, MKB = 12;
var MKS = { full: { a: 48, b: 12, m: 120, n: "60問・120分（本番と同じ）" }, half: { a: 24, b: 6, m: 60, n: "30問・60分（本番の半分）" } };
function mLim(m) { return (m.m || 120) * 60000; }
var MK = LS.get("mock", null), MTICK = 0, MOPEN = false;
function qById(id) { var L = id.slice(0, 2) === "b-" ? QB : QA; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }
function isB(q) { return q.id.slice(0, 2) === "b-"; }
function mockReady() { return QA.length >= MKN && QB.length >= MKB; }
function mockIds(m) { return m.a.map(function (x) { return x[0]; }).concat(m.b); }
function mockOk(m) {
  try { return m.a.every(function (x) { var q = qById(x[0]); return q && q.c.length === x[1].length; }) && m.b.every(function (id) { return qById(id); }); } catch (e) { return false; }
}
function mockSave() { LS.set("mock", MK); }
function mmss(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
function mockHome() { return MK && mockOk(MK) ? '模擬試験を再開（残り' + Math.ceil((mLim(MK) - MK.el) / 60000) + '分）' : '模擬試験（60問／30問）'; }
function mockMenu() {
  if (VP) { stopSpeech(); VP = null; }
  view = "mockmenu"; $("no").textContent = "模擬試験"; $("sc").textContent = "";
  if (MK && !mockOk(MK)) { MK = null; LS.set("mock", null); toast("教材が更新されたため、途中の模擬試験は続けられなくなりました"); }
  var last = LS.get("mocklast", null); if (last && !mockOk(last)) last = null;
  var h = '<p>本番の形式で、科目Aと科目Bを続けて解きます。採点のあとに、分野ごとの弱点と全問の解説が見られます。</p>';
  h += '<ul class="pl"><li>どの問題からでも解けて、答えは採点するまで何度でも変えられます。</li><li>解いている間は、正解も解説も出ません。</li><li>途中でやめても、この端末に保存されます。時間は、問題の画面を開いている間だけ進みます。</li><li>時間がたつと、そこまでの答えで自動的に採点します。</li><li>まだ解いていない問題を優先して選びます。</li></ul>';
  var kd = LS.get("mockkind", "full"), kinds = '<div role="radiogroup" aria-label="模擬試験の種類">' + Object.keys(MKS).map(function (k) { var x = MKS[k]; return '<label class="row"><input type="radio" name="mk" value="' + k + '"' + (kd === k ? ' checked' : '') + '>' + x.n + ' <span>科目A ' + x.a + '問・科目B ' + x.b + '問</span></label>'; }).join("") + '</div>';
  if (MK) {
    h += '<div class="box"><p><b>途中の模擬試験があります</b></p><p>' + fmtTime(MK.t) + ' 開始・' + MKS[MK.m === 60 ? 'half' : 'full'].n.split('（')[0] + '・解答済 ' + Object.keys(MK.ans).length + ' / ' + mockIds(MK).length + '問・残り ' + mmss(mLim(MK) - MK.el) + '</p></div>';
    h += '<button class="btn" id="mres">再開する</button><button class="btn danger" id="mdel">やめて新しく始める</button><div id="mdc" hidden class="box"><p>途中の答えは消えます。よろしいですか。</p>' + kinds + '<button class="btn danger" id="mdy">消して新しく始める</button><button class="btn alt" id="mdn">戻る</button></div>';
  } else h += '<h2>種類</h2>' + kinds + '<button class="btn" id="mgo">始める</button>';
  if (last) h += '<button class="btn alt" id="mlast">前回の結果と解説（' + fmtTime(last.end) + '）</button>';
  h += '<button class="btn alt" id="mback">ホームへ</button>' + mockHist();
  $("box").innerHTML = h;
  $("box").querySelectorAll("input[name=mk]").forEach(function (x) { x.onchange = function () { LS.set("mockkind", x.value); }; });
  if ($("mgo")) $("mgo").onclick = mockStart;
  if ($("mres")) { $("mres").onclick = function () { mockShow(MK.i); }; $("mdel").onclick = function () { $("mdc").hidden = false; }; $("mdn").onclick = function () { $("mdc").hidden = true; }; $("mdy").onclick = mockStart; }
  if ($("mlast")) $("mlast").onclick = function () { mockResult(last); };
  $("mback").onclick = home; scrollTo(0, 0);
}
function mockPts(m) { return Math.round((m.a + m.b) / (m.an + m.bn) * 1000); }
function mockHist() {
  if (!MOCKS.length) return '';
  return '<h2>これまでの模擬試験</h2><div class="tw"><table class="sc"><tr><th scope="col">日時</th><th scope="col">目安の点</th><th scope="col">科目A</th><th scope="col">科目B</th><th scope="col">時間</th></tr>' + MOCKS.map(function (m) { return '<tr><td>' + fmtTime(m.t) + '</td><td>' + mockPts(m) + '点</td><td>' + m.a + ' / ' + m.an + '</td><td>' + m.b + ' / ' + m.bn + '</td><td>' + (m.to ? '時間切れ' : m.min + '分') + ' / ' + (m.lm || 120) + '分' + '</td></tr>'; }).join("") + '</table></div>';
}
function mockStart() {
  var kind = MKS[LS.get("mockkind", "full")] || MKS.full, NA = kind.a, NB = kind.b, a = [], used = {}, cn = {}, rest = NA, odd = [];
  Object.keys(MKA).forEach(function (k) { var x = MKA[k] * NA / MKN; cn[k] = Math.floor(x); rest -= cn[k]; if (x > cn[k]) odd.push(k); });
  shuf(odd).slice(0, rest).forEach(function (k) { cn[k]++; });   // 半端が出た章は、増やす章を毎回くじ引きで決める
  Object.keys(cn).forEach(function (k) { lessSeen(QA.filter(function (q) { return String(q.ch) === k; })).slice(0, cn[k]).forEach(function (q) { a.push(q); used[q.id] = 1; }); });
  if (a.length < NA) a = a.concat(lessSeen(QA.filter(function (q) { return !used[q.id]; })).slice(0, NA - a.length));
  var b = [], T = kbThemes(), n = Math.floor(NB / T.length);
  T.forEach(function (t) { b = b.concat(lessSeen(QB.filter(function (q) { return q.th === t; })).slice(0, n)); });
  if (b.length < NB) b = b.concat(lessSeen(QB.filter(function (q) { return b.indexOf(q) < 0; })).slice(0, NB - b.length));
  MK = { t: now(), a: shuf(a).map(function (q) { return [q.id, shuf(q.c.map(function (c, i) { return i; }))]; }), b: shuf(b).map(function (q) { return q.id; }), ans: {}, fl: {}, i: 0, el: 0, m: kind.m, sn: a.concat(b).filter(function (q) { return QS[q.id]; }).map(function (q) { return q.id; }) };
  MOPEN = false; mockSave(); mockShow(0);
}
function mockAt(m, i) { var A = i < m.a.length, q = qById(A ? m.a[i][0] : m.b[i - m.a.length]); return { q: q, ord: A ? m.a[i][1] : q.c.map(function (c, k) { return k; }) }; }
function mockGrid() {
  return '<div class="mg">' + mockIds(MK).map(function (id, i) {
    var an = MK.ans[id] != null, fl = MK.fl[id];
    return (i === 0 ? '<p>科目A</p>' : i === MK.a.length ? '<p>科目B</p>' : '') + '<button class="mn' + (an ? ' an' : '') + (fl ? ' fl' : '') + (i === MK.i ? ' cur' : '') + '" data-go="' + i + '" aria-label="問' + (i + 1) + ' ' + (an ? '解答済' : '未解答') + (fl ? ' 見直し' : '') + '">' + (i + 1) + '</button>';
  }).join("") + '</div><p class="note">色つき＝解答済み、右上の三角＝見直しの印</p>';
}
function mockSum() { var ids = mockIds(MK), n = Object.keys(MK.ans).length; return { n: n, all: ids.length, un: ids.length - n, fl: Object.keys(MK.fl).length }; }
function mockPanel() {
  var s = mockSum(); $("mgs").textContent = "問題一覧（解答済 " + s.n + " / " + s.all + "・見直し " + s.fl + "）"; $("mgb").innerHTML = mockGrid();
  $("mgb").querySelectorAll("[data-go]").forEach(function (b) { b.onclick = function () { mockShow(+b.dataset.go); }; });
}
function mockShow(i) {
  if (!MK || !mockOk(MK)) { mockMenu(); return; }
  view = "mock"; MTICK = now();
  var n = mockIds(MK).length; MK.i = i = Math.max(0, Math.min(n - 1, i)); mockSave();
  var x = mockAt(MK, i), q = x.q, B = isB(q);
  $("no").textContent = "科目" + (B ? "B" : "A") + "　問 " + (i + 1) + " / " + n;
  var h = B ? kbScene(q.s) + '<p class="q kq sq"><span class="fmt">設問</span>' + esc(q.q) + '</p>' : '<p class="q kq">' + esc(q.q).replace(/\n/g, "<br>") + '</p>';
  x.ord.forEach(function (o, k) { var on = MK.ans[q.id] === o; h += '<button class="opt' + (on ? ' sel' : '') + '" data-o="' + o + '" aria-pressed="' + on + '"><b>' + KANA[k] + '</b>　' + esc(q.c[o]) + '</button>'; });
  h += '<div class="mnav"><button class="btn alt" id="mprev"' + (i ? '' : ' disabled') + '>← 前へ</button><button class="btn alt flg" id="mflag"></button><button class="btn" id="mnext">' + (i + 1 < n ? '次へ →' : '採点へ') + '</button></div>';
  h += '<details id="mgd"' + (MOPEN ? ' open' : '') + '><summary id="mgs"></summary><div id="mgb"></div></details>';
  h += '<button class="btn alt" id="mfin">採点へ進む</button><button class="btn alt" id="mpause">中断する</button>';
  $("box").innerHTML = h;
  $("box").querySelectorAll(".opt").forEach(function (b) { b.onclick = function () {
    MK.ans[q.id] = +b.dataset.o; mockSave();
    $("box").querySelectorAll(".opt").forEach(function (c) { c.classList.toggle("sel", c === b); c.setAttribute("aria-pressed", c === b); });
    mockPanel();
  }; });
  var fl = function () { var on = !!MK.fl[q.id]; $("mflag").textContent = on ? "見直しの印を外す" : "後で見直す"; $("mflag").classList.toggle("on", on); $("mflag").setAttribute("aria-pressed", on); };
  $("mflag").onclick = function () { if (MK.fl[q.id]) delete MK.fl[q.id]; else MK.fl[q.id] = 1; mockSave(); fl(); mockPanel(); };
  $("mprev").onclick = function () { mockShow(i - 1); };
  $("mnext").onclick = function () { i + 1 < n ? mockShow(i + 1) : mockConfirm(); };
  $("mgd").ontoggle = function () { MOPEN = this.open; };
  $("mfin").onclick = mockConfirm; $("mpause").onclick = function () { mockAdd(); view = "mockmenu"; mockSave(); mockMenu(); };
  fl(); mockPanel(); mockClock(); scrollTo(0, 0);
}
function mockConfirm() {
  view = "mock"; $("no").textContent = "採点の確認";
  var s = mockSum();
  $("box").innerHTML = '<p class="q">採点しますか</p><p>解答済 ' + s.n + ' / ' + s.all + '問' + (s.un ? '・<b class="err">未解答 ' + s.un + '問</b>' : '') + (s.fl ? '・見直しの印 ' + s.fl + '問' : '') + '</p><p class="note">未解答は不正解として採点します。採点すると答えは変えられません。</p><button class="btn" id="mdo">採点する</button><button class="btn alt" id="mret">問題に戻る</button><p id="mgs" class="note"></p><div id="mgb"></div>';
  $("mdo").onclick = function () { mockFinish(false); }; $("mret").onclick = function () { mockShow(MK.i); };
  mockPanel(); mockClock(); scrollTo(0, 0);
}
/* 経過時間：問題の画面が表示されている間だけ足す（端末のスリープや別アプリの間は進めない） */
function mockAdd() { if (!MK || view !== "mock") return; var t = now(), d = t - MTICK; MTICK = t; if (d > 0 && !document.hidden) MK.el += Math.min(d, 3000); }
function mockClock() { document.body.classList.toggle("mocking", view === "mock"); if (view !== "mock" || !MK) return; $("no").parentNode.style.top = $("top").offsetHeight + "px"; $("sc").textContent = "残り " + mmss(mLim(MK) - MK.el); }
var mockN = 0;
setInterval(function () {
  if (view === "mock" && MK) {
    var b = MK.el; mockAdd();
    if (mLim(MK) - b > 600000 && mLim(MK) - MK.el <= 600000) toast("残り10分です");
    if (++mockN % 5 === 0) mockSave();
    if (MK.el >= mLim(MK)) { mockFinish(true); return; }
  }
  mockClock();
}, 1000);
document.addEventListener("visibilitychange", function () { if (view === "mock" && MK) { if (document.hidden) mockSave(); else MTICK = now(); } });
window.addEventListener("pagehide", function () { if (view === "mock" && MK) { mockAdd(); mockSave(); } });
function mockFinish(to) {
  mockAdd(); if (!MK) return;
  if (!mockOk(MK)) { mockMenu(); return; }
  var m = MK, R = { t: now(), a: 0, an: m.a.length, b: 0, bn: m.b.length, min: Math.round(Math.min(m.el, mLim(m)) / 60000), lm: m.m || 120, un: 0, ch: {}, th: {} }, nw = [0, 0];
  if (to) R.to = 1;
  mockIds(m).forEach(function (id) {
    var q = qById(id), B = isB(q), an = m.ans[id], ok = an === q.a; if (m.sn && m.sn.indexOf(id) < 0) { nw[1]++; if (ok) nw[0]++; } var g = B ? R.th : R.ch, k = B ? q.th : q.ch, c = g[k] || (g[k] = [0, 0]);
    c[1]++; if (ok) { c[0]++; if (B) R.b++; else R.a++; }
    if (an == null) R.un++; else qRec(id, ok);
  });
  (P.mock || (P.mock = [])).push(R);
  if (m.sn) m.nw = nw; m.end = R.t; m.r = R; MK = null; LS.set("mock", null); LS.set("mocklast", m); touch();
  if (to) toast(R.lm + "分たったので採点しました");
  mockResult(m);
}
function mockResult(m) {
  view = "mockres"; mockClock(); $("no").textContent = "模擬試験の結果"; $("sc").textContent = "";
  var R = m.r, pts = mockPts(R), pct = function (c) { return Math.round(c[0] / c[1] * 100); };
  var h = '<p class="src">' + fmtTime(R.t) + '・かかった時間 ' + (R.to ? (R.lm || 120) + '分（時間切れ）' : R.min + '分') + (R.un ? '・未解答 ' + R.un + '問' : '') + '</p>';
  h += '<p class="score">' + pts + '<small> / 1000点（目安）</small></p><p class="res ' + (pts >= 600 ? 'ok">合格の目安（600点）に届いています' : 'ng">合格の目安（600点）まで、あと' + (600 - pts) + '点') + '</p>';
  h += '<div class="tiles two"><div class="tile"><span class="tl1">科目A</span><span class="tv">' + R.a + '<small> / ' + R.an + '問</small></span><span class="tl2">正答率 ' + pct([R.a, R.an]) + '%</span></div><div class="tile"><span class="tl1">科目B</span><span class="tv">' + R.b + '<small> / ' + R.bn + '問</small></span><span class="tl2">正答率 ' + pct([R.b, R.bn]) + '%</span></div></div>';
  h += '<p class="note">点数は「正解数 ÷ ' + (R.an + R.bn) + ' × 1000」で出した目安です。本番は問題ごとの難しさを考えた方式（IRT）で採点するので、同じ点になるとは限りません。</p>';
  if (m.nw && m.nw[1] < R.an + R.bn) h += '<div class="box"><p>' + (R.an + R.bn) + '問中 ' + (R.an + R.bn - m.nw[1]) + '問は、以前に解いたことがある問題です。' + (m.nw[1] ? '<b>初めて見る問題だけの正答率は ' + pct(m.nw) + '%</b>（' + m.nw[0] + ' / ' + m.nw[1] + '問）で、こちらのほうが本番の実力に近い数字です。' : '') + '</p></div>';
  var W = [];
  Object.keys(R.ch).forEach(function (k) { W.push({ nm: CH[k], k: k, c: R.ch[k] }); });
  Object.keys(R.th).forEach(function (k) { W.push({ nm: k, k: k, b: 1, c: R.th[k] }); });
  var tbl = function (ti, hd, a) { return '<h2>' + ti + '</h2><table class="dev br"><tr><td>' + hd + '</td><td>正解</td><td>正答率</td></tr>' + a.map(function (w) { return '<tr><td>' + esc(w.nm) + '</td><td>' + w.c[0] + ' / ' + w.c[1] + '</td><td><span class="bar"><i style="width:' + pct(w.c) + '%"></i></span>' + pct(w.c) + '%</td></tr>'; }).join("") + '</table>'; };
  var weak = W.filter(function (w) { return pct(w.c) < 60; }).sort(function (x, y) { return pct(x.c) - pct(y.c) || y.c[1] - x.c[1]; }).slice(0, 5);
  h += '<h2>弱点（正答率が60%未満の分野）</h2>' + (weak.length ? '<div class="wk">' + weak.map(function (w, i) { return '<div class="wkr"><span><b>' + esc(w.nm) + '</b><br><span class="src">科目' + (w.b ? 'B' : 'A') + '・' + w.c[1] + '問中 ' + w.c[0] + '問正解</span></span><button class="btn alt" data-mw="' + i + '">演習する</button></div>'; }).join("") + '</div><p class="note">' + (R.an + R.bn < 60 ? '30問版は1分野が1〜4問ほどなので、弱点は' : '1分野の問題数が少ないので、結果は') + '大まかな傾向として見てください。</p>' : '<p>60%未満の分野はありません。</p>');
  h += tbl("科目A（章ごと）", "章", W.filter(function (w) { return !w.b; })) + tbl("科目B（テーマごと）", "テーマ", W.filter(function (w) { return w.b; }));
  h += '<h2>全問の結果（タップすると解説）</h2>' + mockIds(m).map(function (id, i) {
    var q = qById(id), an = m.ans[id], ok = an === q.a;
    return '<button class="drow" data-rv="' + i + '"><span class="dt"><span class="' + (ok ? 'okm">○' : 'ngm">' + (an == null ? '－' : '×')) + '</span> 問' + (i + 1) + '　' + esc(isB(q) ? q.ti : secName(q.sec)) + '</span><span class="dk">' + esc(isB(q) ? q.th : q.q.length > 40 ? q.q.slice(0, 40) + "…" : q.q) + '</span></button>';
  }).join("");
  h += '<button class="btn" id="mmenu">模擬試験のメニューへ</button><button class="btn alt" id="home">ホームへ</button>';
  $("box").innerHTML = h;
  $("box").querySelectorAll("[data-mw]").forEach(function (b) { b.onclick = function () { var w = weak[+b.dataset.mw]; w.b ? kbStart(QB.filter(function (q) { return q.th === w.k; })) : kaStart(QA.filter(function (q) { return String(q.ch) === w.k; })); }; });
  $("box").querySelectorAll("[data-rv]").forEach(function (b) { b.onclick = function () { mockReview(m, +b.dataset.rv); }; });
  $("mmenu").onclick = mockMenu; $("home").onclick = home; scrollTo(0, 0);
}
function mockReview(m, i) {
  view = "mockrev";
  var n = mockIds(m).length, x = mockAt(m, i), q = x.q, B = isB(q), an = m.ans[q.id], pos = an == null ? -1 : x.ord.indexOf(an), good = x.ord.indexOf(q.a), ok = an === q.a;
  $("no").textContent = "解説　問 " + (i + 1) + " / " + n; $("sc").textContent = "";
  var h = '<p class="ch">' + (B ? esc(q.th) + '：' + esc(q.ti) : esc(CH[q.ch]) + ' ＞ ' + esc(secName(q.sec))) + '</p>' + (B ? kbScene(q.s) + '<p class="q kq sq"><span class="fmt">設問</span>' + esc(q.q) + '</p>' : '<p class="q kq">' + esc(q.q).replace(/\n/g, "<br>") + '</p>');
  x.ord.forEach(function (o, k) { h += '<button class="opt" disabled><b>' + KANA[k] + '</b>　' + esc(q.c[o]) + '</button>'; });
  h += '<p class="res ' + (ok ? 'ok">○ 正解' : an == null ? 'ng">未解答' : 'ng">× 不正解（自分の答え ' + KANA[pos] + '）') + '　正解は ' + KANA[good] + '</p>' + (B ? kbExplain(q, pos) : kaExplain(q, x.ord, pos));
  h += '<div class="mnav"><button class="btn alt" id="rprev"' + (i ? '' : ' disabled') + '>← 前へ</button><button class="btn alt" id="rlist">結果に戻る</button><button class="btn alt" id="rnext"' + (i + 1 < n ? '' : ' disabled') + '>次へ →</button></div>';
  $("box").innerHTML = h; markOpts(good, pos);
  $("rprev").onclick = function () { mockReview(m, i - 1); }; $("rnext").onclick = function () { mockReview(m, i + 1); }; $("rlist").onclick = function () { mockResult(m); };
  scrollTo(0, 0);
}

/* ---------- 用語の解説から、その用語が出る問題を解く ----------
   解く前の画面をそのまま取っておき、解き終わったら元の画面と用語の解説に戻す */
var RETS = [];
function buildTQ() {   // TQ[用語id] = 問題idの一覧（関係する用語に挙げた問題を先に、文中に出てくるだけの問題を後に）
  TQ = {}; var add = function (t, id) { var a = TQ[t] || (TQ[t] = []); if (a.indexOf(id) < 0) a.push(id); }, all = QA.concat(QB);
  all.forEach(function (q) { (q.t || []).forEach(function (t) { add(t, q.id); }); });
  if (LINKRE) all.forEach(function (q) { var m, tx = [q.s || "", q.q].concat(q.c).join("\n"); LINKRE.lastIndex = 0; while ((m = LINKRE.exec(tx))) if (ALIAS[m[0]]) add(ALIAS[m[0]], q.id); });
}
function tqList(id, n) {
  var a = TQ[id] || []; if (!a.length) return '';
  return '<h2>この用語が出る問題（' + a.length + '問）</h2>' + a.slice(0, n).map(function (k) {
    var q = qById(k), B = isB(q), tx = B ? q.ti : q.q.replace(/\n/g, " ");
    return '<button class="drow" data-tq="' + k + '"><span class="dt sm">' + (QFAV[k] ? '<span class="fv" aria-label="お気に入り">★</span> ' : '') + esc(tx.length > 60 ? tx.slice(0, 60) + "…" : tx) + '</span><span class="dk">科目' + (B ? 'B' : 'A') + '・' + qStat(q) + '</span></button>';
  }).join("") + (a.length > n ? '<button class="btn alt" id="tqmore">さらに表示（残り ' + (a.length - n) + '問）</button>' : '');
}
function tqWire(id) {
  var w = $("tqs"); if (!w) return;
  w.querySelectorAll("[data-tq]").forEach(function (b) { b.onclick = function () { peek(b.dataset.tq, id); }; });
  if ($("tqmore")) $("tqmore").onclick = function () { w.innerHTML = tqList(id, 999); tqWire(id); };
}
function peek(qid, term) {
  var q = qById(qid); if (!q) return;
  var o = { v: view, no: $("no").textContent, sc: $("sc").textContent, y: window.scrollY, kids: [].slice.call($("box").childNodes), term: term, s: [KL, KI, KR, KW, KDONE, KP, BL, BI, BR, BW, BDONE, BP] };
  closeTerm(); o.kids.forEach(function (n) { n.remove(); });
  RETS.push(o);
  if (isB(q)) { BL = [q]; BI = 0; BR = 0; BW = []; kbShow(); } else { KL = [q]; KI = 0; KR = 0; KW = []; kaShow(); }
}
function retBack() {
  var o = RETS.pop(), s = o.s; KL = s[0]; KI = s[1]; KR = s[2]; KW = s[3]; KDONE = s[4]; KP = s[5]; BL = s[6]; BI = s[7]; BR = s[8]; BW = s[9]; BDONE = s[10]; BP = s[11];
  if (o.v === "home") home();
  else { view = o.v; $("no").textContent = o.no; $("sc").textContent = o.sc; $("box").innerHTML = ""; o.kids.forEach(function (n) { $("box").appendChild(n); }); }
  scrollTo(0, o.y); openTerm(o.term);
}

/* ---------- 「Claudeに質問」：質問文をコピーして、Claudeのアプリに貼り付けて使う ---------- */
function kaAskText(q, ord, i) {
  return "情報セキュリティマネジメント試験の勉強中です。次の4択問題について、正解の理由と、ほかの選択肢が誤りである理由を、初心者にもわかるように説明してください。\n\n【問題】" + q.q + "\n" + ord.map(function (o, k) { return KANA[k] + "　" + q.c[o]; }).join("\n") + "\n\n【正解】" + KANA[ord.indexOf(q.a)] + "\n【自分の答え】" + (i >= 0 ? KANA[i] : "わからなかった");
}
function termAskText(t) {
  return "情報セキュリティマネジメント試験の勉強中です。「" + t.term + "」について、意味、具体例、試験で問われやすい点、混同しやすい用語との違いを、初心者にもわかるように説明してください。\n（教材での説明：" + t.mean + "）";
}
function askBtn(text) { return '<div class="ask"><button class="btn alt" data-ask="' + esc(text) + '">Claudeに質問する文をコピー</button><p class="note">コピーした文を、Claudeのアプリやサイト（無料プランで可）に貼り付けて送ると、詳しく質問できます。このアプリからClaudeには何も送りません。</p></div>'; }
function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  return new Promise(function (res, rej) {
    var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) { } ta.remove(); ok ? res() : rej();
  });
}
function wireAsk() {}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-ask]"); if (!b) return;
  copyText(b.dataset.ask).then(function () { toast("コピーしました。Claudeに貼り付けて送ってください"); }, function () {
    var w = b.parentNode, ta = w.querySelector("textarea");
    if (!ta) { ta = document.createElement("textarea"); ta.rows = 6; ta.readOnly = true; w.appendChild(ta); }
    ta.value = b.dataset.ask; ta.focus(); ta.select();
    toast("自動でコピーできませんでした。下の文を選んでコピーしてください");
  });
});

/* ---------- 用語辞典 ---------- */
/* 用語名（かっこ内の別名も含む）を本文中から見つけてリンクにする */
var LINKRE = null, ALIAS = {};
/* 一般的すぎてリンクすると読みにくくなる語 */
var LINKSTOP = ["サーバ", "データ", "ファイル", "ネットワーク", "パスワード", "ログ", "システム", "情報", "認証", "利用者", "プログラム", "ソフトウェア", "コンピュータ", "セキュリティ", "攻撃", "管理者", "アクセス", "メール", "インターネット"];
/* 穴埋め：ほかの用語の解説文に出てくる用語を〇〇で隠す（材料がない用語は教材の〇〇文を使う） */
var CLZ = {};
function termNames(t) {
  var n = [t.term], m = t.term.match(/^(.+?)（(.+)）$/);
  if (m) { n.push(m[1]); m[2].split(/[、・，,]/).forEach(function (x) { n.push(x); }); }
  return n.map(function (x) { return x.trim(); });
}
function buildCloze() {
  CLZ = {}; var al = {}, list = [], own = {};
  TERMS.forEach(function (t) {
    own[t.id] = termNames(t).filter(function (x) { return x.length >= 2; });
    own[t.id].forEach(function (x) { if ((x.length < 3 && !/^[A-Za-z]{3,}$/.test(x)) || al[x] || LINKSTOP.indexOf(x) >= 0) return; al[x] = t.id; list.push(x); });
  });
  if (!list.length) return;
  list.sort(function (a, b) { return b.length - a.length; });
  var B = "(?<![A-Za-z0-9ァ-ヺー])", A = "(?![A-Za-z0-9ァ-ヺー])", re;
  try { re = new RegExp(B + "(?:" + list.map(reEsc).join("|") + ")" + A, "g"); } catch (e) { return; }
  TERMS.forEach(function (t) {
    var x = EX[t.id]; if (!x) return;
    [x.short].concat(x.points || [], x.example ? [x.example] : [], x.measures || []).forEach(function (txt) {
      String(txt || "").split(/(?<=。)/).forEach(function (snt) {
        if (snt.length < 15) return;
        var ids = {}, m; re.lastIndex = 0;
        while ((m = re.exec(snt))) ids[al[m[0]]] = 1;
        Object.keys(ids).forEach(function (id) {
          if (id === t.id) return;
          var hide = own[id].slice().sort(function (a, b) { return b.length - a.length; }).map(reEsc).join("|"), out;
          try { out = snt.replace(new RegExp(B + "(?:" + hide + ")" + A, "g"), "〇〇"); } catch (e) { return; }
          if (out.indexOf("〇〇") < 0 || out.replace(/〇〇/g, "").length < 24 || /^(この|その|これ|それ|ここ|そこ|こう|そう|同様|また|ただし|一方)/.test(out)) return;
          (CLZ[id] || (CLZ[id] = [])).push({ s: out.trim(), from: t.id });
        });
      });
    });
  });
  TERMS.forEach(function (t) { if (!CLZ[t.id] && t.cloze && t.cloze.indexOf("〇〇") >= 0) CLZ[t.id] = [{ s: t.cloze, from: null }]; });
}
function reEsc(x) { return x.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"); }
function buildLinks() {
  ALIAS = {}; var al = [];
  TERMS.forEach(function (t) {
    var names = [t.term], m = t.term.match(/^(.+?)（(.+)）$/);
    if (m) { names.push(m[1]); m[2].split(/[、・，,]/).forEach(function (x) { names.push(x); }); }
    names.forEach(function (n) {
      n = n.trim();
      if (n.length < 2 || ALIAS[n] || /^[A-Za-z0-9]{1,2}$/.test(n) || LINKSTOP.indexOf(n) >= 0) return;
      ALIAS[n] = t.id; al.push(n);
    });
  });
  al.sort(function (a, b) { return b.length - a.length; });
  try { LINKRE = al.length ? new RegExp("(?<![A-Za-z0-9ァ-ヺー])(?:" + al.map(reEsc).join("|") + ")(?![A-Za-z0-9ァ-ヺー])", "g") : null; }
  catch (e) { LINKRE = null; }
}
function linkify(s, self, used) {
  s = String(s); if (!LINKRE) return esc(s);
  var out = "", last = 0, m; LINKRE.lastIndex = 0;
  while ((m = LINKRE.exec(s))) {
    var id = ALIAS[m[0]];
    out += esc(s.slice(last, m.index));
    if (id && id !== self && !used[id]) { used[id] = 1; out += '<a href="#" class="tl" data-id="' + id + '">' + esc(m[0]) + '</a>'; }
    else out += esc(m[0]);
    last = m.index + m[0].length;
  }
  return out + esc(s.slice(last));
}
function tlink(t) { return '<a href="#" class="tl" data-id="' + t.id + '">' + esc(t.term) + '</a>'; }
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("[data-id].tl, [data-dict]");
  if (!a) return;
  e.preventDefault(); openTerm(a.dataset.id || a.dataset.dict);
});

/* 一覧（検索） */
var DQ = { q: "", ch: "", imp: "", ex: false, fav: false, memo: false, n: 60 };
function normQ(s) {
  return String(s).toLowerCase().replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); })
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[\s　]/g, "");
}
function dict() {
  if (VP) { stopSpeech(); VP = null; }
  view = "dict";
  $("no").textContent = "用語辞典（全" + TERMS.length + "語・解説 " + Object.keys(EX).length + "語）"; $("sc").textContent = "";
  var h = '<input type="text" id="dq" placeholder="用語・略語・意味・メモで検索（例：XSS、ぼっと、きょうい）" aria-label="検索" value="' + esc(DQ.q) + '">';
  h += '<p class="row"><select id="dch"><option value="">すべての章</option>' + Object.keys(CH).map(function (k) { return '<option value="' + esc(k) + '">' + esc(CH[k]) + '</option>'; }).join("") + '</select> ';
  h += '<select id="dimp"><option value="">重要度すべて</option><option value="2">◎ 最重要だけ</option><option value="1">◎と○</option></select></p>';
  h += '<div class="chips"><label><input type="checkbox" id="dfav"' + (DQ.fav ? " checked" : "") + '>★ お気に入りだけ（' + Object.keys(FAV).length + '）</label><label><input type="checkbox" id="dmemo"' + (DQ.memo ? " checked" : "") + '>メモがある用語だけ（' + Object.keys(MEMO).length + '）</label></div>';
  h += '<p class="count" id="dcnt"></p><div id="dlist"></div><button class="btn" id="dback">メニューへ戻る</button>';
  $("box").innerHTML = h;
  $("dch").value = DQ.ch; $("dimp").value = DQ.imp;
  $("dq").oninput = function () { DQ.q = this.value; DQ.n = 60; dlist(); };
  $("dch").onchange = function () { DQ.ch = this.value; DQ.n = 60; dlist(); };
  $("dimp").onchange = function () { DQ.imp = this.value; DQ.n = 60; dlist(); };
  $("dfav").onchange = function () { DQ.fav = this.checked; DQ.n = 60; dlist(); };
  $("dmemo").onchange = function () { DQ.memo = this.checked; DQ.n = 60; dlist(); };
  $("dback").onclick = home;
  dlist(); scrollTo(0, 0);
}
function dlist() {
  var q = normQ(DQ.q), res = [];
  TERMS.forEach(function (t) {
    if (DQ.ch && String(t.ch) !== DQ.ch) return;
    if (DQ.imp && t.imp < +DQ.imp) return;
    if (DQ.fav && !FAV[t.id]) return;
    if (DQ.memo && !MEMO[t.id]) return;
    var score = 0;
    if (q) {
      var name = normQ(t.term), ab = abbrs(t.term).map(function (k) { return normQ(AB[k]); }).join(" "), ym = YM[t.id] || [];
      if (name.indexOf(q) === 0 || ym.some(function (y) { return y.indexOf(q) === 0; })) score = 3; else if (name.indexOf(q) >= 0 || ym.some(function (y) { return y.indexOf(q) >= 0; })) score = 2;
      else if (normQ(t.key + t.mean + ab + (EX[t.id] ? EX[t.id].short : "") + (MEMO[t.id] || "")).indexOf(q) >= 0) score = 1;
      else return;
    }
    res.push([score, t]);
  });
  res.sort(function (a, b) { return b[0] - a[0]; });
  $("dcnt").textContent = res.length + "語";
  var h = '';
  res.slice(0, DQ.n).forEach(function (r) {
    var t = r[1];
    h += '<button class="drow" data-dict="' + t.id + '"><span class="dt">' + (FAV[t.id] ? '<span class="fv" aria-label="お気に入り">★</span> ' : '') + star(t) + esc(t.term) + (MEMO[t.id] ? ' <span class="badge mb">メモ</span>' : '') + '</span><span class="dk">' + esc(t.key) + '</span></button>';
  });
  if (res.length > DQ.n) h += '<button class="btn alt" id="dmore">さらに表示（残り ' + (res.length - DQ.n) + '語）</button>';
  $("dlist").innerHTML = h;
  if ($("dmore")) $("dmore").onclick = function () { DQ.n += 100; dlist(); };
}

/* 詳細（画面の上に重ねて表示。閉じると元の画面に戻る） */
var DS = [];
function openTerm(id) {
  if (!BYID[id]) return;
  if (DS[DS.length - 1] === id) return;
  DS.push(id);
  try { history.pushState({ sgdict: DS.length }, ""); } catch (e) { }
  renderTerm();
}
function closeTerm() { var n = DS.length; if (!n) return; DS = []; renderTerm(); try { history.go(-n); } catch (e) { } }
/* 端末の「戻る」：履歴に1つだけ「つっかい棒」を置き、戻る操作でアプリの外に出ず、1つ前の画面に戻す */
var ARM = !!(history.state && history.state.sgtrap);
function arm() { if (ARM || DS.length) return; ARM = true; try { history.pushState({ sgtrap: 1 }, ""); } catch (e) { } }
document.addEventListener("click", arm, true); document.addEventListener("keydown", arm, true);
function goBack() {
  if (!META) return; if (view === "home") { toast("もう一度戻ると、アプリを閉じます"); return; }
  var b = ["quit", "mret", "mpause", "rlist", "mmenu", "kmenu", "bmenu"].map($).filter(function (x) { return x && $("box").contains(x); })[0];
  if (VP) { stopSpeech(); VP = null; home(); } else if (b) b.click(); else home();
  arm();
}
window.addEventListener("popstate", function (e) {
  if (DS.length) { DS.pop(); renderTerm(); return; }
  if (e.state && (e.state.sgtrap || e.state.sgdict)) return;   // 用語の解説を閉じたときの後始末
  ARM = false; goBack();
});
function renderTerm() {
  var ov = $("ov");
  if (!DS.length) { ov.hidden = true; document.body.classList.remove("ovon"); return; }
  var t = BYID[DS[DS.length - 1]], x = EX[t.id], used = {}, L = function (s) { return linkify(s, t.id, used); };
  var h = '<p class="ch">' + place(t) + '</p><h1 class="term">' + star(t) + esc(t.term) + '</h1>';
  h += '<p class="kw">' + esc(t.key) + '</p>' + favBtn(t.id);
  if (x) {
    h += '<div class="box short"><p>' + L(x.short) + '</p></div>';
    if (x.points && x.points.length) h += '<h2>ポイント</h2><ul class="pl">' + x.points.map(function (p) { return '<li>' + L(p) + '</li>'; }).join("") + '</ul>';
    if (x.example) h += '<h2>具体例</h2><div class="box"><p>' + L(x.example) + '</p></div>';
    if (x.measures && x.measures.length) h += '<h2>対策</h2><ul class="pl">' + x.measures.map(function (p) { return '<li>' + L(p) + '</li>'; }).join("") + '</ul>';
    if (x.diff && x.diff.length) {
      h += '<h2>似た用語との違い</h2><div class="box"><dl>';
      x.diff.forEach(function (d) { var o = null; TERMS.some(function (tt) { if (tt.term === d[0]) { o = tt; return true; } }); h += '<dt>' + (o ? tlink(o) : esc(d[0])) + '</dt><dd>' + L(d[1]) + '</dd>'; });
      h += '</dl></div>';
    }
    if (x.exam) h += '<h2>試験でのポイント</h2><div class="box exam"><p>' + L(x.exam) + '</p></div>';
    if (x.origin) h += '<h2>語源</h2><p>' + L(x.origin) + '</p>';
  } else {
    h += '<div class="box"><p>' + L(t.mean) + '</p></div><p class="note">詳しい解説は準備中です。</p>';
  }
  var a = abbrs(t.term + " " + t.mean);
  if (a.length) { h += '<h2>略語の正式な書き方</h2><div class="box"><dl>'; a.forEach(function (k) { h += '<dt>' + esc(k) + '</dt><dd>' + esc(AB[k]) + '</dd>'; }); h += '</dl></div>'; }
  h += '<div id="tqs">' + tqList(t.id, 5) + '</div>';
  var sib = TERMS.filter(function (o) { return o.sec === t.sec && o !== t; });
  if (sib.length) h += '<h2>同じ節（' + esc(META.sections[t.sec]) + '）の用語</h2><p class="sib">' + sib.map(function (o) { return star(o) + '<a href="#" class="tl" data-id="' + o.id + '">' + esc(o.term) + '</a>'; }).join("　") + '</p>';
  h += askBtn(termAskText(t));
  h += '<h2>自分のメモ</h2><textarea id="memo" class="memo" rows="3" placeholder="覚え方、間違えた理由、本のページなど（自動で保存・同期されます）" aria-label="メモ">' + esc(MEMO[t.id] || "") + '</textarea><p class="note" id="memomsg" role="status"></p>';
  h += '<h2>自分の記録</h2><p>解答 ' + (MS[t.id] || 0) + '回・間違い ' + (WW[t.id] || 0) + '回・次の復習 ' + esc(dueText(t.id)) + '</p>';
  var sp = [];
  if (x && x.src) { if (x.src.text) sp.push('テキスト ' + x.src.text); if (x.src.tettei) sp.push('徹底攻略 ' + x.src.tettei); }
  h += '<p class="src">出典：' + esc(bookLong(t.book)) + (sp.length ? '<br>参照ページ：' + esc(sp.join('／')) : '') + '</p>';
  $("ovbody").innerHTML = h; tqWire(t.id);
  var mt = null, mid = t.id, ta = $("memo"), saveMemo = function () { clearTimeout(mt); if (setMemo(mid, ta.value)) $("memomsg").textContent = "保存しました"; };
  ta.oninput = function () { $("memomsg").textContent = ""; clearTimeout(mt); mt = setTimeout(saveMemo, 1200); };
  ta.onblur = saveMemo;
  $("ovback").textContent = DS.length > 1 ? "← " + BYID[DS[DS.length - 2]].term : "← 戻る";
  ov.hidden = false; document.body.classList.add("ovon"); ov.scrollTop = 0;
}

/* ---------- 音声モード ---------- */
var V = LS.get("voice", { kind: "recall", rate: 1, gap: 4, rep: 1, order: "rand", num: "20", voice: "" });
function saveV() { LS.set("voice", V); }
function jaVoices() { return window.speechSynthesis ? speechSynthesis.getVoices().filter(function (v) { return /^ja/i.test(v.lang); }) : []; }
function fillVoices() {
  var sel = $("voice"); if (!sel) return;
  var vs = jaVoices(); sel.innerHTML = '<option value="">端末の標準</option>' + vs.map(function (v) { return '<option value="' + esc(v.name) + '">' + esc(v.name) + '</option>'; }).join("");
  sel.value = vs.some(function (v) { return v.name === V.voice; }) ? V.voice : "";
}
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = fillVoices;
var VP = null;
function pickVoice() { var vs = jaVoices(); return vs.filter(function (v) { return v.name === V.voice; })[0] || vs.filter(function (v) { return /Kyoko|O-ren|Otoya|Nanami|Haruka|Google/.test(v.name); })[0] || vs[0] || null; }
function sayOne(text, tok) {
  return new Promise(function (res) {
    if (!VP || tok !== VP.tok || !text) return res();
    var u = new SpeechSynthesisUtterance(text), v = pickVoice(), fin = false, end = function () { if (!fin) { fin = true; clearTimeout(t); res(); } };
    u.lang = "ja-JP"; if (v) u.voice = v; u.rate = V.rate; u.onend = end; u.onerror = end;
    var t = setTimeout(end, 4000 + text.length * 260 / V.rate);
    try { speechSynthesis.speak(u); } catch (e) { end(); }
  });
}
function say(text, tok) {
  var parts = String(text).replace(/〇〇/g, "なになに").split(/(?<=[。！？])/).filter(function (x) { return x.trim(); }), p = Promise.resolve();
  parts.forEach(function (x) { p = p.then(function () { return sayOne(x, tok); }); }); return p;
}
function wait(ms) { return new Promise(function (res) { var t = setTimeout(res, ms); if (VP) VP.timers.push(t); }); }
function spoken(q) { var a = abbrs(q.term); return q.term + (a.length ? "。" + a.map(function (k) { return AB[k].replace(/（[^）]*）/g, ""); }).join("。") : ""); }
function startVoice() {
  var p = pool("v"); if (!p.length) return;
  p = V.order === "seq" ? p.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }) : shuf(p);
  if (+V.num) p = p.slice(0, +V.num);
  VP = { list: p, i: 0, tok: 0, timers: [], paused: false, forgot: 0, marked: -1 };
  view = "voice";
  speechSynthesis.cancel();
  playItem();
}
function stopSpeech() { if (!VP) return; VP.tok++; VP.timers.forEach(clearTimeout); VP.timers = []; speechSynthesis.cancel(); }
function vRender(stage) {
  var q = VP.list[VP.i], recall = V.kind === "recall", showAns = !recall || stage >= 2;
  $("no").textContent = "音声 " + (VP.i + 1) + " / " + VP.list.length; $("sc").textContent = recall ? "思い出せなかった " + VP.forgot : "";
  var h = '<p class="ch">' + place(q) + '</p>';
  if (recall) {
    h += '<p class="q">' + esc(q.cloze || q.mean) + '</p>';
    h += '<p class="res ' + (showAns ? 'ok">答え：' + star(q) + esc(q.term) : '">' + (stage === 1 ? '思い出してください…' : '読み上げ中…')) + '</p>';
  } else {
    h += '<p class="q">' + star(q) + esc(q.term) + '</p><div class="box"><p>' + esc(q.mean) + '</p></div>';
  }
  h += '<div><button class="btn" id="vp">' + (VP.paused ? "再開" : "一時停止") + '</button><button class="btn alt" id="vprev"' + (VP.i ? '' : ' disabled') + '>前へ</button><button class="btn alt" id="vnext">次へ</button></div>';
  if (recall) h += '<button class="btn alt" id="vmiss"' + (VP.marked === VP.i ? ' disabled' : '') + '>' + (VP.marked === VP.i ? '復習に入れました' : '思い出せなかった（すぐ復習へ）') + '</button>';
  h += '<button class="btn alt" id="vq">終了してメニューへ</button><p class="note">スペースキーで一時停止／再開、左右の矢印キーで前・次へ。</p>';
  $("box").innerHTML = h;
  $("vp").onclick = function () { if (VP.paused) { VP.paused = false; playItem(); } else { VP.paused = true; stopSpeech(); vRender(stage); } };
  $("vprev").onclick = function () { go(-1); }; $("vnext").onclick = function () { go(1); };
  $("vq").onclick = function () { stopSpeech(); VP = null; home(); };
  if ($("vmiss")) $("vmiss").onclick = function () { if (VP.marked === VP.i) return; var r = mine(q.id); if (r.w == null) r.w = r.m || 0; r.w++; addMiss(q.id); srsSet(q.id, 0, now()); touch(); VP.marked = VP.i; VP.forgot++; vRender(stage); };
}
function go(d) { stopSpeech(); VP.i = Math.max(0, Math.min(VP.list.length - 1, VP.i + d)); VP.marked = -1; VP.paused = false; playItem(); }
function playItem() {
  stopSpeech(); var tok = VP.tok, q = VP.list[VP.i], n = 0;
  function alive() { return VP && tok === VP.tok; }
  function once() {
    if (V.kind === "recall") {
      vRender(0);
      return say(q.cloze || q.mean, tok).then(function () { if (!alive()) return; vRender(1); return wait(V.gap * 1000); }).then(function () { if (!alive()) return; vRender(2); return say(spoken(q), tok); });
    }
    vRender(0);
    return say(spoken(q), tok).then(function () { return wait(500); }).then(function () { return say(q.mean, tok); });
  }
  function loop() { return once().then(function () { if (!alive()) return; n++; if (n < V.rep) return wait(1000).then(loop); }); }
  loop().then(function () { return wait(1500); }).then(function () {
    if (!alive()) return;
    if (VP.i + 1 < VP.list.length) { VP.i++; VP.marked = -1; playItem(); }
    else {
      $("no").textContent = "音声 おわり";
      $("box").innerHTML = '<p class="score">' + VP.list.length + '語 聞きました</p>' + (V.kind === "recall" ? '<p>思い出せなかった用語：' + VP.forgot + '語（すぐ復習の対象にしました）</p>' : '') + '<button class="btn" id="again">もう一度最初から</button><button class="btn alt" id="home">メニューへ</button>';
      $("again").onclick = function () { VP.i = 0; VP.forgot = 0; playItem(); }; $("home").onclick = function () { VP = null; home(); };
    }
  });
}

/* ---------- 初回設定（GitHub接続） ---------- */
function setup(msg) {
  view = "setup";
  $("no").textContent = "はじめての設定"; $("sc").textContent = "";
  var h = '<p>教材データと学習記録は、あなたの<b>非公開リポジトリ</b>に保存します。この端末からそこを読み書きするために、GitHubの「アクセス用の鍵（トークン）」を1回だけ入力してください。</p>';
  h += '<h2>トークンの作り方</h2><ol class="steps">';
  h += '<li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHubのトークン作成画面</a>を開く（GitHubにログイン）</li>';
  h += '<li><b>Token name</b>：<code>SG Study</code>（端末名を付けてもよい）</li>';
  h += '<li><b>Expiration</b>：長めの期限を選ぶ（切れたら作り直して入れ直します）</li>';
  h += '<li><b>Repository access</b>：<b>Only select repositories</b> → <code>' + esc(cfg.repo || "sg-study-data") + '</code> だけを選ぶ</li>';
  h += '<li><b>Permissions</b> 欄で <b>Repositories</b> タブを選ぶ（Account タブは何も選ばない）</li>';
  h += '<li><b>＋ Add permissions</b> → <code>Contents</code> を検索してチェック → 一覧を閉じ、Contents の行の <b>Access</b> を <b>Read and write</b> に変える（Metadata は自動で入るのでそのまま）</li>';
  h += '<li>一番下の <b>Generate token</b> を押し、表示された <code>github_pat_…</code> をコピー</li></ol>';
  h += '<h2>接続先</h2>';
  h += '<label class="f" for="owner">GitHubのユーザー名</label><input type="text" id="owner" autocomplete="username" autocapitalize="off" spellcheck="false" value="' + esc(cfg.owner) + '">';
  h += '<label class="f" for="repo">データ用リポジトリ名</label><input type="text" id="repo" autocapitalize="off" spellcheck="false" value="' + esc(cfg.repo) + '">';
  h += '<label class="f" for="tok">トークン</label><input type="password" id="tok" name="sg-token" autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" placeholder="github_pat_…">';
  h += '<label class="f" for="texp">トークンの期限（任意。14日前にお知らせします）</label><input type="date" id="texp" value="' + esc(cfg.exp || "") + '"><br>';
  h += '<button class="btn" id="conn">接続して始める</button>' + (META ? '<button class="btn alt" id="sback">戻る</button>' : '') + '<p class="note" id="msg" role="status">' + esc(msg || "") + '</p>';
  h += '<p class="note">アプリの版：' + APP_VERSION + '</p>';
  h += '<p class="note">トークンはこの端末のブラウザの中だけに保存され、GitHub以外には送りません。このトークンでできるのは、選んだ1つのリポジトリのファイルの読み書きだけです。端末をなくしたときは、GitHubの設定画面でこのトークンを削除してください。</p>';
  $("box").innerHTML = h;
  $("conn").onclick = connect; if ($("sback")) $("sback").onclick = settings;
}
async function connect() {
  var owner = $("owner").value.trim(), repo = $("repo").value.trim(), tok = $("tok").value.trim(), exp = $("texp").value;
  var old = { owner: cfg.owner, repo: cfg.repo, token: cfg.token };
  if (!owner || !repo || (!tok && !cfg.token)) { $("msg").textContent = "3つとも入力してください。"; return; }
  cfg.owner = owner; cfg.repo = repo; if (tok) cfg.token = tok;
  $("msg").textContent = "接続を確認しています…"; $("conn").disabled = true;
  try {
    var r = await gh("");
    if (!r.ok) throw httpErr(r, "リポジトリの確認");
    var info = await r.json();
    if (info.permissions && !info.permissions.push) throw new Error("このトークンには書き込み権限がありません（Contents を Read and write に）");
    cfg.branch = info.default_branch || "main";
    await fetchContent();
    cfg.exp = exp; syncErr = null; warn("sync"); warn("exp"); keepStore();
    saveCfg();
    applyContent(await loadCached()); recompute(); home(); toast("接続しました"); sync();
  } catch (e) {
    cfg.owner = old.owner; cfg.repo = old.repo; cfg.token = old.token;
    var m = e.message || String(e);
    if (e instanceof TypeError) m = await netDiag(tok || cfg.token);
    $("msg").textContent = m; $("conn").disabled = false;
  }
}

/* 通信そのものが失敗したときの切り分け */
async function netDiag(tok) {
  if (/[^\x21-\x7e]/.test(tok)) return "トークンに使えない文字（空白や全角文字）が入っています。コピーし直して貼り付けてください。";
  try { await fetch(API + "/zen", { cache: "no-store" }); }
  catch (e) { return "GitHub（api.github.com）に接続できません。ネット接続、またはセキュリティソフト・ブラウザの拡張機能・会社や学校のネットワークがGitHubへの通信を止めていないか確認してください。"; }
  return "GitHubには届きましたが、認証付きの通信がブラウザに止められました（" + navigator.userAgent.replace(/^.*\) /, "") + "）。ブラウザの拡張機能（広告ブロックなど）を一時的に止めて、もう一度試してください。";
}

/* ---------- 設定 ---------- */
function settings() {
  if (VP) { stopSpeech(); VP = null; }
  if (!META) { setup(); return; }
  view = "settings";
  $("no").textContent = "設定・データ管理"; $("sc").textContent = "";
  var h = '';
  if (EMB) {
    h += '<p>これは<b>スタンドアロン版</b>です。ネットに接続せずに動き、記録はこのブラウザの中に保存されます。</p><p class="note">データの作成日時：' + fmtTime(EMB.built) + '（アプリ ' + esc(EMB.version || "") + '）</p>';
  } else {
    h += '<h2>同期</h2><p>状態：<span id="st"></span></p><button class="btn" id="syncnow">今すぐ同期</button><p class="note" id="syncmsg" role="status"></p>';
  }
  h += '<h2>この端末の名前</h2><input type="text" id="dname" value="' + esc(DEV.name) + '"><button class="btn alt" id="dsave">名前を保存</button>';
  h += '<h2>記録のある端末</h2><table class="dev">';
  devs().forEach(function (d) { var n = Object.keys(d.terms).reduce(function (a, k) { return a + (d.terms[k].s || 0); }, 0); h += '<tr><td>' + esc(d.dev === DEV.id ? DEV.name + "（この端末）" : d.name || d.dev) + '</td><td>解答 ' + n + '回</td><td>' + fmtTime(d.u) + '</td></tr>'; });
  h += '</table>';
  if (!EMB) {
    h += '<h2>教材データ</h2><p>' + TERMS.length + '語を端末に保存済み。起動するたびにGitHubの最新版を確認します。</p><button class="btn alt" id="cupd">教材を今すぐ更新</button><p class="note" id="cmsg" role="status"></p>';
    h += '<h2>GitHubとの接続</h2><p class="note">接続先：' + esc(cfg.owner) + ' / ' + esc(cfg.repo) + '（' + esc(cfg.branch) + '）</p><button class="btn alt" id="reconf">接続先・トークンを変更する</button>';
  }
  h += '<h2>スタンドアロン版（オフライン用の1ファイル）</h2><p class="note">アプリと教材、今の記録を1つのHTMLファイルにまとめます。PCに保存してダブルクリックすると、ネット接続なしで動きます。</p>';
  h += '<button class="btn alt" id="offdl">作成してダウンロード</button>' + (EMB ? '' : '<button class="btn alt" id="offgh">作成してGitHubにも保存</button>') + '<p class="note" id="omsg" role="status"></p>';
  h += '<h2>記録のバックアップ</h2><p class="note">全端末の記録を1つのファイルに書き出します。スタンドアロン版とオンライン版の間で記録を移すときにも使います。読み込むと、端末ごとに新しいほうの記録で合わせます（同じファイルを何度読み込んでも二重には数えません）。</p>';
  h += '<button class="btn alt" id="pexp">記録を書き出す</button><label class="btn alt" style="display:inline-block">記録ファイルを読み込む<input type="file" id="pimp" accept=".json,application/json" multiple hidden></label><p class="note" id="pmsg" role="status"></p>';
  h += '<h2>旧版HTMLからの引き継ぎ</h2><p class="note">旧版（用語集4択クイズ）の「記録を書き出す」で出したコードを貼り付けます。1回だけ読み込めば十分です。</p><textarea id="code" rows="3" placeholder="SGG1:…:END" aria-label="旧版の引き継ぎコード"></textarea><button class="btn alt" id="limp">読み込む</button><p class="note" id="lmsg" role="status"></p>';
  h += '<p class="note">SG Study ' + APP_VERSION + '</p><button class="btn" id="back">メニューへ戻る</button>';
  $("box").innerHTML = h;
  function st() { if ($("st")) $("st").textContent = $("sync").textContent; }
  st();
  if ($("syncnow")) $("syncnow").onclick = function () { $("syncmsg").textContent = "同期しています…"; sync().then(st); };
  $("dsave").onclick = function () { var v = $("dname").value.trim(); if (!v) return; DEV.name = v; LS.set("dev", DEV); touch(); toast("保存しました"); };
  if ($("cupd")) $("cupd").onclick = async function () {
    $("cmsg").textContent = "確認しています…";
    try { var ch = await fetchContent(); if (ch) { applyContent(await loadCached()); recompute(); } $("cmsg").textContent = ch ? "新しい教材を取り込みました（" + TERMS.length + "語）" : "最新です"; }
    catch (e) { $("cmsg").textContent = e.message; }
  };
  if ($("reconf")) $("reconf").onclick = function () { setup(); };
  $("offdl").onclick = async function () {
    $("omsg").textContent = "作成しています…";
    try { download("SG-Study-offline-" + stamp() + ".html", await buildOffline(), "text/html"); $("omsg").textContent = "ダウンロードしました。PCに保存して、ブラウザで開いてください。"; }
    catch (e) { $("omsg").textContent = e.message; }
  };
  if ($("offgh")) $("offgh").onclick = async function () {
    $("omsg").textContent = "作成してGitHubに保存しています…";
    try { var path = "dist/SG-Study-offline.html"; await putFileSafe(path, await buildOffline(), await fileSha(path), "スタンドアロン版を更新"); $("omsg").textContent = "保存しました（データ用リポジトリの " + path + "）。"; }
    catch (e) { $("omsg").textContent = e.message; }
  };
  $("pexp").onclick = function () { download("SG-Study-progress-" + stamp() + ".json", JSON.stringify(bundle())); $("pmsg").textContent = "書き出しました。"; };
  $("pimp").onchange = async function () {
    var fs = [].slice.call(this.files), n = 0; this.value = "";
    $("pmsg").textContent = "読み込んでいます…";
    try { for (var i = 0; i < fs.length; i++) n += await importProgress(await fs[i].text()); $("pmsg").textContent = n ? n + "台分の記録を取り込みました。" : "新しい記録はありませんでした。"; }
    catch (e) { $("pmsg").textContent = "読み込めませんでした：" + e.message; }
  };
  $("limp").onclick = function () { $("lmsg").textContent = importLegacy($("code").value); };
  $("back").onclick = home;
  scrollTo(0, 0);
}

/* ---------- 起動 ---------- */
$("gear").onclick = settings;
$("dictbtn").onclick = function () { if (META) dict(); };
$("ovback").onclick = function () { try { history.back(); } catch (e) { DS.pop(); renderTerm(); } };
$("ovclose").onclick = closeTerm;
$("logo").onclick = function () { if (META) home(); };
function fatal(msg) {
  view = "error"; $("no").textContent = "";
  $("box").innerHTML = '<p class="err">' + esc(msg) + '</p><button class="btn" id="retry">もう一度試す</button><button class="btn alt" id="reconf">接続設定を開く</button>';
  $("retry").onclick = function () { location.reload(); }; $("reconf").onclick = function () { setup(); };
}
function keepStore() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { }); } catch (e) { } }   // 端末の空き不足で記録が自動削除されにくくする
async function boot() {
  if (EMB) {
    applyContent(EMB.content);
    if (EMB.progress) { try { await importProgress(JSON.stringify(EMB.progress)); } catch (e) { } }
    recompute(); home(); showSync(); return;
  }
  if ("serviceWorker" in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(function () { });
  if (!cfg.token || !cfg.owner) { showSync(); setup(); return; }
  keepStore(); if (PBAD) toast("端末内の記録が壊れていたので、GitHubの記録から戻します");
  var c = null; try { c = await loadCached(); if (c) CFILES.forEach(function (f) { checkContent(f, c[f]); }); applyContent(c); } catch (e) { c = null; await caches.delete("sg-content").catch(function () { }); }
  if (c) {
    recompute(); home(); showSync();
    if (canSync()) { try { if (await fetchContent()) { applyContent(await loadCached()); recompute(); redrawHome(); toast("教材データを更新しました"); } } catch (e) { } }
    sync(); return;
  }
  showSync();
  try { await fetchContent(); applyContent(await loadCached()); recompute(); home(); sync(); }
  catch (e) { fatal((navigator.onLine === false ? "はじめて使うときはインターネット接続が必要です。" : "") + (e.message || e)); }
}
boot();
