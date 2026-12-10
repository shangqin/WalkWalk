let dbPromise;
function open(){
 return dbPromise??=new Promise((resolve,reject)=>{
  const rq=indexedDB.open('walkwalk-local-v1',1);
  rq.onupgradeneeded=()=>{rq.result.createObjectStore('walks',{keyPath:'id'});rq.result.createObjectStore('draft',{keyPath:'id'})};
  rq.onsuccess=()=>resolve(rq.result);rq.onerror=()=>reject(rq.error);
 });
}
async function tx(names,mode,action){
 const db=await open();return new Promise((resolve,reject)=>{
  const transaction=db.transaction(names,mode);let result;
  transaction.oncomplete=()=>resolve(result);transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error??Error('写入中断'));
  try{action(transaction,v=>{result=v})}catch(e){transaction.abort();reject(e)}
 });
}
export const readAll=()=>tx(['walks'],'readonly',(t,set)=>{const r=t.objectStore('walks').getAll();r.onsuccess=()=>set(r.result)});
export const readDraft=()=>tx(['draft'],'readonly',(t,set)=>{const r=t.objectStore('draft').get('current');r.onsuccess=()=>set(r.result?.walk)});
export const writeDraft=walk=>tx(['draft'],'readwrite',t=>t.objectStore('draft').put({id:'current',walk}));
export const clearDraft=()=>tx(['draft'],'readwrite',t=>t.objectStore('draft').delete('current'));
export const saveWalk=(w,commitDraft)=>tx(commitDraft?['walks','draft']:['walks'],'readwrite',t=>{t.objectStore('walks').put(w);if(commitDraft)t.objectStore('draft').delete('current')});
export const removeWalk=id=>tx(['walks'],'readwrite',t=>t.objectStore('walks').delete(id));
export const mergeWalks=walks=>tx(['walks'],'readwrite',(t,set)=>{
 const s=t.objectStore('walks');let added=0;
 for(const w of walks){const r=s.get(w.id);r.onsuccess=()=>{if(!r.result){s.put(w);set(++added)}}}
});
