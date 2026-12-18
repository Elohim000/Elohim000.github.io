'use strict';
const fs=require('node:fs'), p=require('node:path'), crypto=require('node:crypto'), {createRequire}=require('node:module');
const hash = x=>crypto.createHash('sha256').update(x).digest('hex');
const ok=(yes,why)=>{if(!yes)throw Error(why)};
const lines=x=>String(x||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
const date=()=>new Date(Date.now()+28800000).toISOString().slice(0,19).replace('T',' ');
const quote=x=>JSON.stringify(x).replace(/[<>&]/g,c=>'\\u'+c.charCodeAt().toString(16).padStart(4,'0'));
const text=(s,n=150)=>{ok(typeof s==='string'&&s.length<=n&&!/[\x00-\x1f<>]/.test(s),'文字过长或含有不支持的字符');return s.trim()};
const validPart=s=>typeof s==='string'&&s.length>0&&s.length<=130&&!/[<>:"/\\|?*\x00-\x1f]/.test(s)&&!/(?:[. ]$|^\.)/.test(s)&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s);
function within(root,...parts){
 let dir=root;
 for(const x of parts){
  ok(validPart(x),'不支持此文件名：'+x);
  dir=p.join(dir,x);
  try{ok(!fs.lstatSync(dir).isSymbolicLink(),'不能操作符号链接或联接点')}catch(e){if(e.code!=='ENOENT')throw e}
 }
 return dir;
}
function read(f){return fs.readFileSync(f,'utf8')}
function version(f){return fs.existsSync(f)?hash(fs.readFileSync(f)):''}
function atomic(path,buf,base,folder){
 ok(version(path)===base,'文件已在其他窗口修改，请刷新核对，未覆盖');
 fs.mkdirSync(p.dirname(path),{recursive:true});
 if(base&&folder){
  const bak=p.join(folder,base.slice(0,24)+'-'+p.basename(path));
  fs.mkdirSync(folder,{recursive:true});
  if(!fs.existsSync(bak))fs.copyFileSync(path,bak,fs.constants.COPYFILE_EXCL);
 }
 const tmp=path+'.studio-'+crypto.randomUUID()+'.tmp';
 try{
  fs.writeFileSync(tmp,buf,{flag:'wx'});
  ok(version(path)===base,'文件已变化，未覆盖');
  if(base)fs.renameSync(tmp,path);else fs.copyFileSync(tmp,path,fs.constants.COPYFILE_EXCL);
 } finally {if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
function mediaType(b){
 const s=(i,n)=>b.toString('ascii',i,i+n);
 if(b.length<20)return '';
 if(b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&s(12,4)==='IHDR')return 'png';
 if(b[0]===255&&b[1]===216&&b[2]===255&&b.lastIndexOf(Buffer.from([255,217]))>16)return 'jpg';
 if(['GIF89a','GIF87a'].includes(s(0,6)))return 'gif';
 if(s(0,4)==='RIFF'&&s(8,4)==='WEBP')return 'webp';
 if(s(0,4)==='RIFF'&&s(8,4)==='WAVE'&&b.includes('fmt ')&&b.includes('data'))return 'wav';
 if(s(0,4)==='fLaC'&&b.length>64)return 'flac';
 if(s(0,4)==='OggS'&&(b.includes('OpusHead')||b.includes('vorbis')))return 'ogg';
 if(s(4,4)==='ftyp'&&b.includes('soun')&&!b.includes('vide')&&b.includes('mdat'))return 'm4a';
 let i=0;
 if(s(0,3)==='ID3')i=10+((b[6]&127)<<21)+((b[7]&127)<<14)+((b[8]&127)<<7)+(b[9]&127);
 function frame(k){
  if(b[k]!==255||(b[k+1]&224)!==224||((b[k+1]>>1)&3)!==1)return 0;
  const v=(b[k+1]>>3)&3,bit=b[k+2]>>4,rate=(b[k+2]>>2)&3;
  if(v===1||!bit||bit===15||rate===3)return 0;
  const kb=(v===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[bit];
  const hz=[44100,48000,32000][rate]/(v===3?1:v===2?2:4);
  return Math.floor((v===3?144000:72000)*kb/hz)+((b[k+2]>>1)&1);
 }
 for(let k=i;k<Math.min(i+2048,b.length-8);k++){const n=frame(k);if(n&&frame(k+n)&&frame(k+n+frame(k+n)))return 'mp3'}
 return '';
}
function field(src,path,value,insert=false){
 const nl=src.includes('\r\n')?'\r\n':'\n', a=src.split(/\r?\n/),keys=path.split('.');
 let begin=0,end=a.length,index=-1,depth=0;
 for(const key of keys){
  index=-1;
  for(let i=begin;i<end;i++){if(a[i].startsWith(' '.repeat(depth)+key+':')){index=i;break}}
  if(index<0){
   ok(insert&&keys.length===1,'配置结构变化，未写入：'+path);
   if(a.at(-1)==='')a.pop();a.push(key+': '+value);return a.join(nl)
  }
  begin=index+1;
  for(let i=begin;i<end;i++){if(a[i].trim()&&!a[i].trim().startsWith('#')&&a[i].search(/\S/)<=depth){end=i;break}}
  depth+=2;
 }
 while(end>index+1&&(!a[end-1].trim()||a[end-1].trim().startsWith('#')))end--;
 const key=' '.repeat(depth-2)+keys.at(-1)+':';
 a.splice(index,end-index,...(Array.isArray(value)?[key,...value.map(l=>' '.repeat(depth)+l)]:[key+' '+value]));
 return a.join(nl)
}
// Preserve unmodified YAML timestamps exactly.
function timestamp(x){
 const value=String(x||'').trim().replace('T',' ');
 const m=/^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d)(?::(\d\d))?)?$/.exec(value);
 ok(m,'时间格式不正确，请使用日期时间控件');
 const [,y,mo,d,h='00',mi='00',s='00']=m;
 const full=y+'-'+mo+'-'+d+' '+h+':'+mi+':'+s;
 const t=new Date(full.replace(' ','T')+'Z');
 ok(!isNaN(t)&&+y>=1900&&+y<=9999&&t.toISOString().slice(0,19).replace('T',' ')===full,'请输入有效的日期和时间');
 return full
}
function oldRoute(h,id,config){
 if(h.permalink)return String(h.permalink).replace(/^\/+/,'');
 if(!h.date||h.slug||config.permalink!==':year/:month/:day/:title/'||config.timezone!=='Asia/Shanghai')return '';
 try{
  const day=timestamp(h.date).slice(0,10);
  return day.replaceAll('-','/')+'/'+id+'/';
 }catch{return ''}
}
function safeMediaName(s){
 return String(s||'').normalize('NFC').replace(/[^a-zA-Z0-9_\-\u3400-\u9fff\u3040-\u30ff]+/g,'-').replace(/^[-_]+|[-_]+$/g,'').slice(0,64)
}
function openSite(siteRoot,studioRoot){
 const root=fs.realpathSync(siteRoot),local=studioRoot,req=createRequire(p.join(root,'package.json')),yaml=req('js-yaml');
 const load=s=>yaml.load(s,{schema:yaml.JSON_SCHEMA}),cfg=within(root,'_config.redefine.yml'),base=within(root,'source'),postDir=within(base,'_posts');
 const mainConfig=load(read(within(root,'_config.yml')));
 const drafts=within(local,'drafts'),assets=within(local,'assets'),backups=within(local,'backups');
 // Each running Studio keeps unsaved uploads outside the publishable source tree.
 const stageDir=within(local,'pending-images',crypto.randomUUID()),draftImages=within(local,'draft-images'),staged=new Map();
 function imageSegments(url){
  ok(typeof url==='string'&&url.startsWith('/img/')&&!/[?#%\\]/.test(url),'图片地址无效');
  return url.slice(1).split('/');
 }
 function localImage(url){
  const entry=staged.get(url);
  if(entry&&fs.existsSync(entry.file))return entry.file;
  if(/^\/img\/[^/]+\/[^/]+-[a-f0-9]{16}\.(?:png|jpg|gif|webp)$/i.test(url)){
   const file=within(draftImages,...imageSegments(url));if(fs.existsSync(file))return file;
  }
  if(/^\/img\/studio\/[a-f\d]{32}\.(?:png|jpg|gif|webp)$/i.test(url)){
   const file=within(assets,p.basename(url));if(fs.existsSync(file))return file;
  }
  return null;
 }
 function resolveImage(url){
  const pub=within(base,...imageSegments(url));
  return fs.existsSync(pub)?pub:localImage(url)||pub;
 }
 function stagedLinks(markdown){
  const matches=String(markdown??'').match(/\/img\/(?:[\w\u3400-\u9fff\u3040-\u30ff-]+\/[\w\u3400-\u9fff\u3040-\u30ff-]+-[a-f\d]{16}|studio\/[a-f\d]{32})\.(?:png|jpg|gif|webp)\b/gi)||[];
  return [...new Set(matches)];
 }
 function commitImages(urls,action,target=base){
  const copies=[];
  try{
   for(const url of new Set(urls.filter(Boolean))){
    const from=localImage(url);if(!from)continue;
    const publicPath=within(base,...imageSegments(url)),digest=version(from);
    const id=/([a-f\d]{32}|[a-f\d]{16})\.[a-z]+$/i.exec(url)?.[1];
    ok(digest&&id&&digest.startsWith(id.toLowerCase()),'暂存的图片已改变，请重新添加');
    if(fs.existsSync(publicPath)){ok(version(publicPath)===digest,'已有同名但内容不同的图片，未覆盖');if(target===base||target===draftImages)continue}
    const dest=within(target,...imageSegments(url));
    if(fs.existsSync(dest)){ok(version(dest)===digest,'已有同名但内容不同的图片，未覆盖');continue}
    atomic(dest,fs.readFileSync(from),'');copies.push([dest,digest]);
   }
   return action();
  }catch(error){
   for(const [dest,digest] of copies.reverse())if(version(dest)===digest)fs.unlinkSync(dest);
   throw error;
  }
 }
 function discardImages(scope){
  for(const [url,entry] of staged)if(!scope||scope===entry.scope){
   if(fs.existsSync(entry.file))fs.unlinkSync(entry.file);
   staged.delete(url);
  }
  if(!staged.size&&fs.existsSync(stageDir))fs.rmdirSync(stageDir);
 }

 // Unused categories live locally. Published categories always come from Hexo posts.
 const registry=within(local,'categories.json'),{slugize}=req('hexo-util');
 const normalized=name=>String(name).normalize('NFKC').trim().replace(/\s+/gu,' ');
 const categoryKey=name=>normalized(name).toLocaleLowerCase('zh-CN');
 const categorySlug=name=>slugize(mainConfig.category_map?.[name]||name,{transform:mainConfig.filename_case}).toLowerCase();
 function storedCategories(){
  if(!fs.existsSync(registry))return [];
  const a=JSON.parse(read(registry));ok(Array.isArray(a)&&a.every(x=>typeof x==='string'),'本机分类清单格式不正确');
  return a
 }
 function categoryList(list){
  const unique=new Map();
  for(const label of ['笔记','随笔',...list.filter(item=>!item.error).map(item=>item.category),...storedCategories()]){
   if(typeof label==='string'&&label.trim()&&!unique.has(categoryKey(label)))unique.set(categoryKey(label),label);
  }
  return [...unique.values()]
 }
 function checkCategory(input,names){
  const name=normalized(text(input,48));
  const duplicate=names.find(x=>categoryKey(name)===categoryKey(x));
  if(duplicate)return duplicate;
  ok(name&&validPart(name)&&!/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/u.test(name)&&!['全部','草稿','需检查'].includes(name)&&!(name in Object.prototype),'请输入有效的分类名，不能使用路径或保留名称');
  const slug=categorySlug(name);
  ok(validPart(slug)&&!['index.html','index.htm'].includes(slug),'分类名称无法生成有效的博客地址');
  const clash=names.find(x=>slug===categorySlug(x));
  ok(!clash,'与「'+clash+'」的博客地址重复，请换一个名称');
  return name
 }
 function addCategory(input){
  const base=version(registry),names=state().categories,name=checkCategory(input,names);
  if(names.includes(name))return {name,categories:names,created:false};
  const registered=storedCategories();
  atomic(registry,JSON.stringify([...registered,name],null,2)+'\n',base,backups);
  return {name,categories:[...names,name],created:true}
 }
 const parse=(s,id)=>{
  const m=/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(s);ok(m,'不支持该文章的头部格式：'+id);
  const h=load(m[1]);ok(h&&typeof h==='object','无法解析文章');
  return {id,rev:hash(s),title:h.title||id,category:String([h.categories].flat(Infinity)[0]||mainConfig.default_category||'未分类'),tags:[h.tags||[]].flat().join('，'),date:String(h.date||''),updated:String(h.updated||''),permalink:oldRoute(h,id,mainConfig),description:h.description||'',cover:h.cover||'',top:h.top_img||'',math:h.mathjax===true,body:s.slice(m[0].length),head:m[1],metadata:h};
 };
 function article(id,draft=false){
  const file=within(draft?drafts:postDir,id+'.md');const s=read(file);
  const a=parse(s,id);delete a.head;delete a.metadata;
  let sourceRev=a.rev;
  if(draft){const m=/^# studio-base: ([\da-f]{64}|new)$/m.exec(s);ok(m,'草稿缺少原文版本标记');sourceRev=m[1]==='new'?'':m[1]}
  return {...a,draft,sourceRev}
 }
 function imagePath(input){
  const s=text(input||'',320);if(!s)return '';
  ok(/^\/(?!\/)/.test(s)&&!/[\\?#]/.test(s)&&/\.(jpg|png|gif|jpeg|webp)$/i.test(s),'请用站内图片路径，或上传一张图片');
  const target=resolveImage(s);ok(fs.statSync(target,{throwIfNoEntry:false})?.isFile(),'找不到图片：'+s);return s;
 }
 function buildArticle(a){
  const id=text(a.id,110),title=text(a.title);ok(title&&validPart(id)&&!/[#%]/.test(id),'请填写标题和有效的文件名');
  ok(typeof a.body==='string'&&a.body.length<3000000,'文章过长');
  const f=within(postDir,id+'.md'),d=within(drafts,id+'.md');
  ok(version(f)===a.sourceRev,'原文已更改，或该文件名已被使用，请重新打开');
  const previous=a.draft?d:f;
  ok(version(previous)===a.rev,'内容已改变，请刷新后重试');
  const src=a.rev?read(previous):'',old=src?parse(src,id):{head:'',metadata:{}},h=old.metadata;
  let fm=old.head.replace(/^# studio-base: (?:[\da-f]{64}|new)\r?\n?/m,''),nl=src.includes('\r\n')?'\r\n':'\n';
  const put=(k,v)=>{if(JSON.stringify(h[k])!==JSON.stringify(v))fm=field(fm,k,quote(v),true)};
  put('title',title);
  const created=a.date?String(a.date):(!h.date&&!a.rev?date():String(h.date||''));
  const changeDate=created!==String(h.date||'');
  if(changeDate){
   const stamp=timestamp(created);
   if(a.sourceRev&&!h.permalink){
    const original=parse(read(f),id).metadata;
    const route=oldRoute(original,id,mainConfig);
    ok(route,'无法确认原文地址，已阻止修改创建时间。其他内容仍可单独保存。');
    put('permalink',route);
   }
   fm=field(fm,'date',stamp,true)
  }
  const mode=a.updatedMode||(a.rev?'keep':'auto');
  ok(['keep','manual','auto'].includes(mode),'更新时间模式无效');
  if(mode!=='keep'){
   const stamp=mode==='auto'?date():timestamp(a.updated);
   ok(!created||stamp>=timestamp(created),'更新时间不能早于创建时间。请修改时间，或关闭自动更新。');
   fm=field(fm,'updated',stamp,true)
  }
  if(!src||a.category!==old.category)put('categories',checkCategory(a.category,state().categories));
  const tags=[...new Set(text(a.tags||'',800).split(/[,，]/).map(x=>x.trim()).filter(Boolean))];
  if(tags.length||h.tags)put('tags',tags);
  if(a.description||h.description)put('description',text(a.description||'',800));
  if(a.cover||h.cover)put('cover',imagePath(a.cover));
  if(a.top||h.top_img)put('top_img',imagePath(a.top));
  if(a.math||Object.hasOwn(h,'mathjax'))put('mathjax',!!a.math);
  const s=['---',fm,'---',a.body].join(nl).replace(/\r?\n/g,nl);
  const checked=parse(s,id);ok(checked.title===title&&checked.date===(changeDate?timestamp(created):String(h.date||''))&&(mode!=='keep'||checked.updated===String(h.updated||'')),'写回校验失败');
  return {s,f,d,id};
 }
 function materialize(s,target){commitImages(stagedLinks(s),()=>{},target)}
 function saveArticle(a){
  const {s,f,d,id}=buildArticle(a);
  if(a.asDraft){
   const draft=s.replace(/^(---\r?\n)/,'$1# studio-base: '+(a.sourceRev||'new')+'\n');
   commitImages(stagedLinks(s),()=>atomic(d,draft,a.draft?a.rev:'',backups),draftImages);return article(id,true)
  }
  ok(a.draft||!fs.existsSync(d),'这篇文章另有本机草稿，请先打开草稿');
  commitImages(stagedLinks(s),()=>atomic(f,s,a.sourceRev,backups));
  if(a.draft&&version(d)===a.rev){fs.mkdirSync(backups,{recursive:true});fs.renameSync(d,p.join(backups,crypto.randomUUID()+'-'+id+'.md'))}
  return article(id)
 }
 function image(b,info={}){
  const ext=mediaType(b);ok(['png','jpg','webp','gif'].includes(ext)&&b.length<=16*1024*1024,'请上传 16 MB 内的 JPG、PNG、WebP 或 GIF 图片');
  let folder='uploads';
  if(info.slot==='wallpaper')folder='wallpapers';
  else if(info.slot==='music')folder='music-covers';
  else if(info.slot==='gallery')folder='gallery';
  else if(info.slot==='avatar')folder='site';
  else if(info.slot==='about')folder='about';
  else if(info.id){
   const id=text(info.id,110);ok(validPart(id)&&!/[#%]/.test(id),'请先填写有效的文章文件名');
   folder=safeMediaName(id)||'uploads';
   const orig=within(postDir,id+'.md');
   if(fs.existsSync(orig)){
    const a=article(id);
    const found=[a.cover,a.top,a.body].join('\n').match(/\/img\/([\w\-\u3400-\u9fff]+)\/[^'"<>\s]*\.(?:jpe?g|webp|png|gif)/i);
    if(found&&validPart(found[1])&&!['wallpapers','site-links','studio','music-covers','gallery','site'].includes(found[1])&&fs.existsSync(within(base,'img',found[1])))folder=found[1];
   }
  }
  const label=safeMediaName(p.parse(String(info.filename||'')).name)||'image';
  const digest=hash(b);
  const name=label+'-'+digest.slice(0,16)+'.'+ext,dest=within(base,'img',folder,name);
  if(fs.existsSync(dest))ok(version(dest)===digest,'已有同名但内容不同的图片，未覆盖');
  const url='/img/'+folder+'/'+name;
  if(fs.existsSync(dest))return url;
  const scope={wallpaper:'home',gallery:'gallery',avatar:'settings',about:'settings',music:'music'}[info.slot]||'workspace';
  if(!staged.has(url)){
   const file=within(stageDir,crypto.randomUUID()+'.'+ext);
   atomic(file,b,'');staged.set(url,{file,scope});
  }
  return url
 }
 function config(){
  const raw=read(cfg),c=load(raw),banner=c.home_banner;
  const songs=c.plugins.aplayer.audios;
  ok(Array.isArray(songs)&&Array.isArray(c.global.preloader.opening_lines),'未识别 Redefine 配置');
  return {raw,c,rev:hash(raw),opening:c.global.preloader.opening_lines,quotes:banner.subtitle.text,light:banner.image.light,dark:banner.image.dark,songs}
 }
 const bookmarks=within(base,'_data','bookmarks.yml');
 function directory(kind){
  if(kind==='tools'){
   const {c,rev}=config();
   return {rev,rows:Object.entries(c.navbar.links.妙妙小工具.submenus).map(([name,link])=>({name,link}))}
  }
  ok(kind==='bookmarks','未知导航类型');
  const raw=read(bookmarks);
  return {rev:hash(raw),rows:load(raw).flatMap(g=>g.items.map(item=>({...item,category:g.category,icon:g.icon})))}
 }
 function saveDirectory(o){
  const tools=o.kind==='tools',names=new Set(),groups=new Map();
  ok(Array.isArray(o.rows)&&o.rows.length,'请至少保留一个条目');
  const entries=o.rows.map(row=>{
   const name=text(row.name,50),link=text(row.link,1000);
   ok(name&&!names.has(name.toLowerCase())&&!Object.hasOwn(Object.prototype,name)&&!/^\d+$/.test(name),'名称为空、重复或不可用：'+name);
   names.add(name.toLowerCase());
   const address=(url,local)=>!/[\s"\\']/.test(url)&&((local&&/^\/(?!\/)/.test(url))||(/^https:\/\//i.test(url)&&URL.canParse(url)));
   ok(address(link,tools),'请填写 HTTPS 地址，工具也可使用 / 开头的站内路径');
   if(!tools){
    const category=text(row.category,40),description=text(row.description||''),image=text(row.image||'',1000);
    ok(category&&(!image||address(image,true)),'请填写分类并检查图标地址');
    if(!groups.has(category))groups.set(category,{category,icon:/^fa-[a-z-]+$/.test(row.icon)?row.icon:'fa-bookmark',items:[]});
    groups.get(category).items.push({name,link,description,image});
   }
   return [name,link]
  });
  if(tools)mutate(o,{'navbar.links.妙妙小工具.submenus':Object.fromEntries(entries)});
  else atomic(bookmarks,yaml.dump([...groups.values()],{lineWidth:-1}),o.rev,backups);
  return directory(o.kind)
 }
 function state(){
  const {raw,c,...info}=config(),list=[];
  for(const draft of [true,false]){
   const dir=draft?drafts:postDir;if(!fs.existsSync(dir))continue;
   for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.md'))){
    const id=file.slice(0,-3);
    try{const {title,date,updated,category,tags,description,cover,top,body}=article(id,draft);list.push({id,title,date,updated,category,tags,description,cover:cover||top,size:body.replace(/\s/g,'').length,draft})}
    catch(e){list.push({id,title:file,category:'需检查',date:'',error:e.message,draft})}
   }
  }
  return {...info,siteTitle:c.info?.title||mainConfig.title,coverTitle:c.home_banner?.title||c.info?.title||mainConfig.title,categories:categoryList(list),list:list.sort((a,b)=>Number(b.draft)-Number(a.draft)||b.date.localeCompare(a.date))}
 }
 function mutate(obj,updates){
  const {raw,c,rev}=config();ok(rev===obj.rev,'主题配置已变化，请刷新核对');
  let s=raw;
  for(const [key,value] of Object.entries(updates)){
   const keys=key.split('.'),dest=keys.slice(0,-1).reduce((o,k)=>o[k],c);
   if(JSON.stringify(dest[keys.at(-1)])===JSON.stringify(value))continue;
   dest[keys.at(-1)]=value;
   let encoded=quote(value);
   if(Array.isArray(value)&&value.length)encoded=value.flatMap(v=>typeof v==='object'?Object.entries(v).map(([k,x],i)=>(i?'  ':'- ')+k+': '+quote(x)):['- '+quote(v)]);
   s=field(s,key,encoded);
  }
  ok(JSON.stringify(load(s))===JSON.stringify(c),'校验未通过，未改动原配置');
  if(s!==raw)commitImages(stagedLinks(s),()=>atomic(cfg,s,rev,backups))
 }
 function home(o){
  const opening=lines(o.opening).map(s=>text(s)),quotes=lines(o.quotes).map(s=>text(s,300));
  ok(opening.length===2&&quotes.length&&quotes.length<=30,'开场应为两行，打字机应为 1–30 句');
  ok(o.light&&o.dark,'请指定两张背景图');
  mutate(o,{'global.preloader.opening_lines':opening,'home_banner.subtitle.text':quotes,'home_banner.image.light':imagePath(o.light),'home_banner.image.dark':imagePath(o.dark)})
 }
 function reorder(o){
  const {songs}=config(),idx=o.order;
  ok(Array.isArray(idx)&&idx.length===songs.length&&new Set(idx).size===idx.length&&idx.every(i=>Number.isInteger(i)&&songs[i]),'排序已变化，请刷新');
  mutate(o,{'plugins.aplayer.audios':idx.map(i=>songs[i])})
 }
 function addSong(o,b){
  const {rev,songs,light}=config();ok(o.rev===rev,'歌单已变化，请刷新');
  const name=text(o.name),artist=text(o.artist);ok(name&&artist,'请填写歌名和歌手');
  ok(!songs.some(s=>s.name===name&&s.artist===artist),'同名同歌手已在歌单，其他版本请标注版本名');
  const ext=mediaType(b);ok(['mp3','wav','flac','ogg','m4a'].includes(ext)&&b.length<=90*1024*1024,'无法识别音频，或文件超过 90 MB。仅支持未加密的 MP3 / WAV / FLAC / OGG / M4A');
  const sum=hash(b),prefix=sum.slice(0,28);
  for(const s of songs)if(s.url.startsWith('/media/music/')&&version(within(base,...s.url.slice(1).split('/')))===sum)throw Error('音频文件已在歌单中');
  const cover=imagePath(o.cover||light);
  const lyrics=o.lyrics||'';ok(!lyrics||(typeof lyrics==='string'&&lyrics.length<=400000&&/\[\d{1,3}:\d\d/.test(lyrics)&&!/[<>\0]/.test(lyrics)),'请选用带时间戳的 UTF-8 LRC 歌词');
  const url='/media/music/'+prefix+'.'+ext,lrc=lyrics?'/media/music/'+prefix+'-'+hash(lyrics).slice(0,8)+'.lrc':'';
  const item={name,artist,url,cover,lrc,theme:'#307a8b'};if(o.instrumental)item.instrumental=true;
  const added=[];
  try{
   for(const [dest,blob] of [[url,b],[lrc,lyrics]])if(dest){
    const f=within(base,...dest.slice(1).split('/'));if(fs.existsSync(f)){ok(version(f)===hash(blob),'素材发生冲突');continue}
    atomic(f,blob,'');added.push([f,hash(blob)])
   }
   const updates={'plugins.aplayer.audios':[...songs,item]};
   if(!songs.length)updates['plugins.aplayer.enable']=true;
   mutate(o,updates);return item
  }catch(e){for(const [f,h] of added)if(version(f)===h)fs.unlinkSync(f);throw e}
 }
 return {root,local,base,assets,backups,mutate,state,directory,saveDirectory,article,addCategory,buildArticle,saveArticle,materialize,image,resolveImage,commitImages,stagedLinks,discardImages,home,reorder,addSong,config}
}
module.exports={openSite,hash,mediaType,ok,within,read,version};

