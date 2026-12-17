'use strict';
// Local, deterministic, no network, no files written. Run: node verify-music.js
const assert=require('node:assert/strict'),{mp3,wav}=require('./duration'),{providers,allowed}=require('./providers'),{target,isGlobal}=require('./audius-node');
const format=Buffer.alloc(16);format.writeUInt16LE(1);format.writeUInt16LE(2,2);format.writeUInt32LE(48000,4);format.writeUInt32LE(192000,8);format.writeUInt16LE(4,12);format.writeUInt16LE(16,14);
function block(name,data){const header=Buffer.alloc(8);header.write(name);header.writeUInt32LE(data.length,4);return Buffer.concat([header,data,Buffer.alloc(data.length&1)])}
function riff(chunks){
 const content=Buffer.concat([Buffer.from('WAVE'),...chunks]),hd=Buffer.alloc(8);
 hd.write('RIFF');hd.writeUInt32LE(content.length,4);return Buffer.concat([hd,content])
}
const fmt=block('fmt ',format),info=block('LIST',Buffer.alloc(9)),tail=block('C2PA',Buffer.alloc(33)),samples=block('data',Buffer.alloc(192000*3));
const pcm=riff([fmt,info,samples,tail]),summary=wav(pcm);
assert.equal(summary.duration,3);assert.equal(summary.bytes,576000);assert.equal(summary.frames,144000);
assert.equal(summary.channels,2);assert.equal(summary.bits,16);assert.equal(summary.sampleRate,48000);
for(const bad of [pcm.subarray(0,pcm.length-1),riff([fmt,info]),riff([fmt,fmt,samples]),riff([fmt,samples,samples]),riff([samples,fmt]),riff([fmt,block('data',Buffer.alloc(5))]),riff([fmt,samples,tail.subarray(0,tail.length-1)]),riff([fmt,samples,Buffer.from([1,2])])])assert.throws(()=>wav(bad),/WAV/);
for(const [i,v] of [[20,3],[22,0],[24,1],[28,1000],[32,1],[34,7],[40,4294967295]]){
 const b=Buffer.from(pcm);if(i===24||i===28||i===40)b.writeUInt32LE(v,i);else b.writeUInt16LE(v,i);assert.throws(()=>wav(b),/WAV/);
}
const base={id:'4kWmYRZ',title:'模拟样本',duration:3,is_downloadable:true,is_download_gated:false,download_conditions:null,user:{name:'测试'}};
function source(t,content,options={},effects={}){
 return providers(async url=>{
  if(url.pathname.endsWith('/download')){effects.downloaded=true;return new Response(content,options)}
  return Response.json({data:t});
 });
}
const nodePath='/tracks/cidstream/'+'a'.repeat(46),start='https://api.audius.co/v1/tracks/4kWmYRZ/download';
for(const host of ['v.monophonic.digital','audius-figment-1-validator-19.figment.io'])assert.equal(target(start,'https://'+host+nodePath).hostname,host);
for(const bad of ['https://example.invalid'+nodePath,'http://v.monophonic.digital'+nodePath,'https://v.monophonic.digital.invalid'+nodePath,'https://v.monophonic.digital:8080'+nodePath,'https://v.monophonic.digital/other','http://127.0.0.1/test'])assert.throws(()=>target(start,bad));
for(const ip of ['127.0.0.1','10.0.0.1','192.168.2.10','169.254.169.254','198.18.5.9','::1','0.0.0.0'])assert(!isGlobal(ip));
(async()=>{
 let refused=0;
 for(const partial of [{is_downloadable:false},{is_downloadable:null},{is_download_gated:true},{is_download_gated:null},{download_conditions:{price:1}},{is_delete:true},{is_unlisted:true},{duration:0},{duration:21601}]){
  const t={...base,...partial},effects={};assert(!allowed(t));await assert.rejects(()=>source(t,pcm,{},effects).download(base.id),/无条件/);assert(!effects.downloaded);refused++;
 }
 await assert.rejects(()=>source({...base,id:'nomatch'},pcm).download(base.id),/无条件/);
 assert.equal((await source(base,pcm).download(base.id)).format,'wav');
 await assert.rejects(()=>source({...base,duration:15},pcm).download(base.id),/时长不符/);
 await assert.rejects(()=>source(base,pcm.subarray(0,pcm.length-1)).download(base.id),/WAV/);
 await assert.rejects(()=>source(base,pcm,{status:206}).download(base.id),/完整音频/);
 await assert.rejects(()=>source(base,pcm,{headers:{'Content-Range':'bytes 0-123/999'}}).download(base.id),/完整音频/);
 await assert.rejects(()=>source(base,pcm,{headers:{'Content-Length':String(92*1024*1024)}}).download(base.id),/文件过大/);
 await assert.rejects(()=>source(base,pcm,{headers:{'Content-Length':String(pcm.length+1)}}).download(base.id),/下载不完整/);
 const frame=Buffer.alloc(417);frame.set([255,251,144,0]);const mp=Buffer.concat(Array(240).fill(frame));
 const measured=mp3(mp);assert.equal(measured.frames,240);
 const m=await source({...base,duration:Math.round(measured.duration)},mp).download(base.id);assert.equal(m.format,'mp3');assert.equal(m.duration,measured.duration);
 console.log('PASS local: WAV metadata/pad/boundaries, 15 invalid RIFF cases, status/size/length, official destinations, '+refused+' gated/null/invalid records, wrong ID, WAV duration, MP3 frames ('+measured.frames+')');
})().catch(e=>{console.error(e);process.exitCode=1});
