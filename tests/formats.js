// 出題形式・お気に入り・メモ
const { chromium, ck, OFF, run } = require('./lib');
run(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:900}});
await p.addInitScript(()=>localStorage.setItem("sgo_cond","true"));const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(OFF);await p.waitForSelector('#todict');
const T=await p.evaluate(()=>window.SG_EMBED.content.terms);
const correct=async()=>{ // 正解の選択肢番号を求める
  return await p.evaluate(()=>{const T=window.SG_EMBED.content.terms;const f=document.querySelector('.fmt').textContent;
    const qt=document.querySelector('.qterm'); const opts=[...document.querySelectorAll('.opt')].map(b=>b.textContent.replace(/^\d\. /,''));
    if(f==='○×'){return -2;}
    if(f==='用語→説明'){const t=T.find(x=>x.term===qt.textContent);return opts.findIndex(o=>o===(t.cloze||t.mean));}
    return -1;});
};
for(const fm of ['def','rev','cloze','tf','mix']){
  await p.check(`input[name=qf][value=${fm}]`); const cn=await p.textContent('#cnt');
  await p.click('#go'); let log=[];
  for(let k=0;k<12 && await p.$('.opt');k++){
    const f=await p.textContent('.fmt'); const qtxt=(await p.textContent('.q')+' '+(await p.$('.box.clz')? await p.textContent('.box.clz'):'')).slice(0,70);
    await p.click('.opt >> nth=0'); const res=await p.textContent('.res'); const info=await p.$('.tfinfo')?await p.textContent('.tfinfo'):'';
    log.push(f+' | '+qtxt.replace(/\s+/g,' ')+' => '+res+(info?' / '+info:''));
    if(fm==='rev'&&k===0) await p.screenshot({path:'/tmp/sg-q_revpng.png',fullPage:true});
    if(fm==='cloze'&&k===0) await p.screenshot({path:'/tmp/sg-q_clzpng.png'});
    if(fm==='tf'&&k===0) await p.screenshot({path:'/tmp/sg-q_tfpng.png'});
    await p.click('#next');
  }
  console.log('== '+fm, cn); log.slice(0,4).forEach(x=>console.log('  '+x));
  await p.click('#home');
}
// お気に入り：辞典から
await p.click('#todict'); await p.fill('#dq','フィッシング'); await p.click('.drow >> nth=0'); await p.waitForSelector('#ov:not([hidden])');
await p.click('#ovbody [data-fav]'); console.log('fav btn:', await p.textContent('#ovbody [data-fav]'));
await p.fill('#memo','偽サイトに誘導する。p.38'); await p.click('#ovclose'); await p.waitForTimeout(300);
await p.fill('#dq',''); await p.check('#dfav'); console.log('fav filter:', await p.textContent('#dcnt'), await p.textContent('#dlist'));
await p.uncheck('#dfav'); await p.fill('#dq','p.38'); console.log('memo search:', await p.textContent('#dcnt'));
await p.click('#dback');
await p.click('.tab[data-t=f]'); console.log('fav tab:', await p.textContent('.tab[data-t=f]'), await p.textContent('#cnt'));
await p.check('input[name=qf][value=def]'); await p.click('#go'); await p.click('.opt >> nth=0');
console.log('memo shown:', await p.$('.box.memo')?await p.textContent('.box.memo'):'none');
await p.screenshot({path:'/tmp/sg-q_favpng.png',fullPage:true});
await p.click('#quit'); await p.click('.tab[data-t=v]'); await p.selectOption('#range','fav'); console.log('voice fav:', await p.textContent('#cnt'));
// 再読み込み後も残るか
await p.reload(); await p.waitForSelector('#todict'); console.log('after reload fav tab:', await p.textContent('.tab[data-t=f]'));
ck('エラーなし',!errs.length,errs); await b.close();});
