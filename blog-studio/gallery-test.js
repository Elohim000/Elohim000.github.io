'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {openSite}=require('./content');
const {openGallery}=require('./gallery-store');
const repo=path.resolve(__dirname,'..');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'elo-gallery-test-'));
const base=path.join(fixture,'source'),dir=path.join(base,'_data'),masonry=path.join(dir,'masonry.yml');
const original=fs.readFileSync(path.join(repo,'source','_data','masonry.yml'),'utf8');
fs.mkdirSync(dir,{recursive:true});
fs.symlinkSync(path.join(repo,'node_modules'),path.join(fixture,'node_modules'),'junction');
fs.copyFileSync(path.join(repo,'package.json'),path.join(fixture,'package.json'));
fs.copyFileSync(path.join(repo,'_config.yml'),path.join(fixture,'_config.yml'));
fs.writeFileSync(masonry,original);
const site=openSite(fixture,path.join(fixture,'local'));
const store=openGallery(site);
const before=store.read();
assert.equal(before.rows.length,3);
assert.deepEqual(store.save(before),before);
assert.equal(fs.readFileSync(masonry,'utf8'),original);
assert.throws(()=>store.upload(Buffer.from('no'),'bad.jpg'),/16 MB/);
const gif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZf8AAAAASUVORK5CYII=','base64');
const uploads=[store.upload(gif,'小图.gif'),store.upload(png,'海面.png')];
assert.ok(uploads.every(item=>item.image.startsWith('/img/gallery/')));
const dropped=store.upload(gif,'不保存.gif');
const sourceFile=item=>path.join(base,item.image.slice(1));
for(const item of [...uploads,dropped]){
 assert.equal(fs.existsSync(sourceFile(item)),false,'Selected file must not enter the public source before saving');
 assert.ok(fs.statSync(site.resolveImage(item.image)).isFile(),'Staged preview must be available');
}
assert.deepEqual(store.upload(gif,'小图.gif'),uploads[0],'Selecting the same file again returns the same gallery record');
assert.deepEqual(store.read(),before,'Uploading alone does not mutate the listing');
const next={rev:before.rev,rows:[uploads[0],before.rows[2],uploads[1],{...before.rows[0],title:'测试照片',description:'含 # 符号和引号 " 的说明'}]};
const rename=fs.renameSync;
fs.renameSync=(from,to)=>{if(to===masonry)throw Error('fixture YAML rename failure');return rename(from,to)};
try{assert.throws(()=>store.save(next),/fixture YAML rename failure/)}finally{fs.renameSync=rename}
assert.deepEqual(store.read(),before);
for(const item of [...uploads,dropped])assert.equal(fs.existsSync(sourceFile(item)),false,'Failed save must roll back new real image files');
const after=store.save(next);
for(const item of uploads)assert.ok(fs.existsSync(sourceFile(item)),'Save commits referenced images');
assert.equal(fs.existsSync(sourceFile(dropped)),false,'Removing staged image from list before save must not copy it to the project');
assert.equal(after.rows[1].image,before.rows[2].image);
assert.equal(after.rows[3].description,'含 # 符号和引号 " 的说明');
assert.equal(after.rows.length,4);
const yaml=fs.readFileSync(masonry,'utf8');
assert.match(yaml,/height: 1416/);
assert.ok(yaml.startsWith(original.split(/\r?\n/)[0]));
assert.throws(()=>store.save(before),/其他程序修改/);
assert.throws(()=>store.save({rev:after.rev,rows:[...after.rows,uploads[0]]}),/已经有/);
assert.throws(()=>store.save({rev:after.rev,rows:[{...uploads[0],image:'/img/../blocked.jpg'}]}));
const final=store.save({...after,rows:after.rows.slice(1)});
assert.equal(final.rows.length,3);
assert.ok(fs.existsSync(path.join(base,uploads[0].image.slice(1))),'Removing an entry retains the actual file');
async function http(){
 const {origin,close}=await require('./server').start({site,port:0});
 try{
  const html=await (await fetch(origin)).text(),key=html.match(/name="studio-key" content="([^"]+)"/)?.[1];
  const headers={Origin:origin,'X-Studio-Key':key};
  const baseline=await (await fetch(origin+'/api/gallery-state',{method:'POST',body:'{}',headers})).json();
  const res=await fetch(origin+'/api/gallery-image',{method:'POST',body:gif,headers:{...headers,'X-Image-Info':encodeURIComponent(JSON.stringify({name:'API-预览.gif'}))}});
  assert.equal(res.status,200);
  const row=await res.json();
  assert.ok(!fs.existsSync(sourceFile(row)),'HTTP upload must not write to source');
  const staged=await fetch(origin+encodeURI(row.image));
  assert.equal(staged.status,200);
  assert.deepEqual(Buffer.from(await staged.arrayBuffer()),gif);
  const saved=await fetch(origin+'/api/gallery-save',{method:'POST',headers,body:JSON.stringify({...baseline,rows:[...baseline.rows,row]})});
  assert.equal(saved.status,200);
  const result=await saved.json();
  assert.equal(result.rows.at(-1).image,row.image);
  assert.ok(fs.existsSync(sourceFile(row)));
 }finally{close()}
}
http().then(()=>console.log('Gallery fixture passed: native YAML; staged, authorized HTTP image preview; no public write until saved; rollback on YAML failure; dropped row; deduplication; ordering; preserving removed assets.')).finally(()=>{
 fs.unlinkSync(path.join(fixture,'node_modules'));
 fs.rmSync(fixture,{recursive:true,force:true});
}).catch(error=>{console.error(error);process.exitCode=1});
