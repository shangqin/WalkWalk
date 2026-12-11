const assert=require('node:assert/strict');
const test=require('node:test');
const {createPreview}=require('../cloudfunctions/walkwalkAmap/preview');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO0BEX0AAAAASUVORK5CYII=','base64');
test('CloudBase uses a fixed public route and validates bytes without including any user route or credentials',async()=>{
 let calls=0;
 const preview=createPreview(async (url,options)=>{
  calls++;assert.equal(url.hostname,'restapi.amap.com');assert.equal(options.redirect,'manual');
  assert.doesNotMatch(url.toString(),/private-route/);assert.equal(url.searchParams.get('key'),'private-key');
  return new Response(png,{headers:{'content-type':'application/octet-stream'}});
 });
 assert.deepEqual(await preview({route:'private-route'},'private-key'),{ok:false,code:'DEMO_ONLY'});
 const out=await preview({demo:true,route:'private-route'},'private-key');
 assert.deepEqual(out,{ok:true,format:'png',base64:png.toString('base64')});
 assert.equal((await preview({demo:true},'private-key')).code,'TRY_LATER');assert.equal(calls,1);
});
test('High-map failures are sanitized; oversized image is refused',async()=>{
 const errors=createPreview(async()=>Response.json({infocode:'10005',info:'hidden-key'}));
 assert.deepEqual(await errors({demo:true},'unused'),{ok:false,code:'AMAP_10005'});
 const big=createPreview(async()=>new Response(new Uint8Array(400*1024)));
 assert.deepEqual(await big({demo:true},'unused'),{ok:false,code:'IMAGE_TOO_LARGE'});
});
test('Shows CloudBase image after explicit tap and deletes local preview on close',async()=>{
 const cfg=require('../lib/config');cfg.amapCloudEnv='unit-test';
 const calls=[];const removed=[];
 global.wx={
  env:{USER_DATA_PATH:'/test'},
  cloud:{init:o=>calls.push(o),callFunction:async o=>{calls.push(o);return {result:{ok:true,format:'png',base64:png.toString('base64')}}}},
  getFileSystemManager:()=>({writeFile:o=>o.success(),unlink:o=>removed.push(o.filePath)})
 };
 let definition;global.Page=d=>{definition=d};require('../pages/walk/index');
 const page={...definition,alive:true,visible:true,selected:{id:'not-a-demo'},data:structuredClone(definition.data),setData(values){Object.assign(this.data,values)}};
 try{
  await page.amapCloudDemo();assert.equal(calls.length,0);
  page.selected.id='demo';await page.amapCloudDemo();
  assert.deepEqual(calls,[{env:'unit-test',traceUser:false},{name:'walkwalkAmap',data:{demo:true}}]);
  const path=page.data.amapPath;assert.match(path,/^\/test\/walkwalk-preview-.*\.png$/);
  page.closeAmap();assert.equal(page.data.showAmap,false);assert.deepEqual(removed,[path]);
 }finally{delete global.wx;delete global.Page;cfg.amapCloudEnv=''}
});
