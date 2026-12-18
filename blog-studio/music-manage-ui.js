(() => {
 'use strict';
 const node=(tag,txt,cls)=>{
  const el=document.createElement(tag);
  if(txt)el.textContent=txt;
  if(cls)el.className=cls;
  return el;
 };
 const button=(label,cls='btn')=>{
  const b=node('button',label,cls);
  b.type='button';
  return b;
 };
 const field=(label,input,cls='formGroup')=>{
  const e=node('label',null,cls);
  e.append(node('span',label),input);
  return e;
 };
 const input=(value,type='text')=>{
  const el=node('input');
  el.type=type;
  if(type==='text'){el.value=value||'';el.maxLength=150;el.required=true}
  return el;
 };
 function closeIcon(){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','icon');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d','m6 6 12 12M18 6 6 18');svg.append(path);return svg;
 }
 function edit({index,track,rev,api,onSaved,notify,dirty}){
  const dialog=node('dialog',null,'panelDialog songManageDialog studioMusicDialog');
  dialog.setAttribute('aria-labelledby','songManageTitle');
  const title=node('h3','编辑歌曲'),close=button(null,'iconBtn musicDialogClose'),head=node('header',null,'bar musicDialogHead');
  title.id='songManageTitle';
  close.setAttribute('aria-label','关闭');close.title='关闭';close.append(closeIcon());
  head.append(title,close);
  const name=input(track.name),artist=input(track.artist),pair=node('div',null,'pair');
  name.autofocus=true;
  pair.append(field('歌名',name),field('歌手',artist));
  const cover=input('','file'),lyric=input('','file'),instrumental=input('','checkbox');
  cover.accept='image/jpeg,image/png,image/webp,image/gif';
  lyric.accept='.lrc';
  cover.className=lyric.className='musicDialogFile';
  instrumental.checked=!!track.instrumental;
  const coverBox=node('div',null,'songManageCover formGroup');
  const coverPreview=node('img');
  coverPreview.alt='封面预览';
  if(/^\/img\/(?!\/)/.test(track.cover||''))coverPreview.src=track.cover;
  const coverLabel=field('替换封面',cover);
  coverBox.append(coverPreview,coverLabel);
  const lyricBox=node('div',null,'formGroup');
  const lyricHead=node('div',null,'bar spread');
  const lyricStatus=node('small',null,'caption songManageLyricStatus'),clear=button('清除歌词','btn plain songManageClear');
  lyricStatus.id='songManageLyricStatus';lyric.setAttribute('aria-describedby',lyricStatus.id);
  lyricHead.append(lyricStatus,clear);
  lyricBox.append(field('导入歌词（UTF-8 .lrc）',lyric),lyricHead);
  const instrumentalLabel=node('label',null,'switch');
  instrumentalLabel.append(instrumental,document.createTextNode('纯音乐'));
  const note=node('p',null,'dialogNotice');
  note.hidden=true;note.setAttribute('role','status');note.setAttribute('aria-live','polite');
  const body=node('div',null,'musicDialogBody songManageBody'),foot=node('footer',null,'musicDialogFoot'),actions=node('div',null,'bar musicDialogActions');
  const remove=button('从歌单移除','btn plain songManageRemove'),save=button('保存歌曲','btn primary');
  body.append(pair,coverBox,lyricBox,instrumentalLabel);
  actions.append(remove,save);foot.append(note,actions);
  dialog.append(head,body,foot);
  let clearLyrics=false,working=false,confirmRemove=false,previewUrl='',coverPath;
  function message(text,error=false){
   note.hidden=!text;
   note.textContent=text;
   note.classList.toggle('error',error);
  }
  function status(){
   lyricStatus.textContent=lyric.files.length?'已选择：'+lyric.files[0].name:clearLyrics?'保存后不再显示歌词':track.lrc?'保留现有歌词':'尚未添加歌词';
   clear.textContent=clearLyrics?'保留现有歌词':'清除歌词';
   clear.disabled=working||(!track.lrc&&!lyric.files.length);
  }
  function changed(){
   confirmRemove=false;
   remove.textContent='从歌单移除';
   message('');
   dirty?.(name.value!==track.name||artist.value!==track.artist||instrumental.checked!==!!track.instrumental||!!cover.files.length||!!lyric.files.length||clearLyrics);
  }
  status();
  dialog.addEventListener('input',changed);
  dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});
  dialog.addEventListener('close',()=>{
   dirty?.(false);
   if(previewUrl)URL.revokeObjectURL(previewUrl);
   dialog.remove();
  },{once:true});
  close.onclick=()=>dialog.close();
  cover.onchange=()=>{
   coverPath=undefined;
   if(previewUrl)URL.revokeObjectURL(previewUrl);
   const file=cover.files[0];
   previewUrl=file?URL.createObjectURL(file):'';
   if(previewUrl)coverPreview.src=previewUrl;
   else if(/^\/img\/(?!\/)/.test(track.cover||''))coverPreview.src=track.cover;
   else coverPreview.removeAttribute('src');
  };
  lyric.onchange=()=>{clearLyrics=false;status()};
  clear.onclick=()=>{
   clearLyrics=!clearLyrics&&!!track.lrc;
   lyric.value='';
   status();
   changed();
  };
  const controls=[close,name,artist,cover,lyric,instrumental,clear,remove,save];
  async function submit(action){
   working=true;controls.forEach(el=>{el.disabled=true});
   message(action==='remove'?'正在从歌单移除…':'正在保存歌曲…');
   try{
    const data={action,index,rev,url:track.url};
    if(action==='edit'){
     Object.assign(data,{name:name.value.trim(),artist:artist.value.trim(),instrumental:instrumental.checked,lyricsMode:clearLyrics?'clear':'keep'});
     const lrc=lyric.files[0],image=cover.files[0];
     if(lrc){
      if(lrc.size>500000||!/\.lrc$/i.test(lrc.name))throw Error('请选取 500 KB 内的 .lrc 文件。');
      let lyrics;
      try{lyrics=new TextDecoder('utf-8',{fatal:true}).decode(await lrc.arrayBuffer())}
      catch{throw Error('歌词不是有效的 UTF-8，请转换编码后重试。')}
      if(lyrics.length>400000||!/[\[]\d{1,3}:[0-5]\d(?:[.:]\d{1,3})?\]/.test(lyrics)||/[<>\0\uFFFD]/.test(lyrics))throw Error('歌词缺少 LRC 时间轴或含不支持的内容。');
      Object.assign(data,{lyricsMode:'import',lyrics});
     }
     if(image){
      if(image.size>16*1024*1024)throw Error('封面请勿超过 16 MB。');
      if(!coverPath)coverPath=(await api('image',image,{slot:'music',filename:image.name})).path;
      data.cover=coverPath;
     }
    }
    const next=await api('manage-song',data);
    dirty?.(false);
    dialog.close();
    onSaved(next);
    notify(action==='remove'?'已从歌单移除，音频、封面和歌词文件都保留。':'已保存歌曲信息。');
   }catch(err){message(err.message||'未能保存歌曲，请重试。',true)}
   finally{working=false;controls.forEach(el=>{el.disabled=false});status()}
  }
  save.onclick=()=>{
   if(!name.value.trim()||!artist.value.trim()){message('请填写歌名和歌手。',true);(!name.value.trim()?name:artist).focus();return}
   if(/[\x00-\x1f<>]/.test(name.value+artist.value)){message('歌名或歌手含有不支持的字符。',true);return}
   submit('edit');
  };
  remove.onclick=()=>{
   if(!confirmRemove){
    confirmRemove=true;
    remove.textContent='确认移除';
    message('只移除这首歌的歌单条目，音频、封面和歌词文件会保留。');
    return;
   }
   submit('remove');
  };
  document.body.append(dialog);
  dialog.showModal();
  name.focus({preventScroll:true});
 }
 let drag=null;
 function clearDrag(){
  if(!drag)return;
  drag.row.classList.remove('songDragging');
  drag.target?.classList.remove('songDropTarget');
  drag=null;
 }
 function manageRow({row,index,position,track,rev,api,onSaved,onMove,notify,canEdit,dirty}){
  const handle=button('⠿','songDragHandle'),editButton=button('编辑','songEditButton');
  handle.draggable=true;
  handle.tabIndex=-1;
  handle.title='拖动排序，也可使用右边的上下箭头';
  handle.setAttribute('aria-hidden','true');
  editButton.setAttribute('aria-label','编辑 '+track.name);
  editButton.disabled=!canEdit;
  if(!canEdit)editButton.title='请先保存歌单顺序';
  editButton.onclick=()=>edit({index,track,rev,api,onSaved,notify,dirty});
  row.insertBefore(handle,row.firstChild);
  row.insertBefore(editButton,row.querySelector('button:not(.songDragHandle)'));
  row.querySelectorAll('img').forEach(img=>{img.draggable=false});
  handle.ondragstart=e=>{
   clearDrag();
   drag={row,position,list:row.parentElement,rev,target:null};
   e.dataTransfer.effectAllowed='move';
   e.dataTransfer.setData('text/plain','studio-track');
   e.dataTransfer.setDragImage(row,Math.round(row.offsetWidth/2),Math.round(row.offsetHeight/2));
   row.classList.add('songDragging');
  };
  row.addEventListener('dragover',e=>{
   if(!drag||drag.row===row||drag.list!==row.parentElement||drag.rev!==rev)return;
   e.preventDefault();e.dataTransfer.dropEffect='move';
   drag.target?.classList.remove('songDropTarget');
   drag.target=row;
   row.classList.add('songDropTarget');
  });
  row.addEventListener('dragleave',e=>{if(!row.contains(e.relatedTarget))row.classList.remove('songDropTarget')});
  row.addEventListener('drop',e=>{
   if(!drag||drag.list!==row.parentElement||drag.rev!==rev)return;
   e.preventDefault();
   const from=drag.position;
   clearDrag();
   if(from!==position)onMove(from,position);
  });
  handle.ondragend=clearDrag;
 }
 window.studioMusic=Object.assign(window.studioMusic||{},{manageRow});
})();
