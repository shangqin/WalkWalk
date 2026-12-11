const {amapCloudEnv}=require('./config');
let initialized=false, serial=0;
const safeCode=value=>typeof value==='string'&&/^(?:AMAP_(?:[1-3][0-9]{4}|HTTP_[1-5][0-9]{2}|TIMEOUT|UNREACHABLE|BAD_RESPONSE|NO_IMAGE)|KEY_MISSING|CALLER_NOT_ALLOWED|TRY_LATER|IMAGE_TOO_LARGE)$/.test(value)?value:'CLOUD_CALL_FAILED';
const ready=()=>!!amapCloudEnv&&typeof wx!=='undefined'&&!!(wx.cloud&&wx.cloud.init&&wx.cloud.callFunction&&wx.getFileSystemManager&&wx.env&&wx.env.USER_DATA_PATH);
function remove(path){if(path&&wx.getFileSystemManager)wx.getFileSystemManager().unlink({filePath:path,fail:()=>{}})}
async function renderDemo(){
 if(!ready())return {code:'CLOUD_UNAVAILABLE'};
 try{
  if(!initialized){wx.cloud.init({env:amapCloudEnv,traceUser:false});initialized=true}
  const reply=await wx.cloud.callFunction({name:'walkwalkAmap',data:{demo:true}});
  const result=reply&&reply.result;
  if(!result||!result.ok)return {code:safeCode(result&&result.code)};
  if(!['png','jpg'].includes(result.format)||typeof result.base64!=='string'||result.base64.length>524288||!/^[A-Za-z0-9+/]+={0,2}$/.test(result.base64))return {code:'CLOUD_BAD_IMAGE'};
  const path=wx.env.USER_DATA_PATH+'/walkwalk-preview-'+Date.now()+'-'+(++serial)+'.'+result.format;
  await new Promise((success,fail)=>wx.getFileSystemManager().writeFile({filePath:path,data:result.base64,encoding:'base64',success,fail}));
  return {path};
 }catch{return {code:'CLOUD_CALL_FAILED'}}
}
module.exports={ready,renderDemo,remove};
