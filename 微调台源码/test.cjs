const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert'),path=require('path');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
  channel:process.env.CHROME_PATH ? undefined : 'chrome',
  chromiumSandbox:process.env.TUNE_NO_SANDBOX !== '1',args:['--disable-gpu','--disable-background-networking']});
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tune-test-'));
try{
const p=await browser.newPage({viewport:{width:1600,height:1000}});p.setDefaultTimeout(4500);
p.on('pageerror',err=>console.log('pageerror',err.message.slice(0,200)));p.on('dialog',d=>d.accept());
// Serve only the selected test document in memory. Never contact an external site.
const testURL='http://localhost/tuner-test';
let documentBody;
await p.route('**/*',r=>r.request().url()===testURL
  ? r.fulfill({contentType:'text/html; charset=utf-8',body:documentBody})
  : r.abort());
const open=async f=>{
  documentBody=fs.readFileSync(f);
  await p.goto(testURL);
  await p.waitForTimeout(330);
};
const ui=s=>p.locator('#tune-studio-panel '+s), click=async s=>ui(s).click(),edit=async s=>{await click('#start');await p.locator(s).first().click()},done=()=>click('#done');
async function dl(action,name){const evt=p.waitForEvent('download');await action();const d=await evt;const fp=path.join(tmp,name+'.html');await d.saveAs(fp);return fp}
const verify=async(s,v)=>{await p.waitForTimeout(190);let actual=await p.locator(s).first().innerText();assert.equal(actual.trim(),v)};
const login=async()=>{await p.evaluate(()=>{pickEnd('admin');document.querySelector('#login-pwd').value='demo';document.querySelector('#login-cap').value=document.querySelector('#cap-img').textContent.trim()});await p.locator('.login-btn').click();await p.waitForTimeout(220);await p.locator('#innovation-portal [onclick="IP.filling()"]').first().click();await p.waitForTimeout(230)};
const btn='.login-btn',portal='#innovation-portal [onclick="IP.workspace()"]',rejection='#page-filling [onclick^="fillReject("]',confirm='#modal-foot [onclick^="fillRejectOk("]';
// The application rebuilds a list with new rows before existing ones. Keep
// deletions scoped to the original item, even when another item has the same text.
const listSource=path.join(tmp,'list.html');
fs.writeFileSync(listSource,`<!doctype html><html><meta charset="utf-8"><body>
  <dialog id="info"><h2>详情</h2><div id="items"></div></dialog>
  <script>
    function render(names){
      document.querySelector('#items').innerHTML=names.map(([name,label])=>
        '<span>'+name+'<small>'+label+'</small></span>').join('');
    }
    render([['甲','旧版'],['乙','新版']]);
    document.querySelector('dialog').showModal();
  </script></body></html>`);
await open('原型微调台.html');
const listFile=await dl(()=>p.locator('input').setInputFiles(listSource),'list-edit');
await open(listFile);
const labels=p.locator('#items small');
const redraw=async(rows,expected)=>{
  await p.evaluate(rows=>render(rows),rows);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  assert.deepStrictEqual(await labels.evaluateAll(nodes=>nodes.map(n=>!!n.getClientRects().length)),expected);
};
await edit('#items small');
await click('#remove');
await labels.nth(1).click();
await click('#remove');
await done();
const shifted=[['丙','旧版'],['丁','新版'],['乙','新版'],['甲','旧版']];
await redraw(shifted,[true,true,false,false]);
await redraw([['丙','旧版'],['丁','新版']],[true,true]);
await redraw([['戊','新增'],['甲','旧版'],['甲','旧版']],[true,true,true]);
await redraw(shifted,[true,true,false,false]);
await click('#start');
const listSave=await dl(()=>click('#save'),'list-saved');
const listDemo=await dl(()=>click('#demo'),'list-demo');
for(const file of [listDemo,listSave]){
  await open(file);
  await redraw(shifted,[true,true,false,false]);
}
await click('#start');
await click('#trash summary');
await ui('#deleted button').first().click();
assert(await labels.nth(3).isVisible());
assert(await labels.nth(2).isHidden());
await click('#undo');
assert(await labels.nth(3).isHidden());
console.log('shifted labels, same text in other items, ambiguous matches, persistence and restore OK');

await open('原型微调台.html');
const dialogs=await dl(()=>p.locator('input').setInputFiles('微调台源码/fixtures/dialogs.html'),'dialogs');
await open(dialogs);
const editTitle=async(selector,title)=>{
  await edit(selector);
  await ui('#texts textarea').first().fill(title);
  await verify(selector,title);
  await done();
};
await p.click('#custom');
await editTitle('.mask h2','新分类列表');
await p.click('.mask button');
await p.click('#native');
await editTitle('#categories h2','主题分类设置');
await p.click('#more');
await editTitle('#details h2','分类信息');
await p.click('#details button');
await editTitle('#categories h2','分类管理');
await p.click('#close');
await click('#start');
const dialogsSaved=await dl(()=>click('#save'),'dialogs-saved');
await open(dialogsSaved);
await p.click('#native');
await verify('#categories h2','分类管理');
await p.click('#close');
await p.click('#custom');
await verify('.mask h2','新分类列表');
await p.click('.mask button');
console.log('overlay, native dialogs, nested removal and reopen OK');

await open('原型微调台.html');
const portalFile=await dl(()=>p.locator('input').setInputFiles('微调台源码/fixtures/portal.html'),'portal');
await open(portalFile);
await edit(btn);await ui('#texts textarea').first().fill('进入平台');await verify(btn,'进入平台');
await click('#undo');assert.notEqual((await p.locator(btn).innerText()).trim(),'进入平台');await click('#redo');await verify(btn,'进入平台');
const b=await p.locator(btn).boundingBox();await p.mouse.move(b.x+50,b.y+30);await p.mouse.down();await p.mouse.move(b.x+31,b.y+40,{steps:4});await p.mouse.up();await p.waitForTimeout(320);
const b2=await p.locator(btn).boundingBox();console.log('delta',b2.x-b.x,b2.y-b.y);assert(Math.abs(b2.x-b.x+19)<1);
if(await ui('#panel').evaluate(e=>!e.classList.contains('left')))await click('#swap');await done();await login();console.log('login OK');
await p.locator(rejection).first().click();await edit(confirm);await ui('#texts textarea').first().fill('退回修改');await verify(confirm,'退回修改');await done();
await p.locator('#modal-foot button').first().click();await p.locator(rejection).first().click();await verify(confirm,'退回修改');
console.log('modal OK');await p.locator('#modal-foot button').first().click();await p.evaluate(()=>IP.show('home'));await edit(portal);await ui('#texts textarea').first().fill('我的工作台');await done();await verify(portal,'我的工作台');await p.evaluate(()=>{IP.show('services');IP.show('home')});await verify(portal,'我的工作台');console.log('dynamic home OK');
await click('#start');let d1=await dl(()=>click('#save'),'edit'),d2=await dl(()=>click('#demo'),'demo');
for(let f of [d1,d2]){await open(f);await p.evaluate(()=>IP.logout());await verify(btn,'进入平台');assert(Math.abs((await p.locator(btn).boundingBox()).x-b2.x)<1);assert.equal(await p.locator('#tune-studio-panel').count(),f===d1?1:0);await login();await p.locator(rejection).first().click();await verify(confirm,'退回修改');await p.locator('#modal-foot button').first().click();await p.evaluate(()=>IP.show('home'));await verify(portal,'我的工作台');await p.locator(portal).click();await p.waitForTimeout(250);assert(await p.locator('#page-work1').isVisible());console.log(path.basename(f),'reopened OK',fs.statSync(f).size)}
await open('原型微调台.html');let reimport=await dl(()=>p.locator('input').setInputFiles(d2),'reimport');await open(reimport);await p.evaluate(()=>IP.logout());await verify(btn,'进入平台');await click('#start');console.log('reimport OK');
await open('原型微调台.html');let sample=await dl(()=>p.locator('input').setInputFiles('微调台源码/fixtures/booking.html'),'sample');await open(sample);await edit('#submit');await ui('#texts textarea').first().fill('现在预订');await done();await verify('#submit','现在预订');await p.locator('#submit').click();await verify('#submit','取消预约');await p.locator('#submit').click();await verify('#submit','现在预订');console.log('sample OK');
await open(portalFile);
const txt=()=>ui('#texts textarea').first(),newitem='[data-tune-added]';
await edit(btn);await txt().fill('');await verify(btn,'');await done();await edit(btn);await txt().fill('登录系统');await verify(btn,'登录系统');
await click('#duplicate');await txt().fill('快速登录');await click('#link');await p.locator(btn).click();
await click('#addInput');await txt().fill('测试输入');await click('#addText');await txt().fill('备注内容');
assert.equal(await p.locator(newitem).count(),3);await click('#remove');assert.equal(await p.locator(newitem).count(),2);await click('#undo');assert.equal(await p.locator(newitem).count(),3);
await done();console.log('clear, duplicate, inputs, undo OK');
await p.evaluate(()=>{pickEnd('admin');document.querySelector('#login-pwd').value='demo';document.querySelector('#login-cap').value=document.querySelector('#cap-img').textContent.trim()});
await p.locator('button[data-tune-added]').click();await p.waitForTimeout(300);
await edit(portal);await click('#addButton');await txt().fill('新入口');await click('#link');await p.locator(portal).click();await done();
await p.evaluate(()=>{IP.show('services');IP.show('home')});await p.waitForTimeout(300);
const extra='#innovation-portal button[data-tune-added]';await verify(extra,'新入口');await p.locator(extra).click();await p.waitForTimeout(240);assert(await p.locator('#page-work1').isVisible());console.log('dynamic linked button OK');
await p.evaluate(()=>IP.filling());await p.locator(rejection).first().click();await edit(confirm);await click('#remove');assert(await p.locator(confirm).isHidden());
await click('#undo');assert(await p.locator(confirm).isVisible());await click('#redo');assert(await p.locator(confirm).isHidden());await done();
await p.locator('#modal-foot button').first().click();await p.locator(rejection).first().click();await p.locator(confirm).waitFor({state:'attached'});await p.locator(confirm).waitFor({state:'hidden'});assert(await p.locator(confirm).isHidden());
await click('#start');const two=await dl(()=>click('#save'),'V2Edit'), view=await dl(()=>click('#demo'),'V2Demo');
for(const f of [two,view]){
 await open(f);await p.evaluate(()=>IP.logout());await p.waitForTimeout(350);
 await verify(btn,'登录系统');await verify('button[data-tune-added]','快速登录');await verify('span[data-tune-added]','备注内容');
 assert.equal(await p.locator('input[data-tune-added]').getAttribute('placeholder'),'测试输入');
 await login();await p.locator(rejection).first().click();await p.waitForTimeout(200);assert(await p.locator(confirm).isHidden());
 if(f===two){await click('#start');await click('#trash summary');await click('#deleted button');assert(await p.locator(confirm).isVisible());await done()}
 console.log(f,'persist OK')
}
await open('原型微调台.html');let upgrade=await dl(()=>p.locator('input').setInputFiles(view),'v2import');await open(upgrade);await p.evaluate(()=>IP.logout());await verify('span[data-tune-added]','备注内容');console.log('v2 import OK');

const mock=path.join(tmp,'nest.html');fs.writeFileSync(mock,'<!doctype html><html><meta charset="UTF-8"><body><main><div><span>标题</span></div><div>第二行</div></main></body></html>');
await open('原型微调台.html');let generic=await dl(()=>p.locator('input').setInputFiles(mock),'generic');await open(generic);await edit('main span');await click('#up');await ui('#where').selectOption('inside');await click('#addButton');await txt().fill('嵌套按钮');await done();await p.waitForTimeout(420);await verify('main button','嵌套按钮');
await edit('main span');await txt().fill('');await click('#trash summary');await click('#deleted button');await verify('main span','标题');await done();
await edit('main div:nth-child(2)');await ui('#where').selectOption('before');await click('#addInput');await done();assert.equal(await p.locator('main > input').count(),1);await verify('main button','嵌套按钮');console.log('nested OK');
const legacy=path.join(tmp,'legacy.html'),builder=Function(fs.readFileSync('微调台源码/core-v1.js','utf8')+';return makeFile')();fs.writeFileSync(legacy,builder(fs.readFileSync('微调台源码/fixtures/booking.html','utf8'),'预约',{},true));
await open(legacy);await edit('#submit');await txt().fill('新版预约');const myold=await dl(()=>click('#save'),'myold');await open('原型微调台.html');const updated=await dl(()=>p.locator('input').setInputFiles(myold),'updated');await open(updated);await verify('#submit','新版预约');await edit('#submit');await click('#addText');assert.equal(await p.locator(newitem).count(),1);console.log('v1 edit migrate OK');
}finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true})}})().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1})
