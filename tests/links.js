// 読みがな検索・用語から問題へ・お気に入り・30問の模擬試験
const { chromium, ck, OFF, run } = require('./lib');
run(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844}});const p=await c.newPage();p.setDefaultTimeout(8000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
const T=s=>p.textContent(s);await p.goto(OFF);await p.waitForSelector('#toka');
// 読みがな
await p.click('#todict');const S=async q=>{await p.fill('#dq',q);return p.$$eval('#dlist .dt',a=>a.slice(0,4).map(x=>x.textContent.trim()))};
for(const [q,w] of [['きょうい','脅威'],['かめいかこう','仮名加工情報'],['にだんかい','2段階認証'],['ぼっと','ボット'],['XSS','XSS'],['ぜいじゃくせい','脆弱性']]){const r=await S(q);ck('yomi '+q,r.some(x=>x.includes(w)),r.join('/'));}
// 用語→問題→戻る
await S('ランサムウェア');await p.click('#dlist .drow >> nth=0');await p.waitForSelector('#tqs .drow');ck('tq',true,await T('#tqs h2'));
await p.locator('#tqs').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/sg-q1png.png'});
const more=await p.$('#tqmore');if(more){await p.click('#tqmore');ck('more',(await p.$$('#tqs .drow')).length>5);}
const ids=await p.$$eval('#tqs .drow',a=>a.map(x=>x.dataset.tq));
for(const id of [ids.find(x=>!x.startsWith('b-')),ids.find(x=>x.startsWith('b-'))]){if(!id)continue;await p.waitForTimeout(150);await p.evaluate(id=>document.querySelector(`#tqs [data-tq="${id}"]`).click(),id);ck('peek '+id,/問 1 \/ 1/.test(await T('#no'))&&await p.evaluate(()=>document.getElementById('ov').hidden));await p.click('.opt >> nth=0');await p.click('#next');ck('back to term',!(await p.evaluate(()=>document.getElementById('ov').hidden))&&(await T('h1.term')).includes('ランサムウェア'));if(await p.$('#tqmore'))await p.click('#tqmore');}
await p.waitForTimeout(150);await p.click('#ovclose');ck('dict restored',(await p.inputValue('#dq'))==='ランサムウェア');await S('XSS');ck('dict alive',true);
// 演習の途中から寄り道
await p.click('#logo');await p.click('#toka');await p.click('#kgo');await p.click('.opt >> nth=1');await p.click('#next');await p.click('.opt >> nth=1');const sc=await T('#sc');
await p.click('#fb .sib .tl >> nth=0');await p.waitForSelector('#tqs .drow');await p.click('#tqs .drow >> nth=0');
await p.click('#quit');ck('quit returns',!(await p.evaluate(()=>document.getElementById('ov').hidden)));await p.waitForTimeout(150);
await p.click('#tqs .drow >> nth=0');await p.click('.opt >> nth=0');
// さらに入れ子
await p.click('#fb .sib .tl >> nth=0');await p.waitForSelector('#tqs .drow');await p.click('#tqs .drow >> nth=0');await p.click('.opt >> nth=0');await p.click('#next');await p.waitForTimeout(150);await p.click('#ovclose');await p.click('#next');await p.waitForTimeout(150);await p.click('#ovclose');
ck('session kept',(await T('#no')).includes('問 2 / 5')&&(await T('#sc'))===sc,await T('#no'));
// お気に入り
await p.click('#fb [data-fav]');ck('fav on',(await T('#fb [data-fav]')).includes('★'));for(let i=0;i<3;i++){await p.click('#next');await p.click('.opt >> nth=0');}await p.click('#next');ck('result',/\/ 5/.test(await T('.score')));
await p.click('#kmenu');await p.check('input[name=km][value=fav]');ck('A fav pool',(await T('#kcnt')).includes('1問'),await T('#kcnt'));await p.screenshot({path:'/tmp/sg-q2png.png',fullPage:true});await p.click('#kgo');ck('A fav run',/1 \/ 1/.test(await T('#no')));
await p.click('#logo');await p.click('#tokb');await p.click('[data-bq="3"]');await p.click('.opt >> nth=0');await p.click('#fb [data-fav]');await p.click('#next');await p.click('#bmenu');ck('B star',!!(await p.$('[data-bq="3"] .fv')));await p.check('input[name=bm][value=fav]');ck('B fav pool',(await T('#bcnt')).includes('1問'));
await p.reload();await p.waitForSelector('#tokb');ck('fav persists, term fav 0',await p.evaluate(()=>Object.keys(QFAV).length===2&&Object.keys(FAV).length===0));
// 30問
await p.click('#tomock');await p.check('input[name=mk][value=half]');await p.screenshot({path:'/tmp/sg-q3png.png',fullPage:true});await p.click('#mgo');ck('30q',await p.evaluate(()=>MK.a.length===24&&MK.b.length===6&&new Set(mockIds(MK)).size===30&&new Set(MK.b.map(x=>qById(x).th)).size===6),await T('#no'));ck('60min',/^残り (60:00|59:5\d)/.test(await T('#sc')),await T('#sc'));
ck('ch mix',await p.evaluate(()=>{for(let i=0;i<30;i++){const c={};mockStart();MK.a.forEach(x=>{const k=qById(x[0]).ch;c[k]=(c[k]||0)+1});for(const k in MKA)if(Math.abs((c[k]||0)-MKA[k]/2)>.5)return false}return true}));
await p.click('.opt >> nth=0');await p.click('#mpause');ck('menu',(await T('#box > .box')).includes('30問'));await p.click('#mres');await p.evaluate(()=>{MK.el=mLim(MK)-1200});await p.waitForSelector('.score');const t=await T('#box');ck('half timeup',t.includes('60分（時間切れ）')&&t.includes('÷ 30'));
await p.click('#mmenu');ck('hist',(await T('#box')).includes('時間切れ / 60分'));await p.check('input[name=mk][value=full]');await p.click('#mgo');ck('full',await p.evaluate(()=>mockIds(MK).length===60&&mLim(MK)===7200000));
await p.evaluate(()=>{delete MK.m;LS.set('mock',MK)});await p.reload();await p.waitForSelector('#tomock');ck('old paused mock',/残り120分/.test(await T('#tomock')),await T('#tomock'));
ck('エラーなし',!errs.length,errs);await b.close();});
