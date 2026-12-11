const SEGS='121.44660,31.21580;121.44610,31.21450;121.44850,31.21380;121.44920,31.21500;121.45080,31.21600';
// Pilot renders a public fixture only. Never accept route coordinates from callers.
const MAX=384*1024;
function createPreview(fetchMap=globalThis.fetch,now=Date.now){
 let pending=null, retryAt=0;
 return async (event,key)=>{
  if (!event||event.demo!==true) return {ok:false,code:'DEMO_ONLY'};
  if (!key) return {ok:false,code:'KEY_MISSING'};
  if (pending) return pending;
  if (now()<retryAt) return {ok:false,code:'TRY_LATER'};
  retryAt=now()+2500;
  pending=(async()=>{
   const u=new URL('https://restapi.amap.com/v3/staticmap');
   u.search=new URLSearchParams({location:'121.44845,31.21490',zoom:'16',size:'480*360',scale:'1',paths:'7,0xB04D31,1,,:'+SEGS,key});
   try{
    const res=await fetchMap(u,{redirect:'manual',signal:AbortSignal.timeout(10000),cache:'no-store'});
    if (!res.ok||!res.body) return {ok:false,code:'AMAP_HTTP_'+res.status};
    const reader=res.body.getReader(),chunks=[];let length=0;
    while(true){
     const {value,done}=await reader.read();if(done)break;
     length+=value.byteLength;
     if(length>MAX){await reader.cancel();return {ok:false,code:'IMAGE_TOO_LARGE'}}
     chunks.push(value);
    }
    const buf=Buffer.concat(chunks),type=res.headers.get('content-type')||'';
    if (/json/i.test(type)){
     let info;try{info=String(JSON.parse(buf.toString()).infocode)}catch{}
     return {ok:false,code:/^[1-3][0-9]{4}$/.test(info||'')?'AMAP_'+info:'AMAP_BAD_RESPONSE'};
    }
    const png=buf.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'));
    const jpg=buf.length>=4&&buf[0]===255&&buf[1]===216&&buf[2]===255&&buf.at(-2)===255&&buf.at(-1)===217;
    if(!png&&!jpg)return {ok:false,code:'AMAP_NO_IMAGE'};
    return {ok:true,format:png?'png':'jpg',base64:buf.toString('base64')};
   }catch(e){return {ok:false,code:['TimeoutError','AbortError'].includes(e?.name)?'AMAP_TIMEOUT':'AMAP_UNREACHABLE'}}
  })();
  try{return await pending}finally{pending=null}
 };
}
module.exports={createPreview};
