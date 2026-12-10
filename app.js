import {MAX_POINTS,id,clean,accepted,meters,privacyTrim,gpx,normalizeWalk,demo} from './core.js';
import * as db from './storage.js';
import {initMap,renderMap,amapLink} from './map.js';
const $=q=>document.querySelector(q), show=(q,yes)=>{$(q).hidden=!yes}, set=(q,t)=>{$(q).textContent=t};
const date=new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'}), km=v=>(v/1000).toFixed(2);
let walks=[], current=null, selected=null, activeDetail=null, editing=null, sourcePin=null, page='map', watch=null, paused=false, newPart=true, resumeHint='', wakeLock, toastTimer, confirmAction, installPrompt, ready=false, lockRelease, lockHeld=false, mapFit=true, linkSeq=0;
let tabSession=0;
const uid=()=>id();
const fmt=w=>km(w.distance)+' 公里 · '+Math.max(0,Math.round((w.endedAt-w.startedAt)/60000))+' 分钟（含暂停）';
function notify(text){const holder=document.querySelector('dialog[open]')??document.body;holder.append($('#toast'));set('#toast',text);show('#toast',true);clearTimeout(toastTimer);toastTimer=setTimeout(()=>show('#toast',false),4500)}
function modal(q){const d=$(q);if(!d.open)d.showModal()}
function hide(q){const d=$(q);if(d.open)d.close()}
function confirm(title,body,action){
 set('#confirm-title',title);set('#confirm-text',body);confirmAction=action;modal('#confirm');
}
$('#confirm-go').onclick=async()=>{const action=confirmAction;hide('#confirm');try{await action?.()}catch{notify('没能完成操作，原有数据不变。')}};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>hide('#'+b.dataset.close));
async function ownDraft(){
 if(lockHeld||!navigator.locks)return true;
 return new Promise(resolve=>{
  navigator.locks.request('walkwalk-active-draft',{ifAvailable:true},async l=>{
   if(!l){resolve(false);return}
   lockHeld=true;resolve(true);await new Promise(r=>{lockRelease=r});lockHeld=false;lockRelease=null;
  }).catch(()=>resolve(true));
 });
}
function relinquish(){lockRelease?.()}
function mapRoutes(){return current?[current]:selected?[selected]:walks}
function paintMap(fit=mapFit){
 if(page!=='map')return;
 mapFit=false;const w=current??selected, list=mapRoutes();
 renderMap(list,fit);
 set('#map-km',km(w?w.distance:walks.reduce((a,b)=>a+b.distance,0)));
 set('#map-title',w?(current?(current.endedAt?'草稿待保存':'正在漫步'):w.title):'足迹地图');
 set('#map-kicker',selected?.id==='demo'&&!current?'示例路线':current?(current.endedAt?'DRAFT':'ON THE WALK'):'THE WALK EDIT');
 set('#map-sub',current?(current.points.length+' 个定位点 · '+current.pins.length+' 处标记'):selected?(selected.id==='demo'?'试试看，示例不计入你的足迹。':date.format(selected.startedAt)):(walks.length?'已叠加 '+walks.length+' 次散步':'下一段路，由你开始。'));
 const last=(w?.points??walks[0]?.points??[]).at(-1);
 const serial=++linkSeq;
 show('#open-amap',!!last&&!current);
 if(last&&!current)amapLink(last).then(url=>{if(serial===linkSeq&&url){$('#open-amap').href=url;show('#open-amap',true)}});
 show('#start',!current||!!current.endedAt);
 show('#tracking-actions',!!current&&!current.endedAt);
 show('#demo',!current&&!walks.length);
 $('#start').disabled=!ready;
 $('#start').innerHTML=current?.endedAt?'继续写途记':'<span>↗</span> 开始散步';
 $('#pause').textContent=paused?'继续录制':'暂停';
 $('#pin').disabled=!w||!current?.points.length||paused||!!current.endedAt;
 set('#live-status',paused?(resumeHint||'已暂停，点击继续录制'):resumeHint||(!current?.points.length?'正在等待精准定位，请走到开阔处…':'记录中 · 最近定位约 ±'+Math.round(current.points.at(-1).accuracy)+' 米'));
}
function paintHistory(){
 set('#stat-count',walks.length);set('#stat-km',km(walks.reduce((a,b)=>a+b.distance,0)));set('#stat-pins',walks.reduce((a,b)=>a+b.pins.length,0));
 const parent=$('#history-list'), filtered=walks.filter(w=>!$('#filter').value||w.tag===$('#filter').value);
 parent.replaceChildren();
 if(!filtered.length){const p=document.createElement('p');p.className='empty';p.textContent=walks.length?'这个分类还没有足迹。':'还没有足迹。从一次散步开始吧。';parent.append(p);return}
 for(const w of filtered){const b=document.createElement('button');b.type='button';b.className='walk-row';
  const wrap=document.createElement('span'),title=document.createElement('strong'),body=document.createElement('small'),arrow=document.createElement('span');
  title.textContent=w.title;body.textContent=date.format(w.startedAt)+' · '+w.tag+' · '+km(w.distance)+' 公里';arrow.textContent='↗';arrow.className='row-arrow';arrow.setAttribute('aria-hidden','true');wrap.append(title,body);b.append(wrap,arrow);b.onclick=()=>openDetail(w);parent.append(b);
 }
}
function navigate(where,{preserve=false}={}){
 page=where;if(!preserve&&where==='map'&&!current)selected=null;
 $('#tab-map').toggleAttribute('aria-current',page==='map');if(page==='map')$('#tab-map').setAttribute('aria-current','page');
 $('#tab-history').toggleAttribute('aria-current',page==='history');if(page==='history')$('#tab-history').setAttribute('aria-current','page');
 show('#map-view',page==='map');show('#history-view',page==='history');
 if(page==='map')requestAnimationFrame(()=>paintMap(true));else paintHistory();
}
$('#tab-map').onclick=()=>navigate('map');
$('#tab-history').onclick=()=>navigate('history');
$('#filter').onchange=paintHistory;
$('#demo').onclick=()=>{selected=selected?.id==='demo'?null:demo();set('#demo',selected?'退出示例':'先看示例');paintMap(true)};
$('#fit').onclick=()=>{selected=null;set('#demo','先看示例');paintMap(true)};
async function requestWake(){
 if(!current||current.endedAt||paused||document.hidden||wakeLock)return;
 try{const l=await navigator.wakeLock?.request('screen');if(!l)return;if(paused||!current||current.endedAt||document.hidden){await l.release();return}wakeLock=l;l.addEventListener('release',()=>{if(wakeLock===l)wakeLock=null})}catch{}
}
function stopWatch(){
 tabSession++;if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null}
 wakeLock?.release().catch(()=>{});wakeLock=null;
}
function write(){
 if(!current)return Promise.resolve();
 return db.writeDraft(current);
}
function watchPosition(){
 if(!navigator.geolocation||!window.isSecureContext){paused=true;resumeHint='定位需要 HTTPS 和支持定位的浏览器。';paintMap();return}
 stopWatch();paused=false;newPart=true;resumeHint='';const guard=tabSession;
 watch=navigator.geolocation.watchPosition(
  ({coords:c,timestamp})=>{
   if(guard!==tabSession||paused||!current||current.endedAt||document.hidden)return;
   const p={lng:c.longitude,lat:c.latitude,accuracy:c.accuracy,at:Math.round(timestamp),split:false},prev=current.points.at(-1);
   if(Date.now()-p.at>20000||p.at<current.startedAt-2000)return;
   if(!accepted(prev,p,newPart)){
    if(!prev&&Number.isFinite(p.accuracy)&&p.accuracy>45){resumeHint='定位误差约 '+Math.round(p.accuracy)+' 米，等信号更准再记录。';paintMap()}
    return;
   }
   p.split=!prev||newPart||p.at-prev.at>50000;
   if(!p.split)current.distance+=meters(prev,p);
   current.points.push(p);newPart=false;resumeHint='';write().catch(()=>notify('轨迹草稿写入失败，请检查设备空间。'));
   paintMap(current.points.length===1);
   if(current.points.length>=MAX_POINTS){notify('已达单次轨迹上限，请保存后继续。');endWalk()}
  },
  e=>{
   if(guard!==tabSession)return;
   if(e.code===1){stopWatch();paused=true;resumeHint='未获定位权限。请开启此网站的精准定位，再点击继续。'}
   else resumeHint='暂时收不到定位，在开阔处等一等。';
   paintMap();
  },{enableHighAccuracy:true,maximumAge:0,timeout:16000});
 requestWake();paintMap();
}
document.addEventListener('visibilitychange',()=>{
 if(!current||paused||current.endedAt)return;
 if(document.hidden){stopWatch();newPart=true;write().catch(()=>{});}
 else{watchPosition();notify('已回到前台继续记录，离开期间不补画。')}
});
window.addEventListener('pagehide',stopWatch);
window.addEventListener('pageshow',e=>{if(e.persisted&&current&&!current.endedAt&&!paused)watchPosition()});
$('#start').onclick=async()=>{
 if(current?.endedAt){openEditor(current,true);return}
 if(current)return;
 if(!await ownDraft()){notify('另一个 WalkWalk 页面正在录制。');return}
 try{
  const existing=await db.readDraft();
  if(existing){current=existing;paused=true;resumeHint='草稿已恢复，点击继续录制。';paintMap(true);if(current.endedAt)openEditor(current,true);return}
  selected=null;current={id:uid(),startedAt:Date.now(),endedAt:null,title:'',tag:'散步',note:'',points:[],pins:[],distance:0};
  await write();watchPosition();
 }catch{current=null;relinquish();notify('本地存储不可用，未开始录制。');paintMap()}
};
$('#pause').onclick=()=>{
 if(!current||current.endedAt)return;
 if(paused){watchPosition();return}
 stopWatch();paused=true;newPart=true;resumeHint='';write().catch(()=>notify('草稿未能写入。'));paintMap();
};
$('#pin').onclick=()=>{
 if(!current||paused||current.endedAt)return;
 const i=current.points.length-1,p=current.points[i];
 if(!p||Date.now()-p.at>45000){notify('最近的定位太旧，等定位更新后再标记。');return}
 if(current.pins.length>=100){notify('每次散步最多可添加 100 个标记。');return}
 sourcePin={id:current.id,i};$('#pin-form').reset();modal('#pin-sheet');
};
$('#pin-form').onsubmit=async e=>{
 e.preventDefault();if(!current||current.id!==sourcePin?.id)return;
 const pin={i:sourcePin.i,text:clean(new FormData(e.target).get('label'),100)||'散步标记'};
 current.pins.push(pin);
 try{await write();hide('#pin-sheet');paintMap();notify('已在这段路上留了标记。')}catch{current.pins.pop();notify('没能保存标记，请重试。')}
};
async function endWalk(){
 if(!current||current.endedAt)return;
 stopWatch();paused=true;current.endedAt=Date.now();
 try{await write()}catch{notify('草稿写入失败，请在本页尝试保存。')}
 paintMap(true);openEditor(current,true);
}
$('#finish').onclick=endWalk;
function openEditor(w,isDraft){
 editing={isDraft,walk:w};
 $('#save-form').elements.title.value=w.title;
 $('#save-form').elements.tag.value=w.tag;
 $('#save-form').elements.note.value=w.note;
 set('#editor-title',isDraft?'记下这一程':'编辑途记');
 set('#editor-summary',fmt(w)+(w.points.length?'':' · 未获得 GPS，可保存为单独途记。'));
 show('#discard',isDraft);modal('#editor');
}
function values(){
 const f=new FormData($('#save-form'));return {title:clean(f.get('title'),48),tag:f.get('tag'),note:clean(f.get('note'),1000)};
}
$('#save-form').addEventListener('input',()=>{if(editing?.isDraft&&current?.id===editing.walk.id){Object.assign(current,values());write().catch(()=>{});}});
$('#save-form').onsubmit=async e=>{
 e.preventDefault();if(!editing)return;
 const button=e.submitter??$('#save-form button[type=submit]');button.disabled=true;
 const session=editing;
 try{
  const w=normalizeWalk({...session.walk,...values()});
  if(!w.points.length&&!w.note&&!values().title){notify('这次还没有轨迹，写个标题或途记再保存。');return}
  await db.saveWalk(w,session.isDraft);
  if(session.isDraft){current=null;relinquish()}
  hide('#editor');editing=null;await refresh();navigate('history');notify('已保存到这台设备。');
 }catch{notify('没能保存，原有草稿未删除。')}finally{button.disabled=false}
};
$('#discard').onclick=()=>confirm('放弃这次草稿？','这一程的轨迹、标记和文字不会保存。',async()=>{
 await db.clearDraft();current=null;editing=null;relinquish();hide('#editor');navigate('map');notify('草稿已放弃。');
});
function openDetail(w){
 activeDetail=w;set('#detail-title',w.title);set('#detail-meta',date.format(w.startedAt)+' · '+w.tag+' · '+fmt(w));set('#detail-note',w.note||'这次没有写途记。');
 const list=$('#detail-pins');list.replaceChildren();
 w.pins.forEach(p=>{const li=document.createElement('li');li.textContent=p.text||'散步标记';list.append(li)});
 $('#show-on-map').disabled=!w.points.length;$('#share').disabled=w.points.length<2;
 modal('#detail');
}
$('#show-on-map').onclick=()=>{if(current){notify('请先保存当前草稿，再查看其他路线。');return}selected=activeDetail;hide('#detail');navigate('map',{preserve:true});};
$('#edit').onclick=()=>{const w=activeDetail;hide('#detail');openEditor(w,false)};
$('#remove').onclick=()=>{const w=activeDetail;confirm('删除这次散步？','只会从本设备的足迹里移除，已分享到外部的文件不受影响。',async()=>{
 await db.removeWalk(w.id);if(selected?.id===w.id)selected=null;hide('#detail');await refresh();notify('已删除。');
})};
function sharePoints(){return $('#trim').checked?privacyTrim(activeDetail?.points??[]):(activeDetail?.points??[])}
function updateShare(){const points=sharePoints();$('#share-go').disabled=points.length<2;set('#share-summary',points.length<2?'保留下来的轨迹太短，无法生成文件。你可以手动关闭保护后再分享。':(points.length+' 个轨迹点 · 不含时间戳和沿途标记。'))}
$('#share').onclick=()=>{hide('#detail');$('#trim').checked=true;$('#include-note').checked=false;updateShare();modal('#share-sheet')};
$('#trim').onchange=updateShare;
function download(data,name,type){
 const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('#share-go').onclick=async()=>{
 const pending=sharePoints(), include=$('#include-note').checked;
 if(pending.length<2||!activeDetail)return;
 const data=gpx(activeDetail,pending,include), name='walkwalk-route.gpx', type='application/gpx+xml';
 const file=new File([data],name,{type});
 try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'WalkWalk 路线'});hide('#share-sheet');return}}catch(e){if(e.name==='AbortError')return}
 download(file,name,type);notify('已生成 GPX 文件。');
};
$('#settings').onclick=()=>modal('#options');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;show('#install',true)});
window.addEventListener('appinstalled',()=>{installPrompt=null;show('#install',false)});
$('#install').onclick=async()=>{if(!installPrompt)return;try{await installPrompt.prompt();await installPrompt.userChoice}catch{}installPrompt=null;show('#install',false)};
$('#backup').onclick=()=>{download(JSON.stringify({app:'WalkWalk',version:1,walks},null,1),'walkwalk-backup.json','application/json');notify('已导出已保存足迹；不包含当前草稿。')};
$('#restore').onclick=()=>$('#restore-file').click();
$('#restore-file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  if(file.size>35*1024*1024)throw Error();
  const parsed=JSON.parse(await file.text());if(parsed.app!=='WalkWalk'||parsed.version!==1||!Array.isArray(parsed.walks)||parsed.walks.length>5000)throw Error();
  const list=parsed.walks.map(normalizeWalk);if(new Set(list.map(w=>w.id)).size!==list.length)throw Error();
  const count=await db.mergeWalks(list);await refresh();notify('已导入 '+(count??0)+' 次散步；重复项未覆盖。');
 }catch{notify('无法导入这个备份；现有数据未被覆盖。')}
};
async function refresh(){walks=(await db.readAll()).sort((a,b)=>b.startedAt-a.startedAt);paintHistory();paintMap(true)}
initMap(notify);
try{
 await refresh();
 if(await ownDraft()){current=await db.readDraft();if(current){paused=true;resumeHint='已恢复草稿，点击继续录制。';paintMap(true)}else relinquish()}
 ready=true;paintMap(true);
}catch{relinquish();notify('无法打开本地存储。请退出无痕模式或检查设备空间。')}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
