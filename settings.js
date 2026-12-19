'use strict';
// Settings: dark / light / auto mode and accent colour, kept in localStorage 'sc-prefs-v1'.
// The inline script in <head> applies the saved choice before first paint; this file runs the dialog.
(() => {
const KEY='sc-prefs-v1', CDEF={floor:'maple',paint:'blue',logo:true,back:true}, DEF={theme:'dark',accent:'#2f7bff',court:CDEF};
const FLOORS=['maple','black','midnight','graphite'], PAINTS=['blue','accent','red','black','green','orange','purple','gold'];
const root=document.documentElement, dlg=document.getElementById('settings-dialog'), open=document.getElementById('settings-open');
if(!dlg||!open)return;
const hexOk=v=>/^#[0-9a-f]{6}$/i.test(v||'');
let prefs={...DEF,court:{...CDEF}};
try{const p=JSON.parse(localStorage.getItem(KEY)||'{}');if(['dark','light','auto'].includes(p.theme))prefs.theme=p.theme;if(hexOk(p.accent))prefs.accent=p.accent.toLowerCase();const c=p.court||{};if(FLOORS.includes(c.floor))prefs.court.floor=c.floor;if(PAINTS.includes(c.paint))prefs.court.paint=c.paint;prefs.court.logo=c.logo!==false;prefs.court.back=c.back!==false;}catch(_){}
const media=window.matchMedia?.('(prefers-color-scheme: light)');
const lum=hex=>{const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];};

function apply(){
 const mode=prefs.theme==='auto'?(media?.matches?'light':'dark'):prefs.theme;
 root.dataset.theme=mode;
 root.dataset.floor=prefs.court.floor;root.dataset.paint=prefs.court.paint;
 dlg.querySelectorAll('[data-floor]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.floor===prefs.court.floor)));
 dlg.querySelectorAll('[data-paint]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.paint===prefs.court.paint)));
 dlg.querySelector('#court-logo').checked=prefs.court.logo;dlg.querySelector('#court-back').checked=prefs.court.back;
 const pv=dlg.querySelector('.cp-prev');pv.classList.toggle('no-logo',!prefs.court.logo);pv.classList.toggle('no-back',!prefs.court.back);
 root.style.setProperty('--blue',prefs.accent);
 root.style.setProperty('--on-accent',lum(prefs.accent)>.42?'#0b0d11':'#ffffff');
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',mode==='light'?'#f4f6fa':'#070a10');
 dlg.querySelectorAll('[data-theme-set]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.themeSet===prefs.theme)));
 let match=false;
 dlg.querySelectorAll('[data-accent]').forEach(b=>{const on=b.dataset.accent===prefs.accent;match||=on;b.setAttribute('aria-checked',String(on));});
 const custom=dlg.querySelector('#accent-custom');custom.value=prefs.accent;
 custom.closest('.set-custom').classList.toggle('on',!match);
 dlg.querySelector('#accent-code').textContent=prefs.accent.toUpperCase();
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch(_){}apply();window.dispatchEvent(new Event('sc-prefs'));}

open.addEventListener('click',()=>{apply();dlg.showModal?.();open.classList.add('spin');setTimeout(()=>open.classList.remove('spin'),600);});
dlg.addEventListener('click',ev=>{
 if(ev.target===dlg){dlg.close();return;}
 const b=ev.target.closest('button');if(!b)return;
 if(b.dataset.themeSet){prefs.theme=b.dataset.themeSet;save();}
 else if(b.dataset.accent){prefs.accent=b.dataset.accent;save();}
 else if(b.dataset.floor){prefs.court={...prefs.court,floor:b.dataset.floor};save();}
 else if(b.dataset.paint){prefs.court={...prefs.court,paint:b.dataset.paint};save();}
 else if('setReset' in b.dataset){prefs={...DEF,court:{...CDEF}};save();}
});
dlg.querySelector('#accent-custom').addEventListener('input',e=>{if(hexOk(e.target.value)){prefs.accent=e.target.value.toLowerCase();save();}});
dlg.querySelector('#court-logo').addEventListener('change',e=>{prefs.court={...prefs.court,logo:e.target.checked};save();});
dlg.querySelector('#court-back').addEventListener('change',e=>{prefs.court={...prefs.court,back:e.target.checked};save();});
media?.addEventListener?.('change',()=>{if(prefs.theme==='auto')apply();});
apply();
})();
