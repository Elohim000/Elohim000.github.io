'use strict';
const {ok,mediaType}=require('./content');
const AUDIO='https://api.audius.co/v1/tracks/',LRC='https://lrclib.net/api/search?',MAX=90*1024*1024,MAX_SECONDS=6*60*60;
const terms=x=>String(x||'').trim().slice(0,100);
const trackId=id=>typeof id==='string'&&/^[a-zA-Z0-9]{4,25}$/.test(id);
const allowed=t=>trackId(t?.id)&&t.is_downloadable===true&&t.is_download_gated===false&&!t.download_conditions&&!t.is_delete&&!t.is_unlisted&&Number.isFinite(t.duration)&&t.duration>0&&t.duration<=MAX_SECONDS;
const normalize=s=>terms(s).normalize('NFKC').toLowerCase().replace(/[\s._·-]/g,'').replace(/[陳穩藍樂張華張倫異張愛夢後風聲聽鄧國臺萬葉蘇陽劉霧趙倫]/g,x=>({陳:'陈',穩:'稳',藍:'蓝',樂:'乐',張:'张',華:'华',倫:'伦',異:'异',愛:'爱',夢:'梦',後:'后',風:'风',聲:'声',聽:'听',鄧:'邓',國:'国',臺:'台',萬:'万',葉:'叶',蘇:'苏',陽:'阳',劉:'刘',霧:'雾',趙:'赵'}[x]||x)).replace(/^(easonchan|chanyikshun)$/,'陈奕迅');
function metadata(data,title,artist){
 const keys=new Set();
 const rows=data.filter(x=>x?.trackName&&x?.artistName&&x.duration>=30&&x.id).map(x=>{
  const name=terms(x.trackName),singer=terms(x.artistName),duration=Math.round(x.duration),normalized=normalize(name);
  return {name,artist:singer,duration,album:terms(x.albumName),source:'LRCLIB',href:'https://lrclib.net/tracks/'+encodeURIComponent(x.id),
    rank:(normalized===normalize(title)?50:0)+(artist&&normalize(singer)===normalize(artist)?45:0)+(duration>=120?5:0)-(/伴奏|铃声|片段|伴唱|翻唱|cover|remix|instrumental|live/i.test(name)?10:0)}
 }).sort((a,b)=>b.rank-a.rank);
 return rows.filter(t=>{const key=normalize(t.name)+'/'+normalize(t.artist)+'/'+Math.round(t.duration/4);if(keys.has(key))return false;keys.add(key);return true}).slice(0,15);
}
async function readResponse(res,max){
 ok(res.ok,'音源返回 HTTP '+res.status);
 const expected=Number(res.headers.get('content-length'))||0;ok(expected<=max,'音源文件过大');
 const a=[];let n=0;
 for await(const chunk of res.body){n+=chunk.length;ok(n<=max,'音源响应超出限制');a.push(chunk)}
 ok(!expected||res.headers.has('content-encoding')||n===expected,'下载不完整，请重试');
 return Buffer.concat(a)
}
function providers(request=fetch){
 async function get(url,binary=false){
  const u=new URL(url);
  ok(u.origin==='https://api.audius.co'||u.origin==='https://lrclib.net','只接受指定服务');
  let res;
  try{res=await request(u,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(binary?90000:12500),headers:{'User-Agent':'ElohimBlogStudio/1.0','Accept':binary?'audio/*, application/octet-stream':'application/json'}})}
  catch{throw Error('音源连接超时或当前网络不可达')}
  if(res.status>=300&&res.status<400){
   await res.body?.cancel();ok(binary&&res.headers.get('location'),'查询音源意外跳转，已停止');
   res=await require('./audius-node').contentNode(u,res.headers.get('location'))
  }
  if(binary)ok(res.status===200&&!res.headers.has('content-range'),'音源未返回完整音频');
  const b=await readResponse(res,binary?MAX:5*1024*1024);
  if(binary)return b;
  try{return JSON.parse(b.toString('utf8'))}catch{throw Error('音源未返回有效的曲目信息')}
 }
 async function search({title,artist,provider}){
  title=terms(title);artist=terms(artist);ok(title||artist,'请填写歌名或歌手');
  const query=[title,artist].filter(Boolean).join(' ');
  if(provider==='audius'){
   const result=await get(AUDIO+'search?'+new URLSearchParams({query,limit:50}));
   const hits=(result.data||[]).filter(allowed).map(t=>({name:terms(t.title),artist:terms(t.user?.name||t.user?.handle),source:'Audius',duration:Math.round(t.duration),id:t.id,download:true}));
   return {hits,note:'仅展示作者开放完整下载的结果。支持 MP3 与未压缩 PCM WAV，原文件上限 90 MB。'}
  }
  if(provider==='local')return {hits:[],note:'本地导入无需搜索'};
  const requests=[{q:query}];
  if(artist&&title)requests.push({track_name:title});
  const rr=await Promise.allSettled(requests.map(x=>get(LRC+new URLSearchParams(x))));
  if(rr.every(r=>r.status==='rejected'))throw rr[0].reason;
  let a=rr.filter(x=>x.status==='fulfilled'&&Array.isArray(x.value)).flatMap(x=>x.value);
  if(title&&artist&&a.some(t=>normalize(t.artistName)===normalize(artist)))a=a.filter(t=>normalize(t.artistName)===normalize(artist));
  return {hits:metadata(a,title,artist),note:'用于核对歌手和版本，不含音频。选中后可拖入本地音频。'}
 }
 async function download(id){
  ok(trackId(id),'无效的 Audius 曲目编号');
  const {data:t}=await get(AUDIO+id);
  ok(t?.id===id&&allowed(t),'该曲目未开放无条件原文件下载');
  const b=await get(AUDIO+id+'/download',true),ext=mediaType(b);
  ok(ext&&['mp3','wav','flac','ogg','m4a'].includes(ext)&&b.length>Math.min(t.duration,60)*2000,'音源未返回有效的完整音频');
  ok(ext==='mp3'||ext==='wav','一键下载支持 MP3 和未压缩 PCM WAV。其他格式可使用本地文件导入。');
  const {duration}=require('./duration')[ext](b);
  const tolerance=ext==='wav'?Math.min(3,Math.max(1.25,t.duration*.005)):Math.max(3,t.duration*.015);
  ok(Number.isFinite(duration)&&duration>0&&duration<=MAX_SECONDS&&Math.abs(duration-t.duration)<=tolerance,'音频时长不符，可能是片段，未加入歌单');
  return {b,name:terms(t.title),artist:terms(t.user?.name||t.user?.handle),duration,format:ext};
 }
 return {search,download};
}
module.exports={providers,allowed,metadata};
