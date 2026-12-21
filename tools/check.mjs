// 教材（content/*.json）の検査。使い方： node tools/check.mjs ../sg-study-data
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = path.join(path.resolve(process.argv[2] || path.join(app, "../sg-study-data")), "content");
const src = fs.readFileSync(path.join(app, "app.js"), "utf8"), i = src.indexOf("function checkContent("), checkContent = new Function(src.slice(i, src.indexOf("\n}", i) + 2) + "; return checkContent;")();
const D = {}; let ng = 0; const bad = (m) => { ng++; console.log("誤り：" + m); };
for (const f of ["meta", "terms", "abbr", "explain", "qa", "qb", "yomi"]) { try { D[f] = JSON.parse(fs.readFileSync(path.join(dir, f + ".json"), "utf8")); checkContent(f, D[f]); } catch (e) { bad(f + ".json：" + e.message); } }
if (!ng) {
  const T = new Set(D.terms.map((t) => t.id)), nm = {};
  for (const t of D.terms) { if (!D.meta.chapters[t.ch] || !D.meta.sections[t.sec]) bad(t.id + " の章か節がありません"); if (!D.explain.items[t.id]) bad(t.id + " " + t.term + " の解説がありません"); if (/[一-龥]/.test(t.term) && !D.yomi.items[t.id]) bad(t.id + " " + t.term + " の読みがながありません"); if (nm[t.term]) bad(t.term + " が2つあります"); nm[t.term] = 1; }
  for (const k of ["explain", "yomi"]) for (const id of Object.keys(D[k].items)) if (!T.has(id)) bad(k + " の " + id + " にあたる用語がありません");
  for (const q of [...D.qa.items, ...D.qb.items]) for (const t of q.t || []) if (!T.has(t)) bad(q.id + " の関係する用語 " + t + " がありません");
  for (const [n, a] of [["科目A", D.qa.items], ["科目B", D.qb.items]]) { const L = a.filter((q) => q.c.every((c, k) => k === q.a || c.length < q.c[q.a].length)).length; console.log(`${n} ${a.length}問：正解だけが一番長い問題 ${L}問（${Math.round(L / a.length * 100)}%。偏りがなければ20〜30%）`); }
  console.log(`用語 ${D.terms.length}語`);
}
console.log(ng ? ng + "件の誤りがあります" : "誤りはありません"); process.exit(ng ? 1 : 0);
