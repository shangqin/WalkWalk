const clean=(s,max)=>String(s??'').normalize('NFC').trim().slice(0,max);
function meters(a,b){
 const r=Math.PI/180, x=(b.lat-a.lat)*r,y=(b.lng-a.lng)*r;
 const h=Math.sin(x/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(y/2)**2;
 return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}
function accepted(previous,p,newPart=false){
 if(![p?.lat,p?.lng,p?.at,p?.accuracy].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||p.accuracy<0||p.accuracy>45) return false;
 if(!previous||newPart||p.at-previous.at>50000)return !previous||p.at>previous.at;
 const dt=(p.at-previous.at)/1000,d=meters(previous,p);
 return dt>=1 && d>=Math.max(6,Math.min(14,Math.max(p.accuracy,previous.accuracy)*.48)) && d<=Math.max(28,dt*4.5);
}
function coords(p){return [p.lng,p.lat]}
function pathSegments(points){
 const result=[];for(const p of points){if(!result.length||p.split)result.push([]);result.at(-1).push(p)}return result;
}
const sumDistance=(points)=>points.reduce((out,p,i)=>out+(!i||p.split?0:meters(points[i-1],p)),0);
function privacyTrim(points,size=150){
 const f=[],b=[];let n=0;for(let i=0;i<points.length;i++){if(i&&!points[i].split)n+=meters(points[i-1],points[i]);f.push(n)}
 n=0;for(let i=points.length-1;i>=0;i--){if(i<points.length-1&&!points[i+1].split)n+=meters(points[i],points[i+1]);b[i]=n}
 if(!points.length)return [];
 // Protect actual locations even on loops that revisit the starting block.
 const chunks=[];let chunk=[];
 for(let i=0;i<points.length;i++){const p=points[i];if(p.split&&chunk.length){chunks.push(chunk);chunk=[]}
 if(f[i]>=size&&b[i]>=size&&meters(p,points[0])>=size&&meters(p,points.at(-1))>=size)chunk.push({...p,split:!chunk.length});else if(chunk.length){chunks.push(chunk);chunk=[]}}
 if(chunk.length)chunks.push(chunk);return chunks.filter(c=>c.length>=2).flat();
}

const COLORS=['#b04d31','#245b45','#656198','#216a70','#946828'];
// Keep even long drafts under the 1 MB per-key limit.
const MAX_WALK_POINTS=6500;
const point=p=>({longitude:p.lng,latitude:p.lat});
function sample(points,max){
 if(points.length<=max)return points;
 return Array.from({length:max},(_,i)=>points[Math.round(i*(points.length-1)/(max-1))]);
}
function overlays(routes){
 const lines=[],markers=[],fit=[];
 routes.slice(0,120).forEach((w,i)=>{
  const segments=pathSegments(w.points).slice(-90);
  const budget=Math.max(2,Math.floor(4500/Math.max(1,routes.length)/Math.max(1,segments.length)));
  for(const s of segments){
   const points=sample(s,budget).map(point);
   for(const q of sample(points,Math.min(points.length,10)))fit.push(q);
   if(s.length>1)lines.push({points,color:COLORS[i%COLORS.length],width:5,borderColor:'#fffaf1',borderWidth:1});
  }
  w.pins.slice(0,60).forEach(pin=>{const p=w.points[pin.i];if(p&&markers.length<400)markers.push({id:markers.length+1,...point(p),iconPath:'/assets/pin.png',width:20,height:25,callout:{content:pin.text,display:'BYCLICK',padding:7,borderRadius:8,color:'#18372d',bgColor:'#fffdf8'}})})
 });return {lines,markers,fit};
}
function makeWalk(now=Date.now(),random=Math.random()){
 return {id:now.toString(36)+'-'+Math.floor(random*1e12).toString(36),startedAt:now,endedAt:null,system:'gcj02',title:'',note:'',tag:'散步',points:[],pins:[],distance:0};
}
function ingest(w,loc,at,split){
 if(!w||w.endedAt||w.points.length>=MAX_WALK_POINTS)return false;
 const p={lat:loc.latitude,lng:loc.longitude,at,accuracy:loc.accuracy,split:false};
 const prev=w.points[w.points.length-1];
 if(!accepted(prev,p,split))return false;
 p.split=!prev||split||p.at-prev.at>50000;if(!p.split)w.distance+=meters(prev,p);
 w.points.push(p);return true;
}
function demo(){
 const coords=[[121.4440,31.2180],[121.4458,31.21755],[121.4474,31.2171],[121.4466,31.2158],[121.4461,31.2145],[121.4485,31.2138],[121.4492,31.215],[121.4508,31.216],[121.4524,31.2154],[121.4538,31.2148]];
 const w=makeWalk(1750000000000);w.id='demo';w.title='梧桐树下的午后';w.note='先试用路线和标记，示例不会存入你的足迹。';w.points=coords.map(([lng,lat],i)=>({lng,lat,at:w.startedAt+i*60000,accuracy:10,split:i===0}));w.pins=[{i:4,text:'有大窗的咖啡馆'}];w.distance=sumDistance(w.points);w.endedAt=w.startedAt+600000;return w;
}
function within(a,b,c,r){
 const delta=(x,y)=>{let d=x-y;if(d>180)d-=360;if(d<-180)d+=360;return d};
 const unit=111195,k=Math.max(.00001,Math.cos(c.lat*Math.PI/180));
 const ax=delta(a.lng,c.lng)*unit*k,ay=(a.lat-c.lat)*unit;
 const bx=delta(b.lng,c.lng)*unit*k,by=(b.lat-c.lat)*unit;
 const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(ax+t*dx,ay+t*dy)<r;
}
// Share one trimmed route, not an account identifier or a full diary. Bound the card URL length.
function encodeShare(w){
 const clipped=pathSegments(privacyTrim(w.points,153)).filter(s=>s.length>=2).slice(0,6);
 if(!clipped.length)return '';
 const endpoints=[w.points[0],w.points[w.points.length-1]];
 const visible=clipped.map(s=>sample(s,Math.floor(18/clipped.length))).flatMap(s=>{
  const result=[];let group=[s[0]];for(let i=1;i<s.length;i++){
   if(endpoints.some(home=>within(s[i-1],s[i],home,152))){if(group.length>1)result.push(group);group=[]}
   group.push(s[i]);
  }
  if(group.length>1)result.push(group);return result;
 }).slice(0,6);
 const encoded=visible.map(s=>s.map(p=>Math.round(p.lat*1e5).toString(36)+'.'+Math.round(p.lng*1e5).toString(36)).join('_')).join('~');
 return encoded.length<=230?encoded:'';
}
function decodeShare(raw){
 if(typeof raw!=='string'||!raw||raw.length>230||!/^[a-z0-9._~-]+$/.test(raw))return [];
 const groups=raw.split('~');if(groups.length>6)return [];let count=0;
 const p=groups.map(s=>s.split('_').map((value,i)=>{
  const match=/^(-?[a-z0-9]{1,6})[.](-?[a-z0-9]{1,6})$/.exec(value);if(!match)return null;
  const lat=parseInt(match[1],36)/1e5,lng=parseInt(match[2],36)/1e5;count++;
  return Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng,split:i===0}:null;
 }));
 return count<=18&&p.every(s=>s.length>=2&&s.every(Boolean))?p.flat():[];
}
module.exports={clean,meters,pathSegments,privacyTrim,sumDistance,MAX_WALK_POINTS,makeWalk,ingest,overlays,encodeShare,decodeShare,demo};
