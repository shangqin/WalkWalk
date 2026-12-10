const geo=require('../../lib/geo');
Page({
 data:{valid:false,lat:31.2304,lng:121.4737,lines:[]},
 onLoad(o){
  const points=geo.decodeShare(o.r);
  if(!points.length)return;
  const {lines,fit}=geo.overlays([{points,pins:[]}]);this.fit=fit;
  this.setData({valid:true,lat:points[0].lat,lng:points[0].lng,lines});
 },
 onReady(){if(this.data.valid&&this.fit)this.place()},
 place(){wx.createMapContext('sharedmap',this).includePoints({points:this.fit,padding:[42,35,42,35],fail:()=>{}})},
 start(){wx.reLaunch({url:'/pages/walk/index'})}
});
