'use strict';
// Player Data for 3×3 and 5×5: Team A and Team B, each with a name, one shirt colour and a fixed number of player slots
// (number, name, photos, height, build, position, marks, player ID). Not linked to Tournament.
// Movement heatmaps come from the Live page (camera AI, position files): heat(frame) adds one 10 Hz frame.
// window.SharkMyTeam.create(cfg) returns {html, data, backup, restore}; it listens on cfg.panel for its own .mt controls.
window.SharkMyTeam=(()=>{
 const BUILDS=['ผอม','สมส่วน','ล่ำ','ตัวใหญ่'],POSS=['PG','SG','SF','PF','C'],CELL=.5,HZ=10;
 const DIM={'5x5':{W:28,H:15},'3x3':{W:15,H:11}},DEF=[{name:'ทีม A',color:'#2f7bff'},{name:'ทีม B',color:'#ff792e'}];
 const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const hexOK=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
 const pidNew=()=>'P-'+Math.random().toString(36).slice(2,7).toUpperCase();
 const imgOK=v=>typeof v==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<120000;
 const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
 const ink=hex=>{const n=parseInt(hex.slice(1),16);return ((n>>16)*299+(n>>8&255)*587+(n&255)*114)/1000>150?'#0b1220':'#ffffff';};
 const mmss=fr=>{const s=Math.round(fr/HZ);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
 const title=(en,th,d)=>'<div class="panel-head"><div><h2>'+en+'<span class="th-sub">'+th+'</span></h2><p class="muted">'+d+'</p></div></div>';
 function shrink(file){
  return new Promise((ok,no)=>{
   const url=URL.createObjectURL(file),img=new Image();
   img.onload=()=>{const m=220,r=Math.min(1,m/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*r));c.height=Math.max(1,Math.round(img.height*r));
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);let q=.8,d=c.toDataURL('image/jpeg',q);while(d.length>110000&&q>.3){q-=.15;d=c.toDataURL('image/jpeg',q);}ok(d);};
   img.onerror=()=>{URL.revokeObjectURL(url);no();};img.src=url;
  });
 }
 function create(cfg){
  const {key,slots,panel,repaint,mode}=cfg,HKEY=key+'-heat',dim=DIM[mode]||DIM['5x5'];
  const cols=Math.round(dim.W/CELL),rows=Math.round(dim.H/CELL),N=cols*rows;
  const cleanPlayers=list=>{const seen=new Set();return Array.from({length:slots},(_,i)=>{const p=Array.isArray(list)?list[i]:null;
   let n=typeof p?.n==='string'&&/^\d{1,2}$/.test(p.n)?p.n:'';if(n&&seen.has(n))n='';if(n)seen.add(n);
   return {pid:/^P-[A-Z0-9]{3,8}$/.test(p?.pid)?p.pid:pidNew(),n,name:str(p?.name,24),h:Number.isFinite(+p?.h)&&+p.h>=100&&+p.h<=240?String(Math.round(+p.h)):'',build:BUILDS.includes(p?.build)?p.build:'',pos:POSS.includes(p?.pos)?p.pos:'',marks:str(p?.marks,80),photo:imgOK(p?.photo)?p.photo:'',back:imgOK(p?.back)?p.back:''};});};
  // Version 1 kept one own team linked to Tournament ({teamName,kits,players}); it becomes Team A.
  const clean=x=>{
   const src=Array.isArray(x?.teams)?x.teams:x&&Array.isArray(x.players)?[{name:x.teamName,color:x.kits?.home?.shirt,players:x.players}]:[];
   return {v:2,teams:DEF.map((d,t)=>{const s=src[t]||{};return {name:str(s.name,40).trim()||d.name,color:hexOK(s.color)?s.color:d.color,players:cleanPlayers(s.players)};})};
  };
  const blank=()=>({cols,rows,cell:CELL,t:[0,1].map(()=>new Array(N).fill(0)),p:{}});
  const cleanHeat=h=>{const out=blank();if(!h||h.cols!==cols||h.rows!==rows)return out;const arr=a=>Array.isArray(a)&&a.length===N?a.map(v=>Number.isFinite(+v)&&+v>0?Math.round(+v):0):null;
   [0,1].forEach(t=>{const a=arr(h.t?.[t]);if(a)out.t[t]=a;});
   for(const k in h.p||{})if(/^[01]-\d{1,2}$/.test(k)&&+k.split('-')[1]<slots){const a=arr(h.p[k]);if(a)out.p[k]=a;}
   return out;};
  let mine=clean(null),heat=blank(),tab=0,msg='',heatDirty=false,heatTimer=0;
  try{mine=clean(JSON.parse(localStorage.getItem(key)||'null'));}catch{}
  try{heat=cleanHeat(JSON.parse(localStorage.getItem(HKEY)||'null'));}catch{}
  const note=t=>{msg=t;const p=panel.querySelector('.mt-msg');if(p)p.textContent=t;};
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(mine));return true;}catch{note('พื้นที่เก็บในเครื่องเต็ม · ลองลบรูปบางรูปออก');return false;}};
  const saveHeat=()=>{heatTimer=0;if(!heatDirty)return;heatDirty=false;try{localStorage.setItem(HKEY,JSON.stringify(heat));}catch{note('พื้นที่เก็บ Heatmap เต็ม · ลองล้าง Heatmap เก่า');}};
  const sum=a=>{let s=0;for(const v of a||[])s+=v;return s;};
  const ready=m=>m.photo&&m.h&&m.build&&m.pos;
  const heatSVG=(arr,o)=>window.SharkLive2D?.heatSVG?.(mode,arr,{cols,rows,...o})||'';

  // Match edits update only shared fields. Each box slot maps to one Data slot.
  // Resolve reordered rosters by jersey first, keeping all photos and movement grids in place.
  let links=[null,null],syncWarning='';
  function mapping(t,roster){
   const people=mine.teams[t].players,used=new Set(),map=Array(slots).fill(-1);
   function take(i,j){if(j>=0&&!used.has(j)){map[i]=j;used.add(j)}}
   roster.forEach((p,i)=>{if(p.n)take(i,people.findIndex(m=>m.n===p.n))});
   roster.forEach((p,i)=>{if(map[i]<0&&p.name&&people.filter(m=>m.name===p.name).length===1)take(i,people.findIndex(m=>m.name===p.name))});
   roster.forEach((p,i)=>{if(map[i]<0)take(i,i)});
   roster.forEach((p,i)=>{if(map[i]<0)take(i,people.findIndex((_,j)=>!used.has(j)))});
   return map;
  }
  function syncBox(t,field='init',i){
   const box=cfg.box?.(t);if(!box)return true;
   const team=mine.teams[t],initial=field==='init',bulk=field==='roster';
   if(!links[t]||initial||bulk)links[t]=mapping(t,box.players);
   let changed=false;
   function put(obj,k,v){if(obj[k]!==v){obj[k]=v;changed=true}}
   if(initial&&team.name!==DEF[t].name&&team.name!==box.name.trim()&&box.name.trim()!==DEF[t].name)return true;
   if(field==='team'||bulk||(initial&&team.name===DEF[t].name&&box.name.trim()))put(team,'name',box.name.trim().slice(0,40)||DEF[t].name);
   if(field==='color'||bulk||(initial&&team.color===DEF[t].color&&box.color!==cfg.defaultColor?.[t]))put(team,'color',box.color);
   const rows=box.players;
   if(initial||bulk){
    for(let j=0;j<slots;j++){
     const src=rows[j],dst=team.players[links[t][j]];
     if(initial&&dst.n&&dst.n!==src.n)continue;
     if(initial&&dst.name&&src.name&&dst.name!==src.name&&!dst.n)continue;
     if(bulk||!dst.n)put(dst,'n',src.n);
     if(cfg.hasNames&&(bulk||!dst.name))put(dst,'name',src.name.slice(0,24));
    }
   }else if(field==='n'||field==='name'){
    const src=rows[i];
    if(field==='n'&&src.n){
     const found=team.players.findIndex(m=>m.n===src.n);
     if(found>=0&&found!==links[t][i]){
      const j=links[t].indexOf(found);
      [links[t][i],links[t][j]]=[found,links[t][i]];
     }
    }
    const person=team.players[links[t][i]];
    put(person,field,src[field].slice(0,field==='n'?2:24));
    if(field==='name'&&!person.n&&src.n&&!team.players.some(p=>p.n===src.n))put(person,'n',src.n);
    if(field==='n'&&cfg.hasNames&&src.name&&!person.name)put(person,'name',src.name.slice(0,24));
   }
   if(changed){syncWarning=save()?'':'พื้นที่เต็ม · บันทึกการเชื่อมข้อมูลไม่ได้';return !syncWarning}
   return !syncWarning;
  }
  function scoreLines(t){
   const rows=cfg.stats?.(t),box=cfg.box?.(t);
   if(!rows||!box)return [];
   if(box.name.trim()&&box.name.trim()!==mine.teams[t].name)return [];
   const map=mapping(t,box.players),out=[];
   map.forEach((idx,i)=>{
    const m=mine.teams[t].players[idx],p=box.players[i];
    if((p.n||m.n)?p.n!==m.n:(p.name&&m.name&&p.name!==m.name))return;
    const stats=rows[i];if(!stats||(!p.n&&!p.name&&!stats.some(([,v])=>parseFloat(v)>0)))return;
    out[idx]='<div style="grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px 12px;padding:9px 12px;border:1px solid #518be744;border-radius:12px;background:#126aff0d;font-variant-numeric:tabular-nums"><small style="color:#7cb5ff">Box Score · เกมนี้</small>'+stats.map(([label,val])=>'<small>'+esc(label)+' <b>'+esc(val)+'</b></small>').join('')+'</div>';
   });
   return out;
  }
  function html(){
   const lines=scoreLines(tab);
   const T=mine.teams[tab],o=T.players,filled=o.filter(ready).length,teamFr=sum(heat.t[tab]);
   const intro=title('Player Data','ข้อมูลผู้เล่น ทีม A และทีม B · ทีมละ '+slots+' คน','รายชื่อและสีเสื้ออัปเดตจาก Box Score · สถิติเป็นของเกมปัจจุบัน ส่วน Heatmap สะสมจาก Live');
   const seg='<div class="mt-tabs" role="tablist" aria-label="เลือกทีม">'+mine.teams.map((t,i)=>'<button type="button" role="tab" data-mtab="'+i+'" aria-selected="'+(i===tab)+'"><i style="background:'+t.color+'"></i><small>'+(i?'B':'A')+'</small>'+esc(t.name)+'</button>').join('')+'</div>';
   const head='<div class="mt-team"><span class="mt-jersey" style="--shirt:'+T.color+';--num:'+ink(T.color)+'">'+esc(o.find(p=>p.n)?.n||'23')+'</span>'+
    '<label>ชื่อทีม<input maxlength="40" data-mtname value="'+esc(T.name)+'" aria-label="ชื่อทีม '+(tab?'B':'A')+'"></label><label>สีเสื้อ<input type="color" data-mcolor value="'+T.color+'" aria-label="สีเสื้อทีม '+(tab?'B':'A')+'"></label>'+
    '<span class="mt-count"><b>'+filled+'/'+slots+'</b> คนกรอกครบ</span><button type="button" class="btn secondary" data-mine="sync">ดึงจาก Box Score</button><button type="button" class="btn secondary" data-mine="export">ดาวน์โหลดไฟล์ทีม</button></div>';
   const ph=(i,k,v,lab)=>'<label class="mt-photo'+(v?' has':'')+'">'+(v?'<img src="'+v+'" alt="">':'<span>＋</span>')+'<small>'+lab+'</small><input type="file" accept="image/*" data-mphoto="'+i+'" data-side="'+k+'" aria-label="'+lab+' ผู้เล่นช่อง '+(i+1)+'"></label>'+(v?'<button type="button" class="mt-x" data-mine="clear" data-i="'+i+'" data-side="'+k+'" aria-label="ลบ'+lab+'">✕</button>':'');
   const card=(m,i)=>{const h=heat.p[tab+'-'+i],fr=sum(h);
    return '<li class="mt-card"><div class="mt-photos"><div>'+ph(i,'photo',m.photo,'รูปหน้า')+'</div><div>'+ph(i,'back',m.back,'รูปหลัง')+'</div></div><div class="mt-info">'+
     '<div class="mt-id"><input class="mt-no-in" inputmode="numeric" maxlength="2" placeholder="เบอร์" data-mp="'+i+'" data-field="n" value="'+esc(m.n)+'" aria-label="เบอร์ ผู้เล่นช่อง '+(i+1)+'"><input class="mt-name-in" maxlength="24" placeholder="ชื่อผู้เล่น" data-mp="'+i+'" data-field="name" value="'+esc(m.name)+'" aria-label="ชื่อ ผู้เล่นช่อง '+(i+1)+'"><code title="รหัสผู้เล่น">'+m.pid+'</code></div>'+
     (lines[i]||'')+'<div class="mt-fields"><label>ส่วนสูง (ซม.)<input inputmode="numeric" maxlength="3" data-mp="'+i+'" data-field="h" value="'+esc(m.h)+'" placeholder="เช่น 182"></label>'+
     '<label>รูปร่าง<select data-mp="'+i+'" data-field="build"><option value="">–</option>'+BUILDS.map(b=>'<option'+(b===m.build?' selected':'')+'>'+b+'</option>').join('')+'</select></label>'+
     '<label>ตำแหน่ง<select data-mp="'+i+'" data-field="pos"><option value="">–</option>'+POSS.map(b=>'<option'+(b===m.pos?' selected':'')+'>'+b+'</option>').join('')+'</select></label>'+
     '<label class="wide">จุดสังเกต<input maxlength="80" data-mp="'+i+'" data-field="marks" value="'+esc(m.marks)+'" placeholder="เช่น รองเท้าแดง ปลอกแขนขาว ผมยาวมัดจุก"></label></div>'+
     '<div class="mt-heat"><b>Heatmap</b>'+(fr?heatSVG(h,{small:true,color:T.color})+'<small>อยู่ในสนาม '+mmss(fr)+' นาที</small>':'<small class="muted">ยังไม่มีข้อมูล · ใส่เบอร์ให้ตรงกับเสื้อ แล้วเปิดกล้อง AI ในหน้า Live</small>')+'</div></div></li>';};
   const teamHeat='<div class="mt-teamheat"><div class="mt-th-head"><div><b>Team Heatmap · '+esc(T.name)+'</b><small class="muted">'+(teamFr?'รวมเวลาผู้เล่นทั้งทีม '+mmss(teamFr)+' นาที · สีเข้มคือจุดที่อยู่นาน':'ยังไม่มีข้อมูล · เปิดกล้อง AI หรือไฟล์ตำแหน่งในหน้า Live แล้ว Heatmap จะสะสมที่นี่')+'</small></div>'+
    '<div class="mt-th-btns"><button type="button" class="btn secondary" data-mine="heatpng"'+(teamFr?'':' disabled')+'>ดาวน์โหลดภาพ Heatmap</button><button type="button" class="btn ghost" data-mine="heatclear"'+(teamFr?'':' disabled')+'>ล้าง Heatmap ทีมนี้</button></div></div>'+
    heatSVG(heat.t[tab],{color:T.color})+'</div>';
   return '<section class="panel mt">'+intro+seg+head+teamHeat+'<ol class="mt-list">'+o.map(card).join('')+'</ol>'+
    '<p class="mt-msg small" role="status">'+esc(syncWarning||msg||'บันทึกอัตโนมัติ · รูปถูกย่อให้เล็กลงก่อนเก็บ · ข้อมูลผูกกับช่องผู้เล่น เปลี่ยนเบอร์แล้ว Heatmap ยังเป็นของคนเดิม')+'</p></section>';
  }
  const fname=s=>s.replace(/[^\w\u0E00-\u0E7F-]+/g,'_');
  function exportFile(){
   const T=mine.teams[tab],body={app:'sharkcourt-'+mode+'-myteam',version:2,exportedAt:new Date().toISOString(),team:{side:tab?'B':'A',name:T.name,color:T.color},
    heatmap:{cell:CELL,cols,rows,hz:HZ,team:heat.t[tab]},
    players:T.players.map((m,i)=>({slot:i+1,...m,heat:heat.p[tab+'-'+i]||null})).filter(p=>p.n||p.name)};
   window.sharkSave?.('SharkCourt-'+mode+'-team'+(tab?'B':'A')+'-'+fname(T.name)+'.json',new Blob([JSON.stringify(body)],{type:'application/json'}),'บันทึกไฟล์ทีมแล้ว');
   note('สร้างไฟล์ทีมแล้ว · '+body.players.length+' คน');
  }
  // Team heatmap and every player's heatmap on one PNG sheet.
  function heatPng(){
   const T=mine.teams[tab],L=window.SharkLive2D;if(!L?.heatCanvas){note('ยังสร้างภาพไม่ได้');return;}
   const list=T.players.map((m,i)=>({m,h:heat.p[tab+'-'+i]})).filter(x=>sum(x.h)>0);
   const big=L.heatCanvas(mode,heat.t[tab],{cols,rows,color:T.color,width:1200}),pw=380,cols3=3;
   const smalls=list.map(x=>L.heatCanvas(mode,x.h,{cols,rows,color:T.color,width:pw}));
   const sh=smalls[0]?.height||0,gridH=Math.ceil(smalls.length/cols3)*(sh+56);
   const c=document.createElement('canvas');c.width=1260;c.height=110+big.height+40+gridH+30;const x=c.getContext('2d');
   x.fillStyle='#0b1220';x.fillRect(0,0,c.width,c.height);x.fillStyle='#fff';x.font='700 34px Inter, "IBM Plex Sans Thai", sans-serif';x.fillText('SHARKCOURT · '+T.name+' · Team Heatmap',30,56);
   x.font='400 20px Inter, "IBM Plex Sans Thai", sans-serif';x.fillStyle='#9fb0c8';x.fillText((mode==='5x5'?'5×5 เต็มสนาม':'3×3 ครึ่งสนาม')+' · รวม '+mmss(sum(heat.t[tab]))+' นาที · '+new Date().toLocaleDateString('th-TH'),30,88);
   x.drawImage(big,30,110);
   smalls.forEach((s,k)=>{const cx=30+(k%cols3)*(pw+20),cy=110+big.height+40+Math.floor(k/cols3)*(sh+56),p=list[k].m;
    x.fillStyle='#fff';x.font='700 20px Inter, "IBM Plex Sans Thai", sans-serif';x.fillText('#'+(p.n||'?')+' '+(p.name||''),cx,cy+20);
    x.fillStyle='#9fb0c8';x.font='400 16px Inter, "IBM Plex Sans Thai", sans-serif';x.fillText(mmss(sum(list[k].h))+' นาที',cx+pw-70,cy+20);x.drawImage(s,cx,cy+30);});
   c.toBlob(b=>{if(b)window.sharkSave?.('SharkCourt-'+mode+'-heatmap-'+fname(T.name)+'.png',b,'บันทึกภาพ Heatmap แล้ว');},'image/png');
   note('สร้างภาพ Heatmap แล้ว · ทีม + '+list.length+' คน');
  }
  // One position frame from the Live page (team 0 = A, 1 = B): players are matched to slots by shirt number.
  function addHeat(f){
   if(!f?.players?.length)return;
   for(const p of f.players){const t=p.team===1?1:0,cx=Math.floor(p.x/CELL),cy=Math.floor(p.y/CELL);if(cx<0||cy<0||cx>=cols||cy>=rows)continue;const k=cy*cols+cx;
    heat.t[t][k]++;if(!p.n)continue;const i=mine.teams[t].players.findIndex(m=>m.n===String(p.n));if(i<0)continue;(heat.p[t+'-'+i]||(heat.p[t+'-'+i]=new Array(N).fill(0)))[k]++;}
   heatDirty=true;if(!heatTimer)heatTimer=setTimeout(saveHeat,3000);
  }
  function count(){const b=panel.querySelector('.mt-count b');if(b)b.textContent=mine.teams[tab].players.filter(ready).length+'/'+slots;}
  const inMt=t=>t?.closest?.('.mt');
  panel.addEventListener('click',ev=>{
   const tb=ev.target.closest?.('[data-mtab]');if(tb&&inMt(tb)){tab=+tb.dataset.mtab?1:0;msg='';repaint();return;}
   const b=ev.target.closest?.('[data-mine]');if(!b||!inMt(b))return;
   const k=b.dataset.mine,T=mine.teams[tab];
   if(k==='sync'){
    const side=tab;
    window.scAsk?.('ใช้รายชื่อ เบอร์ สีเสื้อ และชื่อทีมจาก Box Score แทนข้อมูลทีมนี้? จับคู่ตามเบอร์ก่อน แล้วใช้ช่องเดิมสำหรับผู้เล่นที่เหลือ รูปและ Heatmap จะคงอยู่ในช่อง Data เดิม',{ok:'ดึงรายชื่อ'}).then(ok=>{
     if(ok){const done=syncBox(side,'roster');msg=done?'อัปเดตจาก Box Score แล้ว':'';repaint()}
    });return;
   }
   if(k==='export')exportFile();
   else if(k==='heatpng')heatPng();
   else if(k==='heatclear'){const tb=tab;window.scAsk?.('ล้าง Heatmap ของ '+T.name+' ทั้งทีมและรายคน?',{ok:'ล้าง',danger:true}).then(ok=>{if(ok)clearHeat(tb);});}
   else if(k==='clear'){T.players[+b.dataset.i][b.dataset.side]='';save();msg='ลบรูปแล้ว';repaint();}
  });
  function clearHeat(tab){heat.t[tab]=new Array(N).fill(0);for(const key in heat.p)if(key.startsWith(tab+'-'))delete heat.p[key];heatDirty=true;saveHeat();msg='ล้าง Heatmap แล้ว';repaint();}
  panel.addEventListener('input',ev=>{
   const t=ev.target;if(!inMt(t))return;const T=mine.teams[tab];
   if(t.matches('[data-mp]')){const i=+t.dataset.mp,m=T.players[i],f=t.dataset.field;if(!m)return;
    if(f==='h'){const v=t.value.replace(/\D/g,'').slice(0,3);if(t.value!==v)t.value=v;m.h=+v>=100&&+v<=240?v:'';}
    else if(f==='n'){const v=t.value.replace(/\D/g,'').slice(0,2);if(t.value!==v)t.value=v;const dup=v&&T.players.some((p,j)=>j!==i&&p.n===v);t.setAttribute('aria-invalid',String(!!dup));if(dup){note('เบอร์ '+v+' ซ้ำในทีม · ยังไม่บันทึก');return;}m.n=v;}
    else if(f==='name')m.name=t.value.slice(0,24);
    else if(f==='marks')m.marks=t.value.slice(0,80);
    else m[f]=t.value;
    save();return;}
   if(t.matches('[data-mtname]')){T.name=t.value.slice(0,40);const s=panel.querySelector('[data-mtab="'+tab+'"]');if(s)s.lastChild.textContent=T.name||(tab?'ทีม B':'ทีม A');save();return;}
   if(t.matches('[data-mcolor]')&&hexOK(t.value)){T.color=t.value;const j=panel.querySelector('.mt-team .mt-jersey');j?.style.setProperty('--shirt',t.value);j?.style.setProperty('--num',ink(t.value));const i=panel.querySelector('[data-mtab="'+tab+'"] i');if(i)i.style.background=t.value;}
  });
  panel.addEventListener('change',ev=>{
   const t=ev.target;if(!inMt(t))return;const T=mine.teams[tab];
   if(t.matches('[data-mcolor]')){save();repaint();return;}
   if(t.matches('[data-mtname]')){T.name=t.value.trim().slice(0,40)||(tab?'ทีม B':'ทีม A');save();return;}
   if(t.matches('[data-mp]')){if(t.dataset.field==='n'){t.value=T.players[+t.dataset.mp].n;t.removeAttribute('aria-invalid');}count();return;}
   if(t.matches('[data-mphoto]')){const f=t.files?.[0],i=+t.dataset.mphoto,side=t.dataset.side;t.value='';if(!f||!T.players[i])return;
    shrink(f).then(d=>{const old=T.players[i][side];T.players[i][side]=d;if(!save()){T.players[i][side]=old;return;}msg='เพิ่มรูปแล้ว';repaint();}).catch(()=>note('เปิดรูปนี้ไม่ได้'));}
  });
  addEventListener('pagehide',saveHeat);
  return {
   html,syncBox,
   data:()=>({teams:mine.teams,heat:addHeat,flush:saveHeat}),
   backup:()=>({...mine,heat}),
   restore(data){if(!data||mine.teams.some(t=>t.players.some(p=>p.n||p.name)))return;mine=clean(data);links=[null,null];save();if(data.heat){heat=cleanHeat(data.heat);heatDirty=true;saveHeat();}}
  };
 }
 return {create};
})();
