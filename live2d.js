'use strict';
// Live 2D: a court map that shows every player on court as a moving dot, for 3×3 (half court, 3 a side) and 5×5 (full court, 5 a side).
// Sources: the camera AI (live camera or a video, pose detection in the browser with MediaPipe, court calibration by tapping points),
// a built-in simulation (demo) and a position file to replay.
// Positions are in metres: 5×5 x 0–28 along the court, y 0–15 across it; 3×3 x 0–15 across, y 0–11 from the baseline under the basket.
// Team 0 is Team A and team 1 Team B from the Data page; players are matched to Data by shirt number and feed its heatmaps.
// window.SharkLive2D.create({mode,panel,data}) returns {html}; it mounts itself whenever its section appears in the panel.
// window.SharkLive2D.heatSVG / heatCanvas draw a heatmap grid on the court for the Data page.
window.SharkLive2D=(()=>{
 const GEO={'5x5':{W:28,H:15,per:5},'3x3':{W:15,H:11,per:3}},S=10,HZ=10,MAXREC=72000;
 const DEFCOL=['#2f7bff','#ff792e'];
 const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const title=(en,th,d)=>'<div class="panel-head"><div><h2>'+en+'<span class="th-sub">'+th+'</span></h2><p class="muted">'+d+'</p></div></div>';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const rgb=hex=>{const n=parseInt(hex.slice(1),16);return [n>>16,n>>8&255,n&255];};
 const ink=hex=>{const [r,g,b]=rgb(hex);return (r*299+g*587+b*114)/1000>150?'#0b1220':'#ffffff';};

 // ---- court geometry: every mark is a path in decimetres (S per metre) with a transform ----
 const circ=(cx,cy,r)=>'M'+(cx-r)+' '+cy+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+-2*r+' 0';
 function endParts(m){
  const b=15.75,cx=Math.sqrt(67.5*67.5-66*66);
  return [{k:'paint',d:'M0 50.5H58V99.5H0Z',m},{k:'line',d:'M0 9H'+(b+cx).toFixed(2)+'A67.5 67.5 0 0 1 '+(b+cx).toFixed(2)+' 141H0',m},{k:'line',d:circ(58,75,18),m},
   {k:'line',d:'M'+b+' 62.5A12.5 12.5 0 0 1 '+b+' 87.5',m},{k:'board',d:'M12 66V84',m},{k:'rim',d:circ(b,75,2.3),m}];
 }
 function parts(mode){
  const I=[1,0,0,1,0,0];
  if(mode==='5x5')return [...endParts(I),...endParts([-1,0,0,1,280,0]),{k:'line',d:'M140 0V150',m:I},{k:'line',d:circ(140,75,18),m:I},{k:'line',d:'M0 0H280V150H0Z',m:I}];
  return [...endParts([0,1,1,0,0,0]),{k:'line',d:'M0 0H150V110H0Z',m:I}];
 }
 const svgParts=mode=>parts(mode).map(p=>'<path class="l2d-'+p.k+'" d="'+p.d+'"'+(p.m.join()==='1,0,0,1,0,0'?'':' transform="matrix('+p.m.join(',')+')"')+'/>').join('');
 // Calibration landmarks: points a person can find on the floor in the video.
 function marks(mode){
  if(mode==='5x5')return [[0,0],[14,0],[28,0],[28,15],[14,15],[0,15],[14,7.5],[0,5.05],[0,9.95],[5.8,5.05],[5.8,9.95],[28,5.05],[28,9.95],[22.2,5.05],[22.2,9.95]];
  return [[0,0],[15,0],[15,11],[0,11],[7.5,11],[5.05,0],[9.95,0],[5.05,5.8],[9.95,5.8]];
 }
 function court(mode,id){
  const g=GEO[mode],w=g.W*S,h=g.H*S;
  return '<svg class="l2d-court'+(mode==='3x3'?' half':'')+'" viewBox="-8 -8 '+(w+16)+' '+(h+16)+'" role="img" aria-label="'+(mode==='5x5'?'แผนที่สนามเต็ม 2D':'แผนที่ครึ่งสนาม 2D')+'"><defs><clipPath id="'+id+'"><circle r="5.6"/></clipPath></defs>'+
   '<rect class="l2d-floor" x="0" y="0" width="'+w+'" height="'+h+'"/>'+svgParts(mode)+
   '<g class="l2d-trails"></g><g class="l2d-players"></g><circle class="l2d-ball" r="2.4" cx="-50" cy="-50"/><g class="l2d-marks"></g></svg>';
 }

 // ---- heatmaps (Data page): grid of 10 Hz frame counts, cell 0.5 m ----
 const STOPS=[[0,[40,90,255,0]],[.18,[40,120,255,.45]],[.4,[0,210,255,.62]],[.6,[70,230,120,.72]],[.8,[255,214,0,.84]],[1,[255,64,48,.92]]];
 function ramp(v){for(let i=1;i<STOPS.length;i++){const [b,cb]=STOPS[i];if(v<=b){const [a,ca]=STOPS[i-1],k=(v-a)/(b-a||1);return ca.map((x,j)=>x+(cb[j]-x)*k);}}return STOPS[STOPS.length-1][1];}
 function heatImage(arr,cols,rows){
  if(!arr||!cols||!rows||!arr.some(v=>v>0))return null;
  const K=[1,4,6,4,1],tmp=new Float32Array(cols*rows),out=new Float32Array(cols*rows);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let s=0,w=0;for(let k=-2;k<=2;k++){const xx=x+k;if(xx<0||xx>=cols)continue;s+=arr[y*cols+xx]*K[k+2];w+=K[k+2];}tmp[y*cols+x]=s/w;}
  let max=0;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let s=0,w=0;for(let k=-2;k<=2;k++){const yy=y+k;if(yy<0||yy>=rows)continue;s+=tmp[yy*cols+x]*K[k+2];w+=K[k+2];}const v=s/w;out[y*cols+x]=v;if(v>max)max=v;}
  const c=document.createElement('canvas');c.width=cols;c.height=rows;const x=c.getContext('2d'),im=x.createImageData(cols,rows);
  for(let i=0;i<out.length;i++){const v=out[i]>0?Math.sqrt(out[i]/max):0,[r,g,b,a]=ramp(v);im.data[i*4]=r;im.data[i*4+1]=g;im.data[i*4+2]=b;im.data[i*4+3]=Math.round(a*255*(v>.02?1:v/.02));}
  x.putImageData(im,0,0);
  const big=document.createElement('canvas');big.width=cols*8;big.height=rows*8;const bx=big.getContext('2d');bx.imageSmoothingEnabled=true;bx.imageSmoothingQuality='high';bx.drawImage(c,0,0,big.width,big.height);
  return big;
 }
 function heatSVG(mode,arr,o={}){
  const g=GEO[mode];if(!g)return '';const w=g.W*S,h=g.H*S,img=heatImage(arr,o.cols,o.rows);
  return '<svg class="l2d-court l2d-hm'+(o.small?' small':'')+(mode==='3x3'?' half':'')+'" viewBox="-4 -4 '+(w+8)+' '+(h+8)+'" role="img" aria-label="Heatmap"><rect class="l2d-floor" x="0" y="0" width="'+w+'" height="'+h+'"/>'+
   (img?'<image href="'+img.toDataURL('image/png')+'" x="0" y="0" width="'+w+'" height="'+h+'" preserveAspectRatio="none"/>':'')+'<g class="hm-lines">'+svgParts(mode)+'</g></svg>';
 }
 function heatCanvas(mode,arr,o={}){
  const g=GEO[mode],pad=.6,W=o.width||900,k=W/(g.W+pad*2),c=document.createElement('canvas');c.width=W;c.height=Math.round((g.H+pad*2)*k);
  const x=c.getContext('2d');x.fillStyle='#0b1a33';x.fillRect(0,0,c.width,c.height);
  const img=heatImage(arr,o.cols,o.rows);if(img){x.imageSmoothingEnabled=true;x.drawImage(img,pad*k,pad*k,g.W*k,g.H*k);}
  const sc=k/S;
  for(const p of parts(mode)){const [a,b,cc,d,e,f]=p.m;x.setTransform(a*sc,b*sc,cc*sc,d*sc,pad*k+e*sc,pad*k+f*sc);const path=new Path2D(p.d);
   x.lineWidth=(p.k==='board'?2.4:1.4)/sc;x.strokeStyle=p.k==='rim'?'#ff8a3d':'rgba(220,235,255,.75)';
   if(p.k==='paint'){x.fillStyle='rgba(120,160,255,.08)';x.fill(path);}x.stroke(path);}
  x.setTransform(1,0,0,1,0,0);
  return c;
 }

 // ---- homography from tapped point pairs: video (u,v in 0–1) → court metres ----
 function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;if(Math.abs(A[p][i])<1e-12)return null;[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];
  for(let r=0;r<n;r++){if(r===i)continue;const f=A[r][i]/A[i][i];if(!f)continue;for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i];}}return b.map((v,i)=>v/A[i][i]);}
 function homography(pairs){
  if(pairs.length<4)return null;const N=Array.from({length:8},()=>new Array(8).fill(0)),r=new Array(8).fill(0);
  for(const {u,v,X,Y} of pairs){for(const [row,t] of [[[u,v,1,0,0,0,-u*X,-v*X],X],[[0,0,0,u,v,1,-u*Y,-v*Y],Y]]){for(let i=0;i<8;i++){r[i]+=row[i]*t;for(let j=0;j<8;j++)N[i][j]+=row[i]*row[j];}}}
  const h=solve(N,r);if(!h||h.some(v=>!Number.isFinite(v)))return null;return [...h,1];
 }
 function apply(H,u,v){const w=H[6]*u+H[7]*v+H[8];return [(H[0]*u+H[1]*v+H[2])/w,(H[3]*u+H[4]*v+H[5])/w];}
 function invert(m){const [a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,det=a*A+b*B+c*C;if(Math.abs(det)<1e-12)return null;
  return [A,-(b*i-c*h),b*f-c*e,B,a*i-c*g,-(a*f-c*d),C,-(a*h-b*g),a*e-b*d].map(v=>v/det);}

 // ---- pose skeleton (MediaPipe 33 landmarks) ----
 const BONES=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,29],[28,30],[27,31],[28,32],[0,11],[0,12]];
 const MP='vendor/mediapipe/',CDN='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/';
 // One shared landmarker for the whole page: another pose cap changes its options instead of loading
 // a second copy of the ~20 MB runtime (several copies can run an iPad out of memory).
 let shared=null,sharedPoses=0,queue=Promise.resolve();
 function loadModel(numPoses){
  numPoses=Math.max(1,Math.min(20,+numPoses||1));
  if(!shared){
   const abs=p=>new URL(p,document.baseURI).href,first=numPoses;
   shared=(async()=>{
    let vision,base;
    try{vision=await import(abs(MP+'vision_bundle.mjs'));base=abs(MP+'wasm');}catch{vision=await import(CDN+'vision_bundle.mjs');base=CDN+'wasm';}
    const [fs,b64]=await Promise.all([vision.FilesetResolver.forVisionTasks(base),import(abs(MP+'pose_model.mjs')).then(m=>m.default)]);
    const bin=atob(b64),model=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)model[i]=bin.charCodeAt(i);
    const opt=d=>({baseOptions:{modelAssetBuffer:model,delegate:d},runningMode:'VIDEO',numPoses:first,minPoseDetectionConfidence:.35,minPosePresenceConfidence:.35,minTrackingConfidence:.35});
    let lm;try{lm=await vision.PoseLandmarker.createFromOptions(fs,opt('GPU'));}catch{lm=await vision.PoseLandmarker.createFromOptions(fs,opt('CPU'));}
    sharedPoses=first;return lm;
   })();
   shared.catch(()=>{shared=null;});
  }
  const pr=queue.then(()=>shared).then(async lm=>{if(sharedPoses!==numPoses){await lm.setOptions({numPoses});sharedPoses=numPoses;}return lm;});
  queue=pr.catch(()=>{});
  return pr;
 }

 function create({mode,panel,data}){
  const g=GEO[mode],KEY='sc-live2d-'+mode+'-v1',OPP=['4','5','6','8','10'],clipId='l2d-clip-'+mode.replace('x','');
  let pref={lineup:[[],[]],trails:true,labels:true,heat:true,heatDemo:false,calib:[]};
  try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');pref={...pref,...s};if(!Array.isArray(pref.lineup)||!Array.isArray(pref.lineup[0]))pref.lineup=[Array.isArray(s.lineup)?s.lineup.filter(Number.isInteger):[],[]];
   if(!Array.isArray(pref.calib))pref.calib=[];pref.calib=pref.calib.filter(p=>[p?.u,p?.v,p?.X,p?.Y].every(Number.isFinite));}catch{}
  const keep=()=>{try{const {ws,opp,...o}=pref;localStorage.setItem(KEY,JSON.stringify(o));}catch{}};
  let src='cam',playing=false,speed=1,last=0,raf=0,root=null,msg='';
  let cur=null,rec=[],file=null,fileI=0,stats={},sim=null,drag=null,dirty=true,sideAt=0,sel=null,lastT=0;
  // camera AI state
  const cam={vid:null,cv:null,stream:null,url:'',name:'',lm:null,lmState:'',H:null,Hi:null,calib:false,pending:null,pairs:pref.calib.slice(),
   tracks:[],nextId:0,poses:[],clock:0,lastV:-1,lastTs:0,detAt:0,fps:0,sample:null,err:''};
  if(cam.pairs.length>=4){cam.H=homography(cam.pairs);cam.Hi=cam.H&&invert(cam.H);}

  const dt_=()=>data?.()||null;
  const teamOf=t=>dt_()?.teams?.[t]||null;
  const color=t=>teamOf(t)?.color||DEFCOL[t];
  const tname=t=>teamOf(t)?.name||(t?'ทีม B':'ทีม A');
  const players=t=>(teamOf(t)?.players||[]).map((p,i)=>({...p,slot:i})).filter(p=>p.n||p.name);
  const who=(team,n)=>n?players(team).find(p=>p.n===String(n))||null:null;
  function lineup(t){
   const all=players(t);let pick=(pref.lineup[t]||[]).map(s=>all.find(p=>p.slot===s)).filter(Boolean);
   for(const p of all){if(pick.length>=g.per)break;if(!pick.includes(p))pick.push(p);}
   pick=pick.slice(0,g.per);
   while(pick.length<g.per)pick.push({slot:-1,n:t?OPP[pick.length]:String(pick.length+1),name:''});
   return pick;
  }
  const heatOn=()=>src==='demo'?pref.heatDemo:pref.heat;

  // ---- AI simulation (demo): possessions, passes, cuts and shots ----
  function newSim(){
   const pl=[];
   for(let t=0;t<2;t++){const lu=lineup(t);for(let i=0;i<g.per;i++)pl.push({id:(t?'B':'A')+i,team:t,n:lu[i].n||String(i+1),x:g.W/2+(t?1:-1)*(1+i),y:g.H/2+(i-g.per/2)*1.6,tx:0,ty:0,vx:0,vy:0});}
   return {pl,off:0,until:12,ball:{x:g.W/2,y:g.H/2,from:null,to:0,k:1},holder:0,passAt:2,shotAt:9,phase:'run'};
  }
  const spots5=[[8.3,7.5],[6,2.8],[6,12.2],[1.1,1.3],[3,9.8]],spots3=[[7.5,7.6],[2.6,4.6],[12.4,4.6]];
  const basket=off=>mode==='3x3'?{x:7.5,y:1.575}:{x:off===0?28-1.575:1.575,y:7.5};
  function spot(off,i,t){
   if(mode==='3x3'){const s=spots3[i];return {x:s[0]+Math.sin(t*.7+i)*1.1,y:s[1]+Math.cos(t*.6+i*2)*.9};}
   const s=spots5[i];let x=s[0]+Math.sin(t*.5+i*1.7)*1.2,y=s[1]+Math.cos(t*.45+i)*1.1;
   return {x:off===0?28-x:x,y};
  }
  function stepSim(dt){
   const s=sim;s.t=(s.t||0)+dt;const t=s.t,B=basket(s.off),offP=s.pl.filter(p=>p.team===s.off),defP=s.pl.filter(p=>p.team!==s.off);
   if(t>s.until){s.off=1-s.off;s.until=t+11+Math.random()*5;s.holder=0;s.passAt=t+2.2;s.shotAt=s.until-1.2;s.phase='run';}
   offP.forEach((p,i)=>{const sp=spot(s.off,i,t);p.tx=sp.x;p.ty=sp.y;});
   defP.forEach((p,i)=>{const o=offP[i],dx=B.x-o.x,dy=B.y-o.y,d=Math.hypot(dx,dy)||1;p.tx=o.x+dx/d*1.3;p.ty=o.y+dy/d*1.3;});
   for(const p of s.pl){const dx=p.tx-p.x,dy=p.ty-p.y,d=Math.hypot(dx,dy),want=Math.min(6.5,d*1.6),ax=(dx/(d||1))*want-p.vx,ay=(dy/(d||1))*want-p.vy;
    p.vx+=ax*Math.min(1,dt*3);p.vy+=ay*Math.min(1,dt*3);p.x=clamp(p.x+p.vx*dt,.3,g.W-.3);p.y=clamp(p.y+p.vy*dt,.3,g.H-.3);}
   if(t>s.passAt&&t<s.shotAt){let n=Math.floor(Math.random()*offP.length);if(n===s.holder)n=(n+1)%offP.length;s.ball={from:{x:s.ball.x,y:s.ball.y},to:'p',k:0};s.holder=n;s.passAt=t+1.4+Math.random()*1.8;}
   if(t>s.shotAt&&s.phase==='run'){s.phase='shot';s.ball={from:{x:s.ball.x,y:s.ball.y},to:'basket',k:0};}
   const tgt=s.ball.to==='basket'?B:offP[s.holder%offP.length];
   if(s.ball.k<1){s.ball.k=Math.min(1,s.ball.k+dt/(s.ball.to==='basket'?.9:.45));const k=s.ball.k,e=k*k*(3-2*k);s.ball.x=s.ball.from.x+(tgt.x-s.ball.from.x)*e;s.ball.y=s.ball.from.y+(tgt.y-s.ball.from.y)*e;}
   else if(s.ball.to!=='basket'){s.ball.x=tgt.x+.35;s.ball.y=tgt.y+.2;}
   return {t,players:s.pl.map(p=>({id:p.id,team:p.team,n:p.n,x:+p.x.toFixed(2),y:+p.y.toFixed(2)})),ball:{x:+s.ball.x.toFixed(2),y:+s.ball.y.toFixed(2)}};
  }

  // ---- frames in, stats, heat and recording ----
  function cleanFrame(f){
   if(!f||!Array.isArray(f.players))return null;
   const pl=f.players.filter(p=>p&&Number.isFinite(+p.x)&&Number.isFinite(+p.y)).slice(0,30).map((p,i)=>({id:String(p.id??i).slice(0,16),team:+p.team===1?1:0,n:String(p.n??'').replace(/\D/g,'').slice(0,2),x:clamp(+p.x,-2,g.W+2),y:clamp(+p.y,-2,g.H+2)}));
   const b=f.ball&&Number.isFinite(+f.ball.x)&&Number.isFinite(+f.ball.y)?{x:+f.ball.x,y:+f.ball.y}:null;
   return {t:Number.isFinite(+f.t)?+f.t:0,players:pl,ball:b};
  }
  function account(f){
   const prev=rec[rec.length-1];
   if(prev&&f.t-prev.t<1/HZ-1e-6)return;
   if(prev&&f.t>prev.t){const dt=f.t-prev.t;for(const p of f.players){const q=prev.players.find(x=>x.id===p.id);if(!q)continue;const d=Math.hypot(p.x-q.x,p.y-q.y);if(d/dt>11)continue;
    const st=stats[p.id]||(stats[p.id]={id:p.id,team:p.team,n:p.n,dist:0,top:0,sp:[]});st.n=p.n;st.team=p.team;st.dist+=d;st.sp.push(d/dt);if(st.sp.length>HZ)st.sp.shift();const avg=st.sp.reduce((a,b)=>a+b,0)/st.sp.length;if(st.sp.length===HZ&&avg>st.top)st.top=avg;}}
   if(rec.length<MAXREC)rec.push(f);
   if(heatOn())dt_()?.heat?.({...f,players:f.players.filter(p=>p.x>=0&&p.y>=0&&p.x<g.W&&p.y<g.H)});
  }
  function reset(){rec=[];stats={};sim=null;cur=null;fileI=0;cam.tracks=[];cam.nextId=0;cam.clock=0;cam.lastV=-1;cam.poses=[];sel=null;lastT=0;}

  // ---- camera AI: detect, map to the court, track ----
  function vidEl(){
   if(cam.vid)return cam.vid;
   const v=document.createElement('video');v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';
   v.addEventListener('loadedmetadata',()=>{cam.err='';camStatus();drawOverlay();});
   v.addEventListener('ended',()=>{playing=false;dt_()?.flush?.();controls();note('วิดีโอจบแล้ว · กดดาวน์โหลดข้อมูล หรือดู Heatmap ที่เมนู Data');});
   cam.vid=v;return v;
  }
  function attachCam(){
   if(!root||src!=='cam')return;const box=root.querySelector('.l2d-vbox');if(!box)return;
   const v=vidEl();if(v.parentNode!==box)box.prepend(v);
   if(!cam.cv){cam.cv=document.createElement('canvas');cam.cv.className='l2d-overlay';}
   if(cam.cv.parentNode!==box)box.append(cam.cv);
   box.classList.toggle('has',!!(cam.stream||cam.url));
   if(cam.stream&&v.paused)v.play().catch(()=>{});
   drawOverlay();
  }
  function stopStream(){if(cam.stream){cam.stream.getTracks().forEach(t=>t.stop());cam.stream=null;if(cam.vid)cam.vid.srcObject=null;}}
  function useFile(f){
   cam.blocked='';stopStream();if(cam.url)URL.revokeObjectURL(cam.url);cam.url=URL.createObjectURL(f);cam.name=f.name||'วิดีโอ';
   const v=vidEl();v.srcObject=null;v.src=cam.url;v.playbackRate=speed;v.load();reset();playing=false;
   ensureModel();attachCam();controls();camStatus();
   note(cam.H?'เปิดวิดีโอแล้ว · ใช้มุมสนามเดิม (ถ้ากล้องย้ายให้กดตั้งมุมสนามใหม่) · กด ▶ เริ่มวิเคราะห์':'เปิดวิดีโอแล้ว · กด ⌖ ตั้งมุมสนาม ก่อน แล้วกด ▶ เริ่มวิเคราะห์');
  }
  // Live camera refused (claude.ai does not let artifacts use the camera) or no answer: say so inside the video box, in view.
  function camBlocked(name){
   const framed=(()=>{try{return window.self!==window.top;}catch{return true;}})();
   cam.blocked=framed?'framed':name||'error';
   note(framed?'claude.ai ไม่อนุญาตให้หน้านี้ใช้กล้องสด · ใช้ 🎥 ถ่ายวิดีโอ หรือ 📁 เลือกวิดีโอ แทน':'เปิดกล้องสดไม่ได้ · ตรวจสิทธิ์กล้องในการตั้งค่าเบราว์เซอร์ หรือใช้ 🎥 ถ่ายวิดีโอ แทน');
   const box=root?.querySelector('.l2d-vbox');if(!box)return;
   const e=box.querySelector('.l2d-vempty');if(e)e.outerHTML=emptyHtml();
   box.scrollIntoView({block:'center',behavior:'smooth'});
  }
  function emptyHtml(){
   if(!cam.blocked)return '<div class="l2d-vempty"><b>เปิดกล้องหรือวิดีโอเพื่อให้ AI จับตำแหน่งผู้เล่น</b><span>ตั้งมือถือบนขาตั้งมุมสูง ให้เห็นสนามทั้งหมด · AI วาดโครงร่างผู้เล่น แยกทีมจากสีเสื้อในหน้า Data แล้วส่งตำแหน่งเข้าแผนที่ 2D</span></div>';
   const framed=cam.blocked==='framed';
   return '<div class="l2d-vempty warn"><b>⚠ '+(framed?'กล้องสดใช้ในหน้า claude.ai ไม่ได้':cam.blocked==='TimeoutError'?'กล้องไม่ตอบสนอง':'เปิดกล้องสดไม่ได้')+'</b><span>'+
    (framed?'claude.ai บล็อกกล้องของหน้าเว็บที่ฝังอยู่ ไม่ใช่ปัญหาของเครื่อง · ถ่ายคลิปด้วยกล้องเครื่อง แล้ว AI วิเคราะห์ต่อทันที':'ตรวจว่าอนุญาตกล้องให้เบราว์เซอร์แล้ว และไม่มีแอปอื่นใช้กล้องอยู่ · หรือถ่ายคลิปแทน')+
    '</span><span class="l2d-vact"><label class="btn primary l2d-file">🎥 ถ่ายวิดีโอ<input type="file" accept="video/*" capture="environment" data-l2d-video></label><label class="btn secondary l2d-file">📁 เลือกวิดีโอ<input type="file" accept="video/*" data-l2d-video></label></span></div>';
  }
  async function useLive(){
   if(!navigator.mediaDevices?.getUserMedia){camBlocked('NoApi');return;}
   try{
    cam.blocked='';note('กำลังขอเปิดกล้อง…');
    const s=await Promise.race([navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false}),new Promise((_,no)=>setTimeout(()=>no(Object.assign(Error('timeout'),{name:'TimeoutError'})),8000))]);
    stopStream();if(cam.url){URL.revokeObjectURL(cam.url);cam.url='';}cam.stream=s;cam.name='กล้องสด';
    const v=vidEl();v.removeAttribute('src');v.srcObject=s;reset();playing=false;ensureModel();attachCam();controls();camStatus();
    note(cam.H?'เปิดกล้องสดแล้ว · ใช้มุมสนามเดิม · กด ▶ เริ่มวิเคราะห์':'เปิดกล้องสดแล้ว · กด ⌖ ตั้งมุมสนาม ก่อน แล้วกด ▶ เริ่มวิเคราะห์');
   }catch(e){camBlocked(e&&e.name);}
  }
  function ensureModel(){
   if(cam.lm||cam.lmState==='loading')return;cam.lmState='loading';camStatus();
   loadModel(mode==='5x5'?12:8).then(lm=>{cam.lm=lm;cam.lmState='ready';camStatus();},e=>{cam.lmState='error';cam.err=String(e?.message||e).slice(0,160);camStatus();note('โหลด AI ไม่ได้ · ลองรีเฟรชหน้า หรือเปิดด้วย Safari/Chrome ตัวล่าสุด');});
  }
  const vis_=t=>!t.hidden&&lastT-t.seen<.7;
  function camStatus(){
   const el=root?.querySelector('.l2d-cstat');if(!el)return;
   const ai={'':'AI ยังไม่โหลด',loading:'กำลังโหลด AI (ครั้งแรกประมาณ 20 MB)…',ready:'AI พร้อม',error:'โหลด AI ไม่ได้'}[cam.lmState];
   el.innerHTML='<span class="'+(cam.lmState==='ready'?'ok':cam.lmState==='error'?'bad':'')+'">● '+ai+'</span><span class="'+(cam.H?'ok':'')+'">● '+(cam.H?'ตั้งมุมสนามแล้ว ('+cam.pairs.length+' จุด)':'ยังไม่ได้ตั้งมุมสนาม')+'</span>'+
    (cam.stream||cam.url?'<span>● '+esc(cam.name)+'</span>':'')+(playing?'<span>เห็น '+cam.poses.length+' คน · บนสนาม '+cam.tracks.filter(vis_).length+' · '+cam.fps.toFixed(0)+' ภาพ/วิ.</span>':'')+
    (cam.lmState==='error'&&cam.err?'<span class="bad" title="'+esc(cam.err)+'">'+esc(cam.err.slice(0,60))+'</span>':'');
  }
  // Average shirt colour inside the torso (shoulders to hips) on a small copy of the frame.
  function torso(lms,px,W,H){
   const q=[lms[11],lms[12],lms[24],lms[23]];if(q.some(p=>!p))return null;let r=0,gg=0,b=0,n=0;
   for(let i=1;i<5;i++)for(let j=1;j<5;j++){const a=i/5,c=j/5,top={x:q[0].x+(q[1].x-q[0].x)*a,y:q[0].y+(q[1].y-q[0].y)*a},bot={x:q[3].x+(q[2].x-q[3].x)*a,y:q[3].y+(q[2].y-q[3].y)*a};
    const x=Math.round((top.x+(bot.x-top.x)*c)*W),y=Math.round((top.y+(bot.y-top.y)*c)*H);if(x<0||y<0||x>=W||y>=H)continue;const k=(y*W+x)*4;r+=px[k];gg+=px[k+1];b+=px[k+2];n++;}
   return n?[r/n,gg/n,b/n]:null;
  }
  function teamFor(c){
   if(!c)return 0;const d=[0,1].map(t=>{const [r,gg,b]=rgb(color(t)),dr=c[0]-r,dg=c[1]-gg,db=c[2]-b,rm=(c[0]+r)/2;return Math.sqrt((2+rm/256)*dr*dr+4*dg*dg+(2+(255-rm)/256)*db*db);});
   return d[0]<=d[1]?0:1;
  }
  function detect(now){
   const v=cam.vid;if(!cam.lm||!v||v.readyState<2||!v.videoWidth)return;
   const vt=v.currentTime;if(cam.url&&vt===cam.lastV)return;
   let ts=now;if(ts<=cam.lastTs)ts=cam.lastTs+1;cam.lastTs=ts;
   let res;try{res=cam.lm.detectForVideo(v,ts);}catch(e){cam.err=String(e?.message||e);return;}
   if(cam.url){if(cam.lastV>=0)cam.clock+=clamp(vt-cam.lastV,0,.5);}else if(cam.detAt)cam.clock+=clamp((now-cam.detAt)/1000,0,.5);
   cam.lastV=vt;if(cam.detAt&&now>cam.detAt)cam.fps=cam.fps*.8+200/(now-cam.detAt);cam.detAt=now;
   const sw=192,sh=Math.max(1,Math.round(sw*v.videoHeight/v.videoWidth));
   if(!cam.sample)cam.sample=document.createElement('canvas');
   const sc=cam.sample;if(sc.width!==sw||sc.height!==sh){sc.width=sw;sc.height=sh;}
   const sx=sc.getContext('2d',{willReadFrequently:true});sx.drawImage(v,0,0,sw,sh);const px=sx.getImageData(0,0,sw,sh).data;
   const dets=[];
   cam.poses=(res?.landmarks||[]).map(l=>{
    const tm=teamFor(torso(l,px,sw,sh)),A=[l[27],l[28]].filter(p=>p&&(p.visibility??1)>.3);
    let u,vv;if(A.length){u=A.reduce((s,p)=>s+p.x,0)/A.length;vv=Math.max(...A.map(p=>p.y));}
    else{const hip=[l[23],l[24]],sh2=[l[11],l[12]];u=(hip[0].x+hip[1].x)/2;const hy=(hip[0].y+hip[1].y)/2,sy=(sh2[0].y+sh2[1].y)/2;vv=hy+(hy-sy)*1.7;}
    const pose={l,team:tm,u,v:vv,id:null};
    if(cam.H){const [X,Y]=apply(cam.H,u,vv);if(X>-1.2&&Y>-1.2&&X<g.W+1.2&&Y<g.H+1.2)dets.push({x:clamp(X,0,g.W),y:clamp(Y,0,g.H),team:tm,pose});}
    return pose;});
   lastT=cam.clock;if(!cam.H)return;track(dets,cam.clock);
   const f={t:+cam.clock.toFixed(2),players:cam.tracks.filter(vis_).map(t=>({id:t.id,team:t.team,n:t.n,x:+t.x.toFixed(2),y:+t.y.toFixed(2)})),ball:null};
   cur=f;account(f);dirty=true;
  }
  // Nearest-neighbour tracking with re-identification: a player lost behind others comes back to the same track (and number).
  function track(dets,t){
   const live=cam.tracks.filter(k=>t-k.seen<1.2),pairs=[];
   dets.forEach((d,i)=>live.forEach(k=>{const dd=Math.hypot(d.x-k.x,d.y-k.y),lim=Math.min(3.2,1.3+7*(t-k.seen));if(dd<lim)pairs.push({i,k,c:dd+(d.team!==k.team?1.4:0)});}));
   pairs.sort((a,b)=>a.c-b.c);const usedD=new Set(),usedK=new Set();
   const hit=(k,d)=>{k.x+=(d.x-k.x)*.65;k.y+=(d.y-k.y)*.65;k.seen=t;if(!k.lock){k.votes[d.team]=k.votes[d.team]*.97+1;k.votes[1-d.team]*=.97;k.team=k.votes[1]>k.votes[0]?1:0;}d.pose.id=k.id;};
   for(const p of pairs){if(usedD.has(p.i)||usedK.has(p.k))continue;usedD.add(p.i);usedK.add(p.k);hit(p.k,dets[p.i]);}
   dets.forEach((d,i)=>{if(usedD.has(i))return;
    const lost=cam.tracks.filter(k=>!usedK.has(k)&&t-k.seen>=.4&&t-k.seen<12&&(!k.lock||k.team===d.team)).map(k=>({k,dd:Math.hypot(d.x-k.x,d.y-k.y)-(k.n?1:0)})).filter(x=>x.dd<4.5).sort((a,b)=>a.dd-b.dd)[0];
    if(lost){usedK.add(lost.k);lost.k.x=d.x;lost.k.y=d.y;hit(lost.k,d);return;}
    const k={id:'T'+(++cam.nextId),team:d.team,n:'',x:d.x,y:d.y,seen:t,votes:[d.team?0:1,d.team?1:0],lock:false,hidden:false};cam.tracks.push(k);usedK.add(k);d.pose.id=k.id;});
   cam.tracks=cam.tracks.filter(k=>t-k.seen<(k.n?90:20)||k.id===sel);
  }
  function drawOverlay(){
   const c=cam.cv,v=cam.vid;if(!c||!v||!c.isConnected)return;
   const w=c.clientWidth,h=c.clientHeight,dpr=Math.min(2,devicePixelRatio||1);if(!w||!h)return;
   if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}
   const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
   if(cam.Hi){x.strokeStyle='rgba(255,214,0,.6)';x.lineWidth=1.5;x.setLineDash([6,5]);
    const P=(X,Y)=>{const [u,vv]=apply(cam.Hi,X,Y);return [u*w,vv*h];};
    const edge=(a,b)=>{x.beginPath();for(let i=0;i<=20;i++){const [px,py]=P(a[0]+(b[0]-a[0])*i/20,a[1]+(b[1]-a[1])*i/20);i?x.lineTo(px,py):x.moveTo(px,py);}x.stroke();};
    const C=[[0,0],[g.W,0],[g.W,g.H],[0,g.H]];C.forEach((p,i)=>edge(p,C[(i+1)%4]));if(mode==='5x5')edge([14,0],[14,15]);x.setLineDash([]);}
   for(const p of cam.poses){
    const k=p.id&&cam.tracks.find(t=>t.id===p.id),col=k&&k.hidden?'#8892a6':color(k?k.team:p.team),L=p.l;
    x.strokeStyle=col;x.lineWidth=3;x.lineCap='round';x.shadowColor='rgba(0,0,0,.6)';x.shadowBlur=3;
    for(const [a,b] of BONES){const A=L[a],B=L[b];if(!A||!B||(A.visibility??1)<.25||(B.visibility??1)<.25)continue;x.beginPath();x.moveTo(A.x*w,A.y*h);x.lineTo(B.x*w,B.y*h);x.stroke();}
    x.shadowBlur=0;x.fillStyle='#ffd600';x.beginPath();x.arc(p.u*w,p.v*h,4,0,7);x.fill();
    if(k){const hd=L[0],lab=(k.n?'#'+k.n:k.id)+(k.id===sel?' ◀':'');x.font='700 13px Inter, sans-serif';const tw=x.measureText(lab).width;
     x.fillStyle=col;x.fillRect(hd.x*w-tw/2-5,hd.y*h-30,tw+10,19);x.fillStyle=ink(col);x.fillText(lab,hd.x*w-tw/2,hd.y*h-16);}
   }
   if(cam.calib){cam.pairs.forEach((p,i)=>{x.fillStyle='#ffd600';x.beginPath();x.arc(p.u*w,p.v*h,8,0,7);x.fill();x.fillStyle='#0b1220';x.font='800 11px Inter, sans-serif';x.textAlign='center';x.fillText(String(i+1),p.u*w,p.v*h+4);x.textAlign='start';});
    if(cam.pending){const px=cam.pending.u*w,py=cam.pending.v*h;x.strokeStyle='#ffd600';x.lineWidth=2;x.beginPath();x.arc(px,py,11,0,7);x.moveTo(px-18,py);x.lineTo(px+18,py);x.moveTo(px,py-18);x.lineTo(px,py+18);x.stroke();}}
  }
  function drawMarks(){
   const gm=root?.querySelector('.l2d-marks');if(!gm)return;
   if(!(src==='cam'&&cam.calib)){gm.innerHTML='';return;}
   gm.innerHTML=marks(mode).map(([X,Y],i)=>{const k=cam.pairs.findIndex(p=>p.X===X&&p.Y===Y);return '<g class="l2d-mark'+(k>=0?' used':'')+(cam.pending?' ready':'')+'" data-mark="'+i+'" transform="translate('+X*S+','+Y*S+')"><circle r="8" class="hit"/><circle r="3.6"/>'+(k>=0?'<text>'+(k+1)+'</text>':'')+'</g>';}).join('');
  }
  function calibUI(){
   const el=root?.querySelector('.l2d-calib');if(!el)return;
   el.hidden=!cam.calib;if(!cam.calib)return;
   el.innerHTML='<b>ตั้งมุมสนาม · '+cam.pairs.length+' คู่</b><span>'+(cam.pending?'② แตะจุดสีเหลืองบนแผนที่ที่ตรงกับจุดนั้น':'① แตะจุดบนวิดีโอที่เป็นมุมหรือเส้นสนาม เช่น มุมสนาม มุมเขตโทษ กลางสนาม')+' · ต้องการอย่างน้อย 4 คู่ กระจายให้ทั่วสนาม</span>'+
    '<button type="button" class="btn ghost" data-l2d="cundo"'+(cam.pairs.length||cam.pending?'':' disabled')+'>ย้อนจุด</button><button type="button" class="btn primary" data-l2d="cdone"'+(cam.pairs.length>=4?'':' disabled')+'>เสร็จ</button>';
  }
  function setCalib(on){
   cam.calib=on;cam.pending=null;
   if(on){cam.pairs=[];if(cam.url&&!cam.vid.paused)cam.vid.pause();playing=false;controls();}
   else{const H=homography(cam.pairs),Hi=H&&invert(H);if(!Hi){note('จุดที่แตะใช้ไม่ได้ · เลือกจุดที่กระจายกว่านี้ อย่าให้อยู่บนเส้นตรงเดียวกัน');cam.calib=true;return;}
    cam.H=H;cam.Hi=Hi;pref.calib=cam.pairs.slice();keep();reset();note('ตั้งมุมสนามแล้ว · เส้นประสีเหลืองบนวิดีโอควรทับเส้นสนามจริง ถ้าไม่ตรงให้ตั้งใหม่ · กด ▶ เริ่มวิเคราะห์');}
   calibUI();drawMarks();drawOverlay();camStatus();
  }

  // ---- drawing the 2D map ----
  function nodes(){
   if(!root)return;
   const layer=root.querySelector('.l2d-players'),trails=root.querySelector('.l2d-trails');if(!layer)return;
   const list=cur?.players||[];
   const want=list.map(p=>p.id+':'+p.team+':'+p.n).join('|')+'|'+sel;
   if(layer.dataset.ids!==want){
    layer.dataset.ids=want;
    layer.innerHTML=list.map(p=>{const pr=who(p.team,p.n),col=color(p.team);
     return '<g class="l2d-p t'+p.team+(p.id===sel?' sel':'')+'" data-id="'+esc(p.id)+'"><circle class="l2d-halo" r="7.6" fill="'+col+'"/><circle r="6.2" fill="'+col+'"/>'+
      (pr?.photo?'<image href="'+pr.photo+'" x="-5.6" y="-5.6" width="11.2" height="11.2" preserveAspectRatio="xMidYMid slice" clip-path="url(#'+clipId+')"/><text class="l2d-badge" x="5" y="-4.4">'+esc(p.n)+'</text>':'<text class="l2d-no" fill="'+ink(col)+'">'+esc(p.n||'?')+'</text>')+
      '<text class="l2d-name" y="13">'+esc(pr?.name||'')+'</text></g>';}).join('');
    trails.innerHTML=list.map(p=>'<polyline data-id="'+esc(p.id)+'" stroke="'+color(p.team)+'"/>').join('');
   }
   const map=new Map(list.map(p=>[p.id,p]));
   layer.querySelectorAll('.l2d-p').forEach(n=>{const p=map.get(n.dataset.id);if(p)n.setAttribute('transform','translate('+(p.x*S).toFixed(1)+','+(p.y*S).toFixed(1)+')');});
   root.classList.toggle('no-labels',!pref.labels);
   if(pref.trails){const tail=rec.slice(-25);trails.querySelectorAll('polyline').forEach(l=>{const id=l.dataset.id;l.setAttribute('points',tail.map(f=>{const p=f.players.find(x=>x.id===id);return p?(p.x*S).toFixed(1)+','+(p.y*S).toFixed(1):'';}).filter(Boolean).join(' '));});}
   trails.style.display=pref.trails?'':'none';
   const b=root.querySelector('.l2d-ball');if(cur?.ball){b.setAttribute('cx',(cur.ball.x*S).toFixed(1));b.setAttribute('cy',(cur.ball.y*S).toFixed(1));}else b.setAttribute('cx',-50);
  }
  function side(){
   if(!root)return;
   const t=cur?.t||0,el=root.querySelector('.l2d-time');if(el)el.textContent=Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
   const f=root.querySelector('.l2d-frames');if(f)f.textContent=rec.length.toLocaleString()+' เฟรม';
   const tl=root.querySelector('[data-l2d-seek]');if(tl&&src==='file'&&file){tl.max=String(file.frames.length-1);tl.value=String(fileI);}
   if(src==='cam')camStatus();
   const tb=panel.querySelector('.l2d-stats tbody');if(!tb)return;
   const rows=Object.values(stats).sort((a,b)=>a.team-b.team||b.dist-a.dist).slice(0,30);
   tb.innerHTML=rows.length?rows.map(r=>{const pr=who(r.team,r.n);return '<tr><td><i style="background:'+color(r.team)+'"></i>#'+esc(r.n||'?')+(pr?.name?' '+esc(pr.name):'')+'</td><td>'+esc(tname(r.team))+'</td><td>'+r.dist.toFixed(0)+' ม.</td><td>'+(r.top*3.6).toFixed(1)+' กม./ชม.</td></tr>';}).join(''):'<tr><td colspan="4" class="muted">กดเริ่มเพื่อเก็บระยะวิ่งและความเร็ว</td></tr>';
  }
  function loop(now){
   raf=0;if(!root||!root.isConnected){unmount();return;}
   const dt=last?Math.min(.1,(now-last)/1000):0;last=now;
   if(playing&&!document.hidden){
    if(src==='demo'){if(!sim)sim=newSim();let left=dt*speed;while(left>0){const h=Math.min(left,1/30);cur=stepSim(h);left-=h;}account(cur);}
    else if(src==='file'&&file){const ft=(cur?.t??file.frames[0].t)+dt*speed;while(fileI<file.frames.length-1&&file.frames[fileI+1].t<=ft)fileI++;cur={...file.frames[fileI],t:ft};if(fileI>=file.frames.length-1){playing=false;controls();dt_()?.flush?.();}account(file.frames[fileI]);}
    else if(src==='cam'&&now-(cam.detAt||0)>=90)detect(now);
   }
   if(src==='cam')drawOverlay();
   if(playing||dirty){nodes();dirty=false;}
   if(now-sideAt>450){sideAt=now;side();}
   raf=requestAnimationFrame(loop);
  }

  // ---- page ----
  const note=t=>{msg=t;const p=panel.querySelector('.l2d-msg');if(p)p.textContent=t;};
  function controls(){const c=panel.querySelector('.l2d-controls');if(c)c.outerHTML=ctl();}
  function ctl(){
   const seg=(v,l)=>'<button type="button" data-l2d-src="'+v+'" aria-pressed="'+(src===v)+'">'+l+'</button>';
   return '<div class="l2d-controls"><div class="l2d-seg" role="group" aria-label="แหล่งข้อมูล">'+seg('cam','กล้อง AI')+seg('demo','AI จำลอง')+seg('file','เปิดไฟล์ตำแหน่ง')+'</div>'+
    '<div class="l2d-row"><button type="button" class="btn '+(playing?'secondary':'primary')+'" data-l2d="play">'+(playing?'Ⅱ หยุด':src==='cam'?'▶ เริ่มวิเคราะห์':'▶ เริ่ม')+'</button>'+
    (src==='cam'&&cam.stream?'':'<label class="l2d-speed">ความเร็ว<select data-l2d-speed>'+(src==='cam'?[.25,.5,1]:[.5,1,2,4]).map(v=>'<option value="'+v+'"'+(v===speed?' selected':'')+'>'+v+'×</option>').join('')+'</select></label>')+
    '<button type="button" class="btn ghost" data-l2d="reset">เริ่มใหม่</button><span class="l2d-time">0:00</span><span class="l2d-frames muted"></span>'+
    '<span class="l2d-dl"><button type="button" class="btn secondary" data-l2d="save">ดาวน์โหลด JSON</button><button type="button" class="btn secondary" data-l2d="csv">ดาวน์โหลด CSV</button></span></div>'+
    (src==='file'?'<div class="l2d-row"><label class="btn secondary l2d-file">เลือกไฟล์ .json<input type="file" accept=".json,application/json" data-l2d-file></label><input type="range" min="0" max="'+(file?file.frames.length-1:0)+'" value="'+fileI+'" data-l2d-seek aria-label="เลื่อนเวลา"'+(file?'':' disabled')+'><span class="muted">'+(file?esc(file.name)+' · '+file.frames.length+' เฟรม':'ยังไม่ได้เลือกไฟล์')+'</span></div>':'')+
    '</div>';
  }
  function camBlock(){
   return '<div class="l2d-cam"><div class="l2d-cbtns"><button type="button" class="btn primary" data-l2d="live">● กล้องสด</button>'+
    '<label class="btn secondary l2d-file">🎥 ถ่ายวิดีโอ<input type="file" accept="video/*" capture="environment" data-l2d-video></label>'+
    '<label class="btn secondary l2d-file">📁 เลือกวิดีโอ<input type="file" accept="video/*" data-l2d-video></label>'+
    '<button type="button" class="btn ghost" data-l2d="calib">⌖ ตั้งมุมสนาม</button><a class="btn ghost l2d-tester" href="tester.html'+(mode==='5x5'?'?mode=5':'')+'">🧪 Pose Tester</a></div>'+
    '<div class="l2d-vbox">'+emptyHtml()+'</div>'+
    '<div class="l2d-calib" hidden></div><div class="l2d-cstat small"></div></div>';
  }
  function assignBar(){
   if(src!=='cam'||!sel)return '';const k=cam.tracks.find(t=>t.id===sel);if(!k)return '';
   const list=players(k.team);
   return '<div class="l2d-assign"><b>จุด '+esc(k.n?'#'+k.n:k.id)+'</b><span class="l2d-seg sm">'+[0,1].map(t=>'<button type="button" data-l2d-team="'+t+'" aria-pressed="'+(k.team===t)+'"><i style="background:'+color(t)+'"></i>'+esc(tname(t))+'</button>').join('')+'</span>'+
    '<span class="l2d-nums">'+(list.length?list.map(p=>'<button type="button" data-l2d-num="'+esc(p.n)+'" aria-pressed="'+(k.n===p.n)+'"'+(p.n?'':' disabled')+'>#'+esc(p.n||'?')+(p.name?' <small>'+esc(p.name)+'</small>':'')+'</button>').join(''):'<small class="muted">ยังไม่มีรายชื่อ · กรอกที่เมนู Data</small>')+'</span>'+
    '<button type="button" class="btn ghost" data-l2d="hide">'+(k.hidden?'แสดงจุดนี้':'ซ่อน (กรรมการ/คนนอก)')+'</button><button type="button" class="btn ghost" data-l2d="unsel">ปิด</button></div>';
  }
  function renderAssign(){const el=root?.querySelector('.l2d-assignwrap');if(el)el.innerHTML=assignBar();}
  const lineupBlock=()=>[0,1].map(t=>{const lu=lineup(t),all=players(t);
   return '<div class="l2d-lu"><b><i style="background:'+color(t)+'"></i>'+esc(tname(t))+'</b>'+(all.length?'<div class="l2d-lineup">'+all.map(p=>'<button type="button" data-l2d-pick="'+t+'-'+p.slot+'" aria-pressed="'+lu.some(x=>x.slot===p.slot)+'">'+(p.photo?'<img src="'+p.photo+'" alt="">':'<b>'+esc(p.n||'?')+'</b>')+'<span>#'+esc(p.n||'?')+' '+esc(p.name||'')+'</span></button>').join('')+'</div>'
    :'<p class="muted small">ยังไม่มีรายชื่อ · กรอกที่เมนู Data</p>')+'</div>';}).join('');
  function html(){
   const on=heatOn();
   return '<section class="panel l2d" data-l2d>'+title('Live 2D','แผนที่ผู้เล่นด้วย AI · '+(mode==='5x5'?'เต็มสนาม 5 ต่อ 5':'ครึ่งสนาม 3 ต่อ 3'),'กล้อง AI จับโครงร่างผู้เล่น แปลงเป็นตำแหน่งบนสนาม · แยกทีม A/B จากสีเสื้อในหน้า Data · แตะจุดบนแผนที่เพื่อใส่เบอร์ · ตำแหน่งสะสมเป็น Heatmap ในหน้า Data')+
    ctl()+'<div class="l2d-stage'+(src==='cam'?' cam':'')+'">'+(src==='cam'?camBlock():'')+'<div class="l2d-map">'+court(mode,clipId)+'<div class="l2d-assignwrap">'+assignBar()+'</div></div></div>'+
    '<div class="l2d-legend">'+[0,1].map(t=>'<span><i style="background:'+color(t)+'"></i>'+esc(tname(t))+'</span>').join('')+'<a href="'+(mode==='5x5'?'#5/data':'#data')+'" class="small">แก้ชื่อและสีทีมที่ Data ›</a>'+
    '<label><input type="checkbox" data-l2d-opt="trails"'+(pref.trails?' checked':'')+'> เส้นทางวิ่ง</label><label><input type="checkbox" data-l2d-opt="labels"'+(pref.labels?' checked':'')+'> ชื่อผู้เล่น</label>'+
    '<label><input type="checkbox" data-l2d-opt="'+(src==='demo'?'heatDemo':'heat')+'"'+(on?' checked':'')+'> เก็บลง Heatmap ในหน้า Data</label></div>'+
    '<p class="l2d-msg small" role="status">'+esc(msg||(src==='cam'?'เริ่มจาก ● กล้องสด หรือ 🎥 ถ่ายวิดีโอ แล้วกด ⌖ ตั้งมุมสนาม':src==='demo'?'โหมด AI จำลองใช้ทดลองหน้าตา · ไม่เก็บลง Heatmap เว้นแต่ติ๊กไว้':'เปิดไฟล์ตำแหน่งที่ดาวน์โหลดจากหน้านี้เพื่อเล่นซ้ำ'))+'</p></section>'+
    '<div class="panel-grid l2d-grid"><section class="panel">'+title('Lineup','ผู้เล่นในสนามของโหมดจำลอง · ทีมละ '+g.per+' คน','ตอนใช้กล้อง AI ให้แตะจุดบนแผนที่แล้วเลือกเบอร์ · ระบบจำคนเดิมได้เมื่อกลับมาแยกกันอีกครั้ง')+lineupBlock()+'</section>'+
    '<section class="panel l2d-stats">'+title('AI Stats','ระยะวิ่งและความเร็วสูงสุด','คำนวณจากตำแหน่ง 10 ครั้งต่อวินาที')+'<div class="table-wrap"><table><thead><tr><th>ผู้เล่น</th><th>ทีม</th><th>ระยะวิ่ง</th><th>เร็วสุด</th></tr></thead><tbody></tbody></table></div></section></div>'+
    '<details class="panel l2d-how"><summary>วิธีใช้กล้อง AI ให้แม่น · รูปแบบไฟล์</summary><ol>'+
    '<li>ตั้งมือถือหรือ iPad บนขาตั้ง ยิ่งสูงยิ่งดี ให้เห็นสนามทั้งหมดและไม่ขยับกล้องระหว่างเกม</li>'+
    '<li>กด ⌖ ตั้งมุมสนาม: แตะจุดบนวิดีโอ แล้วแตะจุดเดียวกันบนแผนที่ อย่างน้อย 4 คู่ เช่น มุมสนามและมุมเขตโทษ · เส้นประสีเหลืองต้องทับเส้นสนามจริง</li>'+
    '<li>ตั้งสีเสื้อทีม A และ B ในหน้า Data ให้ใกล้สีจริง AI แยกทีมจากสีเสื้อ · แตะจุดบนแผนที่เพื่อบอกเบอร์ หรือซ่อนกรรมการ</li>'+
    '<li>ถ้าเปิดกล้องสดไม่ได้ ใช้ 🎥 ถ่ายวิดีโอ (เปิดกล้องของเครื่อง) แล้ว AI วิเคราะห์ทันทีหลังถ่าย · คลิปยาวให้แบ่งถ่ายเป็นช่วง</li></ol>'+
    '<p class="small muted">AI ทำงานในเครื่องนี้ ไม่ส่งภาพออกไปไหน · ผู้เล่นที่อยู่ไกลกล้องหรือยืนบังกันอาจหลุดชั่วคราว ระบบจะจับคนเดิมกลับเมื่อแยกออกมา · ไฟล์ JSON: <code>{"frames":[{"t":12.4,"players":[{"id":"T3","team":0,"n":"7","x":5.2,"y":7.1}]}]}</code> หน่วยเมตร '+(mode==='5x5'?'x 0–28 ตามความยาว y 0–15 ตามความกว้าง':'x 0–15 ตามความกว้าง y 0–11 จากเส้นหลังใต้แป้น')+' · team 0 = ทีม A · CSV เปิดใน Excel/Google Sheets ได้</p></details>';
  }
  function mount(){
   const el=panel.querySelector('[data-l2d]');
   if(!el){if(root)unmount();return;}
   if(el===root)return;
   root=el;last=0;layerReset();
   if(!cur&&src==='demo'){if(!sim)sim=newSim();cur=stepSim(0);}
   if(src==='cam'){attachCam();calibUI();camStatus();}
   drawMarks();nodes();side();
   if(!raf)raf=requestAnimationFrame(loop);
  }
  function rerender(){
   const el=panel.querySelector('[data-l2d]');if(!el)return;const grid=panel.querySelector('.l2d-grid'),how=panel.querySelector('.l2d-how'),t=document.createElement('div');t.innerHTML=html();
   const [a,b,c]=t.children;el.replaceWith(a);if(grid)grid.replaceWith(b);if(how)how.replaceWith(c);mount();
  }
  function layerReset(){const l=root?.querySelector('.l2d-players');if(l)l.dataset.ids='';return !!l;}
  function unmount(){root=null;if(cam.url&&cam.vid&&!cam.vid.paused)cam.vid.pause();playing=false;if(raf){cancelAnimationFrame(raf);raf=0;}stopStream();dt_()?.flush?.();}
  new MutationObserver(mount).observe(panel,{childList:true});

  function download(kind){
   if(!rec.length){note('ยังไม่มีข้อมูลตำแหน่ง · กดเริ่มก่อน');return;}
   const d=new Date(),p=x=>String(x).padStart(2,'0'),base='SharkCourt-'+mode+'-live2d-'+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'_'+p(d.getHours())+p(d.getMinutes());
   if(kind==='csv'){const lines=['t_sec,id,team,team_name,number,name,x_m,y_m'],q=s=>'"'+String(s).replace(/"/g,'""')+'"';
    for(const f of rec)for(const pl of f.players){const pr=who(pl.team,pl.n);lines.push([f.t,pl.id,pl.team?'B':'A',q(tname(pl.team)),pl.n,q(pr?.name||''),pl.x,pl.y].join(','));}
    window.sharkSave?.(base+'.csv',new Blob(['\ufeff'+lines.join('\n')],{type:'text/csv'}),'บันทึกไฟล์ CSV แล้ว');note('สร้างไฟล์ CSV '+(lines.length-1).toLocaleString()+' แถว');return;}
   const body={app:'sharkcourt-live2d',version:2,mode,hz:HZ,teams:[0,1].map(t=>({side:t?'B':'A',name:tname(t),color:color(t)})),savedAt:d.toISOString(),frames:rec};
   window.sharkSave?.(base+'.json',new Blob([JSON.stringify(body)],{type:'application/json'}),'บันทึกข้อมูลตำแหน่งแล้ว');
   note('สร้างไฟล์ตำแหน่ง '+rec.length.toLocaleString()+' เฟรม');
  }
  function togglePlay(){
   if(src==='file'&&!file){note('เลือกไฟล์ตำแหน่งก่อน');return;}
   if(src==='cam'){
    if(!cam.stream&&!cam.url){note('เปิดกล้องสด หรือถ่าย/เลือกวิดีโอก่อน');return;}
    if(cam.calib){note('กด "เสร็จ" ที่การตั้งมุมสนามก่อน');return;}
    if(!cam.lm){ensureModel();note(cam.lmState==='error'?'โหลด AI ไม่ได้ · ลองรีเฟรชหน้า':'รอ AI โหลดเสร็จสักครู่ แล้วกดอีกครั้ง');return;}
    playing=!playing;if(cam.url){if(playing){cam.vid.playbackRate=speed;cam.vid.play().catch(()=>{});}else cam.vid.pause();}
    if(playing&&!cam.H)note('ยังไม่ได้ตั้งมุมสนาม · AI วาดโครงร่างให้ดูก่อน แต่ยังไม่ส่งตำแหน่งเข้าแผนที่');
    if(!playing)dt_()?.flush?.();cam.detAt=0;controls();return;}
   if(src==='file'&&fileI>=file.frames.length-1){fileI=0;cur=file.frames[0];}
   playing=!playing;last=0;if(!playing)dt_()?.flush?.();controls();
  }

  panel.addEventListener('click',ev=>{
   if(!ev.target.closest?.('.l2d,.l2d-grid'))return;
   const mk=ev.target.closest('[data-mark]');
   if(mk&&cam.calib){if(!cam.pending){note('แตะจุดบนวิดีโอก่อน แล้วค่อยแตะจุดบนแผนที่');return;}const [X,Y]=marks(mode)[+mk.dataset.mark];
    cam.pairs=cam.pairs.filter(p=>!(p.X===X&&p.Y===Y));cam.pairs.push({...cam.pending,X,Y});cam.pending=null;calibUI();drawMarks();drawOverlay();return;}
   if(cam.cv&&ev.target===cam.cv&&cam.calib){const r=cam.cv.getBoundingClientRect();cam.pending={u:clamp((ev.clientX-r.left)/r.width,0,1),v:clamp((ev.clientY-r.top)/r.height,0,1)};calibUI();drawMarks();drawOverlay();return;}
   const b=ev.target.closest('button');if(!b)return;
   if(b.dataset.l2dSrc){if(src===b.dataset.l2dSrc)return;if(cam.url&&cam.vid&&!cam.vid.paused)cam.vid.pause();if(src==='cam')stopStream();src=b.dataset.l2dSrc;playing=false;reset();cam.calib=false;
    if(src==='demo'){sim=newSim();cur=stepSim(0);}if(src==='file'&&file){fileI=0;cur=file.frames[0];}speed=1;msg='';rerender();return;}
   if(b.dataset.l2dPick){const [t,s]=b.dataset.l2dPick.split('-').map(Number);let lu=lineup(t).map(p=>p.slot).filter(x=>x>=0);
    if(lu.includes(s))lu=lu.filter(x=>x!==s);else{if(lu.length>=g.per)lu.shift();lu.push(s);}
    pref.lineup[t]=lu;keep();const now=lineup(t);panel.querySelectorAll('[data-l2d-pick^="'+t+'-"]').forEach(x=>x.setAttribute('aria-pressed',String(now.some(p=>p.slot===+x.dataset.l2dPick.split('-')[1]))));
    if(src==='demo'&&sim){sim.pl.filter(p=>p.team===t).forEach((p,i)=>{p.n=now[i].n||String(i+1);});cur=stepSim(0);layerReset();nodes();}return;}
   if(b.dataset.l2dTeam!==undefined||b.dataset.l2dNum!==undefined){const k=cam.tracks.find(t=>t.id===sel);if(!k)return;
    if(b.dataset.l2dTeam!==undefined){const nt=+b.dataset.l2dTeam;if(nt!==k.team)k.n='';k.team=nt;k.lock=true;}
    else{const n=b.dataset.l2dNum;if(k.n===n)k.n='';else{cam.tracks.forEach(t=>{if(t!==k&&t.team===k.team&&t.n===n)t.n='';});k.n=n;k.lock=true;}}
    if(cur){const p=cur.players.find(x=>x.id===k.id);if(p){p.team=k.team;p.n=k.n;}}renderAssign();dirty=true;nodes();return;}
   const k=b.dataset.l2d;if(!k)return;
   if(k==='play')togglePlay();
   else if(k==='reset'){if(cam.url&&cam.vid){cam.vid.pause();cam.vid.currentTime=0;}playing=false;reset();if(src==='demo'){sim=newSim();cur=stepSim(0);}if(src==='file'&&file)cur=file.frames[0];layerReset();nodes();side();controls();renderAssign();note('เริ่มใหม่แล้ว');}
   else if(k==='save'||k==='csv')download(k);
   else if(k==='live')useLive();
   else if(k==='calib'){if(!cam.stream&&!cam.url){note('เปิดกล้องหรือวิดีโอก่อน แล้วค่อยตั้งมุมสนาม');return;}setCalib(true);note('ตั้งมุมสนาม: แตะจุดบนวิดีโอ แล้วแตะจุดเดียวกันบนแผนที่');}
   else if(k==='cundo'){if(cam.pending)cam.pending=null;else cam.pairs.pop();calibUI();drawMarks();drawOverlay();}
   else if(k==='cdone')setCalib(false);
   else if(k==='hide'){const t=cam.tracks.find(x=>x.id===sel);if(t){t.hidden=!t.hidden;dirty=true;}renderAssign();}
   else if(k==='unsel'){sel=null;renderAssign();dirty=true;nodes();}
  });
  panel.addEventListener('change',ev=>{
   const t=ev.target;if(!t.closest?.('.l2d'))return;
   if(t.matches('[data-l2d-speed]')){speed=+t.value||1;if(src==='cam'&&cam.url&&cam.vid)cam.vid.playbackRate=speed;return;}
   if(t.matches('[data-l2d-opt]')){pref[t.dataset.l2dOpt]=t.checked;keep();nodes();return;}
   if(t.matches('[data-l2d-video]')){const f=t.files?.[0];t.value='';if(f)useFile(f);return;}
   if(t.matches('[data-l2d-file]')){const f=t.files?.[0];t.value='';if(!f)return;const fr=new FileReader();
    fr.onload=()=>{let j;try{j=JSON.parse(fr.result);}catch{note('เปิดไฟล์ไม่ได้ ไฟล์นี้ไม่ใช่ JSON');return;}
     const frames=(Array.isArray(j?.frames)?j.frames:Array.isArray(j)?j:[]).map(cleanFrame).filter(Boolean).sort((a,b)=>a.t-b.t);
     if(!frames.length){note('ไม่พบข้อมูลตำแหน่งในไฟล์นี้');return;}
     if(j?.mode&&j.mode!==mode)note('ไฟล์นี้เป็นของโหมด '+j.mode+' · ตำแหน่งอาจไม่ตรงสนาม');else note('เปิดไฟล์แล้ว · '+frames.length+' เฟรม กดเริ่มเพื่อเล่น'+(pref.heat?' · ระหว่างเล่นจะเก็บลง Heatmap':''));
     file={name:f.name,frames};reset();cur=frames[0];playing=false;layerReset();controls();nodes();};
    fr.readAsText(f);}
  });
  panel.addEventListener('input',ev=>{const t=ev.target;if(!t.matches?.('[data-l2d-seek]')||!file)return;fileI=clamp(+t.value,0,file.frames.length-1);cur=file.frames[fileI];playing=false;controls();nodes();side();});
  // Tap a dot to name it (camera AI); drag a dot while paused (tactics board).
  panel.addEventListener('pointerdown',ev=>{
   const n=ev.target.closest?.('.l2d-p');if(!n||!root)return;
   const svg=root.querySelector('svg.l2d-court');drag={id:n.dataset.id,svg,x:ev.clientX,y:ev.clientY,moved:false,can:!playing&&src!=='cam'};
   if(drag.can){n.setPointerCapture?.(ev.pointerId);ev.preventDefault();}
  });
  panel.addEventListener('pointermove',ev=>{
   if(!drag||!cur)return;if(Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)>5)drag.moved=true;if(!drag.can||!drag.moved)return;
   const m=drag.svg.getScreenCTM();if(!m)return;const pt=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(m.inverse());
   const p=cur.players.find(x=>x.id===drag.id);if(!p)return;p.x=clamp(pt.x/S,0,g.W);p.y=clamp(pt.y/S,0,g.H);
   const sp=sim?.pl.find(x=>x.id===drag.id);if(sp&&src==='demo'){sp.x=p.x;sp.y=p.y;sp.vx=sp.vy=0;}nodes();
  });
  panel.addEventListener('pointerup',()=>{if(drag&&!drag.moved&&src==='cam'){sel=sel===drag.id?null:drag.id;renderAssign();dirty=true;nodes();}drag=null;});
  panel.addEventListener('pointercancel',()=>{drag=null;});
  return {html};
 }
 return {create,heatSVG,heatCanvas,loadModel,BONES};
})();
