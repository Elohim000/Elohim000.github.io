'use strict';
(() => {
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const put=(parent,...children)=>{parent.append(...children);return parent};
 const btn=(label,cls,fn)=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b};
 const svg=(shape)=>{
  const ns='http://www.w3.org/2000/svg', pic=document.createElementNS(ns,'svg');
  pic.setAttribute('viewBox','0 0 24 24');pic.setAttribute('width','20');pic.setAttribute('height','20');
  pic.setAttribute('fill','currentColor');pic.setAttribute('aria-hidden','true');const line=document.createElementNS(ns,'path');
  line.setAttribute('d',shape);pic.append(line);return pic;
 };
 const shapes={
  'fa-solid fa-house':'M12 2 2 11h3v10h5v-6h4v6h5V11h3z',
  'fa-solid fa-box-archive':'M2 4h20v4H2zm2 6h16v10H4zm5 2v2h6v-2z',
  'fa-solid fa-folder-open':'M2 7a2 2 0 0 1 2-2h5l2 2h8a2 2 0 0 1 2 2H7L3 19a2 2 0 0 1-1-2Zm6 4h14l-4 9H4z',
  'fa-solid fa-tags':'M2 3h9l10 10-8 8L2 10zm5 3a1.6 1.6 0 1 0 0 3.2A1.6 1.6 0 0 0 7 6zm7-3h2l8 8v3l-2 2v-3z',
  'fa-regular fa-images':'M3 4h18v15H3zm2 2v11h14V6zm1 9 4-5 4 5zm11-7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  'fa-solid fa-bookmark':'M6 3h12v18l-6-4-6 4z',
  'fa-solid fa-map-location-dot':'M12 2a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7zm0 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  'fa-solid fa-user':'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 10c6 0 8 4 8 7H4c0-3 2-7 8-7z',
  'fa-solid fa-link':'M10 7l3-3a5 5 0 0 1 7 7l-3 3-2-2 3-3a2 2 0 1 0-3-3l-3 3zm4 10-3 3a5 5 0 0 1-7-7l3-3 2 2-3 3a2 2 0 1 0 3 3l3-3zm-5-4 4-4 2 2-4 4z'
 };
 function section(title,detail){return put(el('section','studio-settings-section'),el('h3',null,title),el('p','studio-settings-note',detail))}
 function field(title,value,fn,{placeholder='',max=180,type='text'}={}){
  const input=el('input');input.type=type;input.value=value;input.placeholder=placeholder;input.maxLength=max;
  input.addEventListener('input',()=>fn(input.value));return put(el('label','studio-settings-field'),el('span',null,title),input);
 }
 function select(title,options,value,onChange){
  const input=el('select');for(const [k,label] of options){const opt=el('option',null,label);opt.value=k;input.append(opt)}
  input.value=value;input.addEventListener('change',()=>onChange(input.value));
  return put(el('label','studio-settings-field'),el('span',null,title),input);
 }
 async function mount({root,api,dirty=()=>{},notify=()=>{},previewMarkdown}){
  const status=el('p','studio-settings-note','正在读取站点设置…');
  root.replaceChildren(status);
  let state;
  try{state=await api('site-settings')}catch(error){status.textContent=error.message;return}
  let busy=false, tab='profile', disposed=false;
  let baseline=structuredClone(state);
  const changed={profile:false,about:false}, messages={profile:'',about:''};
  const aboutUploads=new Set();
  const editor=el('div','studio-settings-editor');
  const tablist=el('div','studio-settings-tabs');tablist.setAttribute('role','tablist');tablist.setAttribute('aria-label','站点设置分区');
  const actions=el('div','studio-settings-actions');
  const tabButtons={};
  const switchTab=(section)=>{
   if(busy||section===tab)return;
   tab=section;sync();window.scrollTo(0,0);
  };
  for(const [id,name] of [['profile','站点外观'],['about','关于我正文']]){
   const t=btn(name,'studio-settings-tab',()=>switchTab(id));
   t.id='studio-settings-tab-'+id;t.setAttribute('role','tab');t.setAttribute('aria-controls','studio-settings-panel-'+id);
   const label=el('span',null,name), mark=el('span','studio-settings-tab-mark','');mark.setAttribute('aria-hidden','true');
   t.replaceChildren(label,mark);
   t.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)||busy)return;
    event.preventDefault();const next=event.key==='Home'?'profile':event.key==='End'?'about':id==='profile'?'about':'profile';
    switchTab(next);tabButtons[next].focus();
   });
   tablist.append(t);tabButtons[id]=t;
  }
  const mark=()=>{
   changed.profile=['title','description','avatar','heading','links','github','email'].some(k=>JSON.stringify(state[k])!==JSON.stringify(baseline[k]));
   changed.about=state.about!==baseline.about;
   messages[tab]='';sync();
  };
  function setMessage(message){messages[tab]=message;sync()}
  function sync(){
   editor.inert=busy;
   for(const [id,t] of Object.entries(tabButtons)){
    t.disabled=busy;t.tabIndex=tab===id?0:-1;t.setAttribute('aria-selected',String(tab===id));
    t.classList.toggle('has-draft',changed[id]);t.setAttribute('aria-label',t.firstElementChild.textContent+(changed[id]?'，有未保存的改动':''));
   }
   profile.hidden=tab!=='profile';about.hidden=tab!=='about';
   preview.hidden=addImage.hidden=tab!=='about';preview.disabled=busy||!previewMarkdown;addImage.disabled=busy;
   save.textContent=tab==='about'?'保存正文':'保存外观';
   save.disabled=busy||!changed[tab];
   const other=tab==='about'?'profile':'about';
   const summary=messages[tab]||(changed[tab]?'有未保存的改动':'保存只更新本地项目。');
   status.textContent=summary+(changed[other]?'　·　另一页有未保存改动':'');status.classList.toggle('has-draft',changed[tab]);
   dirty(changed.profile||changed.about);
  }
  function lock(value,message){
   busy=value;if(message)messages[tab]=message;sync();
  }
  const fail=error=>{setMessage(error.message);notify(error.message,true)};
  const save=btn('保存外观','primary',async()=>{
   if(busy||!changed[tab])return;
   const target=tab;
   lock(true,'正在保存…');
   try{
    // Use the last committed copy for the inactive tab, so its draft and images remain private.
    const payload=structuredClone(target==='about'
     ? {...baseline,about:state.about,aboutUploads:[...aboutUploads]}
     : {...state,rev:baseline.rev,about:baseline.about,aboutUploads:[]});
    const saved=await api('save-site-settings',payload);
    if(disposed)return;
    baseline=structuredClone(saved);state.rev=saved.rev;
    if(target==='about'){state.about=saved.about;aboutUploads.clear()}
    else for(const key of ['title','description','avatar','heading','links','github','email'])state[key]=saved[key];
    changed[target]=false;
    messages[target]=target==='about'?'正文已保存到本地。':'外观已保存到本地。';
    notify('已保存到博客项目，网站需重新构建后更新');
   }catch(error){if(!disposed)fail(error)}
   finally{if(!disposed)lock(false)}
  });
  const top=put(el('header','studio-settings-bar'),
   put(el('div','studio-settings-bar-row'),put(el('div','studio-settings-wordmark'),el('span','studio-settings-kicker','ELOHIM STUDIO'),el('h2',null,'站点设置')),tablist,actions),status);
  status.setAttribute('role','status');
  const info=section('网站名片','站点名称和简介用于网页标题、分享信息和首页。');
  const avatarImg=el('img','studio-settings-avatar');avatarImg.alt='网站头像';avatarImg.hidden=!state.avatar;
  if(state.avatar)avatarImg.src=state.avatar;
  const upload=el('input');upload.type='file';upload.accept='image/jpeg,image/png,image/gif,image/webp';
  upload.addEventListener('change',async()=>{
   const file=upload.files[0];upload.value='';
   if(!file||busy)return;
   if(file.size>4*1024*1024){setMessage('头像不能超过 4 MiB');return}
   lock(true,'正在读取头像…');
   try{
    const result=await api('image',file,{slot:'avatar',filename:file.name});
    if(disposed)return;
    state.avatar=result.path;avatarImg.src=state.avatar;avatarImg.hidden=false;mark();
   }catch(error){if(!disposed)fail(error)}
   finally{if(!disposed)lock(false)}
  });
  info.append(put(el('div','studio-settings-avatar-row'),avatarImg,put(el('label','studio-settings-field'),el('span',null,'更换头像'),upload)),put(el('div','studio-settings-grid'),
   field('站点名称',state.title,v=>{state.title=v;paintCard();mark()},{max:100}),
   field('站点简介',state.description,v=>{state.description=v;mark()})));
  const card=section('首页快捷卡片','改的是左侧卡片上的入口，不会修改文章分类，也不会改顶部菜单。');
  const cardPreview=el('div','studio-settings-card');
  const rows=el('div','studio-settings-links');
  function paintCard(){
   const titleButton=btn(state.heading||state.title||'未填写站点名称','studio-settings-card-title',()=>heading.querySelector('input').focus());const header=put(el('h4'),titleButton);cardPreview.replaceChildren(header);
   const visible=state.links.filter(link=>!link.hidden);
   if(!visible.length)cardPreview.append(el('p','studio-settings-note','没有显示的入口'));
   for(const link of visible){
    const ico=shapes[link.icon]||shapes['fa-solid fa-link'];
    cardPreview.append(put(btn('','studio-settings-card-link',()=>rows.children[ state.links.indexOf(link) ]?.querySelector('input')?.focus()),...(link.icon?[svg(ico)]:[]),el('span',null,link.name||'未命名')));
   }
  }
  function paintLinks(){
   rows.replaceChildren(...state.links.map((item,index)=>{
    const row=el('div','studio-settings-link-row');
    const move=(by)=>{const i=index+by;if(i<0||i>=state.links.length)return;[state.links[index],state.links[i]]=[state.links[i],state.links[index]];paintLinks();paintCard();mark();rows.children[i].querySelector('input')?.focus()};
    const up=btn('上移','quiet',()=>move(-1)),down=btn('下移','quiet',()=>move(1));
    up.disabled=index===0;down.disabled=index===state.links.length-1;
    const toggle=el('input');toggle.type='checkbox';toggle.checked=!item.hidden;
    toggle.addEventListener('change',()=>{item.hidden=!toggle.checked;paintCard();mark()});
    let currentPath=item.path;
    const choices=[...Object.entries(state.destinations),['custom','自定义地址']];
    const selectPath=select('跳转到',choices,Object.hasOwn(state.destinations,item.path)?item.path:'custom',v=>{
     custom.hidden=v!=='custom';item.path=v==='custom'?currentPath:v;mark();if(v==='custom')custom.querySelector('input').focus()
    });
    const custom=field('自定义链接',item.path,v=>{currentPath=v;item.path=v;mark()},{max:480,placeholder:'https://… 或 /站内路径/'});
    custom.hidden=Object.hasOwn(state.destinations,item.path);
    const list=Object.entries(state.icons);
    if(!Object.hasOwn(state.icons,item.icon))list.push([item.icon,'原有图标']);
    row.append(el('span','studio-settings-link-index',String(index+1).padStart(2,'0')),
      put(el('div','studio-settings-grid'),
        field('入口名称',item.name,v=>{item.name=v;paintCard();mark()},{max:48}),
        selectPath,custom,
        select('图标',list,item.icon,v=>{item.icon=v;paintCard();mark()})),
      put(el('div','studio-settings-link-actions'),put(el('label','studio-settings-visible'),toggle,el('span',null,'显示')),up,down,
        btn('删除','quiet',()=>{state.links.splice(index,1);paintLinks();paintCard();mark()})));
    return row;
   }));
  }
  const heading=field('卡片标题',state.heading,v=>{state.heading=v;paintCard();mark()},{max:100,placeholder:'留空时跟随站点名称'});
  const add=btn('＋ 添加入口','secondary',()=>{
   if(state.links.length>=30){setMessage('最多可添加 30 个入口');return}
   const name='新入口';let next=name,n=2;while(state.links.some(l=>l.name===next))next=name+' '+n++;
   state.links.push({name:next,path:'/archives/',icon:'fa-solid fa-link',hidden:false});
   paintLinks();paintCard();mark();rows.lastElementChild?.querySelector('input')?.select();
  });
  card.append(put(el('div','studio-settings-card-layout'),put(el('div'),el('p','studio-settings-note','卡片预览'),cardPreview),put(el('div'),heading,rows,add)));
  const contact=section('联系方式','只更新首页社交按钮。「关于我」里的联系方式请在「关于我正文」中编辑。');
  contact.append(put(el('div','studio-settings-grid'),field('GitHub 个人主页',state.github,v=>{state.github=v;mark()},{max:240,placeholder:'https://github.com/用户名'}),field('邮箱',state.email,v=>{state.email=v;mark()},{type:'email',max:180})));
  const about=section('关于我','这里编辑的是页面整篇正文。可以自由添加标题、段落、列表、链接或代码块。');
  const box=el('textarea','studio-settings-markdown');box.id='studio-settings-markdown';
  box.value=state.about;box.rows=16;box.spellcheck=false;
  box.setAttribute('aria-label','关于我 Markdown 正文');
  box.addEventListener('input',()=>{state.about=box.value;mark()});
  const inlineUpload=el('input');
  inlineUpload.type='file';inlineUpload.hidden=true;
  inlineUpload.accept='image/jpeg,image/png,image/gif,image/webp';
  const addImage=btn('插入图片','secondary',()=>inlineUpload.click());
  inlineUpload.addEventListener('change',async()=>{
   const file=inlineUpload.files[0];inlineUpload.value='';
   if(!file||busy)return;
   if(file.size>16*1024*1024){setMessage('图片不能超过 16 MiB');return}
   if(aboutUploads.size>=80){setMessage('每次保存前最多插入 80 张新图片');return}
   const start=box.selectionStart,end=box.selectionEnd;
   lock(true,'正在准备图片…');
   try{
    const {path}=await api('image',file,{slot:'about',filename:file.name});
    if(disposed)return;
    aboutUploads.add(path);
    const caption=file.name.replace(/\.[^.]+$/,'').replace(/[\r\n[\]\\]/g,' ');
    box.setRangeText('!['+caption+']('+path+')',start,end,'end');
    state.about=box.value;mark();
   }catch(error){if(!disposed)fail(error)}
   finally{if(!disposed){lock(false);box.focus()}}
  });
  const preview=btn('预览正文','secondary',async()=>{
   if(busy||!previewMarkdown)return;
   try{
    const rendering=previewMarkdown(state.about);
    lock(true,'正在渲染预览…');
    await rendering;
    if(!disposed)setMessage(changed.about?'有未保存的改动':'预览不保存正文。');
   }catch(error){if(!disposed)fail(error)}
   finally{if(!disposed)lock(false)}
  });
  about.append(put(el('div','studio-settings-markdown-label'),el('label',null,'Markdown 正文'),el('span',null,'纯文本 · 预览不保存')),box);
  about.querySelector('label').htmlFor=box.id;
  const profile=put(el('div','studio-settings-profile'),info,card,contact);
  for(const [id,panel] of Object.entries({profile,about})){
   panel.id='studio-settings-panel-'+id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tabButtons[id].id);
  }
  paintCard();paintLinks();
  actions.append(addImage,preview,save,inlineUpload);
  editor.append(profile,about);
  root.replaceChildren(top,editor);
  sync();
  return {dispose:()=>{disposed=true},isDirty:()=>changed.profile||changed.about};
 }
 window.studioSiteSettings={mount};
})();
