'use strict';
// Render the editor buffer, never a file. No Hexo plugins, network, storage or
// user-supplied Pandoc arguments. Return a newly constructed, inert HTML subset.
const {execFile}=require('node:child_process'),{parseDocument}=require('htmlparser2');
const {ok}=require('./content');
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const markup=new Set(('p h1 h2 h3 h4 h5 h6 strong em b i bdi s del u mark blockquote ul ol li sub sup pre code kbd table thead tbody tfoot tr td th caption figure figcaption section aside dl dt dd small q cite abbr samp var sup span div').split(' '));
const mathTags=new Set(('math semantics mi mn mo mrow mspace ms mtext mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mtd mlabeledtr').split(' '));
function localImage(src){
 try{
  const path=decodeURIComponent(src);
  if(!/^\/img\/.+\.(?:jpe?g|png|gif|webp)$/i.test(path)||/[\\?#:%<>\x00-\x1F]/.test(path)||path.length>480)return '';
  const parts=path.slice(1).split('/');
  if(parts.some(p=>!p||p.startsWith('.')||/[. ]$/.test(p)))return '';
  return '/'+parts.map(encodeURIComponent).join('/');
 }catch{return ''}
}
function safeFragment(fragment){
 const parsed=parseDocument(fragment);let retryBudget=32;
 function render(n,depth){
  if(depth>90)throw Error('Markdown 嵌套过深，请检查正文');
  if(n.type==='text')return escape(n.data);
  if(n.type!=='tag')return '';
  const name=n.name,a=n.attribs||{},inner=()=>n.children.map(c=>render(c,depth+1)).join('');
  if(name==='annotation'||name==='annotation-xml'||name==='svg')return '';
  if(name==='br'||name==='hr')return '<'+name+'>';
  if(name==='span'&&/^math (display|inline)$/.test(a.class)&&retryBudget-- >0){
   const block=a.class==='math display',raw=n.children.map(x=>x.type==='text'?x.data:'').join('').trim();
   const delim=block?'$$':'$';
   if(raw.startsWith(delim)&&raw.endsWith(delim)){
    try{
     const xml=require('./math-fallback')(raw.slice(delim.length,-delim.length).trim(),block);
     if(xml)return parseDocument(xml).children.map(x=>render(x,depth+1)).join('');
    }catch{}
   }
  }
  if(name==='img'){
   const src=localImage(a.src),alt=escape(a.alt||'');
   // Only copy a strictly numeric width, never a user's style or other attributes.
   const raw=a.width||/(?:^|;)\s*(?:zoom|width)\s*:\s*(\d{1,3}%)\s*(?:;|$)/i.exec(a.style||'')?.[1]||'';
   const width=/^(?:[1-9]\d{0,2}|1\d{3}|2[0-4]\d{2}|[1-9]\d?%|100%)$/.test(raw)?' width="'+raw+'"':'';
   return src?'<img src="'+escape(src)+'" alt="'+alt+'"'+width+'>':'<span class="placeholder">图片未载入'+(alt?' · '+alt:'')+'</span>';
  }
  if(name==='a')return '<span class="link">'+inner()+'</span>';
  if(name==='input'&&a.type==='checkbox')return 'checked' in a?'☑ ':'☐ ';
  if(!markup.has(name)&&!mathTags.has(name))return inner();
  let attrs='';
  if(name==='ol'&&/^\d{1,6}$/.test(a.start))attrs=' start="'+a.start+'"';
  if(name==='td'||name==='th')for(const attr of ['colspan','rowspan'])if(/^\d{1,3}$/.test(a[attr]))attrs+=' '+attr+'="'+a[attr]+'"';
  if(mathTags.has(name)){
   for(const attr of ['display','mathvariant','displaystyle','scriptlevel','stretchy','fence','accent','accentunder','columnalign','rowalign','rowspacing','columnspacing','columnlines','rowlines','linethickness','width','height','depth','lspace','rspace','notation']){
    if(/^[\w. -]{1,64}$/.test(a[attr]||''))attrs+=' '+attr+'="'+a[attr]+'"';
   }
  }
  const html='<'+name+attrs+'>'+inner()+'</'+name+'>';
  return name==='table'?'<div class="table">'+html+'</div>':html;
 }
 return parsed.children.map(n=>render(n,0)).join('')
}
function pandoc(markdown,math){
 return new Promise((resolve,reject)=>{
  const input='markdown-raw_tex-yaml_metadata_block-pandoc_title_block-implicit_figures-blank_before_header-blank_before_blockquote-space_in_atx_header+lists_without_preceding_blankline'+(math?'+tex_math_single_backslash':'-tex_math_dollars');
  const child=execFile('pandoc',['--sandbox','--from='+input,'--to=html5','--mathml','--wrap=none','--syntax-highlighting=none'],{windowsHide:true,timeout:14000,encoding:'utf8',maxBuffer:18*1024*1024},(e,stdout)=>{
   if(e)return reject(Error(e.code==='ENOENT'?'找不到本机 Pandoc，请检查安装。':'当前内容无法快速渲染，请检查 Markdown 或缩短正文后重试。'));
   resolve(stdout);
  });
  child.stdin.on('error',()=>{});child.stdin.end(markdown,'utf8')
 })
}
async function renderMarkdown({title='',body='',math=true}){
 ok(typeof title==='string'&&title.length<=1024&&typeof body==='string'&&body.length<3000000,'标题或内容过长，暂时无法预览');
 const rendered=body.trim()?safeFragment(await pandoc(body,!!math)).trim():'';
 const hint=body.trim()?'这段内容没有可安全显示的正文，请检查 Markdown。':title.trim()?'已填写标题，正文尚为空。返回编辑即可继续。':'还没有正文。返回编辑，即可开始写作。';
 const content=/\S/.test(rendered.replace(/<[^>]+>/g,''))||/<(?:img|hr|math)\b/.test(rendered)?rendered:'<p class="blank">'+hint+'</p>';
 const heading=title.trim()?'<header>'+escape(title.trim())+'</header>':'';
 return {html:heading+content}
}
module.exports={renderMarkdown};
