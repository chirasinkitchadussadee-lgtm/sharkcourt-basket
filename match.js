'use strict';
const Match=(()=>{
 const KEY='shark-court-3x3-match-v1', REG=600000;
 const roster=names=>[0,1].map(t=>[0,1,2,3].map(i=>typeof names?.[t]?.[i]==='string'?names[t][i].slice(0,26):''));
 const uniforms=s=>({
  colors:['#278bff','#ff792e'].map((fallback,t)=>/^#[0-9a-f]{6}$/i.test(s?.colors?.[t])?s.colors[t]:fallback),
  numbers:roster(s?.numbers).map(row=>row.map((v,i)=>/^\d{1,2}$/.test(v)&&row.indexOf(v)===i?v:''))
 });
 const player=p=>[0,1,2,3].includes(p)?p:null;
 const fresh=()=>({...uniforms(),roster:roster(),teams:['ทีม A','ทีม B'],events:[],ms:0,since:null,ot:false,ended:false,next:1});
 const reset=(s,clearNames=false)=>({...fresh(),...(clearNames?{}:{...uniforms(s),teams:s.teams.slice(),roster:roster(s.roster)})});
 const point=(x,y)=>{
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<23||x>607||y<30||y>370)return null;
  const dx=(315-x)/261,dy=Math.max(0,y-94)/233;
  const worth=(dx*dx+dy*dy>1+1e-8)?2:1;
  const angle=Math.atan2(dy,dx)*180/Math.PI;
  const sector=String(Math.max(0,Math.min(4,Math.round(angle/45)))*45);
  const radius=Math.hypot(dx,(y-94)/233);
  const zone=worth===2?sector:radius<=.30?'paint':'one-'+sector;
  return {worth,zone};
 };
 const points=(s,team,onlyOT=false)=>s.events.reduce((p,e)=>p+(e.team===team&&e.made&&(!onlyOT||e.ot)?e.worth:0),0);
 const elapsed=(s,now=Date.now())=>Math.min(s.ot?Number.MAX_SAFE_INTEGER:REG,s.ms+(s.since===null?0:Math.max(0,now-s.since)));
 const stop=(s,now)=>{s.ms=elapsed(s,now);s.since=null;};
 function decision(s,now=Date.now()){
  if(s.ended)return 'final';
  if(s.ot)return points(s,0,true)>=2||points(s,1,true)>=2?'final':s.since!==null?'overtime':'pausedOT';
  const a=points(s,0),b=points(s,1);if(a>=21||b>=21)return 'final';
  if(elapsed(s,now)>=REG)return a===b?'tie':'final';
  return s.since!==null?'live':s.ms?'paused':'ready';
 }
 function sync(s,now=Date.now()){
  if(s.since!==null&&['final','tie'].includes(decision(s,now))){stop(s,now);return true;}return false;
 }
 function toggle(s,now=Date.now()){
  sync(s,now);
  if(['final','tie'].includes(decision(s,now)))return false;
  if(s.since!==null)stop(s,now);else s.since=now;return true;
 }
 function overtime(s,now=Date.now()){
  if(decision(s,now)!=='tie')return false;
  stop(s,now);s.ot=true;s.ms=0;return true;
 }
 function finish(s,now=Date.now()){stop(s,now);s.ended=true;}
 function push(s,input,now=Date.now()){
  sync(s,now);
  if(![0,1].includes(input.team)||typeof input.made!=='boolean'||['tie','final'].includes(decision(s,now)))return false;
  const geo=input.ft?{worth:1,zone:null}:point(input.x,input.y);
  if(!geo)return false;
  s.events.push({id:s.next++,team:input.team,player:player(input.player),at:Math.floor(elapsed(s,now)/1000)+(s.ot?600:0),ot:s.ot,ft:!!input.ft,made:input.made,worth:geo.worth,zone:geo.zone,x:input.ft?null:input.x,y:input.ft?null:input.y,play:input.ft?null:(typeof input.play==='string'&&input.play?input.play:'other')});
  sync(s,now);return true;
 }
 function remove(s,id){
  const i=s.events.findIndex(e=>e.id===id);if(i<0)return false;
  s.events.splice(i,1);return true;
 }
 function from(raw){
  try{
   const s=JSON.parse(raw);
   if(!s||!Array.isArray(s.events)||s.teams?.length!==2||!s.teams.every(n=>typeof n==='string')||!Number.isFinite(s.ms)||(s.since!==null&&!Number.isFinite(s.since))||!Number.isInteger(s.next))return fresh();
   // Preserve official scoring and only refine the labels on old map entries.
   s.roster=roster(s.roster);Object.assign(s,uniforms(s));
   for(const e of s.events){
    e.player=player(e.player);
    if(e.ft||e.worth!==1)continue;const z=point(e.x,e.y);
    if(z?.worth===1)e.zone=z.zone;
   }
   sync(s);return s;
  }catch{return fresh();}
 }
 return {KEY,REG,fresh,reset,point,points,elapsed,decision,sync,toggle,overtime,finish,push,remove,from};
})();
if(typeof module!=='undefined')module.exports=Match;

