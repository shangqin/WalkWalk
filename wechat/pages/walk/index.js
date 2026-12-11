const geo=require('../../lib/geo');
const store=require('../../lib/storage');
const amapCloud=require('../../lib/amap-cloud');
const {amapSnapshotEndpoint}=require('../../lib/config');
const startCenter={lat:31.2304,lng:121.4737};
const km=distance=>(distance/1000).toFixed(2);
const time=ts=>{const d=new Date(ts);return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')};
const toast=title=>wx.showToast({title,icon:'none'});
const confirm=(title,content,callback)=>wx.showModal({title,content,success:r=>{if(r.confirm)callback()}});

Page({
 data:{tab:'map',lat:startCenter.lat,lng:startCenter.lng,lines:[],markers:[],count:0,km:'0.00',walks:[],title:'足迹地图',subtitle:'开始一次没有目的地的散步。',phase:'idle',status:'',editor:false,note:'',entryTitle:'',pin:false,pinText:'',pinReady:false,detail:false,share:false,canShareRoute:false,privacy:false,hasAmap:!!amapSnapshotEndpoint,showAmap:false,amapPath:'',amapLoading:false,amapError:'',hasAmapCloud:false},
 onLoad(){
  this.alive=true;this.visible=true;this.epoch=0;this.ready=false;this.lastPaint=0;
  if(wx.onNeedPrivacyAuthorization){
   this.privacyListener=resolve=>{if(!this.alive||!this.visible){resolve({event:'disagree'});return}this.privacyResolve=resolve;this.setData({privacy:true})};
   wx.onNeedPrivacyAuthorization(this.privacyListener);
  }
  try{this.walks=store.list();this.current=store.readDraft();this.current?this.setData({phase:this.current.endedAt?'draft':'paused',status:'已恢复草稿'}):null;this.ready=true;}
  catch(e){this.walks=[];this.setData({status:'无法读取本地存储。'})}
  this.setData({hasAmapCloud:amapCloud.ready()});this.paint(true);
 },
 onReady(){this.map=wx.createMapContext('citymap',this);this.paint(true)},
 onHide(){
  this.visible=false;this.privacyDeny();
  if(this.data.showAmap)this.closeAmap();
  if(this.data.phase==='recording'||this.data.phase==='locating'){
   this.stopGPS();this.setData({phase:'paused',status:'切离小程序已暂停；回到这里请点继续。'});
  }
 },
 onShow(){this.visible=true},
 onUnload(){
  this.onHide();this.alive=false;
  if(wx.offNeedPrivacyAuthorization&&this.privacyListener)wx.offNeedPrivacyAuthorization(this.privacyListener);
 },
 privacyAgree(){let r=this.privacyResolve;this.privacyResolve=null;this.setData({privacy:false});r&&r({event:'agree',buttonId:'privacy-agree'})},
 privacyDeny(){const r=this.privacyResolve;this.privacyResolve=null;if(this.data.privacy)this.setData({privacy:false});if(r)r({event:'disagree'})},
 privacyPolicy(){if(wx.openPrivacyContract)wx.openPrivacyContract({fail:()=>toast('隐私保护指引暂不可用')})},
 setTab(e){
  if(this.data.editor||this.data.privacy)return;
  const tab=e.currentTarget.dataset.tab;this.setData({tab},()=>this.paint(true));
 },
 first(){
  if(!this.ready||this.data.phase!=='idle')return;
  try{this.current=geo.makeWalk();store.draft(this.current);this.selected=null;this.paint(true);this.resume()}
  catch(e){this.current=null;toast('本地存储不可用，尚未开始')}
 },
 resume(){
  if(!this.current||this.current.endedAt||this.data.phase==='recording'||this.data.phase==='locating')return;
  if(!(wx.startLocationUpdate&&wx.onLocationChange&&wx.offLocationChange&&wx.stopLocationUpdate)){this.setData({phase:'paused',status:'当前微信不支持连续定位，请更新微信后重试。'});return}
  this.stopGPS();const ticket=++this.epoch;this.split=true;
  this.setData({phase:'locating',status:'正在请求精准定位…'});
  let started=false;
  const valid=()=>this.alive&&this.visible&&ticket===this.epoch;
  const failed=err=>{
   if(!valid())return;
   this.stopGPS();const msg=String(err&&err.errMsg||'');
   this.setData({phase:'paused',status:/deny|auth|permission|privacy/i.test(msg)?'没有定位授权，或当前小程序未开通定位权限。':'暂不能开启定位，请检查系统定位或小程序权限。'});
  };
  const begin=()=>{
   if(!valid()||started)return;started=true;
   this.usingGPS=true;this.geoListener=loc=>{if(valid())this.onGPS(loc)};
   wx.onLocationChange(this.geoListener);
   wx.startLocationUpdate({type:'gcj02',success:()=>{
    if(!valid()){if(!this.usingGPS)wx.stopLocationUpdate({fail:()=>{}});return}
    this.setData({phase:'recording',status:'等待可靠 GPS，请走到开阔处。'});
   },fail:failed});
  };
  if(wx.requirePrivacyAuthorize)wx.requirePrivacyAuthorize({success:begin,fail:failed});else begin();
 },
 stopGPS(){
  this.epoch++;
  if(this.geoListener&&wx.offLocationChange){wx.offLocationChange(this.geoListener);this.geoListener=null}
  if(this.usingGPS&&wx.stopLocationUpdate){this.usingGPS=false;wx.stopLocationUpdate({fail:()=>{}})}
 },
 onGPS(loc){
  if(this.data.phase!=='recording')return;
  const now=Date.now(), wasSplit=this.split, write=geo.ingest(this.current,loc,now,wasSplit);
  if(!write){if(this.current.points.length===0&&loc.accuracy>45)this.setData({status:'定位误差较大，等信号更准再记录。'});return}
  this.split=false;
  try{store.draft(this.current)}catch(e){this.pause('存储空间不足；请尝试保存草稿或清理旧足迹。');return}
  this.setData({status:'录制中 · GPS 约 ±'+Math.round(loc.accuracy)+' 米',pinReady:true});
  if(now-this.lastPaint>1800||wasSplit){this.lastPaint=now;this.paint(this.current.points.length===1)}
  if(this.current.points.length>=geo.MAX_WALK_POINTS)this.end();
 },
 pause(status){this.stopGPS();this.setData({phase:'paused',status:typeof status==='string'?status:'已暂停，继续后会另起一段。',pinReady:false});this.paint(false)},
 locationSettings(){wx.openSetting&&wx.openSetting({})},
 end(){
  if(!this.current||this.current.endedAt)return;
  this.stopGPS();
  this.current.endedAt=Date.now();try{store.draft(this.current)}catch(e){toast('草稿写入失败，请尝试直接保存。')}
  this.setData({phase:'draft',pinReady:false});this.editDraft();
 },
 editDraft(){
  if(!this.current||!this.current.endedAt)return;
  this.editing=this.current;this.setData({editor:true,detail:false,entryTitle:this.current.title,note:this.current.note});
 },
 editSaved(){
  if(!this.focus)return;
  this.editing=this.focus;this.setData({editor:true,detail:false,entryTitle:this.focus.title,note:this.focus.note});
 },
 editInput(e){const field=e.currentTarget.dataset.field;this.setData({[field]:e.detail.value});if(this.editing&&this.current&&this.editing.id===this.current.id){
   this.current[field==='entryTitle'?'title':'note']=e.detail.value;try{store.draft(this.current)}catch(e){}
  }},
 editorClose(){this.editing=null;this.setData({editor:false})},
 discard(){
  confirm('放弃草稿？','这次未保存的轨迹及途记会删除。',()=>{
   try{store.clear();this.current=null;this.editing=null;this.setData({editor:false,phase:'idle',status:''});this.paint(true)}catch(e){toast('无法删除草稿')}
  })
 },
 save(){
  if(!this.editing)return;
  const {entryTitle,note}=this.data;
  if(!this.editing.points.length&&!entryTitle.trim()&&!note.trim()){toast('没有定位，先写个标题或途记');return}
  const w={...this.editing,title:geo.clean(entryTitle,48)||'城市漫步',note:geo.clean(note,1000)};
  try{
   store.save(w);this.walks=store.list();
   if(this.current&&this.current.id===w.id){this.current=null;this.setData({phase:'idle',status:''})}
   this.editing=null;this.focus=null;this.selected=null;this.setData({editor:false,tab:'history'});this.paint(false);toast('已保存到本设备');
  }catch(e){toast('保存失败，现有草稿未删除')}
 },
 openPin(){
  const w=this.current;if(!w||w.points.length===0||this.data.phase!=='recording')return;
  const i=w.points.length-1;if(Date.now()-w.points[i].at>45000){toast('最近位置太旧，等定位更新');return}
  if(w.pins.length>=100){toast('本次只能保存 100 个标记');return}
  this.pinTarget={id:w.id,i};this.setData({pin:true,pinText:''});
 },
 pinInput(e){this.setData({pinText:e.detail.value})},
 pinClose(){this.pinTarget=null;this.setData({pin:false})},
 pinSave(){
  const w=this.current;if(!w||!this.pinTarget||w.id!==this.pinTarget.id)return;
  w.pins.push({i:this.pinTarget.i,text:geo.clean(this.data.pinText,100)||'散步标记'});
  try{store.draft(w);this.pinClose();this.paint(false);toast('已留下一处标记')}catch(e){w.pins.pop();toast('无法保存标记')}
 },
 showDemo(){
  if(this.current)return;
  this.selected=this.selected&&this.selected.id==='demo'?null:geo.demo();this.paint(true);
 },
 all(){this.selected=null;this.paint(true)},
 paint(fit){
  const routes=this.current?[this.current]:this.selected?[this.selected]:(this.walks||[]);
  const walks=(this.walks||[]).map(w=>({id:w.id,title:w.title,label:time(w.startedAt)+' · '+km(w.distance)+' 公里 · '+w.pins.length+' 处标记'}));
  let layer=this.data.tab==='map'?geo.overlays(routes):{lines:[],markers:[],fit:[]};
  const picked=this.current||this.selected;
  const last=picked&&picked.points[picked.points.length-1];
  const title=this.current?(this.current.endedAt?'草稿待保存':'正在漫步'):this.selected?this.selected.title:'足迹地图';
  const subtitle=this.current?this.current.points.length+' 个定位点 · '+this.current.pins.length+' 处标记':this.selected?(this.selected.id==='demo'?'演示路线，不会计入足迹。':time(this.selected.startedAt)):walks.length?'你的路线已叠在这张地图上。':'开始一次没有目的地的散步。';
  const distance=routes.reduce((a,w)=>a+w.distance,0);
  this.setData({...(fit&&layer.fit[0]?{lng:layer.fit[0].longitude,lat:layer.fit[0].latitude}:{}),lines:layer.lines,markers:layer.markers,title,subtitle,km:km(distance),count:walks.length,walks,centerReady:!!last,picked:!!this.selected,demoSelected:this.selected?.id==='demo'},()=>{
   if(fit&&this.data.tab==='map'){
    this.map=wx.createMapContext('citymap',this);
    if(layer.fit.length===1){const p=layer.fit[0];this.map.moveToLocation({longitude:p.longitude,latitude:p.latitude,fail:()=>{}})}
    else if(layer.fit.length>1)this.map.includePoints({points:layer.fit,padding:[52,38,45,38],fail:()=>{}});
   }
  });
 },
 openDetail(e){
  const w=(this.walks||[]).find(x=>x.id===e.currentTarget.dataset.id);if(!w)return;
  this.focus=w;this.setData({detail:true,detailTitle:w.title,detailNote:w.note||'这次没有写途记。',detailPins:w.pins,canRoute:w.points.length>0});
 },
 closeDetail(){this.setData({detail:false})},
 showRoute(){
  if(this.current){toast('请先保存当前散步');return}
  if(!this.focus||!this.focus.points.length)return;
  this.selected=this.focus;this.setData({detail:false,tab:'map'},()=>this.paint(true));
 },
 remove(){
  if(!this.focus)return;
  const id=this.focus.id;
  confirm('删除这一程？','已分享给别人的路线不会被撤回。',()=>{
   try{store.remove(id);this.walks=store.list();if(this.selected&&this.selected.id===id)this.selected=null;this.focus=null;this.setData({detail:false});this.paint(false)}catch(e){toast('删除失败')}
  });
 },
 prepareShare(){
  if(!this.focus)return;
  this.sharePayload=geo.encodeShare(this.focus);
  this.setData({detail:false,share:true,canShareRoute:!!this.sharePayload});
 },
 closeShare(){this.sharePayload='';this.setData({share:false})},
 onShareAppMessage(event){
  const route=event&&event.from==='button'&&this.data.share&&this.sharePayload;
  return route?{title:'WalkWalk · 分享一段城市足迹',path:'/pages/shared/index?r='+route}:{title:'WalkWalk · 城市散步地图',path:'/pages/walk/index'};
 },
 amapSnapshot(){
  const w=this.selected||this.focus||(!this.current&&this.walks&&this.walks[0]);
  if(!w||!amapSnapshotEndpoint){toast('尚未配置高德预览服务');return}
  // Render only a trimmed and downsampled route, sent on explicit request.
  const r=geo.encodeShare(w);if(!r){toast('隐藏起终点后轨迹太短');return}
  confirm('使用高德路线预览？','将向地图服务发送隐藏首尾后的简化坐标。',()=>{
   if(!/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9_/-]+)?$/i.test(amapSnapshotEndpoint))return;
   this.setData({showAmap:true,amapPath:amapSnapshotEndpoint+'?r='+encodeURIComponent(r)});
  });
 },
 async amapCloudDemo(){
  if(!this.alive||!this.visible||!this.selected||this.selected.id!=='demo'||this.data.showAmap)return;
  const ticket=this.amapTicket=(this.amapTicket||0)+1;
  this.setData({showAmap:true,amapPath:'',amapError:'',amapLoading:true});
  const {path,code}=await amapCloud.renderDemo();
  if(!this.alive||!this.visible||this.amapTicket!==ticket){amapCloud.remove(path);return}
  this.amapLocalPath=path;
  this.setData({amapPath:path||'',amapError:code||'',amapLoading:false});
 },
 closeAmap(){
  this.amapTicket=(this.amapTicket||0)+1;amapCloud.remove(this.amapLocalPath);this.amapLocalPath='';
  this.setData({showAmap:false,amapPath:'',amapError:'',amapLoading:false});
 },
 failAmap(){this.closeAmap();toast('高德预览暂不可用')},
 noop(){}
});
