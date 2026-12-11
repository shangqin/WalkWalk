# 微信云开发：先验证高德示例预览
这一步只请求固定示例路线。云函数不读取客户端坐标，不使用云数据库和云存储，不影响已有的微信地图和本地足迹。Cloudflare 不参与调用。
 
1. 用微信开发者工具打开**现有** WalkWalk 项目，保留原 AppID。同步此版本的文件；若手工合并，保留 `project.config.json` 的 AppID，只增加 `cloudfunctionRoot: "cloudfunctions/"` 和打包排除项。不要用仓库的测试 AppID 覆盖现有配置。
2. 点工具栏 **云开发**，使用已关联此小程序的中国大陆云环境；没有环境时先看套餐和费用，再创建。在环境概览复制环境 ID，只填到本地 `lib/config.js` 的 `amapCloudEnv`，不要填高德 Key，也不要把私人配置提交到公开仓库。
3. 选定同一个云环境，上传并部署 `cloudfunctions/walkwalkAmap`（云端安装依赖）；如在控制台部署，选普通事件函数、入口 `index.main`、Node.js 24，函数超时设为 15 秒，不创建 HTTP 触发器。在函数设置增加环境变量：
   - `WALKWALK_APPID`：现有小程序真实 AppID。
   - `AMAP_STATIC_KEY`：已有的高德 **Web 服务** Key。只填函数环境变量，不粘到聊天、源码或截图。
4. 真机预览：打开 WalkWalk → **先看示例** → **高德静态预览 · 示例**。验收：显示带高德标识与固定路线的图片；关闭后原有微信地图照常可用。若失败，可分享弹窗中的错误码，不必截图密钥。
 
诊断：`KEY_MISSING` 检查函数的环境变量；`CALLER_NOT_ALLOWED` 检查是否真机、是否关联同一 AppID 以及函数配置；`AMAP_10001` 核对 Web 服务 Key；`AMAP_TIMEOUT` 是云函数向高德请求超时。默认不启用真实足迹的高德预览，避免测试时传输个人位置。上线前确认隐私说明、地图使用条款及调用额度。
 
[微信小程序调用云函数](https://docs.cloudbase.net/recipes/add-cloud-function-wechat-miniprogram) · [配置函数环境变量](https://docs.cloudbase.net/cloud-function/function-configuration/env) · [高德静态地图接口](https://lbs.amap.com/api/webservice/guide/api/staticmaps/)
