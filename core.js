export const MAX_POINTS=48000;
export const id=()=>crypto.randomUUID();
export const clean=(s,max)=>String(s??'').normalize('NFC').trim().slice(0,max);
export function meters(a,b){
 const r=Math.PI/180, x=(b.lat-a.lat)*r,y=(b.lng-a.lng)*r;
 const h=Math.sin(x/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(y/2)**2;
 return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function accepted(previous,p,newPart=false){
 if(![p?.lat,p?.lng,p?.at,p?.accuracy].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||p.accuracy<0||p.accuracy>45) return false;
 if(!previous||newPart||p.at-previous.at>50000)return !previous||p.at>previous.at;
 const dt=(p.at-previous.at)/1000,d=meters(previous,p);
 return dt>=1 && d>=Math.max(6,Math.min(14,Math.max(p.accuracy,previous.accuracy)*.48)) && d<=Math.max(28,dt*4.5);
}
export function coords(p){return [p.lng,p.lat]}
export function pathSegments(points){
 const result=[];for(const p of points){if(!result.length||p.split)result.push([]);result.at(-1).push(p)}return result;
}
export const sumDistance=(points)=>points.reduce((out,p,i)=>out+(!i||p.split?0:meters(points[i-1],p)),0);
export function privacyTrim(points,size=150){
 const f=[],b=[];let n=0;for(let i=0;i<points.length;i++){if(i&&!points[i].split)n+=meters(points[i-1],points[i]);f.push(n)}
 n=0;for(let i=points.length-1;i>=0;i--){if(i<points.length-1&&!points[i+1].split)n+=meters(points[i],points[i+1]);b[i]=n}
 if(!points.length)return [];
 // Protect actual locations even on loops that revisit the starting block.
 const chunks=[];let chunk=[];
 for(let i=0;i<points.length;i++){const p=points[i];if(p.split&&chunk.length){chunks.push(chunk);chunk=[]}
 if(f[i]>=size&&b[i]>=size&&meters(p,points[0])>=size&&meters(p,points.at(-1))>=size)chunk.push({...p,split:!chunk.length});else if(chunk.length){chunks.push(chunk);chunk=[]}}
 if(chunk.length)chunks.push(chunk);return chunks.filter(c=>c.length>=2).flat();
}
const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[<>&"']/g,m=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[m]));
export function gpx(w,points,details=false){
 return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="WalkWalk" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>'+esc(details?w.title:'WalkWalk 城市漫步')+'</name>'+(details&&w.note?'<desc>'+esc(w.note)+'</desc>':'')+pathSegments(points).map(s=>'<trkseg>'+s.map(p=>'<trkpt lat="'+p.lat.toFixed(6)+'" lon="'+p.lng.toFixed(6)+'"></trkpt>').join('')+'</trkseg>').join('')+'</trk></gpx>';
}
export function normalizeWalk(w){
 if(!w||typeof w.id!=='string'||!/^[0-9a-f-]{36}$/i.test(w.id)||!Number.isFinite(w.startedAt)||w.startedAt<0||w.startedAt>8e12||!Number.isFinite(w.endedAt)||w.endedAt<w.startedAt||w.endedAt>8e12||!Array.isArray(w.points)||w.points.length>MAX_POINTS)throw Error('备份格式无效');
 let last=-1;
 const points=w.points.map(p=>{if(!p||![p.lat,p.lng,p.at,p.accuracy].every(Number.isFinite)||p.at<=last||p.at<0||p.at>8e12||p.accuracy<0||p.accuracy>45||Math.abs(p.lat)>90||Math.abs(p.lng)>180)throw Error('备份轨迹无效');last=p.at;return {lat:p.lat,lng:p.lng,at:p.at,accuracy:p.accuracy,split:!!p.split}});
 const pins=(Array.isArray(w.pins)?w.pins:[]).slice(0,100).filter(mark=>mark&&Number.isInteger(mark.i)&&mark.i>=0&&mark.i<points.length).map(mark=>({i:mark.i,text:clean(mark.text,100)}));
 return {id:w.id,startedAt:w.startedAt,endedAt:w.endedAt,title:clean(w.title,48)||'城市漫步',note:clean(w.note,1000),tag:['散步','探索','日常','旅行'].includes(w.tag)?w.tag:'散步',points,pins,distance:sumDistance(points)};
}
export function demo(){
 const route=[[121.4416,31.2199],[121.4432,31.2192],[121.4447,31.21848],[121.44594,31.21789],[121.44550,31.21714],[121.4448,31.21594],[121.44436,31.21522],[121.4460,31.21453],[121.44741,31.21390],[121.44811,31.21498],[121.44888,31.21620],[121.45045,31.21546],[121.45167,31.21488]];
 const startedAt=Date.parse('2026-11-21T07:02:00Z'),points=route.map(([lng,lat],i)=>({lng,lat,at:startedAt+i*110000,accuracy:9,split:i===0}));
 return {id:'demo',title:'梧桐树下的午后',tag:'探索',startedAt,endedAt:startedAt+1500000,note:'沿着街道慢慢走，意外遇到一家有大窗的咖啡馆。下次想带本书来。',points,pins:[{i:5,text:'有大窗的咖啡馆'}],distance:sumDistance(points)};
}

