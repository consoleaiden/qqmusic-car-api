# 经典专区 → 至臻专辑：分类标签与筛选接口（实测）

接口：`POST https://qplaycloud-quic.y.qq.com/rpc_proxy/fcgi-bin/music_open_api.fcg`，`cgi.opi_cmd = GetPremiumAlbumList`（需 `x-qyopi-sign` 签名，`lib/car.js` 的 `openApi(cmd, param, {body:true})` 已封装）。匿名（无 token）实测 `ret=0`。

## 1. 入参

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `pageIndex` | int | 页码，从 `0` 开始 |
| `pageSize` | int | 每页数量（车机默认 20） |
| `order` | int | 排序：`0` 默认 / `1` 最新 / `2` 最热 |
| `tags` | string[] | 可选，筛选标签，元素格式 `"分类id:子标签id"`；可传多个（AND 组合）。不传或空数组=不过滤返回全部至臻专辑 |

> 注意：`tags` 元素必须带冒号（如 `"6:11"`）；传 `["11"]` 会返回 `ret=10493448 获取至臻专辑失败`。不存在的子标签 id（如 `"6:999"`）返回 `ret=0` 且 `albums` 为空。

## 2. 响应结构

- 首屏请求（不传 `tags`）返回 `tags`（4 组分类标签）+ `albums`（该页专辑）+ `has_more`；
- 传 `tags` 后 `tags` 仍返回（用于渲染筛选栏），`albums` 变为所选标签对应的专辑列表；
- 专辑字段：`album_id`、`album_mid`、`album_name`、`album_trans_name`、`public_time`、`singer_name`、`tags`（如「格莱美获奖」）、`trace`；
- `has_more=1` 表示还有下一页，继续 `pageIndex+1`；

## 3. 分类标签（4 组，共 67 个子标签）

### 6 · 奖项（25 项）

| 子标签 id | 名称 | 筛选入参示例 |
| --- | --- | --- |
| 11 | 格莱美 | `tags: ["6:11"]` |
| 17 | Pitchfork年度专辑 | `tags: ["6:17"]` |
| 19 | 滚石年度专辑 | `tags: ["6:19"]` |
| 182 | 滚石500大专辑 | `tags: ["6:182"]` |
| 141 | 留声机奖 | `tags: ["6:141"]` |
| 20 | NME年度专辑 | `tags: ["6:20"]` |
| 176 | 台湾200佳专辑 | `tags: ["6:176"]` |
| 89 | 金曲奖 | `tags: ["6:89"]` |
| 142 | BBC音乐杂志奖 | `tags: ["6:142"]` |
| 14 | 全美奖 | `tags: ["6:14"]` |
| 12 | 日本唱片大赏 | `tags: ["6:12"]` |
| 162 | Freshmusic奖 | `tags: ["6:162"]` |
| 113 | 阿比鹿奖 | `tags: ["6:113"]` |
| 109 | 金音奖 | `tags: ["6:109"]` |
| 110 | 南方音乐盛典 | `tags: ["6:110"]` |
| 13 | 全英奖 | `tags: ["6:13"]` |
| 106 | 唱工委奖 | `tags: ["6:106"]` |
| 156 | Pitchfork 50佳电影配乐 | `tags: ["6:156"]` |
| 157 | Pitchfork 50佳电影原声 | `tags: ["6:157"]` |
| 111 | 水星奖 | `tags: ["6:111"]` |
| 30 | Melon奖 | `tags: ["6:30"]` |
| 171 | QQ音乐·融合嘻哈 | `tags: ["6:171"]` |
| 154 | Pitchfork年度歌曲 | `tags: ["6:154"]` |
| 158 | 滚石年度单曲 | `tags: ["6:158"]` |
| 172 | NME年度歌曲 | `tags: ["6:172"]` |

### 53 · 年代（8 项）

| 子标签 id | 名称 | 筛选入参示例 |
| --- | --- | --- |
| 920 | 10年代 | `tags: ["53:920"]` |
| 919 | 00年代 | `tags: ["53:919"]` |
| 921 | 20年代 | `tags: ["53:921"]` |
| 918 | 90年代 | `tags: ["53:918"]` |
| 917 | 80年代 | `tags: ["53:917"]` |
| 916 | 70年代 | `tags: ["53:916"]` |
| 915 | 60年代 | `tags: ["53:915"]` |
| 914 | 50年代 | `tags: ["53:914"]` |

### 10 · 语种（7 项）

| 子标签 id | 名称 | 筛选入参示例 |
| --- | --- | --- |
| 5 | 英语 | `tags: ["10:5"]` |
| 0 | 国语 | `tags: ["10:0"]` |
| 9 | 纯音乐 | `tags: ["10:9"]` |
| 3 | 日语 | `tags: ["10:3"]` |
| 4 | 韩语 | `tags: ["10:4"]` |
| 1 | 粤语 | `tags: ["10:1"]` |
| 2 | 闽南语 | `tags: ["10:2"]` |

### 1 · 流派（27 项）

| 子标签 id | 名称 | 筛选入参示例 |
| --- | --- | --- |
| 7 | Pop | `tags: ["1:7"]` |
| 4 | Rock | `tags: ["1:4"]` |
| 11 | R&B | `tags: ["1:11"]` |
| 14 | Jazz | `tags: ["1:14"]` |
| 3 | Rap | `tags: ["1:3"]` |
| 2 | Electronic | `tags: ["1:2"]` |
| 13 | Country | `tags: ["1:13"]` |
| 8 | Folk | `tags: ["1:8"]` |
| 170 | K-POP | `tags: ["1:170"]` |
| 1 | EDM | `tags: ["1:1"]` |
| 290 | Soul | `tags: ["1:290"]` |
| 331 | Pop Rock | `tags: ["1:331"]` |
| 323 | Electropop | `tags: ["1:323"]` |
| 6 | Metal | `tags: ["1:6"]` |
| 15 | New Age | `tags: ["1:15"]` |
| 10 | Blues | `tags: ["1:10"]` |
| 273 | Trap Rap | `tags: ["1:273"]` |
| 275 | Pop Rap | `tags: ["1:275"]` |
| 261 | Punk | `tags: ["1:261"]` |
| 291 | Funk | `tags: ["1:291"]` |
| 333 | Classical | `tags: ["1:333"]` |
| 296 | Downtempo | `tags: ["1:296"]` |
| 332 | 国风 | `tags: ["1:332"]` |
| 12 | Reggae | `tags: ["1:12"]` |
| 37 | 中国民族音乐 | `tags: ["1:37"]` |
| 57 | World Music | `tags: ["1:57"]` |
| 400 | 通俗器乐 | `tags: ["1:400"]` |

## 4. 组合筛选与排序 / 分页实测

| 场景 | 请求 cgi | 结果 |
| --- | --- | --- |
| 格莱美(奖项) | `{"pageIndex":0,"pageSize":5,"order":0,"tags":["6:11"]}` | ret=0，5 张，has_more=1；前3：Fearless (Platinum Edition)-Taylor Swift / 1989 (Deluxe)-Taylor Swift / 25-Adele |
| 格莱美 + 00年代 | `{"pageIndex":0,"pageSize":5,"order":0,"tags":["6:11", "53:919"]}` | ret=0，5 张，has_more=1；前3：The Emancipation of Mimi-Mariah Carey / Fearless (Platinum Edition)-Taylor Swift / The Fame-Lady Gaga |
| 10年代 | `{"pageIndex":0,"pageSize":5,"order":0,"tags":["53:920"]}` | ret=0，5 张，has_more=1；前3：跨时代-周杰伦 / 十二新作-周杰伦 / 哎呦，不错哦-周杰伦 |
| 英语 | `{"pageIndex":0,"pageSize":5,"order":0,"tags":["10:5"]}` | ret=0，5 张，has_more=1；前3：1989 (Deluxe)-Taylor Swift / Nine Track Mind-Charlie Puth / reputation-Taylor Swift |
| Pop 流派 | `{"pageIndex":0,"pageSize":5,"order":0,"tags":["1:7"]}` | ret=0，5 张，has_more=1；前3：范特西-周杰伦 / 叶惠美-周杰伦 / 七里香-周杰伦 |
| Pop + 90年代 | `{"pageIndex":0,"pageSize":5,"order":0,"tags":["1:7", "53:918"]}` | ret=0，5 张，has_more=1；前3：I'm OK-陶喆 / 只爱陌生人-王菲 / 新白娘子传奇 电视剧原声带-华语群星 |
| 排序 order=0 | 格莱美+00年代 | ret=0；Fearless (Platinum Edition)[2009-01-01] / The Fame[2008-08-19] / Viva La Vida or Death and All His Friends[2008-06-06] |
| 排序 order=1 | 格莱美+00年代 | ret=0；Fearless (Platinum Edition)[2009-01-01] / The Fame[2008-08-19] / Parachutes[2000-07-10] |
| 排序 order=2 | 格莱美+00年代 | ret=0；Christopher Cross[2009-12-15] / Mind Control Acoustic[2009-12-23] / Ligeti, G.: String Quartets Nos. 1 and 2 / Andante and Allegretto (Parker Quartet)[2009-12-01] |
| 分页 pageIndex=1 | 格莱美+00年代 | ret=0，has_more=1；The Emancipation of Mimi / American Idiot / Parachutes |
| 异常 tags=["11"]（缺冒号） | — | ret=10493448，msg=获取至臻专辑失败 |

## 5. 调用示例

```js
const { openApi } = require('./lib/car');

// 1) 取 4 组分类标签 + 默认至臻专辑列表
const r1 = await openApi('GetPremiumAlbumList', { pageIndex: 0, pageSize: 20, order: 0 }, { body: true });
// r1.data.tags -> 奖项/年代/语种/流派；r1.data.albums -> 20 张专辑

// 2) 按所选标签筛选（格莱美 + 00年代，最新排序，第一页）
const r2 = await openApi('GetPremiumAlbumList', { pageIndex: 0, pageSize: 20, order: 1, tags: ['6:11', '53:919'] }, { body: true });
// r2.data.albums -> 格莱美 + 00年代 的专辑列表；r2.data.has_more -> 是否还有下一页
```

复现脚本：`node scripts/verify_premium_tags.js`（产出 `data/premium_tags_verify.json`）。