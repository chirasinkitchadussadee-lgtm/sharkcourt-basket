'use strict';
// Lobby ambience: underwater light rays and rising bubbles behind the logo.
(()=>{
 const cover=document.getElementById('welcome');
 if(!cover)return;
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 // underwater ambience: light rays + rising bubbles
 const sea=document.createElement('div');sea.className='sc-sea';sea.setAttribute('aria-hidden','true');
 sea.innerHTML='<i class="rays"></i>'+Array.from({length:22},()=>{const s=(3+Math.random()*10).toFixed(1);return '<b style="left:'+(Math.random()*100).toFixed(1)+'%;width:'+s+'px;height:'+s+'px;animation-duration:'+(7+Math.random()*9).toFixed(1)+'s;animation-delay:-'+(Math.random()*14).toFixed(1)+'s;--sway:'+(Math.random()*40-20).toFixed(0)+'px"></b>';}).join('');
 cover.prepend(sea);
})();
