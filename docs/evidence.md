# 证据与脱敏样例

所有抓包原始文件（`flows_car.jsonl`、`flows_car2.jsonl`）与凭证**不在仓库内**。
本目录仅保留脱敏后的请求/响应结构样例，用于说明字段与调用形态。

## 1. 三条通道的原始请求形态（脱敏）

### A. carCgi（车机专属模块，u6 + cgiKey + zzc）

```
POST https://u6.y.qq.com/cgi-bin/musics.fcg?cgiKey=music.qqmusicCar.HomePageSvr.GetNavTabConf&_=<ts>&sign=zzc…
User-Agent: QQMusic 14090008(android 15)
Content-Type: application/json

{"comm":{"ct":"11","cv":"14090008","v":"14090008","chid":"10003505","tmeAppID":"qqmusic",
 "qq":"<uid>","authst":"<access_token>","OpenUDID":"<udid>","udid":"<udid>",…},
 "req_0":{"module":"music.qqmusicCar.HomePageSvr","method":"GetNavTabConf","param":{}}}
```

### B. h5Cgi（H5 会员/收银台 / 订单）

```
POST https://u6.y.qq.com/cgi-bin/musics.fcg?_webcgikey=GetCarVipCashier&_=<ts>&sign=zzc…
Content-Type: application/json

{"comm":{"g_tk":5381,"uin":"<masked_uin>","format":"json","inCharset":"utf-8","outCharset":"utf-8",
 "notice":0,"platform":"h5","needNewCode":1,"ct":23,"cv":0,
 "tmp_token":"<tmp_token>","traceid":"<traceid>"},
 "req_0":{"module":"music.vipsalecgi.CarCashierCgi","method":"GetCarVipCashier",
          "param":{"thirdPartyChannelID":"10049404","priceOfferGroupIDs":[1000127],
                   "reportSource":"jqy_car_apk","channelFilter":1}}}
```

### C. openApi（开放平台 GET / POST）

```
GET https://qplaycloud-quic.y.qq.com/rpc_proxy/fcgi-bin/music_open_api.fcg
    ?w=周杰伦&t=0&num=10&p=1&opi_cmd=fcg_music_custom_search.fcg
    &aes_version=1&app_id=10012&bus_cv=3190002&chid=10049404&ct=sdk_android&cv=50362
    &qqmusic_access_token=<token>&qqmusic_open_id=<open_id>&device_id=<device_id>…
X-QYOPI-Sign: <hex hmac-sha256>

POST https://qplaycloud-quic.y.qq.com/rpc_proxy/fcgi-bin/music_open_api.fcg
Content-Type: application/x-www-form-urlencoded
X-QYOPI-Sign: <hex hmac-sha256>

{"cgi":{"opi_cmd":"IotCommerceListSoundQualityInfos"},"comm":{…}}
```

## 2. 签名还原验证

`X-QYOPI-Sign = hex(HMAC-SHA256(appKey, body + "&cookie="))`，`appKey = KTnYNMZgDvPSTrdD`。
对两轮抓包共 316 条带签名的 openApi 请求逐条重算，与抓包 `x-qyopi-sign` **100% 一致**。

## 3. 实测结果

见 `data/test_report.json`：**PASS 75 / FAIL 0 / SKIP 7 / TOTAL 82**。
SKIP 两项及原因：
- `opi:fcg_music_oauth_get_accesstoken.fcg` — 登录维护（刷新 token），需 `CAR_REFRESH_TOKEN`
- `opi:fcg_music_report_iot_device_info.fcg` — 设备信息上报，抓包未带业务参数样本
- 5 个写操作（收藏/取消收藏歌曲、专辑、歌手、MV、加入歌单）— 默认跳过避免修改账号数据，已用最新登录态单独实测 ret=0（收藏→取消成对验证）
