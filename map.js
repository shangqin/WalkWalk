import {config} from './config.js';
import {pathSegments,coords} from './core.js';
const svg=document.querySelector('#route-preview');
const box=document.querySelector('#amap');
const namespace='http://www.w3.org/2000/svg';
const theme=['#b14d2f','#275d46','#67649e','#176c77','#946828'];
let latest=[], map, overlays=[], sdkUrl, generation=0, initialized=false, state='disabled', onPin=()=>{};
const cache=new Map();
const center=[121.4737,31.2304];
function status(s){
 state=s;
 document.querySelector('#map-status').textContent=s==='ready'?'高德地图':'轨迹示意';
 document.querySelector('#map-note').hidden=s==='ready';
 document.querySelector('#map-note').textContent=s==='error'?'高德暂不可用 · 非街道底图':'不是街道底图';
 document.querySelector('#map-config-info').textContent=s==='ready'?'已连接高德。在线加载街道底图，轨迹坐标会发送给高德以完成坐标转换。':s==='error'?'高德暂未连通，仍可录制与回看轨迹。':'未配置高德 Web Key 与安全代理。已保存的 GPS 轨迹不受影响。';
}
export function initMap(pinHandler){
 onPin=pinHandler;
 if(initialized)return;initialized=true;
 try{const proxy=new URL(config.amapProxy);if(proxy.protocol!=='https:'||!config.amapKey)throw Error();window._AMapSecurityConfig={serviceHost:proxy.href.replace(/\/$/,'')+'/_AMapService'};sdkUrl=new URL('https://webapi.amap.com/maps');sdkUrl.searchParams.set('v','2.0');sdkUrl.searchParams.set('key',config.amapKey)}catch{status('disabled');return}
 status('loading');
 const script=document.createElement('script');script.src=sdkUrl;script.async=true;
 const timeout=setTimeout(()=>{if(state!=='ready'){script.remove();status('error')}},14000);
 script.onload=()=>{
  if(state==='error')return;
  try{
   box.hidden=false;
   map=new window.AMap.Map(box,{center,zoom:14,viewMode:'2D',resizeEnable:true,features:['bg','road','building','point']});
   map.on('complete',()=>{clearTimeout(timeout);if(state==='error')return;svg.setAttribute('hidden','');status('ready');renderMap(latest,true)});
  }catch{clearTimeout(timeout);box.hidden=true;status('error')}
 };
 script.onerror=()=>{clearTimeout(timeout);box.hidden=true;status('error')};document.head.append(script);
}
const add=(name,attrs,desc)=>{const n=document.createElementNS(namespace,name);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(desc){const t=document.createElementNS(namespace,'title');t.textContent=desc;n.append(t)}svg.append(n);return n};
function fallback(routes){
 const width=svg.clientWidth||450,height=svg.clientHeight||240;
 svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.replaceChildren();
 const ps=routes.flatMap(x=>x.points);
 // Decorative grid only, never pretend to show named streets.
 add('rect',{width,height,fill:'#e4eadf'});
 for(let x=0;x<width;x+=26)add('path',{d:'M'+x+' 0v'+height,stroke:'#cbd9c8','stroke-width':.65});
 for(let y=0;y<height;y+=26)add('path',{d:'M0 '+y+'h'+width,stroke:'#cbd9c8','stroke-width':.65});
 add('path',{d:'M'+(width*.04)+' '+(height*.88)+'Q'+(width*.48)+' '+(height*.5)+' '+(width*.98)+' '+(height*.16),fill:'none',stroke:'#d4e2d4','stroke-width':25,'stroke-opacity':.55});
 if(!ps.length){
  const line='M'+(width*.18)+' '+(height*.68)+'L'+(width*.35)+' '+(height*.45)+' '+(width*.5)+' '+(height*.6)+' '+(width*.68)+' '+(height*.34)+' '+(width*.83)+' '+(height*.43);
  add('path',{d:line,fill:'none',stroke:'#73927e','stroke-width':2,'stroke-dasharray':'5 8','stroke-linecap':'round'});
  add('circle',{cx:width*.83,cy:height*.43,r:6,fill:'#fffdf4',stroke:'#73927e','stroke-width':2});
  return;
 }
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;const latFactor=Math.max(.01,Math.cos(ps[0].lat*Math.PI/180));for(const p of ps){const x=p.lng*latFactor;minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(p.lat,minY);maxY=Math.max(p.lat,maxY)}
 const scale=Math.min((width-66)/Math.max(.00025,maxX-minX),(height-76)/Math.max(.00025,maxY-minY));
 const point=p=>[width/2+(p.lng*latFactor-(maxX+minX)/2)*scale,height/2-(p.lat-(maxY+minY)/2)*scale];
 routes.forEach((r,i)=>{
  const c=theme[i%theme.length];for(const seg of pathSegments(r.points)){
   if(seg.length===1){const [cx,cy]=point(seg[0]);add('circle',{cx,cy,r:5,fill:c,stroke:'#fffaf1','stroke-width':2});continue}
   const d=seg.map(p=>point(p).map(x=>x.toFixed(1)).join(' ')).join('L');add('path',{d:'M'+d,fill:'none',stroke:'#fffaf1','stroke-width':7,'stroke-linecap':'round','stroke-linejoin':'round'});
   add('path',{d:'M'+d,fill:'none',stroke:c,'stroke-width':3.8,'stroke-linecap':'round','stroke-linejoin':'round'});
  }for(const pin of r.pins??[]){if(!r.points[pin.i])continue;const [cx,cy]=point(r.points[pin.i]);const marker=add('circle',{cx,cy,r:6,fill:'#ffcf87',stroke:'#67371c','stroke-width':2,tabindex:0,role:'button','aria-label':pin.text||'散步标记'},pin.text);marker.style.cursor='pointer';marker.addEventListener('click',()=>onPin(pin.text||'散步标记'));marker.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onPin(pin.text||'散步标记')}})}
 });
}
const key=p=>p.lng+','+p.lat;
async function convert(points){
 const unique=[...new Map(points.filter(p=>!cache.has(key(p))).map(p=>[key(p),p])).values()];
 for(let i=0;i<unique.length;i+=35){
  const chunk=unique.slice(i,i+35);
  const result=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('坐标转换超时')),8000);
   window.AMap.convertFrom(chunk.map(coords),'gps',(s,v)=>{clearTimeout(timer);s==='complete'&&v.locations?.length===chunk.length?resolve(v.locations):reject(Error('坐标转换失败'))});
  });chunk.forEach((p,index)=>cache.set(key(p),result[index]));
 }
 if(cache.size>60000){const keep=new Set(points.map(key));for(const k of cache.keys())if(!keep.has(k))cache.delete(k)}
}
async function paint(routes,fit,token){
 const usable=routes.flatMap(r=>r.points);await convert(usable);if(token!==generation||state!=='ready')return;
 const next=[];
 routes.forEach((r,index)=>{
  const color=theme[index%theme.length];for(const segment of pathSegments(r.points)){
   if(segment.length<2){next.push(new window.AMap.CircleMarker({center:cache.get(key(segment[0])),radius:5,fillColor:color,fillOpacity:1,strokeColor:'#fff',strokeWeight:2}));continue}
   next.push(new window.AMap.Polyline({path:segment.map(p=>cache.get(key(p))),strokeColor:color,strokeOpacity:.96,strokeWeight:5,strokeStyle:'solid',lineJoin:'round',lineCap:'round',showDir:false}));
  }
  for(const pin of r.pins??[]){if(!r.points[pin.i])continue;const marker=new window.AMap.CircleMarker({center:cache.get(key(r.points[pin.i])),radius:7,fillColor:'#ffcf87',fillOpacity:1,strokeColor:'#67371c',strokeWeight:2});marker.on('click',()=>onPin(pin.text||'散步标记'));next.push(marker)}
 });
 status('ready');if(overlays.length)map.remove(overlays);overlays=next;if(overlays.length){map.add(overlays);if(fit)map.setFitView(overlays,false,[45,45,35,45],17)}
}
export function renderMap(routes,fit=false){
 latest=routes;const token=++generation;
 if(state!=='ready'){box.hidden=true;svg.removeAttribute('hidden');fallback(routes);return}
 box.hidden=false;svg.setAttribute('hidden','');
 paint(routes,fit,token).catch(()=>{if(token!==generation)return;box.hidden=true;svg.removeAttribute('hidden');document.querySelector('#map-status').textContent='轨迹示意';document.querySelector('#map-note').hidden=false;document.querySelector('#map-note').textContent='高德坐标转换暂不可用';fallback(routes)});
}
window.addEventListener('resize',()=>{if(!svg.hasAttribute('hidden'))fallback(latest)});
export async function amapLink(point){
 if(!point)return null;
 try{if(state==='ready'){await convert([point]);const p=cache.get(key(point));if(p)return 'https://uri.amap.com/marker?position='+p.lng+','+p.lat+'&name=WalkWalk&coordinate=gaode&src=WalkWalk'}}catch{}
 return 'https://uri.amap.com/marker?position='+point.lng+','+point.lat+'&name=WalkWalk&coordinate=wgs84&src=WalkWalk';
}
