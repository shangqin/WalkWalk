# WalkWalk 小程序 · 高德静态地图

本目录的部署只服务小程序的「高德静态预览」，不替换录制时的微信内置交互地图，也不影响 GitHub Pages 网页版。没有 AppID、AppSecret 或任何高德 Key 写入仓库。

## 部署（在自己的 Cloudflare 账号）

在仓库根目录执行：

```sh
cd proxy
npx wrangler login
npx wrangler deploy
npx wrangler secret put AMAP_STATIC_KEY
```

仅在最后一条命令提示时粘贴高德的 **Web 服务 Key**。不把 Key 写进命令参数、网页、GitHub 或聊天。首次部署若需要，按 Cloudflare 界面启用自己的 `workers.dev` 子域。此配置关闭 Worker 请求日志和预览版本网址，并启用每 IP 每分钟 12 次的速率限制；公共端点仍可能被访问，另在高德控制台限制额度、监控使用量。

记录部署输出的公开 Worker URL。在末尾加上 `/amap/snapshot` 才是小程序的配置项。

## 验收

1. 先拿不含用户轨迹的示例请求，在手机浏览器试开。应返回带轨迹的高德地图图片。如果部署平台的域名在用户网络打不开，先换成可访问的 HTTPS 域名，再检查微信域名限制，不靠关闭开发者工具的域名校验上线。
2. 在已经能运行的小程序项目中，把 `wechat/lib/config.js` 的 `amapSnapshotEndpoint` 设置为公开 **HTTPS 完整接口地址**（不要附带查询串或 Key）。重新编译并扫码预览。
3. 在首页点「先看示例 → 高德静态预览 → 确认」，验证图片。只有用户明确点击同意才会把简化、隐去首尾后的坐标发给该服务。未经验证不要用私人散步路线排查。

官方参考：[高德静态地图](https://lbs.amap.com/api/webservice/guide/api/staticmaps/) · [Cloudflare Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) · [Cloudflare Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)。

### 排查 502

新版代理只返回高德数字错误码、上游 HTTP 状态或超时提示，不返回密钥、原始错误正文或请求坐标。参见[高德错误码](https://lbs.amap.com/api/webservice/guide/tools/info/)。例如，10001 指向 Key 有效性；10005 指向 IP 白名单；10009 指向 Key 的平台类型。遇到限制先核对 Key 或服务端出口配置，不在聊天中发密钥。
