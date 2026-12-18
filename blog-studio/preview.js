'use strict';
const fs=require('node:fs'),p=require('node:path'),cp=require('node:child_process'),{promisify}=require('node:util');
const {ok,within,read}=require('./content');
const run=promisify(cp.execFile);
function copySite(root,to){
 for(const f of ['_config.yml','_config.redefine.yml','package.json','source','scripts','site-layout','campus-map/assets','campus-map/src']){
  const src=p.join(root,f);
  if(!fs.existsSync(src))continue;
  fs.cpSync(src,p.join(to,f),{recursive:true,preserveTimestamps:true,filter:x=>!fs.lstatSync(x).isSymbolicLink()&&!x.endsWith('.tmp')});
 }
}
function discard(folder,dir){
 if(!dir||!fs.existsSync(dir))return;
 ok(p.dirname(dir)===folder&&/^render-[a-z0-9]{6}$/i.test(p.basename(dir))&&!fs.lstatSync(dir).isSymbolicLink()&&p.dirname(fs.realpathSync(dir))===fs.realpathSync(folder),'预览目录不匹配');
 fs.rmSync(dir,{recursive:true,force:true,maxRetries:2});
}
async function generate(){
 const root=process.argv[3],mods=p.join(root,'node_modules');
 const original=cp.spawnSync;cp.spawnSync=(file,args,opt)=>original(file,args,{...opt,windowsHide:true});
 const Hexo=require(p.join(mods,'hexo'));
 const hexo=new Hexo(process.cwd(),{silent:true});
 await hexo.init();
 if(hexo.config.theme!=='redefine'||!hexo.render.isRenderable('post.md'))throw Error('缺少 Redefine 或 Pandoc 渲染器');
 await hexo.call('generate',{});
 const data=hexo.locals.get('posts').toArray().map(x=>[x.source,x.path.replace(/^\/+/, '')]);
 fs.writeFileSync('routes.json',JSON.stringify(data));
 await hexo.exit();
 process.exit(0);
}
if(require.main===module&&process.argv[2]==='--generate')generate().catch(e=>{console.error(e.stack);process.exitCode=1});
function previews(site,dependencies=site.root){
 const dir=within(site.local,'preview');let active='',busy=false;
 async function build(post){
  ok(!busy,'预览构建中，请稍后');busy=true;let tmp;
  try{
   fs.mkdirSync(dir,{recursive:true});tmp=fs.mkdtempSync(p.join(dir,'render-'));
   copySite(site.root,tmp);
   fs.cpSync(p.join(dependencies,'node_modules','hexo-theme-redefine'),p.join(tmp,'themes','redefine'),{recursive:true,filter:x=>p.basename(x)!=='node_modules'&&!fs.lstatSync(x).isSymbolicLink()});
   let id='';
   if(post){const x=site.buildArticle(post);id=x.id;site.materialize(x.s,p.join(tmp,'source'));fs.writeFileSync(within(tmp,'source','_posts',id+'.md'),x.s)}
   try{
    const log=await run(process.execPath,[__filename,'--generate',dependencies],{cwd:tmp,timeout:120000,windowsHide:true,maxBuffer:4000000,env:{...process.env,NODE_PATH:p.join(dependencies,'node_modules'),TZ:'Asia/Shanghai'}});
    if(/Plugin load failed|ERROR|FATAL/.test(log.stderr))throw Error(log.stderr.slice(-1300));
   }catch(e){throw Error('Hexo 构建出错：'+(e.stderr||e.message||'').slice(-1400))}
   const routes=JSON.parse(read(p.join(tmp,'routes.json'))),web=p.join(tmp,'public');
   ok(fs.existsSync(p.join(web,'index.html'))&&routes.length,'未生成首页或文章');
   const front=read(p.join(web,'index.html'));
   for(const match of front.matchAll(/(?:href|src)="(\/(?!\/)[^"?#]*?\.(?:css|js))"/g)){
    ok(fs.existsSync(within(web,...match[1].slice(1).split('/'))),'预览缺少站点资源：'+match[1]);
   }
   const pathFor=id=>routes.find(([src])=>src.replaceAll('\\','/')==='_posts/'+id+'.md')?.[1]||'';
   const href=id?pathFor(id):'';
   ok(!id||href,'该文章没有生成可预览页面，请检查日期和地址');
   const checks=[],motion=pathFor('Motion-control-system');
   if(motion&&motion.replace(/index\.html$/,'')!=='2026/05/17/Motion-control-system/')checks.push('《运动控制系统》生成路径 /'+motion+'，与旧站 05/17 链接不同，发布前需检查');
   const songs=site.config().songs;
   for(const s of songs)for(const url of [s.url,s.cover,s.lrc])if(url?.startsWith('/')&&!fs.existsSync(within(web,...url.slice(1).split('/'))))checks.push('缺少播放器文件：'+url);
   for(const [src,route] of routes){
    const file=p.join(web,decodeURI(route),route.endsWith('/')?'index.html':'');
    if(!file.startsWith(web+p.sep)||!fs.existsSync(file)){checks.push('未生成：'+src);continue}
    const rendered=read(file);
    if(/<g\b[^>]*data-mml-node="merror"/.test(rendered))checks.push(src+' 公式解析异常，请检查正文');
    for(const m of rendered.matchAll(/<img\b[^>]*?\bsrc=["'](\/(?:img|media|files)\/[^"'?#]+)["']/gi)){
     try{const img=within(web,...decodeURIComponent(m[1]).slice(1).split('/'));if(!fs.existsSync(img))checks.push(src+' 缺图片：'+m[1])}catch{checks.push(src+' 图片路径需核验')}
    }
   }
   const old=active;active=tmp;tmp='';if(old)discard(dir,old);
   return {href:'/'+href,articleCount:routes.length,songCount:songs.length,checks:[...new Set(checks)].slice(0,20),motion,files:fs.readdirSync(web,{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).length};
  }finally{busy=false;if(tmp)discard(dir,tmp)}
 }
 return {build,folder:()=>active?p.join(active,'public'):'',close:()=>discard(dir,active)}
}
async function review(site){
 const git=async(...args)=>{
  try{return (await run('git',['--no-optional-locks','-c','core.quotepath=false',...args],{cwd:site.root,encoding:'utf8',windowsHide:true,maxBuffer:3000000,timeout:15000})).stdout.trimEnd()}
  catch(e){return e.stdout?.trimEnd()||e.stderr?.slice(-500)||e.message}
 };
 const extra=['--no-ext-diff','--no-textconv'];
 const [status,stat,diff,format,pandoc]=await Promise.all([git('status','--short','--branch'),git('diff',...extra,'HEAD','--stat'),git('diff',...extra,'HEAD','--','source/_posts','_config.redefine.yml'),git('diff',...extra,'HEAD','--check','--','source/_posts','_config.redefine.yml'),run('pandoc',['--version'],{cwd:site.root,windowsHide:true}).then(x=>x.stdout.split(/\r?\n/)[0]).catch(()=> '未找到 Pandoc')]);
 const {list,songs}=site.state(),notes=[];
 for(const x of list.filter(x=>!x.draft)){
  if(x.error){notes.push(x.error);continue}
  const a=site.article(x.id);
  if(!a.date)notes.push(x.id+' 缺少创建日期');
  const body=a.body.replace(/^\x60{3}[\s\S]*?^\x60{3}/gm,'');
  if((body.match(/(?<!\\)\$\$/g)||[]).length%2)notes.push(x.id+' 块公式的 $$ 数量为奇数');
  if(!a.math&&body.includes('$$'))notes.push(x.id+' 包含块公式但未开启 MathJax');
  for(const url of [a.top,a.cover])if(url?.startsWith('/')&&!fs.existsSync(within(site.base,...url.slice(1).split('/'))))notes.push(x.id+' 缺图片：'+url)
 }
 for(const x of songs)for(const u of [x.url,x.cover,x.lrc])if(u&&u.startsWith('/')&&!fs.existsSync(within(site.base,...u.slice(1).split('/'))))notes.push(x.name+' 缺少文件：'+u);
 return {status,stat,diff:diff.slice(0,60000)+(diff.length>60000?'\n… 仅显示前 60,000 字符':''),format,notes,pandoc};
}
module.exports={previews,review,copySite};

