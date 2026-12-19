'use strict';
// Fixture for the UI prototype only. No user records, live capture, or AI.
const SharkData=(()=>{
 const teams=['RANGSIT','BANGKOK'],codes=['RGT','BKK'];
 const zones=[['paint','1 · ใต้แป้น'],['one-0','1 · มุมซ้าย 180°'],['one-45','1 · ปีกซ้าย 45°'],['one-90','1 · กลาง 90°'],['one-135','1 · ปีกขวา 45°'],['one-180','1 · มุมขวา 180°'],['0','180° มุมซ้าย'],['45','45° ปีกซ้าย'],['90','90° หัวกะโหลก'],['135','45° ปีกขวา'],['180','180° มุมขวา']];
 const plays=[['drive','Drive','เลี้ยงเจาะเข้าห่วง'],['pnr','Pick & Roll','สกรีนแล้วม้วนเข้าห่วง'],['catch','Catch & Shoot','รับบอลแล้วยิง'],['set','Set Shot','ตั้งยิง จากท่ายืนนิ่ง'],['cut','Cut','วิ่งตัดเข้าห่วง'],['pull','Pull-up','เลี้ยงหยุดแล้วยิง'],['put','Putback','เก็บรีบาวด์เกมบุกแล้วยิง']];
 const scripts=[[[1,2],[1,1,2]],[[1,1,2],[1]],[[2],[2,0,2]],[[1,2,2],[2]],[[2,0,1],[1,1,2]]];
 const events=[];let seq=0,outer=[0,0],inner=[0,0];
 function make(team,at,value,made){
  const id=++seq;
  if(value===0)return {id,team,at,ft:true,worth:1,made};
  let x,y,zone,play;
  if(value===2){
   const index=(outer[team]++ +2*team)%5;
   const center=[[42,79],[109,273],[315,349],[510,273],[588,79]][index];
   x=center[0]+((id*7)%19)-9;y=center[1]+((id*11)%29)-14;
   zone=String(index*45);play=['catch','pull','catch','pnr','catch'][index];
  }else{
   const index=(inner[team]+++team)%6;
   const center=[[315,118],[134,114],[185,208],[316,265],[451,205],[500,107]][index];
   x=center[0]+((id*5)%27)-13;y=center[1]+((id*11)%39)-19;
   zone=['paint','one-0','one-45','one-90','one-135','one-180'][index];play=['drive','pnr','set','pull','catch','put'][index];
  }
  return {id,team,at,ft:false,worth:value,made,x,y,zone,play};
 }
 scripts.forEach((pair,i)=>pair.forEach((list,team)=>{
  for(let n=0;n<list.length;n++)events.push(make(team,120*i+12+21*n+team*9,list[n],true));
  for(let n=0;n<3+(team===0&&i%2===0?1:0);n++)events.push(make(team,120*i+22+23*n+team*7,(i+n+team)%3===0?2:1,false));
 }));
 events.sort((a,b)=>a.at-b.at||a.id-b.id);
 const earned=e=>e.made?e.worth:0;
 const pts=list=>list.reduce((s,e)=>s+earned(e),0);
 function stats(list){
  const fields=list.filter(e=>!e.ft), made=fields.filter(e=>e.made).length;
  return {made,n:fields.length,pct:fields.length?made/fields.length:null,pts:pts(list)};
 }
 const intervals=Array.from({length:5},(_,i)=>({i,label:(i*2)+'–'+(i*2+2),points:teams.map((_,tm)=>pts(events.filter(e=>e.team===tm&&Math.floor(e.at/120)===i)))}));
 return {events,teams,codes,zones,plays,stats,pts,earned,intervals};
})();
if(typeof module!=='undefined')module.exports=SharkData;

