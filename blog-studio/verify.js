'use strict';
const fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {openSite,hash,read,mediaType,version}=require('./content'),{copySite}=require('./preview'),{providers}=require('./providers'),{start,ROOT}=require('./server');
const repo=openSite(ROOT,p.join(__dirname,'local')),fp=()=>[version(p.join(ROOT,'_config.redefine.yml')),version(p.join(ROOT,'_config.yml')),...repo.state().list.filter(x=>!x.draft).map(x=>repo.article(x.id).rev),...repo.config().songs.map(x=>version(p.join(ROOT,'source',x.url)))].join(':');
const before=fp(),log=x=>console.log('PASS',x);
function merge(a,b){const info=Buffer.from(JSON.stringify(a)),size=Buffer.alloc(4);size.writeUInt32BE(info.length);return Buffer.concat([size,info,b])}
const img=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1SsAAAAASUVORK5CYII=','base64');
async function connect(s){
 const origin=s.origin,html=await (await fetch(origin)).text();assert(html.includes('Elohim 的小屋'));
 const key=/name="studio-key" content="([^"]+)"/.exec(html)[1];assert.equal(key.length,40);
 const plain=await (await fetch(origin+'/app.js')).text();assert(plain.includes('async function save('));assert.equal((await fetch(origin+'/style.css')).status,200);
 const ids=[...plain.matchAll(/\$\('([^']+)'\)/g)].map(x=>x[1]);for(const id of ids)assert(html.includes('id="'+id+'"'),id);
 const api=async(name,payload={},fail=false,imageInfo={})=>{
  const r=await fetch(origin+'/api/'+name,{method:'POST',headers:{'X-Studio-Key':key,Origin:origin,'X-Image-Info':encodeURIComponent(JSON.stringify(imageInfo))},body:Buffer.isBuffer(payload)?payload:JSON.stringify(payload)});
  const obj=await r.json();if(fail){assert.equal(r.status,400);return obj.error}if(!r.ok)throw Error(name+' '+obj.error);return obj
 };
 assert.equal((await fetch(origin+'/api/state',{method:'POST',headers:{Origin:origin}})).status,403);
 assert.equal((await fetch(origin+'/api/state',{method:'POST',headers:{Origin:'https://example.com','X-Studio-Key':key}})).status,403);
 assert.equal((await fetch(origin+'/content.js')).status,404);
 assert.equal((await fetch(origin+'/local/backups')).status,404);
 log('workbench HTML + JS + CSS, private origin/token, no project file serving');
 return api;
}
async function main(){
 const live=await start({port:0});
 try{
  const api=await connect(live),state=await api('state'),checks=await api('check');
  assert.equal(state.songs.length,3);assert.equal(state.list.filter(x=>!x.draft).length,6);assert.match(checks.status,/^##/);assert.match(checks.pandoc,/pandoc/i);
  console.log('LIVE READ ONLY',state.songs.map(x=>x.name),state.list.length,checks.pandoc,checks.notes,checks.status.split('\n').length);
 }finally{live.close()}
 const tmp=fs.mkdtempSync(p.join(__dirname,'test-')),siteRoot=p.join(tmp,'site'),work=p.join(tmp,'studio');
 let s;
 try{
  copySite(ROOT,siteRoot);const site=openSite(siteRoot,work);
  const file=read(p.join(siteRoot,'_config.redefine.yml'));
  const data=fs.readFileSync(p.join(ROOT,'source/media/music/wenwen-de-xingfu.mp3'));
  const synthetic=Buffer.from(data);synthetic[synthetic.length-24]^=1;
  const mock=Buffer.from(data);mock[mock.length-26]^=2;
  const provider=providers(async u=>{
   const path=u.pathname;
   if(u.hostname==='lrclib.net')return Response.json([{id:42,trackName:'穩穩的幸福',artistName:'陳奕迅',duration:223},{id:43,trackName:'铃声',artistName:'陈奕迅',duration:10}]);
   const record={title:'测试曲目',user:{name:'样例歌手'},duration:223,id:'abc99',is_downloadable:true,is_download_gated:false};
   if(path.endsWith('/search'))return Response.json({data:[record,{...record,id:'other',is_download_gated:true}]});
   if(path.endsWith('/abc99'))return Response.json({data:record});
   if(path.endsWith('/abc99/download'))return new Response(mock);
   if(path.endsWith('/xyz88'))return Response.json({data:{...record,id:'xyz88',is_download_gated:true}});
   throw Error('unexpected endpoint')
  });
  s=await start({site,source:provider,port:0,dependencies:ROOT});
  const api=await connect(s);let state=await api('state');
  for(const kind of ['tools','bookmarks']){
   const original=await api('directory',{kind});
   const sample={category:'参考',name:'测试链接',description:'测试',link:kind==='tools'?'/gallery/':'https://example.org/'};
   const update={kind,...original,rows:[sample,...original.rows]};
   const added=await api('save-directory',update);
   assert.equal(added.rows[0].name,sample.name);
   await api('save-directory',update,true);
   await api('save-directory',{kind,rev:added.rev,rows:[{...sample,link:'javascript:alert(1)'}]},true);
   const restored=await api('save-directory',{kind,rev:added.rev,rows:original.rows});
   assert.deepEqual(restored.rows,original.rows)
  }
  state=await api('state');
  log('directory editing, ordering, stale writes, unsafe links and restoration');
  const article=await api('article',{id:'Motion-control-system'}),raw=read(p.join(siteRoot,'source/_posts/Motion-control-system.md'));
  assert.equal(article.date,'2026-05-18');
  assert.match(await api('article',{id:'../../_config'},true),/文件名/);
  const draft=await api('save',{...article,title:'运动控制测试',asDraft:true});assert(draft.draft);assert.equal(raw,read(p.join(siteRoot,'source/_posts/Motion-control-system.md')));
  const posted=await api('save',{...draft,title:article.title,asDraft:false});assert.equal(posted.date,article.date);assert(!posted.draft);
  assert(read(p.join(siteRoot,'source/_posts/Motion-control-system.md')).includes('photos:'));
  assert.match(await api('save',{...article,asDraft:false},true),/已更改|已改变/);
  log('draft isolation, promotion, original date + extra YAML preserved, stale write and path traversal rejected');
  const noUpdated=await api('article',{id:'悬而未决的事物'});
  assert.equal(noUpdated.updated,'');
  await api('save',{...noUpdated,updatedMode:'keep',asDraft:false});
  assert(!/^updated:/m.test(read(p.join(siteRoot,'source/_posts/悬而未决的事物.md'))));
  const changed=await api('save',{...posted,date:'2026-05-10 17:38',updated:'2026-05-20 20:17',updatedMode:'manual',asDraft:false});
  assert.equal(changed.permalink,'2026/05/17/Motion-control-system/');assert.equal(changed.date,'2026-05-10 17:38:00');assert.equal(changed.updated,'2026-05-20 20:17:00');
  assert.match(await api('save',{...changed,date:'2026-02-30 12:00',asDraft:false},true),/有效/);
  assert.match(await api('save',{...changed,updatedMode:'manual',updated:'2026-05-01 09:00'},true),/早于/);
  log('legacy missing updated preserved, manual dates, link pinned and invalid dates rejected');
  const imageData={slot:'article',id:'studio-math-test',filename:'公式 图.png'};
  const {path}=await api('image',img,false,imageData);
  assert(path.startsWith('/img/studio-math-test/公式-图-'));assert(!fs.existsSync(p.join(siteRoot,'source',path)));assert.equal(hash(Buffer.from(await (await fetch(s.origin+path)).arrayBuffer())),hash(img));
  assert.equal((await api('image',img,false,imageData)).path,path);
  assert((await api('image',img,false,{id:'大学物理上',filename:'新图.png'})).path.startsWith('/img/physics/'));
  assert((await api('image',img,false,{slot:'wallpaper',filename:'首页.png'})).path.startsWith('/img/wallpapers/'));
  assert((await api('image',img,false,{slot:'music',filename:'封面.png'})).path.startsWith('/img/music-covers/'));
  assert.match(await api('image',img,true,{id:'../escape'}),/文件名/);
  const other=await api('image',Buffer.concat([img,Buffer.from([0])]),false,imageData);
  assert.notEqual(other.path,path);assert(!fs.existsSync(p.join(siteRoot,'source',other.path)));
  log('staged image available for preview, idempotent, no public files before save');
  const post={id:'studio-math-test',category:'随笔',sourceRev:'',rev:'',title:'图文与公式',description:'仅测试',tags:'测试，公式',body:'\n## 标题\n\n$$\na^2+b^2=c^2\n$$\n\n![]('+path+')\n',math:true,cover:path,asDraft:true};
  const fresh=await api('save',post);
  assert(fresh.draft);assert.equal(fresh.description,post.description);assert(!fs.existsSync(p.join(siteRoot,'source',path)));
  await api('discard-images',{scope:'workspace'});
  assert.equal((await fetch(s.origin+other.path)).status,404,'discarded photo must disappear from local preview');
  assert.equal(hash(Buffer.from(await (await fetch(s.origin+path)).arrayBuffer())),hash(img),'saved draft retains its private image');
  const accepted=await api('save',{...fresh,date:'2026-05-01 00:01',asDraft:false});
  assert(fs.existsSync(p.join(siteRoot,'source',path)));assert.equal(accepted.title,post.title);
  log('new Chinese article with automatic timestamps and image transfer');
  let old=state.rev;
  state=await api('home',{rev:old,opening:'第一行\n第二行',quotes:'一句话\n另一个: 测试 # 标记',light:path,dark:state.dark});
  assert.equal(state.opening[0],'第一行');assert.equal(state.quotes[1],'另一个: 测试 # 标记');
  assert.match(await api('reorder',{rev:old,order:[2,1,0]},true),/变化/);
  state=await api('reorder',{rev:state.rev,order:[2,1,0]});
  assert.equal(state.songs[0].name,'デート');assert(state.songs[0].instrumental);
  const updated=read(p.join(siteRoot,'_config.redefine.yml'));assert(updated.includes('# Hide Redefine'));assert.equal(updated.slice(updated.indexOf('  # Hide Redefine')),file.slice(file.indexOf('  # Hide Redefine')));
  log('selective homepage edits + playlist order preserve comments, unrelated config and instrumental field');
  const info={rev:state.rev,name:'本地音乐',artist:'文件测试',lyrics:'[00:01.00] 测试歌词',cover:path};
  assert.equal(mediaType(data),'mp3');assert.match(await api('import',merge(info,data),true),/已在歌单/);
  assert.match(await api('import',merge(info,Buffer.from('bad track')),true),/识别音频/);
  const item=await api('import',merge(info,synthetic));
  assert.equal(hash(fs.readFileSync(p.join(siteRoot,'source',item.url))),hash(synthetic));
  assert.equal(read(p.join(siteRoot,'source',item.lrc)),info.lyrics);
  state=await api('state');assert.equal(state.songs.length,4);log('verified local MP3 copy, cover, LRC, exact duplicate and invalid file rejection');
  const lookup=await api('search',{title:'稳稳的幸福',artist:'陈奕迅'});assert.equal(lookup.hits.length,1);assert.equal(lookup.hits[0].name,'穩穩的幸福');
  const search=await api('search',{title:'sample',provider:'audius'});assert.equal(search.hits.length,1);assert.equal(search.hits[0].id,'abc99');
  assert.match(await api('download',{id:'xyz88',rev:state.rev},true),/无条件/);
  assert.match(await api('download',{id:'../../secrets',rev:state.rev},true),/无效/);
  const got=await api('download',{id:search.hits[0].id,rev:state.rev});assert.equal(got.bytes,mock.length);assert.equal(got.duration,require('./duration').mp3(mock).duration);
  log('MOCK provider only: metadata, gated filter, ID guard, file download + MP3 duration + append');
  const rendered=await api('build',{article:{...accepted,body:accepted.body+'\n正文预览测试\n'}});
  assert.equal(rendered.checks.length,0,JSON.stringify(rendered.checks));assert.equal(rendered.motion,'2026/05/17/Motion-control-system/');assert.equal(rendered.songCount,5);
  assert.equal(new URL(rendered.url).pathname,'/2026/05/01/studio-math-test/');
  const index=await (await fetch(new URL('/search.xml',rendered.home))).text();
  assert(index.includes('正文预览测试'));
  assert(index.includes('<url>/2026/05/17/Motion-control-system/</url>'));
  assert(!index.includes('<url>//'));
  const html=await (await fetch(rendered.url)).text();
  assert(html.includes('busuanzi_value_page_pv')&&html.includes('busuanzi_value_site_uv')&&html.includes('busuanzi_value_site_pv'));
  assert.equal(html.includes('id="waline"'),!!process.env.WALINE_SERVER_URL);
  const themeCss=await (await fetch(new URL('/css/style.css',rendered.home))).text();
  assert.equal(themeCss.includes('.wl-panel'),html.includes('id="waline"'),'Waline form and CSS must be enabled together');
  const bookmarks=await (await fetch(new URL('/bookmarks/',rendered.home))).text();
  assert(bookmarks.includes('妙妙小工具')&&['归档','分类','标签'].every(name=>bookmarks.includes(name)&&!bookmarks.includes('文章'+name))&&!bookmarks.includes('id="waline"'));
  assert(html.includes('正文预览测试'));assert(!read(p.join(siteRoot,'source/_posts/studio-math-test.md')).includes('正文预览测试'));
  assert(html.includes('<span class="math display"><mjx-container class="MathJax" jax="SVG" display="true"><svg'));
  assert(/<g\b[^>]*data-mml-node="msup"/.test(html));assert(!/<g\b[^>]*data-mml-node="merror"/.test(html));assert(html.includes(path)||html.includes(encodeURI(path)));
  const home=await (await fetch(rendered.home)).text();assert(home.includes('第一行'));assert(home.includes('本地音乐'));assert(home.includes('测试曲目'));assert(home.includes('xiaoyu.mp3'));
  const audioCheck=await fetch(new URL(item.url,rendered.home),{headers:{Range:'bytes=0-1023'}});assert.equal(audioCheck.status,206);assert.equal((await audioCheck.arrayBuffer()).byteLength,1024);
  assert.equal((await fetch(new URL('/admin/',rendered.home))).status,404);assert.equal((await fetch(new URL('/blog-studio/',rendered.home))).status,404);assert.equal((await fetch(new URL(path,rendered.home))).status,200);
  assert.equal((await fetch(new URL('/_config.yml',rendered.home))).status,404);
  assert.equal((await fetch(new URL('/campus-map/',rendered.home))).status,200);
  assert.equal((await fetch(new URL('/js/build/libs/APlayer.min.js',rendered.home))).status,200);
  log('real isolated Hexo + Redefine + Pandoc with formula, image, homepage, APlayer, ranged MP3, campus map, no admin or config leaks');
  console.log(JSON.stringify(rendered));
 }finally{
  if(s)s.close();
  const real=fs.realpathSync(tmp);assert.equal(p.dirname(real),fs.realpathSync(__dirname));assert.match(p.basename(real),/^test-[\da-z]{6}$/i);
  fs.rmSync(real,{recursive:true,force:true,maxRetries:3});
  assert.equal(before,fp());log('original article, theme, config and audio hashes unchanged')
 }
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});

