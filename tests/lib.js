// テストの共通部品：アプリを配信する小さなサーバと、GitHubの代わりをする模擬環境（本物のGitHubには接続しない）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const APP = path.resolve(__dirname, '..'), DATA = path.resolve(process.env.SG_DATA || path.join(APP, '../sg-study-data'));
const OFF = 'file://' + path.join(DATA, 'dist/SG-Study-offline.html');
let bad = 0;
const ck = (n, c, x) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x === undefined ? '' : x); };
const CF = ['meta', 'terms', 'abbr', 'explain', 'qa', 'qb', 'yomi'];
function github() {
  const files = new Map(); let n = 0; const G = { files, puts: 0, token: 'good' };
  G.put = (p, t) => files.set(p, { text: t, sha: crypto.createHash('sha1').update(t + n++).digest('hex') });
  CF.forEach(f => G.put('content/' + f + '.json', fs.readFileSync(path.join(DATA, 'content', f + '.json'), 'utf8')));
  const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, Authorization', 'access-control-allow-methods': 'GET, PUT, OPTIONS', 'access-control-expose-headers': 'ETag' };
  const J = (r, s, b) => r.fulfill({ status: s, headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(b) });
  G.handler = async route => {
    const q = route.request(), u = new URL(q.url());
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    const m = u.pathname.match(/^\/repos\/me\/sg-study-data(?:\/(.+))?$/); if (!m) return J(route, 404, {});
    if (q.headers()['authorization'] !== 'Bearer ' + G.token) return J(route, 401, {});
    if (!m[1]) return J(route, 200, { default_branch: 'main', permissions: { push: true } });
    const p = decodeURIComponent(m[1].replace(/^contents\//, '')), f = files.get(p);
    if (q.method() === 'PUT') { const b = JSON.parse(q.postData()); if (f && !b.sha) return J(route, 422, {}); if (f && b.sha !== f.sha) return J(route, 409, {}); G.puts++; G.put(p, Buffer.from(b.content, 'base64').toString()); return J(route, 200, { content: { sha: files.get(p).sha } }); }
    if (!f) { const k = [...files.keys()].filter(x => x.startsWith(p + '/')); return k.length ? J(route, 200, k.map(x => ({ name: x.split('/').pop(), path: x, sha: files.get(x).sha }))) : J(route, 404, {}); }
    const et = '"' + f.sha + '"';
    if (q.headers()['if-none-match'] === et) return route.fulfill({ status: 304, headers: { ...H, etag: et } });
    return (q.headers()['accept'] || '').includes('raw') ? route.fulfill({ status: 200, headers: { ...H, etag: et }, body: f.text }) : J(route, 200, { sha: f.sha });
  };
  return G;
}
async function server() {
  const S = { hang: false }, T = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml', png: 'image/png' };
  const s = http.createServer((q, r) => { if (S.hang) return; const p = path.join(APP, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[p.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(ok => s.listen(0, ok)); S.url = 'http://localhost:' + s.address().port + '/'; S.close = () => { s.closeAllConnections(); s.close(); }; return S;
}
async function device(b, G, S, errs) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.route('https://api.github.com/**', G.handler);
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (/Content Security/.test(m.text())) errs.push(m.text()); });
  await p.goto(S.url); await p.fill('#owner', 'me'); await p.fill('#tok', 'good'); await p.click('#conn'); await p.waitForSelector('#todict'); await p.waitForFunction(() => !syncing && SY.last); return { ctx, p };
}
const run = f => f().then(() => { console.log(bad ? 'NG ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0); }, e => { console.log('CRASH', e.message); process.exit(1); });
module.exports = { chromium, fs, path, APP, DATA, OFF, ck, github, server, device, run };
