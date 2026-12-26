const $=id=>document.getElementById(id),stage=$("stage"),u=n=>`calc(var(--u)*${n})`;
const NAMES=["Kick 1","Kick 2","Kick 3","Kick 4","Kick 5","Snare 1","Snare 2","Snare 3","Perc 1","Perc 2","808","ATMO 1","ATMO 2","ATMO 3","RIM 4"];
const HELD=i=>i>=10&&i<14; // 808 and ATMO stop when released

/* audio */
const ac=new (window.AudioContext||window.webkitAudioContext)({latencyHint:"interactive"});
const master=ac.createGain(),limit=ac.createDynamicsCompressor();
limit.threshold.value=-6;limit.ratio.value=12;limit.attack.value=.002;
master.connect(limit);limit.connect(ac.destination);
const TAU=Math.PI*2;
function make(sec,fn){const sr=ac.sampleRate,b=ac.createBuffer(1,sec*sr|0,sr),d=b.getChannelData(0);for(let i=0;i<d.length;i++){const t=i/sr;d[i]=fn(t,sr)*Math.min(1,(d.length-i)/(sr*.02))}return b}
const noise=()=>Math.random()*2-1;
const kick=(hi,lo,drop,decay,click)=>{let p=0;return make(decay*5,(t,sr)=>{p+=TAU*(lo+(hi-lo)*Math.exp(-t*drop))/sr;return Math.sin(p)*Math.exp(-t/decay)*.95+noise()*click*Math.exp(-t*300)})};
const snare=(f,decay,mix)=>{let last=0;return make(decay*5,t=>{const n=noise(),h=n-last;last=n;return h*mix*Math.exp(-t/decay)+Math.sin(TAU*f*t)*.5*Math.exp(-t/(decay*.6))})};
const tone=(f,g,decay)=>make(decay*6,t=>(Math.sin(TAU*f*t)*.6+Math.sin(TAU*g*t)*.3)*Math.exp(-t/decay));
const atmo=notes=>make(8,t=>notes.reduce((s,f)=>s+Math.sin(TAU*f*t)+.5*Math.sin(TAU*f*1.004*t),0)*.09*Math.min(1,t/.5)*Math.min(1,(8-t)/2));
const sounds=[kick(160,48,30,.12,.3),kick(220,55,45,.09,.5),kick(120,40,18,.2,.1),kick(300,62,60,.07,.6),kick(100,36,12,.3,0),
 snare(185,.07,.45),snare(230,.11,.4),snare(160,.04,.6),tone(420,640,.07),tone(900,1350,.04),
 kick(90,46,20,.9,.05),atmo([220,261.6,329.6]),atmo([174.6,220,261.6]),atmo([196,246.9,293.7]),tone(1700,520,.015)];

const voices=new Map();
function start(i,id){
 ac.resume();release(id);
 const s=ac.createBufferSource(),g=ac.createGain();s.buffer=sounds[i];s.connect(g);g.connect(master);s.start();
 voices.set(id,{s,g,i});
}
function release(id){
 const v=voices.get(id);if(!v)return;voices.delete(id);
 if(HELD(v.i)){v.g.gain.setTargetAtTime(0,ac.currentTime,.08);v.s.stop(ac.currentTime+.5)}
}

/* own samples, kept on this device */
let db,target=0;
const labels=[];
function setSample(i,name,data){return ac.decodeAudioData(data).then(b=>{sounds[i]=b;labels[i].textContent=name})}
try{const open=indexedDB.open("lo-pads",1);open.onupgradeneeded=()=>open.result.createObjectStore("s");
 open.onsuccess=()=>{db=open.result;NAMES.forEach((_,i)=>{const q=db.transaction("s").objectStore("s").get(i);q.onsuccess=()=>{if(q.result)setSample(i,q.result.name,q.result.data).catch(()=>{})}})}}catch(e){}
$("file").onchange=async e=>{
 const f=e.target.files[0];e.target.value="";if(!f)return;
 const data=await f.arrayBuffer(),name=f.name.replace(/\.\w+$/,""),i=target;
 try{await setSample(i,name,data.slice(0));db&&db.transaction("s","readwrite").objectStore("s").put({name,data},i)}catch(x){labels[i].textContent="Try WAV or MP3"}
};

/* pads */
NAMES.forEach((name,i)=>{
 const x=49+(i%5)*434.6,y=231+(i/5|0)*421.5,pad=document.createElement("button"),label=document.createElement("div"),down=new Set();
 pad.className="pad";pad.innerHTML="<i></i>";pad.setAttribute("aria-label",name);pad.style.left=u(x);pad.style.top=u(y);
 label.className="name";label.textContent=name;label.style.left=u(x);label.style.top=u(y+353);
 label.onclick=()=>{target=i;$("file").click()};
 pad.onpointerdown=e=>{e.preventDefault();down.add(e.pointerId);pad.classList.add("hit");start(i,e.pointerId)};
 const up=e=>{if(!down.delete(e.pointerId))return;release(e.pointerId);if(!down.size)pad.classList.remove("hit")};
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=up;
 labels.push(label);stage.append(pad,label);
});

/* fader: [dB, y in reference pixels] */
const SCALE=[[6,32],[0,238],[-6,465],[-10,610],[-20,755],[-30,899],[-60,1023]],fader=$("fader");
function add(cls,x,y,w,text){const d=document.createElement("div");d.className=cls;d.style.cssText=`left:${u(x)};top:${u(y)}`+(w?`;width:${u(w)}`:"");if(text){d.textContent=text;d.style.left="0"}fader.insertBefore(d,$("cap"))}
SCALE.forEach(([v,y],i)=>{add("db",0,y,0,v>0?"+"+v:v===-60?"-inf":v);add("tick",68,y,22);add("tick",120,y,22);
 const next=SCALE[i+1];if(next)for(let k=1;k<10;k++){const m=y+(next[1]-y)*k/10;add("tick",74,m,14);add("tick",122,m,14)}});
function setY(y){
 y=Math.max(32,Math.min(1023,y));$("cap").style.top=u(y);
 let i=1;while(SCALE[i][1]<y)i++;
 const[a,ya]=SCALE[i-1],[b,yb]=SCALE[i],v=a+(b-a)*(y-ya)/(yb-ya);
 master.gain.setTargetAtTime(y>=1022?0:Math.pow(10,v/20),ac.currentTime,.015);
 fader.setAttribute("aria-valuetext",Math.round(v)+" dB");
}
const drag=e=>{const r=fader.getBoundingClientRect();setY((e.clientY-r.top)/r.height*1060)};
fader.onpointerdown=e=>{ac.resume();fader.setPointerCapture(e.pointerId);drag(e)};
fader.onpointermove=e=>{if(fader.hasPointerCapture(e.pointerId))drag(e)};
setY(348);

/* tap the logo for full screen */
$("logo").onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.().catch(()=>{})};
oncontextmenu=e=>e.preventDefault();

/* orbiting starfield and the particle logo */
const SPIN=.35;        // raise for a faster orbit
const LOGO_LIGHT=.45;  // faint like the sampler; raise to brighten
const canvas=$("sky"),g=canvas.getContext("2d"),rnd=Math.random;
const stars=Array.from({length:4500},()=>({a:rnd()*TAU,d:Math.sqrt(rnd()),z:rnd(),s:.8+Math.pow(rnd(),8)*2.6}));
let dots=[],ratio=.5;
const img=new Image();
img.onload=()=>{
 const c=document.createElement("canvas"),w=c.width=600,h=c.height=Math.round(600*img.height/img.width),x=c.getContext("2d");
 ratio=h/w;x.drawImage(img,0,0,w,h);
 const d=x.getImageData(0,0,w,h).data,ink=(X,Y)=>d[(Y*w+X)*4+3]>100,pts=[];
 for(let Y=0;Y<h;Y++)for(let X=0;X<w;X++)if(ink(X,Y))pts.push([X,Y,!(ink(X-4,Y)&&ink(X+4,Y)&&ink(X,Y-4)&&ink(X,Y+4))]);
 dots=Array.from({length:3200},()=>{const[X,Y,edge]=pts[rnd()*pts.length|0];return{x:X/w-.5,y:Y/h-.5,l:edge?.6+rnd()*.4:.2+rnd()*.45,p:rnd()*TAU,loose:rnd()<.08}});
};
img.src=LOGO;
$("logo").src=LOGO;$("logo").style.opacity=0; // still tappable for full screen
function frame(ms){
 const t=ms/1000,r=Math.min(devicePixelRatio||1,1.5),W=innerWidth,H=innerHeight;
 if(canvas.width!==Math.round(W*r)||canvas.height!==Math.round(H*r)){canvas.width=Math.round(W*r);canvas.height=Math.round(H*r)}
 g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,W,H);g.fillStyle="#e8edff";
 const reach=Math.hypot(W,H)/2;
 for(const s of stars){const a=s.a+t*SPIN*(.75+.5*s.z);g.globalAlpha=.12+s.z*s.z*.65;g.fillRect(W/2+Math.cos(a)*s.d*reach,H/2+Math.sin(a)*s.d*reach,s.s,s.s)}
 const box=$("logo").getBoundingClientRect(),w=box.width,h=w*ratio,cx=box.left+w/2,cy=box.top+box.height/2;
 g.fillStyle="#fff";
 for(const p of dots){
  const drift=p.loose?w*.025:w*.003;
  g.globalAlpha=LOGO_LIGHT*p.l*(p.loose?.5:1)*(.8+.2*Math.sin(t*2+p.p*7));
  g.fillRect(cx+p.x*w+Math.sin(t*.8+p.p)*drift,cy+p.y*h+Math.cos(t*.7+p.p)*drift,1.2,1.2);
 }
 g.globalAlpha=1;requestAnimationFrame(frame);
}
requestAnimationFrame(frame);