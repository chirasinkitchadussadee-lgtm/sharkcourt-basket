'use strict';
// 5×5 match logic (FIBA): full-court shot geometry, quarters and overtime, box score, fouls and timeouts.
// No DOM here: tests load this file in Node. Court units are decimetres (28 m × 15 m = 280 × 150).
const Five=(()=>{
 const KEY='shark-court-5x5-match-v1',SLOTS=12,PERIODS=4,OT=300;
 const W=280,H=150,BY=75,BX=[15.75,264.25];
 const QLENS=[300,360,420,480,600,720];
 const TYPES=['shot','ft','reb','ast','stl','blk','tov','foul','to'];
 const COLORS=['#2f7bff','#ff792e'];
 const ZONES=[['paint','Paint · ใต้แป้น'],['mid-0','2PT · มุมซ้าย 180°'],['mid-45','2PT · ปีกซ้าย 45°'],['mid-90','2PT · กลาง 90°'],['mid-135','2PT · ปีกขวา 45°'],['mid-180','2PT · มุมขวา 180°'],
  ['three-0','3PT · มุมซ้าย 180°'],['three-45','3PT · ปีกซ้าย 45°'],['three-90','3PT · หัวกะโหลก 90°'],['three-135','3PT · ปีกขวา 45°'],['three-180','3PT · มุมขวา 180°']];
 const ZONE_IDS=ZONES.map(z=>z[0]);
 const hex=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
 const slot=p=>Number.isInteger(p)&&p>=0&&p<SLOTS?p:null;

 // ---- geometry ----
 const clampXY=(x,y)=>[Math.max(0,Math.min(W,x)),Math.max(0,Math.min(H,y))];
 // Fold a full-court spot onto one half court seen from the shooter (basket at the top, shooter's left on the left).
 function fold(x,y){
  const side=x<W/2?0:1,u=side?BX[1]-x:x-BX[0],v=side?BY-y:y-BY;
  return {side,u,v,hx:BY-v,hy:BX[0]+u};
 }
 function point(x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<-4||x>W+4||y<-4||y>H+4)return null;
  [x,y]=clampXY(x,y);
  const {side,u,v}=fold(x,y),three=Math.abs(v)>66||(u>14.15&&u*u+v*v>4556.25);
  const angle=Math.atan2(Math.max(0,u),v)*180/Math.PI;
  const sector=String(Math.max(0,Math.min(4,Math.round(angle/45)))*45);
  const zone=three?'three-'+sector:Math.abs(v)<24.5&&u<42.25?'paint':'mid-'+sector;
  return {worth:three?3:2,zone,side};
 }

 // ---- match state ----
 function roster(list){
  const seen=new Set();
  return Array.from({length:SLOTS},(_,i)=>{
   const p=Array.isArray(list)?list[i]:null;
   let n=typeof p?.n==='string'&&/^\d{1,2}$/.test(p.n)?p.n:'';
   if(n&&seen.has(n))n='';if(n)seen.add(n);
   return {n,name:typeof p?.name==='string'?p.name.slice(0,24):''};
  });
 }
 const team=(t,i)=>({name:typeof t?.name==='string'?t.name.slice(0,40):'ทีม '+'AB'[i],color:hex(t?.color)?t.color:COLORS[i],players:roster(t?.players)});
 // arrow: FIBA alternating-possession arrow (0 = team A, 1 = team B, null = not set yet)
 const fresh=()=>({v:1,teams:[0,1].map(i=>team(null,i)),qlen:600,period:1,ms:0,since:null,ended:false,arrow:null,events:[],next:1});
 function reset(s,clear=false){const f=fresh();if(!clear){f.teams=s.teams.map(team);f.qlen=s.qlen;}return f;}

 // ---- clock: each period counts down; overtime periods are 5 minutes ----
 const plen=(s,per=s.period)=>(per<=PERIODS?s.qlen:OT)*1000;
 const elapsed=(s,now=Date.now())=>Math.min(plen(s),s.ms+(s.since===null?0:Math.max(0,now-s.since)));
 const remaining=(s,now=Date.now())=>plen(s)-elapsed(s,now);
 const stop=(s,now)=>{s.ms=elapsed(s,now);s.since=null;};
 const scored=e=>(e.t==='shot'||e.t==='ft')&&e.made;
 const points=(s,t,per)=>s.events.reduce((a,e)=>a+(e.team===t&&scored(e)&&(per===undefined||e.per===per)?e.worth:0),0);
 function status(s,now=Date.now()){
  if(s.ended)return 'final';
  const done=elapsed(s,now)>=plen(s);
  if(s.since!==null&&!done)return 'live';
  if(done)return s.period<PERIODS?'break':points(s,0)===points(s,1)?'tie':'end';
  return s.ms===0?'ready':'paused';
 }
 function sync(s,now=Date.now()){if(s.since!==null&&elapsed(s,now)>=plen(s)){stop(s,now);return true;}return false;}
 function toggle(s,now=Date.now()){
  sync(s,now);
  if(s.ended||elapsed(s,now)>=plen(s))return false;
  if(s.since!==null)stop(s,now);else s.since=now;
  return true;
 }
 // Next quarter, or overtime when the 4th quarter (or an overtime) ends level.
 function next(s,now=Date.now()){
  sync(s,now);
  if(!['break','tie'].includes(status(s,now)))return false;
  s.period++;s.ms=0;s.since=null;return true;
 }
 function prev(s){if(s.ended||s.period<=1)return false;s.period--;s.ms=plen(s);s.since=null;return true;}
 function setClock(s,sec,now=Date.now()){
  if(s.ended||!Number.isFinite(sec))return false;
  const left=Math.max(0,Math.min(plen(s)/1000,Math.round(sec)))*1000;
  s.ms=plen(s)-left;
  if(s.since!==null)s.since=left?now:null;
  return true;
 }
 function finish(s,now=Date.now()){stop(s,now);s.ended=true;}
 function reopen(s){s.ended=false;}

 // ---- events ----
 function push(s,input,now=Date.now()){
  if(s.ended||!input||!TYPES.includes(input.t)||![0,1].includes(input.team))return false;
  let extra={};
  if(input.t==='shot'){
   const g=point(input.x,input.y);
   if(!g||typeof input.made!=='boolean')return false;
   const [x,y]=clampXY(input.x,input.y);
   extra={made:input.made,worth:g.worth,zone:g.zone,x:Math.round(x*10)/10,y:Math.round(y*10)/10,play:typeof input.play==='string'&&input.play?input.play.slice(0,12):'other'};
  }else if(input.t==='ft'){
   if(typeof input.made!=='boolean')return false;
   extra={made:input.made,worth:1};
  }else if(input.t==='reb')extra={off:!!input.off};
  sync(s,now);
  const e={id:s.next++,t:input.t,team:input.team,p:input.t==='to'?null:slot(input.p),per:s.period,at:Math.floor(elapsed(s,now)/1000),...extra};
  s.events.push(e);return e;
 }
 function remove(s,id){const i=s.events.findIndex(e=>e.id===id);if(i<0)return false;s.events.splice(i,1);return true;}

 // FIBA: a team is in the penalty after 4 team fouls in a quarter; overtimes count with the 4th quarter.
 const teamFouls=(s,t,per=s.period)=>s.events.filter(e=>e.t==='foul'&&e.team===t&&(per>=PERIODS?e.per>=PERIODS:e.per===per)).length;
 const pf=(s,t,p)=>s.events.filter(e=>e.t==='foul'&&e.team===t&&e.p===p).length;
 // FIBA: 2 timeouts in the first half, 3 in the second half, 1 in each overtime.
 function timeouts(s,t,per=s.period){
  const [a,b,of]=per<=2?[1,2,2]:per<=PERIODS?[3,PERIODS,3]:[per,per,1];
  const used=s.events.filter(e=>e.t==='to'&&e.team===t&&e.per>=a&&e.per<=b).length;
  return {used,of,left:Math.max(0,of-used)};
 }

 // ---- box score ----
 const blank=()=>({pts:0,fgm:0,fga:0,tpm:0,tpa:0,ftm:0,fta:0,oreb:0,dreb:0,ast:0,stl:0,blk:0,tov:0,pf:0,pim:0,pia:0});
 function add(r,e){
  if(e.t==='shot'){r.fga++;if(e.worth===3)r.tpa++;if(e.zone==='paint')r.pia++;if(e.made){r.fgm++;r.pts+=e.worth;if(e.worth===3)r.tpm++;if(e.zone==='paint')r.pim++;}}
  else if(e.t==='ft'){r.fta++;if(e.made){r.ftm++;r.pts++;}}
  else if(e.t==='reb'){if(e.off)r.oreb++;else r.dreb++;}
  else if(e.t==='foul')r.pf++;
  else if(['ast','stl','blk','tov'].includes(e.t))r[e.t]++;
  return r;
 }
 const pct=(a,b)=>b?a/b:null;
 function derive(r){
  const ts=r.fga+.44*r.fta;
  return {...r,reb:r.oreb+r.dreb,fgp:pct(r.fgm,r.fga),tpp:pct(r.tpm,r.tpa),ftp:pct(r.ftm,r.fta),efg:r.fga?(r.fgm+.5*r.tpm)/r.fga:null,ts:ts?r.pts/(2*ts):null,
   eff:r.pts+r.oreb+r.dreb+r.ast+r.stl+r.blk-(r.fga-r.fgm)-(r.fta-r.ftm)-r.tov};
 }
 function box(s,events=s.events){
  return [0,1].map(t=>{
   const players=Array.from({length:SLOTS},blank),bench=blank(),total=blank();
   for(const e of events){if(e.team!==t||e.t==='to')continue;add(e.p===null?bench:players[e.p],e);add(total,e);}
   return {players:players.map(derive),team:derive(bench),total:derive(total)};
  });
 }
 // Possessions estimate and the four factors for one side (r) against the other (o).
 function factors(r,o){
  const poss=r.fga-r.oreb+r.tov+.44*r.fta;
  return {poss,ortg:poss>0?100*r.pts/poss:null,efg:r.efg,tov:poss>0?r.tov/poss:null,orb:r.oreb+o.dreb?r.oreb/(r.oreb+o.dreb):null,ftr:r.fga?r.fta/r.fga:null};
 }

 // ---- periods and game flow ----
 const periodStart=(s,per)=>per<=PERIODS?(per-1)*s.qlen:PERIODS*s.qlen+(per-PERIODS-1)*OT;
 const gtime=(s,e)=>periodStart(s,e.per)+e.at;
 const periodLabel=per=>per<=PERIODS?'Q'+per:'OT'+(per>PERIODS+1?per-PERIODS:'');
 function periods(s){
  const max=Math.max(PERIODS,s.period,...s.events.map(e=>e.per));
  return Array.from({length:max},(_,i)=>({per:i+1,label:periodLabel(i+1),pts:[0,1].map(t=>points(s,t,i+1))}));
 }
 function flow(s){
  const sc=[0,0],series=[{g:0,sc:[0,0],team:null}],big=[0,0],run=[0,0],best=[0,0];
  let changes=0,ties=0,leader=0,last=-1;
  const list=s.events.filter(scored).slice().sort((a,b)=>gtime(s,a)-gtime(s,b)||a.id-b.id);
  for(const e of list){
   const before=Math.sign(sc[0]-sc[1]);
   sc[e.team]+=e.worth;
   const d=sc[0]-sc[1],after=Math.sign(d);
   if(after===0&&before!==0)ties++;
   if(after!==0){if(leader!==0&&after!==leader)changes++;leader=after;}
   if(d>0)big[0]=Math.max(big[0],d);if(d<0)big[1]=Math.max(big[1],-d);
   if(e.team===last)run[e.team]+=e.worth;else{run[e.team]=e.worth;run[1-e.team]=0;}
   last=e.team;best[e.team]=Math.max(best[e.team],run[e.team]);
   series.push({g:gtime(s,e),sc:sc.slice(),team:e.team});
  }
  return {series,changes,ties,big,best};
 }

 // ---- load / validate stored data ----
 function cleanEvent(e){
  if(!e||typeof e!=='object'||!TYPES.includes(e.t)||![0,1].includes(e.team)||!Number.isInteger(e.id)||e.id<1)return null;
  const per=Number.isInteger(e.per)&&e.per>=1&&e.per<=20?e.per:1,at=Number.isFinite(e.at)?Math.max(0,Math.floor(e.at)):0;
  const out={id:e.id,t:e.t,team:e.team,p:e.t==='to'?null:slot(e.p),per,at};
  if(e.t==='shot'){
   const g=point(e.x,e.y);if(!g||typeof e.made!=='boolean')return null;
   const [x,y]=clampXY(e.x,e.y);
   Object.assign(out,{made:e.made,worth:e.worth===2||e.worth===3?e.worth:g.worth,zone:ZONE_IDS.includes(e.zone)?e.zone:g.zone,x,y,play:typeof e.play==='string'&&e.play?e.play.slice(0,12):'other'});
  }else if(e.t==='ft'){if(typeof e.made!=='boolean')return null;Object.assign(out,{made:e.made,worth:1});}
  else if(e.t==='reb')out.off=!!e.off;
  return out;
 }
 function from(raw){
  try{
   const s=typeof raw==='string'?JSON.parse(raw):raw;
   if(!s||typeof s!=='object'||!Array.isArray(s.events)||!Array.isArray(s.teams)||s.teams.length!==2)return fresh();
   const out=fresh(),ids=new Set();
   out.teams=s.teams.map(team);
   out.qlen=QLENS.includes(s.qlen)?s.qlen:600;
   out.period=Number.isInteger(s.period)&&s.period>=1&&s.period<=20?s.period:1;
   out.ms=Number.isFinite(s.ms)?Math.max(0,Math.min(plen(out),s.ms)):0;
   out.since=Number.isFinite(s.since)?s.since:null;
   out.ended=s.ended===true;
   out.arrow=s.arrow===0||s.arrow===1?s.arrow:null;
   if(typeof s.gid==='string'&&s.gid)out.gid=s.gid.slice(0,40);
   out.events=s.events.map(cleanEvent).filter(e=>e&&!ids.has(e.id)&&ids.add(e.id));
   out.next=Math.max(Number.isInteger(s.next)?s.next:1,...out.events.map(e=>e.id+1),1);
   sync(out);return out;
  }catch{return fresh();}
 }

 // ---- demo match (deterministic) ----
 function demo(){
  let seed=51218;
  const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
  const gauss=()=>(rnd()+rnd()+rnd()-1.5)/0.5;
  const s=fresh();
  const nums=[['4','5','7','8','10','11','12','13','14','15','21','23'],['3','6','9','10','11','15','17','20','22','24','30','33']];
  const names=[['Ton','Bank','Mike','Boss','Golf','Earth','Non','Pond','Fluke','Tee','Bas','Arm'],['Champ','Pete','Nat','Beam','Max','Jay','Toey','Win','Oat','Film','New','Kong']];
  s.teams=[0,1].map(t=>({name:['RANGSIT','BANGKOK'][t],color:COLORS[t],players:nums[t].map((n,i)=>({n,name:names[t][i]}))}));
  const usage=[10,9,9,8,7,4,3,3,2,1.2,.8,.5],bigs=[2,2,3,8,9,2,2,3,4,1,.5,.5];
  const who=(w,not=-1)=>{let tot=0;w.forEach((v,i)=>{if(i!==not)tot+=v;});let r=rnd()*tot;for(let i=0;i<w.length;i++){if(i===not)continue;r-=w[i];if(r<=0)return i;}return 0;};
  const prof=[{paint:.36,mid:.2,p:[.58,.41,.37]},{paint:.44,mid:.22,p:[.6,.39,.31]}];
  let id=1;const ev=(e)=>{s.events.push({id:id++,...e});};
  // per-team weights: a player who reaches 5 personal fouls leaves the game (weight 0)
  const use=[usage.slice(),usage.slice()],big=[bigs.slice(),bigs.slice()],pfs=[Array(SLOTS).fill(0),Array(SLOTS).fill(0)];
  const fouler=d=>{const p=who(use[d]);if(++pfs[d][p]>=5){use[d][p]=0;big[d][p]=0;}return p;};
  for(let per=1;per<=PERIODS;per++){
   let t=4,off=per%2,fouls=[0,0];
   if(per===3)off=1;
   while(t<s.qlen-6){
    const def=1-off,r=rnd();
    if(r<.15){const p=who(use[off]);ev({t:'tov',team:off,p,per,at:t});if(rnd()<.55)ev({t:'stl',team:def,p:who(use[def]),per,at:t});off=def;t+=8+Math.floor(rnd()*10);continue;}
    if(r<.25){
     const p=who(use[off]);fouls[def]++;ev({t:'foul',team:def,p:fouler(def),per,at:t});
     if(fouls[def]>4){let last=false;for(let k=0;k<2;k++){last=rnd()<.73;ev({t:'ft',team:off,p,per,at:t,made:last,worth:1});}
      if(!last){const o=rnd()<.2;ev({t:'reb',team:o?off:def,p:who(big[o?off:def]),per,at:t,off:o});if(o){t+=5;continue;}}off=def;}
     t+=6+Math.floor(rnd()*8);continue;
    }
    const kind=rnd(),pr=prof[off],p=who(use[off]);
    let u,v;
    if(kind<pr.paint){u=2+Math.abs(gauss())*12;v=Math.max(-23,Math.min(23,gauss()*9));}
    else if(kind<pr.paint+pr.mid){for(let k=0;k<20;k++){const d=30+rnd()*34,a=(10+rnd()*160)*Math.PI/180;u=d*Math.sin(a);v=d*Math.cos(a);if(!(Math.abs(v)<24.5&&u<42.25))break;}}
    else{if(rnd()<.22){v=(rnd()<.5?-1:1)*(68+rnd()*4);u=-4+rnd()*15;}else{const d=69+rnd()*7,a=(28+rnd()*124)*Math.PI/180;u=d*Math.sin(a);v=d*Math.cos(a);}}
    const side=(per<=2?[1,0]:[0,1])[off];
    const x=side?BX[1]-u:BX[0]+u,y=side?BY-v:BY+v,g=point(x,y);
    const made=rnd()<pr.p[g.worth===3?2:g.zone==='paint'?0:1],play=g.zone==='paint'?['drive','cut','put','pnr','post','trans'][Math.floor(rnd()*6)]:g.worth===3?['catch','catch','pull','trans'][Math.floor(rnd()*4)]:['pull','pnr','post'][Math.floor(rnd()*3)];
    ev({t:'shot',team:off,p,per,at:t,made,worth:g.worth,zone:g.zone,x:Math.round(x*10)/10,y:Math.round(y*10)/10,play});
    if(made){if(rnd()<.58)ev({t:'ast',team:off,p:who(use[off],p),per,at:t});if(rnd()<.06){fouls[def]++;ev({t:'foul',team:def,p:fouler(def),per,at:t});ev({t:'ft',team:off,p,per,at:t,made:rnd()<.72,worth:1});}off=def;t+=12+Math.floor(rnd()*10);continue;}
    if(rnd()<.07)ev({t:'blk',team:def,p:who(big[def]),per,at:t});
    else if(rnd()<.14){fouls[def]++;ev({t:'foul',team:def,p:fouler(def),per,at:t});let last=false;for(let k=0;k<g.worth;k++){last=rnd()<.74;ev({t:'ft',team:off,p,per,at:t,made:last,worth:1});}
     if(last){off=def;t+=10+Math.floor(rnd()*8);continue;}}
    const o=rnd()<.27;ev({t:'reb',team:o?off:def,p:who(big[o?off:def]),per,at:t+1,off:o});
    if(!o)off=def;t+=o?6+Math.floor(rnd()*5):11+Math.floor(rnd()*9);
   }
   if(per===2||per===4)ev({t:'to',team:per===2?1:0,p:null,per,at:Math.floor(s.qlen*.6)});
  }
  s.events.sort((a,b)=>a.per-b.per||a.at-b.at||a.id-b.id);
  if(points(s,0)===points(s,1))ev({t:'ft',team:0,p:0,per:PERIODS,at:s.qlen-2,made:true,worth:1});
  s.period=PERIODS;s.ms=s.qlen*1000;s.ended=true;s.next=id;
  return s;
 }
 return {KEY,SLOTS,PERIODS,OT,W,H,BX,BY,QLENS,TYPES,ZONES,fresh,reset,team,roster,fold,point,plen,elapsed,remaining,status,sync,toggle,next,prev,setClock,finish,reopen,push,remove,points,teamFouls,pf,timeouts,box,derive,factors,periods,periodStart,periodLabel,gtime,flow,from,demo};
})();
if(typeof window!=='undefined')window.Five=Five;
if(typeof module!=='undefined')module.exports=Five;
