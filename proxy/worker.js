// Optional Cloudflare Worker for AMap's security proxy. No location data is stored or logged here.
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get('Origin'),prefix='/_AMapService';
 if(!env.AMAP_ALLOWED_ORIGIN||!env.AMAP_SECURITY_CODE||origin!==env.AMAP_ALLOWED_ORIGIN)
  return new Response('Forbidden',{status:403});
 const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS','Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:cors});
 if(!url.pathname.startsWith(prefix+'/'))return new Response('Not found',{status:404,headers:cors});
 const path=url.pathname.slice(prefix.length), tile=/^\/(?:v3\/vts|v4\/map\/styles)(?:\/|$)/.test(path);
 if(!tile&&!/^\/(?:v3\/assistant\/coordinate\/convert|v3\/config\/district)$/.test(path))return new Response('Not found',{status:404,headers:cors});
 const upstream=path==='/v4/map/styles'?'https://webapi.amap.com':'https://restapi.amap.com';
 const target=new URL(path,upstream);
 if(target.origin!==upstream)return new Response('Forbidden',{status:403,headers:cors});
 target.search=url.search;target.searchParams.set('jscode',env.AMAP_SECURITY_CODE);
 try{
  const response=await fetch(target,{redirect:'error'});
  return new Response(response.body,{status:response.status,headers:{...cors,'Content-Type':response.headers.get('Content-Type')??'application/octet-stream'}});
 }catch{return new Response('Map service unavailable',{status:502,headers:cors})}
}};
