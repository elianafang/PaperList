'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const symbols={
 lock:'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2 M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
 download:'M12 3v12m-5-5 5 5 5-5 M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 upload:'M12 16V3m-5 5 5-5 5 5 M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 plus:'M12 5v14M5 12h14',close:'M6 6l12 12M6 18 18 6',edit:'M14 6l4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z',
 school:'M2 9l10-5 10 5-10 5zM6 11v6q6 6 12 0v-6M22 9v7',
 star:'M12 2.4l3 6.1 6.7.9-4.9 4.7 1.2 6.8-6-3.2-6 3.2 1.2-6.8-4.9-4.7 6.7-.9z',
 arrow:'M4 12h16M14 6l6 6-6 6',back:'M20 12H4m6-6-6 6 6 6',
 person:'M15 21H3v-2a6 5 0 0 1 10-4M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M20 15.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M19 18l3 3',
 link:'M11 7l3-3a4.95 4.95 0 0 1 7 7l-4 4a5 5 0 0 1-7 0M13 17l-3 3a4.95 4.95 0 0 1-7-7l4-4a5 5 0 0 1 7 0',
 search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5',
 paper:'M5 3h9l5 5v13H5zM14 3v5h5M8 12h8M8 16h5',
 chevron:'M9 5l7 7-7 7', external:'M6 18 18 6M7 6h11v11', chart:'M4 20V8M12 20V3M20 20v-8',
 check:'M4 12l5 5L20 6',books:'M4 4v16M9 5v15M14 5l5 15',
 trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 8v.1',
};
const ic=(key,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[key]}"/></svg>`;
$$('[data-icon]').forEach(i=>i.outerHTML=ic(i.dataset.icon));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const compact=s=>s.normalize('NFKD').toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu,'');
const kinds={journal:'期刊',conference:'会议',preprint:'预印本',book:'书籍',other:'其他'};
const modal=$('#modal'),main=$('#main');
let state={profile:{name:'',unit:''},papers:[]},stars=false,search='',year='',kind='',venue='',order='recent',limit=30;
let timer,activeRequest,ctx={};
const token=location.hash.slice(1)||sessionStorage.getItem('paperlist');
history.replaceState(null,'','/');
if(token)sessionStorage.setItem('paperlist',token);
async function api(route,data={},signal){
  let response;
  try{response=await fetch('/api/'+route,{method:'POST',headers:{'X-Paperlist':token||'','Content-Type':'application/json'},body:JSON.stringify(data),signal})}
  catch(e){if(e.name==='AbortError')throw e;throw Error('本机服务已断开，请重新打开 PaperList。')}
  const value=await response.json();
  if(!response.ok)throw Error(value.error||'操作未完成。');
  return value;
}
function say(text){
  const n=$('#notice');n.textContent=text;n.hidden=false;clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,3500);
}
function closeModal(){
  activeRequest?.abort();activeRequest=null;
  modal.close();modal.innerHTML='';document.body.classList.remove('hasModal');
}
modal.oncancel=e=>{e.preventDefault();closeModal()};
function dialog(title,body,cls='',back=''){
  modal.className=cls;
  modal.innerHTML=`<div class="dialogHeader">${back?iconButton(back,'返回','back'):''}<h2 id="dialogTitle">${esc(title)}</h2><div class="grow"></div>${iconButton('close','关闭','close')}</div>${body}`;
  if(!modal.open)modal.showModal();
  document.body.classList.add('hasModal');modal.scrollTop=0;
}
function iconButton(action,label,icon,extra=''){
  return `<button type="button" class="icon ${extra}" aria-label="${esc(label)}" title="${esc(label)}" data-action="${action}">${ic(icon)}</button>`;
}
function select(id,label,values,current=''){
  return `<select id="${id}" aria-label="${label}">${Object.entries(values).map(([v,t])=>`<option value="${esc(v)}" ${current===v?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
}
function reset(){search=year=kind=venue='';limit=30}
function profileFields(user){
  return `<div class="pair"><label>作者姓名<input maxlength="120" name="name" autocomplete="off" placeholder="如 Barbara Liskov" value="${esc(user.name)}" required></label><label>署名单位 <small>选填</small><input maxlength="120" name="unit" autocomplete="off" placeholder="如 MIT" value="${esc(user.unit)}"></label></div>`;
}
function entry(method,standalone=false){
  const author=method==='authors';
  const form=author?profileFields(ctx.user||state.profile):`<label>DOI 或 DOI 链接<input name="doi" value="${esc(ctx.doi)}" required maxlength="620" placeholder="10.1038/nature14539" autocomplete="off"></label>`;
  return `<form data-form="${method}" class="entry ${standalone?'standalone':''}">
    <div class="entryhead"><span class="badge ${author?'':'lilac'}">${ic(author?'person':'link',23)}</span><div><h3>${author?'按作者批量导入':'通过 DOI 添加'}</h3><p>${author?'从 DBLP 查找作者，勾选要收录的论文。':'粘贴 DOI，自动获取论文信息。'}</p></div></div>
    ${form}
    <div class="entryfoot"><span>${author?'DBLP':'Crossref / DataCite'}</span><button class="${author?'primary':'secondary'}" type="submit">${ic('search',16)}${author?'查找论文':'查询 DOI'}</button></div>
  </form>`;
}
function render(){
  const p=state.profile,all=state.papers;
  $('#navHome').classList.toggle('active',!stars);$('#navStars').classList.toggle('active',stars);
  const summary=[['论文总数',all.length],['期刊论文',all.filter(x=>x.kind==='journal').length],['会议论文',all.filter(x=>x.kind==='conference').length]];
  main.innerHTML=`<section class="hero">
    <div class="identity"><div class="name"><h1>${esc(p.name||'我的学术主页')}</h1>${iconButton('profile','编辑个人资料','edit')}</div>
    <button class="school" data-action="profile">${ic('school',21)}${esc(p.unit||(p.name?'添加署名单位':'设置姓名和署名单位'))}</button>
    <div class="stats">${summary.map(([label,n])=>`<div><b>${n}</b><span>${label}</span></div>`).join('')}</div></div>
    <img class="sheets" src="/sheets.svg" alt=""></section>
    ${!all.length&&!stars?`<div class="heading"><h2>添加第一篇论文</h2><button class="quiet" data-action="restore">${ic('upload',16)}从备份恢复</button></div><section class="imports">${entry('authors')}${entry('doi')}</section>`:
    `<section class="library"><div class="papers"><div class="heading"><h2>${stars?'我的收藏':'论文列表'}<span id="total"></span></h2>
     ${select('order','排序',{recent:'年份从新到旧',old:'年份从旧到新',added:'最近添加',title:'按标题排序'},order)}</div>
     <div class="tools"><div class="search">${ic('search')}<input id="query" type="search" placeholder="搜索标题、作者、期刊或 DOI" value="${esc(search)}"></div>
     ${select('kind','论文类型',{'':'全部类型',...kinds},kind)}</div><div id="filters"></div><div id="list"></div></div><aside></aside></section>`}
    <footer><button data-action="privacy">${ic('lock',14)}数据保存在本机</button><span></span><button data-action="transfer">导出与备份 ${ic('arrow',14)}</button></footer>`;
  if($('#list')){
    $('#query').oninput=e=>{search=e.target.value;limit=30;renderList()};
    $('#order').onchange=e=>{order=e.target.value;renderList()};
    $('#kind').onchange=e=>{kind=e.target.value;limit=30;renderList()};
    renderList();
  }
}
function byline(p,max=8){
  const me=compact(state.profile.name);
  const names=p.authors.slice(0,max).map(a=>me&&compact(a)===me?`<strong>${esc(a)}</strong>`:esc(a));
  return names.join(', ')+(p.authors.length>max?` 等 ${p.authors.length} 人`:'')||'作者信息缺失';
}
function matches(p,q){
  const blob=[p.title,...p.authors,p.venue,p.doi,p.year].join(' ').toLowerCase();
  return q.toLowerCase().trim().split(/\s+/).every(t=>blob.includes(t));
}
function meta(p){
  return `<span class="tag ${p.kind}">${kinds[p.kind]}</span><span>${esc(p.venue||'未注明出处')}</span>${p.year?`<span class="year">${esc(p.year)}</span>`:''}`;
}
function renderList(){
  const base=state.papers.filter(p=>!stars||p.star);
  const items=base.filter(p=>(!year||year===p.year)&&(!kind||kind===p.kind)&&(!venue||venue===p.venue)&&matches(p,search));
  if(order!=='added')items.sort((a,b)=>order==='title'?a.title.localeCompare(b.title):(order==='old'?1:-1)*(Number(a.year)-Number(b.year)));
  $('#total').textContent=items.length;
  $('#filters').innerHTML=[year,venue].filter(Boolean).map(s=>`<button class="chip" data-action="${s===year?'clearYear':'clearVenue'}">${esc(s)} ${ic('close',14)}</button>`).join('');
  $('#list').innerHTML=items.slice(0,limit).map(p=>`<article>
    <button class="paper" data-id="${p.id}" data-action="detail">
    <span class="title">${esc(p.title)}</span><span class="authors">${byline(p)}</span><span class="meta">${meta(p)}</span></button>
    <button class="icon favorite ${p.star?'chosen':''}" data-action="star" aria-label="${p.star?'取消收藏':'收藏'}" aria-pressed="${p.star}" data-id="${p.id}">${ic('star',20)}</button></article>`).join('')+
    (items.length>limit?`<button class="more" data-action="more">加载更多 · 还剩 ${items.length-limit} 篇</button>`:'')+
    (!items.length?`<div class="empty">${ic(stars?'star':'books',30)}<h3>${!base.length&&stars?'还没有收藏论文':'没有找到匹配的论文'}</h3><button class="link" data-action="${!base.length&&stars?'home':'reset'}">${!base.length&&stars?'查看全部论文':'清除筛选'}</button></div>`:'');
  const counts=k=>base.reduce((map,p)=>{if(p[k])map.set(p[k],(map.get(p[k])||0)+1);return map},new Map());
  const years=[...counts('year')].sort(([a],[b])=>b-a);
  const max=Math.max(1,...years.map(e=>e[1]));
  const venues=[...counts('venue')].sort((a,b)=>b[1]-a[1]).slice(0,6);
  $('aside').innerHTML=`<div class="block"><h3>${ic('chart')}按年份查看</h3><div class="years">${years.map(([y,n])=>`<button data-action="year" data-value="${y}" class="${year===y?'selected':''}">${y}<span><i style="width:${100*n/max}%"></i></span><b>${n}</b></button>`).join('')||'<p>暂无年份信息</p>'}</div></div>
    <div class="block"><h3>${ic('books')}主要发表渠道</h3>${venues.map(([v,n])=>`<button class="venue ${venue===v?'selected':''}" data-value="${esc(v)}" data-action="venue"><span>${esc(v)}</span><b>${n}</b></button>`).join('')||'<p>暂无发表记录</p>'}</div>`;
}
function importPanel(which='authors'){
  dialog('添加论文',`<div class="tabs"><button class="${which==='authors'?'on':''}" data-action="find">作者检索</button><button class="${which==='doi'?'on':''}" data-action="single">DOI 查询</button></div>${entry(which,true)}`);
  modal.querySelector('input')?.focus();
}
function showProfile(){
  dialog('编辑个人资料',`<form data-form="profile" class="box"><p>姓名和单位会显示在个人主页，并用于预填检索信息。</p>${profileFields(state.profile)}<div class="buttons"><button type="button" data-action="close">取消</button><button class="primary">保存资料</button></div></form>`);
}
function external(url,label){
  return `<a class="link" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)} ${ic('external',15)}</a>`;
}
function detail(p){
  dialog('论文详情',`<div class="box detail"><span class="meta">${meta(p)}</span><h2>${esc(p.title)}</h2>
    <p>${byline(p,Infinity)}</p>
    <div class="links">${p.doi?external('https://doi.org/'+encodeURIComponent(p.doi).replaceAll('%2F','/'),p.doi):''}
    ${p.key?external('https://dblp.org/rec/'+p.key,'DBLP 记录'):''}</div>
    <form data-form="edit" data-id="${p.id}"><label>私人笔记<textarea maxlength="8000" name="note" placeholder="记录你的想法或补充说明">${esc(p.note)}</textarea></label>
    <details><summary>编辑论文信息</summary>
    <label>标题<input name="title" value="${esc(p.title)}" required maxlength="4000"></label>
    <label>作者（每行一人）<textarea name="authors">${esc(p.authors.join('\n'))}</textarea></label>
    <label>发表渠道<input name="venue" value="${esc(p.venue)}"></label>
    <div class="pair"><label>年份<input name="year" pattern="[0-9]{4}" value="${p.year}"></label><label>类型${select('paperKind','类型',kinds,p.kind)}</label></div></details>
    <div class="buttons"><button class="danger" type="button" data-action="remove" data-id="${p.id}">${ic('trash',15)}移除</button><div class="grow"></div><button type="button" data-action="close">取消</button><button class="primary">保存</button></div></form></div>`);
}

function showError(message){
  if(!modal.open)return say(message);
  $('#error')?.remove();
  const error=document.createElement('div');
  error.id='error';error.setAttribute('role','alert');error.textContent=message;
  $('.dialogHeader').after(error);modal.scrollTop=0;
}
async function lookup(route,data){
  activeRequest?.abort();
  const job=activeRequest=new AbortController();
  const msg={authors:'正在检索 DBLP 作者档案',works:'正在读取该作者的论文',doi:'正在查询 DOI'}[route];
  dialog('添加论文',`<div class="empty"><span class="spinner"></span><h3>${msg}…</h3>
    <button class="quiet" data-action="close">取消查询</button></div>`);
  try{
    const result=await api(route,data,job.signal);
    if(job!==activeRequest)return;
    if(route==='authors'){
      const seen=new Set(ctx.people.map(p=>p.pid));
      ctx.people.push(...result.people.filter(p=>!seen.has(p.pid)));
      const ranks=['match','possible','none','unknown','other'];
      ctx.people.sort((a,b)=>Number(b.exact)-Number(a.exact)||ranks.indexOf(a.match)-ranks.indexOf(b.match));
      ctx.total=result.total;ctx.next=result.next;
      if(ctx.total===1&&ctx.people.length===1&&ctx.people[0].exact&&ranks.indexOf(ctx.people[0].match)<3)return pickPerson(0);
      authorPanel();
    }else{
      ctx.rows=result.papers;
      ctx.selected=new Set(route==='doi'&&!ctx.rows[0]?.exists?[0]:[]);
      ctx.cap=40;
      checklist();
    }
  }catch(e){
    if(job!==activeRequest||job.signal.aborted)return;
    if(ctx.people?.length&&route!=='doi')authorPanel();else importPanel(ctx.method);
    showError(e.message);
  }finally{if(activeRequest===job)activeRequest=null}
}
function authorPanel(){
  const labels={match:'单位匹配',possible:'可能匹配',unknown:'单位未注明',other:'单位不同',none:''};
  const exact=ctx.people.filter(p=>p.exact).length;
  const narrow=exact&&exact<ctx.people.length;
  dialog('确认作者',`<div class="summary"><b>${esc(ctx.user.name)}</b> · 已加载 ${ctx.people.length} / ${ctx.total} 个档案
    <p>${ctx.people.length?'请核对姓名和单位。DBLP 档案可能包含历史单位。':'请试试发表时的英文署名，或使用 DOI 添加。'}</p></div>
    ${ctx.people.length>1?`<div class="tools lookup"><div class="search">${ic('search')}<input id="personQuery" type="search" placeholder="筛选单位、署名或 DBLP ID"></div>
    ${narrow?`<label class="toggle"><input id="exactName" type="checkbox" checked>仅完整署名（${exact}）</label>`:''}</div>`:''}
    <div id="peopleList" class="scroll"></div>
    <div class="dialogFoot"><button class="secondary" data-action="again">修改检索信息</button></div>`,'wide','again');
  const draw=()=>{
    const words=($('#personQuery')?.value||'').toLowerCase().trim().split(/\s+/);
    const exactOnly=$('#exactName')?.checked;
    const results=ctx.people.map((p,i)=>{
      if(exactOnly&&!p.exact)return '';
      const text=[p.name,p.pid,...p.units,...p.aliases].join(' ').toLowerCase();
      if(!words.every(w=>text.includes(w)))return '';
      return `<button class="candidate" data-action="person" data-index="${i}">
      <span><strong>${esc(p.name)}</strong> ${labels[p.match]?`<small class="rank ${p.match}">${labels[p.match]}</small>`:''}
      <span class="aff">${esc(p.units.join(' · ')||'未提供单位')}</span>
      <small>${p.aliases.length?esc(p.aliases.join(' / '))+' · ':''}DBLP ID　${esc(p.pid)}</small></span>${ic('chevron')}</button>`;
    }).join('');
    const list=$('#peopleList');
    list.innerHTML=(results||(ctx.people.length?'<p class="empty">没有匹配的档案，请尝试其他关键词。</p>':''))+
      (ctx.next!==null?'<button class="more" data-action="peopleMore">查看更多作者</button>':'');
    list.scrollTop=0;
  };
  for(const item of $$('.lookup input'))item.oninput=draw;
  draw();
}
function pickPerson(i){
  ctx.who=ctx.people[i];
  return lookup('works',{pid:ctx.who.pid});
}
function checklist(){
  const multi=ctx.method==='authors',who=ctx.who;
  const source=multi?external('https://dblp.org/pid/'+who.pid,who.name):esc(ctx.rows[0]?.source);
  const existing=ctx.rows.filter(p=>p.exists).length;
  const years=[...new Set(ctx.rows.map(p=>p.year).filter(Boolean))].sort().reverse();
  dialog(multi?'选择要添加的论文':'确认论文信息',`
    <div class="summary">${source}<span class="sumcount">共 ${ctx.rows.length} 篇 · 已收录 ${existing} 篇</span>
    ${multi?`<p>${esc(who.units.join(' · ')||'DBLP 未提供单位')}</p>`:''}</div>
    ${multi?`<div class="tools lookup"><div class="search">${ic('search')}<input id="filterPick" type="search" placeholder="搜索论文、作者或 DOI"></div>
     <select aria-label="年份" id="pickYear"><option value="">全部年份</option>${years.map(y=>`<option>${y}</option>`).join('')}</select>
     ${select('pickKind','类型',{'':'全部类型',...kinds})}</div>
     <div class="selectline"><label><input type="checkbox" id="chooseAll">全选筛选结果</label><span id="pickCount"></span></div>`:''}
    <div class="scroll" id="choices"></div>
    <div class="dialogFoot">${multi&&!state.profile.name&&!state.profile.unit?'<label><input type="checkbox" checked id="useProfile">将填写的姓名和单位设为个人资料</label>':''}
     <div class="buttons"><span id="chosenCount"></span><div class="grow"></div><button data-action="close">取消</button>
     <button id="commit" class="primary" data-action="commit">添加到论文库</button></div></div>`,'wide checks',multi?'people':'again');
  if(multi){
    for(const el of $$('.lookup input, .lookup select'))el.oninput=()=>{ctx.cap=40;drawChoices()};
    $('#chooseAll').onchange=e=>{
      for(const i of ctx.visible)e.target.checked?ctx.selected.add(i):ctx.selected.delete(i);
      markChoices();
    };
  }
  $('#choices').onchange=e=>{
    const i=Number(e.target.dataset.n);
    if(ctx.rows[i]&&!ctx.rows[i].exists)e.target.checked?ctx.selected.add(i):ctx.selected.delete(i);
    markChoices();
  };
  drawChoices();
}
function drawChoices(more=false){
  const list=$('#choices'),old=list.scrollTop;
  const q=$('#filterPick')?.value||'',y=$('#pickYear')?.value,k=$('#pickKind')?.value;
  const visible=ctx.rows.map((p,i)=>i).filter(i=>{
    const p=ctx.rows[i];return (!k||k===p.kind)&&(!y||y===p.year)&&matches(p,q)
  });
  ctx.visible=visible.filter(i=>!ctx.rows[i].exists);
  if($('#pickCount'))$('#pickCount').textContent=`${visible.length} 篇 · 可添加 ${ctx.visible.length} 篇`;
  list.innerHTML=visible.slice(0,ctx.cap).map(i=>{
    const p=ctx.rows[i];
    return `<label class="choice ${p.exists?'exists':''}"><input type="checkbox" data-n="${i}" ${p.exists?'disabled':''}>
    <span><span class="title">${p.exists?'<small class="rank">已收录</small> ':''}${esc(p.title)}</span>
    <span class="authors">${byline(p)}</span><span class="meta">${meta(p)}</span>
    ${p.doi?`<small class="identifier">DOI　${esc(p.doi)}</small>`:''}</span></label>`;
  }).join('')+(visible.length>ctx.cap?`<button class="more" data-action="choicesMore">查看更多 · 还剩 ${visible.length-ctx.cap} 篇</button>`:'')+
    (visible.length?'':`<div class="empty">${ctx.rows.length?'没有符合筛选条件的论文':'该档案中没有可导入的论文，请核对作者。'}</div>`);
  list.scrollTop=more?old:0;
  markChoices();
}
function markChoices(){
  const n=ctx.selected.size,all=$('#chooseAll');
  for(const el of $$('#choices input'))el.checked=ctx.selected.has(Number(el.dataset.n));
  if(all){
    const count=ctx.visible.filter(i=>ctx.selected.has(i)).length;
    all.disabled=!ctx.visible.length;
    all.checked=count>0&&count===ctx.visible.length;
    all.indeterminate=count>0&&count<ctx.visible.length;
  }
  $('#chosenCount').textContent=`已选 ${n} 篇`;
  $('#commit').disabled=!n;
}
async function save(route,body,message){
  const updated=await api(route,body);
  state=updated;
  closeModal();
  if(route==='add'){
    stars=false;reset();ctx={};message=`新增 ${state.added} 篇论文`;
    if(state.added<body.papers.length)message+=`，跳过 ${body.papers.length-state.added} 条重复记录`;
  }
  render();say(message);
}
function backup(){
  const data={paperlist:1,profile:state.profile,papers:state.papers};
  const uri=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=uri;link.download='PaperList-'+new Date().toISOString().slice(0,10)+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(uri),15000);
}
$('#backup').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    if(file.size>32*1024*1024)throw Error('备份超过 32 MB。');
    const data=JSON.parse(await file.text());
    if(data.paperlist!==1||!Array.isArray(data.papers)||!data.profile)throw Error('请选择 PaperList 导出的 JSON 备份。');
    const profile=!state.profile.name&&!state.profile.unit?data.profile:undefined;
    if(!data.papers.length&&!profile)return say('没有可恢复的条目。');
    if(confirm(`将备份中的 ${data.papers.length} 篇论文合并到本机？已有记录会保留。`)){
      if(data.papers.length)await save('add',{papers:data.papers.reverse(),profile});
      else await save('profile',{profile},'已恢复个人资料');
    }
  }catch(e){showError(e instanceof SyntaxError?'文件格式不正确。':e.message)}
};


document.addEventListener('submit',async event=>{
  const f=event.target;
  if(!f.dataset.form)return;
  event.preventDefault();
  const info=Object.fromEntries(new FormData(f)),method=f.dataset.form;
  const btn=f.querySelector('button:not([type="button"])');
  if(btn)btn.disabled=true;
  try{
    if(method==='authors'){
      ctx={method,user:{name:info.name.trim(),unit:info.unit.trim()},people:[]};
      await lookup('authors',ctx.user);
    }else if(method==='doi'){
      ctx={method,doi:info.doi.trim()};
      await lookup('doi',{doi:ctx.doi});
    }else if(method==='profile'){
      if(!info.name.trim())throw Error('请输入姓名。');
      ctx={};await save('profile',{profile:info},'个人资料已保存');
    }else if(method==='edit'){
      await save('edit',{...info,id:Number(f.dataset.id),authors:info.authors.split('\n').filter(v=>v.trim()),kind:$('#paperKind').value},'论文信息已保存');
    }
  }catch(e){showError(e.message)}finally{if(btn)btn.disabled=false}
});
document.addEventListener('click',async event=>{
  const b=event.target.closest('button[data-action]');
  if(!b||b.disabled)return;
  const {action:a,id,index,value}=b.dataset;
  const p=state.papers.find(item=>item.id===Number(id));
  try{
    switch(a){
      case 'home':case 'stars':reset();stars=a==='stars';render();break;
      case 'start':ctx={};importPanel();break;
      case 'find':case 'single':{
        const old=modal.querySelector('.entry');
        if(old){
          const fields=Object.fromEntries(new FormData(old));
          if('doi' in fields)ctx.doi=fields.doi;else ctx.user=fields;
        }
        importPanel(a==='single'?'doi':'authors');break;
      }
      case 'profile':showProfile();break;
      case 'close':closeModal();break;
      case 'again':importPanel(ctx.method);break;
      case 'people':authorPanel();break;
      case 'person':await pickPerson(Number(index));break;
      case 'peopleMore':await lookup('authors',{...ctx.user,offset:ctx.next});break;
      case 'choicesMore':ctx.cap+=40;drawChoices(true);break;
      case 'commit':{
        b.disabled=true;
        const papers=[...ctx.selected].map(i=>ctx.rows[i]);
        await save('add',{papers,profile:$('#useProfile')?.checked?ctx.user:undefined});break;
      }
      case 'more':limit+=30;renderList();break;
      case 'year':year=year===value?'':value;limit=30;renderList();break;
      case 'venue':venue=venue===value?'':value;limit=30;renderList();break;
      case 'clearYear':year='';renderList();break;
      case 'clearVenue':venue='';renderList();break;
      case 'reset':reset();render();break;
      case 'detail':detail(p);break;
      case 'star':b.disabled=true;state=await api('star',{id:p.id,star:!p.star});renderList();break;
      case 'remove':if(confirm('从本机论文库移除这篇论文和私人笔记？'))await save('delete',{id:p.id},'已从本机移除');break;
      case 'privacy':dialog('本机私密',`<div class="box"><h3>谁能看到我的论文库？</h3><p>个人主页、论文、收藏和笔记保存在当前电脑，不会发布到网上。数据库和备份未加密，请妥善保护电脑账户和导出文件。</p>
       <h3>查询时会发送哪些信息？</h3><p>作者姓名和选定的作者编号用于查询 DBLP，单位仅在本机比对。DOI 通过 Crossref 查询，未找到时再尝试 DataCite。</p><p>结束使用时，在启动窗口按 Control + C 关闭本机服务。</p></div>`);break;
      case 'transfer':dialog('导出与备份',`<div class="box"><h3>备份全部 ${state.papers.length} 篇论文</h3>
       <p>JSON 文件包含个人资料、论文、收藏和私人笔记。文件没有加密，请勿公开分享。</p><div class="buttons"><button class="secondary" data-action="restore">${ic('upload',16)}恢复备份</button><button class="primary" data-action="export">${ic('download',16)}导出 JSON</button></div></div>`);break;
      case 'export':backup();closeModal();break;
      case 'restore':closeModal();$('#backup').click();break;
    }
  }catch(e){b.disabled=false;showError(e.message)}
});
api('library').then(result=>{state=result;render()}).catch(e=>{
  main.innerHTML=`<div class="empty">${ic('lock',30)}<h3>${esc(e.message)}</h3><p>双击「打开 PaperList.command」以开启本机私密会话。</p></div>`;
  for(const b of $$('header button'))b.disabled=true;
});
