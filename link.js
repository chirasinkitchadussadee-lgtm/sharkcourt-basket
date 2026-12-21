'use strict';
// SharkLink: one phone and one iPad share the same Live session.
// The iPad (host) keeps a room id and waits under the PeerJS id sharkcourt-live-<room>;
// the phone (cam) learns the room once from a QR code (index.html?live=<room>) and reconnects by itself.
// Messages are small JSON objects over one PeerJS data connection (public PeerJS cloud signalling,
// STUN plus the PeerJS TURN relay, so the two devices need internet but not the same Wi-Fi).
// The phone's live camera also goes to the iPad as a WebRTC video call (setStream), capped to keep
// mobile data and the relay light. PeerJS and the QR generator load only when pairing is used.
window.SharkLink=(()=>{
 const KEY='sc-mirror-v1',ROOM=/^[a-z0-9]{12,32}$/;
 let pair=null;
 try{pair=JSON.parse(localStorage.getItem(KEY)||'null');if(!ROOM.test(pair?.room||'')||!['host','cam'].includes(pair?.role))pair=null}catch{pair=null}
 const save=()=>{try{pair?localStorage.setItem(KEY,JSON.stringify(pair)):localStorage.removeItem(KEY)}catch{}};
 // A QR link opens index.html?live=<room>#<route>: remember it and drop it from the address bar.
 try{const u=new URL(location.href),r=u.searchParams.get('live');
  if(ROOM.test(r||'')){pair={room:r,role:'cam'};save();u.searchParams.delete('live');history.replaceState(null,'',u.pathname+u.search+u.hash)}}catch{}
 const loaded={};
 function script(src){return loaded[src]||(loaded[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{delete loaded[src];no(Error('load '+src))};document.head.append(s)}))}
 const load=()=>Promise.all([window.Peer?0:script('vendor/peerjs.min.js'),window.qrcode?0:script('vendor/qrcode.js')]);
 function server(){try{return JSON.parse(localStorage.getItem('sc-peer-server')||'null')||{}}catch{return {}}}
 function newRoom(){const a=new Uint8Array(12);crypto.getRandomValues(a);return Array.from(a,b=>'abcdefghijkmnpqrstuvwxyz23456789'[b&31]).join('')}
 const hostId=r=>'sharkcourt-live-'+r;
 const ICE={iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:['turn:eu-0.turn.peerjs.com:3478','turn:us-0.turn.peerjs.com:3478',
  'turn:eu-0.turn.peerjs.com:3478?transport=tcp','turn:us-0.turn.peerjs.com:3478?transport=tcp'],username:'peerjs',credential:'peerjsp'}],sdpSemantics:'unified-plan'};
 function qr(text){try{const g=qrcode(0,'M');g.addData(text);g.make();return g.createSvgTag({cellSize:4,margin:0,scalable:true})}catch{return ''}}
 let peer=null,conn=null,timer=0,state='off',detail='';
 let stream=null,smode='',out=null,inc=null; // phone camera, the call that sends it, the call the iPad receives
 const subs=new Map(); // mode -> {data(msg), state(s,detail)}; messages carry m = '3x3' | '5x5'
 function set(s,d=''){state=s;detail=d;for(const h of subs.values())h.state?.(s,d)}
 function hangup(){const o=out;out=null;o?.close();const i=inc;inc=null;if(i){i.close();subs.get(i.metadata?.m)?.video?.(null)}}
 // Phone: (re)send the camera once the data link is open. Lower the size and bitrate once connected.
 function callNow(){
  if(pair?.role!=='cam'||!stream||!peer?.open||!conn?.open||out?.localStream===stream)return;
  out?.close();const c=out=peer.call(hostId(pair.room),stream,{metadata:{m:smode}});if(!c){out=null;return}
  c.on('close',()=>{if(out===c)out=null});c.on('error',()=>{});
  const pc=c.peerConnection,cap=()=>{for(const sd of pc?.getSenders?.()||[]){if(sd.track?.kind!=='video')continue;
   try{const p=sd.getParameters(),w=sd.track.getSettings?.().width||0;if(!p.encodings?.length)p.encodings=[{}];
    Object.assign(p.encodings[0],{maxBitrate:800000,maxFramerate:20},w>900?{scaleResolutionDownBy:w/854}:{});sd.setParameters(p).catch(()=>{})}catch{}}};
  pc?.addEventListener?.('connectionstatechange',()=>{if(pc.connectionState==='connected')cap()});setTimeout(cap,2500);
 }
 function stop(){clearTimeout(timer);timer=0;hangup();const c=conn;conn=null;c?.close();const p=peer;peer=null;p?.destroy();if(state!=='off')set('off')}
 // The phone keeps its PeerJS id and just dials the iPad again; anything else starts over.
 function again(ms){clearTimeout(timer);timer=setTimeout(()=>{if(!subs.size||!pair)return;
  if(pair.role==='cam'&&peer&&!peer.destroyed&&peer.open&&!conn?.open)use(peer.connect(hostId(pair.room),{reliable:true,serialization:'json'}));else start()},ms)}
 function use(c){
  if(conn&&conn!==c)conn.close();conn=c;
  c.on('open',()=>{if(conn!==c)return;if(pair.role==='host'&&!pair.used){pair.used=true;save()}set('open');if(pair.role==='cam'){out?.close();out=null;callNow()}});
  c.on('data',d=>{if(conn!==c||!d||typeof d!=='object')return;if(d.m)subs.get(d.m)?.data?.(d);else for(const h of subs.values())h.data?.(d)});
  c.on('close',()=>{if(conn!==c)return;conn=null;hangup();set('wait');if(pair?.role==='cam')again(2500)});
  c.on('error',()=>{});
 }
 async function start(){
  if(!pair||!subs.size)return;
  if(peer&&!peer.destroyed&&state!=='off')return;
  clearTimeout(timer);set('wait');
  try{await load()}catch{set('error','โหลดตัวเชื่อมไม่ได้ · ตรวจอินเทอร์เน็ต');again(8000);return}
  if(!pair||!subs.size||(peer&&!peer.destroyed))return;
  const me=peer=pair.role==='host'?new Peer(hostId(pair.room),{config:ICE,...server(),debug:0}):new Peer({config:ICE,...server(),debug:0});
  me.on('error',e=>{if(peer!==me)return;
   if(e.type==='peer-unavailable'){set('wait','รอ iPad เปิดหน้า Live…');again(3000);return}
   const msg=e.type==='unavailable-id'?'หน้า Live เปิดอยู่อีกแท็บหนึ่ง · ปิดแท็บนั้นหรือรอสักครู่':'เชื่อมเซิร์ฟเวอร์จับคู่ไม่ได้ · ตรวจอินเทอร์เน็ต';
   me.destroy();peer=null;set('error',msg);again(e.type==='unavailable-id'?4000:6000)});
  me.on('disconnected',()=>{setTimeout(()=>{if(peer===me&&me.disconnected&&!me.destroyed)me.reconnect()},2000)});
  if(pair.role==='host'){me.on('open',()=>{if(peer===me)set('wait')});me.on('connection',c=>{if(peer===me)use(c)});
   // Only the phone on the open data link may send video.
   me.on('call',c=>{if(peer!==me||!conn||c.peer!==conn.peer){c.close();return}
    if(inc){const o=inc;inc=null;o.close()}inc=c;c.answer();
    c.on('stream',v=>{if(inc===c)subs.get(c.metadata?.m)?.video?.(v)});
    c.on('close',()=>{if(inc!==c)return;inc=null;subs.get(c.metadata?.m)?.video?.(null)});c.on('error',()=>{})})}
  else me.on('open',()=>{if(peer===me)use(me.connect(hostId(pair.room),{reliable:true,serialization:'json'}))});
 }
 function send(msg){if(conn?.open){try{conn.send(msg);return true}catch{}}return false}
 const busy=()=>(conn?.dataChannel?.bufferedAmount||0)>200000;
 addEventListener('pagehide',()=>stop());
 return {
  get pair(){return pair},get state(){return state},get detail(){return detail},
  on(mode,h){subs.set(mode,h);if(pair)start();h.state?.(state,detail)},get open(){return !!conn?.open},
  host(){if(pair?.role!=='host'){stop();pair={room:newRoom(),role:'host'};save()}return pair},
  forget(){stop();pair=null;save()},
  link(route){return pair?new URL('index.html?live='+pair.room+(route||''),location.href).href:''},
  // Phone: the live camera to show on the iPad (null to stop), and which Live page (mode) it belongs to.
  setStream(s,m){if(s===stream&&(m||'')===smode)return;stream=s||null;smode=m||'';const o=out;out=null;o?.close();if(stream)callNow()},
  get stream(){return stream},
  start,stop,send,busy,qr,load
 };
})();
