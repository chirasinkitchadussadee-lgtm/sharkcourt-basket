'use strict';
// Lobby (welcome cover) effects: entrance, pointer parallax, tap sparks.
(()=>{
 const cover=document.getElementById('welcome');
 if(!cover||!window.matchMedia||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const shown=()=>!cover.hidden;
 const enter=()=>{cover.classList.remove('lobby-in');void cover.offsetWidth;cover.classList.add('lobby-in');};
 enter();
 addEventListener('hashchange',()=>{if(shown())enter();});

 // Parallax follows finger or mouse.
 let raf=0,tx=0,ty=0;
 cover.addEventListener('pointermove',ev=>{
  const r=cover.getBoundingClientRect();
  tx=(ev.clientX-r.left)/r.width*2-1;ty=(ev.clientY-r.top)/r.height*2-1;
  if(!raf)raf=requestAnimationFrame(()=>{raf=0;cover.style.setProperty('--px',tx.toFixed(3));cover.style.setProperty('--py',ty.toFixed(3));});
 });
 cover.addEventListener('pointerleave',()=>{cover.style.setProperty('--px',0);cover.style.setProperty('--py',0);});

 // Tap sparks.
 cover.addEventListener('pointerdown',ev=>{
  if(ev.target.closest('a,button')||cover.classList.contains('launching'))return;
  for(let i=0;i<14;i++){
   const s=document.createElement('i');s.className='spark';
   s.style.left=ev.clientX+'px';s.style.top=ev.clientY+'px';
   document.body.appendChild(s);
   const a=Math.random()*Math.PI*2,d=40+Math.random()*90;
   s.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:'translate(calc(-50% + '+Math.cos(a)*d+'px),calc(-50% + '+Math.sin(a)*d+'px)) scale(.2)',opacity:0}],{duration:600+Math.random()*400,easing:'cubic-bezier(.2,.7,.3,1)'}).onfinish=()=>s.remove();
  }
  const ring=document.createElement('i');ring.className='spark-ring';ring.style.left=ev.clientX+'px';ring.style.top=ev.clientY+'px';document.body.appendChild(ring);
  ring.animate([{transform:'translate(-50%,-50%) scale(.2)',opacity:.9},{transform:'translate(-50%,-50%) scale(3)',opacity:0}],{duration:700,easing:'ease-out'}).onfinish=()=>ring.remove();
 });
})();

