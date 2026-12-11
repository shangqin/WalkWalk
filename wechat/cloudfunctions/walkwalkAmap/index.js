const cloud=require('wx-server-sdk');
const {createPreview}=require('./preview');
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV});
const preview=createPreview();
exports.main=async event=>{
 const {APPID,OPENID}=cloud.getWXContext()||{};
 // No HTTP trigger. Restrict to users calling from the linked WalkWalk app.
 if (!OPENID||!APPID||APPID!==process.env.WALKWALK_APPID) return {ok:false,code:'CALLER_NOT_ALLOWED'};
 return preview(event,process.env.AMAP_STATIC_KEY);
};
