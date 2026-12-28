// Isolated UI exercise. A mock release server handles every update request.
const {chromium}=require('playwright'),{spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'paperlist-update-ui-'));
const service=spawn('/usr/bin/python3',['-B','app.py','--no-open','--data-dir',tmp],{
  cwd:process.env.PL_TEST_SITE||path.resolve(__dirname,'..'),stdio:['ignore','pipe','inherit']
});
const url=new Promise((resolve,reject)=>{
  let out='';
  service.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+\/#[\w-]+\n/);if(m)resolve(m[0].trim())});
  service.on('exit',()=>reject(Error('service closed')));
});
let browser;
(async()=>{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--disable-background-networking','--disable-sync']});
  const page=await browser.newPage({viewport:{width:1200,height:880},locale:'zh-CN'});
  page.setDefaultTimeout(5000);
  const calls=[],errors=[];
  let s={version:'0.1.1',latest:'0.1.2',available:true,canInstall:true,desktop:true,signed:true,phase:'available',
    schedule:true,automatic:true,notes:'改进作者署名识别\n支持 PDF 和 Word 导出',last:1700000000};
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/updates',async route=>{
    const a=route.request().postDataJSON();calls.push(a.action);
    if(a.action==='settings')s.automatic=a.automatic;
    if(a.action==='later')s.later=true;
    if(a.action==='download')s.prepared=true;
    if(a.action==='install')s.phase='installing';
    s.autoReady=s.automatic&&!s.later&&s.phase==='available';
    await route.fulfill({json:s});
  });
  const idle=()=>page.evaluate(()=>{
    const prev=Date.now();
    Date.now=()=>prev+90000;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.goto(await url);await page.waitForSelector('#updates span');
  await page.click('#updates');await page.waitForSelector('[data-update=install]');
  if(process.env.PL_TEST_OUTPUT)await page.screenshot({path:path.join(process.env.PL_TEST_OUTPUT,'update-ui.png')});
  await page.uncheck('[data-pref=automatic]');
  await page.waitForFunction(()=>!document.querySelector('[data-pref=automatic]').checked);
  await page.click('[data-update=later]');await page.waitForSelector('dialog',{state:'hidden'});
  assert(calls.includes('later'));assert(calls.includes('settings'));assert(!s.automatic);
  s.later=false;s.automatic=true;
  await page.fill('main [name=name]','李明');await idle();
  await page.waitForTimeout(250);assert(!calls.includes('download'));
  await page.click('#updates');await page.waitForSelector('[data-update=install]:disabled');
  await page.click('dialog [data-action=close]');
  await page.fill('main [name=name]','');
  await page.click('[data-action=profile]');await idle();await page.waitForTimeout(200);
  assert(!calls.includes('download'));
  await page.click('dialog [data-action=close]');
  await idle();
  await page.waitForSelector('dialog [data-action=close]:disabled');
  assert.deepEqual(calls.slice(-2),['download','install']);assert.deepEqual(errors,[]);
  console.log('PASS: update panel, opt out, later, draft protection and automatic installation when idle');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{
  await browser?.close();service.kill('SIGTERM');fs.rmSync(tmp,{force:true,recursive:true});
});
