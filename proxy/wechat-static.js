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
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(request.method!=='GET'||url.pathname!=='/amap/snapshot')return reply('Not found',404);
 if(!env.AMAP_STATIC_KEY||!env.WX_SNAPSHOT_LIMIT)return reply('Not configured',503);
 const segments=parseRoute(url.searchParams.get('r'));if(!segments)return reply('Invalid route',400);
 try{
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  const limit=await env.WX_SNAPSHOT_LIMIT.limit({key:ip});
  if(!limit.success)return reply('Too many requests',429);
  const upstream=new URL('https://restapi.amap.com/v3/staticmap');
  upstream.searchParams.set('size','560*430');upstream.searchParams.set('scale','1');
  upstream.searchParams.set('paths',segments.map(s=>'7,0xB04D31,1,,:'
   +s.map(p=>p.lng.toFixed(5)+','+p.lat.toFixed(5)).join(';')).join('|'));
  upstream.searchParams.set('key',env.AMAP_STATIC_KEY);
  const response=await fetch(upstream,{redirect:'error',cache:'no-store'});
  const type=response.headers.get('Content-Type')||'';
  if(!response.ok||!/^image\/(png|jpeg)(?:;|$)/i.test(type))return reply('Map unavailable',502);
  return reply(response.body,200,type);
 }catch(e){return reply('Map unavailable',502)}
}};
