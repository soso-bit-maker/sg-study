// スタンドアロン版（1ファイルのHTML）を作る
// 使い方: node tools/build-offline.mjs <データ用リポジトリのフォルダ> [出力ファイル]
// 例:     node tools/build-offline.mjs ../sg-study-data ../sg-study-data/dist/SG-Study-offline.html
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = path.resolve(process.argv[2] || "../sg-study-data");
const out = path.resolve(process.argv[3] || path.join(data, "dist", "SG-Study-offline.html"));
const read = (p) => fs.readFileSync(p, "utf8");
const json = (p) => JSON.parse(read(p));

const content = { meta: json(path.join(data, "content/meta.json")), terms: json(path.join(data, "content/terms.json")), abbr: json(path.join(data, "content/abbr.json")) };
const exPath = path.join(data, "content/explain.json");
content.explain = fs.existsSync(exPath) ? json(exPath) : { version: 0, items: {} };
const qaPath = path.join(data, "content/qa.json");
content.qa = fs.existsSync(qaPath) ? json(qaPath) : { version: 0, items: [] };
const qbPath = path.join(data, "content/qb.json");
content.qb = fs.existsSync(qbPath) ? json(qbPath) : { version: 0, items: [] };
const ymPath = path.join(data, "content/yomi.json");
content.yomi = fs.existsSync(ymPath) ? json(ymPath) : { version: 0, items: {} };
const pdir = path.join(data, "progress");
const devices = fs.existsSync(pdir) ? fs.readdirSync(pdir).filter((f) => /^[a-z0-9]+\.json$/.test(f)).map((f) => json(path.join(pdir, f))).filter((d) => d.fmt === "sg-progress") : [];
const version = (read(path.join(app, "app.js")).match(/APP_VERSION = "([^"]+)"/) || [])[1];
const emb = { built: Date.now(), version, content, progress: { fmt: "sg-progress-bundle", v: 1, exported: Date.now(), devices } };

// app.js の assemble() と同じ処理
const dataJs = JSON.stringify(emb).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const html = read(path.join(app, "index.html"))
  .replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n?/g, "")
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, "")
  .replace('<link rel="stylesheet" href="style.css">', () => "<style>\n" + read(path.join(app, "style.css")) + "\n</style>")
  .replace('<script src="app.js"></script>', () => "<script>window.SG_EMBED=" + dataJs + ";</script>\n<script>\n" + read(path.join(app, "app.js")) + "\n</script>");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`作成しました: ${out}（${content.terms.length}語、解説 ${Object.keys(content.explain.items).length}語、科目A ${content.qa.items.length}問、科目B ${content.qb.items.length}問、記録 ${devices.length}台分、${Math.round(html.length / 1024)}KB）`);
