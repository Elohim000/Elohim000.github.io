'use strict';
const allowed=new Set(['kw-er.kuwo.cn','kw-bj.kuwo.cn']);
async function main(){
  let url=new URL(await new Promise(resolve=>{let s='';process.stdin.setEncoding('utf8');process.stdin.on('data',c=>{s+=c;if(s.length>4096)process.exit(2)});process.stdin.on('end',()=>resolve(s.trim()))}));
  const original=url; const site='www.jbsou.cn';
  if(url.hostname!==site||url.pathname!=='/api.php'||url.searchParams.get('get')!=='url'||url.searchParams.get('type')!=='kw')throw new Error('未收到公开 MP3 下载链接');
  const deadline=AbortSignal.timeout(45000); let badType=''; for(let attempt=0;attempt<2;attempt++){url=original;
  for(let i=0;i<3;i++){
    if(url.protocol!=='https:'||url.port||url.username||url.password||(i>0&&!allowed.has(url.hostname)))throw new Error('下载跳转域名不在列表');
    const response=await fetch(url,{redirect:'manual',signal:deadline,cache:'no-store'});
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get('location');await response.body?.cancel();
      if(!location)throw new Error('音源没有提供跳转地址');
      url=new URL(location,url);continue;
    }
    if(response.status!==200||response.headers.has('content-range'))throw new Error('音源下载返回 HTTP '+response.status);
    const type=response.headers.get('content-type')||'';
    const size=Number(response.headers.get('content-length')||0),limit=32*1024*1024;
    if(!/^(?:audio\/(?:mp3|mpeg)|application\/octet-stream)(?:;|$)/i.test(type)||!Number.isSafeInteger(size)||size<0||size>limit||!response.body){
      await response.body?.cancel();
      badType='音源没有返回可导入的 MP3（'+(type.split(';')[0]||'未知格式')+'），未改歌单。';
      if(!/^audio\/x-aac(?:;|$)/i.test(type)||size>150000||attempt===1)throw new Error(badType);
      await new Promise(r=>setTimeout(r,1200));break;
    }
    let length=0;const parts=[];
    for await(const part of response.body){length+=part.length;if(length>limit)throw new Error('音频超过 32 MB');parts.push(part)}
    if((size&&length!==size)||length<150000)throw new Error('音源未返回完整 MP3');
    process.stdout.write(Buffer.concat(parts,length));return;
  }
  if(!badType)throw new Error('音源跳转次数超限');
  }
  throw new Error(badType);
}
main().catch(e=>{console.error(e.message==='fetch failed'?'连接音频服务失败：'+(e.cause?.code||'NETWORK'):e.message);process.exitCode=1});
