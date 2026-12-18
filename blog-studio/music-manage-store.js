'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {hash,ok,within,version}=require('./content');

function trackField(value,label){
 ok(typeof value==='string'&&value.length<=150&&!/[\x00-\x1f<>]/.test(value)&&value.trim(),label+'不能为空、超长或含有不支持的字符');
 return value.trim();
}
function newCover(site,value){
 ok(typeof value==='string'&&value.length<=320&&/^\/img\/music-covers\/[^\/\\?#]+\.(?:png|jpe?g|gif|webp)$/i.test(value),'请选择上传的歌曲封面');
 ok(fs.statSync(within(site.base,...value.slice(1).split('/')),{throwIfNoEntry:false})?.isFile(),'找不到刚上传的歌曲封面');
 return value;
}
function lyricsText(value){
 ok(typeof value==='string'&&value.length<=400000&&!/[<>\0\uFFFD]/.test(value)&&/\[\d{1,3}:[0-5]\d(?:[.:]\d{1,3})?\]/.test(value),'请选择带时间轴的 UTF-8 LRC 歌词');
 return value.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
}
function addLyrics(site,value){
 const digest=hash(value),name='studio-lrc-'+digest.slice(0,24)+'.lrc';
 const dest=within(site.base,'media','music',name);
 if(version(dest)){ok(version(dest)===digest,'有重名但内容不同的歌词，未保存');return {url:'/media/music/'+name}}
 const tmp=within(site.base,'media','music','studio-'+randomUUID()+'.tmp');
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 try{
  fs.writeFileSync(tmp,value,{flag:'wx'});
  try{fs.copyFileSync(tmp,dest,fs.constants.COPYFILE_EXCL)}
  catch(err){if(err.code==='EEXIST'&&version(dest)===digest)return {url:'/media/music/'+name};throw err}
  return {url:'/media/music/'+name,dest,digest}
 }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
function openMusicManager(site){
 function save(o){
  const {rev,songs}=site.config();
  ok(o&&o.rev===rev,'歌单或主题配置已变化，请刷新核对');
  ok(Number.isInteger(o.index)&&o.index>=0&&o.index<songs.length&&songs[o.index].url===o.url,'歌曲已变化，请刷新核对');
  if(o.action==='remove'){
   const updates={'plugins.aplayer.audios':songs.filter((_,i)=>i!==o.index)};
   if(songs.length===1)updates['plugins.aplayer.enable']=false;
   site.mutate(o,updates);
   return;
  }
  ok(o.action==='edit','未知的歌单操作');
  const item={...songs[o.index],name:trackField(o.name,'歌名'),artist:trackField(o.artist,'歌手')};
  ok(!songs.some((song,i)=>i!==o.index&&song.name===item.name&&song.artist===item.artist),'同名同歌手已在歌单里；如为不同版本，请在歌名中注明版本');
  ok(typeof o.instrumental==='boolean','纯音乐标记无效');
  if(o.instrumental)item.instrumental=true;else delete item.instrumental;
  if(o.cover!==undefined)item.cover=newCover(site,o.cover);
  const mode=o.lyricsMode;
  ok(['keep','clear','import'].includes(mode),'未知的歌词操作');
  if(mode==='clear')item.lrc='';
  let added;
  try{
   if(mode==='import'){added=addLyrics(site,lyricsText(o.lyrics));item.lrc=added.url}
   site.mutate(o,{'plugins.aplayer.audios':songs.map((song,i)=>i===o.index?item:song)});
  }catch(err){
   // Roll back only the new file created by this request, never existing media.
   if(added?.dest&&version(added.dest)===added.digest&&!site.config().songs.some(song=>song.lrc===added.url))fs.unlinkSync(added.dest);
   throw err;
  }
 }
 return {save};
}
module.exports={openMusicManager};
