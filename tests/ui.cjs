
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'paperlist-test-')),root=path.resolve(__dirname,'..');
const pics=path.join(root,'previews');fs.mkdirSync(pics,{recursive:true});
let server,browser,page;
async function launch(){
  server=spawn('/usr/bin/python3',['-B','app.py','--no-open','--data-dir',tmp],{cwd:root,stdio:['ignore','pipe','inherit']});
  const url=await new Promise((resolve,reject)=>{
    let s='';server.stdout.on('data',v=>{s+=v;const hit=s.match(/http:\/\/127\.0\.0\.1:\d+\/#[\w-]+\n/);if(hit)resolve(hit[0].trim())});
    server.on('exit',()=>reject(Error('服务已关闭')));
  });
  await page.goto(url);await page.waitForSelector('.hero');
}
async function snap(name){await page.screenshot({path:path.join(pics,name+'.png'),fullPage:true});}
async function ready(sel){
  await page.waitForSelector(sel+', #error',{timeout:72000});
  const err=await page.locator('#error').count();
  if(err)throw Error(await page.locator('#error').textContent());
}
const click=a=>page.click('[data-action="'+a+'"]');
const stop=()=>{if(!server||server.exitCode!=null)return;return new Promise(done=>{server.once('exit',done);server.kill('SIGINT')})};
(async()=>{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking','--disable-sync']});
  page=await browser.newPage({viewport:{width:1360,height:882},locale:'zh-CN'});
  page.setDefaultTimeout(8000);
  const issues=[];page.on('pageerror',e=>issues.push(e.message));
  await launch();
  await snap('home');
  await page.fill('[name=name]','Barbara Liskov');await page.fill('[name=unit]','MIT');
  await page.click('[data-form=authors] button[type=submit]');
  await ready('.candidate, #choices .choice');
  if(await page.locator('.candidate').count())await click('person');
  await ready('#choices .choice');
  console.log('DBLP',await page.locator('#pickCount').innerText());
  assert.equal(await page.isDisabled('#commit'),true);
  await page.selectOption('#pickKind','journal');await page.check('#chooseAll');
  const n=await page.locator('.choice input:checked').count();assert(n>1);
  await page.uncheck('#chooseAll');await page.selectOption('#pickKind','');
  for(let i of [0,1,2,3,4,5,6,7])await page.locator('.choice input').nth(i).check();
  await page.locator('#choices').evaluate(el=>el.scrollTop=0);
  await page.mouse.move(0,0);await snap('choose');
  await click('commit');await ready('#list article');
  assert.equal(await page.locator('article').count(),8);
  await click('star');await page.waitForSelector('.chosen');
  await page.reload();await ready('.chosen');
  assert.equal(await page.locator('h1').textContent(),'Barbara Liskov');
  await snap('library');
  const addDoi=async()=>{
    await click('start');await click('single');
    await page.fill('dialog [name=doi]','https://doi.org/10.1038/nature14539');
    await page.click('dialog button[type=submit]');await ready('#choices .choice');
  };
  await addDoi();assert(await page.isEnabled('#commit'));await click('commit');await page.waitForSelector('article:nth-child(9)');
  await addDoi();assert(await page.isDisabled('#commit'));await click('close');
  console.log('DOI + duplicate passed');
  await click('detail');await page.fill('[name=note]','Private note');await page.click('.buttons .primary');
  await page.waitForSelector('dialog',{state:'hidden'});
  await click('transfer');const down=page.waitForEvent('download');await click('export');
  const data=JSON.parse(fs.readFileSync(await (await down).path()));
  assert.equal(data.papers.length,9);assert(data.papers.some(p=>p.note==='Private note'));
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click('stars');assert.equal(await page.locator('article').count(),1);
  await click('start');assert(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));await click('close');
  await stop();await launch();
  assert.equal(await page.locator('article').count(),9);
  const merged=page.locator('#notice');
  page.once('dialog',async d=>await d.accept());
  await page.setInputFiles('#backup',await (await down).path());
  await merged.waitFor({state:'visible'});
  assert((await merged.textContent()).includes('跳过 9 条重复记录'));
  await click('start');await page.fill('dialog [name=name]','Wei Wang');
  await page.fill('dialog [name=unit]','University of California');
  await page.click('dialog button[type=submit]');await ready('.candidate');
  const candidates=await page.locator('.candidate').count();
  console.log('Loaded exact signatures',candidates);
  assert(candidates>1);
  assert(await page.locator('#exactName').isChecked());
  assert(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await page.uncheck('#exactName');
  assert(await page.locator('.candidate').count()>candidates);
  await page.fill('#personQuery','NotARealAffiliation');
  assert.equal(await page.locator('.candidate').count(),0);
  await click('close');
  assert.deepEqual(issues,[]);console.log('Profile, selection, persistence, favorites, notes, JSON and mobile passed');
})().catch(async e=>{console.error(String(e).replace(/#[\w-]{40,}/g,'#session'));if(page)await snap('last-error').catch(()=>{});process.exitCode=1})
.finally(async()=>{await browser?.close();await stop();fs.rmSync(tmp,{force:true,recursive:true})});
