# WalkWalk · 微信小程序

独立原生微信端，不套壳网页。支持前台连续定位、暂停/续录、路线与沿途标记、本机草稿、足迹日记、地图叠加和隐去首尾的微信分享路线卡片。未引入数据库，不与网页版同步，也不保证后台/锁屏继续录制。地图上画实际定位折线，不做道路吸附。

## 导入开发版

1. 微信开发者工具中导入本目录 `wechat/`，项目类型为小程序。仓库的 AppID 是游客占位符，可以用于检查页面及示例，不代表真实 AppID、定位权限或体验版。
2. 绑定自己的小程序 AppID，微信公众平台填写《小程序用户隐私保护指引》，真实披露位置信息用途、用户自主分享、本地存储及可选高德预览；按主体和服务类目申请前台定位接口 `startLocationUpdate` 与 `onLocationChange`。代码已在 `app.json` 声明。不要求后台定位。 [微信定位接口（腾讯位置服务）](https://github.com/TencentLBS/tencentmap-miniprogram-skill/blob/main/references/wx_location_api/wx.startLocationUpdate.md)
3. 微信工具真机预览（iOS 和 Android）通过后，再上传为体验版。正式上线另需微信提交审核。无需把 AppSecret 提交给 GitHub 或发到聊天。
4. 真机验证：未授权时不录制；锁屏/切走后恢复为暂停；继续后另起一段；定位差于 45 米不写入；保存草稿后重开检查；路线足够长时分享给测试账号，核对没有起终点、途记或沿途标记；短路线只能分享入口。

## 地图提供方

- 可交互轨迹采用微信原生 `map` 组件及其底图，坐标 GCJ-02，并非高德街道底图。根据[高德官方说明](https://lbs.amap.com/faq/other-interface/amap-applets/create-project/66485)，微信的原生地图与覆盖物由平台组件呈现。
- 微信云开发固定示例的部署与真机验收见 [CLOUDBASE.md](CLOUDBASE.md)。该方式不经 Cloudflare，不上传真实足迹。
- 可额外开通[高德静态路线图](https://lbs.amap.com/api/wx/guide/create-map/static-map)。`../proxy/wechat-static.js` 是可选 Cloudflare Worker，配置单独的高德 Web 服务 Key 到服务端变量 `AMAP_STATIC_KEY`，配置 Cloudflare 速率限制绑定 `WX_SNAPSHOT_LIMIT` 和账号侧调用上限，禁用请求日志/追踪，配置微信要求的 HTTPS 域名。在 `lib/config.js` 填 HTTPS URL（例路径 `/amap/snapshot`），则设置入口可用。没有部署代理或配置密钥时，入口默认隐藏。不应在开发工具中禁用域名验证后把结果当上线验收。
- 用户明确请求后才发送用于高德静态预览的简化坐标，和分享一样不含途记、标记、时间戳。服务端最多画四段；断点不连线。所有路线卡片都省略时间、标签、标题与私人途记；保存/转发卡片后无法撤回已经传出的坐标。
- 如果微信内必须全程用动态高德底图，另评估主体是否能开通 WebView 与自有 HTTPS 业务域名、审核能力，并把经授权的高德网页作为独立组件。不能用微信原生地图假装是高德。

## 验证

仓库根目录运行 `npm test`（网页版）；`cd wechat && npm test`（兼容契约、前台录制生命周期与分享逻辑）。Node 用模拟微信 API，不等价于微信工具编译、真机定位或微信审核。

首次上传与审核所需的资料见 [提审清单](RELEASE.md)。
