'use strict';
// Local MathJax is only used for expressions Pandoc could not convert, with no dynamic extension loading.
const {mathjax}=require('mathjax-full/js/mathjax.js'),{TeX}=require('mathjax-full/js/input/tex.js'),{liteAdaptor}=require('mathjax-full/js/adaptors/liteAdaptor.js'),{RegisterHTMLHandler}=require('mathjax-full/js/handlers/html.js'),{STATE}=require('mathjax-full/js/core/MathItem.js'),{SerializedMmlVisitor}=require('mathjax-full/js/core/MmlTree/SerializedMmlVisitor.js');require('mathjax-full/js/input/tex/ams/AmsConfiguration.js');
RegisterHTMLHandler(liteAdaptor());const visitor=new SerializedMmlVisitor();
function convert(input,display=true){
  if(input.length>14000)return '';
  // MathML does not consistently honour mspace[linebreak]. Align bare TeX rows explicitly.
  if(display&&/\\\\/.test(input)&&!input.includes('\\begin{'))input='\\begin{gathered}'+input+'\\end{gathered}';
  const tex=new TeX({packages:['base','ams'],maxBuffer:15000});
  const doc=mathjax.document('',{InputJax:tex});
  const node=doc.convert(input,{display,end:STATE.COMPILED});const xml=visitor.visitTree(node);return xml.includes('<merror')?'':xml;
}
module.exports=convert;
