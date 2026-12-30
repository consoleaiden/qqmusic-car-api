# QQ 音乐车机版 API（qqmusic-car-api）

对 **QQ 音乐车机版 `com.tencent.qqmusiccar` 3.19.0.2** 的逆向 + 真机 UI 遍历抓包 + API 还原项目。
覆盖「推荐 / 我的 / 全景声 / 高品质 / 听书 / 播放页 / 搜索 / 设置 / 会员中心」各页面、各板块与按钮，
并给出 **可直接实时调用的请求层实现**（含签名算法还原）与 **全量实测报告**。

> 仅用于学习 / 互操作性研究。所有凭证、token、设备信息均不入库；请使用自己的账号与环境。

## 结果概览

| 指标 | 数值 |
| --- | --- |
| 抓包请求（两轮） | `flows_car.jsonl` 1111 + `flows_car2.jsonl` 2213 条 |
| UI 遍历动作 | 260 条（`data/ui_actions.json`） |
| 汇总 API | **116 个**（`data/apis.json`） |
| 通道分布 | car-cgi 15 / u6-musics 6 / opi-get 43 / opi-post 18 / other 29 / cdn 5 |
| 全量真打冒烟（带登录凭证） | **PASS 75 / FAIL 0 / SKIP 7 / TOTAL 82**（`data/test_report.json`） |
| 零环境依赖（匿名）可测 | **54 个接口全部 PASS**（本地测试台 `/api/selftest?anon=1`） |

七条 SKIP：`opi:fcg_music_oauth_get_accesstoken.fcg`（登录维护类，需 refresh_token，未提供则跳过）、
`opi:fcg_music_report_iot_device_info.fcg`（设备上报类，抓包未带业务参数样本）、以及 5 个写操作
（收藏/取消收藏歌曲、专辑、歌手、MV、加入歌单）—— 冒烟默认跳过避免修改账号数据，均已用最新登录态单独实测 ret=0（收藏→取消成对验证）。

## 本地测试平台（无环境依赖，零 npm 依赖）

```bash
node server.js                # 默认 http://127.0.0.1:8787
# 或 npm start / npm run dev
```

启动后**不需要任何环境变量**，直接打开 <http://127.0.0.1:8787>：

- 左侧按 4 条通道分组列出全部 82 个接口，绿色「匿名可测」= 不登录也能取到真实数据（54 个），黄色「需登录」= 需登录态/动态上下文；
- 点任意接口 → 右侧显示 **功能描述 + 注意事项 + 参数说明表**（参数名 / 类型 / 必填 / 默认值 / 说明·枚举 / 操作），
  默认模板参数已预填进参数 JSON；仅文档记录的可选参数（如 `tags`、`exclude_types`）显示绿色「+ 加入」按钮，点击即可加入请求；
  随后「发送请求」即真打上游，返回原始 JSON + 「数据浏览」树形视图 + 请求详情（含完整 URL）；
- 「匿名自测」一键跑完 54 个无环境依赖接口并用表格展示 PASS/FAIL 与耗时；
- 提供 REST 入口，方便从命令行/脚本调用：

```bash
curl -s http://127.0.0.1:8787/api/health
curl -s http://127.0.0.1:8787/api/apis                      # 接口清单（含 anon 标记）
curl -s 'http://127.0.0.1:8787/api/selftest?anon=1'         # 匿名自测，返回 PASS/FAIL 明细
curl -s -X POST http://127.0.0.1:8787/api/call \
  -H 'Content-Type: application/json' \
  -d '{"id":"opi:fcg_music_custom_search.fcg","param":{"w":"周杰伦","num":5}}'
```

平台完全自包含：`server.js` + `public/index.html` + `lib/car.js` + `lib/templates.js` + `data/apis.json`，不依赖 `scripts/` 下的抓包与冒烟脚本，也不需要 `apk-car/` 原始数据。

## 三条通道（均已实测调通）

```
车机专属模块 (music.qqmusicCar.* / music.longRadioCar.* / UniteConfig.*)
  A. carCgi : https://u6.y.qq.com/cgi-bin/musics.fcg?cgiKey=module.method&_=ts&sign=zzc…
     body = {comm(android), req_0:{module,method,param}}；15/15 模块 code=0。
     原版走 car.y.qq.com + 5B随机前缀+zlib+自定义 sign/mask 头，改走 u6+cgiKey 可免车机签名。

H5 商业/VIP 模块 (music.vipsalecgi.* / music.salecgi.* / userInfo.* / music.shortUrl.*)
  B. h5Cgi  : 同一 u6 网关，_webcgikey=Method…，comm = platform:h5, ct:23, g_tk:5381, tmp_token…
     关键：comm 缺 tmp_token → code=1000；带 tmp_token/traceid 后 6/6 code=0。

开放平台 (搜索/歌词/歌曲/专辑/歌单/最近播放/收藏/音质/AI 伴听)
  C. openApi: https://qplaycloud-quic.y.qq.com/rpc_proxy/fcgi-bin/music_open_api.fcg
     GET = query 全参数；POST = {cgi:{opi_cmd,…}, comm:{…}}；均带 x-qyopi-sign。
```

### X-QYOPI-Sign 签名（已还原，100% 校验通过）

```
X-QYOPI-Sign = hex( HMAC-SHA256( appKey, body + "&cookie=" ) )
  GET : body = 原始 query string        POST: body = 请求体 JSON 原文
  appKey = "KTnYNMZgDvPSTrdD"（车机 APK EdgeUtils.OPI_APP_KEY）
```

还原自 `com.tencent.qqmusic.commercesdk.network.okhttp.NetworkRequest.a(body, appKey)`；
对两轮抓包 316 条带签请求逐条重算，全部命中。实现见 `lib/car.js` 的 `opiSign()` / `openApi()`。

## 快速开始

```bash
export CAR_ACCESS_TOKEN='…'   # 车机开放平台 access_token（抓包得到的 auh…）
export CAR_QQMUSIC_UID='…'
export CAR_OPEN_ID='…'
export CAR_QIMEI36='…'
export CAR_DEVICE_ID='…'
export CAR_OPI_DEVICE_ID='…'

node server.js                            # 启动本地测试平台（匿名即可用）
node scripts/smoke_api.js                 # 全量真打，写 data/test_report.json
node scripts/smoke_api.js --channel opi-get
node scripts/smoke_api.js --api search
```

```js
const { carCgi, h5Cgi, openApi, car } = require('./lib/car');

await car.navTabs();                                   // 顶部导航配置
await carCgi('music.longRadioCar.LongRadioCarContent', 'GetChannelPage', { categoryId:'7', channelId:'11', page:1 });
await h5Cgi('music.vipsalecgi.CarCashierCgi', 'GetCarVipCashier', { thirdPartyChannelID:'10049404', priceOfferGroupIDs:[1000127], reportSource:'jqy_car_apk', channelFilter:1 });
await openApi('fcg_music_custom_search.fcg', { w:'周杰伦', t:0, num:10, p:1, source:0, support_dolby:0, file_format:264, max_file_type:50 });
await openApi('IotCommerceListSoundQualityInfos', {}, { body:true });   // POST + 自动签名
```

## 目录

```
server.js               本地测试平台（REST + 静态页，零 npm 依赖）
public/index.html       测试平台前端（接口列表 / 发送请求 / 数据浏览 / 自测结果）
lib/car.js              三条通道：carCgi / h5Cgi / openApi + opiSign + 便捷封装
lib/templates.js        测试平台内置参数模板（含 anon 匿名可用标记）
lib/param_docs.js       82 个接口的功能描述 + 参数文档（类型/必填/默认值/枚举/说明，共 199 个参数）
lib/zzc.js              zzc 签名与保序 JSON（JObj）
scripts/build_catalog.py  抓包 JSONL → data/apis.json + data/ui_actions.json（自动脱敏）
scripts/gen_param_docs.js  param_docs.js + templates.js + apis.json → data/param_docs.json
scripts/gen_docs.py       apis.json + param_docs.json → docs/API.md
scripts/smoke_api.js      全量真打冒烟 → data/test_report.json
data/apis.json            116 个 API（module/method/参数样例/响应字段/页面归属/anon 标记）
data/param_docs.json      82 个接口的功能描述与参数说明（测试台与 API.md 共用）
data/ui_actions.json      260 条 UI 动作 → API 映射
data/test_report.json     最后一次全量实测结果（PASS 75 / FAIL 0 / SKIP 7）
docs/API.md               完整 API 文档（架构、功能对照总表、分通道明细；每个接口含功能详述与参数表）
docs/premium_tags.md      经典专区→至臻专辑：4 组分类标签(67 项) + 按所选标签筛选专辑列表参数与实测
samples/                  脱敏后的请求/响应样例
```

## 文档导航

- `docs/API.md`：0 架构与请求格式 → 1 功能板块→API 对照总表 → 2~7 分通道接口明细（含参数样例、响应字段）
- `docs/premium_tags.md`：经典专区「至臻专辑」分类标签（奖项/年代/语种/流派）与筛选入参 `tags` 的完整对照表
- 每个接口标注来自哪个页面、哪个板块、哪个按钮（`data/ui_actions.json` 可回溯到 UI 动作）

## 已知限制

- 登录相关接口（oauth 刷新、扫码登录）不处理；测试使用已登录态抓取到的凭证，凭证不入库。
- 订单类接口（`PlaceScanOrder` / `UseScanOrder`）会生成待支付记录；`GetScanOrder` 依赖刚创建的订单 ID。
- `PollAIDJAiAssistMessageChunk` 的 `msgID` 必须取自同一次 `AIDJAiAssist` 返回的 `respMsg.msgId`（已按此实现）。
- `h5Cgi` 的 `tmp_token` 会过期；如返回 `code=1000`，用 `CAR_TMP_TOKEN` 覆盖为最新值。

## License

MIT
