'use strict';
(() => {
const {zones,plays,stats,pts,earned}=SharkData;
plays.push(['other','Other / Uncoded','อื่น ๆ หรือยังไม่แน่ใจ']);
let events=[],teams=[],codes=[],intervals=[],total=[];
const tabs=['record','player','shooting','heatmap','offense','momentum','score','compare','board','teams','history','data','live'];
const q=s=>document.querySelector(s), panel=q('#panel');
let page='',team=0,zone='all',filter='all',range='all',interval=-1;
const fmt=p=>p===null?'–':(p*100).toFixed(1).replace(/\.0$/,'')+'%';
const sec=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
const byTeam=i=>events.filter(e=>e.team===i);
const field=i=>byTeam(i).filter(e=>!e.ft);
const slots=e=>e.ot?5:Math.min(4,Math.floor(e.at/120));
const teamButtons=()=> '<div class="choices" aria-label="เลือกทีม">'+teams.map((n,i)=>'<button type="button" data-team="'+i+'" aria-pressed="'+(team===i)+'">'+shirt(i)+n+'</button>').join('')+'</div>';
const playHelp={'':'ยังไม่เลือก ข้ามได้ ระบบจะบันทึกเป็น Other',drive:'เลี้ยงบอลบุกตรงเข้าหาห่วงแล้วจบเอง เช่น เลย์อัพหรือยิงใกล้แป้น',pnr:'เพื่อนตั้งสกรีนให้คนถือบอล แล้วคนสกรีนม้วนเข้าห่วงรับบอล หรือคนถือบอลใช้สกรีนเลี้ยงไปยิงเอง',catch:'รับบอลจากเพื่อนแล้วยิงทันที ไม่เลี้ยงก่อนยิง',set:'ยืนตั้งหลักนิ่ง ๆ แล้วยิง มีเวลาเตรียมตัว ไม่มีคนกดดัน',cut:'คนที่ไม่มีบอลวิ่งตัดเข้าหาห่วง รับบอลแล้วจบใกล้แป้น',pull:'เลี้ยงบอลมาแล้วหยุดกระโดดยิงทันทีจากการเลี้ยง',put:'ยิงพลาดแล้วเก็บรีบาวด์เกมรุกได้ ยิงซ้ำทันที',other:'การเข้าทำแบบอื่น หรือดูไม่ทัน / ไม่แน่ใจ'};
const playGuide=()=>'<div class="play-guide" aria-label="คำอธิบายการเข้าทำ"><h3>Play Types Guide<span class="th-sub">การเข้าทำแต่ละแบบคืออะไร</span></h3><dl>'+plays.map(([k,n])=>'<div data-guide="'+k+'"'+(playType===k?' class="on"':'')+'><dt>'+n+'</dt><dd>'+(playHelp[k]||'')+'</dd></div>').join('')+'</dl></div>';
const bigTeam=i=>shirt(i)+'<span><small>ทีม '+(i?'B':'A')+'</small><b>'+teams[i]+'</b></span>';
const teamSwitch=()=>'<div class="team-switch" role="group" aria-label="เลือกทีม">'+[0,1].map(i=>'<button type="button" class="team-big" data-team="'+i+'" aria-pressed="'+(team===i)+'" style="--kit:'+kitColor(i)+'">'+bigTeam(i)+'</button>').join('')+'</div>';
const title=(label,description,controls='')=>{const [en,th]=label.split('|');return '<div class="panel-head"><div><h2>'+en+(th?'<span class="th-sub">'+th+'</span>':'')+'</h2><p class="muted">'+description+'</p></div>'+controls+'</div>';};
const pair=(label,i)=>'<div><strong>'+label+'</strong><small>'+i+'</small></div>';
const metric=s=>'<div class="metrics">'+pair(s.made+'/'+s.n,'ลง / ยิง')+pair(fmt(s.pct),'FG%')+pair(s.pts,'แต้มจากฟิลด์โกล')+'</div>';
const filterButtons=items=>'<div class="choices" aria-label="ตัวกรอง">'+items.map(([key,label])=>'<button type="button" data-filter="'+key+'" aria-pressed="'+(filter===key)+'">'+label+'</button>').join('')+'</div>';

const marks=e=>e.made?'<g class="mk made"><circle cx="'+e.x+'" cy="'+e.y+'" r="10" fill="#38ffa033"/><circle cx="'+e.x+'" cy="'+e.y+'" r="6.6" fill="#fff" stroke="#0b1f3d" stroke-width="2.2"/><circle cx="'+e.x+'" cy="'+e.y+'" r="2.4" fill="#16c172"/></g>':'<g class="mk miss"><path d="M'+(e.x-6)+' '+(e.y-6)+'l12 12m0 -12l-12 12" stroke="#0b1f3d" stroke-width="5.2" stroke-linecap="round"/><path d="M'+(e.x-6)+' '+(e.y-6)+'l12 12m0 -12l-12 12" stroke="#ff6b7d" stroke-width="2.6" stroke-linecap="round"/></g>';
// Accumulate local shot density before mapping it to colour.
const heatColors=['#126aff','#00dcff','#13ed89','#ffea32','#ff8814','#ff203b'];
function heatPixels(list){
 const width=292,height=170, density=new Float32Array(width*height);
 let peak=0;
 for(const {x,y} of list){
  const cx=(x-24)/2,cy=(y-31)/2;
  for(let j=Math.max(0,Math.ceil(cy-36));j<=Math.min(height-1,cy+36);j++){
   for(let i=Math.max(0,Math.ceil(cx-36));i<=Math.min(width-1,cx+36);i++){
    const dist=(i-cx)**2+(j-cy)**2;
    if(dist>1296)continue;
    const k=j*width+i;
    density[k]+=Math.exp(-dist/288);
    peak=Math.max(peak,density[k]);
   }
  }
 }
 const colors=heatColors.map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)));
 const rgba=new Uint8ClampedArray(density.length*4);
 // Keep isolated shots cool even when there is only one attempt.
 const scale=Math.max(3,peak);
 density.forEach((d,k)=>{
  if(!d)return;
  const t=Math.min(5,5*d/scale),a=Math.min(4,Math.floor(t));
  for(let c=0;c<3;c++)rgba[4*k+c]=colors[a][c]+(t-a)*(colors[a+1][c]-colors[a][c]);
  rgba[4*k+3]=255*(1-Math.exp(-2.6*d));
 });
 return {width,height,rgba};
}
function heatLayer(list){
 if(!list.length)return '';
 const {width,height,rgba}=heatPixels(list);
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 canvas.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0);
 return '<image x="23" y="30" width="584" height="340" href="'+canvas.toDataURL()+'"/>';
}
const parquetTile='<rect x="0" y="115" width="8" height="141" fill="#d0a56b"/><path d="M2.5 121v127M5.2 133v101" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M0 256h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="0" y="-125" width="8" height="141" fill="#d0a56b"/><path d="M2.5 -119v127M5.2 -107v101" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M0 16h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="0" y="256" width="8" height="99" fill="#d2a86f"/><path d="M2.5 262v85M5.2 274v59" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M0 355h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="0" y="16" width="8" height="99" fill="#d2a86f"/><path d="M2.5 22v85M5.2 34v59" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M0 115h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><path d="M8 0v240" stroke="#b58a55" stroke-opacity=".35" stroke-width=".5"/><rect x="8" y="47" width="8" height="135" fill="#d0a56b"/><path d="M10.5 53v121M13.2 65v95" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M8 182h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="8" y="-193" width="8" height="135" fill="#d0a56b"/><path d="M10.5 -187v121M13.2 -175v95" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M8 -58h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="8" y="182" width="8" height="105" fill="#e1bb86"/><path d="M10.5 188v91M13.2 200v65" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M8 287h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="8" y="-58" width="8" height="105" fill="#e1bb86"/><path d="M10.5 -52v91M13.2 -40v65" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M8 47h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><path d="M16 0v240" stroke="#b58a55" stroke-opacity=".35" stroke-width=".5"/><rect x="16" y="24" width="8" height="127" fill="#ddb680"/><path d="M18.5 30v113M21.2 42v87" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M16 151h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="16" y="-216" width="8" height="127" fill="#ddb680"/><path d="M18.5 -210v113M21.2 -198v87" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M16 -89h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="16" y="151" width="8" height="113" fill="#d6ad74"/><path d="M18.5 157v99M21.2 169v73" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M16 264h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="16" y="-89" width="8" height="113" fill="#d6ad74"/><path d="M18.5 -83v99M21.2 -71v73" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M16 24h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><path d="M24 0v240" stroke="#b58a55" stroke-opacity=".35" stroke-width=".5"/><rect x="24" y="137" width="8" height="75" fill="#e3c08c"/><path d="M26.5 143v61M29.2 155v35" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M24 212h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="24" y="-103" width="8" height="75" fill="#e3c08c"/><path d="M26.5 -97v61M29.2 -85v35" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M24 -28h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="24" y="212" width="8" height="165" fill="#e1bb86"/><path d="M26.5 218v151M29.2 230v125" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M24 377h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="24" y="-28" width="8" height="165" fill="#e1bb86"/><path d="M26.5 -22v151M29.2 -10v125" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M24 137h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><path d="M32 0v240" stroke="#b58a55" stroke-opacity=".35" stroke-width=".5"/><rect x="32" y="159" width="8" height="71" fill="#d6ad74"/><path d="M34.5 165v57M37.2 177v31" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M32 230h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="32" y="-81" width="8" height="71" fill="#d6ad74"/><path d="M34.5 -75v57M37.2 -63v31" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M32 -10h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="32" y="230" width="8" height="77" fill="#dcb47d"/><path d="M34.5 236v63M37.2 248v37" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M32 307h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="32" y="-10" width="8" height="77" fill="#dcb47d"/><path d="M34.5 -4v63M37.2 8v37" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M32 67h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="32" y="307" width="8" height="92" fill="#d2a86f"/><path d="M34.5 313v78M37.2 325v52" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M32 399h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="32" y="67" width="8" height="92" fill="#d2a86f"/><path d="M34.5 73v78M37.2 85v52" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M32 159h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><path d="M40 0v240" stroke="#b58a55" stroke-opacity=".35" stroke-width=".5"/><rect x="40" y="153" width="8" height="73" fill="#d0a56b"/><path d="M42.5 159v59M45.2 171v33" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M40 226h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="40" y="-87" width="8" height="73" fill="#d0a56b"/><path d="M42.5 -81v59M45.2 -69v33" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M40 -14h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="40" y="226" width="8" height="111" fill="#d0a56b"/><path d="M42.5 232v97M45.2 244v71" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M40 337h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="40" y="-14" width="8" height="111" fill="#d0a56b"/><path d="M42.5 -8v97M45.2 4v71" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M40 97h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="40" y="337" width="8" height="56" fill="#d2a86f"/><path d="M42.5 343v42M45.2 355v16" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M40 393h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="40" y="97" width="8" height="56" fill="#d2a86f"/><path d="M42.5 103v42M45.2 115v16" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M40 153h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><path d="M48 0v240" stroke="#b58a55" stroke-opacity=".35" stroke-width=".5"/><rect x="48" y="132" width="8" height="99" fill="#ddb680"/><path d="M50.5 138v85M53.2 150v59" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M48 231h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="48" y="-108" width="8" height="99" fill="#ddb680"/><path d="M50.5 -102v85M53.2 -90v59" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M48 -9h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="48" y="231" width="8" height="141" fill="#dcb47d"/><path d="M50.5 237v127M53.2 249v101" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M48 372h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="48" y="-9" width="8" height="141" fill="#dcb47d"/><path d="M50.5 -3v127M53.2 9v101" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M48 132h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><path d="M56 0v240" stroke="#b58a55" stroke-opacity=".35" stroke-width=".5"/><rect x="56" y="169" width="8" height="80" fill="#d0a56b"/><path d="M58.5 175v66M61.2 187v40" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M56 249h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="56" y="-71" width="8" height="80" fill="#d0a56b"/><path d="M58.5 -65v66M61.2 -53v40" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M56 9h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="56" y="249" width="8" height="105" fill="#e3c08c"/><path d="M58.5 255v91M61.2 267v65" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M56 354h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="56" y="9" width="8" height="105" fill="#e3c08c"/><path d="M58.5 15v91M61.2 27v65" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M56 114h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="56" y="354" width="8" height="55" fill="#d6ad74"/><path d="M58.5 360v41M61.2 372v15" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M56 409h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><rect x="56" y="114" width="8" height="55" fill="#d6ad74"/><path d="M58.5 120v41M61.2 132v15" stroke="#b98a52" stroke-opacity=".22" stroke-width=".5"/><path d="M56 169h8" stroke="#a87b45" stroke-opacity=".55" stroke-width=".6"/><path d="M64 0v240" stroke="#b58a55" stroke-opacity=".35" stroke-width=".5"/>';
// Court look from Settings (sc-prefs-v1.court): floor/paint colours are CSS (html[data-floor|data-paint]); the 3×3 floor logo and the SHARKCOURT banner behind the backboard are drawn here
const COURT_DEF={floor:'maple',paint:'blue',logo:true,back:true};
function courtPrefs(){try{const c=JSON.parse(localStorage.getItem('sc-prefs-v1')||'{}').court||{};return {...COURT_DEF,...c,logo:c.logo!==false,back:c.back!==false};}catch(_){return {...COURT_DEF};}}
window.addEventListener?.('sc-prefs',()=>{if(['record','shooting'].includes(page))paint();});
const courtLogo='<g class="c-logo" transform="translate(315 298) skewX(-12)"><text x="0" y="0" text-anchor="middle" dominant-baseline="central">3×3</text><path class="c-logo-cut" d="M-46 -5H46M-46 6H46"/></g>';
const backBanner=s=>'<rect class="backband" x="13" y="-14" width="604" height="44"/><g class="back-word" clip-path="url(#band-'+s+')">'+
 '<path class="bw-speed" d="M40 2H150M70 11H148M100 20H146M480 2H590M482 11H560M484 20H530"/>'+
 '<text x="315" y="9" text-anchor="middle" dominant-baseline="central" transform="skewX(-14) translate(2.5 0)">SHARK<tspan class="bw-accent">COURT</tspan></text></g>';
function court(list,heat=false,suffix='main',selected=null){
 const styled=!heat&&(suffix==='main'||suffix==='input'),cp=courtPrefs(),back=styled&&cp.back;
 const pxy=(r,d)=>[315-261*r*Math.cos(d*Math.PI/180),94+233*r*Math.sin(d*Math.PI/180)];
 const pathRay=(from,to)=>[22.5,67.5,112.5,157.5].map(d=>'M'+pxy(from,d).map(n=>n.toFixed(1)).join(' ')+'L'+pxy(to,d).map(n=>n.toFixed(1)).join(' ')).join(' ');
 const inLabels=[['180°',128,76],['45°',186,194],['90°',315,267],['45°',444,194],['180°',497,76]].map(([n,x,y])=>'<text class="one-label" x="'+x+'" y="'+y+'" text-anchor="middle">'+n+'</text>').join('');
 const zoneLabels=[['180°',39,69],['45°',88,286],['90°',315,362],['45°',541,287],['180°',591,69]].map(([n,x,y])=>'<text class="zone-label" '+(x===591||x===39?'transform="rotate('+(x===591?90:-90)+' '+x+' '+y+')" dominant-baseline="central"':'')+' x="'+x+'" y="'+y+'" text-anchor="middle">'+n+'</text>').join('');
 return '<svg class="court'+(styled?' styled':'')+'" data-heat="'+heat+'" data-back="'+back+'" viewBox="'+(back?'13 -14 604 394':'13 20 604 360')+'" preserveAspectRatio="none" role="img" aria-label="'+(heat?'ฮีตแมปความถี่การยิง':'ครึ่งสนาม 3×3 แสดงจุดยิงลงและยิงพลาด')+'"><defs><clipPath id="band-'+suffix+'"><rect x="13" y="-14" width="604" height="44"/></clipPath><clipPath id="half-'+suffix+'"><rect x="23" y="30" width="584" height="340"/></clipPath><pattern id="parquet-'+suffix+'" width="64" height="240" patternUnits="userSpaceOnUse">'+parquetTile+'</pattern><radialGradient id="arcglow-'+suffix+'" cx=".5" cy=".15" r=".9"><stop offset="0" stop-color="#3f86ff" stop-opacity=".55"/><stop offset=".6" stop-color="#1b4fa0" stop-opacity="0"/></radialGradient><clipPath id="arc-'+suffix+'"><path d="M54 30V94A261 233 0 0 0 576 94V30Z"/></clipPath></defs>'+(back?backBanner(suffix):'')+'<rect class="apron" x="13" y="20" width="604" height="360"/><rect class="wood" x="23" y="30" width="584" height="340"/><rect class="parquet" x="23" y="30" width="584" height="340" fill="url(#parquet-'+suffix+')"/>'+
 '<g class="court-tint" fill="none"><path class="arc-fill" d="M54 30V94A261 233 0 0 0 576 94V30Z"/><rect x="225" y="30" width="180" height="165"/></g>'+
 '<g class="brand-deco"><text class="brand-word" x="315" y="184" text-anchor="middle">SHARKCOURT</text></g>'+(styled&&cp.logo?courtLogo:'')+
 '<g class="zones" clip-path="url(#half-'+suffix+')"><path d="'+pathRay(1,1.6)+'"/><path class="one-lines" d="'+pathRay(.30,1)+'"/><path class="paint-ring" d="M236.7 30V94A78.3 69.9 0 0 0 393.3 94V30"/></g>'+
 (heat?heatLayer(list):'')+
 '<g class="lines"><rect x="23" y="30" width="584" height="340"/><path d="M54 30V94A261 233 0 0 0 576 94V30M225 30V195H405V30M261 195a54 44 0 0 0 108 0M290 76h50M291 97a24 26 0 0 0 48 0"/><circle cx="315" cy="93" r="9"/></g>'+zoneLabels+inLabels+(!heat?'<g clip-path="url(#half-'+suffix+')">'+list.map(marks).join('')+'</g>':'')+(selected?'<g class="pick-mark" transform="translate('+selected.x+' '+selected.y+')"><circle r="9" fill="#38c8ff" stroke="#fff" stroke-width="3"/></g>':'')+'</svg>';
}
const courtKey='<div class="court-key"><span>ในเส้นโค้ง 1 แต้ม</span><span>นอกเส้นโค้ง 2 แต้ม</span><small>180° มุม · 45° ปีก · 90° กลาง</small></div>';
function shooting(heat=false){
 const full=field(team);
 const relevant=k=>range==='all'||(range==='one'?(k==='paint'||k.startsWith('one-')):!(k==='paint'||k.startsWith('one-')));
 const rows=zones.filter(([k])=>relevant(k)).map(([k,label])=>{const s=stats(full.filter(e=>e.zone===k));return '<tr'+(zone===k?' class="on"':'')+'><td><button class="zone-pick" type="button" data-zone="'+k+'" aria-pressed="'+(zone===k)+'">'+label+'</button></td><td>'+s.made+' / '+s.n+'</td><td>'+fmt(s.pct)+'</td></tr>';}).join('');
 const subset=full.filter(e=>relevant(e.zone)&&(zone==='all'||e.zone===zone)&& (filter==='all'||(filter==='made'&&e.made)||(filter==='missed'&&!e.made)));
 return '<div class="panel-grid"><section class="panel">'+title(heat?'Heatmap|แผนที่การยิง':'Shooting|สถิติการยิง',heat?'ยิ่งยิงใกล้กันบ่อย สีจะยิ่งเปลี่ยนจากฟ้าเป็นแดง':'ดูผลการยิงตามตำแหน่งและระยะ',teamButtons())+
 filterButtons([['all','ทุกช็อต'],['made','ยิงลง'],['missed','ยิงพลาด']])+'<div class="choices" aria-label="เลือกเขตทำแต้ม">'+[['all','ทุกเขต'],['one','เฉพาะ 1 แต้ม'],['two','เฉพาะ 2 แต้ม']].map(([k,n])=>'<button type="button" data-range="'+k+'" aria-pressed="'+(k===range)+'">'+n+'</button>').join('')+'</div>'+court(subset,heat)+(heat?'':courtKey)+
 '<div class="legend">'+(heat?'<span class="heat-key">ยิงน้อย <span class="gradient" style="background:linear-gradient(90deg,'+heatColors.join(',')+')"></span> ยิงบ่อย</span>':'<span><b class="key-dot">●</b> ยิงลง</span><span><b class="key-x">×</b> ยิงพลาด</span>')+'<span>'+subset.length+' ช็อตที่แสดง</span></div></section>'+
 '<aside class="panel"><p class="eyebrow">TEAM REPORT / '+codes[team]+'</p><h3>Zone Shooting<span class="th-sub">สถิติการยิงรายโซน</span></h3>'+metric(stats(full))+'<table class="table"><thead><tr><th>มุมยิง</th><th>ลง / ยิง</th><th>FG%</th></tr></thead><tbody>'+rows+'</tbody></table><p class="small muted">เรียกมุมแบบบาสเกตบอล: 180° มุมสนาม, 45° ปีก, 90° กลาง/หัวกะโหลก ทั้งฝั่งซ้ายและขวา ด้านในมีใต้แป้นแยกอีกหนึ่งโซน แตะชื่อโซนเพื่อกรอง</p><button type="button" class="chart-select zone-reset" data-zone="all" aria-pressed="'+(zone==='all')+'">แสดงทุกโซน</button></aside></div>';
}
function offense(){
 const full=field(team), ranked=plays.map(p=>({p,s:stats(full.filter(e=>e.play===p[0]))})).sort((x,y)=>y.s.pts-x.s.pts||y.s.n-x.s.n);
 return '<div class="panel-grid"><section class="panel">'+title('Offense / Play Types|เกมรุก','รูปแบบการเข้าทำที่จบด้วยการยิง พร้อมประสิทธิภาพแต่ละแบบ',teamButtons())+
 '<div class="offense-list">'+ranked.map(({p,s})=>'<article class="offense-row"><div class="section-line"><div><strong>'+p[1]+'</strong><small>'+p[2]+'</small></div><div><strong>'+s.pts+' แต้ม</strong><small>'+s.made+'/'+s.n+' · '+fmt(s.pct)+'</small></div></div><div class="offense-bar"><span style="width:'+100*(s.pct??0)+'%"></span></div></article>').join('')+'</div></section><aside class="panel"><p class="eyebrow">TEAM REPORT / '+codes[team]+'</p><h3>Scoring Sources<span class="th-sub">ทีมได้แต้มจากอะไร</span></h3><div class="result-kpi">'+(full.length?ranked[0].p[1]+' · '+ranked[0].s.pts+' แต้ม':'ยังไม่มีรายการยิง')+'</div><p class="muted">เข้าทำที่ทำแต้มได้มากที่สุดในแมตช์จำลองนี้</p>'+metric(stats(full))+'<p class="small muted">นับเฉพาะจังหวะจบด้วยการยิง ไม่รวมการเสียบอลหรือการครองบอลที่ไม่ได้ยิง</p></aside></div>';
}
const legend=()=>'<div class="legend"><span style="color:var(--team-a)">■ '+teams[0]+'</span><span style="color:var(--team-b)">■ '+teams[1]+'</span></div>';
let minuteView=0,minutePick=0;
function minuteRows(list){
 const rows=Array.from({length:10},()=>[0,0]);
 for(const e of list){
  if(!e.ot)rows[Math.min(9,Math.floor(e.at/60))][e.team]+=earned(e);
 }
 const sums=[[0,0]];
 for(const row of rows)sums.push(row.map((v,i)=>v+sums[sums.length-1][i]));
 return {rows,sums};
}
function minuteChart(){
 const {rows,sums}=minuteRows(events);
 const labels=['แต้มรายนาที','คะแนนสะสม','ผลต่างรายนาที'];
 const delta=minuteView===2;
 const a='#64baff',b='#ffa557';
 const played=inDemo()||match.ot?600:Math.min(600,Match.elapsed(match)/1000);
 const last=Math.min(10,Math.max(1,Math.floor(played/60)+1));
 const pick=minutePick||last;
 const values=minuteView===1?sums:[[0,0],...rows];
 const max=delta?Math.max(2,...rows.map(r=>Math.abs(r[0]-r[1]))):Math.max(4,...values.flat());
 const step=Math.ceil(max/(delta?2:4)),top=step*(delta?2:4);
 const x=i=>44+i*59,y=v=>18+(top-v)*44/step;
 let svg='<svg class="minute-plot" viewBox="0 0 668 236" role="img" aria-label="'+labels[minuteView]+' นาที 0 ถึง 10">';
 for(let i=0;i<=4;i++){
  const v=top-step*i;
  svg+='<path stroke="'+(v===0?'#6e7685':'#232933')+'" d="M44 '+y(v)+'H634"/><text x="24" y="'+(y(v)+5)+'">'+(delta&&v>0?'+':'')+v+'</text>';
 }
 for(let i=0;i<=10;i++){
  svg+='<path d="M'+x(i)+' 18V194" stroke="#272d38" stroke-dasharray="3 5"/><text x="'+x(i)+'" y="220">'+i+'</text>';
 }
 if(pick<=last)svg+='<rect x="'+x(pick-1)+'" y="18" width="59" height="176" fill="#68aeff" opacity=".12"/>';
 if(delta){
  rows.slice(0,last).forEach(([u,v],i)=>{
   const d=u-v;
   svg+='<rect x="'+(x(i)+10)+'" y="'+Math.min(y(0),y(d))+'" width="39" height="'+Math.max(2,Math.abs(y(d)-y(0)))+'" rx="4" fill="'+(d>0?a:d<0?b:'#8a93a3')+'"/>';
  });
 }else{
  for(const tm of [0,1]){
   const pts=values.slice(0,last+1).map((row,i)=>[x(i),y(row[tm])]);
   const color=tm?b:a;
   svg+='<polyline fill="none" stroke="'+color+'" stroke-width="3.5" stroke-linejoin="round" '+(tm?'stroke-dasharray="7 5"':'')+' points="'+pts.join(' ')+'"/>';
   for(const [i,[cx,cy]] of pts.entries()){
    const r=(i===pick?7:5)-(tm?2:0);
    svg+='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+color+'" stroke="#0a0c10"/>';
   }
  }
 }
 const row=rows[pick-1],diff=row[0]-row[1];
 const info=pick>last?'ยังไม่ถึงช่วงนี้':(pick===last&&played<600&&!match.ended?'ยังไม่ครบช่วง · ':'')+'แต้มในช่วง '+row.join(' – ')+' · สะสม '+sums[pick].join(' – ')+' · '+(diff===0?'ทำแต้มเท่ากัน':teams[diff>0?0:1]+' ทำได้มากกว่า '+Math.abs(diff)+' แต้ม');
 return '<section class="panel minute-panel" data-last="'+last+'">'+title('Game Momentum|โมเมนตัมเกม','เวลาแข่งขันที่ผ่านไป 0–10 นาที · ไม่รวมช่วงต่อเวลา')+
 '<div class="choices minute-switch">'+labels.map((label,i)=>'<button type="button" data-view="'+i+'" aria-pressed="'+(i===minuteView)+'">'+label+'</button>').join('')+'</div>'+
 '<div class="minute-teams"><span style="color:'+a+'">'+(delta?'▲ ':'● ')+teams[0]+'</span><span style="color:'+b+'">'+(delta?'▼ ':'┄ ')+teams[1]+'</span></div>'+
 '<p class="muted small">'+['จุดที่ 1 แสดงแต้มช่วง 0–1 นาที จุดที่ 2 แสดงช่วง 1–2 นาที และต่อไปจนครบเกม','แต่ละจุดแสดงคะแนนรวมถึงนาทีนั้น','แท่งเหนือเส้นศูนย์คือทีมแรกทำแต้มมากกว่า แท่งใต้เส้นคือทีมที่สองทำแต้มมากกว่า'][minuteView]+'</p>'+
 '<div class="minute-scroll">'+svg+'</svg></div>'+
 '<div class="minute-buttons" aria-label="เลือกช่วงนาที">'+rows.map((_,i)=>'<button type="button" data-minute="'+(i+1)+'" aria-pressed="'+(pick===i+1)+'">'+i+'–'+(i+1)+'</button>').join('')+'</div>'+
 '<div class="minute-info" aria-live="polite"><b>นาที '+(pick-1)+'–'+pick+'</b> '+info+'</div></section>';
}
function momentum(){
 const max=Math.max(1,...intervals.flatMap(x=>x.points));
 const k=interval<0?intervals.reduce((a,b)=>Math.abs(b.points[0]-b.points[1])>Math.abs(a.points[0]-a.points[1])?b:a).i:interval;
 const i=intervals[k];const both=teams.map((n,tm)=>{const best=Math.max(...intervals.map(j=>j.points[tm]));const low=Math.min(...intervals.map(j=>j.points[tm]));return '<tr><td>'+n+'</td><td>'+intervals.filter(j=>j.points[tm]===best).map(j=>j.label).join(', ')+' นาที · '+best+'</td><td>'+intervals.filter(j=>j.points[tm]===low).map(j=>j.label).join(', ')+' นาที · '+low+'</td></tr>';}).join('');
 return minuteChart()+'<div class="panel-grid"><section class="panel">'+title('2-Minute Splits|เปรียบเทียบทุก 2 นาที','แต้มที่ทำได้ในแต่ละช่วง 2 นาทีของเกม 10 นาที และช่วงต่อเวลาเมื่อมี')+
 '<div class="chart"><div class="momentum-bars" style="--segments:'+intervals.length+'" aria-label="กราฟแต้มแต่ละช่วง">'+intervals.map(j=>'<button class="chart-select" data-interval="'+j.i+'" aria-pressed="'+(k===j.i)+'" aria-label="นาที '+j.label+' '+teams[0]+' '+j.points[0]+' แต้ม '+teams[1]+' '+j.points[1]+' แต้ม"><span class="pair"><i class="bar-a" style="--value:'+100*j.points[0]/max+'%"></i><i class="bar-b" style="--value:'+100*j.points[1]/max+'%"></i></span><b>'+j.points.join(' : ')+'</b><span>'+j.label+' นาที</span></button>').join('')+'</div>'+legend()+'</div><table class="table birds"><thead><tr><th>ทีม</th><th>ช่วงแต้มสูงสุด</th><th>ช่วงแต้มต่ำสุด</th></tr></thead><tbody>'+both+'</tbody></table></section>'+
 '<aside class="panel"><p class="eyebrow">GAME WINDOW</p><h3>นาที '+i.label+'</h3><div class="result-kpi">'+i.points[0]+' : '+i.points[1]+' แต้ม</div><p class="muted">เป็นแต้มที่ทำในช่วงนี้ ไม่ใช่สกอร์สะสม</p><button type="button" class="chart-select zone-reset" data-window-score="'+k+'">ดูเหตุการณ์และสกอร์ช่วงนี้</button></aside></div>';
}
function scoreLine(full=false){
 const span=Math.max(600,...events.map(e=>e.at))+(events.some(e=>e.ot)?15:0), maxScore=Math.max(22,...total);const x=t=>48+t/span*522,y=n=>229-n/maxScore*197;
 const axes=[0,5,10,15,20].map(n=>'<path d="M48 '+y(n)+'H570" stroke="#232933" stroke-dasharray="3 5"/><text x="36" y="'+(y(n)+4)+'" text-anchor="end">'+n+'</text>').join('');
 const tick=[0,120,240,360,480,600].map(t=>'<text x="'+x(t)+'" y="253" text-anchor="middle">'+(t/60)+'</text>').join('');
 const defs='<defs>'+[0,1].map(i=>'<linearGradient id="sl-fill'+i+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+kitColor(i)+'" stop-opacity=".32"/><stop offset="1" stop-color="'+kitColor(i)+'" stop-opacity="0"/></linearGradient>').join('')+'<filter id="sl-glow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
 const lines=teams.map((_,i)=>{let tally=0;const path=byTeam(i).filter(e=>e.made).map(e=>{tally+=earned(e);return 'H'+x(e.at)+'V'+y(tally);}).join('');const c=kitColor(i),end=y(tally);
  return '<path d="M48 229'+path+'H570V229Z" fill="url(#sl-fill'+i+')" stroke="none"/><path d="M48 229'+path+'H570" fill="none" stroke="'+c+'" stroke-width="3" stroke-linejoin="round" filter="url(#sl-glow)"/><circle cx="570" cy="'+end+'" r="5" fill="'+c+'" stroke="#fff" stroke-width="2"/><text class="sl-end" x="578" y="'+(end+(i?12:-4))+'" fill="'+c+'">'+tally+'</text>';}).join('');
 const shaded=(full||interval<0)?'':'<rect x="'+x(interval*120)+'" width="'+(interval===5?x(span)-x(600):x(120)-x(0))+'" y="32" height="197" fill="#8fc2ff" opacity=".10"/>';
 return '<svg class="line-chart" viewBox="0 0 600 267" role="img" aria-label="กราฟสกอร์สะสม จบเกม '+total.join(' ต่อ ')+' แต้ม">'+defs+shaded+axes+tick+lines+'</svg>';
}
function score(){
 const tally=[0,0];
 const list=events.map(e=>{tally[e.team]+=earned(e);return {e,timeScore:tally.join(' : ')};}).filter(({e})=>(interval<0||slots(e)===interval)&&(filter!=='made'||e.made)).reverse();
 return '<div class="panel-grid"><section class="panel">'+title('Score|สกอร์','สกอร์สะสมตลอดเกม · แกนนอนคือนาทีที่ผ่านไป')+scoreLine()+legend()+'<div class="birds"><table class="table"><thead><tr><th>ทีม</th><th>FG ลง/ยิง</th><th>FG%</th><th>คะแนนรวม</th></tr></thead><tbody>'+teams.map((n,i)=>{const s=stats(byTeam(i));return '<tr><td>'+n+'</td><td>'+s.made+'/'+s.n+'</td><td>'+fmt(s.pct)+'</td><td>'+total[i]+'</td></tr>';}).join('')+'</tbody></table></div><p class="muted small">ลูกโทษรวมในสกอร์ ไม่รวมใน FG%</p></section>'+
 '<aside class="panel"><p class="eyebrow">PLAY-BY-PLAY / DEMO</p><h3>'+(interval<0?'เหตุการณ์ตลอดเกม':'เหตุการณ์นาที '+intervals[interval].label)+'</h3>'+filterButtons([['all','ทุกเหตุการณ์'],['made','เฉพาะทำแต้ม']])+(interval<0?'':'<button class="chart-select zone-reset" data-full-score>กลับไปดูทั้งเกม</button>')+'<div class="event-log" tabindex="0" aria-label="รายการเหตุการณ์เกม"><table class="table"><thead><tr><th>เวลาเหลือ</th><th>ทีม</th><th>จังหวะ</th><th>สกอร์</th></tr></thead><tbody>'+list.map(({e,timeScore})=>'<tr><td>'+eventTime(e)+'</td><td>'+codes[e.team]+'</td><td>'+(e.ft?(e.made?'ลูกโทษ +1':'ลูกโทษพลาด'):e.made?'+'+e.worth:'พลาด')+'</td><td>'+timeScore+'</td></tr>').join('')+'</tbody></table></div></aside></div>';
}
function compareTeams(){
 const scores=[0,0],leads=[0,0],runs=[0,0],best=[0,0];
 for(const e of events){
  if(!e.made)continue;
  const t=e.team;
  scores[t]+=earned(e);
  leads[t]=Math.max(leads[t],scores[t]-scores[1-t]);
  runs[1-t]=0;
  runs[t]+=earned(e);
  best[t]=Math.max(best[t],runs[t]);
 }
 const sides=teams.map((name,t)=>{
  const all=byTeam(t),fg=field(t);
  return {name,t,fg,groups:[fg,fg.filter(e=>e.worth===1),fg.filter(e=>e.worth===2),all.filter(e=>e.ft)]};
 });
 function row(label,values,details=[],unit=''){
  const valid=values.every(v=>v!==null),max=Math.max(...values);
  const cells=sides.map(({t})=>{
   const v=values[t],win=valid&&values[0]!==values[1]&&v===max;
   const width=v===null||!max?0:unit==='%'?v:100*v/max;
   return `<div class="duel-side ${win?'ahead':''}" style="--team:${kitColor(t)};--bar:${width}%">
    <strong>${win?'<span aria-label="ดีกว่า">▲</span> ':''}${v===null?'–':v+unit}</strong>
    ${details.length?'<small>'+details[t]+'</small>':''}<i aria-hidden="true"></i></div>`;
  });
  return `<div class="duel-row">${cells[0]}<div>${label}</div>${cells[1]}</div>`;
 }
 const group=h=>'<h3>'+h+'</h3>';
 const labels=['ยิงในสนาม','ยิง 1 แต้ม','ยิง 2 แต้ม','ลูกโทษ'];
 return '<section class="panel duel">'+title('Team Compare|เทียบทีม','▲ สีเข้มแสดงทีมที่ทำได้ดีกว่าในแต่ละรายการ · สีเท่ากันเมื่อเสมอ · – ยังไม่มีโอกาสยิง')+
 '<div class="duel-head">'+sides.map(({t,name})=>'<b>'+shirt(t)+name+'</b>').join('<span>VS</span>')+'</div>'+
 group('ภาพรวมเกม')+row('คะแนนรวม',scores)+row('นำมากที่สุด',leads)+row('แต้มติดกันสูงสุด',best)+
 row('ยิงลงในสนาม',sides.map(s=>stats(s.fg).made))+
 row('แต้มต่อครั้งที่ยิงในสนาม',sides.map(({fg})=>fg.length?+(pts(fg)/fg.length).toFixed(2):null))+
 group('ความแม่นยำ · ลง / ยิง')+labels.map((label,i)=>{
  const shots=sides.map(s=>s.groups[i]),hits=shots.map(list=>list.filter(e=>e.made).length);
  return row(label,shots.map((list,t)=>list.length?+(100*hits[t]/list.length).toFixed(1):null),shots.map((list,t)=>hits[t]+' / '+list.length),'%');
 }).join('')+
 group('ที่มาของคะแนน')+labels.slice(1).map((label,i)=>row(label,sides.map(s=>pts(s.groups[i+1])))).join('')+'</section>'+aiCoach({scores,leads,best});
}
// AI Coach: asks Claude (the viewer's own usage, via the artifact "sample" capability) for strengths, mistakes and advice for both teams
let aiSample, aiState={key:'',status:'idle',data:null,err:'',ctl:null};
if(!window.claude?.use)aiSample=null;
try{window.claude?.use?.('sample')?.then?.(s=>{aiSample=s||null;if(page==='compare')paint();},()=>{aiSample=null;if(page==='compare')paint();});}catch(_){aiSample=null;}
function aiSummary(extra){
 const pctOf=l=>{const s=stats(l);return s.n?s.made+'/'+s.n+' ('+fmt(s.pct)+')':'0/0';};
 return {
  mode:inDemo()?'demo':'live', shots:events.length,
  teams:teams.map((name,t)=>{
   const all=byTeam(t),fg=field(t);
   const per=(list,key,nameOf)=>{const m={};for(const e of list){const k=e[key]||'other';(m[k]=m[k]||[]).push(e);}return Object.entries(m).map(([k,l])=>nameOf(k)+': '+pctOf(l)+', '+pts(l)+' แต้ม');};
   const players={};for(const e of all){const k=playerLabel(t,e.player);(players[k]=players[k]||[]).push(e);}
   return {name, points:extra.scores[t], biggestLead:extra.leads[t], bestRun:extra.best[t],
    fieldGoals:pctOf(fg), onePt:pctOf(fg.filter(e=>e.worth===1)), twoPt:pctOf(fg.filter(e=>e.worth===2)), freeThrows:pctOf(all.filter(e=>e.ft)),
    byZone:per(fg,'zone',keyName), byPlay:per(fg,'play',playName),
    players:Object.entries(players).map(([p,l])=>p+': '+pts(l)+' แต้ม, ยิงในสนาม '+pctOf(l.filter(e=>!e.ft))),
    pointsEvery2Min:[0,1,2,3,4,5].map(i=>pts(all.filter(e=>slots(e)===i))).filter((v,i)=>i<4||v)};
  })};
}
function aiCoach(extra){
 const sum=aiSummary(extra), key=JSON.stringify(sum);
 if(aiState.key&&aiState.key!==key&&aiState.status!=='loading'&&aiState.status!=='idle')aiState.stale=true; else if(aiState.key===key)aiState.stale=false;
 const head=title('AI Coach|โค้ช AI · ข้อดี จุดที่ต้องแก้ และคำแนะนำของทั้งสองทีม','AI อ่านสถิติเกมนี้แล้วสรุปให้เป็นภาษาไทย ใช้เป็นแนวทางประกอบ ไม่ใช่คำตัดสินสุดท้าย');
 let body='';
 if(aiSample===null){
  body='<p class="ai-note">โค้ช AI ใช้ได้เมื่อเปิดหน้านี้บน claude.ai และอนุญาตให้หน้านี้ถาม Claude · ตอนนี้ยังใช้ไม่ได้ในหน้านี้</p>';
 }else if(aiState.status==='loading'){
  body='<div class="ai-loading"><span class="ai-dots"><i></i><i></i><i></i></span><b>กำลังวิเคราะห์เกม…</b><button type="button" class="ai-btn ghost" data-ai="stop">หยุด</button></div>';
 }else{
  const can=events.length>=3&&aiSample!==undefined;
  const btn='<button type="button" class="ai-btn" data-ai="run" '+(can?'':'disabled')+'><span aria-hidden="true">✦</span> '+(aiState.status==='done'?'วิเคราะห์ใหม่':'ให้ AI วิเคราะห์เกมนี้')+'</button>';
  const hint=events.length<3?'<small class="muted">จดอย่างน้อย 3 ช็อตก่อน AI จึงจะวิเคราะห์ได้</small>':aiSample===undefined?'<small class="muted">กำลังเชื่อมต่อ…</small>':'<small class="muted">ครั้งแรกจะมีหน้าต่างขออนุญาต · ใช้โควตา Claude ของคนที่กด</small>';
  body='<div class="ai-cta">'+btn+hint+'</div>';
  if(aiState.status==='error')body+='<p class="ai-note err">'+ehtml(aiState.err)+'</p>';
 }
 if(aiState.data&&aiState.status!=='loading'){
  const d=aiState.data;
  if(aiState.stale)body+='<p class="ai-note">ข้อมูลเกมเปลี่ยนแล้ว กด "วิเคราะห์ใหม่" เพื่ออัปเดตคำแนะนำ</p>';
  const list=(h,cls,items)=>Array.isArray(items)&&items.length?'<div class="ai-list '+cls+'"><h4>'+h+'</h4><ul>'+items.slice(0,4).map(x=>'<li>'+ehtml(x)+'</li>').join('')+'</ul></div>':'';
  body+=(d.summary?'<p class="ai-summary">'+ehtml(d.summary)+'</p>':'')+
   '<div class="ai-grid">'+[0,1].map(t=>{const x=(d.teams||[])[t]||{};return '<article class="ai-team" style="--team:'+kitColor(t)+'"><header>'+shirt(t)+'<b>'+ehtml(teams[t])+'</b></header>'+
    list('Strengths · ข้อดี','good',x.strengths)+list('Fix · จุดที่ต้องแก้','bad',x.weaknesses)+list('Advice · คำแนะนำ','tip',x.advice)+'</article>';}).join('')+'</div>'+
   (Array.isArray(d.keys)&&d.keys.length?'<div class="ai-keys"><h4>Key moments · จุดชี้ขาดของเกม</h4><ul>'+d.keys.slice(0,4).map(x=>'<li>'+ehtml(x)+'</li>').join('')+'</ul></div>':'');
 }
 return '<section class="panel ai-coach">'+head+body+'</section>';
}
async function aiAction(b){
 const act=b.dataset.ai;
 if(act==='stop'){aiState.ctl?.abort();return;}
 if(act!=='run'||!aiSample)return;
 const extra={scores:[0,0],leads:[0,0],best:[0,0]};
 {const runs=[0,0];for(const e of events){if(!e.made)continue;const t=e.team;extra.scores[t]+=earned(e);extra.leads[t]=Math.max(extra.leads[t],extra.scores[t]-extra.scores[1-t]);runs[1-t]=0;runs[t]+=earned(e);extra.best[t]=Math.max(extra.best[t],runs[t]);}}
 const sum=aiSummary(extra), key=JSON.stringify(sum), ctl=new AbortController();
 aiState={key,status:'loading',data:aiState.data,err:'',ctl,stale:false};paint();
 const prompt='คุณเป็นโค้ชบาสเกตบอล 3x3 มืออาชีพ วิเคราะห์สถิติเกมนี้ (กติกา 3x3: ในเส้นโค้ง 1 แต้ม นอกเส้นโค้ง 2 แต้ม ลูกโทษ 1 แต้ม) แล้วให้ข้อดี จุดที่ต้องแก้ และคำแนะนำที่ทำได้จริงกับแต่ละทีม อ้างอิงตัวเลขจากข้อมูล เช่น โซน รูปแบบการเข้าทำ ผู้เล่น และช่วงเวลา ห้ามแต่งข้อมูลที่ไม่มี ถ้าข้อมูลน้อยให้บอกตรง ๆ เขียนเป็นภาษาไทยสั้น กระชับ ประโยคละไม่เกิน 30 คำ\n\n'+
  'ตอบเป็น JSON เท่านั้น รูปแบบ {"summary":"สรุปเกม 1-2 ประโยค","teams":[{"strengths":["..."],"weaknesses":["..."],"advice":["..."]},{"strengths":[],"weaknesses":[],"advice":[]}],"keys":["จุดชี้ขาดของเกม"]} ลำดับ teams ตรงกับข้อมูล (ทีมแรก = '+teams[0]+', ทีมที่สอง = '+teams[1]+') แต่ละรายการ 2-3 ข้อ\n\nข้อมูลเกม:\n'+JSON.stringify(sum);
 try{
  const data=await aiSample.json(prompt,{signal:ctl.signal});
  if(aiState.ctl!==ctl)return;
  aiState={key,status:'done',data,err:'',ctl:null,stale:false};
 }catch(e){
  if(aiState.ctl!==ctl)return;
  const code=e?.code||e?.name;
  if(['not_granted','sampling_disabled','not_declared','capability_disabled'].includes(code)){aiSample=null;aiState={key:'',status:'idle',data:null,err:'',ctl:null};}
  else aiState={key,status:aiState.data?'done':'error',data:aiState.data,ctl:null,err:code==='AbortError'||code==='aborted'?'หยุดการวิเคราะห์แล้ว':code==='rate_limited'?'ใช้งาน AI ถี่เกินไป รอสักครู่แล้วลองใหม่':'AI ตอบไม่สำเร็จ ลองกดใหม่อีกครั้ง'};
  if(aiState.data&&aiState.err)aiState.status='error';
 }
 if(page==='compare')paint();
}
// Scoreboard page: big scores, clock and team fouls (stored on the match as an optional field)
const FOUL_LIMIT=7;
const isMax=()=>!!document.body.classList?.contains?.('board-max');
const fouls=()=>inDemo()?[null,null]:(Array.isArray(match.fouls)?match.fouls:[0,0]);
let foulFlash=-1;
function board(){
 const f=fouls(),demo=inDemo(),d=Match.decision(match),running=!demo&&match.since!==null;
 const side=t=>'<div class="bd-team" style="--kit:'+kitColor(t)+'"><h2>'+teams[t]+'</h2><strong class="bd-score">'+total[t]+'</strong>'+
  '<div class="bd-foul'+(f[t]>=FOUL_LIMIT?' bonus':'')+(foulFlash===t?' hit':'')+'"><span class="bd-foul-label">TEAM FOULS · ฟาวล์ทีม</span>'+
  '<button type="button" data-foul="'+t+'" data-d="-1" aria-label="ลดฟาวล์ '+teams[t]+'"'+(demo||!f[t]?' disabled':'')+'>−</button>'+
  '<b>'+(f[t]===null?'–':f[t])+'</b>'+
  '<button type="button" data-foul="'+t+'" data-d="1" aria-label="เพิ่มฟาวล์ '+teams[t]+'"'+(demo?' disabled':'')+'>+</button>'+
  '<em>'+(f[t]>=FOUL_LIMIT?'ครบ '+FOUL_LIMIT+' ฟาวล์ · ลูกโทษ':'อีก '+(f[t]===null?'–':FOUL_LIMIT-f[t])+' ครั้งถึง '+FOUL_LIMIT)+'</em></div></div>';
 foulFlash=-1;
 return '<section class="board" aria-label="สกอร์บอร์ด">'+
  '<div class="bd-bar"><span>SHARKCOURT · SCOREBOARD</span><button type="button" class="bd-full" data-board="full">'+(isMax()?'ออกจากเต็มจอ':'เต็มจอ')+'</button></div>'+
  '<div class="bd-grid">'+side(0)+
  '<div class="bd-mid"><small id="board-state">'+(demo?'FINAL · DEMO':statusText[d])+'</small><b id="board-clock">'+clockText()+'</b>'+
  (demo?'':'<button type="button" class="bd-clock-btn" data-live="'+(running?'pause':'start')+'"'+(!running&&['final','tie'].includes(d)?' disabled':'')+'>'+(running?'หยุดเวลา':'เริ่มเวลา')+'</button>')+
  '<span class="bd-vs">VS</span></div>'+side(1)+'</div></section>';
}
function boardFull(on){
 const want=on===undefined?!isMax():on;
 document.body.classList?.toggle?.('board-max',want);
 try{
  if(want&&!document.fullscreenElement)panel.requestFullscreen?.().catch(()=>{});
  if(!want&&document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
 }catch{}
 if(page==='board')paint();
}
document.addEventListener?.('fullscreenchange',()=>{if(!document.fullscreenElement&&isMax())boardFull(false);});
document.addEventListener?.('keydown',ev=>{if(ev.key==='Escape'&&isMax())boardFull(false);});
// ===== Match history, tournament totals and file backup =====
const ARCHIVE_KEY='shark-court-3x3-archive-v1';
let archive=[],histMsg='',histArm=null;
function cleanEntry(x){
 if(!x||typeof x!=='object'||!x.match)return null;
 const m=Match.from(JSON.stringify(x.match));
 if(!m.events.length)return null;
 const gid=typeof x.gid==='string'&&x.gid?x.gid.slice(0,40):(typeof m.gid==='string'&&m.gid?m.gid:null);
 if(!gid)return null;m.gid=gid;m.since=null;
 return {gid,savedAt:Number.isFinite(+x.savedAt)?+x.savedAt:Date.now(),match:m};
}
function loadArchive(){
 try{const raw=JSON.parse(localStorage.getItem(ARCHIVE_KEY)||'[]');archive=Array.isArray(raw)?raw.map(cleanEntry).filter(Boolean):[];}
 catch{archive=[];}
}
function storeArchive(){try{localStorage.setItem(ARCHIVE_KEY,JSON.stringify(archive));return true;}catch{return false;}}
loadArchive();
const newGid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function snapshot(m){const c=JSON.parse(JSON.stringify(m));if(c.since!==null){c.ms=Match.elapsed(c);c.since=null;}return c;}
const isArchived=()=>!!match.gid&&archive.some(a=>a.gid===match.gid);
function archiveCurrent(){
 if(!match.events.length)return false;
 if(!match.gid)match.gid=newGid();
 const entry={gid:match.gid,savedAt:Date.now(),match:snapshot(match)},i=archive.findIndex(a=>a.gid===match.gid);
 if(i<0)archive.unshift(entry);else archive[i]=entry;
 return storeArchive();
}
function gameInfo(m){
 const names=[0,1].map(t=>m.teams[t].trim()||('ทีม '+'AB'[t]));
 const pts=[0,1].map(t=>Match.points(m,t));
 const fg=[0,1].map(t=>SharkData.stats(m.events.filter(e=>e.team===t&&!e.ft)));
 const d=Match.decision(m),done=d==='final';
 return {names,pts,fg,d,done,win:done&&pts[0]!==pts[1]?(pts[0]>pts[1]?0:1):null};
}
const histDate=ms=>{try{return new Date(ms).toLocaleString('th-TH',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'});}catch{return '';}};
function tourney(list){
 const teamsMap=new Map(),people=new Map();let pts=0,made=0,n=0;
 for(const {match:m} of list){
  const g=gameInfo(m);
  for(const t of [0,1]){
   const key=g.names[t].toLowerCase();
   const r=teamsMap.get(key)||{name:g.names[t],color:m.colors[t],gp:0,w:0,l:0,pf:0,pa:0,made:0,n:0};
   r.gp++;r.pf+=g.pts[t];r.pa+=g.pts[1-t];r.made+=g.fg[t].made;r.n+=g.fg[t].n;r.color=m.colors[t];
   if(g.win===t)r.w++;else if(g.win===1-t)r.l++;
   teamsMap.set(key,r);pts+=g.pts[t];made+=g.fg[t].made;n+=g.fg[t].n;
  }
  for(const e of m.events){
   if(e.player==null)continue;
   const num=m.numbers?.[e.team]?.[e.player],label=num?'#'+num:'AB'[e.team]+(e.player+1),tname=g.names[e.team];
   const key=tname.toLowerCase()+'|'+label;
   const p=people.get(key)||{label,team:tname,color:m.colors[e.team],pts:0,made:0,n:0,games:new Set()};
   if(e.made)p.pts+=e.worth;if(!e.ft){p.n++;if(e.made)p.made++;}p.games.add(m.gid);people.set(key,p);
  }
 }
 const standings=[...teamsMap.values()].sort((a,b)=>b.w-a.w||(b.pf-b.pa)-(a.pf-a.pa)||b.pf-a.pf);
 const leaders=[...people.values()].filter(p=>p.pts>0).sort((a,b)=>b.pts-a.pts||b.made-a.made).slice(0,8);
 return {standings,leaders,pts,pct:n?made/n:null};
}
function history(){
 const demo=inDemo(),games=archive.slice().sort((a,b)=>b.savedAt-a.savedAt),T=tourney(games);
 const cur=!demo&&match.events.length?gameInfo(match):null,curSaved=isArchived();
 const tile=(v,l,s)=>'<div class="h-tile"><b>'+v+'</b><span>'+l+'</span><small>'+s+'</small></div>';
 const tiles='<div class="h-tiles">'+tile(games.length,'Matches','แมตช์ในประวัติ')+tile(T.standings.length,'Teams','ทีมทั้งหมด')+tile(T.pts,'Points','แต้มรวมทุกเกม')+tile(fmt(T.pct),'FG%','ยิงในสนามรวม')+'</div>';
 const dis=demo?' disabled':'';
 const actions='<div class="h-actions">'+
  '<button class="btn primary" data-hist="save"'+(demo||!match.events.length?' disabled':'')+'>'+(curSaved?'อัปเดตเกมนี้ในประวัติ':'บันทึกเกมนี้ลงประวัติ')+'</button>'+
  '<button class="btn secondary" data-hist="new"'+dis+'>เริ่มเกมใหม่</button>'+
  '<span class="h-sep" aria-hidden="true"></span>'+
  '<button class="btn h-backup" data-hist="export">สำรองเป็นไฟล์</button>'+
  '<label class="btn secondary h-file">เปิดไฟล์สำรอง<input type="file" accept=".json,application/json" data-import></label></div>';
 const msg='<p class="h-msg small" role="status">'+ehtml(histMsg||(demo?'โหมดตัวอย่าง · ประวัติด้านล่างเป็นเกมจริงที่บันทึกไว้ในเครื่องนี้':curSaved?'เกมที่เปิดอยู่บันทึกในประวัติแล้ว และจะอัปเดตให้เองทุกครั้งที่จด':'ข้อมูลเก็บในเบราว์เซอร์นี้ · กด "สำรองเป็นไฟล์" เป็นระยะเพื่อกันข้อมูลหาย'))+'</p>';
 const dot=c=>'<i class="h-dot" style="--kit:'+ehtml(c)+'"></i>';
 const card=(e,isCur)=>{
  const m=e.match,g=gameInfo(m),open=match.gid===e.gid&&!demo;
  const side=t=>'<div class="gc-side'+(g.win===t?' win':g.win===1-t?' lose':'')+'">'+dot(m.colors[t])+'<span>'+ehtml(g.names[t])+'</span><b>'+g.pts[t]+'</b></div>';
  const status=g.done?(m.ot?'จบ · ต่อเวลา':'จบเกม'):'ยังไม่จบ';
  return '<article class="game-card'+(open?' open':'')+'"><header><span class="gc-chip'+(g.done?' done':'')+'">'+status+'</span><time>'+ehtml(histDate(e.savedAt))+'</time>'+(open?'<span class="gc-chip now">เปิดอยู่</span>':'')+'</header>'+
   side(0)+side(1)+'<p class="gc-meta">FG '+fmt(g.fg[0].pct)+' · '+fmt(g.fg[1].pct)+' · '+m.events.length+' รายการ</p>'+
   '<footer><button class="btn secondary" data-hist="open" data-gid="'+ehtml(e.gid)+'"'+(open?' disabled':'')+'>'+(open?'กำลังเปิดอยู่':'เปิดเกมนี้')+'</button>'+
   '<button class="btn h-del'+(histArm===e.gid?' armed':'')+'" data-hist="del" data-gid="'+ehtml(e.gid)+'">'+(histArm===e.gid?'แตะอีกครั้งเพื่อลบ':'ลบ')+'</button></footer></article>';
 };
 const unsaved=cur&&!curSaved?'<article class="game-card draft"><header><span class="gc-chip">ยังไม่บันทึก</span><time>เกมที่จดอยู่ตอนนี้</time></header>'+[0,1].map(t=>'<div class="gc-side">'+dot(match.colors[t])+'<span>'+ehtml(cur.names[t])+'</span><b>'+cur.pts[t]+'</b></div>').join('')+'<p class="gc-meta">'+match.events.length+' รายการ</p><footer><button class="btn primary" data-hist="save">บันทึกลงประวัติ</button></footer></article>':'';
 const empty='<div class="h-empty"><b>ยังไม่มีเกมในประวัติ</b><p>จดเกมแล้วกด "บันทึกเกมนี้ลงประวัติ" หรือเปิดไฟล์สำรองที่เคยบันทึกไว้</p></div>';
 const table=T.standings.length?'<table class="table h-standings"><thead><tr><th>#</th><th>ทีม</th><th>แข่ง</th><th>ชนะ</th><th>แพ้</th><th>ได้</th><th>เสีย</th><th>+/−</th><th>FG%</th></tr></thead><tbody>'+
  T.standings.map((r,i)=>{const df=r.pf-r.pa;return '<tr><td class="h-rank">'+(i+1)+'</td><td class="h-team">'+dot(r.color)+ehtml(r.name)+'</td><td>'+r.gp+'</td><td><b>'+r.w+'</b></td><td>'+r.l+'</td><td>'+r.pf+'</td><td>'+r.pa+'</td><td class="'+(df>0?'up':df<0?'down':'')+'">'+(df>0?'+':'')+df+'</td><td>'+fmt(r.n?r.made/r.n:null)+'</td></tr>';}).join('')+'</tbody></table>':'<p class="muted small">ตารางคะแนนจะขึ้นเมื่อมีเกมในประวัติ</p>';
 const top=T.leaders[0]?.pts||1;
 const leaders=T.leaders.length?'<ol class="h-leaders">'+T.leaders.map((p,i)=>'<li><span class="h-rank">'+(i+1)+'</span><div><b>'+ehtml(p.label)+'</b><small>'+dot(p.color)+ehtml(p.team)+' · '+p.games.size+' เกม · FG '+fmt(p.n?p.made/p.n:null)+'</small><i class="h-bar" style="--w:'+(100*p.pts/top)+'%;--kit:'+ehtml(p.color)+'"></i></div><strong>'+p.pts+'</strong></li>').join('')+'</ol>':'<p class="muted small">ระบุคนยิงตอนจด แล้วรายชื่อผู้ทำแต้มสูงสุดจะขึ้นที่นี่</p>';
 return '<section class="panel h-hero">'+title('Match History|ประวัติแมตช์และสถิติทั้งรายการ','เก็บทุกเกมไว้ดูย้อนหลัง รวมสถิติทั้งทัวร์นาเมนต์ และสำรองข้อมูลเป็นไฟล์')+tiles+actions+msg+'</section>'+
  '<div class="panel-grid h-split"><section class="panel">'+title('Standings|ตารางคะแนน','เรียงตามชนะ แล้วตามแต้มได้เสีย · นับชนะ/แพ้เฉพาะเกมที่จบแล้ว')+table+'</section>'+
  '<section class="panel">'+title('Top Scorers|ผู้ทำแต้มสูงสุด','รวมทุกเกม · แยกตามทีมและเบอร์เสื้อ')+leaders+'</section></div>'+
  '<section class="panel">'+title('Games|เกมทั้งหมด','ล่าสุดอยู่ก่อน · กด "เปิดเกมนี้" เพื่อดูสถิติทุกหน้าหรือจดต่อ')+(games.length||unsaved?'<div class="h-games">'+unsaved+games.map(e=>card(e)).join('')+'</div>':empty)+'</section>';
}
function exportBackup(){
 if(!inDemo()&&isArchived())archiveCurrent();
 const body={app:'sharkcourt-3x3',version:2,exportedAt:new Date().toISOString(),current:snapshot(match),archive,league,myteam:mine3?.backup()};
 const d=new Date(),p=x=>String(x).padStart(2,'0');
 const name='SharkCourt-backup-'+d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'_'+p(d.getHours())+p(d.getMinutes())+'.json';
 const blob=new Blob([JSON.stringify(body,null,1)],{type:'application/json'});
 if(typeof window.sharkSave==='function')window.sharkSave(name,blob,'สำรองไฟล์แล้ว');
 histMsg='สร้างไฟล์สำรอง '+archive.length+' เกม'+(match.events.length&&!isArchived()?' พร้อมเกมที่จดอยู่':'');paint();
}
function importBackup(file){
 if(!file)return;
 const fr=new FileReader();
 fr.onload=()=>{
  let data;try{data=JSON.parse(fr.result);}catch{histMsg='เปิดไฟล์ไม่ได้ ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Sharkcourt';paint();return;}
  if(data?.app==='sharkcourt-5x5'){histMsg='ไฟล์นี้เป็นไฟล์สำรองของโหมด 5×5 · เปิดได้ที่ 5×5 › Tournament › History';paint();return;}
  const list=(Array.isArray(data?.archive)?data.archive:[]).map(cleanEntry).filter(Boolean);
  if(data?.current?.events?.length){const c=cleanEntry({gid:data.current.gid||newGid(),savedAt:Date.parse(data.exportedAt)||Date.now(),match:data.current});if(c&&!list.some(x=>x.gid===c.gid))list.push(c);}
  if(data?.app!=='sharkcourt-3x3'&&!list.length&&!data?.league){histMsg='เปิดไฟล์ไม่ได้ ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Sharkcourt';paint();return;}
  let teamsAdded=0;
  if(data?.league){const inc=cleanLeague(data.league),map={};
   for(const g of inc.groups){let have=league.groups.find(x=>x.name.toLowerCase()===g.name.toLowerCase());if(!have){have={id:lid(),name:g.name};league.groups.push(have);}map[g.id]=have.id;}
   for(const t of inc.teams){if(findTeam(t.name))continue;league.teams.push({...t,id:lid(),group:map[t.group]||''});teamsAdded++;}storeLeague();}
  mine3?.restore(data?.myteam,findTeam);
  let added=0,updated=0;
  for(const e of list){const i=archive.findIndex(a=>a.gid===e.gid);if(i<0){archive.push(e);added++;}else if(e.savedAt>archive[i].savedAt){archive[i]=e;updated++;}}
  storeArchive();histMsg='นำเข้าแล้ว · เพิ่ม '+added+' เกม'+(updated?' · อัปเดต '+updated+' เกม':'')+(list.length-added-updated?' · ข้าม '+(list.length-added-updated)+' เกมที่มีอยู่แล้ว':'')+(teamsAdded?' · เพิ่มทีม '+teamsAdded+' ทีม':'');paint();
 };
 fr.onerror=()=>{histMsg='อ่านไฟล์ไม่ได้';paint();};
 fr.readAsText(file);
}
function histAction(b){
 const kind=b.dataset.hist,gid=b.dataset.gid;
 if(kind==='export'){exportBackup();return;}
 if(inDemo()&&kind!=='del')return;
 if(kind==='save'){histMsg=archiveCurrent()?'บันทึกเกม '+rawTeam(0)+' '+total[0]+' : '+total[1]+' '+rawTeam(1)+' ลงประวัติแล้ว':'บันทึกไม่ได้ พื้นที่ในเบราว์เซอร์อาจเต็ม';save();paint();return;}
 if(kind==='new'){liveAction({dataset:{live:'reset'}});return;}
 if(kind==='del'){
  if(histArm!==gid){histArm=gid;paint();window.clearTimeout?.(histAction.t);histAction.t=window.setTimeout?.(()=>{histArm=null;if(page==='history')paint();},3500);return;}
  histArm=null;archive=archive.filter(a=>a.gid!==gid);storeArchive();histMsg='ลบเกมออกจากประวัติแล้ว';paint();return;
 }
 if(kind==='open'){
  const e=archive.find(a=>a.gid===gid);if(!e)return;
  if(match.events.length)archiveCurrent();
  match=Match.from(JSON.stringify(e.match));match.since=null;
  for(const side of [0,1])mine3?.syncBox(side);
  selectedPlayer.fill(null);pos=null;playType='';minutePick=0;team=0;zone='all';range='all';filter='all';interval=-1;
  histMsg='เปิดเกม '+rawTeam(0)+' พบ '+rawTeam(1)+' แล้ว · ดูสถิติได้ทุกหน้า หรือจดต่อในหน้า Live Stats';
  toast='';save();renderAll();
 }
}
panel.addEventListener('change',ev=>{if(ev.target.matches?.('[data-import]')){importBackup(ev.target.files?.[0]);ev.target.value='';}});
// ===== Teams and groups registry (tournament section) =====
const TOUR=['teams','history'];
const TEAMS_KEY='shark-court-3x3-teams-v1';
let league={groups:[],teams:[]},leagueArm=null,leagueMsg='',lastGame='record';
const lid=()=>Math.random().toString(36).slice(2,9);
const hexOK=c=>/^#[0-9a-f]{6}$/i.test(c);
const PALETTE=['#278bff','#ff792e','#16a34a','#e5484d','#a855f7','#eab308','#06b6d4','#ec4899'];
function cleanLeague(x){
 const groups=(Array.isArray(x?.groups)?x.groups:[]).filter(g=>g&&typeof g.name==='string').map(g=>({id:typeof g.id==='string'&&g.id?g.id.slice(0,20):lid(),name:g.name.slice(0,30)}));
 const ids=new Set(groups.map(g=>g.id));
 const teams=(Array.isArray(x?.teams)?x.teams:[]).filter(t=>t&&typeof t.name==='string'&&t.name.trim()).map(t=>({id:typeof t.id==='string'&&t.id?t.id.slice(0,20):lid(),name:t.name.slice(0,40),group:ids.has(t.group)?t.group:'',color:hexOK(t.color)?t.color:PALETTE[0]}));
 return {groups,teams};
}
function loadLeague(){try{league=cleanLeague(JSON.parse(localStorage.getItem(TEAMS_KEY)||'{}'));}catch{league={groups:[],teams:[]};}}
function storeLeague(){try{localStorage.setItem(TEAMS_KEY,JSON.stringify(league));return true;}catch{return false;}}
loadLeague();
const mine3=window.SharkMyTeam?.create({key:'shark-court-3x3-myteam-v1',slots:4,mode:'3x3',panel,hasNames:false,defaultColor:['#278bff','#ff792e'],
 box:t=>({name:match.teams[t],color:match.colors[t],players:match.numbers[t].map((n,i)=>({n,name:''}))}),
 stats:t=>match.numbers[t].map((_,i)=>{
  const r=playerNumbers(match.events.filter(e=>e.team===t&&e.player===i));
  const shots=x=>x.made+'/'+x.n;
  return [['PTS',r.points],['1P',shots(r.one)],['2P',shots(r.two)],['FT',shots(r.ft)],['FG',shots(r.fg)+' · '+fmt(r.fg.pct)]];
 }),repaint:()=>paint()});
const live3=window.SharkLive2D?.create({mode:'3x3',panel,data:()=>mine3?.data()});
const findTeam=name=>{const k=String(name).trim().toLowerCase();return k?league.teams.find(t=>t.name.trim().toLowerCase()===k):null;};
function nextGroupName(){for(let i=0;i<26;i++){const n='Group '+String.fromCharCode(65+i);if(!league.groups.some(g=>g.name===n))return n;}return 'Group '+(league.groups.length+1);}
function teamsPage(){
 const rec=new Map(tourney(archive).standings.map(r=>[r.name.toLowerCase(),r]));
 const unassigned=league.teams.filter(t=>!t.group);
 const tile=(v,l,s)=>'<div class="h-tile"><b>'+v+'</b><span>'+l+'</span><small>'+s+'</small></div>';
 const played=league.teams.filter(t=>rec.has(t.name.trim().toLowerCase())).length;
 const head='<section class="panel h-hero">'+title('Teams &amp; Groups|ทีมและกลุ่มการแข่งขัน','สร้างกลุ่มแล้วเพิ่มทีมเข้าแต่ละกลุ่ม · ผลแข่งดึงจากประวัติแมตช์ให้เองเมื่อชื่อทีมตรงกัน')+
  '<div class="h-tiles">'+tile(league.groups.length,'Groups','กลุ่มทั้งหมด')+tile(league.teams.length,'Teams','ทีมที่ลงทะเบียน')+tile(unassigned.length,'Unassigned','ยังไม่จัดกลุ่ม')+tile(played,'With results','ทีมที่มีผลแข่งแล้ว')+'</div>'+
  '<div class="h-actions"><button class="btn primary" data-league="addgroup">+ เพิ่มกลุ่ม</button><button class="btn secondary" data-league="addteam" data-gid="">+ เพิ่มทีม (ยังไม่จัดกลุ่ม)</button></div>'+
  '<p class="h-msg small" role="status">'+ehtml(leagueMsg||'ชื่อทีมที่เพิ่มไว้จะขึ้นให้เลือกตอนพิมพ์ชื่อทีมในหน้า Live Stats และใช้สีเสื้อของทีมให้อัตโนมัติ')+'</p></section>';
 const groupOpts=sel=>'<option value=""'+(sel?'':' selected')+'>ยังไม่จัดกลุ่ม</option>'+league.groups.map(g=>'<option value="'+g.id+'"'+(g.id===sel?' selected':'')+'>'+ehtml(g.name)+'</option>').join('');
 const row=t=>{
  const r=rec.get(t.name.trim().toLowerCase()),df=r?r.pf-r.pa:0;
  return '<li class="lg-team"><label class="lg-color" style="--kit:'+t.color+'" title="สีเสื้อ"><input type="color" value="'+t.color+'" data-tcolor="'+t.id+'" aria-label="สีเสื้อ '+ehtml(t.name)+'"></label>'+
   '<input class="lg-name" maxlength="40" value="'+ehtml(t.name)+'" data-tname="'+t.id+'" aria-label="ชื่อทีม">'+
   '<span class="lg-rec">'+(r?'<b>'+r.w+'–'+r.l+'</b><small class="'+(df>0?'up':df<0?'down':'')+'">'+(df>0?'+':'')+df+'</small>':'<small>ยังไม่มีผล</small>')+'</span>'+
   '<select data-tgroup="'+t.id+'" aria-label="ย้ายกลุ่ม">'+groupOpts(t.group)+'</select>'+
   '<button class="lg-del'+(leagueArm===t.id?' armed':'')+'" data-league="delteam" data-id="'+t.id+'" aria-label="ลบทีม">'+(leagueArm===t.id?'ยืนยันลบ':'✕')+'</button></li>';
 };
 const sortT=list=>list.slice().sort((a,b)=>{const ra=rec.get(a.name.trim().toLowerCase()),rb=rec.get(b.name.trim().toLowerCase());return (rb?.w||0)-(ra?.w||0)||((rb?rb.pf-rb.pa:0)-(ra?ra.pf-ra.pa:0));});
 const adder=gid=>'<div class="lg-add"><input maxlength="40" placeholder="ชื่อทีมใหม่" data-newteam="'+gid+'" aria-label="ชื่อทีมใหม่"><button class="btn secondary" data-league="addteam" data-gid="'+gid+'">เพิ่มทีม</button></div>';
 const card=(g,i)=>{
  const list=league.teams.filter(t=>t.group===g.id);
  return '<article class="lg-group" style="--accent:'+PALETTE[i%PALETTE.length]+'"><header><span class="lg-badge">'+ehtml((g.name.replace(/^group\s*/i,'')||'?').slice(0,2).toUpperCase())+'</span><input class="lg-gname" maxlength="30" value="'+ehtml(g.name)+'" data-gname="'+g.id+'" aria-label="ชื่อกลุ่ม"><small>'+list.length+' ทีม</small>'+
   '<button class="lg-del'+(leagueArm===g.id?' armed':'')+'" data-league="delgroup" data-id="'+g.id+'" aria-label="ลบกลุ่ม">'+(leagueArm===g.id?'ยืนยันลบกลุ่ม':'✕')+'</button></header>'+
   (list.length?'<ol class="lg-list">'+sortT(list).map(row).join('')+'</ol>':'<p class="lg-empty">ยังไม่มีทีมในกลุ่มนี้</p>')+adder(g.id)+'</article>';
 };
 const loose=(unassigned.length||!league.groups.length)?'<article class="lg-group loose"><header><span class="lg-badge">–</span><h3>ยังไม่จัดกลุ่ม</h3><small>'+unassigned.length+' ทีม</small></header>'+(unassigned.length?'<ol class="lg-list">'+unassigned.map(row).join('')+'</ol>':'<p class="lg-empty">เพิ่มทีมไว้ก่อนแล้วค่อยจัดกลุ่มทีหลังได้</p>')+adder('')+'</article>':'';
 const empty=!league.groups.length&&!league.teams.length?'<div class="h-empty lg-start"><b>ยังไม่มีกลุ่มและทีม</b><p>เริ่มจากกด "+ เพิ่มกลุ่ม" ระบบจะตั้งชื่อ Group A, Group B ให้ แก้ชื่อได้ภายหลัง</p><button class="btn primary" data-league="addgroup">+ เพิ่มกลุ่มแรก</button></div>':'';
 return head+'<section class="panel">'+title('Groups|กลุ่มการแข่งขัน','แตะชื่อกลุ่มหรือชื่อทีมเพื่อแก้ไข · เลือกกลุ่มในช่องท้ายแถวเพื่อย้ายทีม')+(empty||'<div class="lg-grid">'+league.groups.map(card).join('')+loose+'</div>')+'</section>';
}
function addTeam(gid){
 const box=panel.querySelector('[data-newteam="'+gid+'"]'),name=(box?.value||'').trim();
 if(!name){leagueMsg='พิมพ์ชื่อทีมก่อนกดเพิ่มทีม';paint();panel.querySelector('[data-newteam="'+gid+'"]')?.focus();return;}
 if(findTeam(name)){leagueMsg='มีทีมชื่อ "'+name+'" อยู่แล้ว';paint();return;}
 league.teams.push({id:lid(),name,group:gid,color:PALETTE[league.teams.length%PALETTE.length]});storeLeague();
 leagueMsg='เพิ่มทีม '+name+' แล้ว';paint();panel.querySelector('[data-newteam="'+gid+'"]')?.focus({preventScroll:true});
}
function leagueAction(b){
 const k=b.dataset.league,id=b.dataset.id;
 if(k==='addgroup'){const g={id:lid(),name:nextGroupName()};league.groups.push(g);storeLeague();leagueMsg='เพิ่ม '+g.name+' แล้ว';paint();panel.querySelector('[data-gname="'+g.id+'"]')?.focus({preventScroll:true});return;}
 if(k==='addteam'){
  if(!panel.querySelector('[data-newteam="'+b.dataset.gid+'"]')){league.teams.push({id:lid(),name:'ทีมใหม่ '+(league.teams.length+1),group:'',color:PALETTE[league.teams.length%PALETTE.length]});storeLeague();leagueMsg='เพิ่มทีมแล้ว แตะชื่อเพื่อแก้ไข';paint();return;}
  addTeam(b.dataset.gid);return;
 }
 if(k==='delteam'||k==='delgroup'){
  if(leagueArm!==id){leagueArm=id;paint();window.clearTimeout?.(leagueAction.t);leagueAction.t=window.setTimeout?.(()=>{leagueArm=null;if(page==='teams')paint();},3500);return;}
  leagueArm=null;
  if(k==='delteam'){const t=league.teams.find(x=>x.id===id);league.teams=league.teams.filter(x=>x.id!==id);leagueMsg='ลบทีม '+(t?.name||'')+' แล้ว · ผลแข่งในประวัติยังอยู่';}
  else{const g=league.groups.find(x=>x.id===id);league.groups=league.groups.filter(x=>x.id!==id);league.teams.forEach(t=>{if(t.group===id)t.group='';});leagueMsg='ลบ '+(g?.name||'กลุ่ม')+' แล้ว · ทีมในกลุ่มย้ายไปยังไม่จัดกลุ่ม';}
  storeLeague();paint();
 }
}
panel.addEventListener('change',ev=>{
 const t=ev.target;
 if(t.matches?.('[data-gname]')){const g=league.groups.find(x=>x.id===t.dataset.gname);if(g){g.name=t.value.trim()||g.name;storeLeague();paint();}return;}
 if(t.matches?.('[data-tname]')){const v=t.value.trim(),m=league.teams.find(x=>x.id===t.dataset.tname);if(!m)return;const dup=findTeam(v);
  if(v&&(!dup||dup===m)){m.name=v;leagueMsg='';}else leagueMsg=v?'มีทีมชื่อ "'+v+'" อยู่แล้ว':'ชื่อทีมว่างไม่ได้';storeLeague();paint();return;}
 if(t.matches?.('[data-tgroup]')){const m=league.teams.find(x=>x.id===t.dataset.tgroup);if(m){m.group=t.value;storeLeague();leagueMsg='ย้าย '+m.name+' แล้ว';paint();}return;}
 if(t.matches?.('[data-tcolor]')){storeLeague();return;}
 if(t.matches?.('[data-name]')&&!inDemo()){const reg=findTeam(t.value);if(reg){const i=+t.dataset.name;match.teams[i]=reg.name;match.colors[i]=reg.color;save();mine3?.syncBox(i,'team');mine3?.syncBox(i,'color');renderAll();}}
});
panel.addEventListener('input',ev=>{const t=ev.target;if(t.matches?.('[data-tcolor]')){const m=league.teams.find(x=>x.id===t.dataset.tcolor);if(m&&hexOK(t.value)){m.color=t.value;t.parentElement.style.setProperty('--kit',t.value);}}});
panel.addEventListener('keydown',ev=>{const t=ev.target;if(ev.key==='Enter'&&t.matches?.('[data-newteam]')){ev.preventDefault();addTeam(t.dataset.newteam);}else if(ev.key==='Enter'&&t.matches?.('[data-gname],[data-tname]'))t.blur();});
const teamOptions=()=>league.teams.length?'<datalist id="team-list">'+league.teams.map(t=>'<option value="'+ehtml(t.name)+'"></option>').join('')+'</datalist>':'';
function paint(){
 if(!page)return;
 if(page!=='board'&&isMax())boardFull(false);
 document.body.classList?.toggle?.('on-board',page==='board');
 panel.innerHTML=page==='data'?(mine3?mine3.html():''):page==='live'?(live3?live3.html():''):page==='teams'?teamsPage():page==='history'?history():page==='board'?board():page==='compare'?compareTeams():page==='player'?players():page==='record'?recordPage():page==='shooting'?shooting():page==='heatmap'?shooting(true):page==='offense'?offense():page==='momentum'?momentum():score();
}
const statsNav=q('#stats-nav'),tabMenu=q('#tab-menu'),tabInk=q('#tab-ink');
function tabEdges(){
 const max=tabMenu.scrollWidth-tabMenu.clientWidth;
 statsNav.dataset.start=tabMenu.scrollLeft>4?'no':'yes';
 statsNav.dataset.end=tabMenu.scrollLeft<max-4?'no':'yes';
}
function moveInk(smooth){
 const a=tabMenu.querySelector('[aria-current]');
 if(!a){tabInk.style.opacity=0;return;}
 tabInk.style.opacity=1;tabInk.style.width=a.offsetWidth+'px';tabInk.style.transform='translateX('+a.offsetLeft+'px)';
 const left=a.offsetLeft-(tabMenu.clientWidth-a.offsetWidth)/2;
 tabMenu.scrollTo?.({left,behavior:smooth?'smooth':'auto'});
}
tabMenu.addEventListener('scroll',tabEdges,{passive:true});
statsNav.querySelectorAll('.tab-arrow').forEach(b=>b.addEventListener('click',()=>tabMenu.scrollBy({left:(b.classList.contains('prev')?-1:1)*tabMenu.clientWidth*.7,behavior:'smooth'})));
tabMenu.addEventListener('wheel',ev=>{if(Math.abs(ev.deltaY)>Math.abs(ev.deltaX)&&tabMenu.scrollWidth>tabMenu.clientWidth){tabMenu.scrollLeft+=ev.deltaY;ev.preventDefault();}},{passive:false});
tabMenu.addEventListener('keydown',ev=>{
 if(!['ArrowLeft','ArrowRight'].includes(ev.key))return;
 const list=[...tabMenu.querySelectorAll('[data-tab]')],i=list.indexOf(document.activeElement);if(i<0)return;
 const n=list[(i+(ev.key==='ArrowRight'?1:-1)+list.length)%list.length];n.focus();n.scrollIntoView({block:'nearest',inline:'nearest'});ev.preventDefault();
});
window.addEventListener('resize',()=>{moveInk(false);tabEdges();});
document.fonts?.ready?.then?.(()=>{moveInk(false);tabEdges();});
document.fonts?.addEventListener?.('loadingdone',()=>{moveInk(false);tabEdges();});
let prevPage=null;
function go(){
 // 5×5 routes (#5/<page>) belong to five.js: keep the 3×3 dashboard and lobby out of the way.
 if(/^#5\//.test(location.hash||'')){page='';prevPage=null;q('#welcome').hidden=true;q('#dashboard').hidden=true;miniShow();return;}
 const target=location.hash.slice(1), next=tabs.includes(target)?target:'';
 if(next!==page){minutePick=0;filter='all';range='all';zone='all';}
 page=next;
 const sec=TOUR.includes(page)?'tour':page==='data'||page==='live'?page:'game';if(page&&sec==='game')lastGame=page;
 document.body.dataset.section=sec;
 document.querySelectorAll('.sport-switch a').forEach((a,i)=>a.setAttribute('href',(i?'#5/':'#')+({tour:'teams',data:'data',live:'live'}[sec]||'record')));
 document.querySelectorAll('.section-switch [data-section]').forEach(a=>{if(a.dataset.section===sec)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');const d=a.dataset.section;a.setAttribute('href',d==='game'?'#'+lastGame:d==='tour'?'#teams':'#'+d);});
 const dh=q('.desk-head h1');if(dh?.firstChild)dh.firstChild.nodeValue={tour:'Tournament Center',data:'Data Center',live:'Live AI'}[sec]||'Match Center';
 const dp=q('.desk-head h1 + p');if(dp&&'textContent' in dp)dp.textContent=sec==='data'?'ข้อมูลผู้เล่นทีม A และทีม B · ทีมละ 4 คน · Heatmap จากกล้อง AI':sec==='live'?'แผนที่ 2D ติดตามผู้เล่นด้วย AI · ทีมละ 3 คนในสนาม':sec==='tour'?'จัดการทีม กลุ่ม และประวัติการแข่งขันทั้งรายการ':'จดเกมสดและดูสถิติทั้งสองทีม';
 q('#welcome').hidden=!!page;q('#dashboard').hidden=!page;
 document.querySelectorAll('[data-tab]').forEach(a=>a.dataset.tab===page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 if(page)(window.requestAnimationFrame||(f=>f()))(()=>{moveInk(true);tabEdges();});
 const turned=next!==prevPage;prevPage=next;
 miniShow();
 renderAll();if(turned){panel.querySelectorAll?.('.panel,.board').forEach((el,i)=>el.animate?.([{opacity:0,transform:'translateY(18px) scale(.985)'},{opacity:1,transform:'none'}],{duration:520,delay:i*90,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}));panel.classList.remove('swap');void panel.offsetWidth;panel.classList.add('swap');window.clearTimeout?.(go.t);go.t=window.setTimeout?.(()=>panel.classList.remove('swap'),800);}window.scrollTo({top:0,behavior:'instant'});
}
panel.addEventListener('click',ev=>{
 if(tapCourt(ev))return;
 const b=ev.target.closest('button');if(!b)return;if(b.dataset.live==='fold'&&ignoreDockClick&&ev.detail){ignoreDockClick=false;return;}
 if('play' in b.dataset){playType=b.dataset.play;for(const c of panel.querySelectorAll('[data-play]'))c.setAttribute('aria-pressed',String(c===b));for(const g of panel.querySelectorAll('[data-guide]'))g.classList.toggle('on',g.dataset.guide===playType);return;}
 if('board' in b.dataset){boardFull();return;}
 if('foul' in b.dataset){if(inDemo())return;const t=+b.dataset.foul,f=fouls().slice(),n=Math.max(0,f[t]+(+b.dataset.d));if(n===f[t])return;f[t]=n;match.fouls=f;if(n===FOUL_LIMIT&&+b.dataset.d>0)foulFlash=t;save();paint();panel.querySelector('[data-foul="'+t+'"][data-d="'+b.dataset.d+'"]:not([disabled])')?.focus({preventScroll:true});return;}
 if('ai' in b.dataset){aiAction(b);return;}
 if('league' in b.dataset){leagueAction(b);return;}
 if('hist' in b.dataset){histAction(b);return;}
 if('live' in b.dataset){liveAction(b);return;}
 if('windowScore' in b.dataset){interval=+b.dataset.windowScore;location.hash='score';return;}
 if('shooter' in b.dataset){
  selectedPlayer[team]=b.dataset.shooter==='none'?null:+b.dataset.shooter;
  for(const item of panel.querySelectorAll('[data-shooter]'))item.setAttribute('aria-pressed',String(item===b));
  return;
 }
 if('team' in b.dataset)team=+b.dataset.team;
 if('zone' in b.dataset)zone=b.dataset.zone===zone?'all':b.dataset.zone;
 if('filter' in b.dataset)filter=b.dataset.filter;
 if('range' in b.dataset){range=b.dataset.range;zone='all';}
 if('view' in b.dataset)minuteView=+b.dataset.view;
 if('minute' in b.dataset)minutePick=minutePick===+b.dataset.minute?0:+b.dataset.minute;
 if('interval' in b.dataset)interval=+b.dataset.interval;
 if('fullScore' in b.dataset)interval=-1;
 const selector=Object.keys(b.dataset)[0], value=b.dataset[selector];
 const attr=selector?.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
 paint();if(attr)panel.querySelector('[data-'+attr+'="'+value+'"]')?.focus({preventScroll:true});
});
let storageOK=true;
function getState(){try{return Match.from(localStorage.getItem(Match.KEY));}catch{storageOK=false;return Match.fresh();}}
let match=getState(), pos=null, playType='', toast='';
const ehtml=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rawTeam=(i)=>match.teams[i].trim()||('ทีม '+['A','B'][i]);
const keyName=k=>zones.find(([id])=>id===k)?.[1]||'—';
const playName=k=>plays.find(([id])=>id===k)?.[1]||'—';
const inDemo=()=>document.body.dataset.matchMode==='demo';
for(const t of [0,1])mine3?.syncBox(t);
const statusText={ready:'พร้อมเริ่ม',live:'กำลังแข่ง',paused:'พักเวลา',tie:'เสมอหลังครบ 10 นาที',overtime:'ต่อเวลา',pausedOT:'พักช่วงต่อเวลา',final:'จบเกม'};
function save(){
 if(typeof archive!=='undefined'&&isArchived())archiveCurrent();
 try{localStorage.setItem(Match.KEY,JSON.stringify(match));storageOK=true;}
 catch{storageOK=false;}
}
function liveMetrics(){
 const demo=inDemo();
 const counts=[0,0];
 events=demo?SharkData.events.map(e=>{
  e={...e,player:counts[e.team]++%4};
  if(e.ft||e.worth!==1)return e;
  const z=Match.point(e.x,e.y);return z?.worth===1?{...e,zone:z.zone}:e;
 }):match.events;
 teams=demo?SharkData.teams:[ehtml(rawTeam(0)),ehtml(rawTeam(1))];
 codes=demo?SharkData.codes:['A','B'];
 intervals=SharkData.intervals.map(({i,label})=>({i,label,points:[0,1].map(tm=>pts(events.filter(s=>s.team===tm&&slots(s)===i)))}));
 if(!demo&&match.ot)intervals.push({i:5,label:'OT',points:[0,1].map(tm=>Match.points(match,tm,true))});
 total=[0,1].map(i=>pts(byTeam(i)));
 if(interval>=intervals.length)interval=-1;
}
function clockText(){
 if(inDemo())return '00:00';
 const ms=Match.elapsed(match);
 return match.ot?'OT '+sec(Math.floor(ms/1000)):sec(Math.ceil((Match.REG-ms)/1000));
}
let lastTotal=null;
// Slim score + clock bar inside the sticky tab bar, shown once the big score strip scrolls away
const miniBar=q('#mini-score');
let frameSeen=true;
function renderMini(){
 if(!miniBar)return;
 const demo=inDemo(),d=Match.decision(match),running=!demo&&match.since!==null,locked=d==='final'||d==='tie';
 miniBar.innerHTML='<span class="ms-team a"><i></i><b>'+teams[0]+'</b><strong>'+total[0]+'</strong></span>'+
  '<span class="ms-clock"><b id="mini-clock">'+clockText()+'</b><small id="mini-state">'+(demo?'DEMO':statusText[d])+'</small></span>'+
  '<span class="ms-team b"><strong>'+total[1]+'</strong><b>'+teams[1]+'</b><i></i></span>'+
  '<button type="button" class="ms-btn" data-mini="'+(running?'pause':'start')+'" aria-label="'+(running?'หยุดเวลา':'เริ่มเวลา')+'"'+(demo||(!running&&locked)?' disabled':'')+'>'+(demo?'':running?'Ⅱ':'▶')+'</button>';
}
function miniShow(){
 if(!miniBar?.classList)return;
 const on=!frameSeen&&!!page&&page!=='board'&&!TOUR.includes(page)&&page!=='data'&&page!=='live';
 miniBar.classList.toggle('on',on);
 miniBar.parentElement?.classList?.toggle?.('mini-on',on);
 miniBar.inert=!on;
}
const scoreFrame=q('.score-frame');
if(window.IntersectionObserver&&scoreFrame&&miniBar){
 new IntersectionObserver(list=>{frameSeen=list[list.length-1].isIntersecting;miniShow();},{rootMargin:'-84px 0px 0px 0px'}).observe(scoreFrame);
}
miniBar?.addEventListener?.('click',ev=>{const b=ev.target.closest?.('[data-mini]');if(!b||b.disabled||inDemo())return;liveAction({dataset:{live:b.dataset.mini}});});
function head(){
 const demo=inDemo();
 document.body.style.setProperty?.('--team-a',kitColor(0));document.body.style.setProperty?.('--team-b',kitColor(1));
 q('#score-strip').innerHTML='<div><small>'+teams[0]+'</small><strong>'+total[0]+'</strong></div><div class="gameclock"><small id="match-state">'+(demo?'FINAL · DEMO':statusText[Match.decision(match)])+'</small><b id="match-clock">'+clockText()+'</b></div><div><small>'+teams[1]+'</small><strong>'+total[1]+'</strong></div>';
 const key=(demo?'d':'l')+total.join(':');
 if(lastTotal&&lastTotal[0]===key[0]&&lastTotal!==key){const old=lastTotal.slice(1).split(':');q('#score-strip').querySelectorAll('strong').forEach((el,t)=>{if(+old[t]!==total[t])el.classList.add('pop');});}
 lastTotal=key;
 renderMini();
 q('#mode-button').textContent=demo?'กลับไปจดสถิติสด':'ดูตัวอย่างแมตช์';
 q('#print-button').hidden=demo;
 q('.demo-note').innerHTML=demo?'<span>DEMO</span> แมตช์ตัวอย่าง ไม่ปนกับข้อมูลที่คุณจด':'<span>LOCAL</span> จดเกมด้วยตนเอง • เก็บข้อมูลในเบราว์เซอร์นี้';
}
const slots4=[0,1,2,3];
const selectedPlayer=[null,null];
function kitColor(t){return inDemo()?['#278bff','#ff792e'][t]:match.colors[t];}
function shirt(t){
 return '<svg class="kit" data-kit="'+t+'" viewBox="0 0 40 44" aria-hidden="true" style="color:'+kitColor(t)+'">'+
 '<path d="M11 1.5H16Q20 8.5 24 1.5H29Q29.5 9.5 35.5 13V41Q20 43.6 4.5 41V13Q10.5 9.5 11 1.5Z" fill="currentColor"/>'+
 '<path d="M4.5 16Q7.5 15.5 9 18.5V41.7Q6.6 41.5 4.5 41ZM35.5 16Q32.5 15.5 31 18.5V41.7Q33.4 41.5 35.5 41Z" fill="#000" fill-opacity=".28"/>'+
 '<path d="M20 9.5V42.6" stroke="#000" stroke-opacity=".12" stroke-width="9"/>'+
 '<path d="M13.5 13Q12.6 27 14 40" stroke="#fff" stroke-opacity=".22" stroke-width="2.6" stroke-linecap="round" fill="none"/>'+
 '<path d="M16 1.5Q20 8.5 24 1.5M11 1.5Q10.5 9.5 4.5 13M29 1.5Q29.5 9.5 35.5 13" stroke="#fff" stroke-width="2.1" fill="none" stroke-linecap="round"/>'+
 '<path d="M5 37.6Q20 40.4 35 37.6" stroke="#fff" stroke-opacity=".75" stroke-width="1.3" fill="none"/>'+
 '<path d="M15.5 26Q20.5 20.5 25 18.6Q22.8 22.6 24 26.2Q20.4 24.6 15.5 26Z" fill="#fff" fill-opacity=".85"/>'+
 '<path d="M11 1.5H16Q20 8.5 24 1.5H29Q29.5 9.5 35.5 13V41Q20 43.6 4.5 41V13Q10.5 9.5 11 1.5Z" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1" stroke-linejoin="round"/></svg>';
}
function playerLabel(t,p){
 if(p==null)return 'ไม่ระบุ';
 const number=inDemo()?String(p+1):match.numbers[t][p];
 return number?'#'+number:codes[t]+(p+1);
}
function kitPicker(t){
 return '<label class="kit-picker">'+shirt(t)+' เลือกสีเสื้อ<input type="color" data-color="'+t+'" aria-label="สีเสื้อ '+teams[t]+'" value="'+kitColor(t)+'"></label>';
}
function playerNumbers(list){
 const shots=list.filter(e=>!e.ft);
 const split=items=>{
  const made=items.filter(e=>e.made).length;
  return {made,n:items.length,pct:items.length?made/items.length:null};
 };
 return {points:pts(list),one:split(shots.filter(e=>e.worth===1)),two:split(shots.filter(e=>e.worth===2)),ft:split(list.filter(e=>e.ft)),fg:split(shots)};
}
function rosterStats(){
 return [0,1].flatMap(t=>[...slots4,null].map(p=>({t,p,...playerNumbers(byTeam(t).filter(e=>(e.player??null)===p))})));
}
function stars(rows){
 const valid=rows.filter(r=>r.p!==null&&r.points>0);
 const best=Math.max(...valid.map(r=>r.points));
 const leaders=valid.filter(r=>r.points===best);
 const accuracy=Math.max(...leaders.map(r=>r.fg.pct??0));
 return leaders.filter(r=>(r.fg.pct??0)===accuracy);
}
const nameTag=(t,p)=>'<span data-tag="'+t+'-'+p+'">'+ehtml(playerLabel(t,p))+'</span>';
function award(rows=rosterStats()){
 if(!inDemo()&&Match.decision(match)!=='final')return '';
 const winners=stars(rows);
 const missing=events.some(e=>e.player==null);
 return '<section class="potm"><b>★ Player of the Match'+(winners.length>1?' · ร่วม':'')+'</b>'+
 (winners.length?winners.map(r=>'<h3>'+shirt(r.t)+nameTag(r.t,r.p)+' · '+teams[r.t]+'</h3><div>'+r.points+' แต้ม &nbsp; · &nbsp; FG '+fmt(r.fg.pct)+'</div>').join(''):'<p>ยังไม่มีผู้เล่นที่ระบุคนยิงและทำแต้มได้</p>')+
 (missing?'<small>ผลเบื้องต้น • ยังมีรายการไม่ระบุผู้เล่น แก้ได้ในหน้าจดเกม</small>':'')+'</section>';
}
function playerTables(rows){
 const cell=s=>'<td>'+s.made+'/'+s.n+'<small>'+fmt(s.pct)+'</small></td>';
 return teams.map((n,t)=>'<section class="player-team"><h3>'+shirt(t)+n+' · '+total[t]+' แต้ม</h3><table class="table player-table"><thead><tr><th>ผู้เล่น</th><th>แต้ม</th><th>1P</th><th>2P</th><th>FT</th><th>FG</th></tr></thead><tbody>'+
 rows.filter(r=>r.t===t&&(r.p!==null||r.ft.n+r.fg.n)).map(r=>'<tr><td>'+nameTag(t,r.p)+'</td><td><b>'+r.points+'</b></td>'+cell(r.one)+cell(r.two)+cell(r.ft)+cell(r.fg)+'</tr>').join('')+'</tbody></table></section>').join('');
}
function players(){
 const rows=rosterStats();
 const fields=inDemo()?'<p>แบ่งช็อตให้ผู้เล่นจำลองเพื่อแสดงตัวอย่าง</p>':'<div class="rosters">'+teams.map((n,t)=>'<fieldset><legend>'+n+'</legend>'+kitPicker(t)+slots4.map(p=>'<label>'+codes[t]+(p+1)+'<input maxlength="2" inputmode="numeric" autocomplete="off" data-roster="'+t+'" data-slot="'+p+'" placeholder="เบอร์เสื้อ" value="'+ehtml(match.numbers[t][p])+'"></label>').join('')+'</fieldset>').join('')+'</div>';
 return '<section class="panel players">'+title('Players|ผู้เล่น','ทีมละ 4 คน · แตะเสื้อเพื่อเลือกสี · ใส่เบอร์ 0–99 หรือ 00 โดยสถิติยังอยู่ในช่องเดิม','<a class="btn secondary" href="#record">จดสถิติสด</a>')+
 award(rows)+fields+'<small id="roster-save">'+(inDemo()?'':storageOK?'บันทึกเบอร์และสีเสื้ออัตโนมัติในเครื่องนี้':'บันทึกไม่ได้ โปรดอย่ารีเฟรช')+'</small>'+
 '<p class="muted">ลง/ยิง · 1P และ 2P คือการยิง 1 และ 2 แต้ม · FT ลูกโทษ · FG รวมการยิงในสนาม</p>'+
 '<div class="player-tables">'+playerTables(rows)+'</div><p class="small muted">เมื่อจบเกม ผู้ทำแต้มรวมสูงสุดรวมลูกโทษจะได้ Player of the Match ถ้าเสมอดู FG% (ไม่มีการยิงในสนามนับเป็น 0 ในการจัดอันดับ) ถ้ายังเท่ากันรับร่วมกัน</p></section>';
}
function shooterButtons(){
 return '<div class="shooter-head"><b>คนยิง · '+teams[team]+'</b><a href="#player">เบอร์และสีเสื้อ →</a></div><div class="choices shooters">'+[...slots4,null].map(p=>'<button type="button" data-shooter="'+(p??'none')+'" aria-pressed="'+(selectedPlayer[team]===p)+'">'+ehtml(playerLabel(team,p))+'</button>').join('')+'</div>';
}
function playerSelect(e){
 return '<select class="assign" aria-label="คนยิงรายการ '+e.id+'" data-assign="'+e.id+'">'+[null,...slots4].map(p=>'<option value="'+(p??'none')+'" '+((e.player??null)===p?'selected':'')+'>'+ehtml(playerLabel(e.team,p))+'</option>').join('')+'</select>';
}

function recent(){
 const list=match.events.slice().reverse();
 return list.length?'<table class="table"><thead><tr><th>เวลา</th><th>ทีม</th><th>รายการ</th><th>แก้ไข</th></tr></thead><tbody>'+list.map(e=>'<tr><td>'+eventTime(e)+'</td><td>'+teams[e.team]+'<br>'+playerSelect(e)+'</td><td>'+(e.ft?'ลูกโทษ':keyName(e.zone))+'<br><small>'+resultText(e)+'</small></td><td><button type="button" class="tiny" data-live="remove" data-id="'+e.id+'" aria-label="ลบรายการที่ '+e.id+'">ลบ</button></td></tr>').join('')+'</tbody></table>':'<p class="muted">ยังไม่มีช็อตในแมตช์นี้</p>';
}
function eventTime(e){return e.ot?'OT '+sec(e.at-600):sec(Math.max(0,600-e.at));}
function resultText(e){return e.made?'ลง +'+e.worth:'พลาด';}
const sideDock=window.matchMedia?.('(min-width:900px)');
sideDock?.addEventListener?.('change',()=>{if(page==='record')paint();});
let dockFolded=false,dragClock=null,ignoreDockClick=false;
function foldClock(next){
 if(next===dockFolded)return;
 dockFolded=next;
 paint();
 panel.querySelector('.dock-toggle')?.focus({preventScroll:true});
}
panel.addEventListener('pointerdown',ev=>{
 const handle=ev.target.closest('.dock-toggle');
 if(!handle||!ev.isPrimary||ev.button!==0)return;
 ignoreDockClick=false;
 handle.setPointerCapture(ev.pointerId);
 dragClock={id:ev.pointerId,x:ev.clientX,y:ev.clientY};
});
panel.addEventListener('pointercancel',()=>{dragClock=null;});
panel.addEventListener('pointerup',ev=>{
 if(!dragClock||ev.pointerId!==dragClock.id)return;
 const dy=ev.clientY-dragClock.y,dx=ev.clientX-dragClock.x;
 dragClock=null;
 if(Math.max(Math.abs(dx),Math.abs(dy))<12)return;
 ignoreDockClick=true;
 if(Math.abs(dy)>=24&&Math.abs(dy)>Math.abs(dx))foldClock(dy>0);
});
function recordPage(){
 if(inDemo())return '<section class="panel">'+title('Game Setup|ตั้งค่าเกม','สลับกลับไปที่แมตช์ของคุณเพื่อเริ่มจด')+'<button class="btn primary" data-live="back">กลับไปจดสถิติสด</button></section>';
 const d=Match.decision(match), geo=pos?Match.point(pos.x,pos.y):null, locked=d==='final'||d==='tie';
 const options=[['','ไม่ระบุ','ข้ามได้'],...plays].map(([k,n,th])=>'<button type="button" data-play="'+k+'" aria-pressed="'+(playType===k)+'" title="'+th+'"><b>'+n+'</b><small>'+th+'</small></button>').join('');
 const running=match.since!==null;
 const side=!!sideDock?.matches;
 const dock='<div class="time-dock'+(side?' side':'')+'" data-folded="'+(dockFolded&&!side?'yes':'no')+'" role="group" aria-label="ควบคุมเวลาแข่งขัน">'+
  '<button type="button" data-live="start" '+(locked||running?'disabled':'')+'><span aria-hidden="true">▶</span> '+(d==='ready'?'เริ่มเวลา':'เล่นต่อ')+'</button>'+
  (side?'<div class="dock-clock"><b id="quick-clock">'+clockText()+'</b><small role="status">'+statusText[d]+'</small></div>':
  '<button type="button" class="dock-toggle" data-live="fold" aria-expanded="'+(!dockFolded)+'"><b id="quick-clock">'+clockText()+'</b><small role="status">'+statusText[d]+'</small><em>'+(dockFolded?'เปิด ▲':'พับ ▼')+'</em></button>')+
  '<button type="button" data-live="pause" '+(locked||!running?'disabled':'')+'><span aria-hidden="true">Ⅱ</span> หยุดเวลา</button></div>';
 const pick='<div class="play-pick" role="group" aria-label="การเข้าทำ (ไม่บังคับ)"><span class="play-label">การเข้าทำ <small>(ไม่บังคับ แตะเลือกได้เลย)</small></span><div class="play-chips">'+options+'</div></div>', ft='<div class="record-controls">'+'<div class="choices"><button data-live="ftmade" '+(locked?'disabled':'')+'>ลูกโทษลง +1</button><button data-live="ftmiss" '+(locked?'disabled':'')+'>ลูกโทษไม่ลง</button></div></div>';
 return (side?'':dock)+(d==='final'?award():'')+'<section class="panel live-settings">' +title('Game Setup|ตั้งค่าเกม','ตั้งชื่อทีมแล้วเริ่มจับเวลา')+(side?dock:'')+
 teamOptions()+'<div class="settings-row"><label>ชื่อทีม A<input maxlength="40" id="live-team-0" list="team-list" data-name="0" value="'+ehtml(match.teams[0])+'"></label><label>ชื่อทีม B<input maxlength="40" id="live-team-1" list="team-list" data-name="1" value="'+ehtml(match.teams[1])+'"></label><div class="clock-controls">'+(d==='tie'?'<button type="button" class="btn secondary" data-live="ot">เปิดช่วงต่อเวลา</button>':'')+'<button type="button" class="btn secondary" data-live="finish" '+(d==='final'||d==='ready'&&!match.events.length?'disabled':'')+'>จบเกม</button><button type="button" class="btn secondary reset-open" data-live="reset">รีเซ็ตข้อมูล</button></div></div>'+
 '<details class="rules"><summary>กติกาการจับเวลา · Clock rules</summary><p class="small muted">บอลออกหรือขอเวลานอก กดหยุดเวลา แล้วกดเล่นต่อเมื่อเกมเริ่มอีกครั้ง • ระบบหยุดเมื่อหมดเวลาปกติหรือมีทีมถึง 21 แต้มในเวลาปกติ • ถ้าเสมอ กดต่อเวลา ทีมแรกที่ได้เพิ่ม 2 แต้มชนะ</p></details></section>'+
 '<div class="record-stack"><section class="panel record-panel"><div class="record-top"><div class="record-court">'+
 '<div class="tap-court" id="tap-court" tabindex="0" aria-label="แตะตำแหน่งยิง หรือใช้ปุ่มลูกศรเพื่อวางจุด">'+court(field(team),false,'input',pos)+'</div>'+courtKey+(side?playGuide():'')+'</div><aside class="record-side">'+teamSwitch()+shooterButtons()+(side?pick:'')+'<div class="side-result">'+'<div class="live-shot"><div class="shot-target">'+(geo?'<strong>'+keyName(geo.zone)+'</strong><span>'+geo.worth+' แต้มถ้าลง</span>':'<strong>ยังไม่ได้เลือกจุด</strong><span>แตะสนามเพื่อเลือก</span>')+'</div></div>'+
 '<div class="choices shot-buttons"><button class="made" data-live="made" '+(locked||!geo?'disabled':'')+'>ยิงลง</button><button data-live="missed" '+(locked||!geo?'disabled':'')+'>ยิงไม่ลง</button><button data-live="clear" '+(!geo?'disabled':'')+'>ล้างจุด</button></div>'+
 (side?ft:'')+'</div></aside></div>'+
 (side?'':pick+ft)+
 '<p id="live-toast" class="small feedback" role="status">'+(locked?'เกมหยุดแล้ว ไม่รับช็อตใหม่':ehtml(toast||'สถิติจะอัปเดตเมื่อเลือกผลการยิง'))+'</p></section>'+
 '<aside class="panel record-log"><div class="section-line"><h3>Play Log<span class="th-sub">รายการที่จด</span></h3><button type="button" class="tiny" data-live="undo" '+(!match.events.length?'disabled':'')+'>ย้อนรายการล่าสุด</button></div><div class="event-log">'+recent()+'</div><p class="small muted">'+(storageOK?'บันทึกอัตโนมัติในเบราว์เซอร์นี้ ไม่มีการส่งข้ามเครื่อง':'เครื่องนี้ไม่อนุญาตให้เก็บข้อมูลถาวร อย่ารีเฟรชก่อนออกรายงาน')+'</p></aside></div>';
}
function renderAll(){
 liveMetrics();head();paint();
}
function refreshClock(){
 if(Match.sync(match)){save();if(page&&!inDemo())renderAll();}
 if(!page||inDemo())return;
 if(page==='momentum'){
  const current=Math.min(10,Math.floor(Match.elapsed(match)/60000)+1);
  const plot=q('.minute-panel');
  if(plot&&!match.ot&&+plot.dataset.last!==current)plot.outerHTML=minuteChart();
 }
 const quick=q('#quick-clock');
 if(quick&&quick.textContent!==clockText())quick.textContent=clockText();
 const mc=q('#mini-clock');if(mc&&mc.textContent!==clockText())mc.textContent=clockText();
 const ms=q('#mini-state');if(ms&&ms.textContent!==statusText[Match.decision(match)])ms.textContent=statusText[Match.decision(match)];
 const bc=q('#board-clock');if(bc&&bc.textContent!==clockText())bc.textContent=clockText();
 const display=q('#match-clock');if(display&&display.textContent!==clockText())display.textContent=clockText();
 const status=q('#match-state');const next=statusText[Match.decision(match)];if(status&&status.textContent!==next)status.textContent=next;
}
function liveAction(el){
 const kind=el.dataset.live;
 if(kind==='back'){setMode(false);return;}
 if(inDemo())return;
 if(kind==='fold'){foldClock(!dockFolded);return;}
 if(kind==='start'||kind==='pause'){
  if((kind==='start')!==(match.since===null))return;
  Match.toggle(match);
 }
 if(kind==='ot')Match.overtime(match);
 if(kind==='finish'){if(!(window.scGate||((k,m)=>window.confirm(m)))('finish','จบแมตช์นี้และหยุดเวลา? คุณยังแก้ชื่อทีมและลบรายการที่ลงผิดได้',()=>liveAction(el),{ok:'จบแมตช์'}))return;Match.finish(match);}
 if(kind==='clear'){pos=null;toast='ล้างตำแหน่งแล้ว';}
 if(kind==='reset'){
  const modal=q('#reset-dialog');
  modal.returnValue='cancel';
  q('#reset-names').checked=false;
  const ra=q('#reset-archive');if(ra){ra.checked=true;ra.disabled=!match.events.length;}
  q('#reset-summary').textContent=rawTeam(0)+' '+total[0]+' : '+total[1]+' '+rawTeam(1)+' · '+match.events.length+' รายการ';
  modal.showModal();return;
 }
 if(kind==='undo'||kind==='remove'){
  const id=kind==='undo'?match.events.at(-1)?.id:Number(el.dataset.id);
  if(kind==='remove'&&!(window.scGate||((k,m)=>window.confirm(m)))('remove'+id,'ลบรายการนี้ออกจากสกอร์และสถิติของทีม?',()=>liveAction(el),{ok:'ลบ',danger:true}))return;
  if(Match.remove(match,id))toast='ลบรายการแล้ว สกอร์และสถิติอัปเดตแล้ว';
 }
 if(['made','missed','ftmade','ftmiss'].includes(kind)){
  const ft=kind.startsWith('ft');
  if((!ft&&!pos)||!Match.push(match,{team,player:selectedPlayer[team],ft,made:kind==='made'||kind==='ftmade',x:pos?.x,y:pos?.y,play:playType})){toast='ยังบันทึกไม่ได้ ตรวจตำแหน่ง ประเภทการเข้าทำ และสถานะของเกม';}
  else {const e=match.events.at(-1);toast=rawTeam(team)+' · '+playerLabel(team,e.player)+' • '+(e.ft?'ลูกโทษ':keyName(e.zone))+' • '+resultText(e);if(!ft){pos=null;playType='';}}
 }
 save();renderAll();
 panel.querySelector('[data-live="'+(kind==='start'?'pause':kind==='pause'?'start':kind)+'"]:not([disabled])')?.focus({preventScroll:true});
}
function tapCourt(click){
 const el=click.target.closest('#tap-court svg');if(!el||inDemo()||['final','tie'].includes(Match.decision(match)))return false;
 const x=el.createSVGPoint();x.x=click.clientX;x.y=click.clientY;
 const pt=x.matrixTransform(el.getScreenCTM().inverse());if(!Match.point(pt.x,pt.y))return true;
 pos={x:pt.x,y:pt.y};toast='';paint();return true;
}
panel.addEventListener('keydown',ev=>{
 if(ev.target.id!=='tap-court'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(ev.key)||['final','tie'].includes(Match.decision(match)))return;
 ev.preventDefault();const v=pos??{x:315,y:200}, step=ev.shiftKey?25:8;
 const next={x:Math.max(23,Math.min(607,v.x+(ev.key==='ArrowRight'?step:ev.key==='ArrowLeft'?-step:0))),y:Math.max(30,Math.min(370,v.y+(ev.key==='ArrowDown'?step:ev.key==='ArrowUp'?-step:0)))};
 pos=next;paint();q('#tap-court').focus({preventScroll:true});
});
panel.addEventListener('input',ev=>{
 if(!inDemo()&&ev.target.matches('[data-color]')){
  const t=+ev.target.dataset.color;
  match.colors[t]=ev.target.value;save();mine3?.syncBox(t,'color');
  document.querySelectorAll('[data-kit="'+t+'"]').forEach(icon=>icon.style.color=kitColor(t));
  q('#roster-save').textContent=storageOK?(match.colors[0]===match.colors[1]?'ทั้งสองทีมใช้สีเดียวกัน':'บันทึกสีเสื้อแล้ว'):'บันทึกไม่ได้ โปรดอย่ารีเฟรช';
  return;
 }
 if(!inDemo()&&ev.target.matches('[data-roster]')){
  const t=+ev.target.dataset.roster,p=+ev.target.dataset.slot;
  const value=ev.target.value.replace(/[^0-9]/g,'').slice(0,2);
  ev.target.value=value;
  const conflict=value&&match.numbers[t].some((n,i)=>i!==p&&n===value);
  ev.target.setAttribute('aria-invalid',String(!!conflict));
  if(conflict){q('#roster-save').textContent='เบอร์ซ้ำในทีม • ยังไม่บันทึก';return;}
  match.numbers[t][p]=value;save();mine3?.syncBox(t,'n',p);
  for(const label of panel.querySelectorAll('[data-tag="'+t+'-'+p+'"]'))label.textContent=playerLabel(t,p);
  q('#roster-save').textContent=storageOK?'บันทึกเบอร์แล้ว':'บันทึกไม่ได้ โปรดอย่ารีเฟรช';
  return;
 }
 const t=ev.target;
 if(t.matches('[data-name]')){
  match.teams[+t.dataset.name]=t.value;save();mine3?.syncBox(+t.dataset.name,'team');liveMetrics();head();
  panel.querySelectorAll('[data-team]').forEach(b=>{b.innerHTML=b.classList.contains('team-big')?bigTeam(+b.dataset.team):shirt(+b.dataset.team)+teams[+b.dataset.team];});
  const log=panel.querySelector('.event-log');if(log)log.innerHTML=recent();
 }
});
panel.addEventListener('change',ev=>{
 if(ev.target.matches('[data-roster]')){
  ev.target.value=match.numbers[+ev.target.dataset.roster][+ev.target.dataset.slot];
  ev.target.removeAttribute('aria-invalid');return;
 }
 if(!inDemo()&&ev.target.matches('[data-assign]')){
  const shot=match.events.find(e=>e.id===+ev.target.dataset.assign);
  if(!shot)return;
  const log=q('.event-log'),offset=log.scrollTop;
  shot.player=ev.target.value==='none'?null:+ev.target.value;
  toast='แก้คนยิงแล้ว · '+rawTeam(shot.team)+' · '+playerLabel(shot.team,shot.player);
  save();renderAll();q('.event-log').scrollTop=offset;return;
 }
 if(ev.target.id!=='live-play')return;
 playType=ev.target.value;
 const locked=['final','tie'].includes(Match.decision(match));
 for(const b of panel.querySelectorAll('[data-live="made"], [data-live="missed"]'))b.disabled=locked||!pos;
});
function setMode(demo){
 if(inDemo()===demo)return;
 document.body.dataset.matchMode=demo?'demo':'live';
 minutePick=0;team=0;zone='all';filter='all';range='all';interval=-1;
 if(demo&&page==='record')location.hash='shooting';else if(!demo&&page!=='record')location.hash='record';
 renderAll();
}
function report(){
 if(inDemo())return;
 liveMetrics();
 const teamSection=teams.map((n,i)=>{
  const list=field(i),s=stats(list);
  const row=(a,b)=>'<tr><td>'+a+'</td><td>'+b.n+'</td><td>'+b.made+'</td><td>'+fmt(b.pct)+'</td><td>'+b.pts+'</td></tr>';
  return '<section class="report-team"><h2>'+n+' · '+s.made+'/'+s.n+' FG · '+fmt(s.pct)+'</h2><div class="report-courts"><figure><figcaption>Shot chart · ● ลง / × พลาด</figcaption>'+court(list,false,'pdf'+i)+'</figure><figure><figcaption>Heatmap · ฟ้า ยิงน้อย / แดง ยิงบ่อย</figcaption>'+court(list,true,'pdfheat'+i)+'</figure></div>'+
    '<table class="table"><thead><tr><th>โซนยิง</th><th>ยิง</th><th>ลง</th><th>FG%</th><th>แต้ม</th></tr></thead><tbody>'+zones.map(([k,z])=>row(z,stats(list.filter(e=>e.zone===k)))).join('')+'</tbody></table>'+
    '<table class="table"><thead><tr><th>การเข้าทำ</th><th>ยิง</th><th>ลง</th><th>FG%</th><th>แต้ม</th></tr></thead><tbody>'+plays.map(([k,p])=>row(p,stats(list.filter(e=>e.play===k)))).join('')+'</tbody></table></section>';
 }).join('');
 const matchState=statusText[Match.decision(match)];
 const side=t=>'<div class="rep-side" style="--kit:'+kitColor(t)+'">'+shirt(t)+'<span>'+teams[t]+'</span><b>'+total[t]+'</b></div>';
 q('#print-report').innerHTML='<header class="rep-head"><h1>SHARK COURT / 3×3</h1><p>รายงานการแข่งขัน • '+matchState+' • วันที่ออกรายงาน '+ehtml(new Date().toLocaleDateString('th-TH'))+'</p><h2 class="rep-board">'+side(0)+'<i>:</i>'+side(1)+'</h2><p>สถานะเวลา '+clockText()+' · สถิติจดด้วยคน · FG% ไม่รวมลูกโทษ</p></header>'+
 '<section><h2>Score &amp; Game Momentum<span class="th-sub">สกอร์และโมเมนตัม</span></h2>'+scoreLine(true)+'<table class="table"><thead><tr><th>นาทีที่ผ่านไป</th><th>'+teams[0]+'</th><th>'+teams[1]+'</th></tr></thead><tbody>'+intervals.map(i=>'<tr><td>'+i.label+'</td><td>'+i.points[0]+'</td><td>'+i.points[1]+'</td></tr>').join('')+'</tbody></table></section>'+award()+playerTables(rosterStats())+teamSection+
 '<section class="report-log"><h2>Play-by-Play<span class="th-sub">รายการบันทึก</span></h2><table class="table"><thead><tr><th>เวลา</th><th>ทีม</th><th>โซน</th><th>รูปแบบ</th><th>ผล</th></tr></thead><tbody>'+match.events.map(e=>'<tr><td>'+eventTime(e)+'</td><td>'+teams[e.team]+' · '+ehtml(playerLabel(e.team,e.player))+'</td><td>'+(e.ft?'ลูกโทษ':keyName(e.zone))+'</td><td>'+playName(e.play)+'</td><td>'+resultText(e)+'</td></tr>').join('')+'</tbody></table></section>';
}
const resetDialog=q('#reset-dialog');
resetDialog.addEventListener('close',()=>{
 if(resetDialog.returnValue!=='reset'||inDemo())return;
 if(q('#reset-archive')?.checked)archiveCurrent();
 selectedPlayer.fill(null);dockFolded=false;match=Match.reset(match,q('#reset-names').checked);
 minutePick=0;team=0;zone='all';range='all';filter='all';interval=-1;pos=null;playType='';toast='รีเซ็ตข้อมูลแล้ว พร้อมเริ่มแมตช์ใหม่';
 save();renderAll();panel.querySelector('[data-live="start"]')?.focus({preventScroll:true});
});
q('#reset-pdf').onclick=()=>{resetDialog.close('cancel');q('#print-button').click();};
q('#mode-button').onclick=()=>setMode(!inDemo());
q('#print-button').onclick=()=>{report();if(typeof window.sharkPdf==='function')window.sharkPdf(q('#print-report'),q('#print-button'));else window.print();};
window.addEventListener('beforeprint',()=>{if(!inDemo()&&page){report();document.body.classList.add('printing-match');}});
window.addEventListener('afterprint',()=>{document.body.classList.remove('printing-match');});
// Match uses elapsed wall time, so hidden tabs can catch up in one pass.
function tick(){
 if(!document.hidden && match.since!==null)refreshClock();
}
document.addEventListener('visibilitychange',tick);
window.addEventListener('pageshow',tick);
setInterval(tick,230);

const cover=q('#welcome');
const sting=q('#entry-audio'),soundButton=q('#entry-sound');
let soundOn=true;
try{soundOn=localStorage.getItem('sc-muted')!=='yes';}catch{}
function soundState(){
 soundButton.textContent=soundOn?'เสียงเปิดอยู่':'ปิดเสียงอยู่';
 soundButton.ariaPressed=String(soundOn);
}
soundState();
soundButton.addEventListener('click',()=>{
 soundOn=!soundOn;soundState();
 if(!soundOn)sting.pause();
 try{localStorage.setItem('sc-muted',soundOn?'no':'yes');}catch{}
});
let introTimer=null;
// The lobby sport picker (five.js) points the Welcome link at #record or #5/record.
const enterTo=()=>((q('.sc-enter').getAttribute?.('href'))||'#record').slice(1);
q('.sc-enter').addEventListener('click',ev=>{
 if(ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey||ev.button!==0)return;
 const custom=typeof window.sharkIntro==='function';
 if(soundOn&&introTimer===null&&!custom){
  try{sting.currentTime=0;sting.play().catch(()=>{});}catch{}
 }
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 ev.preventDefault();
 if(introTimer!==null)return;
 if(custom){
  cover.classList.add('launching','bite');introTimer=-1;
  window.sharkIntro({sound:soundOn},()=>{introTimer=null;if(!cover.hidden)location.hash=enterTo();});
  return;
 }
 const logo=cover.querySelector('.sc-emblem').getBoundingClientRect();
 const bounds=cover.getBoundingClientRect();
 cover.style.setProperty('--lift',(bounds.top+bounds.height/2-logo.top-logo.height/2)+'px');
 cover.style.setProperty('--zoom',Math.min(2.85,bounds.width*.74/logo.width)+'');
 cover.classList.add('launching');
 introTimer=setTimeout(()=>{
  introTimer=null;
  if(!cover.hidden)location.hash=enterTo();
 },2500);
});
window.addEventListener('hashchange',()=>{
 if(introTimer!==null)clearTimeout(introTimer);
 introTimer=null;
 const entering=cover.classList.contains('launching')&&/^#(5\/)?record$/.test(location.hash);
 cover.classList.remove('launching','bite');
 q('#dashboard').classList.toggle('arriving',entering&&location.hash==='#record');
 q('#five')?.classList?.toggle?.('arriving',entering&&location.hash==='#5/record');
});
window.addEventListener('hashchange',go);go();
})();

