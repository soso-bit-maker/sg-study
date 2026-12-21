// 学習記録が消えないこと・故障したときに案内が出ること
const { chromium, ck, github, server, device, run } = require('./lib');
run(async () => {
  const b = await chromium.launch(), S = await server();
  const own = (G, id) => JSON.parse(G.files.get('progress/' + id + '.json').text), N = d => Object.keys(d.terms).length;
  const ans = (p, a, z) => p.evaluate(([a, z]) => TERMS.slice(a, z).forEach(t => rec(t.id, true)), [a, z]);
  const sync = p => p.evaluate(async () => { while (syncing) await new Promise(r => setTimeout(r, 50)); await sync(); }), dev = p => p.evaluate(() => DEV.id);
  await Promise.all([
    (async () => { const e = [], G = github(), { ctx, p } = await device(b, G, S, e), id = await dev(p);   // 2つのタブ
      const p2 = await ctx.newPage(); await p2.goto(S.url); await p2.waitForSelector('#todict'); await p2.waitForFunction(() => !syncing && SY.last);
      await ans(p, 0, 20); await p.evaluate(() => setMemo('t0001', 'メモ')); await sync(p); await ans(p2, 20, 21); await sync(p2);
      ck('2つのタブ：両方残る', N(own(G, id)) === 21 && own(G, id).memo.t0001[0] === 'メモ', N(own(G, id)));
      // storageイベントが届かない場合（タブが止まっていた）
      await p2.evaluate(() => { otherTab = function () { }; }); await ans(p, 21, 30); await p.waitForTimeout(500); await ans(p2, 30, 31); ck('止まっていたタブ', (await p2.evaluate(() => Object.keys(LS.get('prog').terms).length)) === 31);
      // 2つのタブがほぼ同時に書いて、片方の書込みが上書きされた場合。送信中に届いた場合も、次の同期で送る
      await p.waitForFunction(() => Object.keys(P.terms).length === 31); const lost = await p.evaluate(async () => { while (syncing) await new Promise(r => setTimeout(r, 50)); const s = JSON.parse(localStorage.getItem('sg_prog')); s.terms.t1200 = { s: 1, lt: s.u - 1, lv: 1, due: 1 }; s.u -= 1; SY.dirty = true; const w = sync(), put = putFile; putFile = async (...x) => { const r = await put(...x); window.dispatchEvent(new StorageEvent('storage', { key: 'sg_prog', newValue: JSON.stringify(s) })); putFile = put; return r; }; await w; const d = SY.dirty, h = !!P.terms.t1200; await sync(); return [d, h, SY.dirty]; });
      ck('同時に書いても残り、次に送る', JSON.stringify(lost) === '[true,true,false]' && !!own(G, id).terms.t1200, JSON.stringify(lost)); await p2.evaluate(() => reloadP());
      await ans(p, 0, 1); ck('回数は二重にならない', (await p.evaluate(() => MS.t0001)) === 2);
      // 端末内の記録が壊れた
      await sync(p); await p2.close(); await p.evaluate(() => { window.addEventListener = () => { }; localStorage.setItem('sg_prog', '{こわれ'); }); await p.reload(); await p.waitForSelector('#todict'); await p.waitForFunction(() => Object.keys(P.terms).length === 32); await ans(p, 31, 32); await sync(p);
      ck('壊れても戻る', N(own(G, id)) === 33, N(own(G, id)));
      // 別の画面が先に書いた（409）
      const d = own(G, id); d.terms.t1000 = { s: 3, lt: Date.now(), lv: 2, due: 1 }; d.u = Date.now() + 5; await p.evaluate(() => { window.__p = push; const o = pull; pull = async () => { }; window.__pull = o; }); G.put('progress/' + id + '.json', JSON.stringify(d)); await ans(p, 32, 33); await sync(p); ck('409で合わせる', own(G, id).terms.t1000.s === 3 && N(own(G, id)) === 35);
      await p.evaluate(() => { pull = window.__pull; });
      // 保存領域がいっぱい
      await p.evaluate(() => { window.__s = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error('full'); }; }); await ans(p, 40, 41); ck('保存失敗の警告', (await p.textContent('#warn')).includes('保存できませんでした')); await p.screenshot({ path: '/tmp/sg-warn.png' });
      await p.evaluate(() => { Storage.prototype.setItem = window.__s; }); await ans(p, 41, 42); ck('直れば警告が消える', !(await p.textContent('#warn')).trim());
      // 期限切れ
      G.token = 'new'; await sync(p); ck('期限切れの帯', (await p.textContent('#warn')).includes('期限切れ')); await p.click('#warn .btn >> nth=0'); await p.fill('#tok', 'new'); await p.fill('#texp', new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10)); await p.click('#conn'); await p.waitForSelector('#todict'); await p.waitForFunction(() => !syncing && !syncErr && !SY.dirty); ck('入れ直しで送信・期限の予告', /あと\dか?日/.test(await p.textContent('#warn')) && N(own(G, id)) === 37, await p.textContent('#warn'));
      ck('エラーなし', !e.length, e); })(),
    (async () => { const e = [], G = github(), { p } = await device(b, G, S, e);   // 教材の直し間違い
      const good = G.files.get('content/terms.json').text, T = JSON.parse(good); delete T[5].term; G.put('content/terms.json', JSON.stringify(T)); await p.reload(); await p.waitForFunction(() => document.getElementById('warn') && /term がありません/.test(document.getElementById('warn').textContent)); ck('教材の誤りを知らせて前の版で動く', !!(await p.$('#todict')), (await p.textContent('#warn')).slice(0, 70));
      G.put('content/terms.json', '[{'); await p.reload(); await p.waitForFunction(() => document.getElementById('warn') && /書き方/.test(document.getElementById('warn').textContent)); G.put('content/terms.json', good.replace('エシカルハッカー', 'エシカルハッカーX')); await p.reload(); await p.waitForFunction(() => TERMS[0] && /X/.test(TERMS[0].term)); ck('直せば戻る', !(await p.$('#warn .wb')));
      await p.evaluate(async bad => { const c = await caches.open('sg-content'); await c.put(ckey('terms'), new Response(bad, { headers: { 'x-etag': '"x"' } })); }, JSON.stringify(T)); await p.reload(); await p.waitForSelector('#todict'); ck('端末内の教材が壊れていても起動', (await p.evaluate(() => TERMS.length)) === T.length);
      // 細工した記録
      const x = { fmt: 'sg-progress', v: 1, dev: 'evil', name: '<img src=x onerror=window.X=1>', u: 9, G: 0, terms: { t0001: { s: '<img src=x onerror=window.X=1>' } }, days: { '2026-01-01': ['<img src=x onerror=window.X=1>', 1] }, mock: [{ t: 5, a: '<img src=x onerror=window.X=1>', an: 48, b: 1, bn: 12, min: 1 }] };
      await p.evaluate(s => importProgress(s), JSON.stringify(x)); await p.evaluate(() => mockMenu()); await p.evaluate(() => records()); await p.evaluate(() => settings()); await p.waitForTimeout(300); ck('細工した記録で動かない', !(await p.evaluate(() => window.X)));
      // 時計が進んだ端末
      await p.evaluate(() => { OTH.fut = { data: cleanP({ dev: 'fut', u: 1, terms: { t0002: { s: 1, lv: 2, lt: Date.now() + 400 * 864e5, due: Date.now() + 403 * 864e5 } } }) }; recompute(); }); await p.waitForTimeout(20); await p.evaluate(() => rec('t0002', false)); ck('進んだ時計に負けない', await p.evaluate(() => isDue('t0002'))); ck('エラーなし2', !e.length, e); })(),
    (async () => { const e = [], G = github(), A = await device(b, G, S, e), B = await device(b, G, S, e), ib = await dev(B.p);   // 古いバックアップ
      await ans(B.p, 0, 7); await sync(B.p); const old = JSON.stringify(own(G, ib)); await A.p.evaluate(() => sync()); await B.p.waitForTimeout(5); await ans(B.p, 7, 57); await sync(B.p); await A.p.evaluate(() => { OTH = {}; }); await A.p.evaluate(s => importProgress(s), old); ck('古いバックアップで減らない', N(own(G, ib)) === 57, N(own(G, ib)));
      const full = JSON.stringify(own(G, ib)); await B.p.evaluate(() => { P.terms = {}; P.u = 1; PU = P.u; LS.set('prog', P); }); await B.p.evaluate(s => importProgress(s), full); ck('自分の記録もバックアップから戻せる', (await B.p.evaluate(() => Object.keys(P.terms).length)) === 57);
      // 入力中に閉じない
      await A.p.evaluate(() => home()); await A.p.click('#toset'); await A.p.fill('#exd', '2027-03-01'); await sync(A.p); ck('入力中のフォームが残る', (await A.p.inputValue('#exd')) === '2027-03-01');
      const n = G.puts; await A.p.evaluate(() => { home(); rec('t0001', true); }); await A.p.waitForTimeout(9000); ck('1問ごとに送らない', G.puts === n);
      // 応答がない回線
      await A.p.reload(); await A.p.waitForSelector('#todict'); await A.p.evaluate(() => navigator.serviceWorker.ready); await A.p.waitForTimeout(300); await A.p.reload(); await A.p.waitForSelector('#todict'); S.hang = true; const t = Date.now(); await A.p.reload({ waitUntil: 'commit', timeout: 20000 }); await A.p.waitForSelector('#todict', { timeout: 15000 }); S.hang = false; ck('遅い回線でも起動', true, Date.now() - t + 'ms'); ck('エラーなし3', !e.length, e); })()
  ]); S.close(); await b.close();
});
