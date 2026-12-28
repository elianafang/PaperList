// Offline, isolated end-to-end test. Only simulated publications are used.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.env.PL_TEST_SITE||path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'PaperList-cv-test-'));
const out=process.env.PL_TEST_OUTPUT||tmp;
const server=spawn('/usr/bin/python3',['-B','app.py','--no-open','--data-dir',tmp],{cwd:root,stdio:['ignore','pipe','inherit']});
const address=new Promise((resolve,reject)=>{
  let s='';
  server.stdout.on('data',v=>{s+=v;const hit=s.match(/http:\/\/127\.0\.0\.1:\d+\/#[\w-]+\n/);if(hit)resolve(hit[0].trim())});
  server.on('exit',()=>reject(Error('test service closed')));
});
const titles=['A Geometric View of Representations in Multimodal Learning',
'Learning Local Features for Long-Term Visual Navigation',
'从局部观测到全局推理的多视角三维感知方法',
'Robust Visual Retrieval with Sparse Language Supervision',
'Evaluating Multilingual Models in Low-Resource Settings',
'Collaborative Reasoning for Neural Scene Understanding',
'Video Segmentation from Partial Annotations',
'Cross-View Correspondence in Dynamic Environments',
'基于结构化特征的跨领域图像检索',
'Detecting Subtle Changes Across Time in Aerial Imagery',
'Beyond the Benchmark: A Reproducible Protocol for Evaluating Open-World Object Detection in Dynamic Scenes',
'Language-Guided Image Restoration in the Wild'];
const papers=titles.map((title,i)=>({title,authors:i%3===0?['Mei Lin','Chris Park','Y. Sun']:i%3===1?['Dana Li','罗青','Mei Lin']:['周宇','林梅','陈岩'],
  kind:i%2?'journal':'conference',venue:i%2?'Journal of Visual Learning':'Conference on Vision and Language',
  doi:'10.1200/example-'+i,year:String(2026-Math.floor(i/4)),note:'secret-must-be-absent'}));
papers.push({title:'NOT MY PAPER',authors:['Emily Song','Robert M. Lee'],kind:'preprint',year:'2022',star:true});
let page,browser;
const snap=async name=>{if(out!==tmp)await page.screenshot({path:path.join(out,name+'.png')})};
const choose=a=>page.locator('[data-action="'+a+'"]').first().click();
const download=async(fmt,name)=>{
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-action=cv][data-value='+fmt+']')]);
  assert(file.suggestedFilename().endsWith('.'+fmt));await file.saveAs(path.join(out,name+'.'+fmt));
};
(async()=>{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--disable-background-networking','--disable-sync']});
  page=await browser.newPage({viewport:{width:1280,height:930},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
  await page.goto(await address);await page.waitForSelector('.hero');
  await choose('academic');await page.waitForSelector('.metrics');
  assert.equal(await page.locator('.metrics button b').first().innerText(),'0');
  await snap('empty');
  await choose('profile');
  const fields={name:'林梅',unit:'东湾大学信息科学学院',aliases:'Mei Lin, Lin Mei',position:'助理教授',
    email:'mei.lin@example.org',research:'多模态学习、三维感知、图像检索',education:'2016–2021  北岭大学，计算机科学博士\n2012–2016  南城大学，软件工程学士',
    experience:'2023 年至今  东湾大学，助理教授\n2021–2023  海岸研究院，博士后',
    projects:'2024–2026  多视角场景感知研究，项目负责人',awards:'2025 年  青年学者研究奖'};
  for(const [k,v] of Object.entries(fields))await page.fill('dialog [name='+k+']',v);
  await page.evaluate(()=>document.querySelector('dialog').scrollTop=0);
  await snap('form');await page.click('dialog button.primary');await page.waitForSelector('dialog',{state:'hidden'});
  await page.evaluate(async p=>{await api('add',{papers:p})},papers);await page.reload();await page.waitForSelector('article');
  await snap('home');await choose('academic');await page.waitForSelector('.metrics');
  assert.deepEqual(await page.locator('.metrics b').allTextContents(),['12','6','6','4','0','4']);
  await page.locator('.paper').nth(1).click();
  await page.check('#corr');await page.check('#cofirst');await snap('details');
  await page.click('dialog .primary');await page.waitForSelector('dialog',{state:'hidden'});
  assert.deepEqual(await page.locator('.metrics b').allTextContents(),['12','6','6','5','1','4']);
  await page.waitForSelector('#notice',{state:'hidden'});await snap('stats');
  assert.equal(await page.getAttribute('.cvActions .primary','data-value'),'pdf');
  await download('docx','Full');await download('pdf','Full');
  await page.click('[data-value=corresponding]');assert.equal(await page.locator('article').count(),1);
  await download('docx','Selected');await download('pdf','Selected');
  await choose('review');assert.equal(await page.locator('article').count(),1);
  assert(await page.isDisabled('[data-action=cv][data-value=docx]'));
  await choose('detail');await page.selectOption('#claimPosition','p1');await page.click('dialog .primary');
  await page.waitForSelector('dialog',{state:'hidden'});assert.equal(await page.locator('.metrics b').first().innerText(),'13');
  await choose('academic');await page.click('[data-action=year][data-value="2026"]');
  assert.equal(await page.locator('article').count(),4);
  await page.fill('#query','Visual Navigation');assert.equal(await page.locator('article').count(),1);
  await choose('academic');
  for(const width of [1024,820,727,390,360,320]){
    await page.setViewportSize({width,height:860});await snap('stats-'+width);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
  }
  await page.setViewportSize({width:1170,height:820});
  await choose('home');await page.waitForSelector('article');await choose('stars');
  assert.equal(await page.locator('article').count(),1);
  await choose('home');await choose('transfer');
  const backup=page.waitForEvent('download');await choose('export');
  const saved=JSON.parse(fs.readFileSync(await (await backup).path()));
  assert.equal(saved.profile.education,fields.education);
  assert(saved.papers.some(p=>p.claim?.corresponding));
  assert(!('credits' in saved));
  await page.reload();await page.waitForSelector('.hero');await choose('academic');
  assert.deepEqual(await page.locator('.metrics b').allTextContents(),['13','6','6','6','1','4']);
  assert.deepEqual(errors,[]);console.log('OK: profile, credit, review, full and selected exports, filters and responsive views');
})().catch(async e=>{console.error(String(e.stack).replace(/#[\w-]{40,}/g,'#session'));if(page)await snap('error').catch(()=>{});process.exitCode=1})
.finally(async()=>{await browser?.close();server.kill('SIGTERM');fs.rmSync(tmp,{force:true,recursive:true})});
