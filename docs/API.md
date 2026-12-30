# QQ 音乐车机版 API 清单

> 依据：`com.tencent.qqmusiccar 3.19.0.2`（`QQMusic 3190002(android 15)`），MuMu 模拟器 Android 15，
> 系统 CA 注入 + 全局代理 mitmproxy + iptables 阻断 QUIC；两轮 UI 遍历（见 `data/ui_actions.json`）抓包汇总。
> 抓包总量：`flows_car.jsonl` 874 条 + `flows_car2.jsonl` 340 条；本文件由 `scripts/build_catalog.py` 自动生成，勿手改。

## 0. 总体架构

```
请求                                  网关/通道                                   用途
─────────────────────────────────────────────────────────────────────────────────────────────
车机 App (ct=26, cv=3190002) ──► car.y.qq.com/cgi-bin/musics.fcg       车机专属模块 music.qqmusicCar.* / longRadioCar.*
                                    （请求 = 5B随机前缀 + zlib(JSON) + sign/mask 头）
                                    替代：u6.y.qq.com/cgi-bin/musics.fcg?cgiKey=module.method&sign=zzc…  ✅
车机 SDK/开放平台 ──────────────► qplaycloud-quic.y.qq.com/rpc_proxy/fcgi-bin/music_open_api.fcg
                                    （GET: query 全参数 + x-qyopi-sign；POST: {cgi:{opi_cmd,…},comm:{…}}）
H5 车机会员中心 ───────────────► y.qq.com/n2/m/basic/client/carvip/home/index.html
                                    → u6.y.qq.com/cgi-bin/musics.fcg?_webcgikey=…（走主版 web comm，zzc 签名）
广告/统计/升级 ────────────────► tmead.y.qq.com / ad.tencentmusic.com / stat*.y.qq.com / c6.y.qq.com
音频流 ────────────────────────► isure6-stream-xyy6.tencentmusic.com / isure6.stream.qqmusic.qq.com
```

### 0.1 车机 musics.fcg 请求格式（原版）

```json
{"comm":{"ct":26,"cv":3190002,"v":3190002,"chid":10049404,"app_id":10012,"tmeAppID":"qqmusic",
 "QIMEI36":"<redacted>","uid":"<redacted>","uin":"<redacted>","authst":"<redacted>",
 "OpenUDID":"<redacted>","udid":"<redacted>","gzip":1},
 "music.qqmusicCar.HomePageSvr.GetNavTabConf":{"module":"music.qqmusicCar.HomePageSvr","method":"GetNavTabConf","param":{}}}
```

- 请求体是 `随机 5 字节前缀 + zlib(JSON)`；必带头 `sign`（base64 32B）、`mask`、`M-Encoding: m1`、`x-sign-data-type: json`、`User-Agent: QQMusic 3190002(android 15)`。
- 任意改动 body 或去掉签名 → 网关 `code=500001` / `2000`；原样重放可成功。
- **关键结论**：同样的 `module/method/param` 改用 `https://u6.y.qq.com/cgi-bin/musics.fcg?cgiKey=module.method&_=<ts>&sign=zzc…`
  并使用主版 Android comm（`ct=11, cv=14090008, chid=10003505`）后 **全部 15 个车机模块 code=0**，无需破解车机 sign。

### 0.2 开放平台 music_open_api.fcg 两种形态

- GET：所有业务字段 + 公共参数都在 query：`opi_cmd`、`qqmusic_access_token`、`aes_version=1`、`app_id=10012`、`bus_cv=3190002`、
  `chid=10049404`、`ct=sdk_android`、`cv=50362`、`login_type=5`、`user_login_type=6`、`qqmusic_open_appid=10012`、
  `qqmusic_open_id`、`device_id`、`qimei36`、`sign_version=v3`、`timestamp`、`uid`、`tech_version`、`stream_format=1`、`client_ip` 等。
- POST：`{cgi:{opi_cmd, …业务}, comm:{…同上}}`，头 `content-type: application/x-www-form-urlencoded` + `x-qyopi-sign`。
- 响应统一信封：`{vcheck, traceId, ts, ret, sub_ret, msg, …业务字段}`；`ret=0` 成功，`ret=10203 msg=签名验证不合法` 表示缺/错签名。
- **`x-qyopi-sign` 签名已还原并 100% 验证通过**：`hex(HMAC-SHA256(appKey, body + "&cookie="))`。
  - GET：`body` = 原始 query string；POST：`body` = 请求体 JSON 原文；`appKey` = 车机 APK `EdgeUtils.OPI_APP_KEY` 的 `KTnYNMZgDvPSTrdD`。
  - 还原依据：`com.tencent.qqmusic.commercesdk.network.okhttp.NetworkRequest.a(body, appKey)`；316 条抓包校验 100% 命中；
    代码见 `lib/car.js` 的 `opiSign()` / `openApi()`，重放带签名的旧 URL 也可直接成功。
- `h5Cgi`（u6 商业/VIP H5 模块）：comm 必须携带 `tmp_token`（缺失 → `code=1000`），并可选 `traceid`。
- 说明：本文件由 `scripts/build_catalog.py` + `scripts/gen_docs.py` 自动生成；实测结果以 `data/test_report.json` 为准。

## 1. 功能板块 → API 对照总表

| 页面/板块/按钮 | API | 关键参数 | 通道 | 实测（带登录凭证）/ 匿名 |
| --- | --- | --- | --- | --- |
| 顶部导航 Tab 我的/推荐/全景声/高品质/听书（无底部导航栏） | `music.qqmusicCar.HomePageSvr/GetNavTabConf` | {} | 车机 musics.fcg | 已实测 PASS |
| 我的 → 最近播放（歌曲/专辑/歌单/有声/播客/MV） | `opi:fcg_music_custom_get_play_recently.fcg` | type=1/2/3/4/6/12 | 开放平台 GET | 已实测 PASS |
| 我的 → 我的收藏（歌曲/专辑/歌单/有声/播客/MV/歌手/5.1） | `opi:fcg_get_fav_album_list.fcg(type=0/1/2)、opi:fcg_get_long_audio_fav_list.fcg` | limit/offset/type | 开放平台 GET | 已实测 PASS |
| 我的 → 本地音乐 | `（本地扫描，无网络请求）` |  |  |  |
| 我的 → 自建歌单 | `opi:fcg_music_custom_get_songlist_self.fcg + opi:fcg_music_custom_get_songlist_detail.fcg` | dissid | 开放平台 GET | 已实测 PASS |
| 我的 → 会员中心(H5 收银台) | `music.vipsalecgi.CarCashierCgi/GetCarVipCashier 等` | 见 u6 商业接口 | u6 musics.fcg(_webcgikey) | 已实测 PASS（h5Cgi 需 tmp_token） |
| 我的 → 定制主题/装扮中心 | `music.qqmusicCar.UniteConfSvr/GetOrnamentConf` | type=0 | 车机 musics.fcg | 已实测 PASS |
| 推荐 → For You / 每日30首 / 听歌报告 / 百万收藏 / also-like | `music.qqmusicCar.HomePageSvr/GetRecmPageConfV3` | {} | 车机 musics.fcg | 已实测 PASS |
| 推荐 → 个性电台 | `opi:fcg_music_custom_individual_radio.fcg` | scene=0 | 开放平台 GET | 已实测 PASS |
| 推荐 → 疗愈/助眠 | `opi:fcg_music_custom_get_therapy_list.fcg` | {} | 开放平台 GET | 已实测 PASS |
| 推荐 → 内容专区 | `opi:fcg_music_custom_get_area.fcg` | id=660/661/565/695, types | 开放平台 GET | 已实测 PASS |
| 全景声 → 5.1 环绕声 | `music.qqmusicCar.HifiPageSvr/Get51AlbumInfo` | offset/num | 车机 musics.fcg | 已实测 PASS |
| 高品质 → 臻品母带/Hi-Res/黑胶 | `opi:IotCommerceListSoundQualityInfos + opi:GetPlayerStyleList` | id/type | 开放平台 POST | 已实测 PASS |
| 听书 → 首页/全部分类/相声小品/全部小说 | `music.longRadioCar.LongRadioCarContent/GetChannelPage、LongRadioCarModule/GetModuleContentPage` | categoryId/channelId/page/moduleId | 车机 musics.fcg | 已实测 PASS |
| 听书 → 分类+筛选+排序 | `music.longRadioCar.LongRadioCarCategoryRelationServer/getFstClsInfo、getSndClsInfo` | fst_id/snd_id/sort_type/filters | 车机 musics.fcg | 已实测 PASS |
| 听书 → 热门小说榜/飙升/新书/VIP | `music.longRadioCar.LongRadioCarToplist/LongRadioCarGetTop` | topId/subId | 车机 musics.fcg | 已实测 PASS |
| 听书 → 有声详情/播放 | `opi:fcg_music_custom_get_album_detail.fcg + opi:fcg_music_custom_get_song_info_batch.fcg` | album_id/token/begin | 开放平台 GET | 已实测 PASS |
| 播放页 → 歌词 | `opi:fcg_music_custom_get_lyric.fcg` | song_id/song_mid/qrc_no_enc=0 | 开放平台 GET | 已实测 PASS |
| 播放页 → 音质切换 | `opi:IotCommerceListSoundQualityInfos + music.vipcgi.AuthTokenCgi/GenAuthToken` | quality/blockID | 开放平台 POST/u6 | 已实测 PASS |
| 播放页 → 音效/均衡器 | `（本地播放器音效，无网络请求）` |  |  |  |
| 播放页 → 更多 → 歌手/专辑/高潮/过渡 | `music.qqmusicCar.SingerInfoSvr/GetSingerInfo；opi:fcg_music_custom_get_album_detail.fcg` | singer_mid/album_id | 车机/开放平台 | 已实测 PASS |
| 播放页 → 更多 → 播放设置/下载/桌面歌词/推荐偏好/加入歌单 | `（本地设置或无抓包写请求）` |  |  |  |
| 播放页 → 下一曲/自动切歌 | `opi:fcg_music_custom_report_play_recently.fcg、opi:fcg_music_custom_report_listening_music.fcg` | id/type/PlayList/PauseFlag | 开放平台 GET | 已实测 PASS |
| 播放页 → AI 伴听(歌词解说/TTS/对话) | `opi:GetAIDJSongText、opi:GetAiDJSongTTS、opi:AIDJAiAssist、opi:PollAIDJAiAssistMessageChunk` | songId/sessionId/text/msgID | 开放平台 POST | 已实测 PASS |
| 搜索 → 入口/热搜/联想/结果 | `opi:GetSearchEntryConf、opi:fcg_music_custom_get_hotkeylist.fcg、opi:fcg_music_custom_get_smartbox.fcg、opi:fcg_music_custom_search.fcg` | w/t(num,p,t)/mod | 开放平台 GET/POST | 已实测 PASS |
| 搜索 → 歌手索引 | `opi:fcg_music_custom_query_singer_list.fcg` | query/page/page_size | 开放平台 GET | 已实测 PASS |
| 推荐 → 排行榜（分类列表） | `opi:fcg_music_custom_get_toplist.fcg` | {} | 开放平台 GET | 已实测 PASS |
| 排行榜 → 榜单详情（热歌/飙升/新歌…） | `opi:fcg_music_custom_get_toplist_info.fcg` | top_id=26/62/27…&page=0&page_size=50 | 开放平台 GET | 已实测 PASS |
| 推荐 → 经典专区（经典推荐+至臻专辑） | `opi:GetPremiumAlbumList（标签+专辑）、opi:GetAlgorithmPlConf(placeholder=aiPlayList)` | pageIndex/pageSize/order | 开放平台 POST | 已实测 PASS |
| 经典专区 → 至臻专辑 分类标签（奖项/年代/语种/流派） | `opi:GetPremiumAlbumList 返回的 tags（4 组：奖项25项/年代8项/语种7项/流派27项，格式 tagId:tagName / subTags[].tagId）` | pageIndex=0&pageSize=20&order=0 | 开放平台 POST | 已实测 PASS |
| 经典专区 → 至臻专辑 按所选标签筛选专辑列表 | `opi:GetPremiumAlbumList 传 tags 数组，元素格式「分类id:子标签id」如 ["6:11"]（格莱美）/ ["6:11","53:919"]（格莱美+00年代）/ ["53:920"]（10年代）` | pageIndex&pageSize&order(0默认/1最新/2最热)&tags | 开放平台 POST | 已实测 PASS |
| 推荐 → 分类歌单（全部歌单分类） | `opi:fcg_music_custom_get_songlist_meta.fcg(cmd=1 全部分类 / cmd=2 分类下歌单)；opi:GetSquareTab；opi:fcg_music_custom_get_songlist_square.fcg` | category_id=100823/59…&cmd=1/2&size&page | 开放平台 GET/POST | 已实测 PASS |
| 歌手 → 歌手列表/分类 | `opi:fcg_music_custom_get_singer_list.fcg（area 地区/genre 流派/index 首字母/type/page_num）` | area=-100&genre=-100&index=hot&type=-100 | 开放平台 GET | 已实测 PASS |
| 歌手 → 歌手详情（歌曲列表） | `opi:fcg_music_custom_get_singer_info.fcg（songlist/song_sum/fav_state）、opi:GetSingerSecondPageTopFromOPI` | singer_mid=0025NhlN2yWrP4&num_per_page=100 | 开放平台 GET/POST | 已实测 PASS |
| 歌手 → 歌手专辑列表 | `opi:fcg_music_custom_get_singer_album.fcg` | singer_mid&page_index&num_per_page | 开放平台 GET | 已实测 PASS |
| 搜索 → 搜索联想 | `opi:fcg_music_custom_get_smartbox.fcg` | w=周杰伦 | 开放平台 GET | 已实测 PASS |
| 收藏/取消收藏 歌曲 | `opi:fcg_music_custom_oper_song_of_mylike_songlist.fcg` | cmd=1 收藏/2 取消&song_ids | 开放平台 GET | 已实测 PASS（需登录） |
| 收藏/取消收藏 专辑 | `opi:fcg_fav_album_opt.fcg` | cmd=1 收藏/2 取消&albumIds | 开放平台 GET | 已实测 PASS（需登录） |
| 收藏/取消收藏 歌手（关注） | `opi:fcg_music_custom_fav_singer.fcg；列表 opi:fcg_music_custom_get_fav_singerlist.fcg` | cmd=1 关注/2 取消&singer_ids | 开放平台 GET | 已实测 PASS（需登录） |
| 加入歌单/从歌单移除 | `opi:fcg_music_custom_oper_song_of_songlist.fcg` | cmd=1 加入/2 移除&song_ids&dissid | 开放平台 GET | 已实测 PASS（需登录） |
| 收藏/取消收藏 歌单 | `opi:fcg_music_custom_oper_songlist_square.fcg` | cmd=1 收藏/2 取消&dissid；cmd=3 广场列表 | 开放平台 GET | 已实测 PASS（需登录） |
| MV → 榜单/详情播放/收藏 | `opi:fcg_music_custom_get_mv_toplist.fcg、opi:fcg_music_custom_get_mv_info.fcg、opi:fcg_music_custom_fav_mv.fcg（cmd=0 收藏/1 取消）、opi:fcg_music_custom_list_my_fav_mvs.fcg` | mv_vid=t0013t82hr3&format=264&maxFileType=50；list=vid | 开放平台 GET | 已实测 PASS |
| 设置 → 音质/音效/装扮/更新 | `opi:IotCommerceListSoundQualityInfos、opi:GetPlayerStyleList、host:c6.y.qq.com/upgrade/fcgi-bin/fcg_unite_update` |  | 开放平台/u6 | 已实测 PASS |
| 全局 → 首页配置 | `music.qqmusicCar.UniteConfSvr/GetUniteConfV3、GetTextConf` | {} | 车机 musics.fcg | 已实测 PASS |
| 全局 → 统一配置(收拾台) | `UniteConfig.UniteConfigRead/GetUniteConfig` | timestamp/ct/cv | 车机 musics.fcg | 已实测 PASS |
| 全局 → 广告 | `music.qqmusicCar.AdvertConfSvr/GetAdvertConf；tmead.y.qq.com/maproxy/getAd/getPbCompressAd` |  |  |  |

## 2. 车机 musics.fcg 专属模块（car.y.qq.com → 可经 u6 cgiKey+zzc 调用）（15 个）

### 全局

#### `UniteConfig.UniteConfigRead/GetUniteConfig`

- 功能：统一配置(主题/装扮/活动)
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- module：`UniteConfig.UniteConfigRead`　method：`GetUniteConfig`
- 请求参数样例（已脱敏）：
  ```json
  {"timestamp": "1798536701000", "ct": 26, "cv": 3190002}
  {"timestamp": "1798536701000", "ct": 26, "cv": 3190002}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`UniteConfig.UniteConfigRead.GetUniteConfig`
  - data 内字段：`code`、`config`、`timestamp`

#### `music.qqmusicCar.HomePageSvr/GetNavTabConf`

- 功能：顶部导航 Tab 配置(我的/推荐/全景声/高品质/听书)
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：4 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.HomePageSvr`　method：`GetNavTabConf`
- 请求参数样例（已脱敏）：
  ```json
  {}
  {}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.HomePageSvr.GetNavTabConf`
  - data 内字段：`errMsg`、`naviList`

#### `music.qqmusicCar.UniteConfSvr/GetTextConf`

- 功能：文案配置
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.UniteConfSvr`　method：`GetTextConf`
- 请求参数样例（已脱敏）：
  ```json
  {}
  {}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.UniteConfSvr.GetTextConf`
  - data 内字段：`errMsg`、`texts`

#### `music.qqmusicCar.UniteConfSvr/GetUniteConfV3`

- 功能：统一配置 V3
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.UniteConfSvr`　method：`GetUniteConfV3`
- 请求参数样例（已脱敏）：
  ```json
  {}
  {}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.UniteConfSvr.GetUniteConfV3`
  - data 内字段：`errMsg`、`globalSwitchConfs`、`settingPageConfs`、`globalPopBoxConfs`、`flowControlConf`、`globalFileConfs`

### 全景声

#### `music.qqmusicCar.HifiPageSvr/Get51AlbumInfo`

- 功能：5.1 环绕声专辑
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：8 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.HifiPageSvr`　method：`Get51AlbumInfo`
- 请求参数样例（已脱敏）：
  ```json
  {"offset": 0, "num": 20}
  {"offset": 0, "num": 20}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.HifiPageSvr.Get51AlbumInfo`
  - data 内字段：`errMsg`、`info`、`timestamp`、`total`、`hasMore`

### 听书

#### `music.longRadioCar.LongRadioCarCategoryRelationServer/getFstClsInfo`

- 功能：全部分类→一级分类
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：2 次　匿名可测：是（无需登录即可取数）
- module：`music.longRadioCar.LongRadioCarCategoryRelationServer`　method：`getFstClsInfo`
- 请求参数样例（已脱敏）：
  ```json
  {}
  {}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.longRadioCar.LongRadioCarCategoryRelationServer.getFstClsInfo`
  - data 内字段：`v_fst`、`msg`

#### `music.longRadioCar.LongRadioCarCategoryRelationServer/getSndClsInfo`

- 功能：分类列表(玄幻/悬疑推理/全部小说)+ 筛选/排序(付费方式/热门/最新)
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：14 次　匿名可测：是（无需登录即可取数）
- module：`music.longRadioCar.LongRadioCarCategoryRelationServer`　method：`getSndClsInfo`
- 请求参数样例（已脱敏）：
  ```json
  {"fst_id": 1198, "snd_id": 1203, "sort_type": 5, "begin": 0, "number": 20, "filters": [{"id": -1, "title": "全部", "tjreport": "", "type": 0, "typeName": "付费方式"}]}
  {"fst_id": 1198, "snd_id": 1203, "sort_type": 5, "begin": 20, "number": 20, "filters": [{"id": -1, "title": "全部", "tjreport": "", "type": 0, "typeName": "付费方式"}]}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.longRadioCar.LongRadioCarCategoryRelationServer.getSndClsInfo`
  - data 内字段：`total`、`msg`、`radioList`、`v_filter`、`v_snd`、`title`、`abt`、`hasMore`、`nextBegin`

#### `music.longRadioCar.LongRadioCarContent/GetChannelPage`

- 功能：听书首页 v_shelf(全部分类/相声小品/全部小说/最近播放/热门小说榜)
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：4 次　匿名可测：是（无需登录即可取数）
- module：`music.longRadioCar.LongRadioCarContent`　method：`GetChannelPage`
- 请求参数样例（已脱敏）：
  ```json
  {"categoryId": "7", "channelId": "11", "page": 1}
  {"categoryId": "7", "channelId": "11", "moduleIds": ["134_144_5"], "page": 1}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.longRadioCar.LongRadioCarContent.GetChannelPage`
  - data 内字段：`v_shelf`、`channelId`、`channelIndex`、`channelName`、`fromId`、`channelList`、`load_mark`、`page`、`title`、`userPreference`

#### `music.longRadioCar.LongRadioCarModule/GetModuleContentPage`

- 功能：模块内容页(相声小品)
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：2 次　匿名可测：是（无需登录即可取数）
- module：`music.longRadioCar.LongRadioCarModule`　method：`GetModuleContentPage`
- 请求参数样例（已脱敏）：
  ```json
  {"moduleId": 142, "page": 1}
  {"moduleId": 142, "page": 1}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.longRadioCar.LongRadioCarModule.GetModuleContentPage`
  - data 内字段：`contentList`、`ext`、`nextPage`、`hasMore`、`title`

#### `music.longRadioCar.LongRadioCarToplist/LongRadioCarGetTop`

- 功能：热门小说榜/飙升榜/新书榜/VIP 榜
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：4 次　匿名可测：是（无需登录即可取数）
- module：`music.longRadioCar.LongRadioCarToplist`　method：`LongRadioCarGetTop`
- 请求参数样例（已脱敏）：
  ```json
  {"topId": 4013, "subId": 1198}
  {"topId": 4015, "subId": -1}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.longRadioCar.LongRadioCarToplist.LongRadioCarGetTop`
  - data 内字段：`topList`、`navList`

### 我的

#### `music.qqmusicCar.MinePageSvr/GetMineConfV3`

- 功能：我的页配置(最近播放/我的收藏/本地音乐/自建歌单/会员中心/定制主题)
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：6 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.MinePageSvr`　method：`GetMineConfV3`
- 请求参数样例（已脱敏）：
  ```json
  {}
  {}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.MinePageSvr.GetMineConfV3`
  - data 内字段：`errMsg`、`show_sku_type`、`gap_day`、`more_package_url`、`guide_text`、`guide_jump_url`、`button_text`、`button_jump_url`、`guide_pics`

#### `music.qqmusicCar.UniteConfSvr/GetOrnamentConf`

- 功能：装扮中心/播放器样式
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.UniteConfSvr`　method：`GetOrnamentConf`
- 请求参数样例（已脱敏）：
  ```json
  {"type": 0}
  {"type": 0}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.UniteConfSvr.GetOrnamentConf`
  - data 内字段：`errMsg`、`ornament_conf`

### 推荐

#### `music.qqmusicCar.HomePageSvr/GetRecmPageConfV3`

- 功能：首页推荐卡片配置(For You/每日30首/听歌报告/百万收藏)
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：9 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.HomePageSvr`　method：`GetRecmPageConfV3`
- 请求参数样例（已脱敏）：
  ```json
  {}
  {}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.HomePageSvr.GetRecmPageConfV3`
  - data 内字段：`errMsg`、`freeModeConf`、`topRecmList`、`midRecmList`、`bottomRecmList`、`themedPlayList`、`recModeList`

### 推荐/首页

#### `music.qqmusicCar.AdvertConfSvr/GetAdvertConf`

- 功能：广告位配置
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.AdvertConfSvr`　method：`GetAdvertConf`
- 请求参数样例（已脱敏）：
  ```json
  {}
  {}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.AdvertConfSvr.GetAdvertConf`
  - data 内字段：`timestamp`、`infos`、`errMsg`

### 歌手页

#### `music.qqmusicCar.SingerInfoSvr/GetSingerInfo`

- 功能：播放页更多→歌手
- 宿主：`car.y.qq.com`　通道：`car-cgi`　抓包出现：2 次　匿名可测：是（无需登录即可取数）
- module：`music.qqmusicCar.SingerInfoSvr`　method：`GetSingerInfo`
- 请求参数样例（已脱敏）：
  ```json
  {"singer_mid": "004Nd1Ks0sVf8b"}
  {"singer_mid": "0025NhlN2yWrP4"}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`music.qqmusicCar.SingerInfoSvr.GetSingerInfo`
  - data 内字段：`errMsg`、`singer`、`album_num`、`concern_num`、`concern_status`

## 3. u6 商业/VIP 模块（原版 car.y.qq.com 之外另有 u6 通道）（6 个）

### 全局

#### `userInfo.BaseUserInfoServer/get_user_baseinfo_v2`

- 功能：基础用户信息
- 宿主：`u6.y.qq.com`　通道：`u6-musics`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- module：`userInfo.BaseUserInfoServer`　method：`get_user_baseinfo_v2`
- 请求参数样例（已脱敏）：
  ```json
  {"euin": "<REDACTED>"}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`req_0`
  - data 内字段：`code`、`map_userinfo`、`map_celebrity_info`

### 我的→会员中心(H5)

#### `music.salecgi.ScanOrderCgi/GetScanOrder`

- 功能：查询扫码订单
- 宿主：`u6.y.qq.com`　通道：`u6-musics`　抓包出现：43 次　匿名可测：是（无需登录即可取数）
- module：`music.salecgi.ScanOrderCgi`　method：`GetScanOrder`
- 请求参数样例（已脱敏）：
  ```json
  {"scanOrderID": "202612304652597927762"}
  {"scanOrderID": "202612304652597927762"}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`req_0`
  - data 内字段：`order`

#### `music.salecgi.ScanOrderCgi/GetScanOrderState`

- 功能：轮询订单状态
- 宿主：`u6.y.qq.com`　通道：`u6-musics`　抓包出现：43 次　匿名可测：是（无需登录即可取数）
- module：`music.salecgi.ScanOrderCgi`　method：`GetScanOrderState`
- 请求参数样例（已脱敏）：
  ```json
  {"scanOrderID": "202612304652597927762"}
  {"scanOrderID": "202612304652597927762"}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`req_0`
  - data 内字段：`state`、`scanned`、`orderID`

#### `music.salecgi.ScanOrderCgi/PlaceScanOrder`

- 功能：扫码下单
- 宿主：`u6.y.qq.com`　通道：`u6-musics`　抓包出现：6 次　匿名可测：是（无需登录即可取数）
- module：`music.salecgi.ScanOrderCgi`　method：`PlaceScanOrder`
- 请求参数样例（已脱敏）：
  ```json
  {"offerID": "car_hhlz_1328362", "activityIDs": [], "businessType": 2, "extra": {"carChannelID": "10049404", "timestamp": "1798597840", "sign": "<REDACTED>", "after_payment": "{}", "platform": "1"}}
  {"offerID": "car_hhlz_1328362", "activityIDs": [], "businessType": 2, "extra": {"carChannelID": "10049404", "timestamp": "1798598456", "sign": "<REDACTED>", "after_payment": "{}", "platform": "1"}}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`req_0`、`req_1`
  - data 内字段：`scanOrderID`

#### `music.shortUrl.sUrl/LongToShort`

- 功能：长链转短链
- 宿主：`u6.y.qq.com`　通道：`u6-musics`　抓包出现：6 次　匿名可测：是（无需登录即可取数）
- module：`music.shortUrl.sUrl`　method：`LongToShort`
- 请求参数样例（已脱敏）：
  ```json
  {"longUrl": "https://y.qq.com/m/basic…<TRUNC>", "token": "<REDACTED>", "expire": 864000, "needQRCode": 1, "qrParam": {"size": 150, "margin": 1, "format": 1}}
  {"longUrl": "https://y.qq.com/m/basic…<TRUNC>", "token": "<REDACTED>", "expire": 864000, "needQRCode": 1, "qrParam": {"size": 150, "margin": 1, "format": 1}}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`req_0`
  - data 内字段：`shortUrl`、`QRCode`、`msg`

#### `music.vipsalecgi.CarCashierCgi/GetCarVipCashier`

- 功能：车机会员收银台
- 宿主：`u6.y.qq.com`　通道：`u6-musics`　抓包出现：6 次　匿名可测：是（无需登录即可取数）
- module：`music.vipsalecgi.CarCashierCgi`　method：`GetCarVipCashier`
- 请求参数样例（已脱敏）：
  ```json
  {"thirdPartyChannelID": "10049404", "priceOfferGroupIDs": [1000126, 1000127, 1000376, 1000380], "reportSource": "jqy_car_apk", "channelFilter": 1}
  {"thirdPartyChannelID": "10049404", "priceOfferGroupIDs": [1000126, 1000127], "reportSource": "jqy_car_apk", "channelFilter": 1}
  ```
- 响应字段（ret=0）：`code`、`ts`、`start_ts`、`traceid`、`req_0`、`req_1`、`req_2`、`req_3`、`req_4`、`req_5`
  - data 内字段：`cashier`、`banners`、`channelID`、`priorities`、`extra`

## 4. 开放平台 music_open_api.fcg（GET 查询类）（43 个）

### MV

#### `opi:fcg_music_custom_fav_mv.fcg`

- 功能：收藏/取消收藏 MV(cmd=0 收藏 / cmd=1 取消收藏, list=vid)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：2 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_fav_mv.fcg`
- query 参数（27）：`cmd`, `idType`, `list`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`cmd=0`；`idType=0`；`list=t0013t82hr3`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`

#### `opi:fcg_music_custom_get_mv_toplist.fcg`

- 功能：MV 榜单列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：是（无需登录即可取数）
- module：`None`　method：`GET`
- opi_cmd：`fcg_music_custom_get_mv_toplist.fcg`
- 请求参数样例（已脱敏）：
  ```json
  null
  ```
- query 参数（4）：`format`, `maxFileType`, `mv_vid`, `dolby`
- 业务参数：`format=`；`maxFileType=`；`mv_vid=`；`dolby=`
- 响应字段（ret=0）：`data`、`mv_list`

### MV→播放页

#### `opi:fcg_music_custom_get_mv_info.fcg`

- 功能：MV 详情与播放地址(mv_list: 蓝光/HQ/超清/标清 URL)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：2 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_mv_info.fcg`
- query 参数（28）：`format`, `maxFileType`, `mv_vid`, `dolby`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`format=264`；`maxFileType=50`；`mv_vid=t0013t82hr3`；`dolby=0`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`mv_list`

### 专辑

#### `opi:fcg_fav_album_opt.fcg`

- 功能：收藏/取消收藏专辑(cmd=1 收藏 / cmd=2 取消, albumIds)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_fav_album_opt.fcg`
- query 参数（26）：`albumIds`, `cmd`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`albumIds=1853998`；`cmd=2`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`failedAlbumIds`、`failedAlbumMids`、`msg`、`ret`、`sub_ret`

### 专辑页/听书详情/有声详情

#### `opi:fcg_music_custom_get_album_detail.fcg`

- 功能：专辑/有声书详情
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：51 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_album_detail.fcg`
- query 参数（35）：`album_id`, `album_mid`, `extr_info_key`, `fav_state`, `page`, `size`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`, `begin`, `begin_song_id`, `sort_conf`, `token`, `sort_by`
- 业务参数：`album_id=13210184`；`album_mid=`；`extr_info_key=<REDACTED>`；`fav_state=1`；`page=0`；`size=1`；`begin=0`；`begin_song_id=270384124`；`sort_conf=2`；`token=<REDACTED>`；`sort_by=-3`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`album_id`、`album_mid`、`album_name`、`album_trans_name`、`company_id`、`company_name`、`total_num`、`album_pic`、`album_pic_150x150`、`album_pic_300x300`、`album_pic_500x500`、`album_desc`、`public_time`、`singers`

### 全局

#### `opi:fcg_music_get_cdn_config.fcg`

- 功能：CDN 域名配置
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：8 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_get_cdn_config.fcg`
- query 参数（28）：`guid`, `use_new_domain`, `protocol`, `use_ipv6`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`guid=<REDACTED>`；`use_new_domain=1`；`protocol=1`；`use_ipv6=<REDACTED>`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`cdnConfig`

#### `opi:fcg_music_get_ocs_config.fcg`

- 功能：OCS/配置下发
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：2 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_get_ocs_config.fcg`
- query 参数（24）：`opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`vipProfit`、`vipIcon`、`clientParams`、`atmosConfig`、`excellentConfig`、`volume`、`soundEffectinfos`、`customSoundEffects`、`blockVoiceInfos`、`masterTapeConfig`、`appClientParams`、`sqLiteConfig`、`picRegReplaceConfig`、`multiTracksEffect`

#### `opi:fcg_music_report_iot_device_info.fcg`

- 功能：上报 IoT 设备信息
- 宿主：`qplaycloud.y.qq.com`　通道：`opi-get`　抓包出现：3 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_report_iot_device_info.fcg`
- query 参数（7）：`app_id`, `deviceInfo`, `device_id`, `opi_cmd`, `sign_version`, `timestamp`, `sign`
- 业务参数：`deviceInfo={"androidrom":"PD2344","…<TRUNC>`；`sign=<REDACTED>`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`modelscore`、`level`、`method`、`credibility`

### 全局(登录)

#### `opi:fcg_music_oauth_get_accesstoken.fcg`

- 功能：刷新开放平台 access_token
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：6 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_oauth_get_accesstoken.fcg`
- query 参数（25）：`cmd`, `qqmusic_refresh_token`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`cmd=refreshToken`；`qqmusic_refresh_token=<REDACTED>`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`encryptString`

### 分类歌单

#### `opi:fcg_music_custom_get_category_page.fcg`

- 功能：内容分类页(儿童/听书/播客，匿名可用)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：是（无需登录即可取数）
- module：`None`　method：`GET`
- opi_cmd：`fcg_music_custom_get_category_page.fcg`
- 请求参数样例（已脱敏）：
  ```json
  null
  ```
- 响应字段（ret=0）：`data`、`categorys`

#### `opi:fcg_music_custom_get_songlist_meta.fcg`

- 功能：cmd=1 歌单全部分类(推荐/热门/主题/场景/心情/年代/流派/语种)；cmd=2 某分类下歌单列表(category_id)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：6 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_songlist_meta.fcg`
- query 参数（28）：`category_id`, `cmd`, `size`, `page`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`category_id=100823`；`cmd=2`；`size=20`；`page=0`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`diss_info`、`has_more`

#### `opi:fcg_music_custom_get_songlist_square.fcg`

- 功能：歌单广场列表(匿名可用)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：是（无需登录即可取数）
- module：`None`　method：`GET`
- opi_cmd：`fcg_music_custom_get_songlist_square.fcg`
- 请求参数样例（已脱敏）：
  ```json
  null
  ```
- 响应字段（ret=0）：`data`、`diss_info`、`has_more`

#### `opi:fcg_music_get_scene_songlist_category.fcg`

- 功能：场景歌单分类(心情等，匿名可用)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：是（无需登录即可取数）
- module：`None`　method：`GET`
- opi_cmd：`fcg_music_get_scene_songlist_category.fcg`
- 请求参数样例（已脱敏）：
  ```json
  null
  ```
- 响应字段（ret=0）：`data`、`group_list`

### 我的

#### `opi:fcg_music_custom_buy_record.fcg`

- 功能：购买记录
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：3 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_buy_record.fcg`
- query 参数（26）：`pageToken`, `tag`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`pageToken=<REDACTED>`；`tag=1`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`nextPageToken`、`total`、`pageNum`、`albums`、`songs`、`books`

#### `opi:fcg_music_custom_get_songlist_self.fcg`

- 功能：自建歌单列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：3 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_get_songlist_self.fcg`
- query 参数（24）：`opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`data`

#### `opi:fcg_music_custom_oper_songlist_square.fcg`

- 功能：歌单广场操作(cmd=3 广场列表 / cmd=1 收藏歌单 / cmd=2 取消收藏歌单)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：4 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_oper_songlist_square.fcg`
- query 参数（26）：`cmd`, `dissid`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`cmd=3`；`dissid=<REDACTED>`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`order_list`

### 我的/会员

#### `opi:fcg_music_rpc_green_vip_info.fcg`

- 功能：绿钻会员信息
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：9 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_rpc_green_vip_info.fcg`
- query 参数（25）：`need_acct_info`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`need_acct_info=1`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`green_vip_flag`、`year_green_vip_flag`、`green_vip_start_time`、`green_vip_end_time`、`super_green_vip_flag`、`super_green_vip_start_time`、`super_green_vip_end_time`、`eight_flag`、`twelve_flag`、`eight_start_time`、`eight_end_time`、`twelve_start_time`、`twelve_end_time`、`huge_vip_start_time`

### 我的收藏→MV

#### `opi:fcg_music_custom_list_my_fav_mvs.fcg`

- 功能：收藏的 MV 列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- module：`None`　method：`GET`
- opi_cmd：`fcg_music_custom_list_my_fav_mvs.fcg`
- 请求参数样例（已脱敏）：
  ```json
  null
  ```
- query 参数（2）：`page`, `size`
- 业务参数：`page=`；`size=`
- 响应字段（ret=0）：`data`、`total`、`mv_list`

### 我的收藏→专辑

#### `opi:fcg_get_fav_album_list.fcg`

- 功能：收藏专辑列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：10 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_get_fav_album_list.fcg`
- query 参数（27）：`limit`, `offset`, `type`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`limit=200`；`offset=0`；`type=2`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`albums`、`hasMore`、`msg`、`ret`、`sub_ret`、`total`

### 我的收藏→有声

#### `opi:fcg_get_long_audio_fav_list.fcg`

- 功能：收藏有声列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_get_long_audio_fav_list.fcg`
- query 参数（27）：`limit`, `offset`, `type`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`limit=500`；`offset=0`；`type=2`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`hasMore`、`msg`、`ret`、`sub_ret`、`total`

### 我的收藏→歌手

#### `opi:fcg_music_custom_get_fav_singerlist.fcg`

- 功能：收藏(关注)的歌手列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- module：`None`　method：`GET`
- opi_cmd：`fcg_music_custom_get_fav_singerlist.fcg`
- 请求参数样例（已脱敏）：
  ```json
  null
  ```
- query 参数（2）：`page`, `size`
- 业务参数：`page=`；`size=`
- 响应字段（ret=0）：`data`、`total`、`singer_list`

### 排行榜

#### `opi:fcg_music_custom_get_toplist.fcg`

- 功能：排行榜分类列表(巅峰榜/地区榜/特色榜/全球榜 共23个榜)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_toplist.fcg`
- query 参数（24）：`opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`group_list`

### 排行榜→榜单详情

#### `opi:fcg_music_custom_get_toplist_info.fcg`

- 功能：榜单详情(热歌榜 top_id=26/飙升榜62/新歌榜27…, 含歌单与播放量)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：8 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_toplist_info.fcg`
- query 参数（27）：`page_size`, `page`, `top_id`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`page_size=50`；`page=0`；`top_id=62`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`top_id`、`top_type`、`listen_num`、`total_num`、`top_name`、`top_desc`、`top_header_pic`、`top_banner_pic`、`songlist`、`has_more`、`updateTime`、`tracklist`

### 推荐

#### `opi:fcg_music_custom_get_therapy_list.fcg`

- 功能：疗愈/助眠列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：2 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_get_therapy_list.fcg`
- query 参数（24）：`opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`list`、`enter_page_file`

#### `opi:fcg_music_custom_individual_radio.fcg`

- 功能：个性电台
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：5 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_individual_radio.fcg`
- query 参数（25）：`scene`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`scene=0`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`songlist`

### 推荐/我的

#### `opi:fcg_music_custom_get_otherplat_listeninglist.fcg`

- 功能：其他平台迁移歌单
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_get_otherplat_listeninglist.fcg`
- query 参数（24）：`opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`ct`、`cv`、`updateTimestampSec`、`playList`、`listeningSongID`、`text`、`keepSec`、`song_name`、`singer_name`、`pic`

### 推荐/搜索

#### `opi:fcg_music_custom_get_area.fcg`

- 功能：内容专区(排行榜/分类)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：12 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_area.fcg`
- query 参数（26）：`id`, `types`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`id=660`；`types=1004,1006,1005`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`area`、`msg`、`ret`、`sub_ret`

### 搜索

#### `opi:fcg_music_custom_get_hotkeylist.fcg`

- 功能：热搜榜/搜索发现
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：6 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_hotkeylist.fcg`
- query 参数（26）：`mod`, `t`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`mod=1`；`t=0,2,1,5,6,9`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`list`、`newLists`

#### `opi:fcg_music_custom_get_smartbox.fcg`

- 功能：输入联想
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：4 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_smartbox.fcg`
- query 参数（25）：`w`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`w=l`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`item`、`hintItems`

#### `opi:fcg_music_custom_search.fcg`

- 功能：搜索结果(t=999综合/0歌曲/3歌单/8专辑/15歌手/12有声/视频)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：9 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_search.fcg`
- query 参数（33）：`num`, `exclude_types`, `file_format`, `w`, `max_file_type`, `p`, `source`, `support_dolby`, `t`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`num=30`；`exclude_types=`；`file_format=264`；`w=慌啥子嘛`；`max_file_type=50`；`p=1`；`source=0`；`support_dolby=0`；`t=12`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`cur_num`、`cur_page`、`total_num`、`keyword`、`list`、`other_zhida_list`、`zhida`、`searchId`、`has_more`

### 搜索结果→歌手

#### `opi:fcg_music_custom_query_singer_list.fcg`

- 功能：歌手列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_query_singer_list.fcg`
- query 参数（27）：`page`, `query`, `page_size`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`page=1`；`query=love`；`page_size=20`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`singer_list`、`has_more`、`passback`

### 播放/列表

#### `opi:fcg_music_custom_get_song_info_batch.fcg`

- 功能：批量歌曲信息(含播放链接)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：66 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_song_info_batch.fcg`
- query 参数（29）：`no_url`, `player_status`, `song_id`, `song_mid`, `song_token`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`no_url=0`；`player_status=1`；`song_id=1340103`；`song_mid=`；`song_token=<REDACTED>`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`songlist`

### 播放页

#### `opi:fcg_music_custom_get_lyric.fcg`

- 功能：歌词(QRC)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：49 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_lyric.fcg`
- query 参数（27）：`qrc_no_enc`, `song_id`, `song_mid`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`qrc_no_enc=0`；`song_id=371951260`；`song_mid=001jiVJZ45D0Ee`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`song_id`、`song_lyric`、`song_translate_lyric`、`song_translate_enc_lyric`、`song_rome_enc_lyric`、`song_qrc_enc_lyric`、`lyric_start_ms`、`song_qrc_no_enc_lyric`、`song_lyric_ts`、`song_translate_lyric_ts`、`song_translate_enc_lyric_ts`、`song_rome_enc_lyric_ts`、`song_qrc_enc_lyric_ts`

#### `opi:fcg_music_custom_report_listening_music.fcg`

- 功能：上报收听(听歌报告/猜你喜欢)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：48 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_report_listening_music.fcg`
- query 参数（32）：`PauseFlag`, `PlayList`, `RemainingTime`, `Songid`, `Songmid`, `SongPlayTime`, `Songtype`, `speed`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`PauseFlag=false`；`PlayList=731759374,575619120,5757…<TRUNC>`；`RemainingTime=213930`；`Songid=371951260`；`Songmid=001jiVJZ45D0Ee`；`SongPlayTime=213930`；`Songtype=13`；`speed=1.0`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`needPlayList`

#### `opi:fcg_music_custom_report_play_recently.fcg`

- 功能：上报最近播放
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：56 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_report_play_recently.fcg`
- query 参数（27）：`id`, `type`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`, `auxillary_id`
- 业务参数：`id=371951260`；`type=2`；`auxillary_id=13210184`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`

### 播放页/歌曲列表

#### `opi:fcg_music_custom_oper_song_of_mylike_songlist.fcg`

- 功能：收藏/取消收藏歌曲(cmd=1 收藏 / cmd=2 取消, song_ids)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：2 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_oper_song_of_mylike_songlist.fcg`
- query 参数（28）：`cmd`, `song_ids`, `song_mids`, `song_types`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`cmd=1`；`song_ids=334382135`；`song_mids=`；`song_types=`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`

### 播放页→加入歌单/歌单详情

#### `opi:fcg_music_custom_oper_song_of_songlist.fcg`

- 功能：加入歌单/从歌单移除歌曲(cmd=1 加入 / cmd=2 移除, song_ids + dissid)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_oper_song_of_songlist.fcg`
- query 参数（29）：`cmd`, `song_ids`, `dissid`, `song_mids`, `song_types`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`cmd=1`；`song_ids=764256`；`dissid=<REDACTED>`；`song_mids=`；`song_types=`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`

### 最近播放

#### `opi:fcg_music_custom_get_play_recently.fcg`

- 功能：最近播放(type=1歌曲/2专辑/3歌单/4有声/6播客/12MV/14?)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：33 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`fcg_music_custom_get_play_recently.fcg`
- query 参数（26）：`type`, `updateTime`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`type=1`；`updateTime=0`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`data`、`updateTime`

### 歌单详情

#### `opi:fcg_music_custom_get_songlist_detail.fcg`

- 功能：歌单详情
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：12 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_songlist_detail.fcg`
- query 参数（31）：`lastUpdateTime`, `page_size`, `page`, `pagemode`, `passback`, `dissid`, `source`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`lastUpdateTime=0`；`page_size=50`；`page=0`；`pagemode=0`；`passback=`；`dissid=<REDACTED>`；`source=0`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`diss_id`、`diss_title`、`hot`、`owner_flag`、`pic_url`、`total_num`、`automix`、`song_list`、`play_cnt`、`fav_cnt`、`has_more`、`desc`、`passback`、`lastUpdateTime`

### 歌手

#### `opi:fcg_music_custom_fav_singer.fcg`

- 功能：关注/取消关注歌手(cmd=1 关注 / cmd=2 取消, singer_ids)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- module：`None`　method：`GET`
- opi_cmd：`fcg_music_custom_fav_singer.fcg`
- 请求参数样例（已脱敏）：
  ```json
  null
  ```
- query 参数（2）：`cmd`, `singer_ids`
- 业务参数：`cmd=`；`singer_ids=`
- 响应字段（ret=0）：`ret`、`msg`

#### `opi:fcg_music_custom_get_singer_list.fcg`

- 功能：歌手分类列表(area 地区/genre 流派/index 首字母/type 类型/page_num 分页)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_singer_list.fcg`
- query 参数（29）：`area`, `page_num`, `genre`, `index`, `type`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`area=-100`；`page_num=1`；`genre=-100`；`index=hot`；`type=-100`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`singer_list`、`hot_singer_list`

### 歌手→专辑列表

#### `opi:fcg_music_custom_get_singer_album.fcg`

- 功能：歌手全部专辑(album_list/total)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：1 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_singer_album.fcg`
- query 参数（29）：`page_index`, `singer_id`, `singer_mid`, `num_per_page`, `order`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`page_index=0`；`singer_id=0`；`singer_mid=0025NhlN2yWrP4`；`num_per_page=50`；`order=0`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`total`、`album_list`、`has_more`

### 歌手→歌手详情

#### `opi:fcg_music_custom_get_singer_info.fcg`

- 功能：歌手详情(简介/歌曲列表 songlist、song_sum、fav_state)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-get`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`fcg_music_custom_get_singer_info.fcg`
- query 参数（31）：`fav_state`, `wiki`, `page_index`, `singer_id`, `singer_mid`, `num_per_page`, `order`, `opi_cmd`, `qqmusic_access_token`, `aes_version`, `app_id`, `brand`, `bus_cv`, `car_type`, `chid`, `client_ip`, `ct`, `cv`, `device_id`, `login_type`, `qqmusic_open_appid`, `qqmusic_open_id`, `opi_device_id`, `qimei36`, `screen_id`, `sign_version`, `stream_format`, `timestamp`, `uid`, `user_login_type`, `tech_version`
- 业务参数：`fav_state=1`；`wiki=1`；`page_index=0`；`singer_id=0`；`singer_mid=0025NhlN2yWrP4`；`num_per_page=1`；`order=1`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`singer_id`、`singer_name`、`singer_translator_name`、`singer_mid`、`area`、`singer_pic`、`song_sum`、`songlist`、`wikiInfo`、`fav_state`、`type`、`identity`、`has_more`、`concern_num`

## 5. 开放平台 music_open_api.fcg（POST  commerce / AI 类）（18 个）

### 会员/高品质

#### `opi:ListMemberGuideItems`

- 功能：会员引导项
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：33 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`ListMemberGuideItems`
- POST cgi 字段：`opi_cmd`、`params`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`items`

### 全局

#### `opi:IotCommerceRegisterPushDeviceInfo`

- 功能：注册推送设备
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：2 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`IotCommerceRegisterPushDeviceInfo`
- POST cgi 字段：`opi_cmd`、`qqmusic`
- POST comm 字段：`aes_version`、`app_id`、`bus_cv`、`chid`、`client_ip`、`com_sdk_ct`、`com_sdk_cv`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`sign_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`

### 分类歌单

#### `opi:GetSquareTab`

- 功能：歌单广场顶部 Tab
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`GetSquareTab`
- POST cgi 字段：`opi_cmd`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`tabList`

### 搜索

#### `opi:GetSearchEntryConf`

- 功能：搜索页入口配置(歌手/排行榜/分类歌单/热搜)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：6 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`GetSearchEntryConf`
- POST cgi 字段：`opi_cmd`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`searchEntryConfList`

### 播放/列表

#### `opi:GetSimpleTrackInfoForSdkInit`

- 功能：简化曲目信息(SDK 初始化/播放队列)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：10 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`GetSimpleTrackInfoForSdkInit`
- POST cgi 字段：`opi_cmd`、`song_id`、`player_status`、`simple_mode`、`song_token`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`songlist`、`simple_songlist`

### 播放页

#### `opi:IotCommerceQueryUnblockInfo`

- 功能：播放拦截/试听权限判定
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`IotCommerceQueryUnblockInfo`
- POST cgi 字段：`opi_cmd`、`blockID`、`bizType`、`code`、`access`、`cOrder`、`unplayCode`、`bizID`、`darkMode`、`scene`
- POST comm 字段：`aes_version`、`app_id`、`bus_cv`、`chid`、`client_ip`、`com_sdk_ct`、`com_sdk_cv`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`sign_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`method`、`toast`、`confirm`、`webview`

### 播放页/会员

#### `opi:GetCommerceCardInfo`

- 功能：商业化引导卡片
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：12 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`GetCommerceCardInfo`
- POST cgi 字段：`opi_cmd`、`upgrade`、`upgradeNum`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`cardType`、`vipCard`、`activityCard`

### 播放页→AI 伴听

#### `opi:AIDJAiAssist`

- 功能：AI 助手对话
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`AIDJAiAssist`
- POST cgi 字段：`opi_cmd`、`userMsgText`、`sessionID`、`option`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`sessionID`、`userMsgID`、`safety`、`respMsg`、`config`

#### `opi:GetAIDJSongText`

- 功能：AI DJ 歌曲解说文本
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：76 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`GetAIDJSongText`
- POST cgi 字段：`opi_cmd`、`sessionId`、`songId`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`text`、`textType`、`expireTime`

#### `opi:GetAiDJSongTTS`

- 功能：AI DJ 解说 TTS
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：4 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`GetAiDJSongTTS`
- POST cgi 字段：`opi_cmd`、`text`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`ttsUrls`、`ttl`、`ttsText`

#### `opi:PollAIDJAiAssistMessageChunk`

- 功能：拉取 AI 回复分片(流式)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：26 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`PollAIDJAiAssistMessageChunk`
- POST cgi 字段：`opi_cmd`、`abortReason`、`lastChunkIdx`、`msgID`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`retCode`、`retMsg`、`safety`、`respMsg`

### 歌手

#### `opi:GetSingerSecondPageTopFromOPI`

- 功能：歌手二级页头部(相关歌手/新专辑)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- opi_cmd：`GetSingerSecondPageTopFromOPI`
- POST cgi 字段：`opi_cmd`、`posFlag`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`newAlbumInfo`、`oftenListenSingerList`

### 经典专区

#### `opi:GetAlgorithmPlConf`

- 功能：经典推荐卡片(placeholder=aiPlayList，响应为 code 字段)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：4 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`GetAlgorithmPlConf`
- POST cgi 字段：`opi_cmd`、`placeholder`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`code`、`msg`、`info`、`timestamp`

#### `opi:GetPremiumAlbumList`

- 功能：至臻专辑分类标签(tags[4组]+albums+has_more)；传 tags=["分类id:子标签id"] 按所选标签筛选专辑列表；order 0默认/1最新/2最热；pageIndex 从 0 分页
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：5 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`GetPremiumAlbumList`
- POST cgi 字段：`opi_cmd`、`pageIndex`、`pageSize`、`order`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`tags`、`albums`、`has_more`

### 设置→装扮中心 / 播放页

#### `opi:GetPlayerStyleList`

- 功能：播放器样式列表(黑胶/唱片机)
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：13 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`GetPlayerStyleList`
- POST cgi 字段：`opi_cmd`、`id`、`type`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`player_style_list`、`has_more`

### 设置→音质 / 会员

#### `opi:GetCommerceGlobalConf`

- 功能：全局商业化配置
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：5 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`GetCommerceGlobalConf`
- POST cgi 字段：`opi_cmd`
- POST comm 字段：`aes_version`、`app_id`、`bus_cv`、`chid`、`client_ip`、`com_sdk_ct`、`com_sdk_cv`、`ct`、`cv`、`device_id`、`opi_device_id`、`qimei36`、`qqmusic_open_appid`、`sign_version`、`timestamp`、`uid`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`clientParams`

### 设置→音质 / 播放页音质

#### `opi:IotCommerceListSoundQualityInfos`

- 功能：可用音质档位列表
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：4 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`IotCommerceListSoundQualityInfos`
- POST cgi 字段：`opi_cmd`
- POST comm 字段：`aes_version`、`app_id`、`bus_cv`、`chid`、`client_ip`、`com_sdk_ct`、`com_sdk_cv`、`ct`、`cv`、`device_id`、`opi_device_id`、`qimei36`、`qqmusic_open_appid`、`sign_version`、`timestamp`、`uid`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`soundQualityItems`

### 首页冷启动

#### `opi:ListPopupQueue`

- 功能：弹窗队列
- 宿主：`qplaycloud-quic.y.qq.com`　通道：`opi-post`　抓包出现：3 次　匿名可测：是（无需登录即可取数）
- opi_cmd：`ListPopupQueue`
- POST cgi 字段：`opi_cmd`、`extra`、`scene`
- POST comm 字段：`aes_version`、`app_id`、`brand`、`bus_cv`、`car_type`、`chid`、`client_ip`、`ct`、`cv`、`device_id`、`login_type`、`opi_device_id`、`qimei36`、`qqmusic_access_token`、`qqmusic_open_appid`、`qqmusic_open_id`、`screen_id`、`sign`、`sign_version`、`stream_format`、`tech_version`、`timestamp`、`uid`、`user_login_type`
- 响应字段（ret=0）：`vcheck`、`traceId`、`ts`、`ret`、`sub_ret`、`msg`、`popUpItems`

## 6. 其它业务域名（广告/统计/H5/升级）（29 个）

### 全局

#### `host:ad.tencentmusic.com/config/uni`

- 功能：广告统一配置
- 宿主：`ad.tencentmusic.com`　通道：`other`　抓包出现：2 次　匿名可测：否（需登录态/动态上下文）
- query 参数（6）：`mid`, `userId`, `userIdType`, `reqType`, `memberLevel`, `uuid`
- 业务参数：`mid=1580803053957682983`；`userId=84339075`；`userIdType=0`；`reqType=1`；`memberLevel=0`；`uuid=<REDACTED>`

#### `host:ad.tencentmusic.com/sdk/config`

- 功能：广告 SDK 配置
- 宿主：`ad.tencentmusic.com`　通道：`other`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）
- query 参数（1）：`version`
- 业务参数：`version=v_20261209113652`

#### `host:c.y.qq.com/base/fcgi-bin/fcg_check`

- 功能：出口 IP 检测
- 宿主：`c.y.qq.com`　通道：`other`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）
- query 参数（2）：`cid`, `uin`
- 业务参数：`cid=205365557`；`uin=<REDACTED>`
- 响应字段（ret=None）：`ipv4`

#### `host:c6.y.qq.com/base/fcgi-bin/getsession`

- 功能：会话/登录态
- 宿主：`c6.y.qq.com`　通道：`other`　抓包出现：9 次　匿名可测：否（需登录态/动态上下文）

#### `host:c6.y.qq.com/musichall/fcgi-bin/fcg_iphone_lua_scripts.fcg`

- 功能：Lua 脚本下发
- 宿主：`c6.y.qq.com`　通道：`other`　抓包出现：21 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=None）：`msg`、`patchs`

#### `host:httpdns.kg.qq.com/api/v2/d`

- 功能：HTTPDNS 解析
- 宿主：`httpdns.kg.qq.com`　通道：`other`　抓包出现：4 次　匿名可测：否（需登录态/动态上下文）
- query 参数（2）：`format`, `host`
- 业务参数：`format=json`；`host=tmead.y.qq.com`
- 响应字段（ret=None）：`retCode`、`msg`、`data`

#### `host:report.tencentmusic.com/api/v1/crash`

- 功能：崩溃上报
- 宿主：`report.tencentmusic.com`　通道：`other`　抓包出现：7 次　匿名可测：否（需登录态/动态上下文）
- query 参数（1）：`aid`
- 业务参数：`aid=d025501e-c7a2-4c04-8d18-…<TRUNC>`

#### `host:report.tencentmusic.com/api/v1/perf`

- 功能：性能上报
- 宿主：`report.tencentmusic.com`　通道：`other`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）

#### `host:stat.y.qq.com/sdk/fcgi-bin/sdk.fcg`

- 功能：灯塔统计 SDK
- 宿主：`stat.y.qq.com`　通道：`other`　抓包出现：56 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=0）：`code`、`msg`

#### `host:stat6.y.qq.com/android/fcgi-bin/imusic_tj`

- 功能：客户端行为上报
- 宿主：`stat6.y.qq.com`　通道：`other`　抓包出现：74 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=0）：`code`、`msg`

#### `host:stat6.y.qq.com/ext/fcgi-bin/fcg_web_access_stat.fcg`

- 功能：H5 访问统计
- 宿主：`stat6.y.qq.com`　通道：`other`　抓包出现：12 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=0）：`code`、`subcode`、`message`

#### `host:stat6.y.qq.com/h5/`

- 功能：H5 统计上报
- 宿主：`stat6.y.qq.com`　通道：`other`　抓包出现：6 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=None）：`Code`、`Message`

#### `host:stat6.y.qq.com/sdk/fcgi-bin/sdk.fcg`

- 功能：灯塔统计 SDK
- 宿主：`stat6.y.qq.com`　通道：`other`　抓包出现：116 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=0）：`code`、`msg`

#### `host:tmead.y.qq.com/mareportsimp/ReportSimpleBatch`

- 功能：广告曝光上报
- 宿主：`tmead.y.qq.com`　通道：`other`　抓包出现：7 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=None）：`ret_code`、`err_msg`

### 我的→会员中心

#### `host:y.qq.com/favicon.ico`

- 功能：H5 站点图标
- 宿主：`y.qq.com`　通道：`other`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）

#### `host:y.qq.com/lib/commercial/tracer/dyeing.json`

- 功能：H5 埋点/染色配置
- 宿主：`y.qq.com`　通道：`other`　抓包出现：6 次　匿名可测：否（需登录态/动态上下文）
- query 参数（1）：`r`
- 业务参数：`r=0.0435471554715301`
- 响应字段（ret=None）：`data`

#### `host:y.qq.com/mediastyle/global/fonts/gilroy-bold.otf`

- 功能：H5 字体资源
- 宿主：`y.qq.com`　通道：`other`　抓包出现：6 次　匿名可测：否（需登录态/动态上下文）

#### `host:y.qq.com/n2/m/basic/client/carvip/home/index.html`

- 功能：车机会员 H5(收银台/权益页)
- 宿主：`y.qq.com`　通道：`other`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）
- query 参数（13）：`aid`, `cOrder`, `carid`, `entry`, `sg`, `showCloseBtn`, `songid`, `tab1`, `tab2`, `token`, `tokenuin`, `ts`, `vcbiz`
- 业务参数：`aid=music.car.sdk.song.svip`；`cOrder=`；`carid=10049404`；`entry=2`；`sg=<REDACTED>`；`showCloseBtn=1`；`songid=664069`；`tab1=svip`；`tab2=cjhy`；`token=<REDACTED>`；`tokenuin=<REDACTED>`；`ts=1798598456`；`vcbiz=10049404`

#### `host:y.qq.com/n2/m/basic/client/carvip/vip_center/index.html`

- 功能：车机会员 H5(收银台/权益页)
- 宿主：`y.qq.com`　通道：`other`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- query 参数（11）：`aid`, `cOrder`, `carid`, `sg`, `showCloseBtn`, `tab1`, `tab2`, `token`, `tokenuin`, `ts`, `vcbiz`
- 业务参数：`aid=music.car.vipCard.vip`；`cOrder=`；`carid=10049404`；`sg=<REDACTED>`；`showCloseBtn=1`；`tab1=svip`；`tab2=cjhy`；`token=<REDACTED>`；`tokenuin=<REDACTED>`；`ts=1798597840`；`vcbiz=10049404`

### 推荐/播放页

#### `host:113.96.19.166/maproxy/getPbCompressAd`

- 功能：压缩广告(按 IP 直连)
- 宿主：`113.96.19.166`　通道：`other`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）

#### `host:14.116.241.68/maproxy/getPbCompressAd`

- 功能：压缩广告(按 IP 直连)
- 宿主：`14.116.241.68`　通道：`other`　抓包出现：5 次　匿名可测：否（需登录态/动态上下文）

#### `host:tmead.y.qq.com/maproxy/getAd`

- 功能：广告请求
- 宿主：`tmead.y.qq.com`　通道：`other`　抓包出现：4 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=0）：`ret`、`user_info`、`rpt_msg_pos_ad_info`、`msg`、`time`、`rpt_msg_neg_feedback`、`cookie`、`ad_channel_id`、`req_type`、`seq`、`piano_error`、`use_local_clock`、`conf_update_time`、`disable_feature_splash`、`ad_cache_list`、`dynamic_splash_ecpm_floor`、`local_cache_pick`、`gdt_contract_splash_pak`、`gdt_contract_splash_pak_ver`、`real_member_level`

### 播放页→AI 伴听

#### `host:szugcfile.y.qq.com/iotmodiovoice`

- 功能：AI DJ 语音(TTS)静态音频
- 宿主：`szugcfile.y.qq.com`　通道：`other`　抓包出现：9 次　匿名可测：否（需登录态/动态上下文）
- query 参数（1）：`sign`
- 业务参数：`sign=<REDACTED>`

### 未分类

#### `host:127.0.0.1/vod.p2p.com/ping_server`

- 宿主：`127.0.0.1`　通道：`other`　抓包出现：3 次　匿名可测：否（需登录态/动态上下文）

#### `host:fireye-1258344705.cos.accelerate.myqcloud.com/sdk_configs/8e6b82e26e/config_rule_203.json`

- 宿主：`fireye-1258344705.cos.accelerate.myqcloud.com`　通道：`other`　抓包出现：2 次　匿名可测：否（需登录态/动态上下文）
- 响应字段（ret=None）：`MemoryPlugin`、`TracePlugin`、`ProcessExitReasonPlugin`、`FDPlugin`、`CosUploadPlugin`、`CommCfgPlugin`、`PageReportPlugin`、`SkyLadderPlugin`、`IOPlugin`、`DiskMonitorPlugin`

#### `host:y.qq.com/m/basic/client/carvip/vip_center/index.08b061993.css`

- 宿主：`y.qq.com`　通道：`other`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- query 参数（1）：`max_age`
- 业务参数：`max_age=604800`

#### `host:y.qq.com/m/basic/client/carvip/vip_center/index.c8c30676f.js`

- 宿主：`y.qq.com`　通道：`other`　抓包出现：1 次　匿名可测：否（需登录态/动态上下文）
- query 参数（1）：`max_age`
- 业务参数：`max_age=604800`

#### `host:y.qq.com/m/resource/calendar/1230_300.jpg`

- 宿主：`y.qq.com`　通道：`other`　抓包出现：2 次　匿名可测：否（需登录态/动态上下文）

### 设置

#### `host:c6.y.qq.com/upgrade/fcgi-bin/fcg_unite_update`

- 功能：版本更新检查
- 宿主：`c6.y.qq.com`　通道：`other`　抓包出现：3 次　匿名可测：否（需登录态/动态上下文）

## 7. 静态资源 CDN（5 个）

### 静态资源

#### `cdn:isure6-stream-xyy6.tencentmusic.com`

- 功能：封面/歌单图/音频流 CDN
- 宿主：`isure6-stream-xyy6.tencentmusic.com`　通道：`cdn`　抓包出现：107 次　匿名可测：否（需登录态/动态上下文）
- query 参数（7）：`vkey`, `guid`, `uin`, `fromtag`, `trace`, `deny_xcdn`, `src`
- 业务参数：`vkey=<REDACTED>`；`guid=<REDACTED>`；`uin=<REDACTED>`；`fromtag=3`；`trace=4c7746b41a049330`；`deny_xcdn=1`；`src=O4M00028f5kc4f7huV.mgg`

#### `cdn:isure6.stream.qqmusic.qq.com`

- 功能：封面/歌单图/音频流 CDN
- 宿主：`isure6.stream.qqmusic.qq.com`　通道：`cdn`　抓包出现：7 次　匿名可测：否（需登录态/动态上下文）
- query 参数（4）：`vkey`, `guid`, `uin`, `fromtag`
- 业务参数：`vkey=<REDACTED>`；`guid=<REDACTED>`；`uin=<REDACTED>`；`fromtag=3`

#### `cdn:music-file.y.qq.com`

- 功能：封面/歌单图/音频流 CDN
- 宿主：`music-file.y.qq.com`　通道：`cdn`　抓包出现：28 次　匿名可测：否（需登录态/动态上下文）
- query 参数（2）：`imageView2/4/w/600/h/600`, `imageView2/4/w/300/h/300`
- 业务参数：`imageView2/4/w/600/h/600=`；`imageView2/4/w/300/h/300=`

#### `cdn:qpic.y.qq.com`

- 功能：封面/歌单图/音频流 CDN
- 宿主：`qpic.y.qq.com`　通道：`cdn`　抓包出现：53 次　匿名可测：否（需登录态/动态上下文）
- query 参数（1）：`n`
- 业务参数：`n=1`

#### `cdn:y.gtimg.cn`

- 功能：封面/歌单图/音频流 CDN
- 宿主：`y.gtimg.cn`　通道：`cdn`　抓包出现：814 次　匿名可测：否（需登录态/动态上下文）

