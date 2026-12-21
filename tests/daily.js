// 今日の学習・科目A/Bの復習・続きから・戻るボタン・固定の「次の問題」
const { chromium, ck, OFF, run } = require('./lib');
run(async () => {
  const b = await chromium.launch(), errs = [], open = async () => { const c = await b.newContext({ viewport: { width: 390, height: 780 } }), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); await p.goto(OFF); await p.waitForSelector('#today'); return p; };
  await Promise.all([(async () => {
    const p = await open(), T = s => p.textContent(s);
    const seed = n => p.evaluate(n => { P.terms = {}; P.days = {}; OTH = {}; recompute(); const real = now; now = () => real() - 2 * DAY; TERMS.slice(-n).forEach(t => rec(t.id, false)); now = real; recompute(); home(); return document.getElementById('today').textContent; }, n);
    ck('復習がたまると復習を増やす', /復習 4・新しい用語 1/.test(await seed(61))); ck('4日分を超えると復習だけ', /復習 5/.test(await seed(121)) && !/新しい用語/.test(await T('#today')), await T('#today')); await seed(20);
    ck('今日の問題の内訳', /復習 3・新しい用語 2/.test(await T('#today')), await T('#today')); await p.screenshot({ path: '/tmp/sg-home.png' });
    const y = await p.evaluate(() => document.getElementById('today').getBoundingClientRect().bottom); ck('最初の画面に見える', y < 500, y);
    await p.click('#today'); ck('復習が混ざる・新しい語は◎', await p.evaluate(() => { const o = list.filter(t => SR[t.id]).length; return o === 3 && list.filter(t => !SR[t.id]).every(t => t.imp === 2); }));
    await p.click('.opt >> nth=0'); await p.waitForTimeout(500); const box = await p.locator('#next').boundingBox(); ck('次の問題が画面内', box.y + box.height <= 780, box.y); await p.screenshot({ path: '/tmp/sg-ans.png' });
    await p.keyboard.press('Enter'); ck('Enterで次へ', /問 2/.test(await T('#no'))); await p.keyboard.press('1'); await p.keyboard.press('ArrowRight'); ck('→で次へ', /問 3/.test(await T('#no')));
    await p.reload(); await p.waitForSelector('#tores'); ck('続きから', /3 \/ [567]/.test(await T('#tores')), await T('#tores')); await p.click('#tores'); ck('再開', /問 3/.test(await T('#no')));
    // 自信なし
    const g = await p.evaluate(() => { const c = cur, i = c.opts.indexOf(c.q); SR[c.q.id] = undefined; delete SR[c.q.id]; return i; }); await p.click(`.opt >> nth=${g}`); await p.click('#unsure'); ck('自信なしは明日', (await T('.nextdue')).includes('1日後'), await T('.nextdue'));
    // 戻るボタン
    await p.goBack(); await p.waitForTimeout(200); ck('戻る→ホーム', !!(await p.$('#today'))); await p.click('#toka'); await p.click('#kgo'); await p.goBack(); await p.waitForTimeout(200); ck('科目A→メニュー', !!(await p.$('#kgo'))); await p.goBack(); await p.waitForTimeout(200); ck('メニュー→ホーム', !!(await p.$('#today')));
    await p.click('#todict'); await p.click('.drow >> nth=0'); await p.waitForSelector('#ov:not([hidden])'); await p.goBack(); await p.waitForTimeout(200); ck('解説→辞典', await p.evaluate(() => view === 'dict' && document.getElementById('ov').hidden)); await p.click('.drow >> nth=0'); await p.click('#ovclose'); await p.waitForTimeout(200); ck('閉じても辞典のまま', await p.evaluate(() => view === 'dict')); await p.goBack(); await p.waitForTimeout(200); ck('辞典→ホーム', await p.evaluate(() => view === 'home'));
    await p.click('#tomock'); await p.click('#mgo'); await p.click('.opt >> nth=0'); await p.goBack(); await p.waitForTimeout(200); ck('模試→中断', await p.evaluate(() => view === 'mockmenu' && !!MK)); await p.click('#mback'); ck('再開ボタン', !!(await p.$('#tomk')));
  })(), (async () => {
    const p = await open(), T = s => p.textContent(s);   // 科目A・Bの復習
    const r = await p.evaluate(() => { const real = now, A = QA[0].id, B = QB[0].id; let off = 0; now = () => real() + off * DAY; const o = []; qRec(A, false); qRec(B, false); qRec(QA[1].id, true); touch(); o.push(dueQ().length); off = 1; recompute(); o.push(dueQ().length); qRec(A, true); touch(); o.push(QR[A].lv); off = 5; recompute(); o.push(dueQ().length); qRec(A, true); touch(); o.push(QR[A].lv); off = 9; recompute(); o.push(dueQ().some(q => q.id === A)); qRec(A, true); touch(); off = 29; recompute(); o.push(dueQ().some(q => q.id === A)); off = 30; recompute(); o.push(dueQ().some(q => q.id === A)); qRec(A, true); touch(); off = 200; recompute(); o.push(!!QR[A]); now = real; return o; });
    ck('科目A・Bの復習の間隔', JSON.stringify(r) === '[0,2,1,1,1,true,false,true,false]', JSON.stringify(r));
    const p2 = await open(); await p2.evaluate(() => { [QA[0], QA[1], QB[0]].forEach(q => { (P.qa || (P.qa = {}))[q.id] = { s: 1, w: 1, ok: 0, lt: 5 }; }); touch(); home(); }); ck('旧版の間違いも復習に', /科目A 2問・科目B 1問/.test(await p2.textContent('#todq'))); await p2.click('#todq'); for (let i = 0; i < 2; i++) { await p2.click('.opt >> nth=0'); await p2.click('#next'); } await p2.click('[data-rvq]'); ck('続けて科目B', /科目B/.test(await p2.textContent('#no')));
    await p2.click('.opt >> nth=0'); await p2.click('[data-rvt]'); ck('関係する用語を復習へ', await p2.evaluate(() => QB[0].t.every(id => isDue(id))));
  })(), (async () => {
    const p = await open();   // 60日分の模擬：1日30問を「今日の問題」だけで
    const r = await p.evaluate(() => {
      P.terms = {}; P.days = {}; OTH = {}; touch = function () { }; recompute(); const real = now; let off = 0; now = () => real() + off * DAY; const o = [], im = TERMS.filter(t => t.imp === 2);
      for (off = 0; off < 60; off++) { recompute(); for (let k = 0; k < 6; k++) { const d = daily(5); d.r.concat(d.n).forEach(t => { const ok = Math.random() < (SR[t.id] ? 0.85 : 0.6); rec(t.id, ok); if (!ok) rec(t.id, Math.random() < 0.8); }); recompute(); } if (off === 29 || off === 59) o.push({ 日: off + 1, 解いた語: Object.keys(MS).length, 最重要: im.filter(t => MS[t.id]).length, 復習待ち: TERMS.filter(t => isDue(t.id)).length, 定着: TERMS.filter(t => mastery(t.id) >= .75).length }); }
      const ex = new Date(real() + 80 * DAY); now = () => real() + 60 * DAY; P.set = { exam: dkey(ex.getTime()), goal: 30, t: now() }; recompute(); const L = new Date(SET.exam + 'T00:00:00').getTime(); o.push(Object.keys(SR).filter(k => SR[k].due >= L).length); return o; });
    console.log(JSON.stringify(r)); ck('◎が先に進む', r[0].最重要 >= 200); ck('復習がたまりすぎない', r[1].復習待ち < 200); ck('試験日より後の復習がほぼない', r[2] < 10, r[2]);
  })()]); ck('エラーなし', !errs.length, errs); await b.close();
});
