'use strict';
// Sharkcourt 5×5 (FIBA: full court, 4 quarters, 12 players a side). Its own dashboard (#five) behind hash routes #5/<page>.
// Match logic and validation live in five-core.js (window.Five); this file renders the pages and handles input.
(()=>{
const F=window.Five,root=document.getElementById('five');
if(!F||!root)return;
const $=s=>root.querySelector(s),panel=$('#five-panel');
const TABS=['record','box','shooting','heatmap','offense','flow','compare','board','teams','history','data','live'],TOUR=['teams','history'],SIDE=['teams','history','data','live'];
const PLAYS=[['drive','Drive','เลี้ยงเจาะ'],['pnr','Pick & Roll','สกรีนแล้วม้วน'],['catch','Catch & Shoot','รับแล้วยิง'],['pull','Pull-up','เลี้ยงหยุดยิง'],['post','Post Up','โพสต์อัพ'],['cut','Cut','วิ่งตัด'],['trans','Fast Break','บุกเร็ว'],['put','Putback','เก็บรีบาวด์ยิงซ้ำ'],['other','Other','อื่น ๆ']];
const STATS=[['reb-o','OREB','รีบาวด์รุก'],['reb-d','DREB','รีบาวด์รับ'],['ast','AST','แอสซิสต์'],['stl','STL','สตีล'],['blk','BLK','บล็อก'],['tov','TOV','เสียการครอง'],['foul','FOUL','ฟาวล์'],['to','TIMEOUT','ขอเวลานอก']];
const ST={ready:'พร้อมเริ่ม',live:'กำลังแข่ง',paused:'พักเวลา',break:'จบควอเตอร์',tie:'เสมอ · ต่อเวลา',end:'หมดเวลา',final:'จบเกม'};
const ZN=Object.fromEntries(F.ZONES);
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=p=>p==null||!Number.isFinite(p)?'–':(p*100).toFixed(1).replace(/\.0$/,'')+'%';
const mmss=ms=>{const t=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');};
const store={get(k){try{return localStorage.getItem(k);}catch{return null;}},set(k,v){try{localStorage.setItem(k,v);return true;}catch{return false;}}};
const wide=window.matchMedia?.('(min-width:900px)');

// ---- state ----
let s=F.from(store.get(F.KEY)),demoGame=null,demo=false,page='',lastGame='record',lastTour='teams',storageOK=true;
let team=0,sel=null,pos=null,play='',toast='',logAll=false,lastTotal='';
const view={team:0,half:true,per:0,res:'all',range:'all',zone:'all',player:-1};
const G=()=>demo?(demoGame||(demoGame=F.demo())):s;
function save(){if(isArchived())archiveCurrent();storageOK=store.set(F.KEY,JSON.stringify(s));}

// ---- names and labels ----
const rawName=(t,g=G())=>g.teams[t].name.trim()||'ทีม '+'AB'[t];
const tn=(t,g=G())=>esc(rawName(t,g));
const kit=(t,g=G())=>g.teams[t].color;
const code=t=>'AB'[t];
const plab=(t,p,g=G())=>p==null?'ทีม':(g.teams[t].players[p].n?'#'+g.teams[t].players[p].n:code(t)+(p+1));
const pnm=(t,p,g=G())=>p==null?'':g.teams[t].players[p].name.trim();
const pfull=(t,p,g=G())=>esc(plab(t,p,g)+(pnm(t,p,g)?' '+pnm(t,p,g):''));
const shirt=c=>'<svg class="kit" viewBox="0 0 40 44" aria-hidden="true" style="color:'+c+'"><path d="M11 1.5H16Q20 8.5 24 1.5H29Q29.5 9.5 35.5 13V41Q20 43.6 4.5 41V13Q10.5 9.5 11 1.5Z" fill="currentColor"/><path d="M4.5 16Q7.5 15.5 9 18.5V41.7Q6.6 41.5 4.5 41ZM35.5 16Q32.5 15.5 31 18.5V41.7Q33.4 41.5 35.5 41Z" fill="#000" fill-opacity=".28"/><path d="M20 9.5V42.6" stroke="#000" stroke-opacity=".12" stroke-width="9"/><path d="M16 1.5Q20 8.5 24 1.5M11 1.5Q10.5 9.5 4.5 13M29 1.5Q29.5 9.5 35.5 13" stroke="#fff" stroke-width="2.1" fill="none" stroke-linecap="round"/><path d="M5 37.6Q20 40.4 35 37.6" stroke="#fff" stroke-opacity=".75" stroke-width="1.3" fill="none"/><path d="M15.5 26Q20.5 20.5 25 18.6Q22.8 22.6 24 26.2Q20.4 24.6 15.5 26Z" fill="#fff" fill-opacity=".85"/><path d="M11 1.5H16Q20 8.5 24 1.5H29Q29.5 9.5 35.5 13V41Q20 43.6 4.5 41V13Q10.5 9.5 11 1.5Z" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1" stroke-linejoin="round"/></svg>';
const title=(label,desc,controls='')=>{const [en,th]=label.split('|');return '<div class="panel-head"><div><h2>'+en+(th?'<span class="th-sub">'+th+'</span>':'')+'</h2><p class="muted">'+desc+'</p></div>'+controls+'</div>';};
const choice=(key,items,cur,label='ตัวเลือก')=>'<div class="choices" role="group" aria-label="'+label+'">'+items.map(([k,l])=>'<button type="button" data-'+key+'="'+k+'" aria-pressed="'+(String(cur)===String(k))+'">'+l+'</button>').join('')+'</div>';
const teamChoice=()=>choice('vteam',[0,1].map(t=>[t,shirt(kit(t))+tn(t)]),view.team,'เลือกทีม');
function evText(e,g=G()){
 switch(e.t){
  case 'shot':return [ZN[e.zone]||(e.worth+'PT'),e.made?'ลง +'+e.worth:'ไม่ลง'];
  case 'ft':return ['ลูกโทษ · FT',e.made?'ลง +1':'ไม่ลง'];
  case 'reb':return [e.off?'รีบาวด์รุก · OREB':'รีบาวด์รับ · DREB',''];
  case 'ast':return ['แอสซิสต์ · AST',''];
  case 'stl':return ['สตีล · STL',''];
  case 'blk':return ['บล็อก · BLK',''];
  case 'tov':return ['เสียการครอง · TOV',''];
  case 'foul':return ['ฟาวล์ · FOUL',e.p==null?'ฟาวล์ทีม':'PF '+F.pf(g,e.team,e.p)];
  case 'to':return ['ขอเวลานอก · TIMEOUT',''];
 }
 return ['',''];
}
const describe=e=>{if(!e)return '';const [a,b]=evText(e);return a+(b?' · '+b:'');};
const evClock=(e,g=G())=>F.periodLabel(e.per)+' '+mmss(F.plen(g,e.per)-e.at*1000);

// ---- clock text ----
const status=()=>demo?'final':F.status(s);
const clockText=()=>demo?'00:00':mmss(F.remaining(s));
function stateText(){
 if(demo)return 'FINAL · DEMO';
 const st=F.status(s),p=F.periodLabel(s.period);
 return st==='break'?'จบ '+p:st==='final'?'จบเกม':p+' · '+ST[st];
}

// ---- court drawing (full court 280×150, or one half folded: 150 wide, basket at the top) ----
const CDEF={floor:'maple',paint:'blue',logo:true,back:true};
function cprefs(){try{const c=JSON.parse(store.get('sc-prefs-v1')||'{}').court||{};return {...CDEF,...c,logo:c.logo!==false,back:c.back!==false};}catch{return {...CDEF};}}
const WOOD=['#d8b07a','#d0a56b','#ddb680','#d6ad74','#e1bb86','#dcb47d','#d2a86f','#e3c08c'];
const PLANKS=(()=>{let o='';for(let r=0;r<6;r++){const y=r*2,cut=[0,(r*37+11)%60+10,(r*53+29)%50+70,120];for(let i=0;i<3;i++)o+='<rect x="'+cut[i]+'" y="'+y+'" width="'+(cut[i+1]-cut[i])+'" height="2" fill="'+WOOD[(r*3+i*5)%8]+'"/><path d="M'+cut[i]+' '+y+'v2" stroke="#a87b45" stroke-opacity=".55" stroke-width=".16"/>';o+='<path d="M0 '+y+'h120" stroke="#b58a55" stroke-opacity=".38" stroke-width=".12"/>';}return o;})();
const unfold=(X,Y,side)=>side?[280-Y,X]:[Y,150-X];
const RAYS=[22.5,67.5,112.5,157.5].map(a=>{const r=a*Math.PI/180,c=Math.cos(r),n=Math.sin(r),P=d=>[75-d*c,15.75+d*n];
 return {mid:[P(Math.min(24.5/Math.abs(c),42.25/n)),P(67.5)],three:[P(67.5),P(Math.min(75/Math.abs(c),124.25/n))]};});
const seg=(pairs,map)=>pairs.map(([a,b])=>{const p=map(a),q=map(b);return 'M'+p.map(v=>v.toFixed(1)).join(' ')+'L'+q.map(v=>v.toFixed(1)).join(' ');}).join('');
const HALF={lines:'M0 140V0H150V140ZM9 0V29.9A67.5 67.5 0 0 0 141 29.9V0M50.5 0V58H99.5V0M57 58A18 18 0 0 0 93 58M62.5 12V15.75A12.5 12.5 0 0 0 87.5 15.75V12M66 12H84M57 140A18 18 0 0 1 93 140',dash:'M57 58A18 18 0 0 1 93 58',rims:[[75,15.75]],paint:'M50.5 0V58H99.5V0ZM57 140A18 18 0 0 1 93 140Z',
 zones:seg(RAYS.map(r=>r.mid),p=>p)+seg(RAYS.map(r=>r.three),p=>p)};
const FULL={lines:'M0 0H280V150H0ZM140 0V150M0 9H29.9A67.5 67.5 0 0 1 29.9 141H0M280 9H250.1A67.5 67.5 0 0 0 250.1 141H280M0 50.5H58V99.5H0M280 50.5H222V99.5H280M58 57A18 18 0 0 1 58 93M222 57A18 18 0 0 0 222 93M12 62.5H15.75A12.5 12.5 0 0 1 15.75 87.5H12M268 62.5H264.25A12.5 12.5 0 0 0 264.25 87.5H268M12 66V84M268 66V84',
 dash:'M58 57A18 18 0 0 0 58 93M222 57A18 18 0 0 1 222 93',rims:[[15.75,75],[264.25,75]],paint:'M0 50.5H58V99.5H0ZM280 50.5H222V99.5H280Z',
 zones:[0,1].map(side=>seg(RAYS.map(r=>r.mid),p=>unfold(p[0],p[1],side))+seg(RAYS.map(r=>r.three),p=>unfold(p[0],p[1],side))).join('')};
const ANGLES=[['180°',4.5,44,-90],['45°',19,73],['90°',75,94],['45°',131,73],['180°',145.5,44,90],['180°',34,22],['45°',40,50],['90°',75,79],['45°',110,50],['180°',116,22]];
const FIN='M12 103Q51 75 89 60Q113 20 159 5Q144 27 145 44Q198 32 232 51L190 69L202 72L165 83L183 86L124 92L86 117L100 93Q53 94 12 103Z';
const HEAT=['#126aff','#00dcff','#13ed89','#ffea32','#ff8814','#ff203b'];
const HEATRGB=HEAT.map(h=>h.slice(1).match(/../g).map(v=>parseInt(v,16)));
function heatImage(points,w,h){
 if(!points.length||!document.createElement)return '';
 const S=2,Wp=w*S,Hp=h*S,dens=new Float32Array(Wp*Hp),sig=6.5*S,cut=Math.ceil(3*sig),den=2*sig*sig;let peak=0;
 for(const [x,y] of points){
  const cx=x*S,cy=y*S;
  for(let j=Math.max(0,Math.ceil(cy-cut));j<=Math.min(Hp-1,cy+cut);j++)for(let i=Math.max(0,Math.ceil(cx-cut));i<=Math.min(Wp-1,cx+cut);i++){
   const d=(i-cx)**2+(j-cy)**2;if(d>cut*cut)continue;const k=j*Wp+i;dens[k]+=Math.exp(-d/den);if(dens[k]>peak)peak=dens[k];
  }
 }
 const rgba=new Uint8ClampedArray(Wp*Hp*4),scale=Math.max(3,peak);
 for(let k=0;k<dens.length;k++){const d=dens[k];if(!d)continue;const t=Math.min(5,5*d/scale),a=Math.min(4,Math.floor(t));for(let c=0;c<3;c++)rgba[4*k+c]=HEATRGB[a][c]+(t-a)*(HEATRGB[a+1][c]-HEATRGB[a][c]);rgba[4*k+3]=255*(1-Math.exp(-2.6*d));}
 try{const cv=document.createElement('canvas');cv.width=Wp;cv.height=Hp;cv.getContext('2d').putImageData(new ImageData(rgba,Wp,Hp),0,0);
  return '<image x="0" y="0" width="'+w+'" height="'+h+'" preserveAspectRatio="none" href="'+cv.toDataURL()+'"/>';}catch{return '';}
}
const mark=(x,y,made,k)=>made?'<g class="mk made"><circle cx="'+x+'" cy="'+y+'" r="'+(3.3*k)+'" fill="#fff" stroke="#0b1f3d" stroke-width="'+(1.1*k)+'"/><circle cx="'+x+'" cy="'+y+'" r="'+(1.3*k)+'" fill="#16c172"/></g>':
 '<g class="mk miss">'+['#0b1f3d',2.7,'#ff6b7d',1.35].reduce((o,v,i,a)=>i%2?o:o+'<path d="M'+(x-2.9*k)+' '+(y-2.9*k)+'l'+(5.8*k)+' '+(5.8*k)+'m0 '+(-5.8*k)+'l'+(-5.8*k)+' '+(5.8*k)+'" stroke="'+v+'" stroke-width="'+(a[i+1]*k)+'" stroke-linecap="round"/>','')+'</g>';
function court(o){
 const cp=cprefs(),styled=!!o.styled,half=!!o.half,id=o.id||'c',back=styled&&cp.back,G2=half?HALF:FULL,W=half?150:280,H=half?140:150,m=6;
 const vb=half?[-m,back?-24:-m,W+2*m,H+2*m+(back?18:0)]:[back?-24:-m,-m,W+2*m+(back?36:0),H+2*m];
 const xy=e=>{if(!half)return [e.x,e.y];const f=F.fold(e.x,e.y);return [f.hx,f.hy];};
 const pts=(o.list||[]).map(e=>[...xy(e),e.made]);
 const band=!back?'':half?'<rect class="f-band" x="-6" y="-24" width="162" height="19"/><text class="f-bword" x="75" y="-14.5" text-anchor="middle" dominant-baseline="central">SHARKCOURT</text>':
  '<rect class="f-band" x="-24" y="-6" width="19" height="162"/><rect class="f-band" x="285" y="-6" width="19" height="162"/><text class="f-bword" transform="translate(-14.5 75) rotate(-90)" text-anchor="middle" dominant-baseline="central">SHARKCOURT</text><text class="f-bword" transform="translate(294.5 75) rotate(90)" text-anchor="middle" dominant-baseline="central">SHARKCOURT</text>';
 const logo=styled&&cp.logo&&!half?'<path class="f-logo" transform="translate(140 76) scale(.13) translate(-122 -61)" d="'+FIN+'"/>':'';
 const labels=o.labels&&half?'<g class="f-angle">'+ANGLES.map(([t,x,y,r])=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central"'+(r?' transform="rotate('+r+' '+x+' '+y+')"':'')+'>'+t+'</text>').join('')+'</g>':'';
 const k=half?.9:1;
 return '<svg class="fcourt'+(styled?' styled':'')+(half?' half':' full')+(o.cls?' '+o.cls:'')+'" data-heat="'+!!o.heat+'" viewBox="'+vb.join(' ')+'" style="aspect-ratio:'+vb[2]+'/'+vb[3]+'" role="img" aria-label="'+esc(o.label||'สนามบาสเกตบอล')+'">'+
  '<defs><clipPath id="fcl-'+id+'"><rect width="'+W+'" height="'+H+'"/></clipPath><pattern id="fpq-'+id+'" width="120" height="12" patternUnits="userSpaceOnUse"'+(half?' patternTransform="rotate(90)"':'')+'>'+PLANKS+'</pattern></defs>'+
  band+'<rect class="f-apron" x="-6" y="-6" width="'+(W+12)+'" height="'+(H+12)+'" rx="2"/><rect class="f-wood" width="'+W+'" height="'+H+'"/><rect class="f-parquet" width="'+W+'" height="'+H+'" fill="url(#fpq-'+id+')"/>'+
  '<path class="f-paint" d="'+G2.paint+'"/>'+(half?'':'<circle class="f-paint" cx="140" cy="75" r="18"/>')+logo+
  '<path class="f-zones" clip-path="url(#fcl-'+id+')" d="'+G2.zones+'"/>'+(o.heat?heatImage(pts,W,H):'')+
  '<g class="f-lines"><path d="'+G2.lines+'"/><path class="f-dash" d="'+G2.dash+'"/>'+(half?'':'<circle cx="140" cy="75" r="18"/>')+G2.rims.map(([x,y])=>'<circle class="f-rim" cx="'+x+'" cy="'+y+'" r="2.25"/>').join('')+'</g>'+labels+
  (o.heat&&!o.marks?'':'<g clip-path="url(#fcl-'+id+')">'+pts.map(([x,y,made])=>mark(x,y,made,k)).join('')+'</g>')+
  (o.sel?'<g class="pick-mark"><circle cx="'+o.sel.x+'" cy="'+o.sel.y+'" r="3.6" fill="#38c8ff" stroke="#fff" stroke-width="1.3"/></g>':'')+'</svg>';
}
const heatKey='<span class="heat-key">ยิงน้อย <span class="gradient" style="background:linear-gradient(90deg,'+HEAT.join(',')+')"></span> ยิงบ่อย</span>';

// ---- header: score strip, mini bar, tab bar ----
function head(){
 const g=G(),a=F.points(g,0),b=F.points(g,1);
 root.style.setProperty('--team-a',kit(0));root.style.setProperty('--team-b',kit(1));
 const strip=$('#five-strip');
 strip.innerHTML='<div><small>'+tn(0)+'</small><strong>'+a+'</strong></div><div class="gameclock"><small id="f-state">'+stateText()+'</small><b id="f-clock">'+clockText()+'</b></div><div><small>'+tn(1)+'</small><strong>'+b+'</strong></div>';
 const key=(demo?'d':'l')+a+':'+b;
 if(lastTotal&&lastTotal[0]===key[0]&&lastTotal!==key){const old=lastTotal.slice(1).split(':');strip.querySelectorAll('strong').forEach((el,t)=>{if(+old[t]!==[a,b][t])el.classList.add('pop');});}
 lastTotal=key;
 mini();
 $('#five-mode').textContent=demo?'กลับไปจดสถิติสด':'ดูตัวอย่างแมตช์';
 $('#five-print').hidden=demo;
 $('#five-note').innerHTML=demo?'<span>DEMO</span> แมตช์ตัวอย่าง 5×5 ไม่ปนกับข้อมูลที่คุณจด':'<span>LOCAL</span> บาส 5×5 · จดเกมด้วยตนเอง • เก็บข้อมูลในเบราว์เซอร์นี้';
}
const miniBar=$('#five-mini');let frameSeen=true;
function miniButton(){
 if(demo)return ['','',''];
 const st=F.status(s);
 if(st==='break'||st==='tie')return ['nextper','⏭','เริ่ม '+F.periodLabel(s.period+1)];
 return s.since!==null?['pause','Ⅱ','หยุดเวลา']:['start','▶','เริ่มเวลา'];
}
function mini(){
 if(!miniBar)return;
 const g=G(),[k,icon,label]=miniButton(),dis=!k||(k==='start'&&['end','final'].includes(F.status(s)));
 miniBar.innerHTML='<span class="ms-team a"><i></i><b>'+tn(0)+'</b><strong>'+F.points(g,0)+'</strong></span><span class="ms-clock"><b id="f-mclock">'+clockText()+'</b><small id="f-mstate">'+stateText()+'</small></span><span class="ms-team b"><strong>'+F.points(g,1)+'</strong><b>'+tn(1)+'</b><i></i></span>'+
  '<button type="button" class="ms-btn" data-mini="'+k+'" aria-label="'+label+'"'+(dis?' disabled':'')+'>'+icon+'</button>';
 miniShow();
}
function miniShow(){
 if(!miniBar?.classList)return;
 const on=!frameSeen&&!!page&&!root.hidden&&page!=='board'&&!SIDE.includes(page);
 miniBar.classList.toggle('on',on);miniBar.parentElement?.classList?.toggle('mini-on',on);miniBar.inert=!on;
}
const frame=$('.score-frame');
if(window.IntersectionObserver&&frame&&miniBar)new IntersectionObserver(l=>{frameSeen=l[l.length-1].isIntersecting;miniShow();},{rootMargin:'-84px 0px 0px 0px'}).observe(frame);
miniBar?.addEventListener('click',ev=>{const b=ev.target.closest?.('[data-mini]');if(!b||b.disabled||!b.dataset.mini)return;act(b.dataset.mini);});
const nav=$('#five-nav'),menu=$('#five-menu'),ink=$('#five-ink');
function edges(){const max=menu.scrollWidth-menu.clientWidth;nav.dataset.start=menu.scrollLeft>4?'no':'yes';nav.dataset.end=menu.scrollLeft<max-4?'no':'yes';}
function moveInk(smooth){
 const a=menu.querySelector('[aria-current]');if(!a){ink.style.opacity=0;return;}
 ink.style.opacity=1;ink.style.width=a.offsetWidth+'px';ink.style.transform='translateX('+a.offsetLeft+'px)';
 menu.scrollTo?.({left:a.offsetLeft-(menu.clientWidth-a.offsetWidth)/2,behavior:smooth?'smooth':'auto'});
}
menu.addEventListener('scroll',edges,{passive:true});
nav.querySelectorAll('.tab-arrow').forEach(b=>b.addEventListener('click',()=>menu.scrollBy({left:(b.classList.contains('prev')?-1:1)*menu.clientWidth*.7,behavior:'smooth'})));
menu.addEventListener('wheel',ev=>{if(Math.abs(ev.deltaY)>Math.abs(ev.deltaX)&&menu.scrollWidth>menu.clientWidth){menu.scrollLeft+=ev.deltaY;ev.preventDefault();}},{passive:false});
window.addEventListener('resize',()=>{if(!root.hidden){moveInk(false);edges();}});

// ---- Live Stats (record) ----
function teamMeta(t){
 const tf=F.teamFouls(s,t),to=F.timeouts(s,t);
 return '<em class="'+(tf>=4?'pen':'')+'">ฟาวล์ '+tf+(tf>=4?' PENALTY':'')+' · TO '+to.left+'</em>';
}
function playerGrid(){
 const g=s,list=g.teams[team].players;
 return '<div class="p-head"><b>ผู้เล่น · '+tn(team)+'</b><a href="#5/box" data-roster-link>แก้รายชื่อ →</a></div><div class="p-grid" role="group" aria-label="เลือกผู้เล่น">'+
  list.map((p,i)=>{const f=F.pf(g,team,i),blank=!p.n&&!p.name;
   return '<button type="button" class="pbtn'+(blank?' blank':'')+'" data-p="'+i+'" aria-pressed="'+(sel===i)+'"><b>'+esc(plab(team,i,g))+'</b><small>'+esc(p.name||'—')+'</small>'+(f?'<i class="pf'+(f>=5?' out':f>=4?' warn':'')+'">'+(f>=5?'OUT':f+'F')+'</i>':'')+'</button>';}).join('')+
  '<button type="button" class="pbtn pteam" data-p="team" aria-pressed="'+(sel===null)+'"><b>ทีม</b><small>Team / ไม่ระบุ</small></button></div>';
}
function dock(side){
 const st=F.status(s),running=s.since!==null;
 let start='<button type="button" data-live="start"'+(running||['end','final'].includes(st)?' disabled':'')+'><span aria-hidden="true">▶</span> '+(st==='ready'?'เริ่มเวลา':'เล่นต่อ')+'</button>';
 if(st==='break'||st==='tie')start='<button type="button" class="next-per" data-live="nextper"><span aria-hidden="true">⏭</span> เริ่ม '+F.periodLabel(s.period+1)+'</button>';
 if(st==='end')start='<button type="button" class="next-per" data-live="finish">จบเกม</button>';
 return '<div class="time-dock five-dock'+(side?' side':'')+'" data-folded="no" role="group" aria-label="ควบคุมเวลาแข่งขัน">'+start+
  '<div class="dock-clock"><b id="f-quick">'+clockText()+'</b><small role="status">'+stateText()+'</small></div>'+
  '<button type="button" data-live="pause"'+(!running?' disabled':'')+'><span aria-hidden="true">Ⅱ</span> หยุดเวลา</button></div>';
}
function recordPage(){
 if(demo)return '<section class="panel">'+title('Game Setup|ตั้งค่าเกม','สลับกลับไปที่แมตช์ของคุณเพื่อเริ่มจด')+'<button type="button" class="btn primary" data-live="back">กลับไปจดสถิติสด</button></section>';
 const st=F.status(s),side=!!wide?.matches,locked=s.ended,geo=pos?F.point(pos.x,pos.y):null,fresh=!s.events.length&&s.period===1&&s.ms===0&&s.since===null;
 const qopts=F.QLENS.map(q=>'<option value="'+q+'"'+(q===s.qlen?' selected':'')+'>'+(q/60)+' นาที'+(q===600?' (FIBA)':q===720?' (NBA)':'')+'</option>').join('');
 const setup='<section class="panel live-settings five-setup">'+title('Game Setup|ตั้งค่าเกม','ตั้งชื่อทีมแล้วเริ่มจับเวลา · ฟาวล์และขอเวลานอกจะหยุดเวลาให้อัตโนมัติ')+(side?dock(true):'')+teamOptions()+
  '<div class="settings-row"><label>ชื่อทีม A<input maxlength="40" list="f-team-list" data-fname="0" value="'+esc(s.teams[0].name)+'"></label><label>ชื่อทีม B<input maxlength="40" list="f-team-list" data-fname="1" value="'+esc(s.teams[1].name)+'"></label>'+
  '<label>เวลาต่อควอเตอร์<select data-qlen'+(fresh?'':' disabled title="เปลี่ยนได้ก่อนเริ่มเกม"')+'>'+qopts+'</select></label>'+
  '<div class="clock-controls"><button type="button" class="btn secondary" data-live="prevper"'+(s.period<=1||locked?' disabled':'')+'>‹ ช่วงก่อน</button><button type="button" class="btn secondary" data-live="skipper"'+(locked||st==='end'?' disabled':'')+'>ช่วงถัดไป ›</button><button type="button" class="btn secondary" data-live="setclock"'+(locked?' disabled':'')+'>แก้เวลา</button>'+
  (locked?'<button type="button" class="btn secondary" data-live="reopen">เปิดจดต่อ</button>':'<button type="button" class="btn secondary" data-live="finish"'+(fresh?' disabled':'')+'>จบเกม</button>')+
  '<button type="button" class="btn secondary reset-open" data-live="reset">รีเซ็ตข้อมูล</button></div></div>'+
  '<details class="rules"><summary>กติกา FIBA · Rules</summary><p class="small muted">4 ควอเตอร์ ควอเตอร์ละ 10 นาที • ถ้าเสมอหลังควอเตอร์ 4 ต่อเวลา 5 นาทีจนกว่าจะมีผู้ชนะ • ฟาวล์ทีมครบ 4 ครั้งในควอเตอร์ ฟาวล์ต่อไปเสียลูกโทษ 2 ลูก (ช่วงต่อเวลานับรวมกับควอเตอร์ 4) • ผู้เล่นฟาวล์ครบ 5 ครั้งต้องออกจากเกม • ขอเวลานอกได้ครึ่งแรก 2 ครั้ง ครึ่งหลัง 3 ครั้ง ช่วงต่อเวลาครั้งละ 1 • ในเส้นโค้ง 2 แต้ม นอกเส้นโค้ง 3 แต้ม</p></details></section>';
 const target=geo?'<strong>'+ZN[geo.zone]+'</strong><span>'+geo.worth+' แต้มถ้าลง · '+pfull(team,sel,s)+'</span>':'<strong>ยังไม่ได้เลือกจุด</strong><span>แตะสนามเพื่อเลือก · '+pfull(team,sel,s)+'</span>';
 const chips='<div class="play-pick" role="group" aria-label="การเข้าทำ (ไม่บังคับ)"><span class="play-label">การเข้าทำ <small>(ไม่บังคับ)</small></span><div class="play-chips">'+[['','ไม่ระบุ','ข้ามได้'],...PLAYS].map(([k,n,th])=>'<button type="button" data-play="'+k+'" aria-pressed="'+(play===k)+'" title="'+th+'"><b>'+n+'</b><small>'+th+'</small></button>').join('')+'</div></div>';
 const pad='<div class="stat-pad" role="group" aria-label="บันทึกสถิติอื่น">'+STATS.map(([k,en,th])=>'<button type="button" data-stat="'+k+'" class="sp-'+k+'"'+(locked?' disabled':'')+'><b>'+en+'</b><small>'+th+'</small></button>').join('')+'</div>';
 const switcher='<div class="team-switch" role="group" aria-label="เลือกทีม">'+[0,1].map(t=>'<button type="button" class="team-big" data-team="'+t+'" aria-pressed="'+(team===t)+'" style="--kit:'+kit(t)+'">'+shirt(kit(t))+'<span><small>ทีม '+code(t)+'</small><b>'+tn(t)+'</b>'+teamMeta(t)+'</span></button>').join('')+'</div>';
 const result='<div class="side-result"><div class="live-shot"><div class="shot-target">'+target+'</div></div>'+
  '<div class="choices shot-buttons"><button type="button" class="made" data-live="made"'+(locked||!geo?' disabled':'')+'>ยิงลง</button><button type="button" data-live="missed"'+(locked||!geo?' disabled':'')+'>ยิงไม่ลง</button><button type="button" data-live="clear"'+(!geo?' disabled':'')+'>ล้างจุด</button></div>'+
  '<div class="record-controls"><div class="choices ft-row"><button type="button" data-live="ftmade"'+(locked?' disabled':'')+'>FT ลง +1</button><button type="button" data-live="ftmiss"'+(locked?' disabled':'')+'>FT ไม่ลง</button></div></div></div>';
 return (side?'':dock(false))+setup+
  '<div class="record-stack"><section class="panel record-panel five-rec"><div class="record-top"><div class="record-court">'+
  '<div class="tap-court f-tap" id="f-tap" tabindex="0" aria-label="แตะตำแหน่งยิงบนสนามเต็ม หรือใช้ปุ่มลูกศร">'+court({list:s.events.filter(e=>e.t==='shot'&&e.team===team),styled:true,id:'in',sel:pos,label:'สนามเต็ม แตะตำแหน่งที่ยิง'})+'</div>'+
  '<div class="court-key five-key"><span>ในเส้นโค้ง 2 แต้ม</span><span>นอกเส้นโค้ง 3 แต้ม</span><small>แตะฝั่งแป้นที่ทีมยิง · จุดบนสนามแสดงเฉพาะ '+tn(team)+'</small></div>'+
  pad+chips+'</div><aside class="record-side">'+switcher+playerGrid()+result+'</aside></div>'+
  '<p id="f-toast" class="small feedback" role="status">'+(locked?'เกมจบแล้ว · กด "เปิดจดต่อ" ถ้าต้องการแก้ไขหรือเพิ่มรายการ':toast?esc(toast)+(s.events.length?' <button type="button" class="tiny" data-live="undo">ย้อน</button>':''):'เลือกทีม ผู้เล่น แล้วแตะสนามหรือกดปุ่มสถิติ')+'</p></section>'+
  '<aside class="panel record-log"><div class="section-line"><h3>Play Log<span class="th-sub">รายการที่จด · '+s.events.length+'</span></h3><button type="button" class="tiny" data-live="undo"'+(!s.events.length?' disabled':'')+'>ย้อนรายการล่าสุด</button></div><div class="event-log">'+logTable()+'</div>'+
  (s.events.length>40?'<button type="button" class="tiny log-more" data-live="logall">'+(logAll?'แสดงเฉพาะ 40 รายการล่าสุด':'แสดงทั้งหมด '+s.events.length+' รายการ')+'</button>':'')+
  '<p class="small muted">'+(storageOK?'บันทึกอัตโนมัติในเบราว์เซอร์นี้ ไม่มีการส่งข้ามเครื่อง':'เครื่องนี้ไม่อนุญาตให้เก็บข้อมูลถาวร อย่ารีเฟรชก่อนออกรายงาน')+'</p></aside></div>';
}
function playerSelect(e){
 return '<select class="assign" data-assign="'+e.id+'" aria-label="ผู้เล่นของรายการ '+e.id+'">'+[null,...s.teams[e.team].players.map((_,i)=>i)].map(p=>'<option value="'+(p??'team')+'"'+(e.p===p?' selected':'')+'>'+pfull(e.team,p,s)+'</option>').join('')+'</select>';
}
function logTable(){
 const list=s.events.slice().reverse(),cut=logAll?list:list.slice(0,40);
 if(!list.length)return '<p class="muted">ยังไม่มีรายการในแมตช์นี้</p>';
 return '<table class="table f-log"><thead><tr><th>เวลา</th><th>ทีม · ผู้เล่น</th><th>รายการ</th><th></th></tr></thead><tbody>'+cut.map(e=>{const [a,b]=evText(e,s);
  return '<tr class="ev-'+e.t+(e.made?' ok':'')+'"><td>'+F.periodLabel(e.per)+'<br><small>'+mmss(F.plen(s,e.per)-e.at*1000)+'</small></td><td><i class="tdot" style="--kit:'+kit(e.team,s)+'"></i>'+tn(e.team,s)+(e.t==='to'?'':'<br>'+playerSelect(e))+'</td><td>'+a+(b?'<br><small>'+b+'</small>':'')+'</td><td><button type="button" class="tiny" data-live="remove" data-id="'+e.id+'" aria-label="ลบรายการ '+e.id+'">ลบ</button></td></tr>';}).join('')+'</tbody></table>';
}
function done(e){
 const who=e.t==='to'||e.p===null?'':' · '+plab(e.team,e.p,s)+(pnm(e.team,e.p,s)?' '+pnm(e.team,e.p,s):'');
 return rawName(e.team,s)+who+' • '+describe(e);
}
function act(kind,el){
 if(kind==='back'){setDemo(false);return;}
 if(demo)return;
 const now=Date.now();
 if(kind==='start'||kind==='pause'){if((kind==='start')!==(s.since===null))return;F.toggle(s,now);}
 else if(kind==='nextper'){if(F.next(s,now))toast='เริ่ม '+F.periodLabel(s.period)+' · กด "เริ่มเวลา" เมื่อเกมเริ่ม';}
 else if(kind==='skipper'){
  if(s.since!==null)F.toggle(s,now);
  const st=F.status(s,now);
  if(st==='end'){toast='หมดเวลาแล้วและคะแนนไม่เสมอ กด "จบเกม" เพื่อปิดเกม';}
  else{
   const nx=s.period>=F.PERIODS?'ช่วงต่อเวลา':'ควอเตอร์ '+(s.period+1);
   if(!['break','tie'].includes(st)&&!(window.scGate||((k,m)=>window.confirm(m)))('skipper','ข้ามไป'+nx+'? เวลาที่เหลือของ '+F.periodLabel(s.period)+' จะถูกตั้งเป็น 0',()=>act(kind,el),{ok:'ข้ามไป'}))return;
   F.setClock(s,0,now);
   toast=F.next(s,now)?'ไปที่ '+F.periodLabel(s.period)+' แล้ว':'จบควอเตอร์ 4 แล้ว คะแนนไม่เสมอ กด "จบเกม" เพื่อปิดเกม';
  }
 }
 else if(kind==='prevper'){if(!(window.scGate||((k,m)=>window.confirm(m)))('prevper','ย้อนกลับไป '+F.periodLabel(s.period-1)+'? รายการที่จดไว้ยังอยู่ครบ',()=>act(kind,el),{ok:'ย้อนกลับ'}))return;F.prev(s);toast='กลับไป '+F.periodLabel(s.period)+' · ใช้ปุ่ม "แก้เวลา" เพื่อตั้งเวลาที่เหลือ';}
 else if(kind==='setclock'){
  const v=window.scGate?window.scGate('setclock','เวลาที่เหลือใน '+F.periodLabel(s.period)+' (นาที:วินาที เช่น 07:30)',()=>act(kind,el),{input:mmss(F.remaining(s,now)),ok:'ตั้งเวลา'}):window.prompt('เวลาที่เหลือ',mmss(F.remaining(s,now)));
  if(v==null||v===false)return;
  const m=/^\s*(\d{1,2})(?:[:.](\d{1,2}))?\s*$/.exec(v);
  if(!m||(m[2]!==undefined&&+m[2]>59))toast='รูปแบบเวลาไม่ถูกต้อง ใช้ นาที:วินาที เช่น 07:30';
  else{F.setClock(s,+m[1]*60+(m[2]===undefined?0:+m[2]),now);toast='ตั้งเวลา '+F.periodLabel(s.period)+' เหลือ '+mmss(F.remaining(s,now));}
 }
 else if(kind==='finish'){if(!(window.scGate||((k,m)=>window.confirm(m)))('finish','จบเกมนี้และหยุดเวลา? ยังกด "เปิดจดต่อ" เพื่อแก้ไขได้',()=>act(kind,el),{ok:'จบเกม'}))return;F.finish(s,now);toast='จบเกม · '+rawName(0,s)+' '+F.points(s,0)+' : '+F.points(s,1)+' '+rawName(1,s);}
 else if(kind==='reopen'){F.reopen(s);toast='เปิดเกมให้จดต่อได้แล้ว';}
 else if(kind==='reset'){openReset();return;}
 else if(kind==='clear'){pos=null;toast='ล้างตำแหน่งแล้ว';}
 else if(kind==='logall'){logAll=!logAll;paint();return;}
 else if(kind==='undo'||kind==='remove'){
  const id=kind==='undo'?s.events.at(-1)?.id:+el.dataset.id,gone=s.events.find(e=>e.id===id);
  if(kind==='remove'&&!(window.scGate||((k,m)=>window.confirm(m)))('remove'+id,'ลบรายการนี้ออกจากสกอร์และสถิติ?\n'+done(gone),()=>act(kind,el),{ok:'ลบ',danger:true}))return;
  if(F.remove(s,id))toast='ลบแล้ว · '+done(gone);
 }
 else if(['made','missed','ftmade','ftmiss'].includes(kind)){
  const ft=kind.startsWith('ft');
  if(!ft&&!pos)toast='แตะสนามเพื่อเลือกจุดยิงก่อน';
  else{
   const e=F.push(s,ft?{t:'ft',team,p:sel,made:kind==='ftmade'}:{t:'shot',team,p:sel,x:pos.x,y:pos.y,made:kind==='made',play},now);
   if(!e)toast=s.ended?'เกมจบแล้ว กด "เปิดจดต่อ" ถ้าต้องการแก้ไข':'บันทึกไม่ได้ ตรวจตำแหน่งและสถานะเกม';
   else{toast=done(e);if(!ft){pos=null;play='';sel=null;}}
  }
 }
 save();render();
 const next=kind==='start'?'pause':kind==='pause'?'start':kind;
 panel.querySelector('[data-live="'+next+'"]:not([disabled])')?.focus({preventScroll:true});
}
const STAT_IN={'reb-o':{t:'reb',off:true},'reb-d':{t:'reb',off:false},ast:{t:'ast'},stl:{t:'stl'},blk:{t:'blk'},tov:{t:'tov'},foul:{t:'foul'},to:{t:'to'}};
function statAct(k){
 if(demo||!STAT_IN[k])return;
 const now=Date.now(),e=F.push(s,{...STAT_IN[k],team,p:sel},now);
 if(!e){toast=s.ended?'เกมจบแล้ว กด "เปิดจดต่อ" ถ้าต้องการแก้ไข':'บันทึกไม่ได้';save();render();return;}
 let note='';
 if((e.t==='foul'||e.t==='to')&&s.since!==null){F.toggle(s,now);note+=' · หยุดเวลาให้แล้ว';}
 if(e.t==='foul'){
  const n=e.p==null?0:F.pf(s,team,e.p),tf=F.teamFouls(s,team);
  if(n>=5)note+=' · ⚠ ฟาวล์ครบ 5 ต้องออกจากเกม';else if(n===4)note+=' · ⚠ ฟาวล์ 4 ครั้งแล้ว';
  note+=tf>=5?' · ฟาวล์ทีม '+tf+' คู่แข่งได้ลูกโทษ':tf===4?' · ฟาวล์ทีมครบ 4 ฟาวล์ต่อไปเสียลูกโทษ':' · ฟาวล์ทีม '+tf;
 }
 if(e.t==='to'){const t=F.timeouts(s,team);note+=t.used>t.of?' · ⚠ ใช้เวลานอกเกินสิทธิ์':' · เหลือ '+t.left+' ครั้งในช่วงนี้';}
 toast=(e.t==='foul'?rawName(team,s)+(e.p==null?' • ฟาวล์ (ไม่ระบุผู้เล่น)':' · '+plab(team,e.p,s)+(pnm(team,e.p,s)?' '+pnm(team,e.p,s):'')+' • ฟาวล์ PF '+F.pf(s,team,e.p)):done(e))+note;sel=null;save();render();
 panel.querySelector('[data-stat="'+k+'"]')?.focus({preventScroll:true});
}
function tap(ev){
 const svg=ev.target.closest?.('#f-tap svg');if(!svg)return false;
 if(demo||s.ended)return true;
 const p=svg.createSVGPoint();p.x=ev.clientX;p.y=ev.clientY;const q=p.matrixTransform(svg.getScreenCTM().inverse());
 if(!F.point(q.x,q.y))return true;
 pos={x:Math.round(Math.max(0,Math.min(F.W,q.x))*10)/10,y:Math.round(Math.max(0,Math.min(F.H,q.y))*10)/10};toast='';paint();return true;
}

// ---- shared stat helpers ----
const split=list=>{const made=list.filter(e=>e.made).length;return {made,n:list.length,pct:list.length?made/list.length:null,pts:list.reduce((a,e)=>a+(e.made?e.worth:0),0)};};
const pair=(v,l)=>'<div><strong>'+v+'</strong><small>'+l+'</small></div>';
const tile=(v,l,sub)=>'<div class="h-tile"><b>'+v+'</b><span>'+l+'</span><small>'+sub+'</small></div>';
const byPer=e=>!view.per||e.per===view.per;
const byPlayer=e=>view.player===-1||(view.player===-2?e.p===null:e.p===view.player);
const shotsOf=(t,g=G())=>g.events.filter(e=>e.t==='shot'&&e.team===t&&byPer(e)&&byPlayer(e));
const inRange=e=>view.range==='all'||(view.range==='paint'?e.zone==='paint':view.range==='3'?e.worth===3:e.worth===2);
const inRes=e=>view.res==='all'||(view.res==='made')===e.made;
const P1=p=>p==null?null:+(100*p).toFixed(1);
const ptsWhere=(list,f)=>list.reduce((a,e)=>a+((e.t==='shot'||e.t==='ft')&&e.made&&f(e)?e.worth:0),0);
const heatTint=f=>HEAT[Math.max(0,Math.min(5,Math.round(f*5)))];
function filters(o={}){
 const g=G(),t=view.team,pl=g.teams[t].players;
 const pers=[[0,'ทั้งเกม'],...F.periods(g).map(p=>[p.per,p.label])];
 const opts=pl.map((p,i)=>({i,on:p.n||p.name||g.events.some(e=>e.team===t&&e.p===i)})).filter(x=>x.on);
 const sel='<label class="f-player"><span>ผู้เล่น</span><select data-vplayer aria-label="เลือกผู้เล่น"><option value="-1">ทั้งทีม</option>'+opts.map(x=>'<option value="'+x.i+'"'+(view.player===x.i?' selected':'')+'>'+pfull(t,x.i)+'</option>').join('')+'<option value="-2"'+(view.player===-2?' selected':'')+'>ไม่ระบุผู้เล่น</option></select></label>';
 return '<div class="f-filters">'+choice('vper',pers,view.per,'ช่วงเวลา')+(o.res?choice('vres',[['all','ทุกช็อต'],['made','ยิงลง'],['missed','ยิงไม่ลง']],view.res,'ผลการยิง'):'')+
  (o.range?choice('vrange',[['all','ทุกระยะ'],['paint','ใต้แป้น'],['2','2 แต้ม'],['3','3 แต้ม']],view.range,'ระยะการยิง'):'')+sel+'</div>';
}
function zoneTable(list,pick=true){
 const rows=F.ZONES.filter(([k])=>inRange({zone:k,worth:k.startsWith('three')?3:2})).map(([k,l])=>{const x=split(list.filter(e=>e.zone===k));
  return '<tr'+(pick&&view.zone===k?' class="on"':'')+'><td>'+(pick?'<button type="button" class="zone-pick" data-vzone="'+k+'" aria-pressed="'+(view.zone===k)+'">'+l+'</button>':l)+'</td><td>'+x.made+' / '+x.n+'</td><td>'+fmt(x.pct)+'</td><td>'+x.pts+'</td></tr>';}).join('');
 return '<table class="table f-zone-t"><thead><tr><th>โซน</th><th>ลง / ยิง</th><th>FG%</th><th>แต้ม</th></tr></thead><tbody>'+rows+'</tbody></table>';
}
function playTable(list){
 return '<table class="table"><thead><tr><th>การเข้าทำ</th><th>ลง / ยิง</th><th>FG%</th><th>แต้ม</th></tr></thead><tbody>'+PLAYS.map(([k,en,th])=>{const x=split(list.filter(e=>(e.play||'other')===k));return '<tr><td>'+en+' · '+th+'</td><td>'+x.made+' / '+x.n+'</td><td>'+fmt(x.pct)+'</td><td>'+x.pts+'</td></tr>';}).join('')+'</tbody></table>';
}

// ---- Box Score and rosters ----
let boxTab='',rosterMsg='';
const boxTabNow=()=>demo?'box':boxTab||(s.events.length?'box':'roster');
const anyStat=r=>r.fga||r.fta||r.oreb||r.dreb||r.ast||r.stl||r.blk||r.tov||r.pf;
function boxTable(t,B,g=G()){
 const T=B[t],c=(m,a,p)=>'<td>'+m+'-'+a+'<small>'+fmt(p)+'</small></td>';
 const row=(label,r,cls)=>'<tr'+(cls?' class="'+cls+'"':'')+'><td class="bx-name">'+label+'</td><td><b>'+r.pts+'</b></td>'+c(r.fgm,r.fga,r.fgp)+c(r.tpm,r.tpa,r.tpp)+c(r.ftm,r.fta,r.ftp)+
  '<td>'+r.oreb+'</td><td>'+r.dreb+'</td><td><b>'+r.reb+'</b></td><td>'+r.ast+'</td><td>'+r.stl+'</td><td>'+r.blk+'</td><td>'+r.tov+'</td><td'+(/bx-(total|team)/.test(cls||'')?'':r.pf>=5?' class="pf-out"':r.pf>=4?' class="pf-warn"':'')+'>'+r.pf+'</td><td>'+r.eff+'</td></tr>';
 const rows=g.teams[t].players.map((p,i)=>({p,i,r:T.players[i]})).filter(x=>x.p.n||x.p.name||anyStat(x.r));
 return '<div class="bx-scroll"><table class="table bx"><thead><tr><th>ผู้เล่น</th><th>PTS</th><th>FG</th><th>3PT</th><th>FT</th><th title="รีบาวด์รุก">OR</th><th title="รีบาวด์รับ">DR</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TOV</th><th>PF</th><th title="ประสิทธิภาพ">EFF</th></tr></thead><tbody>'+
  (rows.length?rows.map(x=>row('<span class="bx-n">'+esc(plab(t,x.i,g))+'</span>'+esc(x.p.name||''),x.r,anyStat(x.r)?'':'dnp')).join(''):'<tr class="dnp"><td colspan="14">ยังไม่มีรายชื่อหรือสถิติผู้เล่น</td></tr>')+
  (anyStat(T.team)?row('<span class="bx-n">–</span>ทีม · ไม่ระบุผู้เล่น',T.team,'bx-team'):'')+'</tbody><tfoot>'+row('รวม · TOTAL',T.total,'bx-total')+'</tfoot></table></div>';
}
function teamLine(t,B,g=G()){
 const r=B[t].total,fx=F.factors(r,B[1-t].total),ev=g.events.filter(e=>e.team===t);
 const it=(k,v)=>'<span>'+k+' <b>'+v+'</b></span>';
 return '<p class="bx-sum">'+it('eFG%',fmt(r.efg))+it('TS%',fmt(r.ts))+it('แต้มใต้แป้น',ptsWhere(ev,e=>e.zone==='paint'))+it('แต้มบุกเร็ว',ptsWhere(ev,e=>e.play==='trans'))+it('Poss',fx.poss.toFixed(0))+it('ORtg',fx.ortg==null?'–':fx.ortg.toFixed(1))+'</p>';
}
function leaders(B){
 const cats=[['pts','PTS','แต้ม'],['reb','REB','รีบาวด์'],['ast','AST','แอสซิสต์'],['stl','STL','สตีล'],['blk','BLK','บล็อก'],['eff','EFF','ประสิทธิภาพ']];
 return '<div class="f-leaders">'+cats.map(([k,en,th])=>{
  const all=[0,1].flatMap(t=>B[t].players.map((r,p)=>({t,p,v:r[k]}))).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
  const best=all[0],tied=best?all.filter(x=>x.v===best.v).length:0;
  return '<article class="f-lead" style="--kit:'+(best?kit(best.t):'#4b5563')+'"><span>'+en+'<small>'+th+'</small></span><b>'+(best?best.v:'–')+'</b><small>'+(best?pfull(best.t,best.p)+' · '+tn(best.t)+(tied>1?' (+'+(tied-1)+')':''):'ยังไม่มีข้อมูล')+'</small></article>';
 }).join('')+'</div>';
}
function potg(B,g=G()){
 if(!demo&&!g.ended)return '';
 const rows=[0,1].flatMap(t=>B[t].players.map((r,p)=>({t,p,r}))).filter(x=>x.r.pts||x.r.reb||x.r.ast||x.r.fga||x.r.stl||x.r.blk);
 if(!rows.length)return '';
 const top=Math.max(...rows.map(x=>x.r.eff)),c=rows.filter(x=>x.r.eff===top),hi=Math.max(...c.map(x=>x.r.pts)),win=c.filter(x=>x.r.pts===hi);
 const line=r=>r.pts+' PTS · '+r.reb+' REB · '+r.ast+' AST'+(r.stl?' · '+r.stl+' STL':'')+(r.blk?' · '+r.blk+' BLK':'')+' · FG '+r.fgm+'/'+r.fga+' · EFF '+r.eff;
 return '<section class="potm"><b>★ Player of the Game'+(win.length>1?' · ร่วม':'')+'</b>'+win.map(x=>'<h3>'+shirt(kit(x.t,g))+pfull(x.t,x.p,g)+' · '+tn(x.t,g)+'</h3><div>'+line(x.r)+'</div>').join('')+
  (g.events.some(e=>e.p===null&&e.t!=='to')?'<small>เลือกจากค่า EFF สูงสุด · มีบางรายการยังไม่ระบุผู้เล่น แก้ได้ในหน้า Live Stats</small>':'<small>เลือกจากค่า EFF สูงสุด ถ้าเท่ากันดูแต้ม</small>')+'</section>';
}
function rosterEditor(){
 return '<div class="f-rosters">'+[0,1].map(t=>{
  const tm=s.teams[t],reg=findTeam(tm.name);
  return '<fieldset class="f-roster" style="--kit:'+tm.color+'"><legend>'+shirt(tm.color)+'<span>'+tn(t,s)+'</span><small>'+rosterCount(tm.players)+'/12 คน</small></legend>'+
   '<div class="f-roster-tools"><label class="kit-picker"><i class="kp-dot" aria-hidden="true"></i>สีเสื้อ<input type="color" data-fcolor="'+t+'" value="'+tm.color+'" aria-label="สีเสื้อ '+tn(t,s)+'"></label>'+
   (reg?'<button type="button" class="btn secondary" data-load="'+t+'">ดึงรายชื่อจาก Teams</button>':'')+
   '<button type="button" class="btn secondary" data-keep="'+t+'">'+(reg?'อัปเดตรายชื่อใน Teams':'บันทึกทีมนี้ลง Teams')+'</button></div>'+
   '<ol class="f-rlist">'+tm.players.map((p,i)=>'<li><span class="f-slot">'+code(t)+(i+1)+'</span><input class="f-num" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="เบอร์" data-fr="'+t+'" data-slot="'+i+'" data-field="n" value="'+esc(p.n)+'" aria-label="เบอร์เสื้อ ช่อง '+(i+1)+'">'+
    '<input class="f-pname" maxlength="24" autocomplete="off" placeholder="ชื่อผู้เล่น" data-fr="'+t+'" data-slot="'+i+'" data-field="name" value="'+esc(p.name)+'" aria-label="ชื่อผู้เล่น ช่อง '+(i+1)+'"></li>').join('')+'</ol></fieldset>';
 }).join('')+'</div><p class="small f-roster-msg" id="f-roster-msg" role="status">'+esc(rosterMsg||(storageOK?'บันทึกอัตโนมัติ · สถิติผูกกับช่องผู้เล่น เปลี่ยนเบอร์หรือชื่อได้โดยสถิติไม่หาย':'เครื่องนี้ไม่อนุญาตให้เก็บข้อมูลถาวร'))+'</p>';
}
function boxPage(){
 const g=G(),B=F.box(g),tab=boxTabNow();
 const tabs=demo?'':choice('boxtab',[['box','Box Score · สถิติ'],['roster','Roster · รายชื่อ 12 คน']],tab,'เลือกมุมมอง');
 if(tab==='roster')return '<section class="panel f-box">'+title('Roster|รายชื่อผู้เล่นทีมละ 12 คน','ใส่เบอร์ 0–99 และชื่อเล่น · ทีมที่บันทึกไว้ในเมนู Teams ดึงรายชื่อมาได้ทันที',tabs)+rosterEditor()+'</section>';
 return potg(B)+'<section class="panel f-box">'+title('Box Score|สถิติผู้เล่นทั้งสองทีม','FG = ลง-ยิง · OR/DR = รีบาวด์รุก/รับ · EFF = แต้ม+รีบาวด์+แอสซิสต์+สตีล+บล็อก − ยิงพลาด − เสียการครอง',tabs)+leaders(B)+
  [0,1].map(t=>'<div class="f-boxteam" style="--kit:'+kit(t)+'"><h3>'+shirt(kit(t))+tn(t)+'<span class="th-sub">'+B[t].total.pts+' แต้ม</span></h3>'+boxTable(t,B)+teamLine(t,B)+'</div>').join('')+
  '<p class="small muted">PF ครบ 4 ขึ้นสีเหลือง ครบ 5 ขึ้นสีแดง (ฟาวล์เอาต์) · แถว "ทีม" คือรายการที่จดโดยไม่ระบุผู้เล่น เช่น รีบาวด์ทีม</p></section>';
}

// ---- Shooting, heatmap (full court + half court) and offense ----
function shotPage(){
 const t=view.team,base=shotsOf(t),rng=base.filter(inRange),list=rng.filter(e=>view.zone==='all'||e.zone===view.zone),shown=list.filter(inRes);
 const all=split(base),two=split(base.filter(e=>e.worth===2)),three=split(base.filter(e=>e.worth===3)),efg=all.n?(all.made+.5*three.made)/all.n:null;
 const metrics='<div class="metrics f-metrics">'+pair(all.made+'/'+all.n,'FG ลง / ยิง')+pair(fmt(all.pct),'FG%')+pair(fmt(two.pct),'2PT · '+two.made+'/'+two.n)+pair(fmt(three.pct),'3PT · '+three.made+'/'+three.n)+pair(fmt(efg),'eFG%')+pair(all.pts,'แต้มจากการยิง')+'</div>';
 const tools='<div class="f-court-tools">'+choice('vhalf',[['1','ครึ่งสนาม · Half'],['0','เต็มสนาม · Full']],view.half?'1':'0','มุมมองสนาม')+(view.zone!=='all'?'<button type="button" class="chart-select zone-reset" data-vzone="all">โซน: '+ZN[view.zone]+' ✕</button>':'')+'</div>';
 return '<div class="panel-grid f-shoot"><section class="panel">'+title('Shooting|สถิติการยิง',view.half?'รวมช็อตจากทั้งสองแป้นไว้บนครึ่งสนาม มองจากฝั่งคนยิง':'ตำแหน่งจริงบนสนามเต็ม · ครึ่งแรกกับครึ่งหลังทีมยิงคนละแป้น',teamChoice())+filters({res:true,range:true})+tools+
  '<div class="f-court-wrap'+(view.half?' half':'')+'">'+court({list:shown,half:view.half,styled:true,id:'shot',labels:view.half,label:'แผนภาพการยิง '+rawName(t)})+'</div>'+
  '<div class="legend"><span><b class="key-dot">●</b> ยิงลง</span><span><b class="key-x">×</b> ยิงไม่ลง</span><span>'+shown.length+' ช็อตที่แสดง</span></div></section>'+
  '<aside class="panel"><p class="eyebrow">TEAM REPORT / '+code(t)+'</p><h3>Zone Shooting<span class="th-sub">สถิติรายโซน · '+tn(t)+'</span></h3>'+metrics+zoneTable(rng)+
  '<p class="small muted">แตะชื่อโซนเพื่อดูเฉพาะโซนนั้น · 180° มุมสนาม · 45° ปีก · 90° กลาง/หัวกะโหลก · ซ้าย/ขวามองจากคนยิง</p></aside></div>';
}
function heatPage(){
 const t=view.team,base=shotsOf(t).filter(inRes),sum=split(base),ends=[base.filter(e=>e.x<F.W/2).length,base.filter(e=>e.x>=F.W/2).length];
 const zs=F.ZONES.map(([k,l])=>({k,l,...split(base.filter(e=>e.zone===k))})).filter(z=>z.n).sort((a,b)=>b.n-a.n||b.pts-a.pts),max=zs[0]?.n||1;
 const hot=zs.length?'<ol class="h-leaders f-hot">'+zs.map((z,i)=>'<li><span class="h-rank">'+(i+1)+'</span><div><b>'+z.l+'</b><small>'+z.made+'/'+z.n+' · FG '+fmt(z.pct)+' · '+z.pts+' แต้ม</small><i class="h-bar" style="--w:'+(100*z.n/max)+'%;--kit:'+heatTint(z.n/max)+'"></i></div><strong>'+z.n+'</strong></li>').join('')+'</ol>':'<p class="muted small">ยังไม่มีช็อตตามตัวกรองนี้</p>';
 return '<section class="panel f-heat">'+title('Heatmap · Full Court|แผนที่การยิงเต็มสนาม','ตำแหน่งจริงทั้งสองแป้น · ยิ่งยิงจุดเดียวกันบ่อย สียิ่งเปลี่ยนจากฟ้าเป็นแดง',teamChoice())+filters({res:true})+
  '<div class="f-court-wrap">'+court({list:base,heat:true,id:'hfull',label:'Heatmap เต็มสนาม '+rawName(t)})+'</div>'+
  '<div class="legend">'+heatKey+'<span>แป้นซ้าย '+ends[0]+' · แป้นขวา '+ends[1]+' ช็อต</span><span>'+sum.made+'/'+sum.n+' · FG '+fmt(sum.pct)+'</span></div></section>'+
  '<div class="panel-grid f-heat2"><section class="panel">'+title('Heatmap · Half Court|รวมทั้งสองแป้นบนครึ่งสนาม','พับช็อตจากทั้งสองแป้นมาไว้ด้านเดียว ดูมุมถนัดของทีมได้ชัด')+'<div class="f-court-wrap half">'+court({list:base,half:true,heat:true,id:'hhalf',labels:true,label:'Heatmap ครึ่งสนาม '+rawName(t)})+'</div><div class="legend">'+heatKey+'</div></section>'+
  '<aside class="panel"><p class="eyebrow">HOT ZONES / '+code(t)+'</p><h3>Shot Volume<span class="th-sub">โซนที่ยิงบ่อย · '+tn(t)+'</span></h3>'+hot+'</aside></div>';
}
function offensePage(){
 const g=G(),t=view.team,list=shotsOf(t);
 const ranked=PLAYS.map(([k,en,th])=>({k,en,th,...split(list.filter(e=>(e.play||'other')===k))})).sort((a,b)=>b.pts-a.pts||b.n-a.n);
 const rows=ranked.map(x=>'<article class="offense-row'+(x.n?'':' none')+'"><div class="section-line"><div><strong>'+x.en+'</strong><small>'+x.th+'</small></div><div><strong>'+x.pts+' แต้ม</strong><small>'+x.made+'/'+x.n+' · '+fmt(x.pct)+(x.n?' · '+(x.pts/x.n).toFixed(2)+' แต้ม/ช็อต':'')+'</small></div></div><div class="offense-bar"><span style="width:'+100*(x.pct??0)+'%"></span></div></article>').join('');
 const ev=g.events.filter(e=>e.team===t&&byPer(e)&&byPlayer(e)),total=ptsWhere(ev,()=>true);
 const src=[['Paint','ใต้แป้น',ptsWhere(ev,e=>e.zone==='paint')],['Mid-range','2 แต้มนอกเขตโทษ',ptsWhere(ev,e=>e.t==='shot'&&e.worth===2&&e.zone!=='paint')],['3-Point','สามแต้ม',ptsWhere(ev,e=>e.worth===3)],['Free Throws','ลูกโทษ',ptsWhere(ev,e=>e.t==='ft')]];
 const extra=[['Fast Break','บุกเร็ว',ptsWhere(ev,e=>e.play==='trans')],['Putback','เก็บรีบาวด์ยิงซ้ำ',ptsWhere(ev,e=>e.play==='put')]];
 const team=g.events.filter(e=>e.team===t&&byPer(e)),fgm=team.filter(e=>e.t==='shot'&&e.made).length,ast=team.filter(e=>e.t==='ast').length;
 const bar=([en,th,v])=>'<div class="f-src"><div class="section-line"><div><strong>'+en+'</strong><small>'+th+'</small></div><div><strong>'+v+'</strong><small>'+(total?Math.round(100*v/total):0)+'%</small></div></div><div class="offense-bar"><span style="width:'+(total?100*v/total:0)+'%"></span></div></div>';
 return '<div class="panel-grid"><section class="panel">'+title('Offense / Play Types|เกมรุก','รูปแบบการเข้าทำที่จบด้วยการยิง พร้อมประสิทธิภาพของแต่ละแบบ',teamChoice())+filters()+'<div class="offense-list">'+rows+'</div></section>'+
  '<aside class="panel"><p class="eyebrow">TEAM REPORT / '+code(t)+'</p><h3>Scoring Sources<span class="th-sub">ที่มาของแต้ม · รวม '+total+' แต้ม</span></h3>'+src.map(bar).join('')+'<h3 class="f-sub">Situations<span class="th-sub">แต้มจากสถานการณ์</span></h3>'+extra.map(bar).join('')+
  '<div class="metrics f-metrics">'+pair(ast+' / '+fgm,'AST / FGM ทั้งทีม')+pair(fgm?Math.round(100*ast/fgm)+'%':'–','ลูกลงที่มาจากแอสซิสต์')+'</div></aside></div>';
}

// ---- Game flow: quarter scores, running score and margin ----
function timeline(g){
 const last=Math.max(F.PERIODS,g.period,...g.events.map(e=>e.per));
 const span=F.periodStart(g,last)+F.plen(g,last)/1000,lastG=Math.max(0,...g.events.map(e=>F.gtime(g,e)));
 const now=g.ended||demo?span:Math.max(lastG,F.periodStart(g,g.period)+F.elapsed(g)/1000);
 return {last,span,now:Math.min(span,now)};
}
function flowChart(g,fl,short){
 const {last,span,now}=timeline(g),tot=[F.points(g,0),F.points(g,1)],top=Math.max(20,Math.ceil(Math.max(...tot)/20)*20),base=short?172:229;
 const X=v=>48+v/span*522,Y=v=>base-v/top*(base-32);
 let o='<svg class="line-chart f-flow" viewBox="0 0 600 '+(base+38)+'" role="img" aria-label="กราฟสกอร์สะสม '+esc(rawName(0,g))+' '+tot[0]+' '+esc(rawName(1,g))+' '+tot[1]+'"><defs>'+[0,1].map(i=>'<linearGradient id="ff-fill'+i+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+kit(i,g)+'" stop-opacity=".26"/><stop offset="1" stop-color="'+kit(i,g)+'" stop-opacity="0"/></linearGradient>').join('')+'</defs>';
 for(let i=0;i<=4;i++){const v=i*top/4;o+='<path d="M48 '+Y(v)+'H570" stroke="#232933" stroke-dasharray="3 5"/><text x="40" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>';}
 for(let p=1;p<=last;p++){const a=X(F.periodStart(g,p)),b=X(F.periodStart(g,p)+F.plen(g,p)/1000);if(p>1)o+='<path d="M'+a.toFixed(1)+' 26V'+base+'" stroke="#3b4656" stroke-width="1.2"/>';o+='<text x="'+((a+b)/2).toFixed(1)+'" y="'+(base+24)+'" text-anchor="middle">'+F.periodLabel(p)+'</text>';}
 const end=X(now).toFixed(1);
 o+=[0,1].map(t=>{let d='',v=0;for(const p of fl.series.slice(1)){if(p.team!==t)continue;d+='H'+X(p.g).toFixed(1)+'V'+Y(p.sc[t]).toFixed(1);v=p.sc[t];}
  return '<path d="M48 '+base+d+'H'+end+'V'+base+'Z" fill="url(#ff-fill'+t+')"/><path d="M48 '+base+d+'H'+end+'" fill="none" stroke="'+kit(t,g)+'" stroke-width="2.6" stroke-linejoin="round"/><circle cx="'+end+'" cy="'+Y(v).toFixed(1)+'" r="4.5" fill="'+kit(t,g)+'" stroke="#fff" stroke-width="2"/><text class="sl-end" x="'+(+end+7)+'" y="'+(Y(v)+(t?13:-5)).toFixed(1)+'" fill="'+kit(t,g)+'">'+v+'</text>';}).join('');
 return o+'</svg>';
}
function marginChart(g,fl,short){
 const {span,now}=timeline(g),pts=fl.series.map(p=>({g:p.g,d:p.sc[0]-p.sc[1]})),m=Math.max(5,Math.ceil(Math.max(...pts.map(p=>Math.abs(p.d)))/5)*5),mid=short?100:128,H=short?200:250,k=short?'r':'';
 const X=v=>48+v/span*522,Y=v=>mid-v/m*(mid-32),zero=Y(0).toFixed(1);
 let d='M48 '+zero;for(const p of pts.slice(1))d+='H'+X(p.g).toFixed(1)+'V'+Y(p.d).toFixed(1);d+='H'+X(now).toFixed(1);
 const area=d+'V'+zero+'Z';
 return '<svg class="line-chart f-margin" viewBox="0 0 600 '+H+'" role="img" aria-label="กราฟผลต่างคะแนนตลอดเกม"><defs><clipPath id="fm-a'+k+'"><rect x="0" y="0" width="600" height="'+zero+'"/></clipPath><clipPath id="fm-b'+k+'"><rect x="0" y="'+zero+'" width="600" height="'+H+'"/></clipPath></defs>'+
  [m,m/2,0,-m/2,-m].map(v=>'<path d="M48 '+Y(v)+'H570" stroke="'+(v?'#232933':'#5b6678')+'"'+(v?' stroke-dasharray="3 5"':'')+'/><text x="40" y="'+(Y(v)+4)+'" text-anchor="end">'+(v>0?'+'+v:v<0?'+'+(-v):'0')+'</text>').join('')+
  '<text class="f-mlab" x="54" y="'+(Y(m)+14)+'" fill="'+kit(0,g)+'">▲ '+esc(rawName(0,g))+' นำ</text><text class="f-mlab" x="54" y="'+(Y(-m)-7)+'" fill="'+kit(1,g)+'">▼ '+esc(rawName(1,g))+' นำ</text>'+
  '<path d="'+area+'" fill="'+kit(0,g)+'" fill-opacity=".38" clip-path="url(#fm-a'+k+')"/><path d="'+area+'" fill="'+kit(1,g)+'" fill-opacity=".38" clip-path="url(#fm-b'+k+')"/><path d="'+d+'" fill="none" stroke="#e8eef8" stroke-width="1.6" stroke-linejoin="round"/></svg>';
}
function quarterTable(g){
 const P=F.periods(g),tot=[F.points(g,0),F.points(g,1)];
 return '<div class="bx-scroll"><table class="table f-qtable"><thead><tr><th>ทีม</th>'+P.map(p=>'<th>'+p.label+'</th>').join('')+'<th>รวม</th></tr></thead><tbody>'+
  [0,1].map(t=>'<tr><td class="f-qteam"><i class="tdot" style="--kit:'+kit(t,g)+'"></i>'+tn(t,g)+'</td>'+P.map(p=>'<td'+(p.pts[t]>p.pts[1-t]?' class="win"':'')+'>'+p.pts[t]+'</td>').join('')+'<td><b>'+tot[t]+'</b></td></tr>').join('')+'</tbody></table></div>';
}
function flowPage(){
 const g=G(),fl=F.flow(g),P=F.periods(g),qmax=Math.max(1,...P.flatMap(p=>p.pts));
 const legend='<div class="legend"><span style="color:'+kit(0)+'">■ '+tn(0)+'</span><span style="color:'+kit(1)+'">■ '+tn(1)+'</span></div>';
 const tiles='<div class="h-tiles f-flow-tiles">'+tile(fl.changes,'Lead changes','เปลี่ยนผู้นำ')+tile(fl.ties,'Ties','เสมอกัน')+tile(fl.big[0]+' : '+fl.big[1],'Biggest lead','นำมากสุด A : B')+tile(fl.best[0]+' : '+fl.best[1],'Best run','แต้มติดกันสูงสุด A : B')+'</div>';
 const bars='<div class="chart"><div class="momentum-bars" style="--segments:'+P.length+'">'+P.map(p=>'<div class="chart-select f-qbar"><span class="pair"><i class="bar-a" style="--value:'+100*p.pts[0]/qmax+'%"></i><i class="bar-b" style="--value:'+100*p.pts[1]/qmax+'%"></i></span><b>'+p.pts.join(' : ')+'</b><span>'+p.label+'</span></div>').join('')+'</div>'+legend+'</div>';
 return '<section class="panel">'+title('Game Flow|เกมโฟลว์ · สกอร์สะสมตลอดเกม','แกนนอนคือเวลาแข่งแบ่งตามควอเตอร์ · แกนตั้งคือแต้มสะสม')+flowChart(g,fl)+legend+tiles+'</section>'+
  '<div class="panel-grid"><section class="panel">'+title('Score Margin|ผลต่างคะแนน','เหนือเส้นกลาง '+tn(0)+' นำ · ใต้เส้น '+tn(1)+' นำ')+marginChart(g,fl)+'</section>'+
  '<aside class="panel"><h3>Quarter by Quarter<span class="th-sub">แต้มแต่ละควอเตอร์</span></h3>'+quarterTable(g)+bars+'</aside></div>';
}

// ---- Compare (duel rows, four factors) and AI coach ----
function cmpGroups(g=G()){
 const B=F.box(g),R=[B[0].total,B[1].total],X=[F.factors(R[0],R[1]),F.factors(R[1],R[0])],fl=F.flow(g);
 const ev=t=>g.events.filter(e=>e.team===t),both=f=>[0,1].map(f),two=t=>({m:R[t].fgm-R[t].tpm,a:R[t].fga-R[t].tpa});
 return [
  ['ภาพรวมเกม',[['คะแนนรวม',both(t=>R[t].pts)],['นำมากที่สุด',fl.big.slice()],['แต้มติดกันสูงสุด',fl.best.slice()]]],
  ['การยิง · ลง / ยิง',[['FG%',both(t=>P1(R[t].fgp)),{unit:'%',det:both(t=>R[t].fgm+' / '+R[t].fga)}],['2PT%',both(t=>two(t).a?P1(two(t).m/two(t).a):null),{unit:'%',det:both(t=>two(t).m+' / '+two(t).a)}],
   ['3PT%',both(t=>P1(R[t].tpp)),{unit:'%',det:both(t=>R[t].tpm+' / '+R[t].tpa)}],['FT%',both(t=>P1(R[t].ftp)),{unit:'%',det:both(t=>R[t].ftm+' / '+R[t].fta)}],['TS%',both(t=>P1(R[t].ts)),{unit:'%'}]]],
  ['ที่มาของแต้ม',[['แต้มใต้แป้น',both(t=>ptsWhere(ev(t),e=>e.zone==='paint'))],['แต้มจาก 3PT',both(t=>ptsWhere(ev(t),e=>e.worth===3))],['แต้มจากลูกโทษ',both(t=>ptsWhere(ev(t),e=>e.t==='ft'))],['แต้มบุกเร็ว',both(t=>ptsWhere(ev(t),e=>e.play==='trans'))]]],
  ['รีบาวด์และเกมรับ',[['รีบาวด์รุก',both(t=>R[t].oreb)],['รีบาวด์รับ',both(t=>R[t].dreb)],['รีบาวด์รวม',both(t=>R[t].reb)],['สตีล',both(t=>R[t].stl)],['บล็อก',both(t=>R[t].blk)]]],
  ['การครองบอล',[['แอสซิสต์',both(t=>R[t].ast)],['เสียการครอง · น้อยดีกว่า',both(t=>R[t].tov),{lower:true}],['AST / TOV',both(t=>R[t].ast||R[t].tov?+(R[t].ast/Math.max(1,R[t].tov)).toFixed(2):null)],['ฟาวล์ · น้อยดีกว่า',both(t=>R[t].pf),{lower:true}]]],
  ['Four Factors',[['eFG%',both(t=>P1(X[t].efg)),{unit:'%'}],['TOV% · น้อยดีกว่า',both(t=>P1(X[t].tov)),{unit:'%',lower:true}],['ORB% · รีบาวด์รุก',both(t=>P1(X[t].orb)),{unit:'%'}],['FT Rate · FTA/FGA',both(t=>X[t].ftr==null?null:+X[t].ftr.toFixed(2))],
   ['การครองบอล (ประมาณ)',both(t=>+X[t].poss.toFixed(1)),{none:true}],['ORtg · แต้ม/100 ครั้ง',both(t=>X[t].ortg==null?null:+X[t].ortg.toFixed(1))]]]];
}
function duelRow(label,vals,o={}){
 const valid=vals.every(v=>v!=null),best=valid&&!o.none&&vals[0]!==vals[1]?(o.lower?Math.min(...vals):Math.max(...vals)):null,max=Math.max(...vals.map(v=>v??0));
 return '<div class="duel-row">'+[0,1].map(t=>{const v=vals[t],win=best!==null&&v===best,w=v==null||!max?0:o.unit==='%'?Math.min(100,v):100*v/max;
  return '<div class="duel-side'+(win?' ahead':'')+'" style="--team:'+kit(t)+';--bar:'+w+'%"><strong>'+(win?'<span aria-label="ดีกว่า">▲</span> ':'')+(v==null?'–':v+(o.unit||''))+'</strong>'+(o.det?'<small>'+o.det[t]+'</small>':'')+'<i aria-hidden="true"></i></div>';}).join('<div>'+label+'</div>')+'</div>';
}
function comparePage(){
 return '<section class="panel duel">'+title('Team Compare|เทียบทีม','▲ แสดงทีมที่ทำได้ดีกว่าในแต่ละรายการ · รายการที่น้อยดีกว่ามีกำกับไว้ · – ยังไม่มีข้อมูล')+
  '<div class="duel-head">'+[0,1].map(t=>'<b>'+shirt(kit(t))+tn(t)+'</b>').join('<span>VS</span>')+'</div>'+
  cmpGroups().map(([h,rows])=>'<h3>'+h+'</h3>'+rows.map(([l,v,o])=>duelRow(l,v,o)).join('')).join('')+
  '<p class="small muted">Four Factors ของ Dean Oliver: eFG% ยิงมีประสิทธิภาพ · TOV% เสียบอลต่อการครองบอล · ORB% เก็บรีบาวด์รุก · FT Rate ได้ยิงลูกโทษ · การครองบอลประมาณจาก FGA − OREB + TOV + 0.44×FTA</p></section>'+aiCoach();
}
let aiSample,aiState={key:'',status:'idle',data:null,err:'',ctl:null,stale:false};
if(!window.claude?.use)aiSample=null;
else try{window.claude.use('sample')?.then?.(x=>{aiSample=x||null;if(page==='compare')paint();},()=>{aiSample=null;if(page==='compare')paint();});}catch{aiSample=null;}
function aiSummary(){
 const g=G(),B=F.box(g),fl=F.flow(g);
 return {sport:'basketball 5x5 (FIBA)',mode:demo?'demo':'live',status:demo?'final':F.status(s),quarters:F.periods(g).map(p=>p.label+' '+p.pts.join('-')),leadChanges:fl.changes,ties:fl.ties,
  teams:[0,1].map(t=>{const r=B[t].total,fx=F.factors(r,B[1-t].total),list=g.events.filter(e=>e.t==='shot'&&e.team===t),ev=g.events.filter(e=>e.team===t);
   return {name:rawName(t),points:r.pts,fieldGoals:r.fgm+'/'+r.fga+' ('+fmt(r.fgp)+')',threes:r.tpm+'/'+r.tpa+' ('+fmt(r.tpp)+')',freeThrows:r.ftm+'/'+r.fta+' ('+fmt(r.ftp)+')',
    efg:fmt(r.efg),ts:fmt(r.ts),rebounds:r.oreb+' OREB / '+r.dreb+' DREB',assists:r.ast,steals:r.stl,blocks:r.blk,turnovers:r.tov,fouls:r.pf,
    possessions:fx.poss.toFixed(1),offRating:fx.ortg==null?'-':fx.ortg.toFixed(1),tovPct:fmt(fx.tov),orbPct:fmt(fx.orb),ftRate:fx.ftr==null?'-':fx.ftr.toFixed(2),
    paintPoints:ptsWhere(ev,e=>e.zone==='paint'),fastBreakPoints:ptsWhere(ev,e=>e.play==='trans'),biggestLead:fl.big[t],bestRun:fl.best[t],
    byZone:F.ZONES.map(([k,l])=>{const x=split(list.filter(e=>e.zone===k));return x.n?l+': '+x.made+'/'+x.n:null;}).filter(Boolean),
    byPlay:PLAYS.map(([k,en])=>{const x=split(list.filter(e=>(e.play||'other')===k));return x.n?en+': '+x.made+'/'+x.n+', '+x.pts+' pts':null;}).filter(Boolean),
    players:B[t].players.map((p,i)=>({p,i})).filter(x=>anyStat(x.p)||x.p.pts).sort((a,b)=>b.p.eff-a.p.eff).slice(0,9).map(x=>plab(t,x.i)+(pnm(t,x.i)?' '+pnm(t,x.i):'')+': '+x.p.pts+' PTS, '+x.p.fgm+'/'+x.p.fga+' FG, '+x.p.reb+' REB, '+x.p.ast+' AST, '+x.p.tov+' TOV, '+x.p.pf+' PF, EFF '+x.p.eff)};
  })};
}
function aiCoach(){
 const g=G(),n=g.events.filter(e=>e.t==='shot').length,key=JSON.stringify(aiSummary());
 if(aiState.key&&aiState.key!==key&&!['loading','idle'].includes(aiState.status))aiState.stale=true;else if(aiState.key===key)aiState.stale=false;
 let body='';
 if(aiSample===null)body='<p class="ai-note">โค้ช AI ใช้ได้เมื่อเปิดหน้านี้บน claude.ai และอนุญาตให้หน้านี้ถาม Claude · ตอนนี้ยังใช้ไม่ได้ในหน้านี้</p>';
 else if(aiState.status==='loading')body='<div class="ai-loading"><span class="ai-dots"><i></i><i></i><i></i></span><b>กำลังวิเคราะห์เกม…</b><button type="button" class="ai-btn ghost" data-ai="stop">หยุด</button></div>';
 else{
  const can=n>=6&&aiSample!==undefined;
  body='<div class="ai-cta"><button type="button" class="ai-btn" data-ai="run"'+(can?'':' disabled')+'><span aria-hidden="true">✦</span> '+(aiState.status==='done'?'วิเคราะห์ใหม่':'ให้ AI วิเคราะห์เกมนี้')+'</button>'+
   (n<6?'<small class="muted">จดอย่างน้อย 6 ช็อตก่อน AI จึงจะวิเคราะห์ได้</small>':aiSample===undefined?'<small class="muted">กำลังเชื่อมต่อ…</small>':'<small class="muted">ครั้งแรกจะมีหน้าต่างขออนุญาต · ใช้โควตา Claude ของคนที่กด</small>')+'</div>';
  if(aiState.status==='error')body+='<p class="ai-note err">'+esc(aiState.err)+'</p>';
 }
 if(aiState.data&&aiState.status!=='loading'){
  const d=aiState.data,list=(h,cls,items)=>Array.isArray(items)&&items.length?'<div class="ai-list '+cls+'"><h4>'+h+'</h4><ul>'+items.slice(0,4).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'';
  if(aiState.stale)body+='<p class="ai-note">ข้อมูลเกมเปลี่ยนแล้ว กด "วิเคราะห์ใหม่" เพื่ออัปเดตคำแนะนำ</p>';
  body+=(d.summary?'<p class="ai-summary">'+esc(d.summary)+'</p>':'')+'<div class="ai-grid">'+[0,1].map(t=>{const x=(d.teams||[])[t]||{};
   return '<article class="ai-team" style="--team:'+kit(t)+'"><header>'+shirt(kit(t))+'<b>'+tn(t)+'</b></header>'+list('Strengths · ข้อดี','good',x.strengths)+list('Fix · จุดที่ต้องแก้','bad',x.weaknesses)+list('Advice · คำแนะนำ','tip',x.advice)+'</article>';}).join('')+'</div>'+
   (Array.isArray(d.keys)&&d.keys.length?'<div class="ai-keys"><h4>Key moments · จุดชี้ขาดของเกม</h4><ul>'+d.keys.slice(0,4).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'');
 }
 return '<section class="panel ai-coach">'+title('AI Coach|โค้ช AI · ข้อดี จุดที่ต้องแก้ และคำแนะนำของทั้งสองทีม','AI อ่านสถิติเกม 5×5 นี้แล้วสรุปเป็นภาษาไทย ใช้เป็นแนวทางประกอบ ไม่ใช่คำตัดสินสุดท้าย')+body+'</section>';
}
async function aiAction(b){
 const k=b.dataset.ai;
 if(k==='stop'){aiState.ctl?.abort();return;}
 if(k!=='run'||!aiSample)return;
 const sum=aiSummary(),key=JSON.stringify(sum),ctl=new AbortController();
 aiState={key,status:'loading',data:aiState.data,err:'',ctl,stale:false};paint();
 const prompt='คุณเป็นโค้ชบาสเกตบอล 5 คนมืออาชีพ วิเคราะห์สถิติเกมนี้ (กติกา FIBA: 4 ควอเตอร์ ในเส้นโค้ง 2 แต้ม นอกเส้นโค้ง 3 แต้ม ลูกโทษ 1 แต้ม) แล้วให้ข้อดี จุดที่ต้องแก้ และคำแนะนำที่ทำได้จริงกับแต่ละทีม อ้างอิงตัวเลขจากข้อมูล เช่น Four Factors รีบาวด์ เทิร์นโอเวอร์ โซนยิง รูปแบบการเข้าทำ ผู้เล่น และแต้มรายควอเตอร์ ห้ามแต่งข้อมูลที่ไม่มี ถ้าข้อมูลน้อยให้บอกตรง ๆ เขียนเป็นภาษาไทยสั้น กระชับ ประโยคละไม่เกิน 30 คำ\n\n'+
  'ตอบเป็น JSON เท่านั้น รูปแบบ {"summary":"สรุปเกม 1-2 ประโยค","teams":[{"strengths":["..."],"weaknesses":["..."],"advice":["..."]},{"strengths":[],"weaknesses":[],"advice":[]}],"keys":["จุดชี้ขาดของเกม"]} ลำดับ teams ตรงกับข้อมูล (ทีมแรก = '+rawName(0)+', ทีมที่สอง = '+rawName(1)+') แต่ละรายการ 2-3 ข้อ\n\nข้อมูลเกม:\n'+JSON.stringify(sum);
 try{
  const data=await aiSample.json(prompt,{signal:ctl.signal});
  if(aiState.ctl!==ctl)return;
  aiState={key,status:'done',data,err:'',ctl:null,stale:false};
 }catch(e){
  if(aiState.ctl!==ctl)return;
  const c=e?.code||e?.name;
  if(['not_granted','sampling_disabled','not_declared','capability_disabled'].includes(c)){aiSample=null;aiState={key:'',status:'idle',data:null,err:'',ctl:null,stale:false};}
  else aiState={key,status:'error',data:aiState.data,ctl:null,stale:false,err:c==='AbortError'||c==='aborted'?'หยุดการวิเคราะห์แล้ว':c==='rate_limited'?'ใช้งาน AI ถี่เกินไป รอสักครู่แล้วลองใหม่':'AI ตอบไม่สำเร็จ ลองกดใหม่อีกครั้ง'};
 }
 if(page==='compare')paint();
}

// ---- Scoreboard (big, black, full screen) ----
let foulFlash=-1;
const isMax=()=>!!document.body.classList?.contains?.('board-max');
function boardPage(){
 const g=G(),per=demo?F.PERIODS:s.period,st=status(),running=!demo&&s.since!==null,arrow=demo?null:s.arrow;
 const side=t=>{
  const tf=F.teamFouls(g,t,per),to=F.timeouts(g,t,per),pen=tf>=4;
  return '<div class="bd-team" style="--kit:'+kit(t)+'"><h2>'+tn(t)+'</h2><strong class="bd-score" data-d="'+String(F.points(g,t)).length+'">'+F.points(g,t)+'</strong>'+
   '<div class="bd-foul'+(pen?' bonus':'')+(foulFlash===t?' hit':'')+'"><span class="bd-foul-label">TEAM FOULS · ฟาวล์ทีม '+F.periodLabel(per)+'</span>'+
   '<button type="button" data-bfoul="'+t+'" data-d="-1" aria-label="ลบฟาวล์ล่าสุดของ '+tn(t)+'"'+(demo||!tf||s.ended?' disabled':'')+'>−</button><b>'+tf+'</b>'+
   '<button type="button" data-bfoul="'+t+'" data-d="1" aria-label="เพิ่มฟาวล์ทีม '+tn(t)+'"'+(demo||s.ended?' disabled':'')+'>+</button>'+
   '<em>'+(pen?'PENALTY · ฟาวล์ต่อไปเสียลูกโทษ 2 ลูก':'อีก '+(4-tf)+' ครั้งถึง PENALTY')+'</em></div>'+
   '<div class="bd-to"><span>TIMEOUTS · เหลือ '+to.left+'/'+to.of+'</span><span class="bd-dots" aria-hidden="true">'+Array.from({length:to.of},(_,i)=>'<i'+(i<to.left?' class="on"':'')+'></i>').join('')+'</span>'+
   (demo?'':'<button type="button" data-bto="'+t+'"'+(s.ended?' disabled':'')+'>+ ขอเวลานอก</button>')+'</div></div>';
 };
 foulFlash=-1;
 const k=miniButton()[0],clock=demo?'':k==='nextper'?'<button type="button" class="bd-clock-btn next" data-live="nextper">เริ่ม '+F.periodLabel(s.period+1)+'</button>':
  '<button type="button" class="bd-clock-btn" data-live="'+(running?'pause':'start')+'"'+(!running&&['end','final'].includes(st)?' disabled':'')+'>'+(running?'หยุดเวลา':'เริ่มเวลา')+'</button>';
 const poss=demo?'':'<div class="bd-arrow" role="group" aria-label="ลูกยืน (Alternating possession)"><button type="button" data-arrow="0" aria-pressed="'+(arrow===0)+'" aria-label="ลูกยืนเป็นของ '+tn(0)+'">◀</button><span>ลูกยืน<small>POSSESSION</small></span><button type="button" data-arrow="1" aria-pressed="'+(arrow===1)+'" aria-label="ลูกยืนเป็นของ '+tn(1)+'">▶</button></div>';
 return '<section class="board f-board" aria-label="สกอร์บอร์ด 5×5"><div class="bd-bar"><span>SHARKCOURT · 5×5 SCOREBOARD</span><button type="button" class="bd-full" data-board="full">'+(isMax()?'ออกจากเต็มจอ':'เต็มจอ')+'</button></div>'+
  '<div class="bd-grid">'+side(0)+'<div class="bd-mid"><span class="bd-per">'+(demo?'FINAL':F.periodLabel(per))+'</span><small id="fb-state">'+stateText()+'</small><b id="fb-clock">'+clockText()+'</b>'+clock+poss+'<span class="bd-vs">VS</span></div>'+side(1)+'</div></section>';
}
function full(on){
 const want=on===undefined?!isMax():on;
 document.body.classList?.toggle?.('board-max',want);
 try{if(want&&!document.fullscreenElement)panel.requestFullscreen?.().catch(()=>{});if(!want&&document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});}catch{}
 if(page==='board')paint();
}
function boardFoul(t,d){
 if(demo||s.ended)return;
 if(d>0){
  const e=F.push(s,{t:'foul',team:t,p:null});if(!e)return;
  if(s.since!==null)F.toggle(s);
  const tf=F.teamFouls(s,t);if(tf===4)foulFlash=t;
  toast=rawName(t,s)+' · ฟาวล์ทีม '+tf+(tf>=4?' · PENALTY':'')+' · หยุดเวลาให้แล้ว';
 }else{
  const last=s.events.filter(e=>e.t==='foul'&&e.team===t&&(s.period>=F.PERIODS?e.per>=F.PERIODS:e.per===s.period)).at(-1);if(!last)return;
  if(last.p!==null&&!(window.scGate||((k,m)=>window.confirm(m)))('foul'+last.id,'ลบฟาวล์ล่าสุดของ '+rawName(t,s)+'?\n'+done(last)+' ('+evClock(last,s)+')',()=>boardFoul(t,d),{ok:'ลบ',danger:true}))return;
  F.remove(s,last.id);toast='ลบฟาวล์แล้ว · '+rawName(t,s)+' ฟาวล์ทีม '+F.teamFouls(s,t);
 }
 save();render();panel.querySelector('[data-bfoul="'+t+'"][data-d="'+d+'"]:not([disabled])')?.focus({preventScroll:true});
}
function boardTimeout(t){
 if(demo||s.ended)return;
 const e=F.push(s,{t:'to',team:t});if(!e)return;
 if(s.since!==null)F.toggle(s);
 const x=F.timeouts(s,t);toast=rawName(t,s)+' ขอเวลานอก · เหลือ '+x.left+'/'+x.of+(x.used>x.of?' · ⚠ เกินสิทธิ์':'');
 save();render();panel.querySelector('[data-bto="'+t+'"]')?.focus({preventScroll:true});
}

// ---- Teams & groups registry (5×5, rosters of 12) ----
const TEAMS_KEY='shark-court-5x5-teams-v1',ARCHIVE_KEY='shark-court-5x5-archive-v1';
const PALETTE=['#2f7bff','#ff792e','#16a34a','#e5484d','#a855f7','#eab308','#06b6d4','#ec4899'];
const lid=()=>Math.random().toString(36).slice(2,9);
const hexOK=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
const rosterCount=list=>list.filter(p=>p.n||p.name).length;
let league={groups:[],teams:[]},leagueArm=null,leagueMsg='',openRoster=null;
function cleanLeague(x){
 const groups=(Array.isArray(x?.groups)?x.groups:[]).filter(g=>g&&typeof g.name==='string').map(g=>({id:typeof g.id==='string'&&g.id?g.id.slice(0,20):lid(),name:g.name.slice(0,30)}));
 const ids=new Set(groups.map(g=>g.id)),seen=new Set();
 const teams=(Array.isArray(x?.teams)?x.teams:[]).filter(t=>t&&typeof t.name==='string'&&t.name.trim()).map(t=>({id:typeof t.id==='string'&&t.id?t.id.slice(0,20):lid(),name:t.name.slice(0,40),group:ids.has(t.group)?t.group:'',color:hexOK(t.color)?t.color:PALETTE[0],players:F.roster(t.players)}))
  .filter(t=>{const k=t.name.trim().toLowerCase();if(seen.has(k))return false;seen.add(k);return true;});
 return {groups,teams};
}
function loadLeague(){try{league=cleanLeague(JSON.parse(store.get(TEAMS_KEY)||'{}'));}catch{league={groups:[],teams:[]};}}
const storeLeague=()=>store.set(TEAMS_KEY,JSON.stringify(league));
loadLeague();
const findTeam=name=>{const k=String(name||'').trim().toLowerCase();return k?league.teams.find(t=>t.name.trim().toLowerCase()===k)||null:null;};
function teamOptions(){return league.teams.length?'<datalist id="f-team-list">'+league.teams.map(t=>'<option value="'+esc(t.name)+'"></option>').join('')+'</datalist>':'';}
function nextGroupName(){for(let i=0;i<26;i++){const n='Group '+String.fromCharCode(65+i);if(!league.groups.some(g=>g.name===n))return n;}return 'Group '+(league.groups.length+1);}
const leagueNote=t=>{leagueMsg=t;const p=panel.querySelector('.h-msg');if(p)p.textContent=t;};
function teamsPage(){
 const rec=new Map(tourney(archive).standings.map(r=>[r.name.toLowerCase(),r]));
 const loose=league.teams.filter(t=>!t.group),players=league.teams.reduce((a,t)=>a+rosterCount(t.players),0),played=league.teams.filter(t=>rec.has(t.name.trim().toLowerCase())).length;
 const head='<section class="panel h-hero">'+title('Teams &amp; Groups|ทีม กลุ่ม และรายชื่อผู้เล่น 5×5','สร้างกลุ่ม เพิ่มทีม และใส่รายชื่อทีมละ 12 คนไว้ล่วงหน้า · ตอนจดเกมพิมพ์ชื่อทีมแล้วระบบดึงสีเสื้อและรายชื่อให้')+
  '<div class="h-tiles">'+tile(league.groups.length,'Groups','กลุ่มทั้งหมด')+tile(league.teams.length,'Teams','ทีมที่ลงทะเบียน')+tile(players,'Players','ผู้เล่นที่ใส่รายชื่อแล้ว')+tile(played,'With results','ทีมที่มีผลแข่งแล้ว')+'</div>'+
  '<div class="h-actions"><button class="btn primary" data-league="addgroup">+ เพิ่มกลุ่ม</button><button class="btn secondary" data-league="addteam" data-gid="">+ เพิ่มทีม (ยังไม่จัดกลุ่ม)</button></div>'+
  '<p class="h-msg small" role="status">'+esc(leagueMsg||'แตะปุ่ม "รายชื่อ" ของแต่ละทีมเพื่อใส่เบอร์และชื่อผู้เล่น · ผลแข่งดึงจากประวัติแมตช์ 5×5 เมื่อชื่อทีมตรงกัน')+'</p></section>';
 const groupOpts=sel=>'<option value=""'+(sel?'':' selected')+'>ยังไม่จัดกลุ่ม</option>'+league.groups.map(g=>'<option value="'+g.id+'"'+(g.id===sel?' selected':'')+'>'+esc(g.name)+'</option>').join('');
 const row=t=>{
  const r=rec.get(t.name.trim().toLowerCase()),df=r?r.pf-r.pa:0,open=openRoster===t.id;
  return '<li class="lg-team f5'+(open?' open':'')+'"><label class="lg-color" style="--kit:'+t.color+'" title="สีเสื้อ"><input type="color" value="'+t.color+'" data-tcolor="'+t.id+'" aria-label="สีเสื้อ '+esc(t.name)+'"></label>'+
   '<input class="lg-name" maxlength="40" value="'+esc(t.name)+'" data-tname="'+t.id+'" aria-label="ชื่อทีม">'+
   '<span class="lg-rec">'+(r?'<b>'+r.w+'–'+r.l+'</b><small class="'+(df>0?'up':df<0?'down':'')+'">'+(df>0?'+':'')+df+'</small>':'<small>ยังไม่มีผล</small>')+'</span>'+
   '<button type="button" class="lg-roster" data-league="roster" data-id="'+t.id+'" aria-expanded="'+open+'">รายชื่อ <b>'+rosterCount(t.players)+'/12</b></button>'+
   '<select data-tgroup="'+t.id+'" aria-label="ย้ายกลุ่ม">'+groupOpts(t.group)+'</select>'+
   '<button class="lg-del'+(leagueArm===t.id?' armed':'')+'" data-league="delteam" data-id="'+t.id+'" aria-label="ลบทีม">'+(leagueArm===t.id?'ยืนยันลบ':'✕')+'</button>'+
   (open?'<ol class="f-rlist lg-rlist">'+t.players.map((p,i)=>'<li><span class="f-slot">'+(i+1)+'</span><input class="f-num" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="เบอร์" data-rr="'+t.id+'" data-slot="'+i+'" data-field="n" value="'+esc(p.n)+'" aria-label="เบอร์ ผู้เล่นคนที่ '+(i+1)+'">'+
    '<input class="f-pname" maxlength="24" autocomplete="off" placeholder="ชื่อผู้เล่น" data-rr="'+t.id+'" data-slot="'+i+'" data-field="name" value="'+esc(p.name)+'" aria-label="ชื่อ ผู้เล่นคนที่ '+(i+1)+'"></li>').join('')+'</ol>':'')+'</li>';
 };
 const sortT=list=>list.slice().sort((a,b)=>{const ra=rec.get(a.name.trim().toLowerCase()),rb=rec.get(b.name.trim().toLowerCase());return (rb?.w||0)-(ra?.w||0)||((rb?rb.pf-rb.pa:0)-(ra?ra.pf-ra.pa:0));});
 const adder=gid=>'<div class="lg-add"><input maxlength="40" placeholder="ชื่อทีมใหม่" data-newteam="'+gid+'" aria-label="ชื่อทีมใหม่"><button class="btn secondary" data-league="addteam" data-gid="'+gid+'">เพิ่มทีม</button></div>';
 const card=(g,i)=>{const list=league.teams.filter(t=>t.group===g.id);
  return '<article class="lg-group" style="--accent:'+PALETTE[i%PALETTE.length]+'"><header><span class="lg-badge">'+esc((g.name.replace(/^group\s*/i,'')||'?').slice(0,2).toUpperCase())+'</span><input class="lg-gname" maxlength="30" value="'+esc(g.name)+'" data-gname="'+g.id+'" aria-label="ชื่อกลุ่ม"><small>'+list.length+' ทีม</small>'+
   '<button class="lg-del'+(leagueArm===g.id?' armed':'')+'" data-league="delgroup" data-id="'+g.id+'" aria-label="ลบกลุ่ม">'+(leagueArm===g.id?'ยืนยันลบกลุ่ม':'✕')+'</button></header>'+
   (list.length?'<ol class="lg-list">'+sortT(list).map(row).join('')+'</ol>':'<p class="lg-empty">ยังไม่มีทีมในกลุ่มนี้</p>')+adder(g.id)+'</article>';};
 const free=loose.length||!league.groups.length?'<article class="lg-group loose"><header><span class="lg-badge">–</span><h3>ยังไม่จัดกลุ่ม</h3><small>'+loose.length+' ทีม</small></header>'+(loose.length?'<ol class="lg-list">'+loose.map(row).join('')+'</ol>':'<p class="lg-empty">เพิ่มทีมไว้ก่อนแล้วค่อยจัดกลุ่มทีหลังได้</p>')+adder('')+'</article>':'';
 const empty=!league.groups.length&&!league.teams.length?'<div class="h-empty lg-start"><b>ยังไม่มีกลุ่มและทีม 5×5</b><p>เริ่มจากกด "+ เพิ่มกลุ่ม" ระบบจะตั้งชื่อ Group A, Group B ให้ แก้ชื่อได้ภายหลัง · หรือบันทึกทีมจากหน้า Box Score › Roster</p><button class="btn primary" data-league="addgroup">+ เพิ่มกลุ่มแรก</button></div>':'';
 return head+'<section class="panel">'+title('Groups|กลุ่มการแข่งขัน','แตะชื่อกลุ่มหรือชื่อทีมเพื่อแก้ไข · เลือกกลุ่มในช่องท้ายแถวเพื่อย้ายทีม')+(empty||'<div class="lg-grid f5-grid">'+league.groups.map(card).join('')+free+'</div>')+'</section>';
}

const mineMod=window.SharkMyTeam?.create({key:'shark-court-5x5-myteam-v1',slots:F.SLOTS,mode:'5x5',panel,hasNames:true,defaultColor:['#2f7bff','#ff792e'],
 box:t=>s.teams[t],
 stats:t=>F.box(s)[t].players.map(r=>[['PTS',r.pts],['FG',r.fgm+'/'+r.fga+' · '+fmt(r.fgp)],['3PT',r.tpm+'/'+r.tpa],['FT',r.ftm+'/'+r.fta],['REB',r.reb],['AST',r.ast],['STL',r.stl],['BLK',r.blk],['TOV',r.tov],['PF',r.pf],['EFF',r.eff]]),repaint:()=>paint()});
for(const t of [0,1])mineMod?.syncBox(t);
const liveMod=window.SharkLive2D?.create({mode:'5x5',panel,data:()=>mineMod?.data()});
function addTeam(gid){
 const box=panel.querySelector('[data-newteam="'+gid+'"]'),name=(box?.value||'').trim();
 if(!name){leagueMsg='พิมพ์ชื่อทีมก่อนกดเพิ่มทีม';paint();panel.querySelector('[data-newteam="'+gid+'"]')?.focus();return;}
 if(findTeam(name)){leagueMsg='มีทีมชื่อ "'+name+'" อยู่แล้ว';paint();return;}
 const t={id:lid(),name,group:gid,color:PALETTE[league.teams.length%PALETTE.length],players:F.roster([])};
 league.teams.push(t);storeLeague();openRoster=t.id;leagueMsg='เพิ่มทีม '+name+' แล้ว · ใส่รายชื่อผู้เล่นได้เลย';paint();
 panel.querySelector('[data-rr="'+t.id+'"][data-field="n"]')?.focus({preventScroll:true});
}
function leagueAction(b){
 const k=b.dataset.league,id=b.dataset.id;
 if(k==='addgroup'){const g={id:lid(),name:nextGroupName()};league.groups.push(g);storeLeague();leagueMsg='เพิ่ม '+g.name+' แล้ว';paint();panel.querySelector('[data-gname="'+g.id+'"]')?.focus({preventScroll:true});return;}
 if(k==='addteam'){
  if(!panel.querySelector('[data-newteam="'+b.dataset.gid+'"]')){const t={id:lid(),name:'ทีมใหม่ '+(league.teams.length+1),group:'',color:PALETTE[league.teams.length%PALETTE.length],players:F.roster([])};league.teams.push(t);storeLeague();openRoster=t.id;leagueMsg='เพิ่มทีมแล้ว แตะชื่อเพื่อแก้ไข';paint();return;}
  addTeam(b.dataset.gid);return;
 }
 if(k==='roster'){openRoster=openRoster===id?null:id;paint();panel.querySelector('[data-league="roster"][data-id="'+id+'"]')?.focus({preventScroll:true});return;}
 if(k==='delteam'||k==='delgroup'){
  if(leagueArm!==id){leagueArm=id;paint();clearTimeout(leagueAction.t);leagueAction.t=setTimeout(()=>{leagueArm=null;if(page==='teams')paint();},3500);return;}
  leagueArm=null;
  if(k==='delteam'){const t=league.teams.find(x=>x.id===id);league.teams=league.teams.filter(x=>x.id!==id);leagueMsg='ลบทีม '+(t?.name||'')+' แล้ว · ผลแข่งในประวัติยังอยู่';}
  else{const g=league.groups.find(x=>x.id===id);league.groups=league.groups.filter(x=>x.id!==id);league.teams.forEach(t=>{if(t.group===id)t.group='';});leagueMsg='ลบ '+(g?.name||'กลุ่ม')+' แล้ว · ทีมในกลุ่มย้ายไปยังไม่จัดกลุ่ม';}
  storeLeague();paint();
 }
}
function numberInput(el,list,i){
 const v=el.value.replace(/[^0-9]/g,'').slice(0,2);if(el.value!==v)el.value=v;
 const dup=v&&list.some((p,j)=>j!==i&&p.n===v);el.setAttribute('aria-invalid',String(!!dup));
 if(dup)return 'เบอร์ '+v+' ซ้ำในทีม · ยังไม่บันทึก';
 list[i].n=v;return '';
}
function regRosterInput(el){
 const m=league.teams.find(x=>x.id===el.dataset.rr);if(!m)return;
 const i=+el.dataset.slot;
 if(el.dataset.field==='n'){const err=numberInput(el,m.players,i);if(err){leagueNote(err);return;}}else m.players[i].name=el.value.slice(0,24);
 leagueNote(storeLeague()?'บันทึกรายชื่อ '+m.name+' แล้ว':'บันทึกไม่ได้ พื้นที่ในเบราว์เซอร์อาจเต็ม');
 const b=panel.querySelector('[data-league="roster"][data-id="'+m.id+'"] b');if(b)b.textContent=rosterCount(m.players)+'/12';
}
function rosterInput(el){
 const t=+el.dataset.fr,i=+el.dataset.slot,tm=s.teams[t],note=x=>{rosterMsg=x;const p=document.getElementById('f-roster-msg');if(p)p.textContent=x;};
 if(el.dataset.field==='n'){const err=numberInput(el,tm.players,i);if(err){note(err);return;}}else tm.players[i].name=el.value.slice(0,24);
 save();const synced=mineMod?.syncBox(t,el.dataset.field,i);note(synced===false?'พื้นที่เต็ม · บันทึก Data ไม่ได้':storageOK?'บันทึกรายชื่อแล้ว':'บันทึกไม่ได้ โปรดอย่ารีเฟรช');
 const c=el.closest('.f-roster')?.querySelector('legend small');if(c)c.textContent=rosterCount(tm.players)+'/12 คน';
}
function applyReg(t,reg){
 const tm=s.teams[t],used=s.events.some(e=>e.team===t&&e.p!==null);
 tm.name=reg.name;tm.color=reg.color;
 if(!used||!rosterCount(tm.players)){tm.players=F.roster(reg.players);mineMod?.syncBox(t,'roster');toast='ใช้ข้อมูลทีม '+reg.name+' จาก Teams · สีเสื้อและรายชื่อ '+rosterCount(reg.players)+' คน';}
 else toast='ใช้ชื่อและสีเสื้อของ '+reg.name+' · รายชื่อเดิมยังอยู่ (ดึงรายชื่อได้ที่ Box Score › Roster)';
 mineMod?.syncBox(t,'team');mineMod?.syncBox(t,'color');
}
function loadRoster(t){
 const reg=findTeam(s.teams[t].name);if(!reg||demo)return;
 if(s.events.some(e=>e.team===t&&e.p!==null)&&!(window.scGate||((k,m)=>window.confirm(m)))('roster'+t,'ดึงรายชื่อ '+reg.name+' จาก Teams?\nสถิติที่จดไว้ผูกกับช่องผู้เล่น 1–12 ช่องเดิมจะเปลี่ยนเป็นรายชื่อใหม่ตามลำดับ',()=>loadRoster(t),{ok:'ดึงรายชื่อ'}))return;
 Object.assign(s.teams[t],{name:reg.name,color:reg.color,players:F.roster(reg.players)});mineMod?.syncBox(t,'roster');
 rosterMsg='ดึงรายชื่อ '+reg.name+' แล้ว ('+rosterCount(reg.players)+' คน)';save();render();
}
function keepTeam(t){
 if(demo)return;
 const tm=s.teams[t],name=tm.name.trim();
 if(!name||/^ทีม [AB]$/.test(name)){rosterMsg='ตั้งชื่อทีมในหน้า Live Stats ก่อนบันทึกลง Teams';paint();return;}
 let reg=findTeam(name);
 if(reg)Object.assign(reg,{color:tm.color,players:F.roster(tm.players)});
 else{reg={id:lid(),name,group:'',color:tm.color,players:F.roster(tm.players)};league.teams.push(reg);}
 rosterMsg=storeLeague()?'บันทึก '+name+' ลง Teams แล้ว · นัดถัดไปพิมพ์ชื่อทีมแล้วระบบดึงสีเสื้อและรายชื่อให้':'บันทึกไม่ได้ พื้นที่ในเบราว์เซอร์อาจเต็ม';paint();
}

// ---- Match history, tournament totals and file backup ----
let archive=[],histMsg='',histArm=null;
function cleanEntry(x){
 if(!x||typeof x!=='object'||!x.match)return null;
 const m=F.from(x.match);if(!m.events.length)return null;
 const gid=typeof x.gid==='string'&&x.gid?x.gid.slice(0,40):m.gid||null;if(!gid)return null;
 m.gid=gid;m.since=null;
 return {gid,savedAt:Number.isFinite(+x.savedAt)?+x.savedAt:Date.now(),match:m};
}
function loadArchive(){try{const raw=JSON.parse(store.get(ARCHIVE_KEY)||'[]');archive=Array.isArray(raw)?raw.map(cleanEntry).filter(Boolean):[];}catch{archive=[];}}
const storeArchive=()=>store.set(ARCHIVE_KEY,JSON.stringify(archive));
loadArchive();
const newGid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function snapshot(m){const c=JSON.parse(JSON.stringify(m));if(c.since!==null){c.ms=F.elapsed(c);c.since=null;}return c;}
function isArchived(){return !!s.gid&&archive.some(a=>a.gid===s.gid);}
function archiveCurrent(){
 if(!s.events.length)return false;
 if(!s.gid)s.gid=newGid();
 const entry={gid:s.gid,savedAt:Date.now(),match:snapshot(s)},i=archive.findIndex(a=>a.gid===s.gid);
 if(i<0)archive.unshift(entry);else archive[i]=entry;
 return storeArchive();
}
function gameInfo(m){
 const names=[0,1].map(t=>m.teams[t].name.trim()||'ทีม '+'AB'[t]),pts=[0,1].map(t=>F.points(m,t)),done=m.ended;
 return {names,pts,done,B:F.box(m),win:done&&pts[0]!==pts[1]?(pts[0]>pts[1]?0:1):null,ot:m.period>F.PERIODS||m.events.some(e=>e.per>F.PERIODS)};
}
const histDate=ms=>{try{return new Date(ms).toLocaleString('th-TH',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'});}catch{return '';}};
function tourney(list){
 const teams=new Map(),people=new Map();let pts=0,fgm=0,fga=0;
 for(const {match:m} of list){
  const g=gameInfo(m);
  for(const t of [0,1]){
   const key=g.names[t].toLowerCase(),T=g.B[t].total;
   const r=teams.get(key)||{name:g.names[t],color:m.teams[t].color,gp:0,w:0,l:0,pf:0,pa:0,fgm:0,fga:0};
   r.gp++;r.pf+=g.pts[t];r.pa+=g.pts[1-t];r.fgm+=T.fgm;r.fga+=T.fga;r.color=m.teams[t].color;
   if(g.win===t)r.w++;else if(g.win===1-t)r.l++;
   teams.set(key,r);pts+=g.pts[t];fgm+=T.fgm;fga+=T.fga;
   g.B[t].players.forEach((row,i)=>{
    if(!(row.pts||row.fga||row.fta||row.oreb||row.dreb||row.ast))return;
    const p=m.teams[t].players[i],pk=key+'|'+(p.n?'n'+p.n:'s'+i);
    const x=people.get(pk)||{label:p.n?'#'+p.n:'AB'[t]+(i+1),name:'',team:g.names[t],color:m.teams[t].color,gp:0,pts:0,reb:0,ast:0,fgm:0,fga:0};
    x.gp++;x.pts+=row.pts;x.reb+=row.reb;x.ast+=row.ast;x.fgm+=row.fgm;x.fga+=row.fga;if(p.name)x.name=p.name;people.set(pk,x);
   });
  }
 }
 return {standings:[...teams.values()].sort((a,b)=>b.w-a.w||(b.pf-b.pa)-(a.pf-a.pa)||b.pf-a.pf),leaders:[...people.values()].filter(p=>p.pts>0).sort((a,b)=>b.pts-a.pts||b.fgm-a.fgm).slice(0,10),pts,pct:fga?fgm/fga:null};
}
function historyPage(){
 const games=archive.slice().sort((a,b)=>b.savedAt-a.savedAt),T=tourney(games),cur=!demo&&s.events.length?gameInfo(s):null,saved=isArchived();
 const tiles='<div class="h-tiles">'+tile(games.length,'Matches','แมตช์ 5×5 ในประวัติ')+tile(T.standings.length,'Teams','ทีมทั้งหมด')+tile(T.pts,'Points','แต้มรวมทุกเกม')+tile(fmt(T.pct),'FG%','ยิงในสนามรวม')+'</div>';
 const actions='<div class="h-actions"><button class="btn primary" data-hist="save"'+(demo||!s.events.length?' disabled':'')+'>'+(saved?'อัปเดตเกมนี้ในประวัติ':'บันทึกเกมนี้ลงประวัติ')+'</button><button class="btn secondary" data-hist="new"'+(demo?' disabled':'')+'>เริ่มเกมใหม่</button>'+
  '<span class="h-sep" aria-hidden="true"></span><button class="btn h-backup" data-hist="export">สำรองเป็นไฟล์</button><label class="btn secondary h-file">เปิดไฟล์สำรอง<input type="file" accept=".json,application/json" data-import></label></div>';
 const msg='<p class="h-msg small" role="status">'+esc(histMsg||(demo?'โหมดตัวอย่าง · ประวัติด้านล่างเป็นเกม 5×5 จริงที่บันทึกไว้ในเครื่องนี้':saved?'เกมที่เปิดอยู่บันทึกในประวัติแล้ว และจะอัปเดตให้เองทุกครั้งที่จด':'ข้อมูลเก็บในเบราว์เซอร์นี้ · กด "สำรองเป็นไฟล์" เป็นระยะเพื่อกันข้อมูลหาย'))+'</p>';
 const dot=c=>'<i class="h-dot" style="--kit:'+esc(c)+'"></i>';
 const card=e=>{const m=e.match,g=gameInfo(m),open=!demo&&s.gid===e.gid;
  const side=t=>'<div class="gc-side'+(g.win===t?' win':g.win===1-t?' lose':'')+'">'+dot(m.teams[t].color)+'<span>'+esc(g.names[t])+'</span><b>'+g.pts[t]+'</b></div>';
  return '<article class="game-card'+(open?' open':'')+'"><header><span class="gc-chip'+(g.done?' done':'')+'">'+(g.done?(g.ot?'จบ · ต่อเวลา':'จบเกม'):'ยังไม่จบ · '+F.periodLabel(m.period))+'</span><time>'+esc(histDate(e.savedAt))+'</time>'+(open?'<span class="gc-chip now">เปิดอยู่</span>':'')+'</header>'+side(0)+side(1)+
   '<p class="gc-meta">'+F.periods(m).filter(p=>p.per<=Math.max(F.PERIODS,m.period)).map(p=>p.label+' '+p.pts.join('-')).join(' · ')+'</p>'+
   '<footer><button class="btn secondary" data-hist="open" data-gid="'+esc(e.gid)+'"'+(open||demo?' disabled':'')+'>'+(open?'กำลังเปิดอยู่':'เปิดเกมนี้')+'</button><button class="btn h-del'+(histArm===e.gid?' armed':'')+'" data-hist="del" data-gid="'+esc(e.gid)+'">'+(histArm===e.gid?'แตะอีกครั้งเพื่อลบ':'ลบ')+'</button></footer></article>';};
 const draft=cur&&!saved?'<article class="game-card draft"><header><span class="gc-chip">ยังไม่บันทึก</span><time>เกมที่จดอยู่ตอนนี้</time></header>'+[0,1].map(t=>'<div class="gc-side">'+dot(s.teams[t].color)+'<span>'+esc(cur.names[t])+'</span><b>'+cur.pts[t]+'</b></div>').join('')+'<p class="gc-meta">'+s.events.length+' รายการ</p><footer><button class="btn primary" data-hist="save">บันทึกลงประวัติ</button></footer></article>':'';
 const table=T.standings.length?'<div class="bx-scroll"><table class="table h-standings"><thead><tr><th>#</th><th>ทีม</th><th>แข่ง</th><th>ชนะ</th><th>แพ้</th><th>ได้</th><th>เสีย</th><th>+/−</th><th>FG%</th></tr></thead><tbody>'+
  T.standings.map((r,i)=>{const df=r.pf-r.pa;return '<tr><td class="h-rank">'+(i+1)+'</td><td class="h-team">'+dot(r.color)+esc(r.name)+'</td><td>'+r.gp+'</td><td><b>'+r.w+'</b></td><td>'+r.l+'</td><td>'+r.pf+'</td><td>'+r.pa+'</td><td class="'+(df>0?'up':df<0?'down':'')+'">'+(df>0?'+':'')+df+'</td><td>'+fmt(r.fga?r.fgm/r.fga:null)+'</td></tr>';}).join('')+'</tbody></table></div>':'<p class="muted small">ตารางคะแนนจะขึ้นเมื่อมีเกมในประวัติ</p>';
 const top=T.leaders[0]?.pts||1;
 const lead=T.leaders.length?'<ol class="h-leaders">'+T.leaders.map((p,i)=>'<li><span class="h-rank">'+(i+1)+'</span><div><b>'+esc(p.label+(p.name?' '+p.name:''))+'</b><small>'+dot(p.color)+esc(p.team)+' · '+p.gp+' เกม · '+(p.pts/p.gp).toFixed(1)+' แต้ม/เกม · REB '+p.reb+' · AST '+p.ast+'</small><i class="h-bar" style="--w:'+(100*p.pts/top)+'%;--kit:'+esc(p.color)+'"></i></div><strong>'+p.pts+'</strong></li>').join('')+'</ol>':'<p class="muted small">ระบุผู้เล่นตอนจด แล้วรายชื่อผู้ทำแต้มสูงสุดจะขึ้นที่นี่</p>';
 return '<section class="panel h-hero">'+title('Match History|ประวัติแมตช์และสถิติทั้งรายการ 5×5','เก็บทุกเกมไว้ดูย้อนหลัง รวมสถิติทั้งทัวร์นาเมนต์ และสำรองข้อมูลเป็นไฟล์')+tiles+actions+msg+'</section>'+
  '<div class="panel-grid h-split"><section class="panel">'+title('Standings|ตารางคะแนน','เรียงตามชนะ แล้วตามแต้มได้เสีย · นับชนะ/แพ้เฉพาะเกมที่จบแล้ว')+table+'</section>'+
  '<section class="panel">'+title('Top Scorers|ผู้ทำแต้มสูงสุด','รวมทุกเกม · แยกตามทีมและเบอร์เสื้อ')+lead+'</section></div>'+
  '<section class="panel">'+title('Games|เกมทั้งหมด','ล่าสุดอยู่ก่อน · กด "เปิดเกมนี้" เพื่อดูสถิติทุกหน้าหรือจดต่อ')+(games.length||draft?'<div class="h-games">'+draft+games.map(card).join('')+'</div>':'<div class="h-empty"><b>ยังไม่มีเกม 5×5 ในประวัติ</b><p>จดเกมแล้วกด "บันทึกเกมนี้ลงประวัติ" หรือเปิดไฟล์สำรองที่เคยบันทึกไว้</p></div>')+'</section>';
}
function exportBackup(){
 if(!demo&&isArchived())archiveCurrent();
 const body={app:'sharkcourt-5x5',version:1,exportedAt:new Date().toISOString(),current:snapshot(s),archive,league,myteam:mineMod?.backup()};
 const d=new Date(),p=x=>String(x).padStart(2,'0');
 const name='SharkCourt-5x5-backup-'+d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'_'+p(d.getHours())+p(d.getMinutes())+'.json';
 window.sharkSave?.(name,new Blob([JSON.stringify(body,null,1)],{type:'application/json'}),'สำรองไฟล์แล้ว');
 histMsg='สร้างไฟล์สำรอง 5×5 · '+archive.length+' เกม · '+league.teams.length+' ทีม'+(s.events.length&&!isArchived()?' พร้อมเกมที่จดอยู่':'');paint();
}
function importBackup(file){
 if(!file)return;
 const fr=new FileReader();
 fr.onload=()=>{
  let data;try{data=JSON.parse(fr.result);}catch{histMsg='เปิดไฟล์ไม่ได้ ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Sharkcourt';paint();return;}
  if(data?.app==='sharkcourt-3x3'){histMsg='ไฟล์นี้เป็นไฟล์สำรองของโหมด 3×3 · เปิดได้ที่ 3×3 › Tournament › History';paint();return;}
  if(data?.app!=='sharkcourt-5x5'){histMsg='เปิดไฟล์ไม่ได้ ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Sharkcourt 5×5';paint();return;}
  const list=(Array.isArray(data.archive)?data.archive:[]).map(cleanEntry).filter(Boolean);
  if(data.current?.events?.length){const c=cleanEntry({gid:data.current.gid||newGid(),savedAt:Date.parse(data.exportedAt)||Date.now(),match:data.current});if(c&&!list.some(x=>x.gid===c.gid))list.push(c);}
  let teamsAdded=0;
  if(data.league){const inc=cleanLeague(data.league),map={};
   for(const g of inc.groups){let have=league.groups.find(x=>x.name.toLowerCase()===g.name.toLowerCase());if(!have){have={id:lid(),name:g.name};league.groups.push(have);}map[g.id]=have.id;}
   for(const t of inc.teams){const have=findTeam(t.name);if(have){if(!rosterCount(have.players)&&rosterCount(t.players))have.players=t.players;continue;}league.teams.push({...t,id:lid(),group:map[t.group]||''});teamsAdded++;}storeLeague();}
  mineMod?.restore(data.myteam,findTeam);
  let added=0,updated=0;
  for(const e of list){const i=archive.findIndex(a=>a.gid===e.gid);if(i<0){archive.push(e);added++;}else if(e.savedAt>archive[i].savedAt){archive[i]=e;updated++;}}
  storeArchive();
  histMsg='นำเข้าแล้ว · เพิ่ม '+added+' เกม'+(updated?' · อัปเดต '+updated+' เกม':'')+(list.length-added-updated?' · ข้าม '+(list.length-added-updated)+' เกมที่มีอยู่แล้ว':'')+(teamsAdded?' · เพิ่มทีม '+teamsAdded+' ทีม':'');paint();
 };
 fr.onerror=()=>{histMsg='อ่านไฟล์ไม่ได้';paint();};
 fr.readAsText(file);
}
function histAction(b){
 const k=b.dataset.hist,gid=b.dataset.gid;
 if(k==='export'){exportBackup();return;}
 if(k==='del'){
  if(histArm!==gid){histArm=gid;paint();clearTimeout(histAction.t);histAction.t=setTimeout(()=>{histArm=null;if(page==='history')paint();},3500);return;}
  histArm=null;archive=archive.filter(a=>a.gid!==gid);storeArchive();histMsg='ลบเกมออกจากประวัติแล้ว';paint();return;
 }
 if(demo)return;
 if(k==='save'){histMsg=archiveCurrent()?'บันทึกเกม '+rawName(0,s)+' '+F.points(s,0)+' : '+F.points(s,1)+' '+rawName(1,s)+' ลงประวัติแล้ว':'บันทึกไม่ได้ พื้นที่ในเบราว์เซอร์อาจเต็ม';save();paint();return;}
 if(k==='new'){openReset();return;}
 if(k==='open'){
  const e=archive.find(a=>a.gid===gid);if(!e)return;
  if(s.events.length)archiveCurrent();
  s=F.from(JSON.stringify(e.match));s.since=null;
  for(const side of [0,1])mineMod?.syncBox(side);
  sel=null;pos=null;play='';team=0;logAll=false;Object.assign(view,{team:0,per:0,res:'all',range:'all',zone:'all',player:-1});
  histMsg='เปิดเกม '+rawName(0,s)+' พบ '+rawName(1,s)+' แล้ว · ดูสถิติได้ทุกหน้า หรือจดต่อในหน้า Live Stats';toast='';
  save();render();
 }
}

// ---- reset dialog ----
const resetDlg=document.getElementById('five-reset');
function openReset(){
 if(demo)return;
 if(!resetDlg?.showModal){(window.scAsk?window.scAsk('รีเซ็ตข้อมูลแมตช์ 5×5 นี้? เกมจะถูกบันทึกลงประวัติก่อนล้าง',{ok:'รีเซ็ต',danger:true}):Promise.resolve(window.confirm('รีเซ็ต?'))).then(ok=>{if(ok)doReset(true,false);});return;}
 resetDlg.returnValue='cancel';
 const ra=document.getElementById('f-reset-archive'),rn=document.getElementById('f-reset-names'),sm=document.getElementById('f-reset-summary');
 if(rn)rn.checked=false;if(ra){ra.checked=true;ra.disabled=!s.events.length;}
 if(sm)sm.textContent=rawName(0,s)+' '+F.points(s,0)+' : '+F.points(s,1)+' '+rawName(1,s)+' · '+F.periodLabel(s.period)+' · '+s.events.length+' รายการ';
 resetDlg.showModal();
}
function doReset(arch,clear){
 if(arch)archiveCurrent();
 s=F.reset(s,clear);sel=null;pos=null;play='';team=0;logAll=false;boxTab='';Object.assign(view,{team:0,per:0,res:'all',range:'all',zone:'all',player:-1});
 toast='รีเซ็ตข้อมูลแล้ว พร้อมเริ่มเกมใหม่';histMsg='เริ่มเกมใหม่แล้ว · ไปที่ Live Stats เพื่อจดเกม';
 save();render();panel.querySelector('[data-live="start"]')?.focus({preventScroll:true});
}
resetDlg?.addEventListener('close',()=>{if(resetDlg.returnValue==='reset'&&!demo)doReset(!!document.getElementById('f-reset-archive')?.checked,!!document.getElementById('f-reset-names')?.checked);});
document.getElementById('f-reset-pdf')?.addEventListener('click',()=>{resetDlg.close('cancel');$('#five-print')?.click();});

// ---- PDF / print report ----
function report(){
 const g=s,B=F.box(g),fl=F.flow(g),tot=[F.points(g,0),F.points(g,1)],rep=document.getElementById('print-report');if(!rep)return;
 const side=t=>'<div class="rep-side" style="--kit:'+kit(t,g)+'">'+shirt(kit(t,g))+'<span>'+tn(t,g)+'</span><b>'+tot[t]+'</b></div>';
 const st=F.status(g),when=st==='final'?'จบเกม':(ST[st]||'')+' · '+F.periodLabel(g.period)+' เหลือ '+mmss(F.remaining(g));
 let date='';try{date=new Date().toLocaleDateString('th-TH',{day:'numeric',month:'long',year:'numeric'});}catch{}
 const cmp='<table class="table f-cmp"><thead><tr><th>รายการ</th><th>'+tn(0,g)+'</th><th>'+tn(1,g)+'</th></tr></thead><tbody>'+cmpGroups(g).map(([h,rows])=>'<tr class="grp"><td colspan="3">'+h+'</td></tr>'+rows.map(([l,v,o={}])=>{
  const best=v.every(x=>x!=null)&&!o.none&&v[0]!==v[1]?(o.lower?Math.min(...v):Math.max(...v)):null;
  return '<tr><td>'+l+'</td>'+v.map((x,t)=>'<td>'+(x==null?'–':best!==null&&x===best?'<b>'+x+(o.unit||'')+' ▲</b>':x+(o.unit||''))+(o.det?'<small>'+o.det[t]+'</small>':'')+'</td>').join('')+'</tr>';}).join('')).join('')+'</tbody></table>';
 const teamSec=[0,1].map(t=>{const list=g.events.filter(e=>e.t==='shot'&&e.team===t),sm=split(list);
  return '<section class="report-team f-rep-team"><h2>'+tn(t,g)+' · Shot Chart<span class="th-sub">'+sm.made+'/'+sm.n+' FG · '+fmt(sm.pct)+'</span></h2>'+
   '<div class="f-rep-courts"><figure class="wide"><figcaption>Heatmap เต็มสนาม · ตำแหน่งจริงทั้งสองแป้น (ฟ้า ยิงน้อย → แดง ยิงบ่อย)</figcaption>'+court({list,heat:true,id:'pf'+t})+'</figure>'+
   '<figure><figcaption>Shot chart ครึ่งสนาม · ● ลง × ไม่ลง</figcaption>'+court({list,half:true,id:'ph'+t,labels:true})+'</figure><figure><figcaption>Heatmap ครึ่งสนาม · รวมทั้งสองแป้น</figcaption>'+court({list,half:true,heat:true,id:'pk'+t})+'</figure></div>'+
   '<div class="f-rep-tables"><figure><figcaption>สถิติรายโซน</figcaption>'+zoneTable(list,false,true)+'</figure><figure><figcaption>สถิติตามการเข้าทำ</figcaption>'+playTable(list)+'</figure></div></section>';}).join('');
 const sc=[0,0],rows=g.events.slice().sort((a,b)=>F.gtime(g,a)-F.gtime(g,b)||a.id-b.id).map(e=>{if((e.t==='shot'||e.t==='ft')&&e.made)sc[e.team]+=e.worth;const [a,b]=evText(e,g);
  return '<tr'+((e.t==='shot'||e.t==='ft')&&e.made?' class="sc"':'')+'><td>'+evClock(e,g)+'</td><td><i class="tdot" style="--kit:'+kit(e.team,g)+'"></i>'+code(e.team)+(e.t==='to'?'':' · '+pfull(e.team,e.p,g))+'</td><td>'+a+(b?' · '+b:'')+'</td><td>'+sc.join('-')+'</td></tr>';});
 const head='<thead><tr><th>เวลา</th><th>ทีม · ผู้เล่น</th><th>รายการ</th><th>สกอร์</th></tr></thead>';
 let log='';for(let i=0;i<rows.length;i+=80){const part=rows.slice(i,i+80);log+='<div class="f-log-pair">'+[part.slice(0,40),part.slice(40)].filter(x=>x.length).map(x=>'<table class="table f-rep-log">'+head+'<tbody>'+x.join('')+'</tbody></table>').join('')+'</div>';}
 rep.innerHTML='<header class="rep-head"><h1>SHARK COURT / 5×5</h1><p>รายงานการแข่งขันบาสเกตบอล 5×5 • '+when+' • วันที่ออกรายงาน '+esc(date)+'</p><h2 class="rep-board">'+side(0)+'<i>:</i>'+side(1)+'</h2><p>'+F.periods(g).map(p=>p.label+' '+p.pts.join('-')).join(' · ')+' · สถิติจดด้วยคน · FG% ไม่รวมลูกโทษ</p></header>'+
  '<section><h2>Score by Quarter &amp; Game Flow<span class="th-sub">สกอร์รายควอเตอร์และเกมโฟลว์</span></h2>'+flowChart(g,fl,true)+quarterTable(g,true)+'<h3 class="f-rep-sub">Score Margin · ผลต่างคะแนนตลอดเกม</h3>'+marginChart(g,fl,true)+'</section>'+potg(B,g)+
  '<section class="player-tables f-rep-box">'+[0,1].map(t=>'<section class="player-team"><h3>'+shirt(kit(t,g))+tn(t,g)+' · Box Score · '+tot[t]+' แต้ม</h3>'+boxTable(t,B,g)+teamLine(t,B,g)+'</section>').join('')+'</section>'+
  '<section><h2>Team Comparison<span class="th-sub">เทียบทีม · Four Factors</span></h2>'+cmp+'</section>'+teamSec+
  '<section class="report-log"><h2>Play-by-Play<span class="th-sub">รายการบันทึก '+g.events.length+' รายการ</span></h2>'+(log||'<p>ยังไม่มีรายการ</p>')+'</section>';
}
function printPdf(){
 if(demo)return;
 report();const rep=document.getElementById('print-report'),btn=$('#five-print');
 if(typeof window.sharkPdf==='function')window.sharkPdf(rep,btn,{label:'Shark Court 5x5',file:'SharkCourt-5x5-report-',vars:{'--team-a':kit(0,s),'--team-b':kit(1,s)}});else window.print();
}

// ---- render, routing and input ----
function paint(){
 if(!page)return;
 if(page!=='board'&&isMax())full(false);
 document.body.classList?.toggle?.('on-board',page==='board');
 panel.innerHTML=page==='data'?(mineMod?mineMod.html():''):page==='live'?(liveMod?liveMod.html():''):page==='record'?recordPage():page==='box'?boxPage():page==='shooting'?shotPage():page==='heatmap'?heatPage():page==='offense'?offensePage():page==='flow'?flowPage():page==='compare'?comparePage():page==='board'?boardPage():page==='teams'?teamsPage():historyPage();
}
function render(){if(!page)return;head();paint();}
function setDemo(on){
 if(demo===on)return;
 demo=on;sel=null;pos=null;play='';Object.assign(view,{per:0,res:'all',range:'all',zone:'all',player:-1});
 const want=on&&page==='record'?'box':!on&&!SIDE.includes(page)&&page!=='record'?'record':page;
 if(want!==page)location.hash='5/'+want;else render();
}
let sport=store.get('sc-sport')==='5x5'?'5x5':'3x3';
const enterLink=document.querySelector('.sc-enter'),lobbySub=document.querySelector('#welcome .sc-lockup>p'),brandSmall=document.querySelector('.brand small');
function syncSport(){
 document.querySelectorAll('.sport-pick [data-sport]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.sport===sport)));
 enterLink?.setAttribute('href',sport==='5x5'?'#5/record':'#record');
 if(lobbySub)lobbySub.textContent='Basketball Analytics';
 document.getElementById('welcome')?.setAttribute('data-sport',sport);
}
function setSport(v){sport=v;store.set('sc-sport',v);syncSport();}
document.querySelectorAll('.sport-pick [data-sport]').forEach(b=>{
 b.addEventListener('click',()=>setSport(b.dataset.sport));
 b.addEventListener('keydown',ev=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(ev.key))return;ev.preventDefault();const o=b.parentElement.querySelector('[data-sport]:not([data-sport="'+b.dataset.sport+'"])');setSport(o.dataset.sport);o.focus();});
});
const SPORT3=/^#(record|player|shooting|heatmap|offense|momentum|score|compare|board|teams|history|data|live)$/;
let shown=null;
function route(){
 const h=location.hash||'',m=/^#5\/([a-z]*)$/.exec(h);
 if(!m){
  if(!root.hidden){root.hidden=true;if(isMax())full(false);if(h!=='#board')document.body.classList.remove('on-board');}
  page='';shown=null;if(brandSmall)brandSmall.textContent='Basket';document.body.dataset.sport='3x3';miniShow();
  if(SPORT3.test(h)&&sport!=='3x3')setSport('3x3');
  return;
 }
 if(!TABS.includes(m[1])){location.replace('#5/record');return;}
 const turned=m[1]!==shown;
 if(turned){view.zone='all';if(isMax())full(false);}
 page=m[1];shown=page;
 if(sport!=='5x5')setSport('5x5');
 if(brandSmall)brandSmall.textContent='Basket';document.body.dataset.sport='5x5';
 const sec=TOUR.includes(page)?'tour':page==='data'||page==='live'?page:'game';if(sec==='game')lastGame=page;else if(sec==='tour')lastTour=page;
 document.body.dataset.section=sec;
 document.querySelectorAll('.sport-switch a').forEach((a,i)=>a.setAttribute('href',(i?'#5/':'#')+({tour:'teams',data:'data',live:'live'}[sec]||'record')));
 document.querySelectorAll('.section-switch [data-section]').forEach(a=>{if(a.dataset.section===sec)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');const d=a.dataset.section;a.setAttribute('href',d==='game'?'#5/'+lastGame:d==='tour'?'#5/'+lastTour:'#5/'+d);});
 const h1=$('.desk-head h1');if(h1?.firstChild)h1.firstChild.nodeValue={tour:'Tournament Center',data:'Data Center',live:'Live AI'}[sec]||'Match Center';
 const dp=$('.desk-head h1 + p');if(dp)dp.textContent=sec==='data'?'ข้อมูลผู้เล่นทีม A และทีม B · ทีมละ 12 คน · Heatmap จากกล้อง AI':sec==='live'?'แผนที่ 2D เต็มสนาม ติดตามผู้เล่นด้วย AI · ทีมละ 5 คนในสนาม':sec==='tour'?'ทีม รายชื่อผู้เล่น กลุ่ม และประวัติการแข่งขัน 5×5':'บาส 5 คน เต็มสนาม · 4 ควอเตอร์ · ทีมละ 12 คน';
 document.getElementById('welcome').hidden=true;document.getElementById('dashboard').hidden=true;root.hidden=false;
 menu.querySelectorAll('[data-ftab]').forEach(a=>a.dataset.ftab===page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 (window.requestAnimationFrame||(f=>f()))(()=>{moveInk(true);edges();});
 render();miniShow();
 if(turned){
  panel.querySelectorAll('.panel,.board,.potm').forEach((el,i)=>el.animate?.([{opacity:0,transform:'translateY(18px) scale(.985)'},{opacity:1,transform:'none'}],{duration:520,delay:Math.min(i,5)*90,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}));
  window.scrollTo({top:0,behavior:'instant'});
 }
}
const focusOn=sel=>panel.querySelector(sel)?.focus({preventScroll:true});
panel.addEventListener('click',ev=>{
 if(tap(ev))return;
 if(ev.target.closest?.('[data-roster-link]')){boxTab='roster';return;}
 const b=ev.target.closest?.('button');if(!b||b.disabled)return;
 const d=b.dataset;
 if('live' in d){act(d.live,b);return;}
 if('stat' in d){statAct(d.stat);return;}
 if('ai' in d){aiAction(b);return;}
 if('league' in d){leagueAction(b);return;}
 if('hist' in d){histAction(b);return;}
 if('board' in d){full();return;}
 if('bfoul' in d){boardFoul(+d.bfoul,+d.d);return;}
 if('bto' in d){boardTimeout(+d.bto);return;}
 if('load' in d){loadRoster(+d.load);return;}
 if('keep' in d){keepTeam(+d.keep);return;}
 if('play' in d){play=d.play;panel.querySelectorAll('[data-play]').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));return;}
 if('arrow' in d){if(demo)return;const a=+d.arrow;s.arrow=s.arrow===a?null:a;save();paint();focusOn('[data-arrow="'+a+'"]');return;}
 if('team' in d){team=+d.team;sel=null;paint();focusOn('[data-team="'+team+'"]');return;}
 if('p' in d){sel=d.p==='team'?null:+d.p;paint();focusOn('[data-p="'+d.p+'"]');return;}
 if('boxtab' in d){boxTab=d.boxtab;rosterMsg='';paint();focusOn('[data-boxtab="'+d.boxtab+'"]');return;}
 if('vteam' in d){view.team=+d.vteam;view.player=-1;view.zone='all';}
 else if('vper' in d)view.per=+d.vper;
 else if('vres' in d)view.res=d.vres;
 else if('vrange' in d){view.range=d.vrange;view.zone='all';}
 else if('vzone' in d)view.zone=d.vzone===view.zone?'all':d.vzone;
 else if('vhalf' in d)view.half=d.vhalf==='1';
 else return;
 paint();
 const k=Object.keys(d)[0];if(k)focusOn('[data-'+k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'="'+d[k]+'"]');
});
panel.addEventListener('input',ev=>{
 const t=ev.target;
 if(t.matches?.('[data-fname]')){if(demo)return;const i=+t.dataset.fname;s.teams[i].name=t.value.slice(0,40);save();mineMod?.syncBox(i,'team');head();panel.querySelectorAll('.team-big[data-team="'+i+'"] b').forEach(x=>x.textContent=rawName(i,s));return;}
 if(t.matches?.('[data-fr]')){if(!demo)rosterInput(t);return;}
 if(t.matches?.('[data-rr]')){regRosterInput(t);return;}
 if(t.matches?.('[data-fcolor]')){if(demo||!hexOK(t.value))return;const i=+t.dataset.fcolor;s.teams[i].color=t.value;save();mineMod?.syncBox(i,'color');head();const f=t.closest('.f-roster');f?.style.setProperty('--kit',t.value);f?.querySelectorAll('.kit').forEach(x=>x.style.color=t.value);return;}
 if(t.matches?.('[data-tcolor]')){const m=league.teams.find(x=>x.id===t.dataset.tcolor);if(m&&hexOK(t.value)){m.color=t.value;t.parentElement.style.setProperty('--kit',t.value);}}
});
panel.addEventListener('change',ev=>{
 const t=ev.target;
 if(t.matches?.('[data-import]')){importBackup(t.files?.[0]);t.value='';return;}
 if(t.matches?.('[data-vplayer]')){view.player=+t.value;paint();focusOn('[data-vplayer]');return;}
 if(t.matches?.('[data-tcolor]')){storeLeague();return;}
 if(t.matches?.('[data-gname]')){const g=league.groups.find(x=>x.id===t.dataset.gname);if(g){g.name=t.value.trim()||g.name;storeLeague();paint();}return;}
 if(t.matches?.('[data-tname]')){const v=t.value.trim(),m=league.teams.find(x=>x.id===t.dataset.tname);if(!m)return;const dup=findTeam(v);
  if(v&&(!dup||dup===m)){m.name=v;leagueMsg='';}else leagueMsg=v?'มีทีมชื่อ "'+v+'" อยู่แล้ว':'ชื่อทีมว่างไม่ได้';storeLeague();paint();return;}
 if(t.matches?.('[data-tgroup]')){const m=league.teams.find(x=>x.id===t.dataset.tgroup);if(m){m.group=t.value;storeLeague();leagueMsg='ย้าย '+m.name+' แล้ว';paint();}return;}
 if(t.matches?.('[data-rr]')){const m=league.teams.find(x=>x.id===t.dataset.rr);if(m&&t.dataset.field==='n'){t.value=m.players[+t.dataset.slot].n;t.removeAttribute('aria-invalid');}return;}
 if(demo)return;
 if(t.matches?.('[data-qlen]')){const v=+t.value;if(F.QLENS.includes(v)&&!s.events.length&&s.period===1&&s.ms===0&&s.since===null){s.qlen=v;toast='ตั้งเวลาควอเตอร์ละ '+v/60+' นาที';save();render();}return;}
 if(t.matches?.('[data-fname]')){const reg=findTeam(t.value);if(reg&&(reg.name!==s.teams[+t.dataset.fname].name||!rosterCount(s.teams[+t.dataset.fname].players))){applyReg(+t.dataset.fname,reg);save();render();}return;}
 if(t.matches?.('[data-fr]')){if(t.dataset.field==='n'){t.value=s.teams[+t.dataset.fr].players[+t.dataset.slot].n;t.removeAttribute('aria-invalid');}return;}
 if(t.matches?.('[data-assign]')){const e=s.events.find(x=>x.id===+t.dataset.assign);if(!e)return;const off=panel.querySelector('.event-log')?.scrollTop||0;e.p=t.value==='team'?null:+t.value;toast='แก้ผู้เล่นแล้ว · '+done(e);save();render();const lg=panel.querySelector('.event-log');if(lg)lg.scrollTop=off;}
});
panel.addEventListener('keydown',ev=>{
 const t=ev.target;
 if(t.id==='f-tap'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(ev.key)&&!demo&&!s.ended){
  ev.preventDefault();const v=pos||{x:F.BX[0]+40,y:F.BY},st=ev.shiftKey?12:4,cl=(x,a,b)=>Math.max(a,Math.min(b,x));
  pos={x:cl(v.x+(ev.key==='ArrowRight'?st:ev.key==='ArrowLeft'?-st:0),0,F.W),y:cl(v.y+(ev.key==='ArrowDown'?st:ev.key==='ArrowUp'?-st:0),0,F.H)};paint();focusOn('#f-tap');return;
 }
 if(ev.key==='Enter'&&t.matches?.('[data-newteam]')){ev.preventDefault();addTeam(t.dataset.newteam);return;}
 if(ev.key==='Enter'&&t.matches?.('[data-gname],[data-tname]'))t.blur();
});
menu.addEventListener('keydown',ev=>{
 if(!['ArrowLeft','ArrowRight'].includes(ev.key))return;
 const list=[...menu.querySelectorAll('[data-ftab]')].filter(a=>a.offsetParent!==null),i=list.indexOf(document.activeElement);if(i<0)return;
 const n=list[(i+(ev.key==='ArrowRight'?1:-1)+list.length)%list.length];n.focus();n.scrollIntoView({block:'nearest',inline:'nearest'});ev.preventDefault();
});
$('#five-mode')?.addEventListener('click',()=>setDemo(!demo));
$('#five-print')?.addEventListener('click',printPdf);
wide?.addEventListener?.('change',()=>{if(page==='record')paint();});
window.addEventListener('sc-prefs',()=>{if(!root.hidden&&['record','shooting'].includes(page))paint();});
window.addEventListener('beforeprint',()=>{if(!root.hidden&&page&&!demo){report();document.body.classList.add('printing-match');}});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&isMax()&&!root.hidden)full(false);else if(page==='board'&&!root.hidden)paint();});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&page==='board'&&!root.hidden)(isMax()?full(false):paint());});
document.fonts?.ready?.then?.(()=>{if(!root.hidden){moveInk(false);edges();}});
// End-of-period horn (respects the lobby sound switch)
function horn(){
 if(store.get('sc-muted')==='yes')return;
 try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const c=horn.c||(horn.c=new A()),t=c.currentTime,g=c.createGain();g.connect(c.destination);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+.03);g.gain.setValueAtTime(.22,t+.85);g.gain.exponentialRampToValueAtTime(.0001,t+1.1);
  [220,277].forEach(f=>{const o=c.createOscillator();o.type='sawtooth';o.frequency.value=f;o.connect(g);o.start(t);o.stop(t+1.12);});}catch{}
}
function tick(){
 if(root.hidden||demo||document.hidden||s.since===null)return;
 if(F.sync(s)){
  const st=F.status(s);
  toast='หมดเวลา '+F.periodLabel(s.period)+(st==='break'?' · กด "เริ่ม '+F.periodLabel(s.period+1)+'" เมื่อพร้อม':st==='tie'?' · คะแนนเสมอ ต่อเวลา 5 นาที':' · กด "จบเกม" เพื่อปิดเกม');
  save();render();horn();return;
 }
 const c=clockText();
 for(const id of ['f-clock','f-quick','f-mclock','fb-clock']){const el=document.getElementById(id);if(el&&el.textContent!==c)el.textContent=c;}
}
setInterval(tick,250);
document.addEventListener('visibilitychange',tick);
syncSport();
window.addEventListener('hashchange',route);
route();
})();
