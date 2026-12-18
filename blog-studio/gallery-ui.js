'use strict';
(() => {
 const el=(tag,cls,text)=>{
  const element=document.createElement(tag);
  if(cls)element.className=cls;
  if(text!=null)element.textContent=text;
  return element;
 };
 const button=(text,cls)=>{
  const b=el('button',cls,text);
  b.type='button';
  return b;
 };
 async function mount({root,api,dirty,notify}){
  const initial=await api('gallery-state');
  let rev=initial.rev,rows=initial.rows,changed=false,busy=false,depth=0;
  const area=el('section','studioGallery stack');
  const bar=el('div','studioGalleryBar');
  const heading=el('div');
  heading.append(el('h2',null,'相册'),el('p',null,'整理网站相册里的照片和插画。列表顺序就是网站的展示顺序。'));
  const save=button('保存相册','btn primary');
  bar.append(heading,save);
  const drop=el('div','studioGalleryDrop');
  const copy=el('div');
  copy.append(el('strong',null,'将图片拖到这里'),el('p',null,'可一次选多张。保存相册后才会复制图片到博客项目。'));
  const pick=button('选择图片','btn');
  const files=el('input');
  files.type='file';
  files.accept='.jpg,.jpeg,.png,.webp,.gif';
  files.multiple=true;
  files.hidden=true;
  drop.append(copy,pick,files);
  pick.title='JPG、PNG、WebP、GIF，单张最大 16 MB';
  const counter=el('p','studioGalleryCounter caption');
  counter.setAttribute('aria-live','polite');
  const list=el('ol','studioGalleryList');
  const empty=el('p','studioGalleryEmpty','相册还没有图片，从上方添加第一张吧。');
  area.append(bar,drop,counter,list,empty);
  root.replaceChildren(area);
  const refresh=()=>{
   counter.textContent=rows.length+' 张图片'+(busy?' · 正在处理…':changed?' · 有未保存的改动':'');
   save.disabled=busy||!changed;
   pick.disabled=busy;
   empty.hidden=rows.length>0;
  };
  const mark=()=>{changed=true;dirty(true);refresh()};
  const render=(focusIndex=-1,focusAction='')=>{
   list.replaceChildren(...rows.map((row,i)=>{
    const card=el('li','studioGalleryCard');
    const preview=el('div','studioGalleryThumb');
    const image=el('img');
    image.alt='';
    image.loading='lazy';
    image.decoding='async';
    image.addEventListener('error',()=>preview.replaceChildren(el('span',null,'图片无法预览')));
    image.src=row.image.split('/').map(encodeURIComponent).join('/');
    preview.append(image);
    const fields=el('div','studioGalleryFields');
    for(const [key,label,limit] of [['title','标题',160],['description','描述',500]]){
     const wrapper=el('label',null,label);
     const input=el('input');
     input.type='text';
     input.maxLength=limit;
     input.placeholder=key==='title'?'输入图片标题':'选填';
     input.value=row[key]??'';
     input.oninput=()=>{row[key]=input.value;mark()};
     wrapper.append(input);
     fields.append(wrapper);
    }
    const tools=el('div','studioGalleryTools');
    tools.append(el('span','caption','第 '+(i+1)+' 张'));
    const order=el('div','studioGalleryOrder');
    for(const [offset,label,symbol] of [[-1,'上移','↑'],[1,'下移','↓']]){
     const move=button(symbol,'plain studioGalleryMove');
     const next=i+offset;
     move.dataset.action=label;
     move.title=label;
     move.setAttribute('aria-label',label+'第 '+(i+1)+' 张图片');
     move.disabled=busy||next<0||next>=rows.length;
     move.onclick=()=>{if(busy)return;[rows[next],rows[i]]=[rows[i],rows[next]];mark();render(next,label)};
     order.append(move);
    }
    const remove=button('移出相册','textAction studioGalleryRemove');
    remove.dataset.action='remove';
    remove.disabled=busy;
    remove.title='只移出相册，原图片文件不会删除';
    remove.onclick=()=>{
     if(busy)return;
     rows.splice(i,1);mark();render(Math.min(i,rows.length-1),'remove');
     if(!rows.length)pick.focus();
    };
    tools.append(order,remove);
    card.append(preview,fields,tools);
    return card;
   }));
   refresh();
   if(focusIndex>=0){
    const options=[...list.children[focusIndex].querySelectorAll('button')];
    (options.find(b=>b.dataset.action===focusAction&&!b.disabled)||options.find(b=>!b.disabled))?.focus();
   }
  };
  const add=async selection=>{
   if(busy||!selection.length)return;
   busy=true;
   dirty(true);
   refresh();
   const errors=[];
   let added=0,duplicates=0;
   try{
    for(const file of selection){
     if(rows.length>=1000){errors.push('相册最多支持 1000 张图片');break}
     if(file.size>16*1024*1024){errors.push(file.name+' 超过 16 MB');continue}
     try{
      const row=await api('gallery-image',file,{name:file.name});
      if(rows.some(r=>r.image===row.image)){duplicates++;continue}
      rows.push(row);
      added++;
      mark();
     }catch(e){errors.push(file.name+'：'+e.message)}
    }
   }finally{busy=false;dirty(changed);render()}
   let info=added?'已选中 '+added+' 张图片。保存前可调整顺序或移除。':'';
   if(duplicates)info+=' 已跳过 '+duplicates+' 张重复图片。';
   if(errors.length)info+=' '+errors.slice(0,3).join('；')+(errors.length>3?'（另有 '+(errors.length-3)+' 项未添加）':'');
   notify(info.trim(),errors.length>0);
  };
  pick.onclick=()=>files.click();
  files.onchange=()=>{const selection=[...files.files];files.value='';void add(selection)};
  const isFile=e=>[...e.dataTransfer.types].includes('Files');
  drop.ondragenter=e=>{if(!isFile(e))return;e.preventDefault();depth++;drop.classList.toggle('isOver',!busy)};
  drop.ondragleave=e=>{if(depth&&!--depth)drop.classList.remove('isOver')};
  drop.ondragover=e=>{if(isFile(e)){e.preventDefault();e.dataTransfer.dropEffect=busy?'none':'copy'}};
  drop.ondrop=e=>{
   if(!isFile(e))return;
   e.preventDefault();depth=0;drop.classList.remove('isOver');void add([...e.dataTransfer.files]);
  };
  save.onclick=async()=>{
   if(busy||!changed)return;
   busy=true;
   const fields=[...list.querySelectorAll('input,button')];
   const prior=fields.map(n=>n.disabled);
   fields.forEach(n=>{n.disabled=true});
   refresh();
   try{
    const next=await api('gallery-save',{rev,rows});
    ({rev,rows}=next);
    changed=false;
    dirty(false);
    notify('相册已保存到博客项目。');
   }catch(e){notify(e.message,true)}
   finally{
    busy=false;
    if(changed){fields.forEach((n,i)=>{n.disabled=prior[i]});refresh()} else render();
   }
  };
  render();
 }
 window.studioGallery={mount};
})();
