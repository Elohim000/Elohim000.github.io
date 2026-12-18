'use strict';
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const {within,hash,ok,version}=require('./content');

function safeImage(site,image){
 ok(typeof image==='string'&&image.length<=400&&image.startsWith('/img/')&&/\.(?:jpe?g|png|gif|webp)$/i.test(image)&&!/[#%]/.test(image),'相册只支持网站内的 JPG、PNG、WebP 和 GIF 图片');
 return within(site.base,...image.slice(1).split('/'));
}
function field(value,max){
 ok(typeof value==='string'&&value.length<=max&&!/[\u0000-\u001f<>]/.test(value),'相册文字过长或含有不支持的字符');
 return value.trim();
}
function openGallery(site){
 const yaml=createRequire(p.join(site.root,'package.json'))('js-yaml');
 const file=()=>within(site.base,'_data','masonry.yml');
 function current(){
  const path=file(),raw=fs.existsSync(path)?fs.readFileSync(path,'utf8'):null;
  const data=raw===null?[]:yaml.load(raw,{schema:yaml.JSON_SCHEMA});
  ok(Array.isArray(data)&&data.every(row=>row&&typeof row==='object'&&!Array.isArray(row)&&typeof row.image==='string'),'相册数据格式不受支持，未修改原文件');
  const ids=new Set();
  const rows=data.map(row=>{
   safeImage(site,row.image);
   ok(!ids.has(row.image),'相册数据含有重复图片，未修改原文件');
   ids.add(row.image);
   return {image:row.image,title:row.title??'',description:row.description??''};
  });
  return {path,raw,data,rows,rev:raw===null?'':hash(raw)};
 }
 function read(){const {rev,rows}=current();return {rev,rows}}
 function save(input){
  const {path,raw,data,rows,rev}=current();
  ok(input&&input.rev===rev,'相册已被其他程序修改，请重新打开相册后再保存');
  ok(Array.isArray(input.rows)&&input.rows.length<=1000,'相册最多支持 1000 张图片');
  const previous=new Map(data.map(row=>[row.image,row]));
  const seen=new Set();
  const next=input.rows.map(row=>{
   ok(row&&typeof row==='object','图片记录格式不正确');
   const image=row.image,existing=previous.get(image);
   safeImage(site,image);
   ok(!seen.has(image),'相册已经有这张图片');
   seen.add(image);
   if(!existing){
    const resolved=site.resolveImage(image);
    ok(resolved&&fs.statSync(resolved,{throwIfNoEntry:false})?.isFile(),'找不到已选的图片，请重新添加');
   }
   return {...existing,image,title:field(row.title,160),description:field(row.description,500)};
  });
  if(JSON.stringify(next.map(({image,title,description})=>({image,title,description})))===JSON.stringify(rows))return {rev,rows};
  const heading=(raw??'').match(/^(?:[ \t]*#[^\r\n]*(?:\r?\n|$)|[ \t]*\r?\n)*/)?.[0]??'';
  const output=(heading&&!heading.endsWith('\n')?heading+'\n':heading)+yaml.dump(next,{schema:yaml.JSON_SCHEMA,lineWidth:-1,noRefs:true,forceQuotes:true,quotingType:'"'});
  const tmp=path+'.studio-'+crypto.randomUUID()+'.tmp';
  site.commitImages(next.filter(row=>!previous.has(row.image)).map(row=>row.image),()=>{
   fs.mkdirSync(p.dirname(path),{recursive:true});
   try{
    fs.writeFileSync(tmp,output,{flag:'wx'});
    ok(version(path)===rev,'相册已被其他程序修改，未覆盖');
    if(raw===null)fs.copyFileSync(tmp,path,fs.constants.COPYFILE_EXCL);
    else fs.renameSync(tmp,path);
   }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
  });
  return read();
 }
 function upload(bytes,filename){
  const safeName=p.win32.parse(typeof filename==='string'?filename.slice(0,240):'').base;
  return {image:site.image(bytes,{slot:'gallery',filename:safeName}),title:p.parse(safeName).name.replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,160),description:''};
 }
 return {read,save,upload};
}
module.exports={openGallery};
