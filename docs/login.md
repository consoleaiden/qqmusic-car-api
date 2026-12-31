# 扫码登录流程 API（车机版 3.19.0.2）

> 2026-12-31 在 MuMu 模拟器（Android 15）官方包 `com.tencent.qqmusiccar` 上完整实测抓取。
> 三条接口全部走开放平台 GET 通道，**签名算法与全站一致**（已逐条重算，100% 命中），因此可完全复现。

## 一、整体流程

```
① 生成二维码  fcg_music_custom_sdk_get_qr_code.fcg   → 返回 sdk_qr_code(授权链接) + auth_code
        ↓  把 sdk_qr_code 渲染成二维码显示给用户
② 扫码轮询    fcg_music_custom_qrcode_auth_poll.fcg  → 每 ~1 秒轮询 auth_code
        ↓  ret=-11 "pls scan qrcode first."  → 未扫码
        ↓  ret=-11 "wait user auth"          → 已扫码，等手机确认
        ↓  ret=0   encryptString="code-…"    → 登录成功，拿到一次性 code
③ 换取 token  fcg_music_oauth_get_accesstoken.fcg    → cmd=getToken&code=code-…
        ↓  返回 encryptString（AES-256-CBC 加密的 token 包）
        ↓  本地解密：AES-256-CBC/PKCS5Padding，key=ASCII "1193d9b982f817689b7d4b70f3a15adf"，IV=key 前 16 字节
        ↓  明文 JSON → qqmusic_access_token / qqmusic_refresh_token / qqmusic_open_id / expireTime
④ 用户信息    fcg_music_rpc_green_vip_info.fcg       → 昵称 / 头像 / 各 VIP 标记
```

**全流程纯 HTTP，不需要 adb / 模拟器**（`/api/login/from-device` 仅作备选）。

后续所有业务接口的 `comm` 都带：`qqmusic_access_token`、`qqmusic_open_id`、`login_type=5`、`user_login_type=6`。

## 二、逐接口说明

### ① 生成扫码登录二维码

| 项 | 值 |
| --- | --- |
| opi_cmd | `fcg_music_custom_sdk_get_qr_code.fcg` |
| 通道 | 开放平台 GET（匿名可调，无需登录态） |
| 宿主 | `qplaycloud-quic.y.qq.com` / `opensh-quic.music.qq.com` |

业务参数：

| 参数 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `qqmusic_dev_name` | 否 | `com.tencent.qqmusiccar` | 调用方包名 |
| `qqmusic_package_name` | 否 | `com.tencent.qqmusiccar` | 同上，SDK 会同时带两个 |
| `qqmusic_encrypt_auth` | 否 | `{"response_type":"code","callbackUrl":"https://y.qq.com"}` | 授权参数 JSON 字符串 |
| `qqmusic_qrcode_type` | 否 | `universal` | 二维码类型：通用授权链接 |

响应示例：

```json
{
  "ret": 0, "sub_ret": 0, "msg": "ok",
  "wx_qrcode_image": "",
  "sdk_qr_code": "https://y.qq.com/m/client/iot_authorize/?a=10012&c=auh-PA8WC_hXi4yFNhchqs9u&type=universal&lid=10012&chid=10049404",
  "auth_code": "auh-PA8WC_hXi4yFNhchqs9u",
  "authorize_url": ""
}
```

要点：`sdk_qr_code` 是**授权链接不是图片**，需自行渲染成二维码；`auth_code` 就是轮询凭证，有效期约 5 分钟。

### ② 扫码状态轮询

| 项 | 值 |
| --- | --- |
| opi_cmd | `fcg_music_custom_qrcode_auth_poll.fcg` |
| 通道 | 开放平台 GET（匿名可调） |

参数：

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `qqmusic_openid_authCode` | 是 | 上一步返回的 `auth_code`（auh-…） |
| `qqmusic_openid_appId` | 是 | 固定 `10012`。**少这个字段服务端直接返回 `ret=-1 invalid argument`** |

三种状态实测响应：

```jsonc
// ① 未扫码
{"ret":-11,"msg":"pls scan qrcode first."}

// ② 已扫码、等手机端点确认
{"ret":-11,"msg":"wait user auth"}

// ③ 登录成功，下发一次性 code
{"ret":0,"msg":"OK","encryptString":"code-PA8X77r5xhAFF8MoWO7"}
```

轮询节奏：App 约 1 秒一次；二维码刷新一次会**并行轮询多个 auth_code**（抓包中同时存在 6 个）。

### ③ 用 code 换取 access_token

| 项 | 值 |
| --- | --- |
| opi_cmd | `fcg_music_oauth_get_accesstoken.fcg` |
| 通道 | 开放平台 GET |

参数：

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `cmd` | 是 | `getToken`（首次登录换 token）/ `refreshToken`（续期） |
| `code` | 条件必填 | 轮询成功返回的 `encryptString`（`code-…`），`cmd=getToken` 时必填 |
| `qqmusic_refresh_token` | 条件必填 | `cmd=refreshToken` 时必填（去掉 `A@` 前缀） |
| `qqmusic_access_token` | 条件必填 | `cmd=refreshToken` 时必填（当前 access_token） |

响应：`{"ret":0,"msg":"OK","encryptString":"<AES 加密的 token 包>"}`。

#### encryptString 解密（已实证）

`encryptString` 是 Base64 的 **AES-256-CBC / PKCS5Padding** 密文，密钥为 App 内固定常量：

| 项 | 值 |
| --- | --- |
| 算法 | `AES/CBC/PKCS5Padding`（AES-256） |
| key | ASCII 字符串 `1193d9b982f817689b7d4b70f3a15adf`（32 字节） |
| IV | key 的前 16 字节 ASCII `1193d9b982f8176`（即 `key[:16]`） |

解密后明文为 JSON：

```json
{
  "app_id": "10012",
  "expireTime": "1798779381",
  "login_type": "2",
  "music_id": "84339075",
  "qqmusic_access_token": "auh0393d8276e3b5c87d44473638ddcb5f77be7ca0122f3ca3c1a1a8636fa9c9971",
  "qqmusic_open_id": "14975820195562818922",
  "qqmusic_refresh_token": "023187ef7ba5fdee16631075d58dcc54f292d4a9a9be7ddb5b56188e0367eaa9",
  "refresh_token_expireTime": "1829969781",
  "scan_app": "qq"
}
```

要点：
- `qqmusic_access_token` / `qqmusic_open_id` 直接用于后续所有业务接口的 `comm`。
- `expireTime` / `refresh_token_expireTime` 为 Unix 秒；到期前用 `cmd=refreshToken` 续期（同样返回 encryptString，按上表解密即可）。
- 密钥来源：2026-12-31 对 App 运行期 Frida hook 抓取 `SecretKeySpec` / `IvParameterSpec` / `Cipher.init(ENCRYPT)` 实证（同一次登录里 App 用同一组 key 加密用户信息 JSON，并解密 encryptString）。
- 项目实现见 `lib/session.js` 的 `decryptToken()`；`POST /api/login/token` 会自动解密并写入 `data/session.json`。
- 车机端同时把 access/refresh token 明文落在 `files/mmkv/default`（`weak_qqmusic_access_token` / `weak_qqmusic_refresh_token`），`/api/login/from-device` 仍保留作为备选。

### ④ 用户信息（昵称 / 头像 / VIP）

| 项 | 值 |
| --- | --- |
| opi_cmd | `fcg_music_rpc_green_vip_info.fcg` |
| 通道 | 开放平台 GET（**需登录**，未登录返回 `ret=10701 该接口必须登录使用`） |

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `need_acct_info` | 否 | `1` = 返回账号信息（昵称/头像/会员图标） |

关键响应字段：

| 字段 | 含义 |
| --- | --- |
| `nick_name` | 昵称（实测 `"M"`） |
| `head_img_url` | 头像 URL（`https://thirdqq.qlogo.cn/...`） |
| `green_vip_flag` | 绿钻标记 |
| `super_green_vip_flag` / `green_vip_start_time` / `green_vip_end_time` | 超级会员及到期时间 |
| `huge_vip_flag` / `year_huge_vip_flag` | 豪华绿钻 / 年费豪华绿钻 |
| `icur_level` | 等级 |
| `userinfo_ui` | 会员图标列表（带点击跳转链接） |

「我的」页头部头像 + 昵称即取自本接口。

## 三、退出登录

退出动作走**车机通道** `POST https://car.y.qq.com/cgi-bin/musics.fcg`（`M-Encoding: m1`：随机 5 字节前缀 + zlib(JSON)），
请求体包含 `comm.uin` / `comm.authst` / `comm.sid`，退出后本地登录态被清除。

退出前后对比（可作校验依据）：

| 接口 | 退出一段时间后 | 登录后 |
| --- | --- | --- |
| `MinePageSvr.GetMineConfV3` | `show_sku_type: 0`、会员文案清空 | `show_sku_type: 2`、`guide_text: "开通会员，畅享千万曲库"` |
| `UniteConfSvr.GetOrnamentConf` | `errMsg: "未找到对应配置"` | 正常返回装扮配置 |
| SDK 上报 `_key=login` 项 | `c_uin` 为空、`event_code=logout` | `c_uin=14975820195562818922`、`login_source=QRCode` |

## 四、复现

```bash
# 1) 生成二维码
curl -s -X POST http://127.0.0.1:8787/api/login/qrcode
# → {ok:true, authCode:"auh-…", qrUrl:"https://y.qq.com/m/client/iot_authorize/?..."}

# 2) 轮询（把 authCode 换成上面的值）
curl -s -X POST http://127.0.0.1:8787/api/login/poll \
  -H 'Content-Type: application/json' -d '{"authCode":"auh-…"}'
# → state: waiting_scan / waiting_confirm / authorized

# 3) 用 code 换 token（自动解密 encryptString 并写入 data/session.json）
curl -s -X POST http://127.0.0.1:8787/api/login/token \
  -H 'Content-Type: application/json' -d '{"code":"code-…"}'
# → {ok:true, token:{accessToken, refreshToken, openId, expiresAt, …}, verify:{nick, avatar, vip}, session:{…}}

# 4) 校验登录态
curl -s -X POST http://127.0.0.1:8787/api/login/verify

# 备选：直接载入设备上的登录态（需 adb，可读 /data/data）
curl -s -X POST http://127.0.0.1:8787/api/login/from-device \
  -H 'Content-Type: application/json' -d '{"deviceId":"127.0.0.1:16448"}'
```

签名（与前文一致）：

```
x-qyopi-sign = hex( HMAC-SHA256('KTnYNMZgDvPSTrdD', querystring + '&cookie=') )
```

三条接口逐条重算全部命中。
