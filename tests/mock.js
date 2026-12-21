// 科目B演習と模擬試験
const { chromium, ck, OFF, run } = require('./lib');
run(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const U=OFF;const T=s=>p.textContent(s);
await p.goto(U);await p.waitForSelector('#tokb');await p.screenshot({path:'/tmp/sg-m0png.png'});
// 科目B
await p.click('#tokb');await p.screenshot({path:'/tmp/sg-b0png.png',fullPage:true});
await p.click('input[data-bt="0"]');ck('theme filter',(await T('#bcnt')).includes('40問'));await p.click('input[data-bt="0"]');
await p.click('#bgo');for(let i=0;i<5;i++){await p.keyboard.press('1');await T('.res');await p.click('#next');}
ck('B result',/\/ 5/.test(await T('.score')));await p.click('#bmenu');
let over=[];for(let i=0;i<48;i++){await p.click(`[data-bq="${i}"]`);
 const w=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);if(w[0]>w[1])over.push(i);
 if([29].includes(i))await p.screenshot({path:'/tmp/sg-bipng.png',fullPage:true});
 const a=await p.evaluate(i=>QB[i].a,i);await p.click(`.opt >> nth=${a}`);if(!(await T('.res')).includes('○'))console.log('FAIL ans',i);if(i==14)await p.screenshot({path:'/tmp/sg-b12apng.png',fullPage:true});await p.click('#next');await p.click('#bmenu');}
ck('no overflow',!over.length,over);await p.click('#bback');
// mock
await p.click('#tomock');await p.screenshot({path:'/tmp/sg-m1png.png',fullPage:true});await p.click('#mgo');
ck('comp',true,JSON.stringify(await p.evaluate(()=>{const c={};MK.a.forEach(x=>{const q=qById(x[0]);c[q.ch]=(c[q.ch]||0)+1});MK.b.forEach(x=>{const q=qById(x);c[q.th]=(c[q.th]||0)+1});return [new Set(mockIds(MK)).size,c]})));
const pick=(ok)=>p.evaluate(ok=>{const x=mockAt(MK,MK.i);const o=ok?x.q.a:(x.q.a+1)%x.q.c.length;document.querySelector(`.opt[data-o="${o}"]`).click();},ok);
let ex=[0,0];
for(let i=0;i<58;i++){const ok=i%3!==0;await pick(ok);if(ok)ex[i<48?0:1]++;if(i===4){await pick(false);await pick(true);}if(i===5||i===50)await p.click('#mflag');
 if(i===6){await p.click('#mgs');await p.screenshot({path:'/tmp/sg-m2png.png',fullPage:true});}
 if(i===7){ck('no answer leak',!(await p.$('.opt.ok'))&&!(await p.$('.okm')));}
 if(i===20){await p.waitForTimeout(2300);const e1=await p.evaluate(()=>MK.el);ck('ticks',e1>1500,e1);await p.click('#mpause');await p.waitForTimeout(1500);const e2=await p.evaluate(()=>MK.el);await p.waitForTimeout(1500);ck('paused',e2===await p.evaluate(()=>MK.el));ck('sticky off',!(await p.evaluate(()=>document.body.classList.contains('mocking'))));
  await p.click('#mback');ck('home resume',(await T('#tomock')).includes('再開'),await T('#tomock'));
  const o=await p.evaluate(()=>JSON.stringify(MK.a));await p.reload();await p.waitForSelector('#tomock');await p.click('#tomock');await p.screenshot({path:'/tmp/sg-m3png.png',fullPage:true});await p.click('#mres');
  ck('reload keeps',o===await p.evaluate(()=>JSON.stringify(MK.a))&&(await p.evaluate(()=>MK.i))===20&&!!(await p.$('.opt.sel')));
  await p.click('#dictbtn');const e3=await p.evaluate(()=>MK.el);await p.waitForTimeout(1500);ck('dict pauses',e3===await p.evaluate(()=>MK.el)&&!(await p.evaluate(()=>/残り/.test(document.getElementById('sc').textContent))),await T('#sc'));await p.click('#logo');await p.click('#tomock');await p.click('#mres');}
 if(i===50){await p.evaluate(()=>scrollTo(0,600));await p.waitForTimeout(200);await p.screenshot({path:'/tmp/sg-m4png.png'});}
 i%2?await p.click('#mnext'):await p.keyboard.press('ArrowRight');}
await p.click('#mfin');ck('confirm',true,(await T('#box')).slice(0,60));await p.screenshot({path:'/tmp/sg-m5png.png',fullPage:true});
const d0=await p.evaluate(()=>(DAYS[dkey()]||[0])[0]);await p.click('#mdo');
ck('score',(await T('.score')).startsWith(String(Math.round((ex[0]+ex[1])/60*1000))),(await T('.score'))+ex);ck('days +58',(await p.evaluate(()=>DAYS[dkey()][0]))-d0===58);
await p.screenshot({path:'/tmp/sg-m6png.png',fullPage:true});
await p.click('[data-rv="0"]');ck('review',(await T('.res')).includes('×'),await T('.res'));await p.screenshot({path:'/tmp/sg-m7png.png',fullPage:true});
for(let i=0;i<59;i++)await p.click('#rnext');ck('last unanswered',(await T('.res')).includes('未解答'));await p.click('#rlist');
await p.reload();await p.waitForSelector('#tomock');await p.click('#tomock');await p.click('#mlast');ck('last result reload',(await T('#box')).includes('弱点'));
// time up
await p.click('#mmenu');await p.click('#mgo');const ov=await p.evaluate(()=>{const l=LS.get('mocklast').b;return MK.b.filter(x=>l.includes(x)).length});console.log('B overlap w/ previous',ov);
await pick(true);await p.evaluate(()=>{MK.el=mLim(MK)-1500});await p.waitForSelector('.score',{timeout:6000});ck('timeup',(await T('#box')).includes('時間切れ'));ck('score 1/60',(await T('.score')).startsWith('17'));
await p.click('[data-mw] >> nth=0');ck('weak practice',/科目[AB] 問 1/.test(await T('#no')),await T('#no'));
await p.click('#logo');await p.click('#torec');const t=await T('#box');ck('records',t.includes('これまでの模擬試験')&&t.includes('科目B演習（テーマごと）'));await p.screenshot({path:'/tmp/sg-m8png.png',fullPage:true});
// 旧データ（qbなし）・壊れた途中データ
await p.evaluate(()=>{LS.set('mock',{t:1,a:[['zzz',[0,1,2,3]]],b:[],ans:{},fl:{},i:0,el:0})});await p.reload();await p.waitForSelector('#tomock');await p.click('#tomock');ck('stale discarded',!!(await p.$('#mgo')));
ck('merge',await p.evaluate(()=>{OTH.x={data:{terms:{},mock:[{t:5,a:1,an:48,b:1,bn:12,min:3,ch:{},th:{}}]}};recompute();return MOCKS.length===3&&MOCKS[2].t===5}));
await p.evaluate(()=>{delete OTH.x;QB=[];recompute();home()});ck('no qb hides',!(await p.$('#tokb'))&&!(await p.$('#tomock')));
ck('エラーなし',!errs.length,errs);await b.close();});
