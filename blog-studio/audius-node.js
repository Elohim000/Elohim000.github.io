'use strict';
// Only invoked after a confirmed downloadable, ungated Audius track returns a redirect.
// The UI can pass an opaque track ID only, never a destination address.
const {isIPv4}=require('node:net'),dns=require('node:dns').promises,https=require('node:https');
const {ok}=require('./content');
// Exact HTTPS origins only; no suffix match. Both have been returned by the official
// /download endpoint and are listed as OpenAudio production peers/RPCs:
// https://pkg.go.dev/github.com/OpenAudio/go-openaudio@v1.14.1/pkg/core/config
const ORIGINS=new Set(['https://v.monophonic.digital','https://audius-figment-1-validator-19.figment.io']);
function isGlobal(address){
 if(!isIPv4(address))return false;
 const [a,b,c]=address.split('.').map(Number);
 return !(a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||
  (a===172&&b>=16&&b<=31)||(a===192&&(b===168||(b===0&&(c===0||c===2))||(b===88&&c===99)))||
  (a===198&&(b===18||b===19||(b===51&&c===100)))||(a===203&&b===0&&c===113))
}
function target(from,to){
 const origin=new URL(from),next=new URL(to,origin);
 ok(origin.origin==='https://api.audius.co'&&/^\/v1\/tracks\/[a-zA-Z0-9]{4,25}\/download$/.test(origin.pathname)&&!origin.search&&!origin.hash&&!origin.username&&!origin.password,'拒绝非指定下载入口');
 ok(ORIGINS.has(next.origin)&&next.protocol==='https:'&&!next.username&&!next.password&&!next.hash&&/^\/tracks\/cidstream\/[a-zA-Z0-9_-]{20,120}$/.test(next.pathname),'音源跳转节点尚未核验，未加入歌单');
 return next;
}
const viaProxy=process.execArgv.includes('--use-env-proxy')&&!!(process.env.HTTPS_PROXY||process.env.https_proxy);
async function addresses(host){
 let ips;
 try{ips=(await dns.lookup(host,{family:4,all:true})).map(x=>x.address)}
 catch(e){
  if(!viaProxy||e.code!=='EAI_AGAIN')throw Error('下载节点解析失败，请稍后再试');
  // Explicit remote-DNS proxy mode only. No song or account details are sent for DNS.
  const r=await fetch('https://dns.google/resolve?name='+host+'&type=A',{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000)});
  ok(r.ok,'无法验证下载节点的公网地址');
  const entries=(await r.json()).Answer||[];
  ips=entries.filter(x=>x.type===1&&x.name.replace(/\.$/,'')===host).map(x=>x.data)
 }
 ok(ips.length&&ips.every(isGlobal),'节点未解析到安全的公网地址，已停止');
 return ips
}
async function contentNode(from,to){
 const u=target(from,to),host=u.hostname,ips=await addresses(host);
 const opts={headers:{Accept:'audio/*, application/octet-stream'},signal:AbortSignal.timeout(90000)};
 let r;
 if(viaProxy)r=await fetch(u,{...opts,redirect:'manual',credentials:'omit'});
 else r=await new Promise((resolve,reject)=>{
  const q=https.get(u,{...opts,family:4,autoSelectFamily:false,agent:false,lookup:(name,options,done)=>{
    if(name!==host)return done(Error('下载地址异常'));
    done(null,ips[0],4)
  }},resp=>{
   const headers=new Headers();for(const [k,v] of Object.entries(resp.headers))if(v!=null)headers.set(k,String(v));
   resolve({status:resp.statusCode,ok:resp.statusCode===200,headers,body:resp})
  });
  q.once('error',()=>reject(Error('下载节点连接失败，未保存')))
 });
 if(r.status!==200||r.headers.has('content-range')||!/^(?:audio\/[\w.+-]+|application\/octet-stream)(?:\s*;|$)/i.test(r.headers.get('content-type')||'')){
  if(r.body?.cancel)await r.body.cancel();else r.body?.destroy();
  throw Error('下载节点未直接返回完整音频（HTTP '+r.status+'），未加入歌单')
 }
 return r;
}
module.exports={contentNode,target,isGlobal};