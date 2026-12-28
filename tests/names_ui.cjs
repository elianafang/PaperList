// Run with Playwright and Chrome. DBLP responses are simulated, the library is temporary.
const {chromium}=require('playwright'),{spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'paperlist-name-'));
const server=spawn('/usr/bin/python3',['-B','app.py','--no-open','--data-dir',tmp],{
  cwd:process.env.PL_TEST_SITE||path.resolve(__dirname,'..'),stdio:['ignore','pipe','inherit']
});
const url=new Promise((resolve,reject)=>{
  let out='';
  server.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+\/#[\w-]+\n/);if(m)resolve(m[0].trim())});
  server.on('exit',()=>reject(Error('service closed')));
});
let browser,page;
const snap=async title=>{if(process.env.PL_TEST_OUTPUT)await page.screenshot({path:path.join(process.env.PL_TEST_OUTPUT,title+'.png'),fullPage:true})};
const mock={name:'Mingyuan Li 0001',pid:'mock/1',units:['Demo University'],aliases:[],exact:true,match:'match'};
const errors=[],queries=[];
(async()=>{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args:['--disable-background-networking','--disable-sync']});
  page=await browser.newPage({viewport:{width:1200,height:900},locale:'zh-CN'});
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);
  await page.route('**/api/authors',route=>{
    const request=route.request().postDataJSON();queries.push(request);
    const people=request.name==='Li Mingyuan'?[mock]:[];
    return route.fulfill({json:{people,total:people.length,next:null}});
  });
  await page.route('**/api/works',route=>route.fulfill({json:{papers:[
    {title:'Example Paper',authors:['Mingyuan Li','Other Author'],kind:'conference',year:'2026',venue:'Demo',source:'DBLP',exists:false}
  ]}}));
  await page.goto(await url);
  await page.waitForSelector('form[data-form=authors]');
  const examples=await page.evaluate(()=>Object.fromEntries(
    ['李明远','limingyuan','LIMINGYUAN','Lǐmíngyuǎn','李 明 遠','MingyuanLi','Li Mingyuan','欧阳明','林梅','LinMei','张三','王小明','单明','曾强','Barbara Liskov','Elizabeth','<img src=x>'].map(n=>[n,signatureIdeas(n)])));
  for(const n of ['李明远','limingyuan','LIMINGYUAN','Lǐmíngyuǎn','李 明 遠'])
    assert.deepEqual(examples[n].slice(0,2),['Li Mingyuan','Mingyuan Li']);
  assert(examples.MingyuanLi.includes('Mingyuan Li'));
  assert.deepEqual(examples['欧阳明'],['Ouyang Ming','Ming Ouyang']);
  assert.equal(examples.LinMei[0],'Lin Mei');assert.equal(examples['单明'][0],'Shan Ming');
  assert.equal(examples['曾强'][0],'Zeng Qiang');assert.equal(examples['王小明'][0],'Wang Xiaoming');
  for(const n of ['Li Mingyuan','Barbara Liskov','Elizabeth','<img src=x>'])assert.equal(examples[n].length,0);
  assert.match(await page.getAttribute('[name=name]','placeholder'),/Li Ming/);
  await snap('name-home');
  await page.click('[data-action=profile]');
  await page.fill('dialog [name=name]','liming');
  await page.click('dialog [data-value=pick]');
  assert.equal(await page.inputValue('dialog [name=name]'),'Li Ming');
  await page.click('dialog [data-value=reset]');
  assert.equal(await page.inputValue('dialog [name=name]'),'liming');
  await page.click('dialog [data-action=close]');
  await page.fill('[name=name]','limingyuan');
  await snap('name-typed');
  await page.click('[data-value=pick]');assert.equal(await page.inputValue('[name=name]'),'Li Mingyuan');
  await page.click('[data-value=reset]');assert.equal(await page.inputValue('[name=name]'),'limingyuan');
  await page.fill('[name=name]','李明远');
  await page.fill('[name=unit]','Demo University');
  await page.press('[name=name]','Enter');
  assert.equal(queries.length,0);
  await page.waitForSelector('[data-prompt="1"]');
  await snap('name-prompt');
  await page.click('[data-value=pick]');
  await page.waitForSelector('#choices .choice');
  assert.deepEqual(queries,[{name:'Li Mingyuan',unit:'Demo University'}]);
  assert(await page.isChecked('#useProfile'));
  await page.check('#chooseAll');await snap('name-import');
  await page.click('#commit');await page.waitForSelector('article');
  assert.equal(await page.textContent('h1'),'李明远');
  assert.equal(await page.textContent('article .authors strong'),'Mingyuan Li');
  await page.click('button[data-action=profile]');await page.waitForSelector('dialog [name=aliases]');
  assert.equal(await page.inputValue('[name=aliases]'),'Li Mingyuan, Mingyuan Li');
  await page.waitForFunction(()=>document.querySelector('#matchReport b')?.textContent.includes('1 / 1'));
  assert(await page.isChecked('[name=dblpPid]'));
  await page.fill('[name=aliases]','Other Name');
  await page.waitForFunction(()=>document.querySelector('#matchReport b')?.textContent.includes('0 / 1'));
  await page.click('dialog [data-value=pick]');
  assert.equal(await page.inputValue('[name=aliases]'),'Other Name, Li Mingyuan');
  assert.equal(await page.inputValue('[name=name]'),'李明远');
  await page.waitForFunction(()=>document.querySelector('#matchReport b')?.textContent.includes('1 / 1'));
  await snap('name-profile');await page.click('dialog [data-action=close]');
  await page.click('[data-action=start]');
  const field=page.locator('dialog [name=name]');
  await field.fill('limingyuan');
  await page.click('dialog [data-value=pick]');
  await page.click('dialog [data-action=single]');await page.click('dialog [data-action=find]');
  assert.equal(await field.inputValue(),'Li Mingyuan');
  await page.click('dialog [data-value=reset]');
  assert.equal(await field.inputValue(),'limingyuan');
  await snap('name-dialog');
  for(const width of [820,390,320]){
    await page.setViewportSize({width,height:800});
    assert(await page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth));
    if(width===390)await snap('name-narrow');
  }
  await page.click('dialog [data-value=raw]');
  await page.waitForSelector('#peopleList');
  assert.equal(queries[1].name,'limingyuan');
  await page.click('dialog [data-action=again]');await field.fill('Barbara Liskov');
  await page.click('dialog [type=submit]');await page.waitForSelector('#peopleList');
  assert.equal(queries[2].name,'Barbara Liskov');assert.equal(queries.length,3);
  assert.deepEqual(errors,[]);console.log('OK: local name suggestions, explicit query, DBLP import, bylines, aliases, tabs, raw search, mobile');
})().catch(async e=>{console.error(errors,String(e.stack).replace(/#[\w-]{40,}/g,'#session'));if(page)await snap('name-error').catch(()=>{});process.exitCode=1})
.finally(async()=>{await browser?.close();server.kill('SIGTERM');fs.rmSync(tmp,{force:true,recursive:true})});
