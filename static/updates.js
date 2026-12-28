'use strict';
(() => {
  const trigger=$('#updates');
  let status, timer, pending=false, lastUse=Date.now(), committing=false;
  const open=()=>modal.open&&modal.classList.contains('updateDialog');
  const busy=()=>!!(cvBusy||savingOnWindows||activeRequest||apiTasks||document.querySelector('main .entry[data-editing]'));
  const idle=()=>!modal.open&&!busy()&&Date.now()-lastUse>60000;
  for(const type of ['pointerdown','keydown','input','scroll']){
    document.addEventListener(type,()=>lastUse=Date.now(),{capture:true,passive:true});
  }
  document.addEventListener('input',e=>{
    const form=e.target.closest('main .entry');
    if(form)form.toggleAttribute('data-editing',[...form.querySelectorAll('input')].some(el=>el.value!==el.defaultValue));
  });
  function draw(){
    const s=status;
    if(!s)return;
    const doing=['checking','downloading','installing'].includes(s.phase);
    const label=({checking:'检查中…',available:'发现新版',downloading:'下载中…',installing:'安装中…',failed:'重试更新'})[s.phase]||'检查更新';
    trigger.innerHTML=`<span>v${esc(s.version)}</span><strong>${label}</strong>`;
    trigger.classList.toggle('newVersion',s.available);
    trigger.title=`PaperList v${s.version} · ${label}`;
    trigger.setAttribute('aria-label',trigger.title);
    if(!open())return;
    const time=s.last?new Date(s.last*1000).toLocaleString('zh-CN',{hour12:false}):'尚未成功检查';
    const info=s.error||({checking:'正在检查 GitHub 正式版…',downloading:'正在下载更新包…',installing:'正在验证并安装，请稍候…',
      available:`发现新版本 v${s.latest}`,current:s.latest===s.version?'已是最新版本':`当前版本高于公开版 v${s.latest}，无需更新`})[s.phase]||'可以检查是否有新版本';
    const offer=s.phase==='available'&&s.canInstall&&s.signed;
    const blocked=busy();
    const explain=!s.desktop?'源码运行模式只提示新版本，不会覆盖项目文件。':
      !s.canInstall&&s.platform==='Windows-x64'?'请将整个 PaperList 文件夹解压到可写目录。':
      !s.canInstall?'请将 PaperList 放入有写入权限的「应用程序」文件夹。':
      s.available&&!s.signed?'此版本没有配套的签名更新包，已保留当前版本。':
      offer&&blocked?'请先完成编辑或导出，再安装更新。':'仅在空闲时自动安装并重启，保留本机论文库和设置。';
    const toggle=(id,name,checked)=>`<label><input type="checkbox" data-pref="${id}" ${checked?'checked':''} ${committing?'disabled':''}>${name}</label>`;
    const box=modal.querySelector('.updateBox');
    box.innerHTML=`<div class="currentVersion"><img src="/logo.svg" width="48" height="48" alt=""><div><h3>PaperList　v${esc(s.version)}</h3>
      <p role="status">${esc(info)}</p></div></div>
      ${s.available&&s.notes?`<div class="releaseNotes"><b>本次更新</b><p>${esc(s.notes)}</p></div>`:''}
      <div class="prefs">${toggle('schedule','启动时及每 12 小时检查更新',s.schedule)}
      ${s.canInstall?toggle('automatic','自动安装软件更新',s.automatic):''}
      <p>${s.canInstall&&!s.schedule?'已暂停自动检查与安装，可随时手动检查。':explain}</p></div>
      <small>上次检查　${esc(time)}</small>
      <div class="buttons">
      ${offer?`<button data-update="later">稍后</button><button class="primary" data-update="install" ${blocked?'disabled':''}>安装并重启</button>`:
          `${!s.desktop&&s.available?`<a href="https://github.com/elianafang/PaperList/releases/latest" rel="noreferrer" target="_blank" class="link">打开发布页</a>`:''}
           <button class="primary" data-update="check" ${doing?'disabled':''}>${label}</button>`}</div>`;
  }
  function panel(){
    dialog('软件更新','<div class="box updateBox"><p>正在检查更新…</p></div>','updateDialog');
    draw();
  }
  function poll(){
    clearTimeout(timer);
    if(committing)return;
    timer=setTimeout(()=>request('status'),!status||['checking','downloading'].includes(status.phase)?1800:
      status.autoReady?12000:60000);
  }
  async function request(action,options={}){
    if(committing)return;
    if(pending&&action==='status')return;
    const auto=options.auto===true;
    if(action==='check'&&status){status.phase='checking';status.error='';draw()}
    if(action==='download'){status.phase='downloading';draw()}
    if(action==='install'){
      if(auto?!idle():!open()||busy())return poll();
      committing=true;
      status.phase='installing';
      panel();
      modal.querySelector('[data-action=close]').disabled=true;
    }
    pending=true;
    try{
      const response=await api('updates',{action,...options});
      status=response;
      if(committing&&response.phase!=='installing'){
        committing=false;
        if(open())modal.querySelector('[data-action=close]').disabled=false;
      }
      draw();
      if(action==='later'&&open())closeModal();
      if(action==='download'&&response.prepared&&response.phase==='available'){
        if(!auto&&open()||auto&&response.autoReady&&idle())return request('install',{version:response.latest,auto});
      }
      if(action==='status'&&response.autoReady&&idle()){
        return request(response.prepared?'install':'download',{version:response.latest,auto:true});
      }
    }catch(error){
      if(committing){
        committing=false;
        if(open())modal.querySelector('[data-action=close]').disabled=false;
      }
      if(open())showError(error.message);
    }finally{pending=false;poll()}
  }
  trigger.onclick=()=>{
    panel();
    if(!status||!['checking','downloading','installing'].includes(status.phase))request('check');
  };
  modal.addEventListener('change',e=>{
    if(!open()||!e.target.dataset.pref)return;
    request('settings',{[e.target.dataset.pref]:e.target.checked});
  });
  modal.addEventListener('click',e=>{
    const action=e.target.closest('[data-update]')?.dataset.update;
    if(!action||!open())return;
    if(action==='install')request(status.prepared?'install':'download',{version:status.latest});
    else request(action);
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)request('status')});
  request('status');
})();
