'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path');
const {start,ROOT}=require('./server'),{openSite,version,within}=require('./content'),{copySite}=require('./preview');
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1SsAAAAASUVORK5CYII=','base64');
const fingerprints=['_config.yml','_config.redefine.yml','source/_data/masonry.yml','source/_data/bookmarks.yml','source/about/index.md'].map(rel=>p.join(ROOT,rel));
async function main(){
 const original=fingerprints.map(version), parent=fs.realpathSync(__dirname), tmp=fs.mkdtempSync(p.join(parent,'test-elo-manage-'));
 const testRoot=p.join(tmp,'site'),local=p.join(tmp,'local');
 let app;
 try{
  copySite(ROOT,testRoot);
  const site=openSite(testRoot,local);app=await start({site,dependencies:ROOT,port:0});
  const origin=app.origin,html=await (await fetch(origin)).text(),key=html.match(/name="studio-key" content="([^"]+)"/)[1];
  for(const id of ['gallery','settings','tools','articles','home','music','bookmarks'])assert(html.includes('data-page="'+id+'"'),id);
  for(const file of ['gallery-ui.js','gallery-ui.css','music-manage-ui.js','site-settings-ui.js','site-settings.css','nav-manage-ui.js','nav-manage-ui.css']){
   assert(html.includes('/'+file),file);
   const asset=await fetch(origin+'/'+file);assert.equal(asset.status,200,file);assert((await asset.text()).length>50,file);
  }
  for(const name of ['gallery-store.js','nav-manage-store.js','site-settings-store.js','music-manage-store.js']){
   assert.equal((await fetch(origin+'/'+name)).status,404,'Backend file '+name);
  }
  const api=async(name,data={},info,expected=200)=>{
   const headers={Origin:origin,'X-Studio-Key':key};
   if(info)headers['X-Image-Info']=encodeURIComponent(JSON.stringify(info));
   const res=await fetch(origin+'/api/'+name,{method:'POST',headers,body:Buffer.isBuffer(data)?data:JSON.stringify(data)});
   const value=await res.json();assert.equal(res.status,expected, name+' '+JSON.stringify(value));return value;
  };
  assert.equal((await fetch(origin+'/api/gallery-state',{method:'POST',headers:{Origin:origin}})).status,403);
  const relTheme=p.join(testRoot,'_config.redefine.yml'),before=version(relTheme);
  const gal=await api('gallery-state'),settings=await api('site-settings'),nav=await api('nav-menu');
  await api('gallery-save',gal);await api('save-site-settings',settings);await api('save-nav-menu',nav);assert.equal(version(relTheme),before);
  const uploaded=await api('gallery-image',image,{name:'studio-gallery-audit.png'});
  const galNew=await api('gallery-save',{rev:gal.rev,rows:[{...uploaded,title:'Studio QA Gallery',description:'Studio QA Caption'},...gal.rows]});
  assert.equal(galNew.rows[0].title,'Studio QA Gallery');await api('gallery-save',gal,undefined,400);
  assert.equal((await fetch(origin+uploaded.image)).status,200);
  const navRows=structuredClone(nav.rows), tools=navRows.find(r=>r.children.some(x=>x.link==='/campus-map/'));
  tools.children.reverse();tools.children.push({name:'Studio QA Gallery Menu',link:'/gallery/'});
  const navSaved=await api('save-nav-menu',{rev:nav.rev,rows:navRows});
  assert(navSaved.rows.some(x=>x.children.some(y=>y.name==='Studio QA Gallery Menu')));
  const s=await api('site-settings'), avatar=(await api('image',image,{slot:'avatar',filename:'studio-qa-avatar.png'})).path;
  const cfg=await api('save-site-settings',{...s,title:'Studio QA Site',description:'Studio QA description',heading:'Studio QA Sidebar',
   links:[{name:'Studio QA Shortcut',path:'/gallery/',icon:'fa-regular fa-images',hidden:false},...s.links],avatar});
  assert.equal(cfg.title,'Studio QA Site');assert.equal(cfg.heading,'Studio QA Sidebar');assert.equal(cfg.avatar,avatar);
  const state=await api('state'),track=state.songs[0],media=within(site.base,...track.url.slice(1).split('/')),hash=version(media);
  const songs=await api('manage-song',{rev:state.rev,index:0,url:track.url,action:'edit',name:'Studio QA Track',artist:'Studio QA Artist',instrumental:false,lyricsMode:'import',lyrics:'[00:01.50]Studio QA line'});
  assert.equal(songs.songs[0].name,'Studio QA Track');assert.equal(version(media),hash);
  const reordered=await api('reorder',{rev:songs.rev,order:[1,0,...songs.songs.slice(2).map((_,i)=>i+2)]});
  assert.equal(reordered.songs[1].name,'Studio QA Track');
  const other=reordered.songs[0],otherFile=within(site.base,...other.url.slice(1).split('/')),beforeOther=version(otherFile);
  const removed=await api('manage-song',{rev:reordered.rev,index:0,url:other.url,action:'remove'});
  assert.equal(removed.songs.length,state.songs.length-1);assert.equal(version(otherFile),beforeOther);
  const built=await api('build'),get=async url=>{const r=await fetch(new URL(url,built.home));assert.equal(r.status,200,url);return r.text()};
  const [home,gallery,article,map]=await Promise.all([get('/'),get('/gallery/'),get('/2026/05/17/Motion-control-system/'),get('/campus-map/')]);
  assert.match(home,/Studio QA Site/);assert.match(home,/Studio QA Sidebar/);assert.match(home,/Studio QA Shortcut/);assert.match(home,/Studio QA Gallery Menu/);
  assert.match(home,/Studio QA Track/);assert.match(home,/elo-opening-line/);
  assert(gallery.includes('data-masonry-data-url="/masonry/data.json"'));const masonry=JSON.parse(await get('/masonry/data.json'));assert.equal(masonry[0].image,uploaded.image);assert.equal(masonry[0].title,'Studio QA Gallery');assert.equal(masonry[0].description,'Studio QA Caption');assert.match(article,/post-toc/);assert.match(map,/campusScene/);
  const finalGallery=await api('gallery-save',{rev:galNew.rev,rows:galNew.rows.filter(x=>x.image!==uploaded.image)});
  assert(!finalGallery.rows.some(x=>x.image===uploaded.image));assert(fs.existsSync(within(site.base,...uploaded.image.slice(1).split('/'))));
  let empty=removed;
  while(empty.songs.length)empty=await api('manage-song',{rev:empty.rev,index:0,url:empty.songs[0].url,action:'remove'});
  const emptyBuild=await api('build');const emptyHome=await fetch(emptyBuild.home).then(r=>r.text());
  assert(!emptyHome.includes('id="aplayer"'),'Native APlayer must not render with no songs');
  const readd=site.addSong({rev:empty.rev,name:'First after empty',artist:'Studio QA Artist'},fs.readFileSync(media));
  assert(readd.url);assert.equal(site.config().c.plugins.aplayer.enable,true);
  console.log('PASS API + native Hexo output: gallery, tracks, site profile, sidebar, navigation, legacy article and map; files='+built.files+'; zero-track build='+emptyBuild.files);
 }finally{
  app?.close();assert.deepEqual(fingerprints.map(version),original,'Read-only original site');
  const resolved=fs.realpathSync(tmp);
  if(p.dirname(resolved)===parent&&p.basename(resolved).startsWith('test-elo-manage-'))fs.rmSync(resolved,{recursive:true,force:true,maxRetries:4});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
