'use strict';
const http=require('node:http'),fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const {openSite,within,ok,read}=require('./content'),{previews,review}=require('./preview'),{providers}=require('./providers');
const {renderMarkdown}=require('./markdown');
const ROOT=p.resolve(__dirname,'..'),LOOP='127.0.0.1';
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.ico':'image/x-icon','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.flac':'audio/flac','.m4a':'audio/mp4','.lrc':'text/plain; charset=utf-8','.xml':'text/xml; charset=utf-8','.json':'application/json','.pdf':'application/pdf'};
function respond(res,status,payload,type='text/plain; charset=utf-8'){
 res.writeHead(status,{'Content-Type':type});res.end(payload);
}
function json(res,data,status=200){respond(res,status,JSON.stringify(data),'application/json; charset=utf-8')}
function sendFile(req,res,f){
 if(!fs.existsSync(f)||!fs.statSync(f).isFile())return respond(res,404,'文件不存在');
 const size=fs.statSync(f).size,range=req.headers.range;let start=0,end=size-1;
 res.setHeader('Content-Type',types[p.extname(f).toLowerCase()]||'application/octet-stream');
 res.setHeader('Accept-Ranges','bytes');
 if(range){
  const m=/^bytes=(\d+)-(\d*)$/.exec(range);
  if(!m||+m[1]>=size||(m[2]&&+m[2]<+m[1]))return respond(res,416,'Invalid range');
  start=+m[1];if(m[2])end=Math.min(end,+m[2]);
  res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
 }
 res.setHeader('Content-Length',end-start+1);
 if(req.method==='HEAD'||!size)return res.end();
 fs.createReadStream(f,{start,end}).on('error',()=>res.destroy()).pipe(res);
}
async function body(req,max){
 ok(+req.headers['content-length']<=max,'上传文件或内容过大');
 let n=0,a=[];for await(const b of req){n+=b.length;ok(n<=max,'上传过大');a.push(b)}
 return Buffer.concat(a)
}
function listen(server,port){
 return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,LOOP,()=>resolve('http://'+LOOP+':'+server.address().port))})
}
function local(req,res,origin){
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 return req.headers.host===new URL(origin).host;
}
async function start(opts={}){
 const site=opts.site||openSite(ROOT,p.join(__dirname,'local')),preview=previews(site,opts.dependencies||site.root),source=opts.source||providers();
 const gallery=require('./gallery-store').openGallery(site);
 const musicManager=require('./music-manage-store').openMusicManager(site);
 const settings=require('./site-settings-store').openSiteSettings(site);
 const navManager=require('./nav-manage-store').openNavManager(site);
 const token=crypto.randomBytes(30).toString('base64url');let origin='',po='';
 const web=http.createServer((req,res)=>{
  try{
   if(!local(req,res,po)||!['GET','HEAD'].includes(req.method)||!preview.folder())return respond(res,403,'请在工作台生成预览');
   res.setHeader('Content-Security-Policy','frame-ancestors '+origin+'; base-uri \'self\'; object-src \'none\'');
   const path=decodeURIComponent(new URL(req.url,po).pathname);
   let f=within(preview.folder(),...path.split('/').filter(Boolean));
   if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=within(f,'index.html');
   return sendFile(req,res,f)
  }catch{return respond(res,404,'页面不存在')}
 });
 const server=http.createServer(async(req,res)=>{
  try{
   if(!local(req,res,origin))return respond(res,403,'限本机访问');
   res.setHeader('X-Frame-Options','DENY');
   res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; img-src 'self' blob:; frame-src "+po);
   const path=new URL(req.url,origin).pathname;
   if(req.method==='GET'){
    if(path==='/')return respond(res,200,read(p.join(__dirname,'index.html')).replace('__STUDIO_KEY__',token),'text/html; charset=utf-8');
    if(['/style.css','/app.js','/reader.css','/studio.svg','/studio.ico','/gallery-ui.js','/gallery-ui.css','/site-settings.css','/nav-manage-ui.css','/music-dialog-ui.css','/music-manage-ui.js','/site-settings-ui.js','/nav-manage-ui.js'].includes(path))return sendFile(req,res,p.join(__dirname,path.slice(1)));
    if(path==='/fonts/elo-sea-cover-serif.woff2')return sendFile(req,res,within(site.base,'fonts','elo-sea-cover-serif.woff2'));
    if(path.startsWith('/img/')&&/\.(?:png|jpe?g|webp|gif)$/i.test(path)){
     return sendFile(req,res,site.resolveImage(decodeURIComponent(path)))
    }
    return respond(res,404,'不存在')
   }
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-studio-key']!==token)return respond(res,403,'拒绝外部请求');
   if(path==='/api/image'){
    const info=JSON.parse(decodeURIComponent(req.headers['x-image-info']||'%7B%7D'));
    return json(res,{path:site.image(await body(req,16*1024*1024),info)})
   }
   if(path==='/api/gallery-image'){
     const info=JSON.parse(decodeURIComponent(req.headers['x-image-info']||'%7B%7D'));
     return json(res,gallery.upload(await body(req,16*1024*1024),info.name));
    }
    if(path==='/api/import'||path==='/api/source-import'){
    const b=await body(req,92*1024*1024),n=b.readUInt32BE(0);ok(n>0&&n<2*1024*1024&&n+4<b.length,'音频格式异常');
    const info=JSON.parse(b.toString('utf8',4,n+4)), audio=b.subarray(n+4);
    if(path==='/api/source-import'){
      const {mediaType}=require('./content'),{mp3}=require('./duration');
      ok(audio.length<=32*1024*1024&&mediaType(audio)==='mp3','音源未返回有效 MP3，未修改歌单');
      const {duration}=mp3(audio),expected=info.expected;
      ok(Number.isFinite(duration)&&duration>=45&&duration<=21600,'音频过短或不完整，未修改歌单');
      if(typeof expected==='number'&&expected>=45)ok(Math.abs(expected-duration)<=Math.max(4,expected*.02),'音频时长不符，未修改歌单');
    }
    return json(res,site.addSong(info,audio))
   }
   const data=JSON.parse((await body(req,8*1024*1024)).toString()||'{}');
   switch(path){
    case '/api/discard-images':ok(['workspace','home','gallery','settings','music'].includes(data.scope),'暂存范围无效');site.discardImages(data.scope);return json(res,{});
    case '/api/gallery-state':return json(res,gallery.read());
    case '/api/gallery-save':return json(res,gallery.save(data));
    case '/api/manage-song':musicManager.save(data);return json(res,site.state());
    case '/api/site-settings':return json(res,settings.read());
    case '/api/save-site-settings':return json(res,settings.save(data));
    case '/api/nav-menu':return json(res,navManager.read());
    case '/api/save-nav-menu':return json(res,navManager.save(data));
    case '/api/directory':return json(res,site.directory(data.kind));
    case '/api/save-directory':return json(res,site.saveDirectory(data));
    case '/api/state':return json(res,site.state());
    case '/api/category':return json(res,site.addCategory(data.name));
    case '/api/markdown':return json(res,await renderMarkdown(data));
    case '/api/article':return json(res,site.article(data.id,!!data.draft));
    case '/api/save':return json(res,site.saveArticle(data));
    case '/api/home':site.home(data);return json(res,site.state());
    case '/api/reorder':site.reorder(data);return json(res,site.state());
    case '/api/search':return json(res,await source.search(data));
    case '/api/download':{
     const song=await source.download(data.id);
     const item=site.addSong({rev:data.rev,name:song.name,artist:song.artist},song.b);
     return json(res,{...item,duration:song.duration,bytes:song.b.length})
    }
    case '/api/build':{const result=await preview.build(data.article);return json(res,{...result,url:po+encodeURI(result.href),home:po+'/'})}
    case '/api/check':return json(res,await review(site));
    default:return respond(res,404,'无此操作')
   }
  }catch(e){if(!res.headersSent)json(res,{error:String(e.message).slice(0,1800)},400)}
 });
 po=await listen(web,0);
 try{
  try{origin=await listen(server,opts.port??48317)}
  catch(err){if(err.code!=='EADDRINUSE'||opts.port!==undefined)throw err;origin=await listen(server,0)}
 }catch(err){web.close();throw err}
 function close(){server.close();web.close();server.closeAllConnections();web.closeAllConnections();try{preview.close()}finally{site.discardImages()}}
 return {origin,close}
}
if(require.main===module){
 start().then(async({origin,close})=>{
  if(process.argv.includes('--desktop')){
   console.log('STUDIO_READY '+origin);
   let closing=false;const stop=()=>{if(!closing){closing=true;try{close()}finally{process.exit(0)}}};
   process.stdin.setEncoding('utf8');
   process.stdin.on('data',x=>{if(x.trim()==='exit')stop()});
   process.stdin.once('end',stop);process.stdin.resume();process.once('SIGTERM',stop);return
  }
  if(process.argv.includes('--check')){
   try{
    const html=await (await fetch(origin)).text();
    const key=html.match(/name="studio-key" content="([^"]+)"/)?.[1];
    const r=await fetch(origin+'/api/state',{method:'POST',headers:{Origin:origin,'X-Studio-Key':key},body:'{}'});
    const data=await r.json();ok(r.ok&&Array.isArray(data.list)&&Array.isArray(data.songs),'读取博客失败');
    console.log('本机启动自检通过：'+origin+' · '+data.list.length+' 篇文章和草稿 · '+data.songs.length+' 首音乐');
   }finally{close()}
   return
  }
  console.log('\n  Elohim 的小屋 · 本地工作台\n  '+origin+'\n  保存不会提交 Git。请保留此窗口，按 Ctrl+C 结束。\n');
  if(process.argv.includes('--open'))cp.spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('请在浏览器中打开上方地址。'));
  process.once('SIGINT',()=>{close();process.exit()});process.once('SIGTERM',()=>{close();process.exit()});
 }).catch(e=>{console.error(e.code==='EADDRINUSE'?'工作台端口 48317 已被使用。请检查是否已启动。':e.message);process.exitCode=1})
}
module.exports={start,ROOT};

