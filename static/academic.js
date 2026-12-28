'use strict';
// Only local profile editing uses these fields. Author lookup still posts name and unit alone.
let academic=false, role='', cvBusy=false;
const credit=p=>state.credits?.[p.id]||{};
const mine=()=>state.papers.filter(p=>credit(p).mine);
const reviewing=()=>academic&&role==='review';
const matchesRole=p=>!role||reviewing()||credit(p)[role];
const narrowed=()=>academic&&!!(search.trim()||kind||venue||year||role);
const roles={first:'第一作者',corresponding:'通讯作者',last:'末位作者'};

function cvActions(){
  return `<div class="cvActions">
    <button class="primary" data-action="cv" data-value="pdf" title="导出 PDF 学术简历">${ic('download',17)}<span>导出学术简历</span><b>PDF</b></button>
    <button class="secondary" data-action="cv" data-value="docx" aria-label="导出可编辑的 Word 学术简历" title="下载可编辑的 Word 学术简历">Word</button>
  </div>`;
}

function academicOverview(papers){
  const count=k=>papers.filter(p=>credit(p)[k]).length;
  const series=[
    ['all','全部成果',papers.length],
    ['journal','期刊论文',papers.filter(p=>p.kind==='journal').length],
    ['conference','会议论文',papers.filter(p=>p.kind==='conference').length],
    ...Object.entries(roles).map(([k,v])=>[k,v,count(k)])
  ];
  const selected=role||(kind||'all'), joint=count('cofirst');
  return `<section class="results" aria-label="个人成果统计">
    <div class="metrics">${series.map(([key,label,n])=>`<button data-action="metric" data-value="${key}" aria-pressed="${key===selected}">
      <span>${label}</span><b>${n}</b></button>`).join('')}</div>
    <div class="creditHelp"><p>${state.profile.name?
      `按姓名、别名和逐篇确认的署名统计。第一作者含共同一作${joint?' '+joint+' 项':''}，通讯作者需手动标记。`:'填写姓名和发表时使用的署名，即可从论文库中识别本人成果。'}</p>
      <button class="quiet" data-action="profile">${ic('edit',15)}编辑署名与简历</button></div>
  </section>`;
}

function listBase(){
  if(academic)return state.papers.filter(p=>reviewing()?!credit(p).mine:credit(p).mine);
  return state.papers.filter(p=>!stars||p.star);
}
function visiblePapers(base){
  return base.filter(p=>(!academic||matchesRole(p))&&(!year||year===p.year)&&(!kind||kind===p.kind)
     &&(!venue||venue===p.venue)&&matches(p,search));
}

function markCredit(p){
  const c=credit(p);
  if(!c.mine)return reviewing()?`<span class="tag">${({excluded:'已排除',ambiguous:'有多个同名署名',differentPid:'DBLP ID 不同'})[c.reason]||'未匹配'}</span>`:'';
  const labels=[c.cofirst?'共同一作':c.first?'一作':'',c.corresponding?'通讯':'',c.last?'末位':''].filter(Boolean);
  if(!labels.length&&academic)labels.push(c.position?`第 ${c.position} 作者`:'本人作品');
  return labels.map(s=>`<span class="tag roleTag">${s}</span>`).join('');
}

function cvFields(user){
  const input=(title,key,placeholder,max=120)=>`<label>${title}<input name="${key}" maxlength="${max}" value="${esc(user[key])}" placeholder="${placeholder}"></label>`;
  const area=(title,key,placeholder)=>`<label>${title}<textarea name="${key}" maxlength="4000" placeholder="${placeholder}">${esc(user[key])}</textarea></label>`;
  return `<form data-form="profile" class="resumeForm">
    <div class="box">
      ${profileFields(user)}
      ${user.dblpPid?`<label class="pidBinding"><input type="checkbox" name="dblpPid" value="${esc(user.dblpPid)}" checked>关联我的 DBLP ID　${esc(user.dblpPid)}</label>`:''}
      ${input('其他署名','aliases','如 Mei Lin, Lin Mei, 林梅，用逗号分隔',1000)}
      <p class="inputHelp">支持姓和名顺序互换，别名只用于本机识别。可在论文详情中单独确认或排除。</p>
      <div id="matchReport" role="status" hidden></div>
      <h3>简历资料 <small>选填，空白栏目将自动省略</small></h3>
      <div class="pair">${input('职称 / 职务','position','如 副教授') }${input('联系邮箱','email','用于学术联系',254)}</div>
      ${input('个人主页','website','https://…',400)}
      ${area('研究方向','research','简述研究领域与研究兴趣')}
      ${area('教育经历','education','每行一段，填写起止时间、院校、专业和学位')}
      ${area('工作与学术经历','experience','每行一段，填写时间、单位和职务')}
      ${area('科研项目','projects','填写项目名称、本人职责和时间')}
      ${area('奖励与荣誉','awards','填写年份和奖项名称')}
    </div>
    <div class="buttons"><button type="button" data-action="close">取消</button><button class="primary">保存资料</button></div>
  </form>`;
}

function bindClaim(p){
  const box=$('#claim');
  if(!box)return;
  const source=$('textarea[name=authors]'), c=credit(p);
  const byline=()=>source.value.split('\n').map(v=>v.trim()).filter(Boolean);
  if(!state.profile.name){
    box.innerHTML='<p>在个人资料中设置姓名后，可以确认这篇论文的署名。</p>';return;
  }
  const label=c.reason==='identifier'?`DBLP ID 匹配第 ${c.position} 作者`:c.reason==='matched'?`自动识别为第 ${c.position} 作者`:'按姓名和别名自动识别';
  function draw(changed){
    const choices={'auto':changed?'按新署名自动识别':label};
    byline().forEach((s,i)=>choices['p'+(i+1)]=`第 ${i+1} 作者　${s}`);
    choices.p0='计入我的成果，署名位置未知';
    choices.exclude='不计入我的成果';
    const chosen=changed?'auto':c.reason==='excluded'?'exclude':c.reason==='confirmed'?'p'+c.position:'auto';
    box.innerHTML=`<label>我的署名${select('claimPosition','我的署名',choices,chosen)}</label>
      <div class="creditFlags"><label><input type="checkbox" id="cofirst" ${!changed&&c.cofirst?'checked':''}>共同第一作者</label>
      <label><input type="checkbox" id="corr" ${!changed&&c.corresponding?'checked':''}>通讯作者</label></div>
      <small id="claimHint"></small>`;
    const position=$('#claimPosition');
    function update(){
      const unknown=position.value==='auto'&&(changed||!['matched','identifier'].includes(c.reason));
      const excluded=position.value==='exclude';
      for(const flag of $$('.creditFlags input')){
        flag.disabled=unknown||excluded;
        if(flag.disabled)flag.checked=false;
      }
      $('#claimHint').textContent=excluded?'仅保留在论文库，不进入个人统计或简历。':unknown?
        '如为本人作品，请选择署名位置，或选择「署名位置未知」。':'角色可重叠，一篇作品在总数中只计一次。';
    }
    position.onchange=update;
    update();
  }
  draw(false);
  source.oninput=()=>draw(true);
}
function claimFields(p){
  const element=$('#claimPosition');
  if(!element)return {};
  const v=element.value,cofirst=$('#cofirst').checked,corresponding=$('#corr').checked;
  if(v==='auto'&&!cofirst&&!corresponding)return {claim:null};
  const position=v==='exclude'?-1:v==='auto'?credit(p).position:Number(v.slice(1));
  return {claim:{position,cofirst,corresponding}};
}

function updateCVButtons(items){
  const disabled=reviewing()||(narrowed()&&!items.length);
  for(const button of $$('[data-action=cv]'))button.disabled=disabled||cvBusy;
  const label=$('.cvActions .primary span');
  if(label)label.textContent=narrowed()&&!reviewing()?`导出简历（${items.length} 项）`:'导出学术简历';
}
async function exportCV(format='pdf'){
  if(cvBusy||reviewing())return;
  if(!state.profile.name){showProfile();showError('请先填写姓名，保存后即可匹配本人成果。');return}
  if(!state.papers.length){ctx={};importPanel();return}
  if(!mine().length){
    showProfile();
    showError('请先添加论文上使用的署名，确认下方匹配数量后保存。也可以在「成果统计 → 核对署名」逐篇确认。');return;
  }
  const options={format};
  if(narrowed())options.ids=visiblePapers(listBase()).map(p=>p.id);
  const name=state.profile.name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,55);
  cvBusy=true;updateCVButtons(visiblePapers(listBase()));
  const controls=$('.cvActions');
  controls?.setAttribute('aria-busy','true');
  try{
    if(window.paperListWindows){
      const result=await api(format==='pdf'?'cv-print':'cv',options);
      if(await windowsSave(format,name+'-学术简历',result))say('已保存 '+(format==='pdf'?'PDF':'Word')+' 简历');
      return;
    }
    const file=await api('cv',options);
    if(!file.size)throw Error('未生成简历，请重试。');
    const uri=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.href=uri;link.download=`${name}-学术简历.${format}`;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(uri),60000);
    say(`已生成 ${format==='docx'?'Word':'PDF'} 简历，含 ${options.ids?.length??mine().length} 项成果`);
  }finally{
    cvBusy=false;controls?.removeAttribute('aria-busy');updateCVButtons(visiblePapers(listBase()));
  }
}

// Only the Windows WebView host enables this bridge. Construct the print tree
// from the same public fields as Word. Never print the live library or notes.
let savingOnWindows=false;
async function windowsSave(format,name,data){
  if(savingOnWindows)throw Error('请先完成上一次保存。');
  savingOnWindows=true;
  let page,listener;
  const bridge=window.chrome.webview;
  try{
    let payload='';
    if(format==='pdf'){
      page=document.createElement('section');page.id='cvPrint';
      for(const block of data.blocks){
        const p=document.createElement('p');
        const [size,bold,color,before,after]=data.styles[block.style];
        Object.assign(p.style,{fontSize:size+'pt',fontWeight:bold?'bold':'normal',color:'#'+color,
          paddingTop:before+'pt',paddingBottom:after+'pt',breakAfter:block.keep?'avoid':'auto'});
        for(const run of block.runs){
          const el=document.createElement(run.url?'a':run.bold?'b':'span');
          el.textContent=run.text;
          if(run.url&&/^https:\/\/(doi|dblp)\.org\//.test(run.url))el.href=run.url;
          p.append(el);
        }
        page.append(p);
      }
      document.body.append(page);
      await document.fonts.ready;
    }else{
      payload=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.onerror=()=>reject(Error('文件读取失败。'));
        reader.readAsDataURL(data);
      });
    }
    return await new Promise((resolve,reject)=>{
      listener=event=>{
        if(event.data==='saved'||event.data==='cancel')resolve(event.data==='saved');
        else if(event.data==='failed')reject(Error('未能保存文件，请检查目标文件夹和磁盘空间后重试。'));
      };
      bridge.addEventListener('message',listener);
      bridge.postMessage([format,name.replace(/[\r\n]/g,'_'),payload].join('\n'));
    });
  }finally{
    if(listener)bridge.removeEventListener('message',listener);
    page?.remove();savingOnWindows=false;
  }
}
