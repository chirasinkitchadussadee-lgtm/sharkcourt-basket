'use strict';
// Build the match report as a real PDF file (works where window.print is blocked).
(()=>{
 // The PDF libraries ship with the page (vendor/), so PDFs work without internet; cdnjs is only a fallback.
 const libs=[['vendor/html2canvas.min.js','https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',()=>window.html2canvas],['vendor/jspdf.umd.min.js','https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',()=>window.jspdf]];
 const tag=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(new Error('load'));};document.head.appendChild(s);});
 const load=async([local,cdn,ready])=>{if(ready())return;try{await tag(local);}catch{}if(!ready())await tag(cdn);if(!ready())throw new Error('load');};
 // Warm the libraries and fonts while the connection is up, so a PDF still works if the internet drops mid-game.
 const warm=()=>{Promise.all(libs.map(load)).catch(()=>{});try{['800 1em Orbitron','900 1em Orbitron','400 1em "IBM Plex Sans Thai"','500 1em "IBM Plex Sans Thai"','600 1em "IBM Plex Sans Thai"','700 1em "IBM Plex Sans Thai"','400 1em Inter','700 1em Inter'].forEach(f=>document.fonts?.load(f,'ก0A'));}catch{}};
 if(typeof window!=='undefined')window.addEventListener('load',()=>setTimeout(()=>(window.requestIdleCallback||(f=>f()))(warm,{timeout:4000}),5000),{once:true});
 let dl=null;
 let asked=null;
 const getDl=()=>asked||(asked=window.claude?.use?window.claude.use('downloads').then(d=>dl=d).catch(()=>null):Promise.resolve(null));
 setTimeout(getDl,0);
 const toast=(msg,ok=true)=>{let t=document.getElementById('pdf-toast');if(!t){t=document.createElement('div');t.id='pdf-toast';t.setAttribute('role','status');document.body.appendChild(t);}t.textContent=msg;t.className=ok?'on':'on bad';clearTimeout(t._h);t._h=setTimeout(()=>t.className='',3200);};
 const props=['fill','fill-opacity','stroke','stroke-opacity','stroke-width','stroke-dasharray','opacity','display','font-size','font-weight','font-family','font-style','letter-spacing','paint-order','text-anchor','dominant-baseline'];
 const inlineSvg=root=>root.querySelectorAll('svg').forEach(svg=>{
  const r=svg.getBoundingClientRect();svg.setAttribute('width',r.width);svg.setAttribute('height',r.height);
  svg.querySelectorAll('*').forEach(el=>{if(/^(defs|clipPath|pattern|linearGradient|radialGradient|stop)$/i.test(el.tagName)||el.closest('defs'))return;const cs=getComputedStyle(el);el.setAttribute('style',props.map(p=>p+':'+cs.getPropertyValue(p)).join(';'));});
  svg.style.background=getComputedStyle(svg).backgroundColor;
 });
 const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'_'+p(d.getHours())+p(d.getMinutes());};
 // Save any generated file (used by the match backup) through the same downloads path.
 window.sharkSave=async(name,blob,ok='บันทึกไฟล์แล้ว')=>{
  try{
   if(window.claude?.use)await getDl();
   if(dl){await dl.save({filename:name,data:blob});toast(ok);return true;}
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
   setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);toast(ok);return true;
  }catch{toast('บันทึกไฟล์ไม่สำเร็จ ลองอีกครั้ง',false);return false;}
 };
 let busy=false;
 // opt: {label: footer text, file: file name prefix, vars: CSS variables for the sheet (team colours)}
 window.sharkPdf=async(report,btn,opt={})=>{
  if(busy)return;busy=true;const label=btn?.textContent;if(btn){btn.disabled=true;btn.textContent='กำลังสร้าง PDF…';}
  const sheet=document.createElement('div');sheet.className='pdf-sheet';sheet.innerHTML=report.innerHTML;for(const [k,v] of Object.entries(opt.vars||{}))sheet.style.setProperty(k,v);document.body.appendChild(sheet);const cover=document.createElement('div');cover.id='pdf-cover';cover.innerHTML='<div><b>กำลังสร้าง PDF…</b><small>รอสักครู่</small></div>';document.body.appendChild(cover);
  try{
   const dlP=getDl();
   const names=[...sheet.querySelectorAll('.rep-side span')].map(e=>e.textContent);
   sheet.querySelectorAll('.table tbody tr:not(.grp)').forEach(tr=>{if(tr.cells.length>1&&[...tr.cells].slice(1).every(c=>!/[1-9]/.test(c.textContent)))tr.classList.add('zero');});
   const chart=sheet.querySelector('.line-chart');
   if(chart){const lg=document.createElement('div');lg.className='rep-legend';lg.innerHTML='<span><i style="--c:var(--team-a)"></i></span><span><i style="--c:var(--team-b);opacity:.9"></i></span><span>แกนนอน = นาที · แกนตั้ง = แต้มสะสม</span>';lg.children[0].append(names[0]||'ทีม A');lg.children[1].append(names[1]||'ทีม B');chart.before(lg);const t=chart.nextElementSibling;if(t?.matches('.table')){const w=document.createElement('div');w.className='rep-mom';chart.before(w);w.append(chart,t);}}
   sheet.querySelectorAll('.report-team').forEach(sec=>{
    const grid=sec.querySelector('.report-courts'),zt=sec.querySelector('.report-courts+.table'),f1=grid?.querySelector('figure');
    if(f1){const k=document.createElement('div');k.className='shot-key';k.innerHTML='<span><i class="m"></i>ยิงลง</span><span><b class="x">×</b>ยิงไม่ลง</span><span>พื้นไม้ = นอกเส้นโค้ง 2 แต้ม · ในเส้นโค้ง 1 แต้ม</span>';f1.append(k);f1.querySelector('figcaption').textContent='Shot chart · ตำแหน่งที่ยิง';}
    const pt=zt?.nextElementSibling?.matches('.table')?zt.nextElementSibling:null;
    if(grid&&zt){const f=document.createElement('figure');f.innerHTML='<figcaption>สถิติรายโซน</figcaption>';f.append(zt);const heat=grid.querySelectorAll('figure')[1];
     if(heat&&pt){const col=document.createElement('div');col.className='rep-col';heat.before(col);const g=document.createElement('figure');g.innerHTML='<figcaption>สถิติตามการเข้าทำ</figcaption>';g.append(pt);col.append(heat,g);}
     grid.append(f);}
   });
   await Promise.all(libs.map(load));await document.fonts?.ready;
   inlineSvg(sheet);
   const {jsPDF}=window.jspdf;const pdf=new jsPDF({unit:'mm',format:'a4'});
   const W=210,H=297,M=12,CW=W-2*M,scale=2;
   const top=sheet.getBoundingClientRect().top;
   const split=b=>b.matches('section:not(.player-team):not(.potm),.player-tables')?[...b.children].flatMap(split):[b];
   const blocks=[...sheet.children].flatMap(split).map(b=>{const r=b.getBoundingClientRect();return {el:b,t:r.top-top,b:r.bottom-top};}).filter(x=>x.b>x.t);
   // Plan the pages first, then capture the sheet in bands no taller than WIN so long
   // reports stay under the iPad Safari canvas limit (~16.7M px) and only one band is in memory.
   const sw=sheet.offsetWidth,mmPerCss=CW/sw,room=H-2*M,pageCss=room/mmPerCss;
   const plan=[];let py=M,held=false;
   const brk=()=>{plan.push(null);py=M;},add=(t,h)=>{plan.push({t,h,y:py});py+=h*mmPerCss;};
   for(let i=0;i<blocks.length;i++){
    const k=blocks[i],next=blocks[i+1],end=next?next.t:k.b,h=end-k.t,hmm=h*mmPerCss,head=!!next&&k.el.matches('h2,h3');
    if(k.el.matches('.report-team>h2:first-child,.report-log>h2:first-child')&&py>M)brk();
    // Keep a heading on the same page as the block it introduces.
    else if(head&&py>M){const n2=blocks[i+2],both=((n2?n2.t:next.b)-k.t)*mmPerCss;if(py+Math.min(both,room)>H-M)brk();}
    if(hmm<=room){if(py+hmm>H-M)brk();add(k.t,h);}
    else{let t=k.t;while(t<end){if(py>M+1&&!held)brk();held=false;const step=Math.min(end-t,(H-M-py)/mmPerCss);add(t,step);t+=step;}}
    held=head;
   }
   const WIN=Math.max(Math.ceil(pageCss)+8,Math.floor(12e6/(sw*scale*scale)));
   for(let i=0;i<plan.length;){
    let j=i,c0=null,c1=0;
    while(j<plan.length){const p=plan[j];if(p){if(c0===null)c0=p.t;else if(p.t+p.h-c0>WIN)break;c1=p.t+p.h;}j++;}
    if(c0===null){for(;i<j;i++)pdf.addPage();break;}
    const band=await html2canvas(sheet,{scale,backgroundColor:'#ffffff',logging:false,scrollX:-window.scrollX,scrollY:-window.scrollY,y:c0,height:Math.ceil(c1-c0)+1,ignoreElements:e=>e.id==='pdf-cover'});
    const ppc=band.width/sw;
    for(;i<j;i++){
     const p=plan[i];if(!p){pdf.addPage();continue;}
     const a=Math.round((p.t-c0)*ppc),b=Math.min(band.height,Math.round((p.t+p.h-c0)*ppc)),part=document.createElement('canvas');
     part.width=band.width;part.height=Math.max(1,b-a);part.getContext('2d').drawImage(band,0,a,band.width,part.height,0,0,band.width,part.height);
     pdf.addImage(part,'JPEG',M,p.y,CW,p.h*mmPerCss,undefined,'FAST');part.width=part.height=0;
    }
    band.width=band.height=0;
   }
   const n=pdf.getNumberOfPages();for(let i=1;i<=n;i++){pdf.setPage(i);pdf.setFontSize(8);pdf.setTextColor(120);pdf.text((opt.label||'Shark Court 3x3')+'  '+i+' / '+n,W-M,H-5,{align:'right'});}
   const name=(opt.file||'SharkCourt-report-')+stamp()+'.pdf';
   if(window.claude?.use)await dlP;
   if(dl){const blob=pdf.output('blob');await dl.save({filename:name,data:blob});toast('บันทึก PDF แล้ว');}
   else{pdf.save(name);toast('ดาวน์โหลด PDF แล้ว');}
  }catch(e){
   const code=e?.code;
   if(code==='declined')toast('ยกเลิกการบันทึก PDF',false);
   else if(e?.message==='load')toast('โหลดตัวสร้าง PDF ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',false);
   else if(!dl&&!window.claude){sheet.remove();window.print();}
   else toast('สร้าง PDF ไม่สำเร็จ ลองใหม่อีกครั้ง',false);
  }finally{sheet.remove();document.getElementById('pdf-cover')?.remove();busy=false;if(btn){btn.disabled=false;btn.textContent=label;}}
 };
})();
