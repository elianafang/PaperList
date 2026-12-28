'use strict';
// Suggestions only. Never use a guessed pronunciation to claim a publication.
const signatureIdeas=(()=>{
  const han=new Map();
  for(const [reading,chars] of Object.entries(mandarinSyllables))
    for(const ch of chars)han.set(ch,reading);
  const compounds={
    欧阳:'ouyang',歐陽:'ouyang',司马:'sima',司馬:'sima',上官:'shangguan',诸葛:'zhuge',諸葛:'zhuge',
    夏侯:'xiahou',司徒:'situ',司空:'sikong',司寇:'sikou',东方:'dongfang',東方:'dongfang',
    令狐:'linghu',皇甫:'huangfu',尉迟:'yuchi',尉遲:'yuchi',慕容:'murong',公孙:'gongsun',公孫:'gongsun',
    长孙:'zhangsun',長孫:'zhangsun',南宫:'nangong',南宮:'nangong',宇文:'yuwen',万俟:'moqi',萬俟:'moqi',
    端木:'duanmu',闻人:'wenren',聞人:'wenren',独孤:'dugu',獨孤:'dugu',西门:'ximen',西門:'ximen'
  };
  const surnameReadings={
    曾:'zeng',单:'shan',單:'shan',仇:'qiu',解:'xie',翟:'zhai',区:'ou',區:'ou',查:'zha',
    朴:'piao',尉:'wei',任:'ren',缪:'miao',繆:'miao',阚:'kan',闞:'kan',盖:'ge',蓋:'ge',
    纪:'ji',沈:'shen',乐:'yue',樂:'yue',种:'chong',種:'chong',郇:'xun',繁:'po'
  };
  // Limit inferred splits to plausible surnames and one or two complete syllables.
  const familyNames=new Set([...Object.values(compounds),...`wang li zhang liu chen yang huang zhao wu zhou xu sun ma zhu hu guo he gao lin luo zheng liang xie
    song tang han feng yu deng cao peng zeng xiao tian dong pan yuan cai jiang wei ding ye su lv lü lyu
    ren lu yao fang jin bai fan qiu shi liao zou xiong meng qin shao ji du dai xia zhong cheng fu kong
    gu hao wen long duan lei qian yin chang qiao lai gong mao wan tan kang yan shen tao cui nie jie zhai
    pei yi xue hong hou qu yun an gan you di xing xi shang xun jia bao qi mi chai zang shan mai che hui
    tu mo ran chao zhi ni mei guan lan zha lou tong sha ling rao min zhan ping bian tai ning jun huan ai
    bie ou ying ke hua xin rui le luan zhuang xuan rong zhuo chu pang zong jing shui bu sheng bin lao mu
    miao zhui yue bing cen tiao chong kan yong fei jian lian xiang ge nuan po lang`.split(/\s+/)]);
  const syllables=new Set([...Object.keys(mandarinSyllables),'lv','nv'].filter(s=>/[aeiouü]/.test(s)));
  function givenName(text){
    if(syllables.has(text))return true;
    for(let i=1;i<text.length;i++)
      if(syllables.has(text.slice(0,i))&&syllables.has(text.slice(i)))return true;
    return false;
  }
  const cap=s=>s[0].toUpperCase()+s.slice(1);
  return function(input){
    const text=input.trim().normalize('NFKC'), options=new Set();
    function pair(family,given,reverse=false){
      const a=cap(family)+' '+cap(given), b=cap(given)+' '+cap(family);
      options.add(reverse?b:a); options.add(reverse?a:b);
    }
    const chars=[...text.replace(/\s/g,'')];
    if(chars.length>=2&&chars.length<=5&&chars.every(c=>han.has(c))){
      const compound=chars.length>2&&compounds[chars.slice(0,2).join('')];
      const standard=han.get(chars[0]),family=compound||surnameReadings[chars[0]]||standard;
      const given=chars.slice(compound?2:1).map(c=>han.get(c)).join('');
      pair(family,given);
      if(!compound&&family!==standard)pair(standard,given);
      if(family==='lü')pair('lv',given);
    }else{
      const letters=text.toLowerCase().normalize('NFD').replace(/u\u0308/g,'ü').replace(/\p{M}/gu,'');
      if(!/^[a-zü]{3,20}$/.test(letters))return [];
      for(const family of familyNames){
        if(letters.startsWith(family)&&givenName(letters.slice(family.length)))pair(family,letters.slice(family.length));
        if(letters.endsWith(family)&&givenName(letters.slice(0,-family.length)))pair(family,letters.slice(0,-family.length),true);
        if(options.size>=4)break;
      }
    }
    return [...options];
  };
})();

const splitSignatures=text=>(text||'').split(/[,，;；、\n]+/).map(v=>v.trim()).filter(Boolean);
const signatureKey=text=>text.trim().replace(/\s+/g,' ').normalize('NFKC').toLowerCase();

function newRomanizedName(form){
  return form.dataset.form==='profile'&&!state.profile.name&&!/\p{Script=Han}/u.test(form.elements.name.value);
}

function nameOptions(form){
  const value=form.elements.name.value.trim();
  const ideas=signatureIdeas(value);
  if(!ideas.length)return [];
  const profile=form.dataset.form==='profile';
  const known=splitSignatures(profile?form.elements.aliases.value:state.profile.aliases);
  if(!profile&&signatureKey(value)===signatureKey(state.profile.name)){
    for(const s of known)if(/^[a-zü][a-zü .'-]{1,70}$/i.test(s))ideas.push(s);
  }
  const seen=new Set([value,...(profile?known:[])].map(signatureKey));
  return ideas.filter(s=>{
    if(seen.has(signatureKey(s)))return false;
    seen.add(signatureKey(s));return true;
  }).slice(0,5);
}

function showNameIdeas(form,prompt=false){
  const input=form.elements.name,box=form.querySelector('.nameIdeas');
  const profile=form.dataset.form==='profile', original=input.dataset.original;
  const ideas=original?[]:nameOptions(form);
  box.hidden=!original&&!ideas.length;
  box.innerHTML='';
  box.dataset.prompt=prompt?'1':'';
  if(box.hidden)return false;
  const button=(label,op,style='')=>`<button type="button" class="${style}" data-action="nameChoice" data-value="${op}">${esc(label)}</button>`;
  if(original){
    box.innerHTML=`<span>已选「${esc(input.value)}」</span>${button('重新选择','reset','rawName')}`;
  }else{
    const message=newRomanizedName(form)?'点击选择姓名的拼写和顺序。':profile?'论文上用过这些署名吗？点击加入其他署名。':
      prompt?'请选择一个署名进行查询':'你是指以下署名吗？';
    box.innerHTML=`<span>${message}</span><div>${ideas.map(s=>button(s,'pick')).join('')}
      ${profile?'':button('按原文查询','raw','rawName')}</div>`;
    if(prompt)box.querySelector('button').focus();
  }
  return !original;
}

function bindNameIdeas(form,original=''){
  const field=form.elements.name;
  if(original)field.dataset.original=original;
  const refresh=()=>{delete field.dataset.original;showNameIdeas(form)};
  field.addEventListener('input',e=>{if(!e.isComposing)refresh()});
  field.addEventListener('compositionend',refresh);
  form.elements.aliases?.addEventListener('input',()=>showNameIdeas(form));
  showNameIdeas(form);
}

function chooseName(button){
  const form=button.form, input=form.elements.name, value=button.textContent;
  if(button.dataset.value==='reset'){
    input.value=input.dataset.original;
    delete input.dataset.original;
    showNameIdeas(form); input.focus();return;
  }
  if(newRomanizedName(form)){
    input.dataset.original=input.value.trim();
    input.value=value;
    showNameIdeas(form);input.focus();return;
  }
  if(form.dataset.form==='profile'){
    const aliases=form.elements.aliases, next=[aliases.value.trim(),value].filter(Boolean).join(', ');
    if(next.length>aliases.maxLength)return showError('其他署名过长，请先精简已有署名。');
    aliases.value=next;
    showNameIdeas(form);aliases.focus();return;
  }
  if(button.dataset.value==='raw'){
    form.dataset.raw='1';
    try{form.requestSubmit()}finally{delete form.dataset.raw}
    return;
  }
  const requested=form.querySelector('.nameIdeas').dataset.prompt;
  input.dataset.original=input.value.trim();
  input.value=value;
  showNameIdeas(form);
  if(requested)form.requestSubmit();else form.querySelector('[type=submit]').focus();
}

// Save only the explicitly chosen spelling and the equivalent DBLP byline, not
// every suggested reading. Keep the original Chinese name for the CV heading.
function profileFromLookup(){
  const query=ctx.user.name, original=ctx.original||query;
  const current=state.profile, fresh=!current.name&&!current.unit;
  const base=fresh?{name:/\p{Script=Han}/u.test(original)?original:query,unit:ctx.user.unit}:current;
  const known=[base.name,...splitSignatures(base.aliases)].map(signatureKey);
  if(!fresh&&![query,original].some(name=>known.includes(signatureKey(name))))return null;
  const byline=ctx.who.name.replace(/ \d{4}$/,'');
  const tokens=s=>signatureKey(s).split(' ').sort().join(' ');
  const equivalent=tokens(query)===tokens(byline);
  const add=[];
  for(const name of [query,...(equivalent?[byline]:[])]){
    if(!known.includes(signatureKey(name))&&!add.some(s=>signatureKey(s)===signatureKey(name)))add.push(name);
  }
  const aliases=[...splitSignatures(base.aliases),...add].join(', ');
  const bind=ctx.who.pid&&!base.dblpPid;
  if(!fresh&&base.dblpPid&&base.dblpPid!==ctx.who.pid)return null;
  if(!fresh&&((!add.length&&!bind)||aliases.length>1000))return null;
  const profile={...base,...(add.length?{aliases}:{}),...(bind?{dblpPid:ctx.who.pid}:{})};
  const label=fresh?'将「'+base.name+'」和单位设为个人资料'+(add.length?'，保存署名 '+add.join('、'):''):
    (add.length?'将 '+add.join('、')+' 加入我的其他署名':'这是我的作者档案');
  return {profile,label:label+(bind?'，关联 DBLP ID '+ctx.who.pid:''),fresh};
}

function bindMatchPreview(form){
  if(!state.papers.length)return;
  const report=form.querySelector('#matchReport');
  let timer,generation=0;
  function refresh(){
    clearTimeout(timer);
    const id=++generation;
    const name=form.elements.name.value.trim();
    report.hidden=!name;
    if(!name)return;
    report.textContent='正在本机核对署名…';
    timer=setTimeout(async()=>{
      if(!form.isConnected)return;
      const profile={name,aliases:form.elements.aliases.value};
      if(form.elements.dblpPid?.checked)profile.dblpPid=form.elements.dblpPid.value;
      try{
        const result=await api('match',{profile});
        if(id!==generation||!form.isConnected)return;
        const evidence=result.names.map(([s,n])=>esc(s)+' · '+n+' 篇').join('　');
        const conflict=result.ambiguous?'　有 '+result.ambiguous+' 篇存在多个匹配，请逐篇确认。':'';
        report.innerHTML=`<b>本人成果　${result.matched} / ${result.total} 篇</b>
          <div>${evidence||(result.matched?'已按手动确认计入。':'请补充论文上的完整署名。')}${conflict}</div>`;
      }catch{if(id===generation)report.textContent='暂时无法预览匹配结果。'}
    },180);
  }
  for(const input of ['name','aliases','dblpPid'])form.elements[input]?.addEventListener('input',refresh);
  // The page's delegated click handler commits the selected name first.
  form.querySelector('.nameIdeas').addEventListener('click',()=>queueMicrotask(refresh));
  refresh();
}
