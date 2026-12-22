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
 // Two models, loaded once per page: a person detector finds everybody in the picture (also small, far people),
 // then the pose model runs on a crop around each person. The pose model alone sees only the few biggest people.
 let shared=null;
 function loadModel(){
  if(!shared){
   const abs=p=>new URL(p,document.baseURI).href;
   const bytes=m=>{const bin=atob(m.default),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a;};
   shared=(async()=>{
    let vision,base;
    try{vision=await import(abs(MP+'vision_bundle.mjs'));base=abs(MP+'wasm');}catch{vision=await import(CDN+'vision_bundle.mjs');base=CDN+'wasm';}
    const [fs,pose,person]=await Promise.all([vision.FilesetResolver.forVisionTasks(base),import(abs(MP+'pose_model.mjs')).then(bytes),import(abs(MP+'person_model.mjs')).then(bytes)]);
    const opt=d=>({baseOptions:{modelAssetBuffer:pose.slice(),delegate:d},runningMode:'IMAGE',numPoses:2,minPoseDetectionConfidence:.3,minPosePresenceConfidence:.3});
    let lm;try{lm=await vision.PoseLandmarker.createFromOptions(fs,opt('GPU'));}catch{lm=await vision.PoseLandmarker.createFromOptions(fs,opt('CPU'));}
    const finder=await vision.ObjectDetector.createFromOptions(fs,{baseOptions:{modelAssetBuffer:person,delegate:'CPU'},runningMode:'IMAGE',scoreThreshold:.3,maxResults:40,categoryAllowlist:['person']});
    return {pose:lm,finder};
   })();
   shared.catch(()=>{shared=null;});
  }
  return shared;
 }

 // ---- people boxes ({x,y,w,h} in 0–1 of the picture) ----
 const iou=(a,b)=>{const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);if(w<=0||h<=0)return 0;return w*h/(a.w*a.h+b.w*b.h-w*h);};
 // b is only a piece of the body a: mostly inside it, with the same width or the same height.
 const piece=(a,b)=>{const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);return w>0&&h>0&&b.w*b.h<=a.w*a.h&&w*h>b.w*b.h*.75&&(b.h>a.h*.75||b.w>a.w*.75);};
 // Looks at the whole picture, then at overlapping square parts of it so far people are large enough to find.
 function regions(W,H){const s=Math.min(W,H),L=Math.max(W,H),n=Math.max(1,Math.ceil((L-s*.2)/(s*.8))),out=[{x:0,y:0,w:W,h:H}];
  if(L>s*1.15)for(let i=0;i<n;i++){const o=Math.round((L-s)*(n>1?i/(n-1):.5));out.push(W>=H?{x:o,y:0,w:s,h:s}:{x:0,y:o,w:s,h:s});}return out;}
 const same=(p,b)=>{const a=p.box,dx=Math.abs(a.x+a.w/2-b.x-b.w/2),dy=Math.abs(a.y+a.h/2-b.y-b.h/2),r=a.h/b.h;
  const o=iou(a,b);return o>.3||(r>.55&&r<1.8&&dx<Math.max(a.w,b.w)*.4&&dy<b.h*.25)?1-o+dx+dy:9;};
 // Merge one detector pass into the list of people. Everybody keeps their own small number (no) while in view.
 function mergePeople(ppl,boxes,t,cap){
  const list=[];for(const b of boxes.slice().sort((a,b)=>b.s-a.s))if(!list.some(o=>iou(o,b)>.55))list.push(b);
  for(let i=list.length-1;i>=0;i--)if(list.some((o,j)=>j!==i&&piece(o,list[i])))list.splice(i,1);
  const e=[];for(const p of ppl)for(const b of list){const c=same(p,b);if(c<9)e.push({p,b,c});}
  e.sort((a,b)=>a.c-b.c);const up=new Set(),ub=new Set();
  for(const {p,b} of e){if(up.has(p)||ub.has(b))continue;up.add(p);ub.add(b);p.dx=b.x+b.w/2-p.box.x-p.box.w/2;p.dy=b.y+b.h-p.box.y-p.box.h;p.box={x:b.x,y:b.y,w:b.w,h:b.h};p.found=t;p.hit=true;}
  for(const b of list){if(ub.has(b)||ppl.length>=cap)continue;
   if(ppl.some(p=>iou(p.box,b)>.5||piece(p.box,b)))continue;// the same person seen in two parts
   let no=1;while(ppl.some(p=>p.no===no))no++;ppl.push({no,box:{x:b.x,y:b.y,w:b.w,h:b.h},l:[],wl:null,found:t,posed:-1,hit:true,dx:0,dy:0,d:null,id:null});}
  return ppl;
 }

 // ---- distance from the camera ----
 const FOCAL=.785;// focal length ÷ long side of the picture for a phone's main camera (about 65° wide)
 // Real standing height from MediaPipe's metric skeleton (nose to shoulders, hips, knees, ankles ≈ 0.9 of height).
 function stature(w){
  const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),M=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2}),leg=(h,k,a)=>D(w[h],w[k])+D(w[k],w[a]);
  const hip=M(w[23],w[24]),sh=M(w[11],w[12]);return (Math.max(leg(23,25,27),leg(24,26,28))+D(hip,sh)+D(sh,w[0]))/.9;
 }
 // Where must a body of this size stand so its joints land on these picture points? Least squares over the joints,
 // so bending, crouching or raised arms do not change the answer the way a plain box height would.
 function bodyDistance(l,w,aspect,focal,height){
  if(!w||w.length<33)return null;const W=Math.min(1,aspect),H=Math.min(1,1/aspect),tall=stature(w);if(!(tall>.6&&tall<3))return null;
  const s=height/tall,N=[[0,0,0],[0,0,0],[0,0,0]],r=[0,0,0];let n=0,y0=9,y1=-9;
  for(const i of [0,11,12,23,24,25,26,27,28]){const a=l[i];if(!a||(a.visibility??1)<.5||a.y>1.02||a.y<-.02)continue;n++;y0=Math.min(y0,a.y);y1=Math.max(y1,a.y);
   const X=w[i].x*s,Y=w[i].y*s,Z=w[i].z*s,x=(a.x-.5)*W/focal,y=(a.y-.5)*H/focal;
   for(const [row,b] of [[[1,0,-x],x*Z-X],[[0,1,-y],y*Z-Y]])for(let p=0;p<3;p++){r[p]+=row[p]*b;for(let q=0;q<3;q++)N[p][q]+=row[p]*row[q];}}
  if(n<4||y1-y0<.015)return null;const T=solve(N,r);if(!T||!(T[2]>.3))return null;const d=Math.hypot(...T);return d<80?d:null;
 }
 // Camera position from the court calibration (court → picture map Hi): solves the focal length, then where the camera stands.
 function cameraFrom(Hi,aspect){
  if(!Hi)return null;const W=Math.min(1,aspect),H=Math.min(1,1/aspect),h=Hi,c=j=>[(h[j]-.5*h[6+j])*W,(h[3+j]-.5*h[6+j])*H,h[6+j]],A=c(0),B=c(1),C=c(2);
  const n=(A[0]**2+A[1]**2+B[0]**2+B[1]**2)/2||1,p1=(A[0]*B[0]+A[1]*B[1])/n,q1=A[2]*B[2]/n,p2=(A[0]**2+A[1]**2-B[0]**2-B[1]**2)/n,q2=(A[2]**2-B[2]**2)/n;
  const k=-(4*p1*q1+p2*q2)/(4*p1*p1+p2*p2);if(!(k>0))return null;const f=1/Math.sqrt(k);if(f<.35||f>3.5)return null;
  const K=v=>[v[0]/f,v[1]/f,v[2]],a=K(A),b=K(B),t=K(C),la=Math.hypot(...a),lb=Math.hypot(...b);if(!(la>0&&lb>0)||la/lb>1.25||lb/la>1.25)return null;const m=2/(la+lb);
  const r1=a.map(v=>v/la),r2=b.map(v=>v/lb),r3=[r1[1]*r2[2]-r1[2]*r2[1],r1[2]*r2[0]-r1[0]*r2[2],r1[0]*r2[1]-r1[1]*r2[0]],T=t.map(v=>v*m),dot=r=>-(r[0]*T[0]+r[1]*T[1]+r[2]*T[2]);
  const cam={x:dot(r1),y:dot(r2),h:Math.abs(dot(r3)),f};return cam.h>.25&&cam.h<40&&Math.hypot(cam.x,cam.y)<150?cam:null;
 }

 // Experimental ball search by colour: orange/brown blobs that are round and not floor-sized.
 // Live camera extras in o: lum (previous luma, replaced each call) prefers moving blobs, skip (pixel polygons of
 // torsos and heads) ignores shirts and faces, size(u,v) is the expected radius in pixels from the court calibration,
 // min is the smallest blob in pixels, fix lists still look-alikes to ignore unless they move, and color 'yb' looks
 // for the FIBA 3×3 yellow-blue ball instead. The result's m is 1 when the blob moved since the last call.
 const inPoly=(x,y,q)=>{let c=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const [xi,yi]=q[i],[xj,yj]=q[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}return c;};
 const fixed=(o,u,v)=>!!o?.fix?.some(f=>Math.hypot(u-f.u,v-f.v)<Math.max(f.r*1.5,.015));
 function findBall(px,w,h,prev,o){
  if(o?.color==='yb')return findBallYB(px,w,h,prev,o);
  const N=w*h,mask=new Uint8Array(N),queue=new Int32Array(N),before=o?.lum?.length===N?o.lum:null,now=o?new Uint8Array(N):null;
  for(let i=0,j=0;i<N;i++,j+=4){
   const r=px[j],g=px[j+1],b=px[j+2];
   if(now)now[i]=(r*77+g*150+b*29)>>8;
   if(r>85&&r>g*1.32&&g>b*1.24&&g>r*.24&&r-b>58)mask[i]=1;
  }
  if(o)o.lum=now;
  const min=o?.min||12;let best=null,score=0;
  for(let i=0;i<N;i++){
   if(!mask[i])continue;
   let n=1,x0=w,y0=h,x1=0,y1=0,sx=0,sy=0,mv=0;
   queue[0]=i;mask[i]=0;
   for(let j=0;j<n;j++){
    const a=queue[j],x=a%w,y=(a-x)/w;
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);sx+=x;sy+=y;
    if(before&&Math.abs(now[a]-before[a])>16)mv++;
    for(const b of [x?a-1:-1,x<w-1?a+1:-1,a-w,a+w])if(mask[b]){mask[b]=0;queue[n++]=b}
   }
   const W=x1-x0+1,H=y1-y0+1,fill=n/(W*H),round=Math.min(W,H)/Math.max(W,H);
   if(n<min||round<.72||fill<.49||fill>.94||Math.max(W,H)>Math.min(w,h)*.16)continue;
   const cx=sx/n,cy=sy/n,u=cx/w,v=cy/h,r=(W+H)/4/w,near=prev?.r?Math.hypot(u-prev.u,v-prev.v):1;
   if(o?.skip?.some(q=>inPoly(cx,cy,q)))continue;
   const moving=!!before&&mv/n>.08;if(!moving&&fixed(o,u,v))continue;
   let s=round-Math.abs(fill-.78)+Math.min(.15,n/500)+(prev?.r?Math.max(0,.45-3*near):0);
   const e=o?.size?.(u,v);
   if(e){const k=(W+H)/4/e;if(k<.4||k>3.5)continue;s+=.3*(1-Math.min(1,Math.abs(Math.log(k))/1.25));}
   if(before)s+=moving?.3:near<.03?0:-.25;
   if(s>score){best={u,v,r,m:moving?1:0};score=s}
  }
  return best;
 }
 // FIBA 3×3 ball: yellow and blue panels. 1 = yellow, 2 = blue (hue, saturation and brightness from RGB).
 // Maple floors and skin are more orange than this yellow; pale or grey blues are left out.
 function ybClass(r,g,b){
  if(b<r&&b<g){const mx=r>g?r:g,d=mx-b;return mx>=90&&d>=mx*.38&&(r>=g?g-b>=d*.7:r-b>=d*.75)?1:0;}
  if(b>r&&b>g&&b>=45){const d=b-(r<g?r:g);return d>=b*.35&&g-r<=d*.83&&r-g<=d*.25?2:0;}
  return 0;
 }
 // Every yellow patch is tried as part of a ball: a ball-sized window around it must hold both colours, and yellow
 // must not continue outside it (lines, shirts, boards). A blue floor all around the ball is allowed; blue on one side
 // only (a yellow line along blue paint, a blue shirt next to the ball) counts only while the patch moves or follows
 // the last ball. Integral images keep each window to a few lookups.
 const YB_OFF=[[0,0],[.45,0],[-.45,0],[0,.45],[0,-.45],[.32,.32],[-.32,.32],[.32,-.32],[-.32,-.32]];
 function findBallYB(px,w,h,prev,o){
  const N=w*h,W1=w+1,S=W1*(h+1),k=o?.yb?.N===N?o.yb:{N,iy:new Int32Array(S),ib:new Int32Array(S),im:new Int32Array(S),cls:new Uint8Array(N),q:new Int32Array(N)};
  if(o)o.yb=k;
  const {iy,ib,im,cls,q}=k,before=o?.lum?.length===N?o.lum:null,now=new Uint8Array(N);
  for(let y=0,i=0;y<h;y++){
   let ry=0,rb=0,rm=0;const a=(y+1)*W1+1,z=y*W1+1;
   for(let x=0;x<w;x++,i++){
    const j=i*4,r=px[j],gg=px[j+1],b=px[j+2],l=(r*77+gg*150+b*29)>>8,c=ybClass(r,gg,b);
    now[i]=l;cls[i]=c;if(c===1)ry++;else if(c===2)rb++;
    if(before&&(l>before[i]?l-before[i]:before[i]-l)>16)rm++;
    iy[a+x]=iy[z+x]+ry;ib[a+x]=ib[z+x]+rb;im[a+x]=im[z+x]+rm;
   }
  }
  if(o)o.lum=now;
  const sum=(I,x0,y0,x1,y1)=>I[y1*W1+x1]-I[y0*W1+x1]-I[y1*W1+x0]+I[y0*W1+x0];
  const cl=(t,m)=>t<0?0:t>m?m:t|0;
  // Inner square ≈ disc of radius r; the ring runs from 1.15 r to 1.75 r.
  const win=(cx,cy,r)=>{
   const a=r*.886,x0=cl(Math.round(cx-a),w),x1=cl(Math.round(cx+a),w),y0=cl(Math.round(cy-a),h),y1=cl(Math.round(cy+a),h),A=(x1-x0)*(y1-y0);
   if(A<4)return null;
   const e=r*1.15,R=r*1.75,ex0=cl(Math.round(cx-e),w),ex1=cl(Math.round(cx+e),w),ey0=cl(Math.round(cy-e),h),ey1=cl(Math.round(cy+e),h),
    ox0=cl(Math.round(cx-R),w),ox1=cl(Math.round(cx+R),w),oy0=cl(Math.round(cy-R),h),oy1=cl(Math.round(cy+R),h),Ao=(ox1-ox0)*(oy1-oy0)-(ex1-ex0)*(ey1-ey0);
   const ring=I=>Ao>0?(sum(I,ox0,oy0,ox1,oy1)-sum(I,ex0,ey0,ex1,ey1))/Ao:0;
   // Blue on the four sides of the ring (top, bottom, left, right); sides cut off by the picture edge are left out.
   let lo=1,hi=0;const side=(a,b,c,d)=>{const n=(c-a)*(d-b);if(n<2)return;const f=sum(ib,a,b,c,d)/n;if(f<lo)lo=f;if(f>hi)hi=f;};
   side(ox0,oy0,ox1,ey0);side(ox0,ey1,ox1,oy1);side(ox0,ey0,ex0,ey1);side(ex1,ey0,ox1,ey1);
   return {fy:sum(iy,x0,y0,x1,y1)/A,fb:sum(ib,x0,y0,x1,y1)/A,oy:ring(iy),ob:ring(ib),asym:hi>lo?hi-lo:0,mv:before?sum(im,x0,y0,x1,y1)/A:0};
  };
  const minN=Math.max(2,(o?.min||8)>>2),maxSide=Math.min(w,h)*.16;
  let best=null,score=-1e9,seeds=0;
  for(let i=0;i<N&&seeds<400;i++){
   if(cls[i]!==1)continue;
   let n=1,x0=w,y0=h,x1=0,y1=0,sx=0,sy=0;q[0]=i;cls[i]=3;
   for(let j=0;j<n;j++){
    const a=q[j],x=a%w,y=(a-x)/w;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;sx+=x;sy+=y;
    if(x&&cls[a-1]===1){cls[a-1]=3;q[n++]=a-1}if(x<w-1&&cls[a+1]===1){cls[a+1]=3;q[n++]=a+1}
    if(y&&cls[a-w]===1){cls[a-w]=3;q[n++]=a-w}if(y<h-1&&cls[a+w]===1){cls[a+w]=3;q[n++]=a+w}
   }
   const m=Math.max(x1-x0+1,y1-y0+1),cx=sx/n,cy=sy/n;
   if(n<minN||m>maxSide||o?.skip?.some(p=>inPoly(cx,cy,p)))continue;
   seeds++;
   const e=o?.size?.(cx/w,cy/h)||0,rs=[m*.55,m*.8,m*1.1,m*1.5];if(e)rs.push(e,e*1.5);
   for(const r of rs){
    if(r<2||r<m*.5||e&&(r/e<.4||r/e>3.5))continue;
    for(const [dx,dy] of YB_OFF){
     const X=cx+dx*r,Y=cy+dy*r,t=win(X+.5,Y+.5,r);
     if(!t||t.fy<.08||t.fb<.08||t.oy>.3)continue;
     const base=t.fy+t.fb+2*Math.min(t.fy,t.fb)-2*t.oy-.25*t.ob;if(base<.7)continue;
     const u=X/w,v=Y/h,near=prev?.r?Math.hypot(u-prev.u,v-prev.v):1,moving=!!before&&t.mv>.08;
     if(!moving&&(fixed(o,u,v)||t.asym>.45&&near>=.03))continue;
     let s=base+(prev?.r?Math.max(0,.45-3*near):0);
     if(e)s+=.3*(1-Math.min(1,Math.abs(Math.log(r/e))/1.25));
     if(before)s+=moving?.3:near<.03?0:-.25;
     if(s>score){score=s;best={u,v,r:r/w,m:moving?1:0,c:'yb'};}
    }
   }
  }
  return best;
 }
 function ring(ctx,ball,w,h,label){
  if(!ball)return;const R=Math.max(8,ball.r*w+5),x=ball.u*w,y=ball.v*h,yb=ball.c==='yb';
  ctx.save();ctx.lineWidth=label?3:2;ctx.strokeStyle=yb?'#ffd21f':'#ff9f1a';ctx.shadowColor='#091124';ctx.shadowBlur=4;
  ctx.beginPath();ctx.arc(x,y,R,0,Math.PI*2);ctx.stroke();
  if(yb){ctx.shadowBlur=0;ctx.lineWidth=2;ctx.strokeStyle='#2f6bff';ctx.beginPath();ctx.arc(x,y,R+2.5,0,Math.PI*2);ctx.stroke();}
  if(label){ctx.shadowBlur=0;ctx.font='800 11px Inter, "IBM Plex Sans Thai", sans-serif';const t='🏀 ลูกบาส',tw=ctx.measureText(t).width;
   ctx.fillStyle=yb?'rgba(255,210,31,.95)':'rgba(255,159,26,.92)';ctx.fillRect(x-tw/2-5,y-R-23,tw+10,17);ctx.fillStyle=yb?'#0b1d4d':'#1a0d00';ctx.fillText(t,x-tw/2,y-R-10);}
  ctx.restore();
 }
 function create({mode,panel,data}){
  const g=GEO[mode],KEY='sc-live2d-'+mode+'-v1',OPP=['4','5','6','8','10'],clipId='l2d-clip-'+mode.replace('x','');
  let pref={v:2,ball:true,ballColor:'',bones:true,dist:true,focal:0,tall:175,people:0,focus:'0',numbered:false,lineup:[[],[]],trails:true,labels:true,heat:true,heatDemo:false,calib:[]};
  try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');pref={...pref,...s};if(!Array.isArray(pref.lineup)||!Array.isArray(pref.lineup[0]))pref.lineup=[Array.isArray(s.lineup)?s.lineup.filter(Number.isInteger):[],[]];
   if(!Array.isArray(pref.calib))pref.calib=[];pref.calib=pref.calib.filter(p=>[p?.u,p?.v,p?.X,p?.Y].every(Number.isFinite));
   if((s.v||0)<2){pref.bones=true;pref.v=2;}}catch{}
  // Everyone the camera sees is drawn; this caps how many people the AI looks for (more people, slower phone).
  const people=()=>Math.min(20,+pref.people||20);
  // Ball colour: FIBA 3×3 yellow-blue by default in 3×3, orange in 5×5. The iPad shows what the phone uses.
  const ballColor=()=>pref.ballColor==='yb'||pref.ballColor==='orange'?pref.ballColor:mode==='3x3'?'yb':'orange';
  const ballKind=()=>viewing()&&(mir.st?.bc==='yb'||mir.st?.bc==='orange')?mir.st.bc:ballColor();
  const ballName=()=>ballKind()==='yb'?'เหลือง-น้ำเงิน':'ส้ม';
  const keep=()=>{try{const {ws,opp,...o}=pref;localStorage.setItem(KEY,JSON.stringify(o));}catch{}};
  let src='cam',playing=false,speed=1,last=0,raf=0,root=null,msg='';
  let cur=null,rec=[],file=null,fileI=0,stats={},sim=null,drag=null,dirty=true,sideAt=0,sel=null,lastT=0;
  // camera AI state
  const cam={vid:null,cv:null,stream:null,url:'',name:'',lm:null,lmState:'',H:null,Hi:null,calib:false,pending:null,pairs:pref.calib.slice(),
   tracks:[],nextId:0,poses:[],ppl:[],job:null,pass:0,pos:null,aspect:0,prevT:0,rt:0,was:false,clock:0,lastV:-1,lastTs:0,detAt:0,fps:0,sample:null,err:''};
  if(cam.pairs.length>=4){cam.H=homography(cam.pairs);cam.Hi=cam.H&&invert(cam.H);}

  const dt_=()=>data?.()||null;
  const teamOf=t=>(window.SharkLink?.pair?.role==='cam'&&mir.teams?mir.teams[t]:dt_()?.teams?.[t])||null;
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
   if(heatOn()&&!linked())dt_()?.heat?.({...f,players:f.players.filter(p=>(src!=='cam'||approved(cam.tracks.find(k=>k.id===p.id)))&&p.x>=0&&p.y>=0&&p.x<g.W&&p.y<g.H)});
  }
  function reset(){cam.ball=null;cam.still=null;if(cam.ballO)cam.ballO.fix=[];cam.detAt=0;rec=[];stats={};sim=null;cur=null;fileI=0;cam.tracks=[];cam.nextId=0;cam.clock=0;cam.rt=0;cam.was=false;cam.prevT=0;cam.job=null;cam.ppl=[];cam.lastV=-1;cam.poses=[];sel=null;lastT=0;}

  // ---- One shared Live (link.js): the phone films and computes; the iPad shows the same picture, map, stats and Heatmap ----
  const L=window.SharkLink,mir={show:false,img:null,imgAt:0,stAt:0,sent:'',teams:null,st:null,other:'',pic:null,
   video:null,vstream:null,vt:-1,vLive:0,vidAt:0,vidOn:false,Hi:null,poses:[],ball:null,poseAt:0};
  const framed=()=>{try{return window.self!==window.top}catch{return true}};
  const PAGES='https://chirasinkitchadussadee-lgtm.github.io/sharkcourt-basket/';
  const PIDX=[0,11,12,13,14,15,16,23,24,25,26,27,28]; // landmarks the iPad needs to draw labels and bones
  const role=()=>L?.pair?.role||'';
  const viewing=()=>role()==='host'&&!!L?.open&&src==='cam'&&!cam.stream&&!cam.url;
  const linked=()=>role()==='cam'&&!!L?.open;
  const lsend=(k,o)=>L?.send({m:mode,k,...o});
  function sendTeams(force){
   const d=dt_(),body=JSON.stringify([0,1].map(t=>{const T=d?.teams?.[t];return {name:T?.name||'',color:T?.color||'',players:(T?.players||[]).map(p=>({n:p.n||'',name:p.name||'',h:p.h||''}))}}));
   if(!force&&body===mir.sent)return;if(lsend('teams',{teams:JSON.parse(body)}))mir.sent=body;
  }
  function sendPoses(){
   if(!linked())return;const r3=n=>Math.round(n*1000)/1000;
   lsend('pose',{p:cam.poses.slice(0,20).map(q=>{const f=poseInfo(q);return {i:f.tracked?f.id:'',t:f.team,n:f.n,h:f.hidden?1:0,a:f.counted?1:0,c:f.court?1:0,o:q.no||0,d:q.d?Math.round(q.d*10)/10:0,x:q.box?[r3(q.box.x),r3(q.box.y),r3(q.box.w),r3(q.box.h)]:0,u:r3(q.u),v:r3(q.v),l:PIDX.flatMap(ix=>{const a=q.l[ix];return a?[r3(a.x),r3(a.y),Math.round((a.visibility??1)*100)/100]:[null,null,0];})};}),
    b:cam.ball?{u:r3(cam.ball.u),v:r3(cam.ball.v),r:r3(cam.ball.r||0),c:cam.ball.c||''}:null});
  }
  function sendStatus(){if(!root?.getClientRects().length)return;mir.stAt=performance.now();L?.send({k:'st',mode,playing,H:!!cam.H,Hm:cam.H||null,live:!!(cam.stream||cam.url),lm:cam.lmState,seen:cam.poses.length,on:cam.tracks.filter(vis_).length,calib:cam.calib,ball:pref.ball?1:0,bc:ballColor(),dm:cam.pos?'court':pref.focal?'set':'body',msg});}
  // Ball detection runs on the phone: the iPad sends its choice there and follows what the phone reports.
  function sendBall(){if(viewing()){mir.ballAt=performance.now();lsend('cmd',{c:'ball',on:pref.ball?1:0,bc:ballColor()});}}
  function ballUI(){root?.querySelectorAll('[data-l2d-opt="ball"]').forEach(el=>el.checked=!!pref.ball);root?.querySelectorAll('[data-l2d-bc]').forEach(el=>el.value=ballColor());camStatus();}
  // Phone: about 2.5 small pictures a second (video plus the AI overlay) while the link is not backed up.
  function pump(now){
   if(now-mir.stAt>1000)sendStatus();
   const v=cam.vid;if(!(cam.stream||cam.url)||!v?.videoWidth||now-mir.imgAt<400||now-mir.vidAt<3500||L.busy())return;mir.imgAt=now;
   const c=mir.pic||(mir.pic=document.createElement('canvas')),w=480,h=Math.round(w*v.videoHeight/v.videoWidth);
   if(c.width!==w||c.height!==h){c.width=w;c.height=h;}const x=c.getContext('2d');x.drawImage(v,0,0,w,h);
   if(cam.cv?.width&&cam.cv.isConnected)x.drawImage(cam.cv,0,0,w,h);
   lsend('img',{d:c.toDataURL('image/jpeg',.55)});
  }
  function assignTrack(k,team,n,hidden){
   if(team===0||team===1){if(team!==k.team)k.n='';k.team=team;k.lock=true;}
   n=String(n??'').replace(/\D/g,'').slice(0,2);
   if(n!==k.n){if(n)cam.tracks.forEach(t=>{if(t!==k&&t.team===k.team&&t.n===n)t.n='';});k.n=n;if(n)k.lock=true;}
   k.hidden=!!hidden;
   if(cur){const p=cur.players.find(x=>x.id===k.id);if(p){p.team=k.team;p.n=k.n;}}
   dirty=true;renderAssign();nodes();
  }
  function dropMirror(){
   mir.img?.removeAttribute('src');root?.querySelector('.l2d-vbox')?.classList.remove('mir');
   if(src==='cam'&&!cam.stream&&!cam.url){if(playing){playing=false;dt_()?.flush?.();controls();}}
   attachCam();
  }
  function onLink(d){
   if(d.k==='st'){
    if(role()!=='host')return;
    if(d.mode!==mode){mir.other=d.mode==='5x5'||d.mode==='3x3'?d.mode:'';mir.st=null;linkUI();return;}
    mir.other='';mir.st=d;
    if(viewing()&&(d.bc==='yb'||d.bc==='orange')&&performance.now()-(mir.ballAt||0)>2500&&(d.bc!==ballColor()||!!d.ball!==!!pref.ball)){pref.ballColor=d.bc;pref.ball=!!d.ball;keep();ballUI();}
    mir.Hi=Array.isArray(d.Hm)&&d.Hm.length===9&&d.Hm.every(Number.isFinite)?invert(d.Hm):null;
    if(viewing()){const live=vidLive();lsend('vid',{ok:live||!root?.getClientRects().length?1:0,live:live?1:0});}
    if(viewing()&&playing!==!!d.playing){playing=!!d.playing;if(!playing)dt_()?.flush?.();controls();}
    linkUI();camStatus();return;
   }
   if(d.m!==mode)return;
   if(role()==='cam'){
    if(d.k==='teams'&&Array.isArray(d.teams)){mir.teams=d.teams.slice(0,2).map(T=>({name:String(T?.name||'').slice(0,40),color:/^#[0-9a-f]{6}$/i.test(T?.color||'')?T.color:'',
     players:(Array.isArray(T?.players)?T.players:[]).slice(0,15).map(p=>({n:String(p?.n??'').replace(/\D/g,'').slice(0,2),name:String(p?.name||'').slice(0,40),h:+p?.h>=100&&+p.h<=240?String(+p.h):''}))}));
     if(root){layerReset();dirty=true;renderAssign();}return;}
    if(d.k==='as'){const k=cam.tracks.find(x=>x.id===String(d.id));if(k)assignTrack(k,d.team,d.n,d.hidden);return;}
    if(d.k==='vid'){if(d.ok)mir.vidAt=performance.now();if(!!d.live!==mir.vidOn){mir.vidOn=!!d.live;linkUI();}return;}
    if(d.k==='cmd'){
     if(d.c==='play'&&!!d.on!==playing)togglePlay();
     else if(d.c==='reset')restart();
     else if(d.c==='ball'){pref.ball=!!d.on;if(d.bc==='yb'||d.bc==='orange')pref.ballColor=d.bc;cam.ball=null;cam.still=null;if(cam.ballO)cam.ballO.fix=[];keep();ballUI();}
     sendStatus();return;}
    return;
   }
   if(role()!=='host'||!viewing())return;
   if(d.k==='f'){
    const f=cleanFrame(d.f);if(!f)return;
    if(rec.length&&f.t<rec[rec.length-1].t-.5){reset();layerReset();}
    const ok=new Set((d.f.players||[]).filter(p=>p?.l).map(p=>String(p.id))),old=new Map(cam.tracks.map(k=>[k.id,k]));
    // frames sent before the phone heard about a tap made here must not undo it
    f.players=f.players.filter(p=>{const o=old.get(p.id);if(!o?.setAt||performance.now()-o.setAt>2500)return true;p.team=o.team;p.n=o.n;return !o.hidden;});
    cam.tracks=f.players.map(p=>Object.assign(old.get(p.id)||{id:p.id},{team:p.team,n:p.n,x:p.x,y:p.y,fresh:true,lock:ok.has(p.id),hidden:false}));
    if(sel&&old.has(sel)&&!cam.tracks.some(k=>k.id===sel))cam.tracks.push({...old.get(sel),fresh:false});
    cur=f;account(f);dirty=true;return;
   }
   if(d.k==='pose'&&Array.isArray(d.p)){
    mir.poses=d.p.slice(0,20).map(q=>{const l=[],a=Array.isArray(q?.l)?q.l:[];PIDX.forEach((ix,j)=>{const x=+a[j*3],y=+a[j*3+1];if(Number.isFinite(x)&&Number.isFinite(y))l[ix]={x,y,visibility:+a[j*3+2]||0};});
     const bx=Array.isArray(q?.x)&&q.x.length===4&&q.x.every(Number.isFinite)?{x:q.x[0],y:q.x[1],w:q.x[2],h:q.x[3]}:null;
     return (l[0]||bx)&&Number.isFinite(+q.u)&&Number.isFinite(+q.v)?{id:String(q.i||'').slice(0,16)||null,team:+q.t===1?1:0,n:String(q.n??'').replace(/\D/g,'').slice(0,2),h:!!q.h,a:!!q.a,c:!!q.c,no:Math.max(0,Math.min(99,+q.o||0)),d:+q.d>0?Math.min(99,+q.d):null,box:bx,u:+q.u,v:+q.v,l}:null;}).filter(Boolean);
    // Excluded people are not in the frames; keep a track for them so a tap can bring them back.
    for(const q of mir.poses)if(q.id&&q.h&&!cam.tracks.some(k=>k.id===q.id))cam.tracks.push({id:q.id,team:q.team,n:q.n,x:0,y:0,fresh:false,lock:true,hidden:true});
    const b=d.b;mir.ball=b&&[b.u,b.v,b.r].every(Number.isFinite)?{u:b.u,v:b.v,r:b.r,c:b.c==='yb'?'yb':''}:null;mir.poseAt=performance.now();return;
   }
   if(d.k==='img'&&typeof d.d==='string'&&d.d.startsWith('data:image/jpeg')&&d.d.length<400000){
    const box=root?.querySelector('.l2d-vbox');if(!box)return;
    const im=mir.img||(mir.img=Object.assign(new Image(),{className:'l2d-mirror',alt:'ภาพสดจากมือถือ'}));
    if(im.parentNode!==box)box.prepend(im);im.src=d.d;if(!box.classList.contains('mirv'))box.classList.add('has','mir');
   }
  }
  function onLinkState(s){
   if(s==='open'){if(role()==='host'){sendTeams(true);mir.show=false;}if(role()==='cam')sendStatus();}
   else{mir.st=null;mir.sent='';if(role()==='host')dropMirror();}
   linkUI();camStatus();
  }
  // iPad: the phone's live camera as video. Shown once frames arrive; the still pictures stay as fallback.
  const vidLive=()=>!!mir.vstream&&performance.now()-mir.vLive<2500;
  function onVideo(st){
   mir.vstream=st||null;mir.vt=-1;mir.vLive=0;
   if(!st){if(mir.video)mir.video.srcObject=null;attachCam();camStatus();return;}
   const v=mir.video||(mir.video=document.createElement('video'));
   v.className='l2d-mirv';v.muted=true;v.playsInline=true;v.autoplay=true;v.setAttribute('playsinline','');v.setAttribute('muted','');
   v.srcObject=st;v.play().catch(()=>{});attachCam();
  }
  function linkUI(){const el=root?.querySelector('.l2d-link');if(el)el.innerHTML=linkHtml();}
  function linkHtml(){
   if(framed()&&(mir.show||role()))return '<div class="l2d-linkbox"><b>⚠ ระบบมือถือ ↔ iPad ใช้ในหน้า claude.ai ไม่ได้</b><span>claude.ai ไม่ให้หน้าเว็บที่ฝังอยู่เชื่อมต่อเครื่องอื่นหรือเปิดกล้อง · เปิดเว็บจากลิงก์นี้บนทั้ง iPad และมือถือ</span><a class="btn primary" target="_blank" rel="noopener" href="'+PAGES+(mode==='5x5'?'#5/live':'#live')+'">เปิด SharkCourt Basket (GitHub Pages)</a></div>';
   const r=role();if(!L||!r)return '';
   const open=L.open,route=mode==='5x5'?'#5/live':'#live',btn=(k,t)=>'<button type="button" class="btn ghost" data-l2d="'+k+'">'+t+'</button>';
   if(r==='cam')return '<div class="l2d-linkbox"><b>📱 เครื่องนี้เป็นกล้อง · ส่งภาพและผลคำนวณให้ iPad</b><span class="'+(open?'ok':'')+'">● '+(open?'เชื่อม iPad แล้ว · ข้อมูลไปรวมที่ iPad'+(mir.vidOn?' · iPad เห็นวิดีโอสด':''):esc(L.detail||'กำลังเชื่อม iPad…'))+'</span>'+
    '<small>ขั้นตอนบนเครื่องนี้: ● กล้องสด (โครงกระดูกและระยะขึ้นเองทั้งสองเครื่อง) → ⌖ ตั้งมุมสนาม → ▶ เริ่มวิเคราะห์เพื่อเก็บสถิติ · ใส่เบอร์ผู้เล่นและดูสถิติจาก iPad ได้เลย</small><span class="l2d-linkbtns">'+btn('unlink','ยกเลิกการจับคู่')+'</span></div>';
   const st=mir.st,qr=!L.pair.used||mir.show;
   const line=mir.other?'⚠ มือถือเปิดโหมด '+(mir.other==='5x5'?'5×5':'3×3')+' อยู่ · ให้เปิดหน้า Live โหมดเดียวกันทั้งสองเครื่อง':
    open?(st?'เชื่อมมือถือแล้ว · '+(!st.live?'รอมือถือเปิด ● กล้องสด':st.calib?'มือถือกำลังตั้งมุมสนาม':!st.H?'เห็น '+st.seen+' คน · มือถือยังไม่ได้ตั้งมุมสนาม (กด ⌖ ที่มือถือ)':st.playing?'กำลังวิเคราะห์ · เห็น '+st.seen+' คน · บนสนาม '+st.on:'เห็น '+st.seen+' คน · กด ▶ เพื่อเริ่มเก็บสถิติ ได้จากเครื่องนี้'):'เชื่อมมือถือแล้ว'):
    esc(L.detail||(L.pair.used?'รอมือถือเปิดหน้า Live…':'รอมือถือสแกน QR…'));
   return '<div class="l2d-linkbox"><b>🔗 iPad ดูสด · มือถือเป็นกล้องและให้ AI คำนวณ</b><span class="'+(open&&!mir.other?'ok':mir.other?'bad':'')+'">● '+line+'</span>'+
    (st?.msg&&open&&!st.playing?'<small>มือถือ: '+esc(st.msg)+'</small>':'')+
    (qr?'<div class="l2d-qr"><div>'+(L.qr(L.link(route))||'<small>กำลังสร้าง QR…</small>')+'</div><small>สแกนด้วยกล้องมือถือครั้งเดียว · ครั้งต่อไปแค่เปิดหน้า Live ทั้งสองเครื่อง ระบบเชื่อมเอง · ไม่ต้องใช้ Wi-Fi เดียวกัน แค่มีอินเทอร์เน็ตทั้งสองเครื่อง (มือถือใช้ 4G/5G ได้)</small></div>':'')+
    '<span class="l2d-linkbtns">'+(L.pair.used?btn('mirror',mir.show?'ซ่อน QR':'แสดง QR (มือถือเครื่องใหม่)'):'')+btn('unlink','ยกเลิกการจับคู่')+'</span></div>';
  }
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
   const mv=viewing()&&vidLive(),m=!mv&&viewing()&&!!mir.img?.getAttribute('src');box.classList.toggle('mirv',mv);box.classList.toggle('mir',m);box.classList.toggle('has',!!(cam.stream||cam.url)||m||mv);
   if(mir.img&&m&&mir.img.parentNode!==box)box.prepend(mir.img);
   if(mir.video&&mir.vstream&&viewing()&&mir.video.parentNode!==box){box.prepend(mir.video);mir.video.play().catch(()=>{});}
   if(cam.stream&&v.paused)v.play().catch(()=>{});
   drawOverlay();
  }
  function stopStream(){if(cam.stream){if(L?.stream===cam.stream)L.setStream(null);cam.stream.getTracks().forEach(t=>t.stop());cam.stream=null;if(cam.vid)cam.vid.srcObject=null;}}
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
  async function useLive(resume){
   if(!navigator.mediaDevices?.getUserMedia){camBlocked('NoApi');return;}
   try{
    cam.blocked='';note('กำลังขอเปิดกล้อง…');
    const s=await Promise.race([navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false}),new Promise((_,no)=>setTimeout(()=>no(Object.assign(Error('timeout'),{name:'TimeoutError'})),8000))]);
    stopStream();if(cam.url){URL.revokeObjectURL(cam.url);cam.url='';}cam.stream=s;cam.name='กล้องสด';if(role()==='cam')L.setStream(s,mode);
    const v=vidEl();v.removeAttribute('src');v.srcObject=s;if(resume!==true){reset();playing=false;}else{cam.job=null;cam.prevT=0;}
    s.getVideoTracks()[0]?.addEventListener('ended',()=>{if(cam.stream===s)note('กล้องหยุดทำงาน (อาจมีแอปอื่นใช้อยู่) · กำลังเปิดใหม่เมื่อกลับมาที่หน้านี้ หรือกด ● กล้องสด อีกครั้ง');});
    ensureModel();attachCam();controls();camStatus();
    note(resume===true?'กล้องกลับมาทำงานแล้ว':'เปิดกล้องสดแล้ว · โครงกระดูกและระยะของทุกคนขึ้นเองเมื่อ AI พร้อม · '+(cam.H?'กด ▶ เพื่อเริ่มเก็บสถิติ':'จะเก็บสถิติให้กด ⌖ ตั้งมุมสนาม แล้วกด ▶'));
   }catch(e){camBlocked(e&&e.name);}
  }

  function ensureModel(){
   if(cam.lm||cam.lmState==='loading')return;cam.lmState='loading';camStatus();
   loadModel().then(lm=>{cam.lm=lm;cam.lmState='ready';camStatus();},e=>{cam.lmState='error';cam.err=String(e?.message||e).slice(0,160);camStatus();note('โหลด AI ไม่ได้ · ลองรีเฟรชหน้า หรือเปิดด้วย Safari/Chrome ตัวล่าสุด');});
  }
  const vis_=t=>!t.hidden&&t.fresh&&t.hits>=3;
  function camStatus(){
   const el=root?.querySelector('.l2d-cstat');if(!el)return;
   const ai=viewing()?(vidLive()?'วิดีโอสดและผลคำนวณจากมือถือ':'ภาพและผลคำนวณจากมือถือ'):{'':'AI ยังไม่โหลด',loading:'กำลังโหลด AI (ครั้งแรกประมาณ 26 MB)…',ready:'AI พร้อม',error:'โหลด AI ไม่ได้'}[cam.lmState];
   if(viewing()){const st=mir.st;el.innerHTML='<span class="ok">● '+ai+'</span><span class="'+(st?.H?'ok':'')+'">● '+(st?.H?'มือถือตั้งมุมสนามแล้ว':'มือถือยังไม่ได้ตั้งมุมสนาม')+'</span>'+(st?.live?'<span class="'+(st.seen?'ok':'')+'">● เห็น '+st.seen+' คน'+(st.playing?' · บนสนาม '+st.on:'')+'</span>'+(pref.ball?'<span class="'+(mir.ball?'ok':'')+'">● ลูกบาส ('+ballName()+') '+(mir.ball?'เห็น':'ไม่เห็น')+'</span>':''):'');return;}
   el.innerHTML='<span class="'+(cam.lmState==='ready'?'ok':cam.lmState==='error'?'bad':'')+'">● '+ai+'</span><span class="'+(cam.H?'ok':'')+'">● '+(cam.H?'ตั้งมุมสนามแล้ว ('+cam.pairs.length+' จุด)':'ยังไม่ได้ตั้งมุมสนาม')+'</span>'+
    (cam.stream||cam.url?'<span>● '+esc(cam.name)+'</span>':'')+(cam.lm&&(playing||cam.stream)?'<span class="'+(cam.poses.length?'ok':'')+'">● เห็น '+cam.poses.length+' คน'+(cam.H?' · บนสนาม '+cam.tracks.filter(vis_).length:'')+' · '+cam.fps.toFixed(0)+' ภาพ/วิ.</span>'+(pref.ball?'<span class="'+(cam.ball?'ok':'')+'">● ลูกบาส ('+ballName()+') '+(cam.ball?'เห็น':'ไม่เห็น')+'</span>':''):'')+
    (cam.lmState==='error'&&cam.err?'<span class="bad" title="'+esc(cam.err)+'">'+esc(cam.err.slice(0,60))+'</span>':'');
  }
  // Average shirt colour inside the torso (shoulders to hips) on a small copy of the frame.
  function torso(lms,px,W,H){
   const q=[lms[11],lms[12],lms[24],lms[23]];if(q.some(p=>!p))return null;let r=0,gg=0,b=0,n=0;
   for(let i=1;i<5;i++)for(let j=1;j<5;j++){const a=i/5,c=j/5,top={x:q[0].x+(q[1].x-q[0].x)*a,y:q[0].y+(q[1].y-q[0].y)*a},bot={x:q[3].x+(q[2].x-q[3].x)*a,y:q[3].y+(q[2].y-q[3].y)*a};
    const x=Math.round((top.x+(bot.x-top.x)*c)*W),y=Math.round((top.y+(bot.y-top.y)*c)*H);if(x<0||y<0||x>=W||y>=H)continue;const k=(y*W+x)*4;r+=px[k];gg+=px[k+1];b+=px[k+2];n++;}
   return n&&Number.isFinite(r/n+gg/n+b/n)?[r/n,gg/n,b/n]:null;
  }
  function teamFor(c){
   if(!c)return 0;const d=[0,1].map(t=>{const [r,gg,b]=rgb(color(t)),dr=c[0]-r,dg=c[1]-gg,db=c[2]-b,rm=(c[0]+r)/2;return Math.sqrt((2+rm/256)*dr*dr+4*dg*dg+(2+(255-rm)/256)*db*db);});
   return d[0]<=d[1]?0:1;
  }
  // One look at the picture is a job on a frozen copy of the frame: find people, then one skeleton per person.
  // It is spread over several screen refreshes so the page stays smooth; whoever does not fit keeps the last skeleton, moved along.
  const SLICE=22,BUDGET=320,e_=12;
  function detect(now){
   if(cam.job){step();return;}
   const v=cam.vid;if(!cam.lm||!v||v.readyState<2||!v.videoWidth)return;
   const vt=v.currentTime;if(cam.url&&vt===cam.lastV)return;
   const k=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight)),w=Math.round(v.videoWidth*k),h=Math.round(v.videoHeight*k);
   const c=cam.snap||(cam.snap=document.createElement('canvas'));if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
   c.getContext('2d').drawImage(v,0,0,w,h);if(!cam.crop)cam.crop=document.createElement('canvas');
   if(cam.detAt&&now>cam.detAt)cam.fps=cam.fps*.8+200/(now-cam.detAt);cam.detAt=now;
   cam.job={w,h,vt,now,start:performance.now(),todo:null};step();
  }
  function step(){
   const j=cam.job,t0=performance.now();
   try{
    do{
     if(!j.todo){
      const R=regions(j.w,j.h),list=cam.ppl.length?[R[cam.pass++%R.length]]:R,boxes=[];
      for(const r of list){const c=cam.crop,e=12,k=Math.min(1,480/Math.max(r.w,r.h));c.width=Math.round(r.w*k);c.height=Math.round(r.h*k);c.getContext('2d').drawImage(cam.snap,r.x,r.y,r.w,r.h,0,0,c.width,c.height);
       for(const d of cam.lm.finder.detect(c).detections){const b=d.boundingBox;boxes.push({x:(r.x+b.originX/k)/j.w,y:(r.y+b.originY/k)/j.h,w:b.width/k/j.w,h:b.height/k/j.h,s:d.categories[0].score*(r===R[0]?1:.95),
        // a body cut by the edge of this part is only half a box: leave it to the other parts
        cut:r!==R[0]&&((b.originX<e&&r.x>0)||(b.originX+b.width>c.width-e&&r.x+r.w<j.w)||(b.originY<e&&r.y>0)||(b.originY+b.height>c.height-e&&r.y+r.h<j.h))});}}
      const t=j.now/1000;cam.ppl.forEach(p=>{p.hit=p.fresh=false;p.dx=p.dy=0;});mergePeople(cam.ppl,boxes.filter(b=>!b.cut),t,people());
      // not found although this pass looked right at them
      for(const p of cam.ppl)p.lost=p.hit?0:(p.lost||0)+(list.some(r=>p.box.x*j.w>r.x+e_&&p.box.y*j.h>=r.y&&(p.box.x+p.box.w)*j.w<r.x+r.w-e_)&&p.box.h*j.h>j.h*.2?1:0);
      j.todo=cam.ppl.slice().sort((a,b)=>a.posed-b.posed);
     }else{const p=j.todo.shift();if(p)poseOne(p,j);}
     if(performance.now()-j.start>BUDGET){for(const p of j.todo)if(p.hit&&p.l.length)p.l=p.l.map(a=>a&&{...a,x:a.x+p.dx,y:a.y+p.dy});j.todo=[];}
    }while(j.todo.length&&performance.now()-t0<SLICE);
   }catch(e){cam.err=String(e?.message||e);cam.job=null;return;}
   if(!j.todo.length){cam.job=null;finish(j);}
  }
  // Skeleton of one person from a square crop around their box.
  function poseOne(p,j){
   const b=p.box,s=Math.max(b.w*j.w,b.h*j.h,24)*(p.miss%2?1.65:1.3),x0=(b.x+b.w/2)*j.w-s/2,y0=(b.y+b.h/2)*j.h-s/2,c=cam.crop,n=288;c.width=c.height=n;
   const x=c.getContext('2d');x.fillStyle='#808080';x.fillRect(0,0,n,n);const ax=Math.max(0,x0),ay=Math.max(0,y0),bx=Math.min(j.w,x0+s),by=Math.min(j.h,y0+s),t=j.now/1000;if(bx-ax<4||by-ay<4)return;
   x.drawImage(cam.snap,ax,ay,bx-ax,by-ay,(ax-x0)/s*n,(ay-y0)/s*n,(bx-ax)/s*n,(by-ay)/s*n);
   const r=cam.lm.pose.detect(c);p.posed=t;let best=null,bs=.28;
   (r.landmarks||[]).forEach((q,i)=>{const l=q.map(a=>({x:(x0+a.x*s)/j.w,y:(y0+a.y*s)/j.h,visibility:a.visibility??1})),o=bodyBox(l),v=o?iou(o,b):0;if(v>bs){bs=v;best={l,wl:r.worldLandmarks?.[i]||null,o};}});
   if(best){p.l=best.l;p.wl=best.wl;p.seenAt=t;p.fresh=true;p.miss=0;if(!p.hit)p.box=best.o;}else{p.miss=(p.miss||0)+1;if(!(t-p.seenAt<1.2)){p.l=[];p.wl=null;}else if(p.hit)p.l=p.l.map(a=>a&&{...a,x:a.x+p.dx,y:a.y+p.dy});}
  }
  function bodyBox(l){const a=l.filter(p=>p.visibility>.3);if(a.length<6)return null;const xs=a.map(p=>p.x),ys=a.map(p=>p.y),x=Math.min(...xs),X=Math.max(...xs),y=Math.min(...ys),Y=Math.max(...ys),h=Y-y;return {x,y:y-h*.09,w:Math.max(.004,X-x),h:h*1.12};}
  function finish(j){
   const t=j.now/1000,mid=p=>[(p.l[11].x+p.l[12].x+p.l[23].x+p.l[24].x)/4,(p.l[11].y+p.l[12].y+p.l[23].y+p.l[24].y)/4];
   // gone: not found again for a while; double: two entries that ended up on the same body
   const keepP=[];for(const p of cam.ppl.slice().sort((a,b)=>b.found-a.found||a.no-b.no)){
    if(t-p.found>(p.l.length?2.5:1)||(p.lost&&p.miss))continue;
    if(keepP.some(q=>piece(q.box,p.box)&&(!p.l.length||!q.l.length||t-p.found>.3)))continue;
    const twin=p.l.length&&keepP.find(q=>{if(!q.l.length)return false;const [ax,ay]=mid(p),[bx,by]=mid(q),k=j.w/j.h;return Math.hypot((ax-bx)*k,ay-by)<Math.min(p.box.h,q.box.h)*.07;});
    if(twin){if(!p.hit||iou(p.box,twin.box)>.5)continue;p.l=[];p.wl=null;}
    keepP.push(p);}
   cam.ppl=keepP.sort((a,b)=>a.no-b.no);
   if(cam.url){if(cam.lastV>=0){cam.dt=clamp(j.vt-cam.lastV,0,2);}else cam.dt=0;}else cam.dt=cam.prevT?clamp((j.now-cam.prevT)/1000,0,1):0;
   cam.clock+=cam.dt;if(playing&&cam.was)cam.rt+=cam.dt;cam.was=playing;cam.lastV=j.vt;cam.prevT=j.now;
   if(cam.aspect!==j.w/j.h){cam.aspect=j.w/j.h;cam.pos=cameraFrom(cam.Hi,cam.aspect);}
   processFrame(cam.snap,{landmarks:cam.ppl.map(p=>p.l),people:cam.ppl},j.w,j.h,!playing);
  }
  // Distance from the camera: with the court calibrated, from where the feet are on the floor; otherwise from body size.
  function measure(pose,p,X,Y){
   let d=null;const tr=p.id&&cam.tracks.find(k=>k.id===p.id),h=+who(tr?.team,tr?.n)?.h||pref.tall||175,f=pref.focal||cam.pos?.f||FOCAL;
   if(cam.pos&&X!==undefined)d=Math.hypot(X-cam.pos.x,Y-cam.pos.y,cam.pos.h-.9);
   else if(pose.l.length)d=bodyDistance(pose.l,p.wl,cam.aspect,f,h/100);
   if(d===null&&p.hit&&p.box.y>.01&&p.box.y+p.box.h<.985){const H=Math.min(1,1/cam.aspect);d=f*h/100/(p.box.h*H);}
   if(d!==null){const jump=p.d&&Math.abs(d-p.d)>Math.max(1.5,p.d*.35);p.d=p.d&&(!jump||(p.odd=(p.odd||0)+1)<3)?p.d+(d-p.d)*(jump?0:.35):d;if(!jump)p.odd=0;p.dAt=cam.clock;}
   else if(p.d&&cam.clock-p.dAt>1.5)p.d=null;
   pose.d=p.d;
  }
  // Ball: skip shirts and faces, compare blob size with a real ball at that spot on the court, prefer moving blobs,
  // and keep the last sighting for 0.35 s so the marker does not flicker.
  function ballSearch(px,sw,sh){
   const skip=[];
   for(const p of cam.poses){const l=p.l,q=[l[11],l[12],l[24],l[23]];if(!q.every(a=>a&&(a.visibility??1)>.3))continue;
    const cx=(q[0].x+q[1].x+q[2].x+q[3].x)/4,cy=(q[0].y+q[1].y+q[2].y+q[3].y)/4;skip.push(q.map(a=>[(cx+(a.x-cx)*.8)*sw,(cy+(a.y-cy)*.8)*sh]));
    const nz=l[0];if(nz&&(nz.visibility??1)>.3){const r=Math.max(3,Math.hypot((l[11].x-l[12].x)*sw,(l[11].y-l[12].y)*sh)*.45),x=nz.x*sw,y=nz.y*sh;skip.push([[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]]);}}
   const size=cam.H&&cam.Hi?(u,v)=>{const [X,Y]=apply(cam.H,u,v);if(!(X>-3&&Y>-3&&X<g.W+3&&Y<g.H+3))return 0;
    const a=apply(cam.Hi,X-.12,Y),b=apply(cam.Hi,X+.12,Y),c=apply(cam.Hi,X,Y-.12),d=apply(cam.Hi,X,Y+.12);
    return Math.max(Math.hypot((a[0]-b[0])*sw,(a[1]-b[1])*sh),Math.hypot((c[0]-d[0])*sw,(c[1]-d[1])*sh))/2;}:null;
   const o=cam.ballO||(cam.ballO={});o.skip=skip;o.size=size;o.min=sw>=600?8:12;o.color=ballColor();
   const b=findBall(px,sw,sh,cam.ball,o);
   // Something ball-like that stays in one spot for 4 s (a spare ball, a logo) is remembered and skipped until it moves.
   if(b&&!b.m){const st=cam.still;
    if(st&&Math.hypot(b.u-st.u,b.v-st.v)<Math.max(b.r*1.5,.012)){if(cam.clock-st.t>4){(o.fix||(o.fix=[])).push({u:b.u,v:b.v,r:b.r});if(o.fix.length>12)o.fix.shift();cam.still=null;cam.ball=null;return;}}
    else cam.still={u:b.u,v:b.v,t:cam.clock};}
   else cam.still=null;
   if(b){cam.ball=b;cam.ballT=cam.clock;}else if(cam.ball&&!(cam.clock-(cam.ballT??-9)<.35))cam.ball=null;
  }
  // preview: the live picture before ▶. Everybody is drawn and measured, nothing is recorded.
  function processFrame(v,res,width,height,preview=false){
   const sw=pref.ball?640:192,sh=Math.max(1,Math.round(sw*height/width));
   if(!cam.sample)cam.sample=document.createElement('canvas');
   const sc=cam.sample;if(sc.width!==sw||sc.height!==sh){sc.width=sw;sc.height=sh;}
   const sx=sc.getContext('2d',{willReadFrequently:true});sx.drawImage(v,0,0,sw,sh);const px=sx.getImageData(0,0,sw,sh).data;
   const dets=[];
   cam.poses=(res?.landmarks||[]).map((l,i)=>{
    const pp=res.people?.[i]||null,bx=pp?.box,body=l.length?l:bx?{11:{x:bx.x+bx.w*.35,y:bx.y+bx.h*.22},12:{x:bx.x+bx.w*.65,y:bx.y+bx.h*.22},23:{x:bx.x+bx.w*.35,y:bx.y+bx.h*.48},24:{x:bx.x+bx.w*.65,y:bx.y+bx.h*.48}}:l;
    if(pp&&(pp.fresh||!pp.shirt))pp.shirt=torso(body,px,sw,sh);// a skeleton carried over from an earlier look is not on the shirt any more
    const shirt=pp?pp.shirt:torso(body,px,sw,sh),tm=teamFor(shirt),A=[l[27],l[28]].filter(p=>p&&(p.visibility??1)>.3);
    let u,vv,foot=A.length>0;if(!l.length&&bx){u=bx.x+bx.w/2;vv=bx.y+bx.h;foot=vv<.985;}
    else if(A.length){u=A.reduce((s,p)=>s+p.x,0)/A.length;vv=Math.max(...A.map(p=>p.y));}
    else{const hip=[l[23],l[24]],sh2=[l[11],l[12]];u=(hip[0].x+hip[1].x)/2;const hy=(hip[0].y+hip[1].y)/2,sy=(sh2[0].y+sh2[1].y)/2;vv=hy+(hy-sy)*1.7;}
    const pose={l,team:tm,u,v:vv,id:null,no:pp?.no||i+1,box:bx||null,d:null};let at=[];
    if(cam.H&&foot){const [X,Y]=at=apply(cam.H,u,vv);if(X>=0&&Y>=0&&X<g.W&&Y<g.H){pose.court=true;dets.push({x:X,y:Y,team:tm,pose,shirt});}}
    if(pp)measure(pose,pp,...at);
    return pose;});
   if(pref.ball)ballSearch(px,sw,sh);else cam.ball=null;
   lastT=cam.clock;
   if(!cam.H){sendPoses();return;}track(dets,cam.clock);res.people?.forEach((p,i)=>{p.id=cam.poses[i].id||p.id;});sendPoses();
   if(preview)return;
   const f={t:+cam.rt.toFixed(2),players:cam.tracks.filter(vis_).map(t=>({id:t.id,team:t.team,n:t.n,x:+t.x.toFixed(2),y:+t.y.toFixed(2)})),ball:null};
   if(cam.ball){const [x,y]=apply(cam.H,cam.ball.u,cam.ball.v);if(x>=0&&y>=0&&x<g.W&&y<g.H)f.ball={x:+x.toFixed(2),y:+y.toFixed(2)}}
   cur=f;account(f);dirty=true;
   if(linked())lsend('f',{f:{...f,players:f.players.map(p=>cam.tracks.find(k=>k.id===p.id)?.lock?{...p,l:1}:p)}});
  }
  // Match only mutual bests. Ambiguous observations cannot create replacement IDs.
  function track(dets,t){
   const edges=[],held=new Set();
   for(const k of cam.tracks){
    k.fresh=false;
    const dt=t-k.seen;
    if(dt>1.3||dt<0)continue;
    for(const d of dets){
     const travel=Math.hypot(k.x-d.x,k.y-d.y);
     if(travel>Math.min(3.7,.55+9*dt))continue;
     const look=k.shirt&&d.shirt?Math.hypot(...k.shirt.map((v,i)=>v-d.shirt[i])):0;
     if(look>105||(dt>.55&&(!d.shirt||look>50)))continue;
     const ahead=Math.min(dt,.55);
     const cost=Math.hypot(k.x+k.vx*ahead-d.x,k.y+k.vy*ahead-d.y)+look*.011+(d.team!==k.observed ? .35:0);
     edges.push({d,k,cost});
    }
   }
   edges.sort((a,b)=>a.cost-b.cost);
   const used=new Set(),taken=new Set();
   for(const e of edges){
    const {d,k,cost}=e;
    if(used.has(k)||taken.has(d))continue;
    const conflict=edges.some(o=>o!==e&&(o.k===k||o.d===d)&&!used.has(o.k)&&!taken.has(o.d)&&o.cost<cost+.3);
    if(conflict){held.add(d);continue}
    if(held.has(d)||edges.some(o=>o.k===k&&held.has(o.d)&&o.cost<=cost))continue;
    const dt=Math.max(.05,t-k.seen);
    k.vx=clamp(.45*k.vx+.55*(d.x-k.x)/dt,-8,8);k.vy=clamp(.45*k.vy+.55*(d.y-k.y)/dt,-8,8);
    k.x=d.x;k.y=d.y;k.seen=t;k.fresh=true;k.hits++;
    if(!k.lock){
     k.votes[d.team]++;k.team=k.votes[1]>k.votes[0]?1:0;
     if(k.hits>=3){k.lock=true;k.observed=k.team}
    }
    if(d.shirt)k.shirt=k.shirt?k.shirt.map((v,i)=>v*.9+d.shirt[i]*.1):d.shirt;
    d.pose.id=k.id;used.add(k);taken.add(d);
   }
   // A numbered (or excluded) person lost behind others for up to 12 s gets the same track back,
   // but only when exactly one lost player and one new observation fit each other.
   const spare=dets.filter(d=>!taken.has(d)&&!held.has(d)&&!edges.some(e=>e.d===d&&!used.has(e.k)));
   const fits=(k,d)=>{const gap=t-k.seen;return (k.n||k.hidden)&&!used.has(k)&&gap>1.3&&gap<12&&(k.hidden||k.team===d.team)&&
    Math.hypot(k.x-d.x,k.y-d.y)<Math.min(6,1+1.5*gap)&&(!k.shirt||!d.shirt||Math.hypot(...k.shirt.map((v,i)=>v-d.shirt[i]))<50);};
   for(const d of spare){
    const c=cam.tracks.filter(k=>fits(k,d));if(c.length!==1||spare.some(o=>o!==d&&fits(c[0],o)))continue;
    const k=c[0];k.x=d.x;k.y=d.y;k.vx=k.vy=0;k.seen=t;k.fresh=true;k.hits++;
    if(d.shirt)k.shirt=k.shirt?k.shirt.map((v,i)=>v*.9+d.shirt[i]*.1):d.shirt;
    d.pose.id=k.id;used.add(k);taken.add(d);
   }
   for(const d of dets){
    if(taken.has(d)||held.has(d)||edges.some(e=>e.d===d&&!used.has(e.k)))continue;
    const k={id:'T'+(++cam.nextId),team:d.team,observed:d.team,n:'',x:d.x,y:d.y,seen:t,vx:0,vy:0,shirt:d.shirt,
     votes:[d.team?0:1,d.team?1:0],hits:1,fresh:true,lock:false,hidden:false};
    cam.tracks.push(k);d.pose.id=k.id;
   }
   cam.tracks=cam.tracks.filter(k=>t-k.seen<(k.n||k.hidden?90:3)||k.id===sel);
  }
  function approved(k){
   return !!(k&&k.fresh&&k.lock&&!k.hidden&&(pref.focus==='both'||Number(pref.focus)===k.team)&&(!pref.numbered||who(k.team,k.n)));
  }

  // One description per detected person for the overlay, the iPad and taps: tracked on court, excluded, counted in Heatmap.
  function poseInfo(p){
   if(viewing())return {id:p.id,tracked:!!p.id,court:!!p.c,team:p.team,n:p.n||'',hidden:!!p.h,counted:!!p.a};
   const k=p.id?cam.tracks.find(t=>t.id===p.id):null;
   return {id:k?.id||null,tracked:!!k,court:!!p.court,team:k?k.team:p.team,n:k?.n||'',hidden:!!k?.hidden,counted:playing&&approved(k)};
  }
  const JOINTS=[0,11,12,13,14,15,16,23,24,25,26,27,28],seen_=a=>a&&(a.visibility??1)>=.25;
  const far=d=>pref.dist&&d?' · '+d.toFixed(1)+' ม.':'';
  function poseLabel(f,i,hasH){
   if(!hasH)return 'คน '+i;if(f.hidden)return '✕ ไม่เอา';if(!f.tracked)return f.court?'กำลังจับ…':'นอกสนาม';
   const pr=who(f.team,f.n);return (f.n?'#'+f.n+(pr?.name?' '+pr.name:''):tname(f.team)+' ('+i+')')+(f.counted?' ✓':'');
  }
  // People to draw and tap: the iPad shows the phone's; skeletons show as soon as the live camera is open, before ▶ and without a calibrated court.
  const shownPoses=()=>viewing()?mir.poses:cam.calib?[]:cam.poses;
  function drawOverlay(){
   const mv=viewing(),c=cam.cv,v=mv?mir.video:cam.vid;if(!c||!v||!c.isConnected)return;
   if(mv&&!c.parentNode?.classList.contains('mirv'))return;
   if(mv&&performance.now()-mir.poseAt>1000)mir.poses=[];
   const Hi=mv?mir.Hi:cam.Hi,poses=shownPoses(),ball=mv?mir.ball:cam.ball;
   const w=c.clientWidth,h=c.clientHeight,dpr=Math.min(2,devicePixelRatio||1);if(!w||!h)return;
   if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}
   const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
   if(Hi){x.strokeStyle='rgba(255,214,0,.6)';x.lineWidth=1.5;x.setLineDash([6,5]);
    const P=(X,Y)=>{const [u,vv]=apply(Hi,X,Y);return [u*w,vv*h];};
    const edge=(a,b)=>{x.beginPath();for(let i=0;i<=20;i++){const [px,py]=P(a[0]+(b[0]-a[0])*i/20,a[1]+(b[1]-a[1])*i/20);i?x.lineTo(px,py):x.moveTo(px,py);}x.stroke();};
    const C=[[0,0],[g.W,0],[g.W,g.H],[0,g.H]];C.forEach((p,i)=>edge(p,C[(i+1)%4]));if(mode==='5x5')edge([14,0],[14,15]);x.setLineDash([]);}
   if(pref.ball)ring(x,ball,w,h,true);
   const hasH=mv?!!mir.Hi:!!cam.H,tags=[];let i=0;
   for(const p of poses){
    i++;const f=poseInfo(p),L=p.l,picked=!!f.id&&f.id===sel,off=f.hidden||(hasH&&!f.tracked),col=off?'#a4afc2':color(f.team);
    x.save();x.lineCap='round';x.lineJoin='round';x.globalAlpha=off?.75:1;
    if(p.box&&(!pref.bones||!L.some(seen_))){x.strokeStyle=col;x.lineWidth=2;x.strokeRect(p.box.x*w,p.box.y*h,p.box.w*w,p.box.h*h);}
    if(pref.bones){
     const path=()=>{x.beginPath();for(const [a,b] of BONES){const A=L[a],B=L[b];if(!seen_(A)||!seen_(B))continue;x.moveTo(A.x*w,A.y*h);x.lineTo(B.x*w,B.y*h);}};
     if(picked){x.strokeStyle='#ffffff';x.lineWidth=8;path();x.stroke();}
     x.strokeStyle=col;x.lineWidth=picked?4.5:3;x.shadowColor='rgba(0,0,0,.6)';x.shadowBlur=3;if(off&&!f.hidden)x.setLineDash([5,5]);path();x.stroke();x.setLineDash([]);x.shadowBlur=0;
     x.fillStyle='#ffffff';for(const j of JOINTS){const a=L[j];if(j&&seen_(a)){x.beginPath();x.arc(a.x*w,a.y*h,2.4,0,7);x.fill();}}
     const hd=L[0],s1=L[11],s2=L[12];if(seen_(hd)){const r=seen_(s1)&&seen_(s2)?Math.max(5,Math.hypot((s1.x-s2.x)*w,(s1.y-s2.y)*h)*.3):6;x.strokeStyle=col;x.lineWidth=2.5;x.beginPath();x.arc(hd.x*w,hd.y*h,r,0,7);x.stroke();}
    }
    x.fillStyle='#ffd600';x.beginPath();x.arc(p.u*w,p.v*h,4,0,7);x.fill();
    const top=Math.min(...L.filter(seen_).map(a=>a.y*h),p.box?p.box.y*h+8:9e9,p.v*h),cx=(seen_(L[0])?L[0].x:p.u)*w,lab=poseLabel(f,p.no||i,hasH)+far(p.d)+(picked?' ◀':'');
    x.font='700 12px Inter, "IBM Plex Sans Thai", sans-serif';const tw=x.measureText(lab).width,lx=clamp(cx-tw/2-6,0,Math.max(0,w-tw-12)),y0=Math.max(2,top-26);let ly=y0;
    // crowded: stack the name tags upwards instead of on top of each other
    for(let k=0;k<8;k++){const o=tags.find(o=>lx<o[0]+o[2]&&lx+tw+12>o[0]&&ly<o[1]+19&&ly+19>o[1]);if(!o)break;ly=o[1]-19;if(ly<2){ly=y0;break;}}tags.push([lx,ly,tw+13]);
    x.fillStyle=off?'rgba(30,38,52,.88)':col;x.fillRect(lx,ly,tw+12,18);x.fillStyle=off?'#e8eef7':ink(col);x.fillText(lab,lx+6,ly+13);
    if(picked){x.strokeStyle='#ffffff';x.lineWidth=2;x.strokeRect(lx-1,ly-1,tw+14,20);}
    x.restore();
   }
   if(!mv&&cam.calib){cam.pairs.forEach((p,i)=>{x.fillStyle='#ffd600';x.beginPath();x.arc(p.u*w,p.v*h,8,0,7);x.fill();x.fillStyle='#0b1220';x.font='800 11px Inter, sans-serif';x.textAlign='center';x.fillText(String(i+1),p.u*w,p.v*h+4);x.textAlign='start';});
    if(cam.pending){const px=cam.pending.u*w,py=cam.pending.v*h;x.strokeStyle='#ffd600';x.lineWidth=2;x.beginPath();x.arc(px,py,11,0,7);x.moveTo(px-18,py);x.lineTo(px+18,py);x.moveTo(px,py-18);x.lineTo(px,py+18);x.stroke();}}
  }
  // Everybody in the picture, nearest first, with the estimated distance (phone and iPad).
  function distUI(){
   const el=root?.querySelector('.l2d-dist');if(!el)return;const list=shownPoses(),m=viewing()?mir.st?.dm:cam.pos?'court':pref.focal?'set':'body',on=viewing()?!!mir.st?.live:!!(cam.stream||cam.url);
   el.hidden=!pref.dist||!on||(!list.length&&!cam.lm&&!viewing());if(el.hidden)return;
   const hasH=viewing()?!!mir.Hi:!!cam.H,rows=list.map((p,i)=>({p,f:poseInfo(p),i:p.no||i+1})).sort((a,b)=>(a.p.d||99)-(b.p.d||99));
   const html='<div class="l2d-dhead"><b>ระยะห่างจากกล้อง · เห็น '+rows.length+' คน</b><small>'+(m==='court'?'คำนวณจากมุมสนาม'+(cam.pos&&!viewing()?' · กล้องสูง ≈ '+cam.pos.h.toFixed(1)+' ม.':''):m==='set'?'คำนวณจากขนาดตัว · ปรับกับระยะจริงแล้ว':'ประมาณจากขนาดตัว · '+(hasH?'กดปรับระยะที่เครื่องกล้องเพื่อให้แม่นขึ้น':'ตั้งมุมสนามหรือปรับระยะเพื่อให้แม่นขึ้น'))+'</small>'+
    (m!=='court'&&!viewing()?'<button type="button" class="btn ghost" data-l2d="distset">ปรับระยะให้แม่น</button>':'')+'</div>'+
    (rows.length?'<ol>'+rows.map(({p,f,i})=>'<li'+(f.hidden?' class="off"':'')+'><i style="background:'+(f.hidden||(hasH&&!f.tracked)?'#a4afc2':color(f.team))+'"></i><span>'+esc(poseLabel(f,i,hasH))+'</span><b>'+(p.d?'≈ '+p.d.toFixed(1)+' ม.':'–')+'</b></li>').join('')+'</ol>':'<small>ยังไม่เห็นใครในภาพ</small>');
   if(el.dataset.h!==html){el.dataset.h=html;const b=el.querySelector('button');if(b&&html.includes('distset')){const t=document.createElement('div');t.innerHTML=html;[...el.children].slice(1).forEach(n=>n.remove());el.querySelector('.l2d-dhead b').textContent=t.querySelector('b').textContent;el.querySelector('.l2d-dhead small').textContent=t.querySelector('small').textContent;[...t.children].slice(1).forEach(n=>el.append(n));}else el.innerHTML=html;}
  }
  async function setDistance(){
   const v=await window.scAsk?.('ให้คนหนึ่งยืนเต็มตัวในภาพ ใกล้กล้องกว่าคนอื่น แล้ววัดระยะจริงจากกล้องถึงคนนั้น ใส่เป็นเมตร (เช่น 5) · ใส่ 0 เพื่อกลับค่าเริ่มต้น',{input:'',ok:'ปรับระยะ'});if(v==null)return;
   const real=parseFloat(String(v).replace(',','.'));if(real===0){pref.focal=0;keep();cam.ppl.forEach(p=>p.d=null);note('กลับไปใช้ค่าเริ่มต้นแล้ว');return;}
   const near=cam.ppl.filter(p=>p.d&&p.l.length).sort((a,b)=>a.d-b.d)[0];if(!(real>=.5&&real<=60)){note('ใส่ระยะเป็นเมตร ระหว่าง 0.5 ถึง 60');return;}if(!near){note('ยังไม่เห็นคนเต็มตัวในภาพ · ลองอีกครั้ง');return;}
   const f=(pref.focal||FOCAL)*real/near.d;if(f<.3||f>4){note('ค่าที่ใส่ต่างจากที่เห็นในภาพมากเกินไป · ตรวจระยะแล้วลองอีกครั้ง');return;}
   pref.focal=f;keep();cam.ppl.forEach(p=>p.d=null);note('ปรับระยะแล้ว · ใช้กับกล้องและระดับซูมนี้');
  }
  function drawMarks(){
   const gm=root?.querySelector('.l2d-marks');if(!gm)return;
   if(!(src==='cam'&&cam.calib)){gm.innerHTML='';return;}
   gm.innerHTML=marks(mode).map(([X,Y],i)=>{const k=cam.pairs.findIndex(p=>p.X===X&&p.Y===Y);return '<g class="l2d-mark'+(k>=0?' used':'')+(cam.pending?' ready':'')+'" data-mark="'+i+'" transform="translate('+X*S+','+Y*S+')"><circle r="8" class="hit"/><circle r="3.6"/>'+(k>=0?'<text>'+(k+1)+'</text>':'')+'</g>';}).join('');
  }
  function calibUI(){
   const el=root?.querySelector('.l2d-calib');if(!el)return;
   root.querySelector('.l2d-vbox')?.classList.toggle('calib',!!cam.calib);el.hidden=!cam.calib;if(!cam.calib)return;
   el.innerHTML='<b>ตั้งมุมสนาม · '+cam.pairs.length+' คู่</b><span>'+(cam.pending?'② แตะจุดสีเหลืองบนแผนที่ที่ตรงกับจุดนั้น':'① แตะจุดบนวิดีโอที่เป็นมุมหรือเส้นสนาม เช่น มุมสนาม มุมเขตโทษ กลางสนาม')+' · ต้องการอย่างน้อย 4 คู่ กระจายให้ทั่วสนาม</span>'+
    '<button type="button" class="btn ghost" data-l2d="cundo"'+(cam.pairs.length||cam.pending?'':' disabled')+'>ย้อนจุด</button><button type="button" class="btn primary" data-l2d="cdone"'+(cam.pairs.length>=4?'':' disabled')+'>เสร็จ</button>';
  }
  function setCalib(on){
   cam.calib=on;cam.pending=null;
   if(on){cam.pairs=[];cam.job=null;if(cam.url&&!cam.vid.paused)cam.vid.pause();playing=false;controls();}
   else{const H=homography(cam.pairs),Hi=H&&invert(H);if(!Hi){note('จุดที่แตะใช้ไม่ได้ · เลือกจุดที่กระจายกว่านี้ อย่าให้อยู่บนเส้นตรงเดียวกัน');cam.calib=true;return;}
    cam.H=H;cam.Hi=Hi;cam.aspect=0;cam.pos=null;pref.calib=cam.pairs.slice();keep();reset();note('ตั้งมุมสนามแล้ว · เส้นประสีเหลืองบนวิดีโอควรทับเส้นสนามจริง ถ้าไม่ตรงให้ตั้งใหม่ · กด ▶ เริ่มเก็บสถิติ');}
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
      (pr?.photo?'<image href="'+pr.photo+'" x="-5.6" y="-5.6" width="11.2" height="11.2" preserveAspectRatio="xMidYMid slice" clip-path="url(#'+clipId+')"/><text class="l2d-badge" x="5" y="-4.4">'+esc(p.n)+'</text>':'<text class="l2d-no" fill="'+ink(col)+'">'+esc(p.n||(src==='cam'?p.id:'?'))+'</text>')+
      '<text class="l2d-name" y="13">'+esc(pr?.name||'')+'</text></g>';}).join('');
    trails.innerHTML=list.map(p=>'<polyline data-id="'+esc(p.id)+'" stroke="'+color(p.team)+'"/>').join('');
   }
   const map=new Map(list.map(p=>[p.id,p]));
   layer.querySelectorAll('.l2d-p').forEach(n=>{const p=map.get(n.dataset.id);if(p)n.setAttribute('transform','translate('+(p.x*S).toFixed(1)+','+(p.y*S).toFixed(1)+')');});
   root.classList.toggle('no-labels',!pref.labels);
   if(pref.trails){const tail=rec.slice(-25);trails.querySelectorAll('polyline').forEach(l=>{const id=l.dataset.id;l.setAttribute('points',tail.map(f=>{const p=f.players.find(x=>x.id===id);return p?(p.x*S).toFixed(1)+','+(p.y*S).toFixed(1):'';}).filter(Boolean).join(' '));});}
   trails.style.display=pref.trails?'':'none';
   const b=root.querySelector('.l2d-ball');b.classList.toggle('yb',ballKind()==='yb');if(cur?.ball){b.setAttribute('cx',(cur.ball.x*S).toFixed(1));b.setAttribute('cy',(cur.ball.y*S).toFixed(1));}else b.setAttribute('cx',-50);
  }
  function side(){
   if(!root)return;const info=root.querySelector('[data-lock]');if(info)info.textContent=summary();
   const t=cur?.t||0,el=root.querySelector('.l2d-time');if(el)el.textContent=Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
   const f=root.querySelector('.l2d-frames');if(f)f.textContent=rec.length.toLocaleString()+' เฟรม';
   const tl=root.querySelector('[data-l2d-seek]');if(tl&&src==='file'&&file){tl.max=String(file.frames.length-1);tl.value=String(fileI);}
   if(src==='cam'){camStatus();distUI();}
   const tb=panel.querySelector('.l2d-stats tbody');if(!tb)return;
   const rows=Object.values(stats).sort((a,b)=>a.team-b.team||b.dist-a.dist).slice(0,30);
   tb.innerHTML=rows.length?rows.map(r=>{const pr=who(r.team,r.n);return '<tr><td><i style="background:'+color(r.team)+'"></i>#'+esc(r.n||'?')+(pr?.name?' '+esc(pr.name):'')+'</td><td>'+esc(tname(r.team))+'</td><td>'+r.dist.toFixed(0)+' ม.</td><td>'+(r.top*3.6).toFixed(1)+' กม./ชม.</td></tr>';}).join(''):'<tr><td colspan="4" class="muted">กดเริ่มเพื่อเก็บระยะวิ่งและความเร็ว</td></tr>';
  }
  // Keep the screen on while the phone films or the iPad watches (Screen Wake Lock where the browser has it).
  let wakeL=null,wakeAt=0;
  async function wake(on){try{if(on&&!wakeL&&navigator.wakeLock&&document.visibilityState==='visible'){const w=wakeL=await navigator.wakeLock.request('screen');w.addEventListener('release',()=>{if(wakeL===w)wakeL=null});}
   else if(!on&&wakeL){const w=wakeL;wakeL=null;await w.release();}}catch{wakeL=null;}}
  function loop(now){
   raf=0;if(!root||!root.isConnected){unmount();return;}
   const dt=last?Math.min(.1,(now-last)/1000):0;last=now;
   if(playing&&!document.hidden){
    if(src==='demo'){if(!sim)sim=newSim();let left=dt*speed;while(left>0){const h=Math.min(left,1/30);cur=stepSim(h);left-=h;}account(cur);}
    else if(src==='file'&&file){const ft=(cur?.t??file.frames[0].t)+dt*speed;while(fileI<file.frames.length-1&&file.frames[fileI+1].t<=ft)fileI++;cur={...file.frames[fileI],t:ft};if(fileI>=file.frames.length-1){playing=false;controls();dt_()?.flush?.();}account(file.frames[fileI]);}
    }
   // the live camera is analysed from the moment it opens; ▶ only starts recording
   if(src==='cam'&&!document.hidden&&!viewing()&&!cam.calib&&(playing||cam.stream)&&(cam.job||now-(cam.detAt||0)>=80))detect(now);
   if(src==='cam'){
    if(mir.vstream&&mir.video){const t=mir.video.currentTime;if(t!==mir.vt&&mir.video.readyState>=2){mir.vt=t;mir.vLive=now;}}
    const box=root.querySelector('.l2d-vbox');if(box&&box.classList.contains('mirv')!==(viewing()&&vidLive()))attachCam();
    drawOverlay();if(linked()&&root.getClientRects().length)pump(now);
   }
   if(now-wakeAt>5000){wakeAt=now;wake(!!(cam.stream||viewing()));}
   if(playing||dirty){nodes();dirty=false;}
   if(now-sideAt>450){sideAt=now;side();}
   raf=requestAnimationFrame(loop);
  }

  // ---- page ----
  function settings(){
   const flag=(key,label)=>'<label><input type="checkbox" data-l2d-opt="'+key+'" '+(pref[key]?'checked':'')+'> '+label+'</label>';
   return `<div style="margin:12px 0;padding:14px;background:#0a1729;border:1px solid #254569;border-radius:16px;color:#eef6ff">
   <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
   <label>Heatmap <select data-focus style="background:#112948;color:white;border-radius:10px;padding:9px">${['0','1','both'].map((v,i)=>'<option value="'+v+'" '+(pref.focus===v?'selected':'')+'>'+esc(i===2?'ทั้งสองทีม':tname(i))+'</option>').join('')}</select></label>
   ${flag('numbered','เฉพาะเบอร์ที่ยืนยัน')}${flag('ball','ตรวจจับลูกบาส · ทดลอง')}
   <label>สีลูก <select data-l2d-bc style="background:#112948;color:white;border-radius:10px;padding:9px">${[['yb','เหลือง-น้ำเงิน (FIBA 3×3)'],['orange','ส้ม']].map(([v,t])=>'<option value="'+v+'" '+(ballColor()===v?'selected':'')+'>'+t+'</option>').join('')}</select></label>
   ${flag('bones','โครงกระดูกในภาพ')}${flag('dist','ระยะห่างจากกล้อง')}
   <label>จับคนสูงสุด <select data-l2d-people style="background:#112948;color:white;border-radius:10px;padding:9px">${[6,10,15,20].map(n=>'<option value="'+n+'" '+(people()===n?'selected':'')+'>'+n+' คน</option>').join('')}</select></label>
   <button class="btn secondary" type="button" data-l2d="askcoach">✦ ผู้ช่วย AI</button></div>
   <div class="small" style="margin-top:9px;color:#a9c3e6" data-lock></div>
   <div data-coach hidden style="margin-top:12px">
    <div role="status" data-reply style="white-space:pre-line;color:#cce5ff;margin:10px 0">ถามเกี่ยวกับ Live หรือตั้งค่าด้วยข้อความ · คำสั่งทำงานในเครื่อง เช่น “เก็บ Heatmap ทีม B” หรือ “ล็อก T2 ทีม A เบอร์ 7”</div>
    <div style="display:flex;flex-wrap:wrap;gap:8px"><input data-query aria-label="ถามหรือตั้งค่า Live" maxlength="300" placeholder="เช่น ใครวิ่งไกลสุด" style="flex:1;min-width:140px;background:#061021;color:white;border-radius:10px;padding:12px;border:1px solid #33567e;font-size:16px">
    <button type="button" class="btn primary" data-l2d="sendcoach">ส่ง</button></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${['เก็บ Heatmap ทีม A','เก็บ Heatmap ทีม B','เฉพาะเบอร์ที่ยืนยัน','เปิดลูกบาส','สถานะ','วิธีตั้งมุม'].map(t=>'<button type="button" class="btn secondary" data-prompt="'+t+'">'+t+'</button>').join('')}</div>
   </div></div>`;
  }
  function summary(){
   const active=cam.tracks.filter(approved).length;
   return (cam.H?'ตั้งมุมแล้ว':'ต้องตั้งมุมสนาม')+' · '+(pref.heat?'เก็บ '+(pref.focus==='both'?'ทั้งสองทีม':tname(+pref.focus))+' '+active+' คน':'ปิด Heatmap')+' · ล็อกอัตโนมัติหลัง 3 ครั้ง · เว้นช่วงที่ไม่แน่ใจ'+(pref.ball?' · '+(cam.ball?'พบลูก':'ยังไม่พบลูก')+ballName():'')
  }
  // Offline character-trigram nearest-neighbour FAQ for Thai browsers without a language model.
  function localAnswer(s){
   const samples=[
    [['จับคู่ไอโฟนกับไอแพด','ส่งภาพจากโทรศัพท์','ต่อกล้องมือถือ','เชื่อมต่อ iphone','hotspot','จับคู่ไม่ได้'],'บน iPad กด 🔗 มือถือ ↔ iPad แล้วสแกน QR ด้วยมือถือครั้งเดียว มือถือเป็นกล้องและคำนวณ iPad เห็นภาพ แผนที่ สถิติ และ Heatmap ชุดเดียวกัน ใช้เครือข่ายที่อุปกรณ์ติดต่อกันได้'],
    [['ทำไมผู้เล่นหาย','ล็อกผู้เล่น','คนวิ่งบังกัน','สลับเบอร์','ใส่เบอร์เสื้อ'],'รอจุดยืนยัน 3 ครั้ง แล้วแตะจุดเลือกทีมและเบอร์ เมื่อคนบังกันระบบจะเว้นบางเฟรม ถ้ากลับมาเป็นจุดใหม่ให้เลือกเบอร์เดิมอีกครั้ง'],
    [['ตั้งมุมสนาม','คาลิเบรต','แผนที่ไม่ตรง','heatmap ไม่ขึ้น','ดูแผนที่ความร้อน','ดูข้อมูลใน data'],'ตั้งมุมสนาม 4 คู่ขึ้นไป กดเริ่มวิเคราะห์ ตรวจสีทีมและตัวเลือกเฉพาะเบอร์ เปิดเก็บ Heatmap แล้วดูใน Data บนเครื่องนี้'],
    [['ลูกบาสหาย','หาบอลไม่เจอ','จับลูกผิด','บอลอยู่ไหน'],'ระบบจับลูกจากสี เลือก “สีลูก” ให้ตรงกับลูกที่ใช้ (ส้ม หรือเหลือง-น้ำเงินของ FIBA 3×3) เพิ่มแสง และหลีกเลี่ยงของสีเดียวกับลูกในฉาก ของที่วางนิ่งเกิน 4 วินาที เช่นลูกสำรองข้างสนาม จะไม่นับจนกว่าจะขยับ ตำแหน่งบนแผนที่คลาดเคลื่อนได้เมื่อบอลลอย']
   ];
   const grams=t=>{const str=t.toLowerCase().replace(/\s/g,'');return new Set(Array.from({length:Math.max(0,str.length-2)},(_,i)=>str.slice(i,i+3)))};
   const words=grams(s);let best=.38,out='';
   for(const [examples,answer] of samples)for(const ex of examples){
    const set=grams(ex),hits=[...set].filter(g=>words.has(g)).length,score=hits/Math.sqrt(set.size*words.size);
    if(hits>=2&&score>best){best=score;out=answer}
   }
   return out;
  }
  function askCoach(input){
   const s=input.trim().toLowerCase(),team=s.match(/(?:ทีม|team)\s*([abเอบี]+|1|2)/);
   const side=team?['a','เอ','1'].includes(team[1])?0:['b','บี','2'].includes(team[1])?1:null:null;
   const id=s.match(/t\s*(\d+)/),num=s.match(/(?:เบอร์|#|หมายเลข)\s*(\d+)/);
   if(/ลบ|ล้าง|รีเซ็ต|reset|ไม่ต้อง/.test(s))return 'ไม่มีการเปลี่ยนแปลง · ผู้ช่วยไม่ลบข้อมูล';
   const colorCmd=/(ใช้|เลือก|ตั้ง|เปลี่ยน|จับ)\s*(ลูก|บอล)/.test(s)&&/เหลือง|น้ำเงิน|ส้ม|fiba|3x3|3×3/.test(s);
   const faq=localAnswer(s);if(faq&&!colorCmd&&!/^(เปิด|ปิด|เก็บ|ซ่อน|แสดง)/.test(s))return faq;
   if(/วิธี|อย่างไร|ยังไง|ทำไง|ทำไม/.test(s)){
    if(/ล็อก|ล็อค|เบอร์/.test(s))return 'เลือกจุด T บนแผนที่ แล้วแตะทีมและเบอร์จาก Data หากหายไปนาน ให้ยืนยันเบอร์บนจุดใหม่';
    if(/บอล|บาส/.test(s))return 'เปิด “ตรวจจับลูกบาส” แล้วเลือกสีลูกให้ตรง ส้ม หรือเหลือง-น้ำเงิน (FIBA 3×3) ระบบจับจากสีและขนาด ตำแหน่งบนพื้นเป็นค่าประมาณ โดยเฉพาะตอนลอยกลางอากาศ';
    return 'ตั้งกล้องนิ่ง กดตั้งมุมสนาม แตะภาพกับแผนที่ให้ตรงกันอย่างน้อย 4 คู่ กดเสร็จแล้วเริ่มวิเคราะห์ ตรวจสีทีมใน Data และเลือกทีมที่จะเก็บ Heatmap';
   }
   if(/ระยะห่าง|ห่างจากกล้อง/.test(s)&&!/^(เปิด|ปิด|ซ่อน|แสดง)/.test(s))return shownPoses().filter(p=>p.d).sort((a,b)=>a.d-b.d).slice(0,10).map(p=>poseLabel(poseInfo(p),p.no,!!cam.H)+' ≈ '+p.d.toFixed(1)+' ม.').join('\n')||'ยังไม่เห็นใครในภาพ · เปิดกล้องสดก่อน';
   if(/วิ่งไกล|ระยะ|เร็วสุด/.test(s)&&!/ระยะห่าง|ห่างจากกล้อง/.test(s)){
    const fast=s.includes('เร็วสุด'),key=fast?'top':'dist';
    const rows=Object.values(stats).filter(r=>(side!==null?r.team===side:pref.focus==='both'||r.team===+pref.focus)&&(!num||r.n===num[1])).sort((a,b)=>b[key]-a[key]);
    return rows.slice(0,5).map(r=>tname(r.team)+' '+(r.n?'#'+r.n:r.id)+' · '+(fast?(r.top*3.6).toFixed(1)+' กม./ชม.':r.dist.toFixed(1)+' ม.')).join('\n')||'ยังไม่มีระยะวิ่งที่วัดได้';
   }
   if(id&&num){
    const k=cam.tracks.find(k=>k.id==='T'+id[1]&&k.fresh&&!k.hidden);
    if(!k)return 'ไม่เห็นจุดนี้ในสนามแล้ว';
    const t=side??k.team,n=num[1];if(!who(t,n))return 'ไม่พบเบอร์นี้ใน Data ของ '+tname(t);
    if(cam.tracks.some(p=>p!==k&&p.team===t&&p.n===n&&p.fresh))return 'เบอร์นี้มีคนใช้อยู่แล้ว กรุณาตรวจที่แผนที่';
    cam.tracks.forEach(p=>{if(p!==k&&p.team===t&&p.n===n)p.n=''});
    k.team=t;k.n=n;k.lock=true;sel=k.id;renderAssign();dirty=true;
    return 'ล็อก '+k.id+' · '+tname(t)+' #'+n+' ตั้งแต่เฟรมถัดไป';
   }
   if(/สถานะ|กี่คน|ทีมไหน|ตอนนี้|ไหม|หรือเปล่า|\?/.test(s))return summary();
   const on=!/(^|[^เ])ปิด|ซ่อน|หยุด|เลิก|ไม่เก็บ/.test(s);// เปิด contains ปิด
   const changes={};
   if(/heat|ฮีต|ฮีท|เก็บทีม/.test(s)){
    if(s.includes('ทีม')&&side===null&&!/สองทีม|ทุกทีม/.test(s))return 'ระบุทีม A หรือทีม B เพื่อเลือกทีมของคุณ';
    changes.heat=on;if(side!==null)changes.focus=String(side);else if(/สองทีม|ทุกทีม/.test(s))changes.focus='both'
   }
   if(/เฉพาะเบอร์|ยืนยันเบอร์|ทุกเบอร์|รวมคนไม่มีเบอร์/.test(s))changes.numbered=on&&!/ทุกเบอร์|รวมคนไม่มีเบอร์/.test(s);
   if(/ลูกบาส|ลูกบอล|จับบอล/.test(s))changes.ball=on;
   if(/ลูก|บอล/.test(s)&&/เหลือง|น้ำเงิน|fiba|3x3|3×3/.test(s)){changes.ballColor='yb';changes.ball=on;}
   else if(/ลูก|บอล/.test(s)&&/ส้ม/.test(s)){changes.ballColor='orange';changes.ball=on;}
   if(/กระดูก/.test(s))changes.bones=on;
   if(/ระยะห่าง|ห่างจากกล้อง/.test(s))changes.dist=on;
   if(/เส้นทาง|ทางวิ่ง/.test(s))changes.trails=on;
   if(/ชื่อผู้เล่น/.test(s))changes.labels=on;
   if(!Object.keys(changes).length)return faq;
   if(/เปิด|แสดง|เก็บ/.test(s)&&/(^|[^เ])ปิด|ซ่อน/.test(s)&&Object.keys(changes).length>1)return 'แยกคำสั่งเปิดและปิดทีละข้อความได้เลย';
   Object.assign(pref,changes);keep();nodes();
   if('ball' in changes||'ballColor' in changes){cam.ball=null;cam.still=null;if(cam.ballO)cam.ballO.fix=[];ballUI();sendBall();}
   root.querySelector('[data-focus]').value=pref.focus;const info=root.querySelector('[data-lock]');if(info)info.textContent=summary();
   root.querySelectorAll('[data-l2d-opt]').forEach(el=>el.checked=!!pref[el.dataset.l2dOpt]);
   return 'ตั้งค่าแล้ว · '+summary();
  }
  async function chat(prompt){
   const box=root.querySelector('[data-reply]'),field=root.querySelector('[data-query]');
   const s=prompt||field.value;if(!s.trim())return;
   field.value='';const answer=askCoach(s);
   if(answer){box.textContent=answer;return}
   box.textContent='รองรับคำสั่ง Live ในเครื่อง เช่น เปิดลูกบาส ปิดเส้นทาง หรือถามระยะวิ่ง · โมเดลตอบอิสระต้องใช้เบราว์เซอร์ที่รองรับ';
   let ai;
   try{
    const api=window.LanguageModel;
    if(!api||await api.availability()!=='available')return;
    ai=await api.create();const result=await ai.prompt('ตอบไทยสั้น ๆ เกี่ยวกับบาสและ Live 2D เท่านั้น คุณเปลี่ยนค่าเองไม่ได้ ห้ามอ้างว่าตั้งค่าแล้ว สถานะ '+summary()+' คำถาม '+s);
    if(box.isConnected)box.textContent='AI ในเครื่อง · '+result;
   }catch{}finally{ai?.destroy?.()}
  }
  panel.addEventListener('keydown',e=>{if(e.target.matches?.('[data-query]')&&e.key==='Enter'&&!e.isComposing){e.preventDefault();chat()}});

  const note=t=>{msg=t;const p=panel.querySelector('.l2d-msg');if(p)p.textContent=t;};
  function controls(){const c=panel.querySelector('.l2d-controls');if(c)c.outerHTML=ctl();if(linked())sendStatus();}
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
   return '<div class="l2d-cam"><div class="l2d-cbtns"><button class="btn secondary" type="button" data-l2d="mirror">🔗 มือถือ ↔ iPad</button><button type="button" class="btn primary" data-l2d="live">● กล้องสด</button>'+
    '<label class="btn secondary l2d-file">🎥 ถ่ายวิดีโอ<input type="file" accept="video/*" capture="environment" data-l2d-video></label>'+
    '<label class="btn secondary l2d-file">📁 เลือกวิดีโอ<input type="file" accept="video/*" data-l2d-video></label>'+
    '<button type="button" class="btn ghost" data-l2d="calib">⌖ ตั้งมุมสนาม</button></div>'+
    '<div class="l2d-link">'+linkHtml()+'</div><div class="l2d-vbox">'+emptyHtml()+'</div>'+
    '<div class="l2d-assignwrap">'+assignBar()+'</div><div class="l2d-calib" hidden></div><div class="l2d-cstat small"></div><div class="l2d-dist" hidden></div>'+
    '<div class="l2d-hint small">แตะคนในภาพเพื่อเลือก ✓ เอา / ✕ ไม่เอา ใส่ทีมและเบอร์ · ✓ หลังชื่อ = บันทึกลง Heatmap · สีเทา = ไม่บันทึก</div></div>';
  }
  function assignBar(){
   if(src!=='cam'||!sel)return '';const k=cam.tracks.find(t=>t.id===sel);if(!k)return '';
   const list=players(k.team),pr=who(k.team,k.n);
   return '<div class="l2d-assign"><b>'+esc(k.n?'#'+k.n+(pr?.name?' '+pr.name:''):'คนที่เลือก')+'</b>'+
    '<span class="l2d-seg sm l2d-keep"><button type="button" data-l2d="keep" aria-pressed="'+!k.hidden+'">✓ เอา</button><button type="button" data-l2d="hide" aria-pressed="'+!!k.hidden+'">✕ ไม่เอา</button></span>'+
    (k.hidden?'<small class="muted">ไม่บันทึกคนนี้ลงแผนที่และ Heatmap (เช่น กรรมการ คนดู ผู้เล่นทีมอื่น)</small>':
    '<span class="l2d-seg sm">'+[0,1].map(t=>'<button type="button" data-l2d-team="'+t+'" aria-pressed="'+(k.team===t)+'"><i style="background:'+color(t)+'"></i>'+esc(tname(t))+'</button>').join('')+'</span>'+
    '<span class="l2d-nums">'+(list.length?list.map(p=>'<button type="button" data-l2d-num="'+esc(p.n)+'" aria-pressed="'+(k.n===p.n)+'"'+(p.n?'':' disabled')+'>#'+esc(p.n||'?')+(p.name?' <small>'+esc(p.name)+'</small>':'')+'</button>').join(''):'<small class="muted">ยังไม่มีรายชื่อ · กรอกที่เมนู Data</small>')+'</span>')+
    '<button type="button" class="btn ghost" data-l2d="unsel">ปิด</button></div>';
  }
  function renderAssign(){root?.querySelectorAll('.l2d-assignwrap').forEach(el=>{el.innerHTML=assignBar();});}
  function showAssign(){renderAssign();dirty=true;nodes();const a=root?.querySelector('.l2d-assign');a?.scrollIntoView?.({block:'nearest',behavior:'smooth'});}
  // Tap on the camera picture: pick the person under the finger (phone or iPad).
  function pickAt(ev){
   const r=cam.cv.getBoundingClientRect(),u=(ev.clientX-r.left)/r.width,v=(ev.clientY-r.top)/r.height,list=shownPoses();
   let best=null,bd=9;
   for(const p of list){const pts=p.l.filter(seen_);if(!pts.length&&p.box)pts.push({x:p.box.x,y:p.box.y},{x:p.box.x+p.box.w,y:p.box.y+p.box.h});if(!pts.length)continue;
    // the body box, its name tag above the head, and a little room for a finger
    const xs=pts.map(a=>a.x),ys=pts.map(a=>a.y),x0=Math.min(...xs)-.015,x1=Math.max(...xs)+.015,y0=Math.min(...ys)-30/r.height,y1=Math.max(p.v,...ys)+.015;
    const gap=Math.hypot(Math.max(x0-u,0,u-x1),Math.max(y0-v,0,v-y1)),d=gap?1+gap:Math.hypot(u-(x0+x1)/2,v-(y0+y1)/2);if(d<bd){bd=d;best=p;}}
   if(!best||bd>1.05){note(list.length?'ไม่พบคนตรงจุดที่แตะ · แตะบนตัวคนในภาพ':'ยังไม่เห็นใครในภาพ');return;}
   const f=poseInfo(best);
   if(!f.tracked){note(!(viewing()?mir.Hi:cam.H)?'คน '+(best.no||'')+far(best.d)+' · ตั้งมุมสนามก่อน จึงจะเลือกเอา/ไม่เอาและใส่เบอร์ได้':f.court?'ระบบกำลังแยกคนนี้จากคนที่ยืนใกล้กัน · แตะอีกครั้งในอีกสักครู่':'คนนี้อยู่นอกสนามหรือไม่เห็นเท้า · ระบบไม่บันทึกคนนี้อยู่แล้ว');return;}
   // The iPad only gets settled players in its frames: keep a stand-in track so the bar can open for a new one too.
   if(viewing()&&!cam.tracks.some(k=>k.id===f.id))cam.tracks.push({id:f.id,team:f.team,n:f.n,x:0,y:0,fresh:false,lock:true,hidden:f.hidden});
   sel=sel===f.id?null:f.id;showAssign();
  }

  const lineupBlock=()=>[0,1].map(t=>{const lu=lineup(t),all=players(t);
   return '<div class="l2d-lu"><b><i style="background:'+color(t)+'"></i>'+esc(tname(t))+'</b>'+(all.length?'<div class="l2d-lineup">'+all.map(p=>'<button type="button" data-l2d-pick="'+t+'-'+p.slot+'" aria-pressed="'+lu.some(x=>x.slot===p.slot)+'">'+(p.photo?'<img src="'+p.photo+'" alt="">':'<b>'+esc(p.n||'?')+'</b>')+'<span>#'+esc(p.n||'?')+' '+esc(p.name||'')+'</span></button>').join('')+'</div>'
    :'<p class="muted small">ยังไม่มีรายชื่อ · กรอกที่เมนู Data</p>')+'</div>';}).join('');
  function html(){
   const on=heatOn();
   return '<section class="panel l2d" data-l2d>'+title('Live 2D','แผนที่ผู้เล่นด้วย AI · '+(mode==='5x5'?'เต็มสนาม 5 ต่อ 5':'ครึ่งสนาม 3 ต่อ 3'),'กล้อง AI จับโครงร่างผู้เล่น แปลงเป็นตำแหน่งบนสนาม · แยกทีม A/B จากสีเสื้อในหน้า Data · แตะคนในภาพหรือจุดบนแผนที่เพื่อเลือกเอา/ไม่เอาและใส่เบอร์ · ตำแหน่งสะสมเป็น Heatmap ในหน้า Data')+
    (src==='cam'?settings():'')+ctl()+'<div class="l2d-stage'+(src==='cam'?' cam':'')+'">'+(src==='cam'?camBlock():'')+'<div class="l2d-map">'+court(mode,clipId)+'</div></div>'+
    '<div class="l2d-legend">'+[0,1].map(t=>'<span><i style="background:'+color(t)+'"></i>'+esc(tname(t))+'</span>').join('')+'<a href="'+(mode==='5x5'?'#5/data':'#data')+'" class="small">แก้ชื่อและสีทีมที่ Data ›</a>'+
    '<label><input type="checkbox" data-l2d-opt="trails"'+(pref.trails?' checked':'')+'> เส้นทางวิ่ง</label><label><input type="checkbox" data-l2d-opt="labels"'+(pref.labels?' checked':'')+'> ชื่อผู้เล่น</label>'+
    '<label><input type="checkbox" data-l2d-opt="'+(src==='demo'?'heatDemo':'heat')+'"'+(on?' checked':'')+'> เก็บลง Heatmap ในหน้า Data</label></div>'+
    '<p class="l2d-msg small" role="status">'+esc(msg||(src==='cam'?'เริ่มจาก ● กล้องสด หรือ 🎥 ถ่ายวิดีโอ แล้วกด ⌖ ตั้งมุมสนาม':src==='demo'?'โหมด AI จำลองใช้ทดลองหน้าตา · ไม่เก็บลง Heatmap เว้นแต่ติ๊กไว้':'เปิดไฟล์ตำแหน่งที่ดาวน์โหลดจากหน้านี้เพื่อเล่นซ้ำ'))+'</p></section>'+
    '<div class="panel-grid l2d-grid"><section class="panel">'+title('Lineup','ผู้เล่นในสนามของโหมดจำลอง · ทีมละ '+g.per+' คน','ตอนใช้กล้อง AI ให้แตะจุดบนแผนที่แล้วเลือกเบอร์ · หากหายไปนานให้ยืนยันเบอร์อีกครั้ง · จุดลูกบาสลอยเป็นตำแหน่งประมาณ')+lineupBlock()+'</section>'+
    '<section class="panel l2d-stats">'+title('AI Stats','ระยะวิ่งและความเร็วสูงสุด','คำนวณจากตำแหน่ง 10 ครั้งต่อวินาที')+'<div class="table-wrap"><table><thead><tr><th>ผู้เล่น</th><th>ทีม</th><th>ระยะวิ่ง</th><th>เร็วสุด</th></tr></thead><tbody></tbody></table></div></section></div>'+
    '<details class="panel l2d-how"><summary>วิธีใช้กล้อง AI ให้แม่น · รูปแบบไฟล์</summary><ol>'+
    '<li>ตั้งมือถือหรือ iPad บนขาตั้ง ยิ่งสูงยิ่งดี ให้เห็นสนามทั้งหมดและไม่ขยับกล้องระหว่างเกม</li>'+
    '<li>กด ⌖ ตั้งมุมสนาม: แตะจุดบนวิดีโอ แล้วแตะจุดเดียวกันบนแผนที่ อย่างน้อย 4 คู่ เช่น มุมสนามและมุมเขตโทษ · เส้นประสีเหลืองต้องทับเส้นสนามจริง</li>'+
    '<li>ตั้งสีเสื้อทีม A และ B ในหน้า Data ให้ใกล้สีจริง AI แยกทีมจากสีเสื้อ · แตะคนในภาพกล้องหรือจุดบนแผนที่ เพื่อเลือกเอา/ไม่เอา ใส่ทีมและเบอร์ (ไม่เอากรรมการ คนดู)</li>'+
    '<li>ระยะห่างจากกล้อง: ถ้าตั้งมุมสนามแล้ว คำนวณจากตำแหน่งเท้าบนพื้นสนาม · ถ้ายังไม่ตั้ง ประมาณจากขนาดตัว โดยใช้ส่วนสูงในหน้า Data ของคนที่ใส่เบอร์แล้ว คนอื่นใช้ 175 ซม. · กด “ปรับระยะให้แม่น” เพื่อเทียบกับระยะที่วัดจริง</li>'+
    '<li>ถ้าเปิดกล้องสดไม่ได้ ใช้ 🎥 ถ่ายวิดีโอ (เปิดกล้องของเครื่อง) แล้ว AI วิเคราะห์ทันทีหลังถ่าย · คลิปยาวให้แบ่งถ่ายเป็นช่วง</li></ol>'+
    '<p class="small muted">AI ทำงานในเครื่องนี้ ไม่ส่งภาพออกไปไหน · ผู้เล่นที่อยู่ไกลกล้องหรือยืนบังกันอาจหลุดชั่วคราว ระบบจะจับคนเดิมกลับเมื่อแยกออกมา · ไฟล์ JSON: <code>{"frames":[{"t":12.4,"players":[{"id":"T3","team":0,"n":"7","x":5.2,"y":7.1}]}]}</code> หน่วยเมตร '+(mode==='5x5'?'x 0–28 ตามความยาว y 0–15 ตามความกว้าง':'x 0–15 ตามความกว้าง y 0–11 จากเส้นหลังใต้แป้น')+' · team 0 = ทีม A · CSV เปิดใน Excel/Google Sheets ได้</p></details>';
  }
  function mount(){
   const el=panel.querySelector('[data-l2d]');
   if(!el){if(root)unmount();return;}
   if(el===root)return;
   root=el;last=0;layerReset();
   if(!cur&&src==='demo'){if(!sim)sim=newSim();cur=stepSim(0);}
   if(src==='cam'){attachCam();calibUI();camStatus();linkUI();}
   drawMarks();nodes();side();
   if(!raf)raf=requestAnimationFrame(loop);
  }
  function rerender(){
   const el=panel.querySelector('[data-l2d]');if(!el)return;const grid=panel.querySelector('.l2d-grid'),how=panel.querySelector('.l2d-how'),t=document.createElement('div');t.innerHTML=html();
   const [a,b,c]=t.children;el.replaceWith(a);if(grid)grid.replaceWith(b);if(how)how.replaceWith(c);mount();
  }
  function layerReset(){const l=root?.querySelector('.l2d-players');if(l)l.dataset.ids='';return !!l;}
  function unmount(){root=null;wake(false);if(cam.url&&cam.vid&&!cam.vid.paused)cam.vid.pause();playing=false;if(raf){cancelAnimationFrame(raf);raf=0;}stopStream();dt_()?.flush?.();}
  new MutationObserver(mount).observe(panel,{childList:true});
  // A phone stops the camera when it is locked or another app opens: start it again on return and keep what was recorded.
  document.addEventListener?.('visibilitychange',()=>{if(document.visibilityState!=='visible'||!root||src!=='cam'||!cam.stream)return;cam.prevT=0;cam.job=null;
   if(cam.stream.getVideoTracks().every(t=>t.readyState==='ended'))useLive(true);else if(cam.vid?.paused)cam.vid.play().catch(()=>{});});
  if(L){L.on(mode,{data:onLink,state:onLinkState,video:onVideo});setInterval(()=>{if(role()==='host'&&L.open)sendTeams();},4000);}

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
  function restart(){if(cam.url&&cam.vid){cam.vid.pause();cam.vid.currentTime=0;}playing=false;reset();if(src==='demo'){sim=newSim();cur=stepSim(0);}if(src==='file'&&file)cur=file.frames[0];layerReset();nodes();side();controls();renderAssign();note('เริ่มใหม่แล้ว');}
  function togglePlay(){
   if(src==='cam'&&viewing()){lsend('cmd',{c:'play',on:!playing});note(playing?'สั่งมือถือหยุดแล้ว':'สั่งมือถือเริ่มวิเคราะห์แล้ว');return;}
   if(src==='file'&&!file){note('เลือกไฟล์ตำแหน่งก่อน');return;}
   if(src==='cam'){
    if(!cam.stream&&!cam.url){note('เปิดกล้องสด หรือถ่าย/เลือกวิดีโอก่อน');return;}
    if(cam.calib){note('กด "เสร็จ" ที่การตั้งมุมสนามก่อน');return;}
    if(!cam.lm){ensureModel();note(cam.lmState==='error'?'โหลด AI ไม่ได้ · ลองรีเฟรชหน้า':'รอ AI โหลดเสร็จสักครู่ แล้วกดอีกครั้ง');return;}
    playing=!playing;if(cam.url){if(playing){cam.vid.playbackRate=speed;cam.vid.play().catch(()=>{});}else cam.vid.pause();}
    if(playing&&!cam.H)note('ยังไม่ได้ตั้งมุมสนาม · เห็นโครงกระดูกและระยะ แต่ยังไม่ส่งตำแหน่งเข้าแผนที่');
    if(!playing)dt_()?.flush?.();cam.job=null;controls();return;}
   if(src==='file'&&fileI>=file.frames.length-1){fileI=0;cur=file.frames[0];}
   playing=!playing;last=0;if(!playing)dt_()?.flush?.();controls();
  }

  panel.addEventListener('click',ev=>{
   if(!ev.target.closest?.('.l2d,.l2d-grid'))return;
   const mk=ev.target.closest('[data-mark]');
   if(mk&&cam.calib){if(!cam.pending){note('แตะจุดบนวิดีโอก่อน แล้วค่อยแตะจุดบนแผนที่');return;}const [X,Y]=marks(mode)[+mk.dataset.mark];
    cam.pairs=cam.pairs.filter(p=>!(p.X===X&&p.Y===Y));cam.pairs.push({...cam.pending,X,Y});cam.pending=null;calibUI();drawMarks();drawOverlay();return;}
   if(cam.cv&&ev.target===cam.cv&&!cam.calib&&src==='cam'){pickAt(ev);return;}
   if(cam.cv&&ev.target===cam.cv&&cam.calib){const r=cam.cv.getBoundingClientRect();cam.pending={u:clamp((ev.clientX-r.left)/r.width,0,1),v:clamp((ev.clientY-r.top)/r.height,0,1)};calibUI();drawMarks();drawOverlay();return;}
   const b=ev.target.closest('button');if(!b)return;
   if(b.dataset.prompt){chat(b.dataset.prompt);return}
   if(b.dataset.l2dSrc){if(src===b.dataset.l2dSrc)return;if(cam.url&&cam.vid&&!cam.vid.paused)cam.vid.pause();if(src==='cam')stopStream();src=b.dataset.l2dSrc;playing=false;reset();cam.calib=false;
    if(src==='demo'){sim=newSim();cur=stepSim(0);}if(src==='file'&&file){fileI=0;cur=file.frames[0];}speed=1;msg='';rerender();return;}
   if(b.dataset.l2dPick){const [t,s]=b.dataset.l2dPick.split('-').map(Number);let lu=lineup(t).map(p=>p.slot).filter(x=>x>=0);
    if(lu.includes(s))lu=lu.filter(x=>x!==s);else{if(lu.length>=g.per)lu.shift();lu.push(s);}
    pref.lineup[t]=lu;keep();const now=lineup(t);panel.querySelectorAll('[data-l2d-pick^="'+t+'-"]').forEach(x=>x.setAttribute('aria-pressed',String(now.some(p=>p.slot===+x.dataset.l2dPick.split('-')[1]))));
    if(src==='demo'&&sim){sim.pl.filter(p=>p.team===t).forEach((p,i)=>{p.n=now[i].n||String(i+1);});cur=stepSim(0);layerReset();nodes();}return;}
   if(b.dataset.l2dTeam!==undefined||b.dataset.l2dNum!==undefined){const k=cam.tracks.find(t=>t.id===sel);if(!k)return;
    if(b.dataset.l2dTeam!==undefined){const nt=+b.dataset.l2dTeam;if(nt!==k.team)k.n='';k.team=nt;k.lock=true;}
    else{const n=b.dataset.l2dNum;if(k.n===n)k.n='';else{cam.tracks.forEach(t=>{if(t!==k&&t.team===k.team&&t.n===n)t.n='';});k.n=n;k.lock=true;}}
    if(cur){const p=cur.players.find(x=>x.id===k.id);if(p){p.team=k.team;p.n=k.n;}}if(viewing()){k.setAt=performance.now();lsend('as',{id:k.id,team:k.team,n:k.n,hidden:k.hidden});}renderAssign();dirty=true;nodes();return;}
   const k=b.dataset.l2d;if(!k)return;
   if(k==='mirror'){if(framed()){mir.show=!mir.show;linkUI();return}if(!L){note('โหลดตัวเชื่อมไม่ได้ · รีเฟรชหน้า');return}if(!role()){L.host();mir.show=true;L.start();}else mir.show=!mir.show;linkUI();L.load().then(linkUI,()=>{});return}
   if(k==='unlink'){(window.scAsk?window.scAsk('ยกเลิกการจับคู่มือถือกับ iPad ในเครื่องนี้? ต้องสแกน QR ใหม่ถึงจะเชื่อมได้อีก',{ok:'ยกเลิกการจับคู่',danger:true}):Promise.resolve(true)).then(y=>{if(!y)return;L?.forget();mir.teams=null;mir.st=null;mir.show=false;dropMirror();linkUI();camStatus();note('ยกเลิกการจับคู่แล้ว');});return}
   if(k==='askcoach'){const box=root.querySelector('[data-coach]');box.hidden=!box.hidden;if(!box.hidden)box.querySelector('input').focus();return}
   if(k==='sendcoach'){chat();return}
   if(k==='play')togglePlay();
   else if(k==='reset'){if(viewing())lsend('cmd',{c:'reset'});restart();}
   else if(k==='save'||k==='csv')download(k);
   else if(k==='live')useLive();
   else if(k==='distset')setDistance();
   else if(k==='calib'){if(viewing()){note('ตั้งมุมสนามที่มือถือ: กด ⌖ ตั้งมุมสนาม บนมือถือ แล้วแตะจุดบนวิดีโอในมือถือ');return;}if(!cam.stream&&!cam.url){note('เปิดกล้องหรือวิดีโอก่อน แล้วค่อยตั้งมุมสนาม');return;}setCalib(true);note('ตั้งมุมสนาม: แตะจุดบนวิดีโอ แล้วแตะจุดเดียวกันบนแผนที่');}
   else if(k==='cundo'){if(cam.pending)cam.pending=null;else cam.pairs.pop();calibUI();drawMarks();drawOverlay();}
   else if(k==='cdone')setCalib(false);
   else if(k==='hide'||k==='keep'){const t=cam.tracks.find(x=>x.id===sel);if(t){t.hidden=k==='hide';dirty=true;if(viewing()){t.setAt=performance.now();lsend('as',{id:t.id,team:t.team,n:t.n,hidden:t.hidden});}note(t.hidden?'ไม่เอาคนนี้แล้ว · ไม่บันทึกลงแผนที่และ Heatmap':'เอาคนนี้กลับมาแล้ว');}renderAssign();nodes();}
   else if(k==='unsel'){sel=null;renderAssign();dirty=true;nodes();}
  });
  panel.addEventListener('change',ev=>{
   const t=ev.target;if(!t.closest?.('.l2d'))return;if(t.matches('[data-focus]')){pref.focus=t.value;keep();side();return}
   if(t.matches('[data-l2d-people]')){pref.people=+t.value||0;keep();cam.ppl.length=Math.min(cam.ppl.length,people());note('AI จับคนได้สูงสุด '+people()+' คน'+(people()>12?' · ถ้ามือถือช้าให้ลดจำนวนลง':''));return;}
   if(t.matches('[data-l2d-speed]')){speed=+t.value||1;if(src==='cam'&&cam.url&&cam.vid)cam.vid.playbackRate=speed;return;}
   if(t.matches('[data-l2d-bc]')){pref.ballColor=t.value==='yb'?'yb':'orange';pref.ball=true;cam.ball=null;cam.still=null;if(cam.ballO)cam.ballO.fix=[];keep();ballUI();sendBall();dirty=true;
    note('จับลูกสี'+ballName()+(viewing()?' · ส่งไปที่มือถือแล้ว':'')+' · ของที่วางนิ่งเกิน 4 วินาทีจะไม่นับจนกว่าจะขยับ');return;}
   if(t.matches('[data-l2d-opt]')){pref[t.dataset.l2dOpt]=t.checked;keep();nodes();if(t.dataset.l2dOpt==='ball'){ballUI();sendBall();}return;}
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
  panel.addEventListener('pointerup',()=>{if(drag&&!drag.moved&&src==='cam'){sel=sel===drag.id?null:drag.id;showAssign();}drag=null;});
  panel.addEventListener('pointercancel',()=>{drag=null;});
  return {html};
 }
 return {create,heatSVG,heatCanvas,findBall,ring,mergePeople,regions,bodyDistance,cameraFrom,homography,invert};
})();
