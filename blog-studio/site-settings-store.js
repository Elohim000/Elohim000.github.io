'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), {createRequire}=require('node:module');
const {ok,within,version,mediaType,hash}=require('./content');
const destinations={'/':'首页','/archives/':'归档','/categories/':'分类','/tags/':'标签','/gallery/':'相册','/bookmarks/':'书签','/campus-map/':'交大活点地图','/about/':'关于我'};
const icons={'fa-solid fa-house':'首页','fa-solid fa-box-archive':'归档','fa-solid fa-folder-open':'分类','fa-solid fa-tags':'标签','fa-regular fa-images':'相册','fa-solid fa-bookmark':'书签','fa-solid fa-map-location-dot':'地图','fa-solid fa-user':'用户','fa-solid fa-link':'链接','':'无图标'};
const plain=(x,n,name,empty=false)=>{ok(typeof x==='string'&&x.length<=n&&!/[\u0000-\u001f<>]/.test(x)&&(empty||x.trim()),name+'格式不正确');return x.trim()};
const quote=x=>JSON.stringify(x);
const nl=s=>s.includes('\r\n')?'\r\n':'\n';
const own=(o,k)=>Object.hasOwn(o,k);
const escape=s=>s.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&');
function range(rows,keys){
 let start=0,end=rows.length,index=-1,indent=0;
 for(const key of keys){
  index=-1;
  const re=new RegExp('^'+' '.repeat(indent)+escape(key)+':(?:\\s|$)');
  for(let i=start;i<end;i++)if(re.test(rows[i])){index=i;break}
  if(index<0)return {start,end,index,indent};
  start=index+1;
  for(let i=start;i<end;i++)if(rows[i].trim()&&!/^\s*#/.test(rows[i])&&rows[i].search(/\S/)<=indent){end=i;break}
  indent+=2;
 }
 return {start,end,index,indent:indent-2};
}
function setYaml(src,keys,value,block=false){
 const newline=nl(src),rows=src.split(/\r?\n/),{index,end,indent}=range(rows,keys);
 const row=' '.repeat(indent)+keys.at(-1)+':'+(value?(value.startsWith(newline)?value:' '+value):'');
 if(index<0){
  if(keys.length>1)ok(range(rows,keys.slice(0,-1)).index>=0,'配置结构已改变：'+keys.join('.'));
  let pos=end;while(pos>0&&!rows[pos-1].trim())pos--;
  rows.splice(pos,0,row);return rows.join(newline);
 }
 if(block){
  let finish=end;while(finish>index+1&&(!rows[finish-1].trim()||rows[finish-1].search(/\S/)<=indent))finish--;
  rows.splice(index,finish-index,row);
 }else{
  ok(!/: *(?:[|>][+-]?) *(?:#.*)?$/.test(rows[index]),'请不要在此处覆盖多行配置：'+keys.join('.'));
  rows[index]=row;
 }
 return rows.join(newline);
}
function parseAbout(src){
 const first=/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(src);
 ok(first,'关于页面缺少文章设置，未修改');
 const rows=src.slice(first[0].length).split(/\r?\n/);
 return {head:first[0],rows,fields:rows.flatMap((line,id)=>{
  if(!line.trim()||/^\s*-\s+\*\*(?:GitHub|Email)\*\*:/.test(line)||/^\s*(?:<|<!--|{%|~~~)/.test(line))return [];
  const prefix=/^\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+)?/.exec(line)[0];
  const base={id,kind:/^\s*#+/.test(prefix)?'heading':/^\s*(?:[-*+]|\d+\.)/.test(prefix)?'list':'text',prefix,value:line.slice(prefix.length)};
  return [base];
 })};
}
function shortcutPath(s){
 s=plain(s,480,'快捷入口地址');
 if(s.startsWith('/')&&!/^\/[\/\\]/.test(s)&&!/[\\\s<>"']/u.test(s))return s;
 try{const u=new URL(s);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href}catch{}
 throw Error('地址须使用站内路径或 https:// 链接');
}
function openSiteSettings(site){
 const root=fs.realpathSync(site.root), backups=site.backups||within(root,'blog-studio','local','backups');
 const yaml=createRequire(path.join(root,'package.json'))('js-yaml');
 const load=s=>yaml.load(s,{schema:yaml.JSON_SCHEMA});
 const files={main:()=>within(root,'_config.yml'),theme:()=>within(root,'_config.redefine.yml'),about:()=>within(root,'source','about','index.md')};
 function data(){
  const raw=Object.fromEntries(Object.entries(files).map(([key,resolve])=>[key,fs.readFileSync(resolve(),'utf8')]));
  const rev=hash(JSON.stringify(raw)), main=load(raw.main), theme=load(raw.theme), about=parseAbout(raw.about);
  const native=theme.home?.sidebar;
  const socials=theme.home_banner?.social_links?.links||[];
  const avatarPath=theme.defaults?.avatar||'';
  const avatar=/^\/img\/[^?#\\]+\.(?:jpeg|jpg|png|webp|gif)$/i.test(avatarPath)&&!avatarPath.split('/').some(s=>s==='.'||s==='..')?avatarPath:'';
  const cardLinks=Object.entries(native?.links||{}).map(([name,item])=>({name,path:item?.path==='none'?(item.studio_path||'/'):item?.path||'/',icon:item?.icon||'',hidden:item?.path==='none'}));
  const github=socials.find(s=>s.icon==='github')?.url||'';
  const email=(socials.find(s=>s.name==='email'||/^mailto:/i.test(s.url))?.url||'').replace(/^mailto:/i,'');
  const view={rev,title:theme.info?.title||main.title||'',description:theme.info?.subtitle||main.description||'',github,email,avatar,heading:native?.title||'',links:cardLinks,about:about.fields.map(({id,kind,value})=>({id,kind,value})),destinations,icons};
  return {view,raw,main,theme,about};
 }
 const read=()=>data().view;
 function save(body){
  const d=data(), old=d.view, out={...d.raw};
  ok(body&&body.rev===old.rev,'配置已变化，请重新进入站点设置核对，未保存');
  const set=(file,keys,val,block=false)=>{out[file]=setYaml(out[file],keys,val,block)};
  const title=plain(body.title,100,'站点名称'), description=plain(body.description,180,'站点简介',true);
  const heading=plain(body.heading,100,'卡片标题',true);
  if(title!==old.title){
   set('main',['title'],quote(title));set('theme',['info','title'],quote(title));
   if(d.theme.home_banner?.title===old.title)set('theme',['home_banner','title'],quote(title));
   if(d.theme.global?.preloader?.custom_message===old.title)set('theme',['global','preloader','custom_message'],quote(title));
  }
  if(description!==old.description){
   set('main',['description'],quote(description));
   set('theme',['info','subtitle'],quote(description));
   set('theme',['global','open_graph','description'],quote(description));
  }
  if(heading!==old.heading)set('theme',['home','sidebar','title'],quote(heading));
  ok(Array.isArray(body.links)&&body.links.length<=30,'最多可设置 30 个快捷入口');
  const names=new Set(), links=Object.create(null);
  for(const link of body.links){
   const name=plain(link.name,48,'入口名称'),icon=plain(link.icon,120,'图标',true);
   ok(!names.has(name)&&!['__proto__','prototype','constructor'].includes(name)&&!/^\d+$/.test(name),'入口名称不能重复，也不能只填写数字');
   names.add(name);
   ok(own(icons,icon)||old.links.some(l=>l.icon===icon)&&/^[A-Za-z0-9 _-]+$/.test(icon),'图标不受支持');
   const uri=shortcutPath(link.path);
   links[name]=link.hidden?{path:'none',icon,studio_path:uri}:{path:uri,icon};
  }
  if(JSON.stringify(body.links)!==JSON.stringify(old.links)){
   const newline=nl(out.theme);
   const generated=Object.keys(links).length ? newline+yaml.dump(links,{lineWidth:-1,noRefs:true}).trimEnd().split('\n').map(s=>'      '+s).join(newline) : '{}';
   set('theme',['home','sidebar','links'],generated,true);
  }
  const github=plain(body.github,240,'GitHub 链接',true), email=plain(body.email,180,'邮箱',true);
  if(github!==old.github)ok(!github||/^https:\/\/github\.com\/[a-z0-9-]+\/?$/i.test(github),'请填 GitHub 个人主页，如 https://github.com/Elohim000');
  if(email!==old.email)ok(!email||/^[A-Z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email),'请填写正确的邮箱地址');
  const {head,rows,fields}=d.about, byId=new Map(fields.map(field=>[field.id,field]));
  ok(Array.isArray(body.about)&&body.about.length===fields.length,'关于内容的结构已改变');
  const updated=new Set();
  for(const {id,value} of body.about){
   const field=byId.get(id);
   ok(field&&!updated.has(id)&&typeof value==='string'&&value.length<=6000&&!/[\r\n\u0000]/.test(value),'关于内容格式不正确');
   updated.add(id);
   if(value!==field.value)rows[id]=field.prefix+value.trim();
  }
  if(github!==old.github || email!==old.email){
   const setSocial=(kind,url)=>{
    const parts=out.theme.split(/\r?\n/), {start,end,index}=range(parts,['home_banner','social_links','links']);
    ok(index>=0,'社交入口配置已改变');
    for(let i=start;i<end;i++){
     if(kind==='github'?!/^      - icon: github/.test(parts[i]):!/^      - name: email/.test(parts[i]))continue;
     for(let j=i+1;j<end&&!/^      - /.test(parts[j]);j++){
      if(/^        url:/.test(parts[j])){parts[j]='        url: '+quote(url);out.theme=parts.join(nl(out.theme));return}
     }
    }
    throw Error('无法定位首页联系方式配置，未保存');
   };
   const setContact=(kind,value)=>{
    const index=rows.findIndex(row=>new RegExp('^\\s*-\\s+\\*\\*'+kind+'\\*\\*:','i').test(row));
    ok(index>=0,'无法定位关于页的联系方式，未保存');
    rows[index]='- **'+kind+'**: '+(value?(kind==='GitHub'?'['+value.replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'')+']('+value+')':'\x60'+value+'\x60'):'未设置');
   };
   if(github!==old.github){setSocial('github',github);setContact('GitHub',github)}
   if(email!==old.email){setSocial('email',email?'mailto:'+email:'');setContact('Email',email)}
  }
  out.about=head+rows.join(nl(d.raw.about));
  if(body.avatar && body.avatar!==old.avatar){
   ok(typeof body.avatar==='string'&&/^\/img\/site\/[^/\\?#]+-[a-f0-9]{16}\.(?:jpg|png|gif|webp)$/.test(body.avatar),'头像路径不正确');
   const name=body.avatar.split('/').at(-1), file=within(root,'source','img','site',name), pixels=fs.readFileSync(file);
   ok(pixels.length<=4*1024*1024&&mediaType(pixels)===path.extname(name).slice(1),'头像文件无效');
   set('theme',['defaults','avatar'],quote(body.avatar));
  }
  load(out.theme);load(out.main);
  const changes=Object.keys(d.raw).filter(key=>out[key]!==d.raw[key]).map(key=>({file:files[key](),before:d.raw[key],after:out[key]}));
  function atomic(entry){
   const {file,before,after}=entry, initial=before===null?'':hash(before), temp=file+'.studio-'+crypto.randomUUID()+'.tmp';
   ok(version(file)===initial,'文件已被修改，请重新检查，未保存');
   fs.mkdirSync(path.dirname(file),{recursive:true});
   try{
    fs.writeFileSync(temp,after,{flag:'wx'});
    ok(version(file)===initial,'文件已被修改，请重新检查，未保存');
    if(before===null)fs.linkSync(temp,file);else fs.renameSync(temp,file);
   }finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
  }
  const done=[];
  try{
   for(const item of changes){
    ok(version(item.file)===hash(item.before),'文件已被修改，请重新检查，未保存');
    fs.mkdirSync(backups,{recursive:true});
    const target=within(backups,hash(item.before).slice(0,24)+'-site-'+path.basename(item.file));
    try{fs.copyFileSync(item.file,target,fs.constants.COPYFILE_EXCL)}catch(e){if(e.code!=='EEXIST')throw e}
   }

   for(const item of changes){atomic(item);done.push(item)}
  }catch(error){
   for(const item of done.reverse()){
    if(version(item.file)!==hash(item.after))continue;
    if(item.before===null)fs.unlinkSync(item.file);else atomic({file:item.file,before:item.after,after:item.before});
   }
   throw error;
  }
  return read();
 }
 return {read,save};
}
module.exports={openSiteSettings};
