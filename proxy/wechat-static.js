// Optional deployment under a dedicated HTTPS host. No AppSecret in this code.
// AMAP_STATIC_KEY must be a Web Service key; WX_SNAPSHOT_LIMIT is a binding.
const reply=(body,status,type='text/plain')=>new Response(body,{status,headers:{
 'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
}});
export function parseRoute(raw){
 if(!raw||raw.length>230||!/^[a-z0-9._~-]+$/.test(raw))return null;
 let total=0;
 const groups=raw.split('~').map(encoded=>encoded.split('_').map(v=>{
  const m=/^(-?[a-z0-9]{1,6})\.(-?[a-z0-9]{1,6})$/.exec(v);if(!m)return null;
  total++;const lat=parseInt(m[1],36)/1e5,lng=parseInt(m[2],36)/1e5;
  return Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;
 }));
 return groups.length<=6&&total<=18&&groups.every(s=>s.length>=2&&s.every(Boolean))?groups.slice(0,4):null;
}
// Keep the route comfortably inside the preview even when the upstream auto-fit
// is unavailable. AMap requires a zoom between 1 and 17.
export function viewport(segments){
 const points=segments.flat(), lat=p=>Math.max(-85,Math.min(85,p.lat));
 const center=(values)=>(Math.min(...values)+Math.max(...values))/2;
 const latitudes=points.map(lat),longitudes=points.map(p=>p.lng);
 const y=x=>Math.asinh(Math.tan(x*Math.PI/180))/(2*Math.PI);
 const ys=latitudes.map(y);
 const h=Math.max(...ys)-Math.min(...ys);
 const w=(Math.max(...longitudes)-Math.min(...longitudes))/360;
 const zoom=Math.max(1,Math.min(17,Math.floor(Math.log2(Math.min(440/(256*Math.max(w,1e-9)),310/(256*Math.max(h,1e-9)))))));
 return {location:center(longitudes).toFixed(5)+','+center(latitudes).toFixed(5),zoom:String(zoom)};
}
async function upstreamError(response,type){
 if(/json/i.test(type)){
  try{
   const record=await response.json();
   const code=String(record?.infocode??'');
   if(/^[1-3][0-9]{4}$/.test(code))return reply('AMap API error '+code,502);
  }catch{/* do not surface raw upstream content */}
 }
 return reply('AMap did not return an image (HTTP '+response.status+')',502);
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(request.method!=='GET'||url.pathname!=='/amap/snapshot')return reply('Not found',404);
 if(!env.AMAP_STATIC_KEY||!env.WX_SNAPSHOT_LIMIT)return reply('Not configured',503);
 const segments=parseRoute(url.searchParams.get('r'));if(!segments)return reply('Invalid route',400);
 const ip=request.headers.get('CF-Connecting-IP')||'unknown';
 let limit;
 try {limit=await env.WX_SNAPSHOT_LIMIT.limit({key:ip});}
 catch {return reply('Snapshot rate limiter unavailable',503);}
 if(!limit?.success)return reply('Too many requests',429);
 try{
  const upstream=new URL('https://restapi.amap.com/v3/staticmap');
  const map=viewport(segments);
  upstream.searchParams.set('location',map.location);upstream.searchParams.set('zoom',map.zoom);
  upstream.searchParams.set('size','560*430');upstream.searchParams.set('scale','1');
  upstream.searchParams.set('paths',segments.map(s=>'7,0xB04D31,1,,:'
   +s.map(p=>p.lng.toFixed(5)+','+p.lat.toFixed(5)).join(';')).join('|'));
  upstream.searchParams.set('key',env.AMAP_STATIC_KEY);
  const response=await fetch(upstream,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(response.status>=300&&response.status<400)return reply('AMap redirected (HTTP '+response.status+')',502);
  const type=response.headers.get('Content-Type')||'';
  if(!response.ok||!/^image\/(png|jpeg)(?:;|$)/i.test(type))return upstreamError(response,type);
  return reply(response.body,200,type);
 }catch(e){return reply(e?.name==='TimeoutError'||e?.name==='AbortError'?'AMap request timed out':'AMap connection failed',502)}
}};
