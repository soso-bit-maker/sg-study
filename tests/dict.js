// 用語辞典
const { chromium, ck, OFF, run } = require('./lib');
run(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:400,height:860}});
await p.addInitScript(()=>localStorage.setItem("sgo_cond","true"));const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(OFF);await p.waitForSelector('#todict');
await p.click('#todict'); console.log(await p.textContent('#no'), await p.textContent('#dcnt'));
await p.fill('#dq','xss'); console.log('xss ->',await p.textContent('#dcnt'), (await p.textContent('#dlist')).slice(0,40));
await p.fill('#dq','ぼっと'); console.log('ぼっと ->',await p.textContent('#dcnt'));
await p.fill('#dq',''); await p.check('#dfav'); console.log('fav ->',await p.textContent('#dcnt')); await p.uncheck('#dfav');
await p.fill('#dq','セッションハイジャック'); await p.click('.drow >> nth=0');
await p.waitForSelector('#ov:not([hidden])'); console.log('open:',await p.textContent('h1.term'));
await p.screenshot({path:'/tmp/sg-d1png.png'}); await p.locator('#ov').screenshot({path:'/tmp/sg-d1fullpng.png'});
const links=await p.$$eval('#ovbody a.tl',a=>a.map(x=>x.textContent)); console.log('links',links.slice(0,15));
await p.click('#ovbody a.tl >> nth=0'); console.log('jump:',await p.textContent('h1.term'),'| back btn:',await p.textContent('#ovback'));
await p.click('#ovback'); await p.waitForTimeout(300); console.log('after back:',await p.textContent('h1.term'));
await p.click('#ovclose'); await p.waitForTimeout(300); console.log('closed hidden?',await p.$eval('#ov',e=>e.hidden), 'view:',await p.textContent('#no'));
// quiz flow
await p.click('#dback'); await p.click('#go'); await p.click('#idk');
await p.click('[data-dict]'); await p.waitForSelector('#ov:not([hidden])'); console.log('from quiz:',await p.textContent('h1.term'));
await p.keyboard.press('Escape'); await p.waitForTimeout(300); console.log('quiz still there?', !!(await p.$('#next')), await p.$eval('#ov',e=>e.hidden));
await p.click('#ovclose').catch(()=>{});
// popstate (Android back)
await p.click('[data-dict]'); await p.waitForTimeout(200); await p.goBack(); await p.waitForTimeout(300); console.log('after browser back hidden?',await p.$eval('#ov',e=>e.hidden), !!(await p.$('#next')));
ck('エラーなし',!errs.length,errs);await b.close()});
