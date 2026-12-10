const INDEX='ww-index-v1',DRAFT='ww-draft-v1',key=id=>'ww-walk-v1:'+id;
function readDraft(){return wx.getStorageSync(DRAFT)||null}
function draft(w){wx.setStorageSync(DRAFT,w)}
function clear(){wx.removeStorageSync(DRAFT)}
function index(){const raw=wx.getStorageSync(INDEX);return Array.isArray(raw)?raw:[]}
function read(id){return wx.getStorageSync(key(id))||null}
function list(){return index().map(id=>read(id)).filter(Boolean).sort((a,b)=>b.startedAt-a.startedAt)}
function save(w){
 // Write diary before adding to index and only clear draft after both succeed.
 wx.setStorageSync(key(w.id),w);
 const ids=index();if(!ids.includes(w.id)){try{wx.setStorageSync(INDEX,[w.id,...ids])}catch(err){wx.removeStorageSync(key(w.id));throw err}}
 const d=readDraft();if(d&&d.id===w.id)clear();
}
function remove(id){wx.setStorageSync(INDEX,index().filter(x=>x!==id));wx.removeStorageSync(key(id))}
module.exports={readDraft,draft,clear,list,read,save,remove};
