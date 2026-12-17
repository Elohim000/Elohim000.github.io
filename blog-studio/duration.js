'use strict';
// Measure actual MPEG layer III frames, not advertised bitrate or a guessed file extension.
function mp3(b){
 let i=0,frames=0,duration=0;
 if(b.toString('ascii',0,3)==='ID3')i=10+((b[6]&127)<<21)+((b[7]&127)<<14)+((b[8]&127)<<7)+(b[9]&127);
 const start=i;
 while(i+4<=b.length){
  const v=(b[i+1]>>3)&3,bit=b[i+2]>>4,r=(b[i+2]>>2)&3;
  if(b[i]!==255||(b[i+1]&224)!==224||((b[i+1]>>1)&3)!==1||v===1||!bit||bit===15||r===3){
   if(frames||i-start>2048)break;
   i++;continue;
  }
  const kb=(v===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[bit];
  const hz=[44100,48000,32000][r]/(v===3?1:v===2?2:4);
  const n=Math.floor((v===3?144000:72000)*kb/hz)+((b[i+2]>>1)&1);
  if(i+n>b.length)break;
  frames++;duration+=(v===3?1152:576)/hz;i+=n;
 }
 return {duration,frames};
}
// Measure only PCM sample frames. RIFF may contain metadata before or after
// data (e.g. LIST and C2PA); each odd-sized chunk has a separate padding byte.
function wav(b){
 const check=(value,reason)=>{if(!value)throw Error('WAV 校验失败：'+reason+'，未加入歌单')};
 check(Buffer.isBuffer(b)&&b.length>=44&&b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WAVE','文件头不完整');
 check(b.readUInt32LE(4)+8===b.length,'RIFF 长度不符');
 let i=12,format,bytes=0,chunks=0;
 while(i<b.length){
  check(++chunks<=4096&&i+8<=b.length,'块头越界');
  const type=b.toString('latin1',i,i+4),size=b.readUInt32LE(i+4),start=i+8,end=start+size,padded=end+(size&1);
  check(end<=b.length&&padded<=b.length,'块长度或补齐字节异常');
  if(type==='fmt '){
   check(!format&&(size===16||(size===18&&b.readUInt16LE(start+16)===0)),'格式块重复或不受支持');
   const encoding=b.readUInt16LE(start),channels=b.readUInt16LE(start+2),sampleRate=b.readUInt32LE(start+4);
   const byteRate=b.readUInt32LE(start+8),blockAlign=b.readUInt16LE(start+12),bits=b.readUInt16LE(start+14);
   check(encoding===1,'仅支持未压缩的整数 PCM');
   check(channels>=1&&channels<=8&&sampleRate>=8000&&sampleRate<=384000&&[8,16,24,32].includes(bits),'声道、位深或采样率异常');
   check(blockAlign===channels*(bits/8)&&byteRate===sampleRate*blockAlign,'帧长度或字节率不符');
   format={channels,sampleRate,bits,blockAlign,byteRate};
  }else if(type==='data'){
   check(format&&!bytes&&size>0&&size%format.blockAlign===0,'音频数据重复、缺失或未按帧对齐');
   bytes=size;
  }
  i=padded;
 }
 check(format&&bytes>0&&i===b.length,'缺少格式或实际音频数据');
 return {...format,bytes,frames:bytes/format.blockAlign,duration:bytes/format.byteRate}
}
module.exports={mp3,wav};

