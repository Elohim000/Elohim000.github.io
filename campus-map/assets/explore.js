'use strict';
const data=window.XJTU_EXPLORE, id=s=>document.getElementById(s);
const scene=id('campusScene'), surface=id('mapSurface'), NS='http://www.w3.org/2000/svg';
const catalog={
 college:{name:'书院',color:'#6652a3'},landmark:{name:'校园地标',color:'#2d6859'},academic:{name:'教学科研',color:'#325c9e'},
 dorm:{name:'学生宿舍',color:'#a34a68'},service:{name:'生活服务',color:'#a45423'},sport:{name:'运动场馆',color:'#557734'},
 aed:{name:'AED',color:'#b44342'},wc:{name:'卫生间',color:'#366b92'},scenery:{name:'校园景观',color:'#387755'},
 heritage:{name:'交大史迹',color:'#9a5633'},charger:{name:'充电桩',color:'#675b94'}
};
const filterTypes=['aed','wc','scenery','heritage','charger'];
const labels=[...scene.querySelectorAll('#type-editable>text')], textOf=t=>t.textContent.trim().replace(/\s+/g,'');
const labelsOf=t=>labels.filter(e=>e.dataset.type===t);
const stories=[...id('story-numbered').children],storyLabels=labelsOf('key');
const campusStories=storyLabels.map((_,i)=>stories[i*2]);
const indexLabels=labelsOf('right-index'), sceneLetters=labelsOf('other').filter(t=>/^[A-U]$/.test(textOf(t)));
const labelByNode=new Map(), shapePlaces=new Map();
scene.removeAttribute('aria-hidden');
function worldMatrix(node){return scene.getCTM().inverse().multiply(node.getCTM())}
function boxOf(node){
 const {x,y,width,height}=node.getBBox(),m=worldMatrix(node);
 const a=[[x,y],[x+width,y],[x,y+height],[x+width,y+height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(m));
 return [Math.min(...a.map(p=>p.x)),Math.min(...a.map(p=>p.y)),Math.max(...a.map(p=>p.x)),Math.max(...a.map(p=>p.y))];
}
function artPoint(pid,name,category,node,detail){
 const [l,t,r,b]=boxOf(node);
 return {id:pid,name,category,x:(l+r)/2,y:(t+b)/2,bounds:[l,t,r,b],detail};
}
function bindLabel(t,p){if(t&&p){t.dataset.clickLabel='';labelByNode.set(t,p)}}
function bindIcon(n,p){if(n&&p){n.dataset.clickGroup='';labelByNode.set(n,p)}}
function bindIndex(node,p,icon=false,secondary=false){
 if(!node)return;
 (icon?bindIcon:bindLabel)(node,p);
 node.dataset.indexJump=p.id;
 if(!secondary){
  node.setAttribute('tabindex','0');
  node.setAttribute('role','button');
  node.setAttribute('aria-label','定位 '+p.name+'（'+p.markerCode+'）');
  node.addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();focusPlace(p)}
  });
 }
}
const placeNotes={
 'scenery-A':['位于兴庆校区北门内，是交大「饮水思源」传统的校园地标。','https://news.xjtu.edu.cn/info/1219/166762.htm'],
 'scenery-E':['校园校友长廊，展示杰出校友的事迹。','https://hr.xjtu.edu.cn/info/1016/9199.htm'],
 'scenery-F':['西迁广场上的纪念校门，取形于南洋公学老校门。','https://news.xjtu.edu.cn/info/1219/147403.htm'],
 'scenery-G':['西迁广场主题雕塑，纪念交通大学西迁。背景墙记有迁校沿革。','https://news.xjtu.edu.cn/info/1219/147403.htm'],
 'scenery-J':['西花园内的彭康校长铜像。','https://news.xjtu.edu.cn/info/1219/231566.htm'],
 'scenery-Q':['主楼东侧的盛宣怀纪念像，纪念南洋公学创办人。','https://news.xjtu.edu.cn/info/1219/231566.htm'],
 'heritage-1':['1979 年，校园西北部施工时发现三件相互套叠的唐代银盒。','https://news.xjtu.edu.cn/info/1033/10467.htm'],
 'heritage-2':['1985 年，图书馆大楼施工时出土一通刻有梵文咒语的唐代石碑。','https://news.xjtu.edu.cn/info/1033/10467.htm'],
 'heritage-3':['唐长安城东市是当时的商业区。学校在校园内设有历史文化展示地标。','https://news.xjtu.edu.cn/info/1033/220001.htm'],
 'heritage-4':['与白居易《琵琶行》有关的长安旧址。学校考证指向今校医院南侧一带。','https://news.xjtu.edu.cn/info/1002/56928.htm'],
 'heritage-5':['白居易在唐长安的故居遗迹之一，学校在此设有历史文化展示地标。','https://news.xjtu.edu.cn/info/1069/51901.htm']
};
function annotate(p){
 if(placeNotes[p.id])[p.detail,p.source]=placeNotes[p.id];
}

const scenery=[];
for(const t of sceneLetters){
 const letter=textOf(t), i=indexLabels.findIndex(n=>textOf(n)===letter);
 if(i<1)continue;
 const p=artPoint('scenery-'+letter,textOf(indexLabels[i-1]),'scenery',t,'校庆地图景观 '+letter+'；位置按原图标注。');
 p.aliases=['景观'+letter];p.markerCode=letter;
 annotate(p);scenery.push(p);bindLabel(t,p);bindIndex(indexLabels[i-1],p);bindIndex(indexLabels[i],p,false,true);
}
const heritage=storyLabels.map((t,i)=>{
 const p=artPoint('heritage-'+(i+1),textOf(t),'heritage',campusStories[i],'校庆地图史迹 '+(i+1)+'；为原图示意位置，不代表现有展馆或可进入的遗址。');
 p.aliases=['史迹'+(i+1)];p.markerCode=String(i+1);
 annotate(p);bindIcon(campusStories[i],p);bindIndex(stories[i*2+1],p,true,true);bindIndex(t,p);return p;
});
const places=[...data.colleges,...data.pois.map(p=>({...p,category:p.category==='facility'?(p.id.startsWith('aed-')?'aed':'wc'):p.category})),...scenery,...heritage];
const byId=new Map(places.map(p=>[p.id,p]));
const shapeNodes=p=>(data.buildingShapes[p.id]||[]).map(id).filter(Boolean);
for(const p of places){
 for(const n of shapeNodes(p)){
  n.dataset.clickShape='';const hits=shapePlaces.get(n)||[];hits.push(p);shapePlaces.set(n,hits);
 }
 if(p.category==='aed'||p.category==='wc')bindIcon(id(p.id),p);
}
for(const [node,pid] of Object.entries({'card-service-in-east3':'exp-label-card','exp-swimming-pool':'exp-label-swimming','rainbow-bridge':'rainbow-bridge-label','lm-library-art':'p016','lm-tower-art':'p027','exp-siyuan-facade':'exp-label-siyuan','exp-facade-a':'exp-label-main-a','exp-facade-b':'exp-label-main-b','exp-facade-c':'exp-label-main-c','exp-facade-d':'exp-label-main-d','exp-facade-e':'exp-label-main-e','exp-food-wutong':'exp-label-wutong','exp-food-kangqiao':'exp-label-kangqiao'})) bindIcon(id(node),byId.get(pid));
for(const t of labels){
 if(labelByNode.has(t)||/^(key|legend|right-index|title|road|outer-road)/.test(t.dataset.type||''))continue;
 const n=textOf(t);
 const [l,a,r,b]=boxOf(t),x=(l+r)/2,y=(a+b)/2;
 let hits=places.filter(p=>p.name.normalize('NFKC')===n.normalize('NFKC'));
 if(!hits.length&&['交大西迁','博物馆','文创','交大','外文楼','逸夫'].includes(n)){
  const candidates={ '交大西迁':['merged-963'],'博物馆':['merged-963','merged-399'],'文创':['p173'],'交大':['merged-399'],'外文楼':['merged-358'],'逸夫':['merged-358']};
  hits=candidates[n].map(z=>byId.get(z)).filter(p=>p&&Math.hypot(p.x-x,p.y-y)<100);
 }
 hits.sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y));bindLabel(t,hits[0]);
}
const defaultLayers=filterTypes.filter(c=>places.some(p=>p.category===c)),active=new Set(defaultLayers),historyViews=[];
const defaultCampus=[0,0,2048,2048];
const selectionLayer=id('sceneSelection'),buttons=new Map(),collegeButtons=new Map();
// Filter campus markers only. The right-side indexes and legend stay visible.
const overlayNodes={
 aed:[id('aed-symbols')],
 wc:[id('wc-symbols')],
 scenery:sceneLetters,
 heritage:campusStories,
 charger:[]
};
let selected=null,panel=null,activeOption=-1,results=[],w=1,h=1,k=1,x=0,y=0,raf=0,zoomCtl=null,gestureHub=null,dragged=false,ignoreClickUntil=0;
function shapeBounds(p){
 const boxes=shapeNodes(p).map(boxOf);if(!boxes.length)return p.bounds;
 return [Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))];
}
function showMapSelection(p){
 selectionLayer.replaceChildren();
 if(filterTypes.includes(p.category)){
  const r=Math.max(9,Math.min(22,Math.hypot(p.bounds[2]-p.bounds[0],p.bounds[3]-p.bounds[1])/2+3));
  selectionLayer.append(svg('circle',{class:'location-ring',cx:p.x,cy:p.y,r,'aria-hidden':'true'}));
  return;
 }
 if(p.category!=='college'){
  for(const source of shapeNodes(p)){
   const shapes=source.matches('path,rect,circle,ellipse,polygon')?[source]:
     [...source.querySelectorAll('path,rect,circle,ellipse,polygon')];
   for(const shape of shapes){
    const m=worldMatrix(shape), attrs={
     class:'building-outline','aria-hidden':'true',
     transform:'matrix('+[m.a,m.b,m.c,m.d,m.e,m.f].join(' ')+')',
     'data-outline-of':source.id
    };
    for(const key of ['d','x','y','width','height','rx','ry','cx','cy','r','points']){
     if(shape.hasAttribute(key))attrs[key]=shape.getAttribute(key);
    }
    selectionLayer.append(svg(shape.localName,attrs));
   }
  }
  return;
 }
 for(const shape of p.shapes){
  selectionLayer.append(svg(shape.tag,{...shape.attrs,fill:p.color,'fill-opacity':0.22,stroke:'none'}));
 }
}
const minScale=()=>Math.max(.06,Math.min(w/2400,h/2700)*.9);
const maxScale=5.5;
const mobile=()=>matchMedia('(max-width: 700px)').matches;
const clamp=(s,a,b)=>Math.max(a,Math.min(b,s));
function svg(tag,attrs){const z=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))z.setAttribute(k,v);return z}
function el(tag,text,cls){const z=document.createElement(tag);if(text!=null)z.textContent=text;if(cls)z.className=cls;return z}
function button(text,cls){const b=el('button',text,cls);b.type='button';return b}
const related=p=>[...new Set(shapeNodes(p).flatMap(n=>shapePlaces.get(n)||[]))].filter(q=>q!==p);
function desc(p){
 if(p.detail)return p.detail;
 const other=related(p);
 const base='兴庆校区 · '+catalog[p.category].name;
 return other.length?base+'。与下列地点共用图上的楼块。':base;
}
function wake(){if(!raf)raf=requestAnimationFrame(draw)}
function limited(X,Y,K){
 const W=2048*K,H=2048*K, extra=95;
 const limit=(v,N,s)=>{if(s<=N-2*extra)return clamp(v,(N-s)/2-extra,(N-s)/2+extra);let lo=N-s-extra,hi=extra;return clamp(v,Math.min(lo,hi),Math.max(lo,hi))};
 return [limit(X,w,W),limit(Y,h,H)];
}
function setCamera(X,Y,K,clamped=true){
 k=clamp(K,minScale(),maxScale);[x,y]=clamped?limited(X,Y,k):[X,Y];wake()
}
function fitBox(b,p=null){
 const [l,t,r,d]=b;
 if(!p){const K=Math.min((w-16)/(r-l),(h-104)/(d-t));jump(w/2-(l+r)*K/2,(h+40)/2-(t+d)*K/2,K,false);return;}
 const card=id('detail').getBoundingClientRect(), top=mobile()?65:77;
 const bottom=mobile()?Math.min(h-52,card.top-14):h-44;
 const usableH=Math.max(120,bottom-top),usableW=Math.max(150,w-(mobile()?34:110));
 const K=Math.max(minScale(),Math.min(2.5,usableW/(r-l),usableH/(d-t)));
 const targetX=(l+r)/2,targetY=(t+d)/2;
 jump(w/2-targetX*K,(top+usableH/2)-targetY*K,K,false);
}
function jump(X,Y,K,constrain=true){
 const z=clamp(K,minScale(),maxScale),b=constrain?limited(X,Y,z):[X,Y];
 if(zoomCtl)gestureHub.call(zoomCtl.transform,window.d3.zoomIdentity.translate(b[0],b[1]).scale(z));
 else setCamera(b[0],b[1],z,false);
}
function zoomAt(r,px=w/2,py=h/2){const nk=clamp(k*r,minScale(),maxScale),s=nk/k;jump(px+(x-px)*s,py+(y-py)*s,nk)}
function pan(dx,dy){jump(x+dx,y+dy,k)}
function saveView(){const cur={x,y,k,selected};const hi=historyViews.at(-1);if(!hi||Math.abs(hi.x-x)+Math.abs(hi.y-y)+Math.abs(hi.k-k)>.01||hi.selected!==selected)historyViews.push(cur);if(historyViews.length>25)historyViews.shift();id('backView').disabled=!historyViews.length}
function clearSelection(){
 selected=null;id('detail').hidden=true;selectionLayer.replaceChildren();wake()
}
function restoreView(){
 const prev=historyViews.pop();if(!prev)return;
 if(prev.selected)showDetail(prev.selected);else clearSelection();
 jump(prev.x,prev.y,prev.k,false);id('backView').disabled=!historyViews.length;
}
function draw(){
 raf=0;scene.setAttribute('viewBox',[-x/k,-y/k,w/k,h/k].join(' '));
 id('mapFoot').textContent='兴庆校区示意 · '+Math.round(k*100)+'%';
}
function rows(list,root,handler){
 root.replaceChildren();
 list.forEach((p,i)=>{
  const q=button(null,'rowResult');q.dataset.poi=p.id;q.id=root.id+'-option-'+i;
  if(root.id==='results'){q.setAttribute('role','option');q.setAttribute('aria-selected','false');q.tabIndex=-1;}
  let info=catalog[p.category].name;
  if(p.category==='aed'||p.category==='wc')info+=' · '+p.detail.split('；')[0];
  else if(p.college)info+=' · '+byId.get(p.college).name;
  else if(p.markerCode)info+=' · '+p.markerCode;else if(p.members)info+=' · '+p.members.join('、');
  q.append(el('strong',p.name),el('small',info));if(root.id==='results')q.addEventListener('pointermove',()=>mark(i,false));
  q.onclick=()=>handler(p);root.append(q);
 });
}
function showPanel(p,focus=true){
 panel=p;
 for(const [x,y] of [['search','searchPanel'],['layer','layersPanel']])id(y).hidden=x!==p;
 id('openSearch').setAttribute('aria-expanded',String(p==='search')); id('openLayers').setAttribute('aria-expanded',String(p==='layer'));
 if(selected)id('detail').hidden=!!p;
 if(p==='search'&&focus)id('search').focus();
 if(!p)id('search').blur();
}
function showDetail(p){
 selected=p;id('detail').hidden=false;id('detailTitle').textContent=p.name;
 id('detailCategory').textContent=catalog[p.category].name;
 id('detailDesc').textContent=desc(p);
 const target=id('detailMembers');target.replaceChildren();
 for(const m of (p.members||[])){const q=places.find(z=>z.name===m);if(!q)continue;const b=button(m,'member');b.onclick=()=>focusPlace(q);target.append(b)}
 if(p.college&&byId.has(p.college)){const b=button(byId.get(p.college).name,'member');b.onclick=()=>focusPlace(byId.get(p.college));target.append(b)}
 for(const q of related(p)){const b=button(q.name,'member');b.onclick=()=>focusPlace(q);target.append(b)}
 if(!filterTypes.includes(p.category)&&p.category!=='college'){
  for(const kind of ['aed','wc']){
   const matches=places.filter(q=>q.category===kind&&q.detail?.includes('「'+p.name+'」')).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
   for(const [i,q] of matches.entries()){
    const b=button(catalog[kind].name+(matches.length>1?' '+(i+1):''),'member');b.onclick=()=>focusPlace(q);target.append(b);
   }
  }
 }
 const link=id('detailSource');link.hidden=!p.source;if(p.source)link.href=p.source;else link.removeAttribute('href');
 showMapSelection(p);
 sync();id('announcer').textContent='地点：'+p.name;
}
function focusPlace(p,recenter=true){
 saveView();showPanel(null);showDetail(p);
 const [l,t,r,b]=shapeBounds(p),pad=p.category==='college'?42:40;
 if(recenter){
  // A shared building keeps its exact outline, but the camera aims at the requested part.
  const shared=related(p).length>0&&p.x>=l&&p.x<=r&&p.y>=t&&p.y<=b;
  const dx=shared?p.x-(l+r)/2:0,dy=shared?p.y-(t+b)/2:0;
  fitBox([l-pad+dx,t-pad+dy,r+pad+dx,b+pad+dy],p);
 }else{
  const card=id('detail').getBoundingClientRect(),u=x+p.x*k,v=y+p.y*k;
  if(u>=card.left-16&&u<=card.right+16&&v>=card.top-16&&v<=card.bottom+16)jump(x,y-(v-card.top+54),k,false);
 }
 surface.focus({preventScroll:true});
}
surface.addEventListener('click',event=>{
 if(event.defaultPrevented||performance.now()<ignoreClickUntil||!scene.contains(event.target))return;
 const label=event.target.closest('[data-click-label],[data-click-group]');
 if(label&&labelByNode.has(label)){focusPlace(labelByNode.get(label),label.hasAttribute('data-index-jump'));return;}
 const n=event.target.closest('[data-click-shape]');
 if(!n)return;
 const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(scene.getScreenCTM().inverse());
 const hits=(shapePlaces.get(n)||[]).filter(p=>p.id!=='exp-label-card'&&p.id!=='exp-label-swimming');
 const p=hits.sort((a,b)=>Math.hypot(a.x-point.x,a.y-point.y)-Math.hypot(b.x-point.x,b.y-point.y))[0];
 if(p)focusPlace(p,false);
});
const digits={'零':0,'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'两':2};
function cnNum(s){if(s.includes('十')){const [a,b]=s.split('十');return (a?digits[a]:1)*10+(b?digits[b]:0)}return +[...s].map(z=>digits[z]).join('')}
function norm(s){return s.normalize('NFKC').toLowerCase().replace(/[\s·・，,。()（）\-_／/]+/g,'').replace(/([东西])([零一二两三四五六七八九十]+)(?=舍|宿舍|公寓|$)/g,(_,a,b)=>a+cnNum(b)).replace(/([东西]\d+)(号宿舍|宿舍|公寓|号楼|号舍|号)/g,'$1舍').replace(/^([东西]\d+)$/,'$1舍')}
const index=places.map(p=>({p,n:norm(p.name),aliases:[...(p.aliases||[]),...(p.category==='aed'?['aed','除颤仪']:p.category==='wc'?['厕所','卫生间','wc']:[])].map(norm)}));
function mark(i,scroll){
 activeOption=i;const input=id('search'),list=[...id('results').children];
 list.forEach((b,j)=>b.setAttribute('aria-selected',String(i===j)));
 if(i>=0&&list[i]){input.setAttribute('aria-activedescendant',list[i].id);if(scroll)list[i].scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');
}
function search(){
 const term=norm(id('search').value);
 const rank=o=>o.n===term?0:o.aliases.includes(term)?1:o.n.startsWith(term)?2:o.aliases.some(x=>x.startsWith(term))?3:o.n.includes(term)?4:o.aliases.some(x=>x.includes(term))?5:Infinity;
 results=term?index.map(o=>({p:o.p,r:rank(o)})).filter(o=>Number.isFinite(o.r)).sort((a,b)=>a.r-b.r||a.p.name.length-b.p.name.length).slice(0,40).map(o=>o.p):[];
 rows(results,id('results'),p=>focusPlace(p));mark(-1,false);id('search').setAttribute('aria-expanded',String(results.length>0));
 id('searchStatus').textContent=term?(results.length?'找到 '+results.length+(results.length===40?' 个以上':' 个')+'结果':'没找到地点。试试全名、简称或宿舍号。'):'搜索所有地点，不受标记筛选限制。';
}
for(const type of filterTypes){
 const c=catalog[type],count=places.filter(p=>p.category===type).length;
 const b=button(null,'filter');b.style.setProperty('--swatch',c.color);b.dataset.category=type;b.disabled=!count;
 b.append(el('i',null,'swatch'),document.createTextNode(c.name+' '),el('small',count||'待录入'));
 b.onclick=()=>{active.has(type)?active.delete(type):active.add(type);sync()};id('categories').append(b);buttons.set(type,b)
}
for(const c of data.colleges){
 const t=button(null,'school');t.style.setProperty('--swatch',c.color);t.append(el('i',null,'swatch'),document.createTextNode(c.name));t.onclick=()=>focusPlace(c);id('collegeList').append(t);collegeButtons.set(c,t);
}
function sync(){
 for(const [type,b] of buttons){
  b.setAttribute('aria-pressed',String(active.has(type)));
  for(const n of overlayNodes[type])if(n)n.style.display=active.has(type)?'':'none';
 }
 for(const [c,b] of collegeButtons)b.setAttribute('aria-pressed',String(selected===c));
 id('activeCount').textContent=active.size;wake();
}
id('openSearch').onclick=()=>showPanel(panel==='search'?null:'search');id('openLayers').onclick=()=>showPanel(panel==='layer'?null:'layer');
for(const [close,ret] of [['closeSearch','openSearch'],['closeLayers','openLayers']])id(close).onclick=()=>{showPanel(null);id(ret).focus()};
id('hideAll').onclick=()=>{active.clear();sync()};
id('restoreLayers').onclick=()=>{active.clear();defaultLayers.forEach(x=>active.add(x));sync()};
id('closeDetail').onclick=()=>{clearSelection();sync()};
id('search').oninput=search;
id('search').onkeydown=e=>{
 if(e.isComposing)return;
 if(e.key==='Enter'&&results.length){e.preventDefault();e.stopPropagation();if(activeOption<0&&results.length>1&&results.every(x=>x.category==='aed'||x.category==='wc')){mark(0,true);id('searchStatus').textContent='有多个设施，请先选一个地点，再按回车。';return;}focusPlace(results[Math.max(0,activeOption)]);}
 else if(['ArrowUp','ArrowDown'].includes(e.key)&&results.length){e.preventDefault();mark(clamp(activeOption+(e.key==='ArrowDown'?1:-1),0,results.length-1),true);}
};
id('clearSearch').onclick=()=>{id('search').value='';search();id('search').focus()};
id('zoomIn').onclick=()=>zoomAt(1.28);id('zoomOut').onclick=()=>zoomAt(1/1.28);
id('campus').onclick=()=>{saveView();clearSelection();sync();showPanel(null);fitBox(defaultCampus)};
id('backView').onclick=restoreView;
id('openMove').onclick=()=>{const p=id('movePad');p.hidden=!p.hidden;id('openMove').setAttribute('aria-expanded',String(!p.hidden))};
const directions={up:[0,64],down:[0,-64],left:[64,0],right:[-64,0]};
for(const e of id('movePad').querySelectorAll('button'))e.onclick=()=>pan(...directions[e.dataset.pan]);
surface.onkeydown=e=>{
 const m={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
 if(m[e.key]){e.preventDefault();pan(...directions[m[e.key]])}
 else if(e.key==='+'||e.key==='='){e.preventDefault();zoomAt(1.28)}
 else if(e.key==='-'){e.preventDefault();zoomAt(1/1.28)}
};
document.addEventListener('keydown',e=>{
 if(e.key==='/'&&!e.isComposing&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();showPanel('search')}
 if(e.key==='Escape'&&!e.isComposing){if(panel){const p=panel;showPanel(null);id(p==='search'?'openSearch':'openLayers').focus();}else if(!id('movePad').hidden){id('movePad').hidden=true;id('openMove').setAttribute('aria-expanded','false');}else{clearSelection();sync();}}
});
function setupD3(D){
 gestureHub=D.select(surface);
 zoomCtl=D.zoom().scaleExtent([minScale(),maxScale]).extent(()=>[[0,0],[w,h]]).clickDistance(6).touchable(()=>true)
  .filter(e=>(e.type==='wheel'||!e.target.closest('button'))&&(!e.button||e.type==='wheel'))
  .constrain((tr)=>{const [X,Y]=limited(tr.x,tr.y,tr.k);return D.zoomIdentity.translate(X,Y).scale(tr.k)})
  .on('start',e=>{if(e.sourceEvent&&e.sourceEvent.type!=='wheel'){surface.classList.add('dragging');dragged=false;}})
  .on('zoom',e=>{if(e.sourceEvent&&['mousemove','touchmove'].includes(e.sourceEvent.type))dragged=true;setCamera(e.transform.x,e.transform.y,e.transform.k,false)})
  .on('end',e=>{surface.classList.remove('dragging');if(dragged)ignoreClickUntil=performance.now()+110;dragged=false});
 gestureHub.call(zoomCtl).on('dblclick.zoom',null);
}
function setupNative(){
 const pointers=new Map();
 surface.addEventListener('wheel',e=>{e.preventDefault();const a=surface.getBoundingClientRect(),factor=Math.exp(-clamp(e.deltaY,-85,85)*.005);zoomAt(factor,e.clientX-a.left,e.clientY-a.top)},{passive:false});
 surface.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;const a=surface.getBoundingClientRect();pointers.set(e.pointerId,[e.clientX-a.left,e.clientY-a.top]);surface.classList.add('dragging');dragged=false});
 surface.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;const a=surface.getBoundingClientRect(),old=pointers.get(e.pointerId),nw=[e.clientX-a.left,e.clientY-a.top];
  const other=[...pointers].find(([i])=>i!==e.pointerId)?.[1];
  if(Math.hypot(nw[0]-old[0],nw[1]-old[1])>1){dragged=true;if(!surface.hasPointerCapture(e.pointerId))surface.setPointerCapture(e.pointerId);}
  if(other){
   const f=Math.hypot(nw[0]-other[0],nw[1]-other[1])/Math.max(1,Math.hypot(old[0]-other[0],old[1]-other[1]));
   const cx=(old[0]+other[0])/2,cy=(old[1]+other[1])/2;
   const K=clamp(k*f,minScale(),maxScale),r=K/k;
   setCamera((nw[0]+other[0])/2+(x-cx)*r,(nw[1]+other[1])/2+(y-cy)*r,K);
  }else setCamera(x+nw[0]-old[0],y+nw[1]-old[1],k);
  pointers.set(e.pointerId,nw)
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,e=>{pointers.delete(e.pointerId);if(!pointers.size){surface.classList.remove('dragging');if(dragged)ignoreClickUntil=performance.now()+110;}});
}
w=surface.clientWidth;h=surface.clientHeight;
if(window.d3?.zoom)setupD3(window.d3);else setupNative();
new ResizeObserver(()=>{
 const q=[surface.clientWidth,surface.clientHeight];if(q[0]===w&&q[1]===h)return;
 const old=[w,h];[w,h]=q;if(zoomCtl)zoomCtl.scaleExtent([minScale(),maxScale]);
 if(selected){const [l,t,r,b]=shapeBounds(selected);fitBox([l-40,t-40,r+40,b+40],selected)}else fitBox(defaultCampus);
}).observe(surface);
fitBox(defaultCampus);sync();
