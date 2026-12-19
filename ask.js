'use strict';
// In-page confirm and prompt boxes. claude.ai blocks the browser's own confirm()/prompt() inside artifacts
// ("This artifact asked you a question that can't be shown here"), so every question is drawn on the page.
// window.scAsk(msg,{ok,cancel,input,danger}) → Promise: true/false, or the typed text/null when input is given.
// window.scGate(key,msg,rerun,opt) keeps sync handlers simple: the first call opens the box and returns false;
// on OK it calls rerun(), and that second call returns true (or the typed text).
(()=>{
 let dlg=null,done=null;
 const gate={};
 function build(){
  dlg=document.createElement('dialog');dlg.id='sc-ask';dlg.setAttribute('aria-labelledby','sc-ask-msg');
  dlg.innerHTML='<form method="dialog"><p id="sc-ask-msg"></p><input id="sc-ask-in" autocomplete="off" hidden><div class="sc-ask-btns"><button value="cancel" class="btn ghost" id="sc-ask-no"></button><button value="ok" class="btn primary" id="sc-ask-ok"></button></div></form>';
  document.body.append(dlg);
  dlg.addEventListener('close',()=>{const f=done;done=null;if(!f)return;const ok=dlg.returnValue==='ok',inp=dlg.querySelector('#sc-ask-in');f(inp.hidden?ok:(ok?inp.value:null));});
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close('cancel');});
 }
 window.scAsk=(msg,o={})=>new Promise(res=>{
  if(!document.body||!window.HTMLDialogElement){res(o.input!==undefined?null:false);return;}
  if(!dlg)build();
  if(done){const f=done;done=null;f(o.input!==undefined?null:false);if(dlg.open)dlg.close('cancel');}
  dlg.querySelector('#sc-ask-msg').textContent=msg;
  const inp=dlg.querySelector('#sc-ask-in');inp.hidden=o.input===undefined;inp.value=o.input??'';
  dlg.querySelector('#sc-ask-ok').textContent=o.ok||'ตกลง';dlg.querySelector('#sc-ask-no').textContent=o.cancel||'ยกเลิก';
  dlg.querySelector('#sc-ask-ok').classList.toggle('danger',!!o.danger);
  dlg.returnValue='cancel';done=res;dlg.showModal();
  (inp.hidden?dlg.querySelector('#sc-ask-ok'):inp).focus();if(!inp.hidden)inp.select();
 });
 window.scGate=(key,msg,rerun,o={})=>{
  if(key in gate){const v=gate[key];delete gate[key];return v;}
  window.scAsk(msg,o).then(v=>{if(v===false||v==null)return;gate[key]=v;try{rerun();}finally{delete gate[key];}});
  return o.input!==undefined?null:false;
 };
})();
