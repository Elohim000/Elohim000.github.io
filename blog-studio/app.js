'use strict';
const icons={"book":"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14","home":"M3 10 12 3l9 7v10H3zM9 20v-7h6v7","music":"M10 18V5l11-2v13M10 18c0 4-8 4-8 0s8-4 8 0Zm11-2c0 4-8 4-8 0s8-4 8 0Z","check":"M7 4H5v17h14V4h-2M9 2h6v4H9zm-1 11 3 3 5-6","monitor":"M2 4h20v13H2zM8 21h8m-4-4v4","pen":"M15 5l4 4M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z","search":"M18 10a8 8 0 1 0-16 0 8 8 0 1 0 16 0zm-2 6 6 6","back":"M20 12H4m7-7-7 7 7 7","eye":"M2 12Q12-4 22 12 12 28 2 12zm13 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0","save":"M4 3h12l5 5v13H3V3h1m4 0v6h8V3M7 21v-8h10v8","heading":"M4 5v14M14 5v14M4 12h10m3-2 3-2v11","bold":"M6 4h7a4 4 0 0 1 0 8H6zm0 8h8a4 4 0 0 1 0 8H6z","italic":"M11 4h8M5 20h8M15 4 9 20","quote":"M4 13h6V6H4v7q0 4 5 6m5-6h6V6h-6v7q0 4 5 6","list":"M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1","code":"M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16","formula":"M18 6V4H5l8 8-8 8h13v-2","link":"M10 14l4-4M8 11l-3 3a4 4 0 0 0 6 6l3-3m2-4 3-3a4 4 0 1 0-6-6l-3 3","image":"M3 4h18v16H3zm0 13 6-6 4 4 3-3 5 5M15 9h.2","expand":"M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6","down":"M6 9l6 6 6-6","up":"M6 15l6-6 6 6","right":"M9 5l7 7-7 7","sun":"M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5","moon":"M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z","plus":"M5 12h14M12 5v14","refresh":"M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5m-5 4a8 8 0 0 0 14 5l3-3m0 5v-5h-5","x":"M6 6l12 12M6 18 18 6","upload":"M12 16V3M6 9l6-6 6 6M4 15v6h16v-6","feather":"M6 17 17 6M4 20l3-8 8-8a4 4 0 0 1 6 6l-3 3h-5l2 2-3 3z"};
const $=id=>document.getElementById(id),key=document.querySelector('meta[name="studio-key"]').content;
const mast=document.querySelector('.mast');
new ResizeObserver(()=>document.documentElement.style.setProperty('--mast-height',mast.getBoundingClientRect().height+'px')).observe(mast);
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
function icon(id){
 const space='http://www.w3.org/2000/svg',node=document.createElementNS(space,'svg'),path=document.createElementNS(space,'path');
 node.setAttribute('viewBox','0 0 24 24');node.setAttribute('class','icon');node.setAttribute('aria-hidden','true');path.setAttribute('d',icons[id]);node.append(path);return node
}
document.querySelectorAll('[data-ico]').forEach(n=>n.replaceWith(icon(n.dataset.ico)));
let active='articles',kind='全部',state,editing,order=[],dirty=false,audio=null,homeDirty=false,changedOrder=false,uploadTarget='',timer,mode='light',inSave=false;
function notify(msg,error=false,keep=false){
 clearTimeout(timer);const b=$('musicDialog').open?$('musicNotice'):$('message');b.hidden=!msg;b.textContent=msg;b.classList.toggle('error',error);
 if(!keep)timer=setTimeout(()=>{b.hidden=true},error?11000:4500);
}
async function api(name,data={},imageInfo){
 const binary=data instanceof Blob,headers={'X-Studio-Key':key,'Content-Type':binary?'application/octet-stream':'application/json'};
 if(imageInfo)headers['X-Image-Info']=encodeURIComponent(JSON.stringify(imageInfo));
 const res=await fetch('/api/'+name,{method:'POST',headers,body:binary?data:JSON.stringify(data)});
 const result=await res.text();let value;
 try{value=JSON.parse(result)}catch{throw Error('工作台连接已失效，请重新打开。')}
 if(!res.ok)throw Error(value.error||'请求未完成');return value;
}
async function run(fn,control){
 try{if(control)control.disabled=true;await fn()}catch(e){notify(e.message,true)}finally{if(control)control.disabled=false}
}
const bind=(id,action)=>$(id).addEventListener('click',e=>run(action,e.currentTarget));
const button=(label,fn)=>{const b=el('button',label);b.onclick=()=>run(fn,b);return b};
let directory,linksDirty=false,featureDirty=false,featureBusy=0;
const features={gallery:'studioGallery',settings:'studioSiteSettings',tools:'studioNavManager'};
function markFeatureDirty(value){featureDirty=!!value;signal()}
function refreshSiteLabels(){$('siteBrand').textContent=state.siteTitle||'Elohim 的小屋';$('sceneTitle').textContent=state.coverTitle||state.siteTitle||'Elohim 的小屋'}
async function featureApi(name,data,info){
 const writing=['image','gallery-image','gallery-save','manage-song','save-site-settings','save-nav-menu'].includes(name);
 if(writing)featureBusy++;
 try{
  const result=await api(name,data,info);
  if(name==='save-site-settings'||name==='save-nav-menu'){state=await api('state');refreshSiteLabels()}
  return result;
 }finally{if(writing)featureBusy--}
}
function pending(){return linksDirty||dirty||homeDirty||changedOrder||featureDirty}
function signal(){window.chrome?.webview?.postMessage(pending()?'dirty':'clean')}
function trackDirty(x){dirty=x;$('saved').textContent=x?'有未保存的修改':editing?.draft?'已存为草稿':editing?.id?'已保存到本地':'新文章';signal()}
window.addEventListener('beforeunload',e=>{if(pending()&&!window.chrome?.webview){e.preventDefault();e.returnValue=''}});
async function releaseImages(page){
 if(['workspace','home','gallery','settings','music'].includes(page))await api('discard-images',{scope:page});
 if(page==='music')$('songCover').value='';
}
let leaving=false;
async function leave(){
 if(inSave||featureBusy||leaving)return false;
 leaving=true;
 try{
 if(!pending()){await releaseImages(active);return true}
 const d=$('confirm');d.returnValue='';d.showModal();
 const reply=await new Promise(resolve=>d.addEventListener('close',()=>resolve(d.returnValue),{once:true}));
 if(reply!=='leave')return false;
 await releaseImages(active);
 linksDirty=false;featureDirty=false;
 if(homeDirty)fillHome();if(changedOrder)playlist();
 trackDirty(false);homeDirty=false;changedOrder=false;signal();return true
 }finally{leaving=false}
}
$('keep').onclick=()=>$('confirm').close('keep');$('leave').onclick=()=>$('confirm').close('leave');
function setPage(page){
 if(page==='workspace'&&active!=='workspace')articleSettingsOpen(false);
 active=page;
 $('directory').hidden=page!=='bookmarks';
 for(const id of ['articles','workspace','music','home','review',...Object.keys(features)])$(id).hidden=page!==id;
 for(const n of document.querySelectorAll('[data-page]'))n.classList.toggle('on',n.dataset.page===(page==='workspace'?'articles':page));
 notify('');window.scrollTo(0,0)
}
let switchingPage=false;
async function visit(page){
 if(!state||page===active||switchingPage)return;
 switchingPage=true;
 try{
 if(!(await leave()))return;
 if(page==='bookmarks'){
   directory=await api('directory',{kind:page});renderDirectory(page)
 }else if(features[page]){
   await window[features[page]].mount({root:$(page),api:featureApi,dirty:markFeatureDirty,notify,previewMarkdown:body=>readBuffer({title:'关于我',body,math:true},document.activeElement)})
 }
 setPage(page);if(page==='review')await check();if(page==='articles')library();if(page==='home')fillHome()
 }finally{switchingPage=false}
}
for(const tab of document.querySelectorAll('[data-page]'))tab.onclick=()=>run(()=>visit(tab.dataset.page));
bind('back',()=>visit('articles'));bind('brand',()=>visit('articles'));
let activeBookmark=null;
function markLinks(){linksDirty=true;signal();$('saveDirectory').disabled=false;$('directoryStatus').textContent='有未保存的修改'}
function renderDirectory(kind){
 const tools=kind==='tools',rows=directory.rows;
 $('directoryTitle').textContent=tools?'妙妙小工具':'我的书签';
 $('directoryHint').textContent=tools?'按显示顺序编辑下拉菜单，站内地址以 / 开头。':'输入新分类名即可分组，同类按首次出现的顺序合并。图标留空时显示首字。';
 $('saveDirectory').disabled=!linksDirty;
 $('directoryStatus').textContent=linksDirty?'有未保存的修改':'没有未保存的修改';
 const list=$('entries');list.replaceChildren();
 const fields=tools?{name:'工具名称',link:'跳转地址'}:{category:'分类',name:'书签名称',link:'HTTPS 地址',description:'简介',image:'图标地址（可选）'};
 rows.forEach((row,i)=>{
  const line=el('section',null,'entryRow bookmarkRow'),controls=el('div',null,'bar bookmarkControls'),form=el('div',null,'bookmarkForm');
  const expanded=activeBookmark===row,summary=el('div',null,'bookmarkSummary'),heading=el('strong'),group=el('span'),host=el('span');
  const describe=()=>{
   heading.textContent=row.name?.trim()||'新书签';group.textContent=row.category?.trim()||'未分组';
   let label='未填网址';try{label=new URL(row.link).hostname||label}catch{}
   host.textContent=label;host.title=row.link||'';
  };
  describe();const identity=el('div',null,'bookmarkIdentity'),meta=el('div',null,'bookmarkMeta');
  meta.append(group,host);identity.append(heading,meta);
  const id='bookmark-fields-'+i;
  const toggle=button(expanded?'收起':'编辑',()=>{
   activeBookmark=expanded?null:row;renderDirectory(kind);
   const next=list.children[i];if(expanded){next.querySelector('.bookmarkToggle').focus({preventScroll:true});return}
   const field=next.querySelector('[data-key="name"]');field.focus({preventScroll:true});field.scrollIntoView({block:'nearest'});
  });
  toggle.className='btn bookmarkToggle';toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-controls',id);
  form.id=id;form.hidden=!expanded;
  summary.append(identity,controls);line.append(summary,form);
  for(const [key,label] of Object.entries(fields)){
   const field=el('label',label),input=el('input');input.value=row[key]||'';
   input.dataset.key=key;field.dataset.key=key;if(key==='link'||key==='image')input.inputMode='url';
   input.oninput=()=>{row[key]=input.value;describe();markLinks()};
   field.append(input);form.append(field)
  }
  for(const delta of [-1,1]){
   const move=button(delta<0?'↑':'↓',()=>{
    rows.splice(i+delta,0,...rows.splice(i,1));markLinks();renderDirectory(kind);
    const moved=list.children[i+delta];moved.scrollIntoView({block:'nearest'});
    const same=moved.querySelector('[data-direction="'+delta+'"]');
    (same.disabled?moved.querySelector('.bookmarkToggle'):same).focus({preventScroll:true});
   });
   move.type='button';move.dataset.direction=delta;move.disabled=!rows[i+delta];move.title=delta<0?'上移':'下移';move.setAttribute('aria-label',move.title);move.className='btn bookmarkMove';controls.append(move)
  }
  const remove=button('删除',()=>{
   if(row.name&&!confirm('移除「'+row.name+'」？保存修改后生效。'))return;
   rows.splice(i,1);if(activeBookmark===row)activeBookmark=null;markLinks();renderDirectory(kind);
   (list.children[Math.min(i,list.children.length-1)]?.querySelector('.bookmarkToggle')||$('addEntry')).focus()
  });
  remove.disabled=rows.length===1;remove.className='btn dangerBtn';controls.append(toggle,remove);list.append(line)
 })
}
bind('addEntry',()=>{
 const row={};directory.rows.push(row);activeBookmark=row;markLinks();renderDirectory(active);$('entries').lastElementChild.querySelector('[data-key="name"]').focus()
});
$('saveDirectory').onclick=()=>run(async()=>{
 const kind=active;
 $('directory').inert=true;inSave=true;
 try{
  directory=await api('save-directory',{kind,...directory});
  if(kind==='tools')state.rev=directory.rev;
  linksDirty=false;signal();renderDirectory(kind);notify('已保存到本地，可通过整站预览查看。')
 }finally{inSave=false;$('directory').inert=false}
});
function categories(){
 return state.categories||[...new Set(['笔记','随笔',...state.list.filter(x=>!x.error).map(x=>x.category)])]
}
function categoryOptions(name){
 const b=$('category');b.replaceChildren();
 for(const label of new Set([...categories(),name]))if(label)b.append(new Option(label,label));
 b.value=name
}
const categoryHint='分类会留在本机。保存到博客后，Hexo 会为它生成分类页。';
$('newCategory').onclick=()=>{
 $('categoryName').value='';$('categoryNotice').textContent=categoryHint;$('categoryNotice').classList.remove('warn');
 $('categoryDialog').showModal();$('categoryName').focus()
};
$('cancelCategory').onclick=()=>$('categoryDialog').close();
$('categoryName').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('useCategory').click()}};
bind('useCategory',async()=>{
 try{
  const data=await api('category',{name:$('categoryName').value});
  state.categories=data.categories;
  if(!$('categoryDialog').open)return;
  const was=$('category').value;categoryOptions(data.name);if(was!==data.name)trackDirty(true);
  $('categoryDialog').close();$('category').focus();
  notify(data.created?'已创建并选用「'+data.name+'」。':'「'+data.name+'」已存在，已选用。')
 }catch(error){$('categoryNotice').textContent=error.message;$('categoryNotice').classList.add('warn');$('categoryName').focus()}
});
function matches(x,k){return k==='全部'||(k==='草稿'?x.draft:!x.draft&&'c:'+x.category===k)}
function library(){
 const list=state.list,filter=$('filter').value.trim().toLowerCase();$('lib').replaceChildren();
 const count=list.filter(x=>!x.draft).length;
 $('libraryStats').textContent=count+' 篇文章   ·   '+(list.length-count)+' 份草稿';
 const ranges=[['全部','全部'],...categories().map(name=>['c:'+name,name]),['草稿','草稿']];
 if(!ranges.some(x=>x[0]===kind))kind='全部';
 const shelf=$('tabs');shelf.replaceChildren();
 for(const [k,label] of ranges){
  const b=el('button');b.dataset.kind=k;b.replaceChildren(label,el('span',list.filter(x=>matches(x,k)).length));b.classList.toggle('on',kind===k);
  b.setAttribute('aria-pressed',String(kind===k));b.title=label;shelf.append(b);
  b.onclick=()=>{kind=k;library();shelf.querySelector('.on')?.focus({preventScroll:true})}
 }
 for(const x of list.filter(x=>matches(x,kind)&&(x.title+x.category+x.id+x.tags).toLowerCase().includes(filter))){
  const b=button('',async()=>{if(x.error)throw Error(x.error);const post=await api('article',{id:x.id,draft:x.draft});fillEditor(post);setPage('workspace')});
  b.className='entry';const doc=el('span',null,'doc'),thumb=el('span',null,'thumb'+(x.category==='随笔'?' warm':'')),info=el('span',null,'docText');
  thumb.append(icon(x.category==='随笔'?'feather':'book'));
  if(x.cover?.startsWith('/')&&!x.cover.startsWith('//')){
   const image=el('img',null,'thumb');image.alt='';image.onerror=()=>image.replaceWith(thumb);image.src=x.cover;doc.append(image)
  }else doc.append(thumb);
  const subtitle=String(x.tags||'').split('，').filter(t=>t&&t!==x.category).join('  ·  ')||x.description||x.id+'.md';
  info.append(el('strong',x.title),el('small',subtitle));doc.append(info);
  const category=el('span',x.draft?'草稿':x.category,'kind '+(x.draft?'draft':x.category==='随笔'?'essay':''));
  const time=d=>el('time',d?d.slice(0,10).replaceAll('-','.'):'—');
  b.append(doc,category,time(x.date),time(x.updated),icon('right'));$('lib').append(b)
 }
 if(!$('lib').childElementCount)$('lib').append(el('p',list.length?'没有匹配的文章。':'点击「新建文章」开始写作。','empty'))
}
$('filter').oninput=library;
const now=()=>new Date(Date.now()+28800000).toISOString().slice(0,16);
function ts(x){if(!x)return '';return x.length===10?x+'T00:00':x.slice(0,16).replace(' ','T')}
function dateHint(){
 const pin=editing.sourceRev&&$('created').value!==ts(editing.date);
 $('dateHint').textContent=pin?'仅改时间，原网址保持不变。':$('autoUpdated').checked?'保存时自动写入当前北京时间。':!$('updated').value?'原文未填写，将继续使用文件修改时间。':'北京时间 · 未改动的时间原样保留。';
 $('updated').disabled=$('autoUpdated').checked
}
function coverPic(){
 const src=$('cover').value||$('top').value,img=$('coverPic');
 img.hidden=!(src.startsWith('/')&&!src.startsWith('//'));if(!img.hidden){img.onerror=()=>img.hidden=true;img.src=src}
}
function count(){$('count').textContent=$('body').value.replace(/\s/g,'').length.toLocaleString()+' 字符'}
function fillEditor(post={id:'',title:'',category:'笔记',body:'',math:true,sourceRev:'',rev:'',draft:false,date:now(),updated:''}){
 editing=post;categoryOptions(post.category);
 for(const id of ['title','body','description','category','cover','top','tags'])$(id).value=post[id]||'';
 $('slug').value=post.id;$('slug').disabled=!!post.id;$('math').checked=post.math;
 $('filemeta').textContent=post.id?(post.draft?'草稿 · ':'')+post.id+'.md':'新建文章';
 $('created').value=ts(post.date);$('autoUpdated').checked=!post.id;$('updated').value=ts(post.updated)||(!post.id?now():'');
 $('more').open=false;trackDirty(false);dateHint();coverPic();count();$('body').scrollTop=0
}
function slug(){return $('slug').value.trim()||$('title').value.trim().replace(/[\/\\:?*|<>"#%]/g,'-').slice(0,95)}
function form(){
 const d={...editing};
 for(const id of ['title','body','description','category','cover','top','tags'])d[id]=$(id).value;
 d.id=slug();d.math=$('math').checked;
 if(!d.id||!d.title.trim())throw Error('请填写文章标题。');
 if(!$('created').value&&(!d.rev||d.date))throw Error('请填写创建时间。');
 if($('created').value!==ts(d.date))d.date=$('created').value;
 d.updatedMode=$('autoUpdated').checked?'auto':$('updated').value===ts(d.updated)?'keep':'manual';
 if(d.updatedMode==='manual'){if(!$('updated').value)throw Error('请填写更新时间，或打开自动更新。');d.updated=$('updated').value}
 return d
}
$('workspace').addEventListener('input',e=>{
 trackDirty(true);count();
 if(['cover','top'].includes(e.target.id))coverPic();
 if(e.target.id==='autoUpdated')$('updated').value=e.target.checked?now():ts(editing.updated)||now();
 if(['created','updated','autoUpdated'].includes(e.target.id))dateHint()
});
bind('new',()=>{if(!state)return;fillEditor();setPage('workspace');$('title').focus()});
const narrowEditor=matchMedia('(max-width:790px)');
function articleSettingsOpen(show,focus=false){
 const writing=$('workspace').querySelector('.writing');
 writing.classList.toggle('inspectorOpen',show);$('articleSettings').setAttribute('aria-expanded',String(show));
 $('articleSettings').textContent=show?'返回正文':'文章设置';
 if(focus){window.scrollTo(0,0);$(show?'articleInspectorTitle':'body').focus({preventScroll:true})}
}
narrowEditor.addEventListener('change',()=>articleSettingsOpen(false));
bind('articleSettings',()=>articleSettingsOpen($('articleSettings').getAttribute('aria-expanded')!=='true',true));
bind('focus',()=>{document.querySelector('.writing').classList.toggle('focusMode');$('body').focus()});
async function save(asDraft){
 if(inSave)return;const data=form(),before=JSON.stringify(data);inSave=true;
 try{
  const posted=await api('save',{...data,asDraft});state=await api('state');
  const caret=$('body').selectionStart,scroll=$('body').scrollTop;
  let changed=true;try{changed=before!==JSON.stringify(form())}catch{}
  if(!changed){const auto=$('autoUpdated').checked;fillEditor(posted);$('autoUpdated').checked=auto;dateHint();$('body').setSelectionRange(caret,caret);$('body').scrollTop=scroll}
  else{editing=posted;$('slug').value=posted.id;$('slug').disabled=true;trackDirty(true)}
  if(kind!=='全部')kind=asDraft?'草稿':'c:'+posted.category;
  library();notify(asDraft?'已保存本机草稿，博客原文未改动。':'已保存到本地博客，未提交或发布。')
 }finally{inSave=false}
}
bind('draft',()=>save(true));bind('savePost',()=>save(false));
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')e.preventDefault();return}
 if(active==='workspace'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();$('draft').click()}
 if(active==='articles'&&e.key==='/'&&document.activeElement!==$('filter')){e.preventDefault();$('filter').focus()}
});
function insert(prefix,suffix='',sample='',replace=false){
 const a=$('body'),s=a.selectionStart,e=a.selectionEnd,txt=replace?'':a.value.slice(s,e)||sample;
 a.setRangeText(prefix+txt+suffix,s,e,'end');a.focus();trackDirty(true);count()
}
const operations={h:['\n## ','\n','小标题'],b:['**','**','重点'],i:['*','*','斜体'],math:['\n$$\n','\n$$\n','E=mc^2'],quote:['\n> ','\n','引用'],list:['\n- ','\n','列表项'],link:['[','](https://)','链接'],code:['\x60','\x60','代码']};
for(const b of document.querySelectorAll('[data-edit]'))b.onclick=()=>insert(...operations[b.dataset.edit]);
for(const b of document.querySelectorAll('[data-image]'))b.onclick=()=>{uploadTarget=b.dataset.image;$('picker').value='';$('picker').click()};
async function image(file,target){
 if(!file)return;if(file.size>16*1024*1024)throw Error('请选择 16 MB 以内的图片');
 const slot=['light','dark'].includes(target)?'wallpaper':target==='songCover'?'music':'article';
 const id=slot==='article'?slug():'',original=editing;
 const path=(await featureApi('image',file,{slot,id,filename:file.name})).path;
 if(slot==='article'&&original!==editing){notify('图片已暂存，保存后才写入博客');return}
 if(target==='body')insert('\n![]('+path+')\n','','',true);
 else{$(target).value=path;$(target).dispatchEvent(new Event('input',{bubbles:true}))}
 notify('图片已暂存，保存后才写入博客')
}
$('picker').onchange=()=>run(()=>image($('picker').files[0],uploadTarget));
$('body').onpaste=e=>{const f=[...e.clipboardData.files].find(x=>x.type.startsWith('image/'));if(f){e.preventDefault();run(()=>image(f,'body'))}};
function droppable(id,fn){
 const box=$(id);
 box.ondragover=e=>{e.preventDefault();box.classList.add('over')};
 box.ondragleave=()=>box.classList.remove('over');
 box.ondrop=e=>{e.preventDefault();box.classList.remove('over');const f=e.dataTransfer.files[0];if(f)run(()=>fn(f))}
}
droppable('body',f=>image(f,'body'));
function pic(id){const path=$(id).value;if(/^\/(?!\/)/.test(path))$(id+'Pic').src=path}
let currentScene='';
function updateScene(){
 const src=$(mode).value;
 if(src.startsWith('/')&&!src.startsWith('//')&&src!==currentScene){$('scene').src=src;currentScene=src}
 $('sample').textContent=$('quotes').value.split(/\r?\n/)[0]||'';
 for(const b of document.querySelectorAll('[data-mode]'))b.classList.toggle('on',b.dataset.mode===mode)
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;updateScene()};
function musicPanel(search){
 const panel=$('musicDialog');$('sourcePanel').hidden=!search;$('uploadPanel').hidden=search;$('musicNotice').hidden=true;
 $('search').hidden=!search;$('add').hidden=search;panel.querySelector('.musicDialogBody').scrollTop=0;
 $('musicTitle').textContent=search?'搜索音乐':'添加音乐';
 if(!panel.open)panel.showModal();if(search)$('query').focus()
}
bind('findMusic',()=>musicPanel(true));bind('importMusic',()=>musicPanel(false));$('closeMusic').onclick=()=>$('musicDialog').close();
function fillHome(){
 for(const id of ['opening','quotes'])$(id).value=state[id].join('\n');
 for(const id of ['light','dark']){$(id).value=state[id];pic(id)}
 homeDirty=false;updateScene();signal()
}
$('home').oninput=e=>{homeDirty=true;if(['light','dark'].includes(e.target.id))pic(e.target.id);updateScene();signal()};
bind('saveHome',async()=>{
 if(inSave||featureBusy)return;
 const data={rev:state.rev};for(const id of ['opening','quotes','light','dark'])data[id]=$(id).value;
 const controls=[...$('home').querySelectorAll('textarea,input,button')], disabled=controls.map(x=>x.disabled);
 inSave=true;controls.forEach(x=>x.disabled=true);notify('正在保存首页设置…',false,true);
 try{state=await api('home',data);fillHome();$('sea').src=state.light;notify('已保存首页设置，可通过整站预览查看。')}
 finally{inSave=false;controls.forEach((x,i)=>x.disabled=disabled[i])}
});
function stamp(sec){return Math.floor(sec/60)+':'+String(Math.round(sec)%60).padStart(2,'0')}
function playlist(reset=true){
 if(reset)order=state.songs.map((_,i)=>i);
 changedOrder=order.some((x,i)=>x!==i);signal();$('saveOrder').disabled=!changedOrder;
 $('songs').replaceChildren();$('songCount').textContent=order.length+' 首本地音乐 · APlayer';$('sleeve').src=state.light;
 order.forEach((idx,i)=>{
  const t=state.songs[idx],row=el('div',null,'track'),img=el('img'),desc=el('div',null,'text');
  img.alt='';if(/^\/(?!\/)/.test(t.cover))img.src=t.cover;
  desc.append(el('strong',t.name),el('small',t.artist+(t.lrc?' · 歌词':'')+(t.instrumental?' · 纯音乐':'')));
  row.append(el('span',String(i+1).padStart(2,'0'),'num'),img,desc);
  for(const d of [-1,1]){const b=button(d===-1?'↑':'↓',()=>{[order[i],order[i+d]]=[order[i+d],order[i]];playlist(false)});b.replaceChildren(icon(d<0?'up':'down'));b.disabled=i+d<0||i+d>=order.length;b.setAttribute('aria-label',t.name+(d===-1?'上移':'下移'));row.append(b)}
  window.studioMusic.manageRow({row,index:idx,position:i,track:t,rev:state.rev,api:featureApi,onSaved:next=>{state=next;playlist()},onMove:(from,to)=>{order.splice(to,0,order.splice(from,1)[0]);playlist(false)},notify,dirty:markFeatureDirty,canEdit:!changedOrder});
   $('songs').append(row)
 })
}
$('saveOrder').onclick=()=>run(async()=>{state=await api('reorder',{rev:state.rev,order});playlist();notify('已更新歌单顺序。')});
function pickAudio(f){
 audio=f||null;$('filename').textContent=f?f.name+' · '+(f.size/1048576).toFixed(1)+' MB':'MP3 / FLAC / WAV / M4A / OGG · 最多 90 MB';
 if(f&&!$('name').value){const stem=f.name.replace(/\.[^.]+$/,'');const pair=stem.split('_');$('name').value=pair[0];if(pair.length===2&&!$('artist').value)$('artist').value=pair[1]}
}
droppable('drop',pickAudio);$('audio').onchange=()=>pickAudio($('audio').files[0]);
async function added(item){
 state=await api('state');playlist();$('musicDialog').close();notify('《'+item.name+'》已写入本地歌单：'+item.url);
}
bind('add',async()=>{
 if(changedOrder)throw Error('请先保存歌单顺序。');if(!audio)throw Error('请拖入音频文件。');if(audio.size>90*1024*1024)throw Error('音频超过 90 MB。');
 const f=$('lyrics').files[0];if(f&&f.size>500000)throw Error('歌词文件过大');
 const lyrics=f?new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()):'';
 const opts={rev:state.rev,name:$('name').value,artist:$('artist').value,cover:$('songCover').value,lyrics,instrumental:$('instrumental').checked};
 const head=new TextEncoder().encode(JSON.stringify(opts)),n=new DataView(new ArrayBuffer(4));n.setUint32(0,head.byteLength);
 notify('正在检测格式并复制文件…',false,true);
 const item=await api('import',new Blob([n,head,audio]));await added(item);
 for(const id of ['audio','name','artist','songCover','lyrics'])$(id).value='';$('instrumental').checked=false;pickAudio(null)
});

let jbRequestId=0;const jbWaiting=new Map();
window.chrome?.webview?.addEventListener('message',e=>{
 if(typeof e.data!=='string'||!e.data.startsWith('jb-result:'))return;
 let reply;try{reply=JSON.parse(e.data.slice(10))}catch{return}
 const wait=jbWaiting.get(reply.id);if(!wait)return;
 jbWaiting.delete(reply.id);clearTimeout(wait.timer);
 if(reply.error)wait.reject(Error(reply.error));else wait.resolve(reply.result)
});
function jbCall(command,data){
 if(!window.chrome?.webview)return Promise.reject(Error('请从桌面 EXE 打开华语音源。'));
 const id=String(++jbRequestId);
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{jbWaiting.delete(id);reject(Error('音乐请求超时，请重试。'))},70000);
  jbWaiting.set(id,{resolve,reject,timer});
  window.chrome.webview.postMessage('jbs:'+JSON.stringify({id,command,...data}))
 })
}
let jbBusy=false;
async function jbSearch(data){
 if(jbBusy)return;
 if(!data.title&&!data.artist){$('note').textContent='请输入歌名或歌手。';return}
 jbBusy=true;$('search').disabled=true;
 try{
  const {hits,ticket}=await jbCall('search',{title:data.title,artist:data.artist});
  if($('provider').value!=='jbsou')return;
  $('note').textContent=hits.length?'找到 '+hits.length+' 条。选对歌手和版本后即可下载。':'没有读到匹配的歌曲。可以换歌名或只搜歌手。';
  for(const track of hits){
   const row=el('div',null,'track'),detail=el('div',null,'text');
   detail.append(el('strong',track.name),el('small',track.artist));
   row.append(detail,button('下载并加入',async()=>{
    if(jbBusy)return;if(state.songs.some(s=>s.name===track.name&&s.artist===track.artist))throw Error('本地歌单已有这一版。');if(changedOrder)throw Error('请先保存歌单顺序。');
    jbBusy=true;const buttons=[...$('hits').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);$('search').disabled=true;
    try{
     notify('正在下载完整 MP3，并加入本地歌单…',false,true);
     const item=await jbCall('download',{slot:String(track.slot),ticket,rev:state.rev});
     await added(item)
    }finally{jbBusy=false;$('search').disabled=false;buttons.forEach(b=>b.disabled=false)}
   }));
   $('hits').append(row)
  }
 }catch(err){if($('provider').value==='jbsou')$('note').textContent=err.message;throw err}
 finally{jbBusy=false;$('search').disabled=false}
}

bind('search',async()=>{if(jbBusy)return;
 $('hits').replaceChildren();$('note').textContent='正在查找…';
 const data={title:$('query').value.trim(),artist:$('singer').value.trim(),provider:$('provider').value};
 if(data.provider==='jbsou')return jbSearch(data);
 let result;
 try{result=await api('search',data)}catch(e){$('note').textContent='此次查询未完成，仍可导入本地音频。';throw e}
 $('note').textContent=(result.hits.length?'找到 '+result.hits.length+' 条。':'本次没有匹配结果。')+result.note;
 result.hits.forEach(x=>{
  const row=el('div',null,'track'),d=el('div',null,'text');
  d.append(el('strong',x.name),el('small',[x.artist,x.album,stamp(x.duration),x.source].filter(Boolean).join(' · ')));row.append(d);
  if(x.download)row.append(button('下载并加入',async()=>{
   if(changedOrder)throw Error('请先保存歌单顺序。');notify('正在下载原文件并校验格式和完整时长…',false,true);
   const item=await api('download',{id:x.id,rev:state.rev});await added(item)
  }));
  else row.append(button('填入歌曲信息',()=>{$('name').value=x.name;$('artist').value=x.artist;musicPanel(false);notify('已填入歌名和歌手。请拖入对应的音频文件。')}));
  $('hits').append(row)
 })
});
for(const id of ['singer','query'])$(id).onkeydown=e=>{if(e.key==='Enter')$('search').click()};
const sourceNotes={jbsou:'在这里选中歌曲，下载 MP3 并直接加入本地歌单。',audius:'支持 MP3 与 PCM WAV 原文件，最大 90 MB。只查作者已开放完整下载的作品。',metadata:'曲目信息只核对版本，不含音频。'};
$('provider').onchange=()=>{$('hits').replaceChildren();$('note').textContent=sourceNotes[$('provider').value]||'';};
if(!window.chrome?.webview)document.querySelector("#provider").value="metadata";
$('provider').onchange();
async function check(){
 $('checks').textContent='正在核对文件…';
 const data=await api('check');for(const key of ['status','diff','stat'])$(key).textContent=data[key]||'暂无已跟踪改动';
 const issues=[...data.notes,data.format].filter(Boolean);
 $('checks').textContent='本机 '+data.pandoc+' · 云端构建版本可能不同。\n'+(issues.length?issues.join('\n'):'文章和歌单的基础检查未发现异常。未跟踪文件请另行核对。');
 $('checks').classList.toggle('warn',!!issues.length)
}
bind('refresh',check);bind('checkBuild',build);
async function build(){
 if(featureBusy||pending())throw Error('有尚未保存的修改。请先保存，或使用写作页的「预览」。');
 notify('正在独立副本中运行 Hexo 和 Pandoc，可能需要几十秒…',false,true);
 const data=await api('build');notify('');
 const title=data.articleCount+' 篇文章 · '+data.songCount+' 首本地音乐 · '+data.files+' 个静态文件';
 $('renderInfo').textContent=title+(data.checks.length?' · '+data.checks.length+' 项待核对':'');
 $('buildChecks').textContent='最近一次预览：'+title+'\n'+data.checks.join('\n');$('buildChecks').classList.toggle('warn',!!data.checks.length);
 $('separate').href=data.url;$('frame').src=data.url;$('modal').showModal()
}
bind('live',build);
let previewNumber=0,readerTimer,readerReturn;
async function readBuffer(documentBuffer,returnTarget){
 const reader=$('reader'),message=$('readerState');
 if(reader.open)return;
 const n=++previewNumber,activeRead=()=>n===previewNumber&&reader.open;
 readerReturn=returnTarget||$('body');
 const buffer=documentBuffer||{title:$('title').value,body:$('body').value,math:$('math').checked};
 clearTimeout(readerTimer);
 $('paper').hidden=true;message.hidden=false;message.textContent='正在排版…';reader.showModal();
 try{
  const {html}=await api('markdown',buffer);
  if(!activeRead())return;
  const origin=location.origin;
  // WebView2 can leave a reused, opaque srcdoc frame on a blank page after close.
  // Construct a fresh, already sandboxed frame and navigate it exactly once.
  const paper=document.createElement('iframe');
  paper.id='paper';paper.title='当前 Markdown 正文';paper.setAttribute('sandbox','');
  paper.referrerPolicy='no-referrer';paper.setAttribute('aria-busy','true');
  const policy="default-src 'none'; base-uri 'none'; form-action 'none'; style-src "+origin+"; img-src "+origin;
  const failure=()=>{if(!activeRead()||paper!==$('paper'))return;clearTimeout(readerTimer);paper.hidden=true;message.hidden=false;message.textContent='预览文档未能载入。请返回编辑后重试，正文不会丢失。'};
  paper.addEventListener('error',failure,{once:true});
  paper.addEventListener('load',()=>{
   if(!activeRead()||paper!==$('paper'))return;
   clearTimeout(readerTimer);paper.removeAttribute('aria-busy');paper.hidden=false;message.hidden=true;
  },{once:true});
  paper.srcdoc='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="referrer" content="no-referrer"><link rel="stylesheet" href="'+origin+'/reader.css"><body><article>'+html+'</article></body></html>';
  readerTimer=setTimeout(failure,10000);
  $('paper').replaceWith(paper);
 }catch(e){if(activeRead())message.textContent=e.message+' 正文仍在编辑器中。'}
}
$('editAgain').onclick=()=>$('reader').close();
$('reader').onclose=()=>{
 if($('reader').open)return;
 clearTimeout(readerTimer);previewNumber++;$('paper').hidden=true;
 readerReturn?.focus({preventScroll:true});readerReturn=null;
};
bind('articlePreview',()=>readBuffer());
$('close').onclick=()=>$('modal').close();$('modal').onclose=()=>$('frame').src='about:blank';
run(async()=>{state=await api('state');refreshSiteLabels();library();fillHome();playlist();$('sea').src=state.light;document.documentElement.dataset.ready='true'});

