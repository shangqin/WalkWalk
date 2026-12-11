const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const geo=require('../lib/geo');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const app=JSON.parse(read('app.json'));
test('all native routes exist and privacy declarations use foreground only',()=>{
 for(const page of app.pages)for(const type of ['json','js','wxml','wxss'])assert.ok(read(page+'.'+type));
 assert.deepEqual(app.requiredPrivateInfos,['startLocationUpdate','onLocationChange']);assert.equal(app.requiredBackgroundModes,undefined);
 const entry=read('pages/walk/index.wxml');assert.match(entry,/<map[^>]+polyline=/);assert.match(entry,/open-type="agreePrivacyAuthorization"/);
 assert.match(entry,/open-type="share"/);assert.match(entry,/微信内置地图/);assert.doesNotMatch(entry,/<web-view/);
 let definition;global.Page=p=>{definition=p};require('../pages/walk/index');delete global.Page;
 for(const m of entry.matchAll(/\b(?:bindtap|catchtouchmove|bindinput|binderror|bindagreeprivacyauthorization)="(\w+)"/g))assert.equal(typeof definition[m[1]],'function',m[1]);
});
test('foreground gaps do not count, inaccurate location never gets added',()=>{
 const w=geo.makeWalk(1000);
 assert.equal(geo.ingest(w,{latitude:31.2,longitude:121.2,accuracy:52},1100,true),false);
 assert.equal(geo.ingest(w,{latitude:31.2,longitude:121.2,accuracy:8},1500,true),true);
 assert.equal(geo.ingest(w,{latitude:31.2,longitude:121.2002,accuracy:8},6000,false),true);
 assert.equal(geo.ingest(w,{latitude:31.2,longitude:121.3,accuracy:7},6500,false),false);
 assert.equal(geo.ingest(w,{latitude:31.2,longitude:121.3,accuracy:7},10000,true),true);
 assert.equal(geo.pathSegments(w.points).length,2);assert.ok(w.distance>15&&w.distance<25);assert.equal(geo.overlays([w]).lines.length,1);
});
test('route card is bounded, removes endpoints and personal fields, rejects bogus routes',()=>{
 const w=geo.demo(), r=geo.encodeShare({...w,title:'不可外发',note:'私人文字'}), points=geo.decodeShare(r);
 assert.ok(r.length<=230&&points.length>=2&&points.length<=18);
 assert.ok(points.every(p=>geo.meters(p,w.points[0])>=150&&geo.meters(p,w.points.at(-1))>=150));
 assert.doesNotMatch(r,/不可外发|私人文字/);
 assert.equal(geo.encodeShare({...w,points:w.points.slice(0,2)}),'');
 assert.deepEqual(geo.decodeShare('zzzzzz.zzzzzz_0.0'),[]);assert.deepEqual(geo.decodeShare('a'.repeat(400)),[]);
});
test('under simulated WeChat APIs: privacy, record, pin, hide, resume, save and share',()=>{
 const local=new Map();let handler,privacy,def,clock=1750000000000,stops=0;
 global.wx={
  getStorageSync:k=>local.get(k),setStorageSync:(k,v)=>local.set(k,structuredClone(v)),removeStorageSync:k=>local.delete(k),
  onNeedPrivacyAuthorization:r=>{privacy=r},
  requirePrivacyAuthorize:({success,fail})=>privacy(r=>r.event==='agree'?success():fail({errMsg:'privacy denied'})),
  createMapContext:()=>({includePoints(){},moveToLocation(){}}),showToast(){},
  onLocationChange:r=>{handler=r},offLocationChange:r=>{if(handler===r)handler=null},
  startLocationUpdate:o=>{assert.equal(o.type,'gcj02');o.success()},stopLocationUpdate(){stops++}
 };
 global.Page=d=>{def=d};delete require.cache[require.resolve('../pages/walk/index')];require('../pages/walk/index');
 const pg={...def,data:structuredClone(def.data),setData(values,done){Object.assign(this.data,values);if(done)done()}};
 const realNow=Date.now;Date.now=()=>clock;
 try{
  pg.onLoad();pg.onReady();pg.first();assert.equal(pg.data.privacy,true);assert.equal(handler,undefined);
  pg.privacyAgree();assert.equal(pg.data.phase,'recording');
  for(let i=0;i<13;i++){clock+=11000;handler({longitude:121.44+i*.00038,latitude:31.22,accuracy:7})}
  pg.openPin();pg.pinInput({detail:{value:'老街书店'}});pg.pinSave();assert.equal(pg.current.pins.length,1);
  const old=handler;pg.onHide();assert.equal(pg.data.phase,'paused');old({longitude:121.4,latitude:31.22,accuracy:7});assert.equal(pg.current.points.length,13);assert.ok(stops);
  pg.onShow();pg.resume();assert.equal(pg.data.privacy,true);pg.privacyAgree();clock+=9000;handler({longitude:121.450,latitude:31.22,accuracy:7});
  assert.equal(pg.current.points.at(-1).split,true);
  pg.end();pg.editInput({currentTarget:{dataset:{field:'entryTitle'}},detail:{value:'周末小路'}});pg.save();
  assert.equal(pg.data.tab,'history');assert.equal(pg.data.walks[0].title,'周末小路');assert.ok(!local.has('ww-draft-v1'));
  pg.openDetail({currentTarget:{dataset:{id:pg.data.walks[0].id}}});pg.prepareShare();
  const card=pg.onShareAppMessage({from:'button'});assert.match(card.path,/\/pages\/shared\/index\?r=/);
  assert.doesNotMatch(card.path,/老街书店|周末小路/);assert.equal(pg.onShareAppMessage({from:'menu'}).path,'/pages/walk/index');
 }finally{Date.now=realNow;delete global.wx;delete global.Page}
});
test('optional AMap only accepts bounded routes and refuses unconfigured requests',async()=>{
 const mod=await import('../../proxy/wechat-static.js');
 const r=geo.encodeShare(geo.demo());assert.ok(mod.parseRoute(r).length);
 assert.equal(mod.parseRoute('zzzzzz.zzzzzz_0.0'),null);
 const res=await mod.default.fetch(new Request('https://example.com/amap/snapshot?r='+r),{});
 assert.equal(res.status,503);
});
test('AMap snapshot sets a bounded viewport and returns only sanitized upstream error codes',async()=>{
 const {default:worker,parseRoute,viewport}=await import('../../proxy/wechat-static.js');
 const r=geo.encodeShare(geo.demo());const map=viewport(parseRoute(r));
 assert.match(map.location,/^121\.[0-9]{5},31\.[0-9]{5}$/);
 assert.ok(Number(map.zoom)>=1&&Number(map.zoom)<=17);
 const before=global.fetch;
 global.fetch=async u=>{
  assert.equal(u.hostname,'restapi.amap.com');assert.equal(u.pathname,'/v3/staticmap');
  assert.equal(u.searchParams.get('location'),map.location);assert.equal(u.searchParams.get('zoom'),map.zoom);
  return Response.json({infocode:'10005',info:'sample unsafe diagnostic; not public',key:'never-return'});
 };
 try{
  const ans=await worker.fetch(new Request('https://example.com/amap/snapshot?r='+r),{AMAP_STATIC_KEY:'private-value',WX_SNAPSHOT_LIMIT:{limit:async()=>({success:true})}});
  assert.equal(ans.status,502);assert.equal(await ans.text(),'AMap API error 10005');assert.match(ans.headers.get('cache-control'),/no-store/);
 }finally{global.fetch=before}
});
test('AMap proxy distinguishes limiter failures, connection failures and redirects without leaking secrets',async()=>{
 const {default:worker}=await import('../../proxy/wechat-static.js');
 const req=new Request('https://example.com/amap/snapshot?r='+geo.encodeShare(geo.demo()));
 const before=global.fetch, env={AMAP_STATIC_KEY:'do-not-disclose',WX_SNAPSHOT_LIMIT:{limit:async()=>({success:true})}};
 try{
  global.fetch=async ()=>{throw new Error('do-not-disclose')};
  const limited=await worker.fetch(req,{...env,WX_SNAPSHOT_LIMIT:{limit:async()=>{throw new Error('do-not-disclose')}}});
  assert.equal(limited.status,503);assert.equal(await limited.text(),'Snapshot rate limiter unavailable');
  const unreachable=await worker.fetch(req,env);
  assert.equal(unreachable.status,502);assert.equal(await unreachable.text(),'AMap connection failed');
  global.fetch=async (_,options)=>{
   assert.equal(options.redirect,'manual');assert.equal(options.cache,'no-store');
   return new Response(null,{status:302,headers:{location:'https://other.example/?key=do-not-disclose'}});
  };
  const redirect=await worker.fetch(req,env);
  assert.equal(redirect.status,502);assert.equal(await redirect.text(),'AMap redirected (HTTP 302)');
  assert.equal(redirect.headers.get('location'),null);
 }finally{global.fetch=before}
});
