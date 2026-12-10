import test from 'node:test';
import assert from 'node:assert/strict';
import {meters,accepted,sumDistance,pathSegments,privacyTrim,gpx,normalizeWalk,demo} from '../core.js';
const p=(lng,at=1,accuracy=7)=>({lng,lat:31.2,at,accuracy,split:false});
test('haversine roughly 95 m per 0.001 longitude in Shanghai',()=>assert.ok(Math.abs(meters(p(121),p(121.001))-95)<1));
test('bad accuracy, jumps and jitter do not count',()=>{
 const a=p(121,1000);
 assert.equal(accepted(a,p(121.00002,8000)),false);
 assert.equal(accepted(a,p(121.00018,8000,75)),false);
 assert.equal(accepted(a,p(121.1,8000)),false);
 assert.equal(accepted(a,p(121.00018,8000)),true);
 assert.equal(accepted(a,p(121.00018,1000),true),false);
});
test('paused or lost GPS intervals are not drawn or counted',()=>{
 const points=[p(121,1000),p(121.001,12000),{...p(121.1,70000),split:true},p(121.101,82000)];
 assert.equal(pathSegments(points).length,2);
 assert.ok(sumDistance(points)<200);
 assert.equal(accepted(points[1],points[2]),true);
});
test('share trims origin and destination, including loops and short routes',()=>{
 const road=Array.from({length:17},(_,i)=>p(121+i*.0005,(i+1)*1000));
 const trimmed=privacyTrim(road);
 assert.ok(trimmed.length>1&&trimmed.length<road.length);
 assert.ok(meters(road[0],trimmed[0])>=150&&meters(road.at(-1),trimmed.at(-1))>=150);
 assert.equal(privacyTrim(road.slice(0,4)).length,0);
 const loop=[...road,...road.slice(0,-1).reverse().map((position,i)=>({...position,at:20000+i*1000}))];
 assert.ok(privacyTrim(loop).every(x=>meters(x,loop[0])>=150));
});
test('GPX never leaks track timestamps, pins or text by default',()=>{
 const w={...demo(),title:'A < B',note:'hello & bye'};
 const privateResult=gpx(w,w.points),withNote=gpx(w,w.points,true);
 assert.doesNotMatch(privateResult,/A &lt; B|hello|<time|<wpt/);
 assert.match(withNote,/A &lt; B/);
 assert.match(withNote,/hello &amp; bye/);
});
test('restored routes are validated and distance is recalculated',()=>{
 const w={...demo(),id:'550e8400-e29b-41d4-a716-446655440000',distance:8};
 assert.ok(normalizeWalk(w).distance>1000);
 assert.throws(()=>normalizeWalk({...w,points:[p(121,1000),p(121,200)]}));
});
