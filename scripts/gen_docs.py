#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""由 data/apis.json 生成 docs/API.md（按页面/板块分组）。"""
import json
import os
from collections import OrderedDict

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
doc = json.load(open(os.path.join(BASE, "data", "apis.json"), encoding="utf-8"))

# 参数元数据（由 scripts/gen_param_docs.js 生成；没有则跳过参数说明表）
PD_PATH = os.path.join(BASE, "data", "param_docs.json")
PD = {}
if os.path.exists(PD_PATH):
    for it in json.load(open(PD_PATH, encoding="utf-8")).get("apis", []):
        PD[it["id"]] = it

GROUPS = [
    ("车机 musics.fcg 专属模块（car.y.qq.com → 可经 u6 cgiKey+zzc 调用）", lambda e: e["channel"] == "car-cgi"),
    ("u6 商业/VIP 模块（原版 car.y.qq.com 之外另有 u6 通道）", lambda e: e["channel"] == "u6-musics"),
    ("开放平台 music_open_api.fcg（GET 查询类）", lambda e: e["channel"] == "opi-get"),
    ("开放平台 music_open_api.fcg（POST  commerce / AI 类）", lambda e: e["channel"] == "opi-post"),
    ("其它业务域名（广告/统计/H5/升级）", lambda e: e["channel"] == "other"),
    ("静态资源 CDN", lambda e: e["channel"] == "cdn"),
]

lines = []
A = lines.append
A("# QQ 音乐车机版 API 清单")
A("")
A("> 依据：`com.tencent.qqmusiccar 3.19.0.2`（`QQMusic 3190002(android 15)`），MuMu 模拟器 Android 15，")
A("> 系统 CA 注入 + 全局代理 mitmproxy + iptables 阻断 QUIC；两轮 UI 遍历（见 `data/ui_actions.json`）抓包汇总。")
A("> 抓包总量：`flows_car.jsonl` 874 条 + `flows_car2.jsonl` 340 条；本文件由 `scripts/build_catalog.py` 自动生成，勿手改。")
A("")
A("## 0. 总体架构")
A("")
A("```")
A("请求                                  网关/通道                                   用途")
A("─────────────────────────────────────────────────────────────────────────────────────────────")
A("车机 App (ct=26, cv=3190002) ──► car.y.qq.com/cgi-bin/musics.fcg       车机专属模块 music.qqmusicCar.* / longRadioCar.*")
A("                                    （请求 = 5B随机前缀 + zlib(JSON) + sign/mask 头）")
A("                                    替代：u6.y.qq.com/cgi-bin/musics.fcg?cgiKey=module.method&sign=zzc…  ✅")
A("车机 SDK/开放平台 ──────────────► qplaycloud-quic.y.qq.com/rpc_proxy/fcgi-bin/music_open_api.fcg")
A("                                    （GET: query 全参数 + x-qyopi-sign；POST: {cgi:{opi_cmd,…},comm:{…}}）")
A("H5 车机会员中心 ───────────────► y.qq.com/n2/m/basic/client/carvip/home/index.html")
A("                                    → u6.y.qq.com/cgi-bin/musics.fcg?_webcgikey=…（走主版 web comm，zzc 签名）")
A("广告/统计/升级 ────────────────► tmead.y.qq.com / ad.tencentmusic.com / stat*.y.qq.com / c6.y.qq.com")
A("音频流 ────────────────────────► isure6-stream-xyy6.tencentmusic.com / isure6.stream.qqmusic.qq.com")
A("```")
A("")
A("### 0.1 车机 musics.fcg 请求格式（原版）")
A("")
A("```json")
A('{"comm":{"ct":26,"cv":3190002,"v":3190002,"chid":10049404,"app_id":10012,"tmeAppID":"qqmusic",')
A(' "QIMEI36":"<redacted>","uid":"<redacted>","uin":"<redacted>","authst":"<redacted>",')
A(' "OpenUDID":"<redacted>","udid":"<redacted>","gzip":1},')
A(' "music.qqmusicCar.HomePageSvr.GetNavTabConf":{"module":"music.qqmusicCar.HomePageSvr","method":"GetNavTabConf","param":{}}}')
A("```")
A("")
A("- 请求体是 `随机 5 字节前缀 + zlib(JSON)`；必带头 `sign`（base64 32B）、`mask`、`M-Encoding: m1`、`x-sign-data-type: json`、`User-Agent: QQMusic 3190002(android 15)`。")
A("- 任意改动 body 或去掉签名 → 网关 `code=500001` / `2000`；原样重放可成功。")
A("- **关键结论**：同样的 `module/method/param` 改用 `https://u6.y.qq.com/cgi-bin/musics.fcg?cgiKey=module.method&_=<ts>&sign=zzc…`")
A("  并使用主版 Android comm（`ct=11, cv=14090008, chid=10003505`）后 **全部 15 个车机模块 code=0**，无需破解车机 sign。")
A("")
A("### 0.2 开放平台 music_open_api.fcg 两种形态")
A("")
A("- GET：所有业务字段 + 公共参数都在 query：`opi_cmd`、`qqmusic_access_token`、`aes_version=1`、`app_id=10012`、`bus_cv=3190002`、")
A("  `chid=10049404`、`ct=sdk_android`、`cv=50362`、`login_type=5`、`user_login_type=6`、`qqmusic_open_appid=10012`、")
A("  `qqmusic_open_id`、`device_id`、`qimei36`、`sign_version=v3`、`timestamp`、`uid`、`tech_version`、`stream_format=1`、`client_ip` 等。")
A("- POST：`{cgi:{opi_cmd, …业务}, comm:{…同上}}`，头 `content-type: application/x-www-form-urlencoded` + `x-qyopi-sign`。")
A("- 响应统一信封：`{vcheck, traceId, ts, ret, sub_ret, msg, …业务字段}`；`ret=0` 成功，`ret=10203 msg=签名验证不合法` 表示缺/错签名。")
A("- **`x-qyopi-sign` 签名已还原并 100% 验证通过**：`hex(HMAC-SHA256(appKey, body + \"&cookie=\"))`。")
A("  - GET：`body` = 原始 query string；POST：`body` = 请求体 JSON 原文；`appKey` = 车机 APK `EdgeUtils.OPI_APP_KEY` 的 `KTnYNMZgDvPSTrdD`。")
A("  - 还原依据：`com.tencent.qqmusic.commercesdk.network.okhttp.NetworkRequest.a(body, appKey)`；316 条抓包校验 100% 命中；")
A("    代码见 `lib/car.js` 的 `opiSign()` / `openApi()`，重放带签名的旧 URL 也可直接成功。")
A("- `h5Cgi`（u6 商业/VIP H5 模块）：comm 必须携带 `tmp_token`（缺失 → `code=1000`），并可选 `traceid`。")
A("- 说明：本文件由 `scripts/build_catalog.py` + `scripts/gen_docs.py` 自动生成；实测结果以 `data/test_report.json` 为准。")
A("")

A("## 1. 功能板块 → API 对照总表")
A("")
A("| 页面/板块/按钮 | API | 关键参数 | 通道 | 实测（带登录凭证）/ 匿名 |")
A("| --- | --- | --- | --- | --- |")
for f in doc["features"]:
    A(f"| {f['feature']} | `{f['api']}` | {f['param']} | {f['channel']} | {f['note']} |")
A("")

sec = 2
for title, pred in GROUPS:
    items = [e for e in doc["apis"] if pred(e)]
    items.sort(key=lambda e: (e["page"], e["api"]))
    A(f"## {sec}. {title}（{len(items)} 个）")
    A("")
    sec += 1
    cur_page = None
    for e in items:
        if e["page"] != cur_page:
            cur_page = e["page"]
            A(f"### {cur_page}")
            A("")
        A(f"#### `{e['api']}`")
        A("")
        if e.get("feature"):
            A(f"- 功能：{e['feature']}")
        A(f"- 宿主：`{e['host']}`　通道：`{e['channel']}`　抓包出现：{e['count']} 次　匿名可测：{'是（无需登录即可取数）' if e.get('anon') else '否（需登录态/动态上下文）'}")
        if e.get("method"):
            A(f"- module：`{e['module']}`　method：`{e['method']}`")
        if e.get("opi_cmd"):
            A(f"- opi_cmd：`{e['opi_cmd']}`")
        pd = PD.get(e["api"])
        if pd:
            A("")
            A(f"> **功能详述**：{pd.get('desc','')}")
            if pd.get("note"):
                A(f"> 提示：{pd.get('note')}")
            A("")
            ps = pd.get("params") or []
            if ps:
                A("| 参数 | 类型 | 必填 | 默认值 | 说明 / 枚举 |")
                A("| --- | --- | --- | --- | --- |")
                for pp in ps:
                    dv = pp.get("def")
                    if pp.get("optional") or dv is None:
                        dvs = "可选，不传"
                    else:
                        dvs = json.dumps(dv, ensure_ascii=False)
                    if len(dvs) > 60:
                        dvs = dvs[:57] + "…"
                    en = f"<br>枚举：{pp.get('en')}" if pp.get("en") else ""
                    A(f"| `{pp['name']}` | {pp.get('type','string')} | {'是' if pp.get('req') else '否'} | `{dvs}` | {pp.get('desc','')}{en} |")
                A("")
        if e.get("samples"):
            A("- 请求参数样例（已脱敏）：")
            A("  ```json")
            for sm in e["samples"][:2]:
                A("  " + json.dumps(sm.get("param"), ensure_ascii=False))
            A("  ```")
        if e.get("quantities", {}).get("query"):
            names = [q["name"] for q in e["quantities"]["query"]]
            A(f"- query 参数（{len(names)}）：`" + "`, `".join(names) + "`")
            biz = [q for q in e["quantities"]["query"] if q["name"] not in (
                "opi_cmd", "qqmusic_access_token", "aes_version", "app_id", "brand", "bus_cv", "car_type",
                "chid", "client_ip", "ct", "cv", "device_id", "login_type", "qqmusic_open_appid",
                "qqmusic_open_id", "opi_device_id", "qimei36", "screen_id", "sign_version", "stream_format",
                "timestamp", "uid", "user_login_type", "tech_version")]
            if biz:
                A("- 业务参数：" + "；".join(f"`{q['name']}={q['sample']}`" for q in biz))
        if e.get("cgi"):
            A("- POST cgi 字段：" + "、".join(f"`{k}`" for k in e["cgi"].keys()))
            if e.get("comm_keys"):
                A("- POST comm 字段：" + "、".join(f"`{k}`" for k in e["comm_keys"]))
        r = e.get("response") or {}
        if r.get("keys"):
            A(f"- 响应字段（ret={r.get('ret')}）：" + "、".join(f"`{k}`" for k in r["keys"]))
            if r.get("data_keys"):
                A("  - data 内字段：" + "、".join(f"`{k}`" for k in r["data_keys"][:30]))
        A("")

out = os.path.join(BASE, "docs", "API.md")
open(out, "w", encoding="utf-8").write("\n".join(lines) + "\n")
print("wrote", out, len(lines), "lines")
