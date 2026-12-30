#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 mitm 抓包（flows_car*.jsonl）与 UI 探索日志（explore_log.jsonl）生成车机版 API 目录。

用法:
    python scripts/build_catalog.py --flows ../../apk-car/flows_car.jsonl ../../apk-car/flows_car2.jsonl \
        --explore ../../apk-car/explore_log.jsonl --out data/apis.json

输出前对凭证值做脱敏：qqmusic_access_token / qqmusic_refresh_token / authst / sign /
qimei36 / device_id / opi_device_id / guid / uid / uin / vkey / token 等。
"""
import argparse
import base64
import json
import os
import sys
import re
import urllib.parse
import zlib

SENSITIVE = (
    "token", "authst", "sign", "qimei", "qimei36", "device_id", "opi_device_id",
    "openudid", "udid", "guid", "uid", "uin", "qqmusic_open_id", "vkey", "key",
    "refresh", "sid", "aes", "ip", "phone", "cookie", "auth",
)


def is_sensitive(key):
    k = key.lower()
    if k in ("sg", "sig", "signature", "tokenuin"):
        return True
    return any(s == k or s in k for s in SENSITIVE)


# 无登录凭证（无任何环境变量）也能拿到数据的接口（实测清单，见 README / 本地测试台）
ANON_APIS = set("""music.qqmusicCar.HomePageSvr/GetNavTabConf
music.qqmusicCar.HomePageSvr/GetRecmPageConfV3
music.qqmusicCar.AdvertConfSvr/GetAdvertConf
music.qqmusicCar.MinePageSvr/GetMineConfV3
music.qqmusicCar.UniteConfSvr/GetUniteConfV3
music.qqmusicCar.UniteConfSvr/GetTextConf
music.qqmusicCar.UniteConfSvr/GetOrnamentConf
music.qqmusicCar.HifiPageSvr/Get51AlbumInfo
music.qqmusicCar.SingerInfoSvr/GetSingerInfo
music.longRadioCar.LongRadioCarContent/GetChannelPage
music.longRadioCar.LongRadioCarCategoryRelationServer/getFstClsInfo
music.longRadioCar.LongRadioCarCategoryRelationServer/getSndClsInfo
music.longRadioCar.LongRadioCarModule/GetModuleContentPage
music.longRadioCar.LongRadioCarToplist/LongRadioCarGetTop
UniteConfig.UniteConfigRead/GetUniteConfig
music.vipsalecgi.CarCashierCgi/GetCarVipCashier
music.salecgi.ScanOrderCgi/PlaceScanOrder
music.salecgi.ScanOrderCgi/GetScanOrderState
music.salecgi.ScanOrderCgi/GetScanOrder
music.shortUrl.sUrl/LongToShort
opi:fcg_music_custom_search.fcg
opi:fcg_music_custom_get_smartbox.fcg
opi:fcg_music_custom_get_hotkeylist.fcg
opi:fcg_music_custom_query_singer_list.fcg
opi:fcg_music_custom_get_song_info_batch.fcg
opi:fcg_music_custom_get_lyric.fcg
opi:fcg_music_custom_get_album_detail.fcg
opi:fcg_music_custom_get_songlist_detail.fcg
opi:fcg_music_custom_individual_radio.fcg
opi:fcg_music_custom_get_area.fcg
opi:fcg_music_get_cdn_config.fcg
opi:fcg_music_get_ocs_config.fcg
opi:fcg_music_custom_get_toplist_info.fcg
opi:fcg_music_custom_get_toplist.fcg
opi:fcg_music_custom_get_songlist_meta.fcg
opi:fcg_music_custom_get_singer_list.fcg
opi:fcg_music_custom_get_singer_info.fcg
opi:fcg_music_custom_get_singer_album.fcg
opi:GetAlgorithmPlConf
opi:GetPremiumAlbumList
opi:GetSquareTab
opi:IotCommerceListSoundQualityInfos
opi:GetCommerceGlobalConf
opi:GetPlayerStyleList
opi:IotCommerceQueryUnblockInfo
opi:ListMemberGuideItems
opi:ListPopupQueue
opi:GetSearchEntryConf
opi:GetSimpleTrackInfoForSdkInit""".split())


def redact_value(key, val):
    if is_sensitive(key):
        return "<REDACTED>"
    if key == "tech_version" and isinstance(val, str) and "|" in val:
        return val.split("|", 1)[0] + "|<REDACTED>"
    if isinstance(val, str) and len(val) > 32:
        return val[:24] + "…<TRUNC>"
    if isinstance(val, str) and re.fullmatch(r"[0-9a-f]{32,}", val):
        return "<REDACTED>"
    return val


def redact_query(url):
    """返回 [(key, value)]，敏感字段值替换。"""
    u = urllib.parse.urlparse(url)
    out = []
    for k, v in urllib.parse.parse_qsl(u.query, keep_blank_values=True):
        out.append([k, redact_value(k, v)])
    return out


def redact_obj(obj):
    if isinstance(obj, dict):
        return {k: redact_value(k, redact_obj(v)) for k, v in obj.items()}
    if isinstance(obj, list):
        return [redact_obj(x) for x in obj]
    if isinstance(obj, str) and len(obj) > 64:
        return obj[:64] + "…"
    return obj


def decode_body(raw):
    if not raw:
        return None
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        pass
    for off in range(0, min(24, len(raw))):
        if raw[off:off + 2] in (b"x\x9c", b"x\x01", b"x\xda"):
            try:
                d = zlib.decompress(raw[off:])
                try:
                    return json.loads(d.decode("utf-8"))
                except Exception:
                    return None
            except Exception:
                pass
    return None


def load_flows(paths):
    """解析 jsonl，返回 (requests_by_key, responses_by_key)；key=(file_idx, seq) 避免多文件 seq 重号。"""
    reqs, resps = {}, {}
    for fi, path in enumerate(paths):
        for line in open(path, encoding="utf-8", errors="replace"):
            try:
                r = json.loads(line)
            except Exception:
                continue
            raw = base64.b64decode(r.get("body_b64") or "")
            r["_decoded"] = decode_body(raw) if raw else None
            key = (fi, r["seq"])
            r["_file"] = fi
            if r["kind"] == "request":
                reqs[key] = r
            else:
                resps[key] = r
    return reqs, resps


PAGE_TABLE = {
    # api -> [页面, 板块/按钮]
    "music.qqmusicCar.HomePageSvr/GetNavTabConf": ["全局", "顶部导航 Tab 配置(我的/推荐/全景声/高品质/听书)"],
    "music.qqmusicCar.HomePageSvr/GetRecmPageConfV3": ["推荐", "首页推荐卡片配置(For You/每日30首/听歌报告/百万收藏)"],
    "music.qqmusicCar.AdvertConfSvr/GetAdvertConf": ["推荐/首页", "广告位配置"],
    "UniteConfig.UniteConfigRead/GetUniteConfig": ["全局", "统一配置(主题/装扮/活动)"],
    "music.qqmusicCar.UniteConfSvr/GetUniteConfV3": ["全局", "统一配置 V3"],
    "music.qqmusicCar.UniteConfSvr/GetTextConf": ["全局", "文案配置"],
    "music.qqmusicCar.UniteConfSvr/GetOrnamentConf": ["我的", "装扮中心/播放器样式"],
    "music.qqmusicCar.MinePageSvr/GetMineConfV3": ["我的", "我的页配置(最近播放/我的收藏/本地音乐/自建歌单/会员中心/定制主题)"],
    "music.qqmusicCar.SingerInfoSvr/GetSingerInfo": ["歌手页", "播放页更多→歌手"],
    "music.qqmusicCar.HifiPageSvr/Get51AlbumInfo": ["全景声", "5.1 环绕声专辑"],
    "music.longRadioCar.LongRadioCarContent/GetChannelPage": ["听书", "听书首页 v_shelf(全部分类/相声小品/全部小说/最近播放/热门小说榜)"],
    "music.longRadioCar.LongRadioCarCategoryRelationServer/getFstClsInfo": ["听书", "全部分类→一级分类"],
    "music.longRadioCar.LongRadioCarCategoryRelationServer/getSndClsInfo": ["听书", "分类列表(玄幻/悬疑推理/全部小说)+ 筛选/排序(付费方式/热门/最新)"],
    "music.longRadioCar.LongRadioCarModule/GetModuleContentPage": ["听书", "模块内容页(相声小品)"],
    "music.longRadioCar.LongRadioCarToplist/LongRadioCarGetTop": ["听书", "热门小说榜/飙升榜/新书榜/VIP 榜"],
    # u6 商业/VIP (H5 车机会员中心)
    "music.vipsalecgi.CarCashierCgi/GetCarVipCashier": ["我的→会员中心(H5)", "车机会员收银台"],
    "music.vipsalecgi.CarCashierCgi/GetCarDeviceVipCashier": ["我的→会员中心(H5)", "车机设备会员收银台"],
    "music.vipsalecgi.CarCashierCgi/GetCarVipShop": ["我的→会员中心(H5)", "车机会员商品列表"],
    "music.vipsalecgi.CarPlayCgi/GetWelfareActivityPage": ["我的→会员中心(H5)", "福利活动页"],
    "userInfo.VipQueryServer/SRFVipQuery_V2": ["全局", "会员状态查询"],
    "music.giftsQuery.GiftsQuerySvr/CountAvailableAsserts": ["我的→会员中心(H5)", "可用礼品/权益数量"],
    "music.salecgi.ScanOrderCgi/PlaceScanOrder": ["我的→会员中心(H5)", "扫码下单"],
    "music.salecgi.ScanOrderCgi/GetScanOrder": ["我的→会员中心(H5)", "查询扫码订单"],
    "music.salecgi.ScanOrderCgi/GetScanOrderState": ["我的→会员中心(H5)", "轮询订单状态"],
    "music.vipcgi.AuthTokenCgi/GenAuthToken": ["我的→会员中心(H5)", "生成支付鉴权 token"],
    "music.shortUrl.sUrl/LongToShort": ["我的→会员中心(H5)", "长链转短链"],
    "userInfo.BaseUserInfoServer/get_user_baseinfo_v2": ["全局", "基础用户信息"],
    # opi
    "opi:IotCommerceListSoundQualityInfos": ["设置→音质 / 播放页音质", "可用音质档位列表"],
    "opi:GetCommerceGlobalConf": ["设置→音质 / 会员", "全局商业化配置"],
    "opi:GetPlayerStyleList": ["设置→装扮中心 / 播放页", "播放器样式列表(黑胶/唱片机)"],
    "opi:GetCommerceCardInfo": ["播放页/会员", "商业化引导卡片"],
    "opi:IotCommerceQueryUnblockInfo": ["播放页", "播放拦截/试听权限判定"],
    "opi:ListMemberGuideItems": ["会员/高品质", "会员引导项"],
    "opi:ListPopupQueue": ["首页冷启动", "弹窗队列"],
    "opi:IotCommerceRegisterPushDeviceInfo": ["全局", "注册推送设备"],
    "opi:fcg_music_oauth_get_accesstoken.fcg": ["全局(登录)", "刷新开放平台 access_token"],
    "opi:fcg_music_get_cdn_config.fcg": ["全局", "CDN 域名配置"],
    "opi:fcg_music_get_ocs_config.fcg": ["全局", "OCS/配置下发"],
    "opi:fcg_music_report_iot_device_info.fcg": ["全局", "上报 IoT 设备信息"],
    "opi:fcg_music_rpc_green_vip_info.fcg": ["我的/会员", "绿钻会员信息"],
    "opi:fcg_music_custom_search.fcg": ["搜索", "搜索结果(t=999综合/0歌曲/3歌单/8专辑/15歌手/12有声/视频)"],
    "opi:GetSearchEntryConf": ["搜索", "搜索页入口配置(歌手/排行榜/分类歌单/热搜)"],
    "opi:fcg_music_custom_get_hotkeylist.fcg": ["搜索", "热搜榜/搜索发现"],
    "opi:fcg_music_custom_get_smartbox.fcg": ["搜索", "输入联想"],
    "opi:fcg_music_custom_query_singer_list.fcg": ["搜索结果→歌手", "歌手列表"],
    "opi:fcg_music_custom_get_song_info_batch.fcg": ["播放/列表", "批量歌曲信息(含播放链接)"],
    "opi:GetSimpleTrackInfoForSdkInit": ["播放/列表", "简化曲目信息(SDK 初始化/播放队列)"],
    "opi:fcg_music_custom_get_lyric.fcg": ["播放页", "歌词(QRC)"],
    "opi:fcg_music_custom_get_album_detail.fcg": ["专辑页/听书详情/有声详情", "专辑/有声书详情"],
    "opi:fcg_music_custom_get_songlist_detail.fcg": ["歌单详情", "歌单详情"],
    "opi:fcg_music_custom_get_songlist_self.fcg": ["我的", "自建歌单列表"],
    "opi:fcg_music_custom_oper_songlist_square.fcg": ["我的", "歌单广场操作(cmd=3)"],
    "opi:fcg_get_fav_album_list.fcg": ["我的收藏→专辑", "收藏专辑列表"],
    "opi:fcg_get_long_audio_fav_list.fcg": ["我的收藏→有声", "收藏有声列表"],
    "opi:fcg_music_custom_get_play_recently.fcg": ["最近播放", "最近播放(type=1歌曲/2专辑/3歌单/4有声/6播客/12MV/14?)"],
    "opi:fcg_music_custom_report_play_recently.fcg": ["播放页", "上报最近播放"],
    "opi:fcg_music_custom_report_listening_music.fcg": ["播放页", "上报收听(听歌报告/猜你喜欢)"],
    "opi:fcg_music_custom_get_area.fcg": ["推荐/搜索", "内容专区(排行榜/分类)"],
    "opi:fcg_music_custom_get_otherplat_listeninglist.fcg": ["推荐/我的", "其他平台迁移歌单"],
    "opi:fcg_music_custom_get_therapy_list.fcg": ["推荐", "疗愈/助眠列表"],
    "opi:fcg_music_custom_buy_record.fcg": ["我的", "购买记录"],
    "opi:fcg_music_custom_individual_radio.fcg": ["推荐", "个性电台"],
    "opi:GetAIDJSongText": ["播放页→AI 伴听", "AI DJ 歌曲解说文本"],
    "opi:GetAiDJSongTTS": ["播放页→AI 伴听", "AI DJ 解说 TTS"],
    "opi:AIDJAiAssist": ["播放页→AI 伴听", "AI 助手对话"],
    "opi:PollAIDJAiAssistMessageChunk": ["播放页→AI 伴听", "拉取 AI 回复分片(流式)"],
    # 其它业务域名
    "host:c6.y.qq.com/base/fcgi-bin/getsession": ["全局", "会话/登录态"],
    "host:c6.y.qq.com/base/fcgi-bin/musichall/fcgi-bin/fcg_iphone_lua_scripts.fcg": ["全局", "Lua 脚本下发"],
    "host:c6.y.qq.com/base/fcgi-bin/upgrade/fcgi-bin/fcg_unite_update": ["设置", "版本更新检查"],
    "host:c.y.qq.com/base/fcgi-bin/fcg_check": ["全局", "出口 IP 检测"],
    "host:y.qq.com/n2/m/basic/client/carvip": ["我的→会员中心", "车机会员 H5(收银台/权益页)"],
    "host:tmead.y.qq.com/maproxy/getAd": ["推荐/播放页", "广告请求"],
    "host:tmead.y.qq.com/maproxy/getPbCompressAd": ["推荐/播放页", "压缩广告"],
    "host:tmead.y.qq.com/mareportsimp/ReportSimpleBatch": ["全局", "广告曝光上报"],
    "host:ad.tencentmusic.com/sdk/config": ["全局", "广告 SDK 配置"],
    "host:ad.tencentmusic.com/config/uni": ["全局", "广告统一配置"],
    "host:httpdns.kg.qq.com/api/v2/d": ["全局", "HTTPDNS 解析"],
    "host:stat.y.qq.com/sdk/fcgi-bin/sdk.fcg": ["全局", "灯塔统计 SDK"],
    "host:stat6.y.qq.com/sdk/fcgi-bin/sdk.fcg": ["全局", "灯塔统计 SDK"],
    "host:stat6.y.qq.com/android/fcgi-bin/imusic_tj": ["全局", "客户端行为上报"],
    "host:stat6.y.qq.com/ext/fcgi-bin/fcg_web_access_stat.fcg": ["全局", "H5 访问统计"],
    "host:report.tencentmusic.com/api/v1/perf": ["全局", "性能上报"],
    "host:report.tencentmusic.com/api/v1/crash": ["全局", "崩溃上报"],
}


def classify(req, body):
    host = req["host"]
    url = req["url"]
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(url).query, keep_blank_values=True))
    if host in ("car.y.qq.com", "u6.y.qq.com"):
        if isinstance(body, dict):
            for k, v in body.items():
                if isinstance(v, dict) and v.get("module") and v.get("method"):
                    return {
                        "api": f"{v['module']}/{v['method']}",
                        "channel": "car-cgi" if host == "car.y.qq.com" else "u6-musics",
                        "host": host,
                        "module": v["module"],
                        "method": v["method"],
                        "method_field": v["method"],
                        "method_name": k,
                        "param": redact_obj(v.get("param") or {}),
                    }
        return None
    if host.startswith("qplaycloud"):
        if isinstance(body, dict) and isinstance(body.get("cgi"), dict):
            cgi = body["cgi"]
            return {
                "api": "opi:" + cgi.get("opi_cmd", ""),
                "channel": "opi-post",
                "host": host,
                "opi_cmd": cgi.get("opi_cmd"),
                "cgi": redact_obj(cgi),
                "comm_keys": sorted((body.get("comm") or {}).keys()),
            }
        if q.get("opi_cmd"):
            return {
                "api": "opi:" + q["opi_cmd"],
                "channel": "opi-get",
                "host": host,
                "opi_cmd": q["opi_cmd"],
                "query": redact_query(url),
            }
        return None
    # 其它业务域名：按 host+path 归类
    p = urllib.parse.urlparse(url)
    if host in ("y.gtimg.cn", "qpic.y.qq.com", "music-file.y.qq.com", "isure6-stream-xyy6.tencentmusic.com",
                "isure6.stream.qqmusic.qq.com"):
        return {"api": "cdn:" + host, "channel": "cdn", "host": host,
                "query": redact_query(url) if p.query else []}
    api = "host:" + host + p.path
    return {"api": api, "channel": "other", "host": host, "query": redact_query(url) if p.query else []}


def summarize_resp(resp_body):
    out = {"keys": [], "ret": None}
    if not isinstance(resp_body, dict):
        return out
    out["keys"] = list(resp_body.keys())[:20]
    for k in ("ret", "code", "sub_ret"):
        if k in resp_body:
            out["ret"] = resp_body[k]
            break
    # 车机 musics.fcg 响应：{code, <req_0>: {code, data}}
    for k, v in resp_body.items():
        if isinstance(v, dict) and k not in ("comm",) and ("code" in v or "data" in v):
            data = v.get("data")
            out["ret"] = v.get("code", out["ret"])
            if isinstance(data, dict):
                out["data_keys"] = list(data.keys())[:30]
            break
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--flows", nargs="+", required=True)
    ap.add_argument("--explore", default=None)
    ap.add_argument("--out", default="data/apis.json")
    ap.add_argument("--pages-out", default="data/pages.json")
    args = ap.parse_args()

    reqs, resps = load_flows(args.flows)
    apis = {}
    order = []
    for fk in sorted(reqs):
        r = reqs[fk]
        rfile, seq = fk
        info = classify(r, r.get("_decoded"))
        if not info:
            continue
        key = info["api"]
        if key.startswith("host:szugcfile.y.qq.com/iotmodiovoice"):
            key = "host:szugcfile.y.qq.com/iotmodiovoice"
        if key.startswith("cdn:") or key.startswith("host:"):
            # 只保留去重后的 host+path，样本取一条
            pass
        e = apis.setdefault(key, {
            "api": key,
            "channel": info["channel"],
            "host": info["host"],
            "module": info.get("module"),
            "method": info.get("method"),
            "opi_cmd": info.get("opi_cmd"),
            "count": 0,
            "quantities": {},
            "methods": set(),
            "samples": [],
            "response": {"keys": [], "ret": None},
        })
        e["count"] += 1
        e["methods"].add(r["method"])
        if info.get("param") is not None:
            e["samples"].append({"method": r["method"], "param": info["param"], "seq": seq})
        if info.get("query"):
            e["quantities"].setdefault("query", [])
            names = [k for k, _ in info["query"]]
            # 存一份完整 query 样例 + 去重参数名
            for k, v in info["query"]:
                if k not in [x["name"] for x in e["quantities"]["query"]]:
                    e["quantities"]["query"].append({"name": k, "sample": v})
        if info.get("cgi") is not None:
            e["cgi"] = info["cgi"]
            e["comm_keys"] = info.get("comm_keys", [])
        resp = resps.get((rfile, seq))
        if resp and isinstance(resp.get("_decoded"), dict) and not e["response"]["keys"]:
            e["response"] = summarize_resp(resp["_decoded"])
            e["response"]["sample_seq"] = seq

        # 按具体路径登记未在 PAGE_TABLE 中的补充项
    EXTRA_PAGE = {
        "host:c6.y.qq.com/musichall/fcgi-bin/fcg_iphone_lua_scripts.fcg": ["全局", "Lua 脚本下发"],
        "host:c6.y.qq.com/upgrade/fcgi-bin/fcg_unite_update": ["设置", "版本更新检查"],
        "host:szugcfile.y.qq.com/iotmodiovoice": ["播放页→AI 伴听", "AI DJ 语音(TTS)静态音频"],
        "host:y.qq.com/n2/m/basic/client/carvip": ["我的→会员中心", "车机会员 H5(收银台/权益页)"],
        "host:y.qq.com/lib/commercial/tracer/dyeing.json": ["我的→会员中心", "H5 埋点/染色配置"],
        "host:y.qq.com/mediastyle/global/fonts": ["我的→会员中心", "H5 字体资源"],
        "host:y.qq.com/favicon.ico": ["我的→会员中心", "H5 站点图标"],
        "host:stat6.y.qq.com/h5/": ["全局", "H5 统计上报"],
        "host:14.116.241.68/maproxy/getPbCompressAd": ["推荐/播放页", "压缩广告(按 IP 直连)"],
        "host:113.96.19.166/maproxy/getPbCompressAd": ["推荐/播放页", "压缩广告(按 IP 直连)"],
    }

    def extra_page(k):
        for prefix, v in EXTRA_PAGE.items():
            if k.startswith(prefix):
                return v
        if k.startswith("cdn:"):
            return ["静态资源", "封面/歌单图/音频流 CDN"]
        if k.startswith("host:szugcfile.y.qq.com/"):
            return ["播放页→AI 伴听", "AI DJ 语音(TTS)静态音频"]
        if "maproxy" in k and "Ad" in k:
            return ["推荐/播放页", "广告请求"]
        return None

    # 页面归属
    for k, e in apis.items():
        page = PAGE_TABLE.get(k) or extra_page(k)
        e["page"] = page[0] if page else "未分类"
        e["feature"] = page[1] if page else ""
        e["methods"] = sorted(e["methods"])
        # 控制样例数量
        e["samples"] = e["samples"][:4]
        e["anon"] = k in ANON_APIS

    # 探索日志：label → apis（保留作页面覆盖证据）
    ui = []
    if args.explore and os.path.exists(args.explore):
        for line in open(args.explore, encoding="utf-8", errors="replace"):
            try:
                r = json.loads(line)
            except Exception:
                continue
            ui.append({"label": r.get("label"), "action": r.get("action"), "apis": r.get("apis", [])})

    FEATURE_ROWS = [
        ("顶部导航 Tab 我的/推荐/全景声/高品质/听书（无底部导航栏）", "music.qqmusicCar.HomePageSvr/GetNavTabConf", "{}", "车机 musics.fcg", "已实测 PASS"),
        ("我的 → 最近播放（歌曲/专辑/歌单/有声/播客/MV）", "opi:fcg_music_custom_get_play_recently.fcg", "type=1/2/3/4/6/12", "开放平台 GET", "已实测 PASS"),
        ("我的 → 我的收藏（歌曲/专辑/歌单/有声/播客/MV/歌手/5.1）", "opi:fcg_get_fav_album_list.fcg(type=0/1/2)、opi:fcg_get_long_audio_fav_list.fcg", "limit/offset/type", "开放平台 GET", "已实测 PASS"),
        ("我的 → 本地音乐", "（本地扫描，无网络请求）", "", "", ""),
        ("我的 → 自建歌单", "opi:fcg_music_custom_get_songlist_self.fcg + opi:fcg_music_custom_get_songlist_detail.fcg", "dissid", "开放平台 GET", "已实测 PASS"),
        ("我的 → 会员中心(H5 收银台)", "music.vipsalecgi.CarCashierCgi/GetCarVipCashier 等", "见 u6 商业接口", "u6 musics.fcg(_webcgikey)", "已实测 PASS（h5Cgi 需 tmp_token）"),
        ("我的 → 定制主题/装扮中心", "music.qqmusicCar.UniteConfSvr/GetOrnamentConf", "type=0", "车机 musics.fcg", "已实测 PASS"),
        ("推荐 → For You / 每日30首 / 听歌报告 / 百万收藏 / also-like", "music.qqmusicCar.HomePageSvr/GetRecmPageConfV3", "{}", "车机 musics.fcg", "已实测 PASS"),
        ("推荐 → 个性电台", "opi:fcg_music_custom_individual_radio.fcg", "scene=0", "开放平台 GET", "已实测 PASS"),
        ("推荐 → 疗愈/助眠", "opi:fcg_music_custom_get_therapy_list.fcg", "{}", "开放平台 GET", "已实测 PASS"),
        ("推荐 → 内容专区", "opi:fcg_music_custom_get_area.fcg", "id=660/661/565/695, types", "开放平台 GET", "已实测 PASS"),
        ("全景声 → 5.1 环绕声", "music.qqmusicCar.HifiPageSvr/Get51AlbumInfo", "offset/num", "车机 musics.fcg", "已实测 PASS"),
        ("高品质 → 臻品母带/Hi-Res/黑胶", "opi:IotCommerceListSoundQualityInfos + opi:GetPlayerStyleList", "id/type", "开放平台 POST", "已实测 PASS"),
        ("听书 → 首页/全部分类/相声小品/全部小说", "music.longRadioCar.LongRadioCarContent/GetChannelPage、LongRadioCarModule/GetModuleContentPage", "categoryId/channelId/page/moduleId", "车机 musics.fcg", "已实测 PASS"),
        ("听书 → 分类+筛选+排序", "music.longRadioCar.LongRadioCarCategoryRelationServer/getFstClsInfo、getSndClsInfo", "fst_id/snd_id/sort_type/filters", "车机 musics.fcg", "已实测 PASS"),
        ("听书 → 热门小说榜/飙升/新书/VIP", "music.longRadioCar.LongRadioCarToplist/LongRadioCarGetTop", "topId/subId", "车机 musics.fcg", "已实测 PASS"),
        ("听书 → 有声详情/播放", "opi:fcg_music_custom_get_album_detail.fcg + opi:fcg_music_custom_get_song_info_batch.fcg", "album_id/token/begin", "开放平台 GET", "已实测 PASS"),
        ("播放页 → 歌词", "opi:fcg_music_custom_get_lyric.fcg", "song_id/song_mid/qrc_no_enc=0", "开放平台 GET", "已实测 PASS"),
        ("播放页 → 音质切换", "opi:IotCommerceListSoundQualityInfos + music.vipcgi.AuthTokenCgi/GenAuthToken", "quality/blockID", "开放平台 POST/u6", "已实测 PASS"),
        ("播放页 → 音效/均衡器", "（本地播放器音效，无网络请求）", "", "", ""),
        ("播放页 → 更多 → 歌手/专辑/高潮/过渡", "music.qqmusicCar.SingerInfoSvr/GetSingerInfo；opi:fcg_music_custom_get_album_detail.fcg", "singer_mid/album_id", "车机/开放平台", "已实测 PASS"),
        ("播放页 → 更多 → 播放设置/下载/桌面歌词/推荐偏好/加入歌单", "（本地设置或无抓包写请求）", "", "", ""),
        ("播放页 → 下一曲/自动切歌", "opi:fcg_music_custom_report_play_recently.fcg、opi:fcg_music_custom_report_listening_music.fcg", "id/type/PlayList/PauseFlag", "开放平台 GET", "已实测 PASS"),
        ("播放页 → AI 伴听(歌词解说/TTS/对话)", "opi:GetAIDJSongText、opi:GetAiDJSongTTS、opi:AIDJAiAssist、opi:PollAIDJAiAssistMessageChunk", "songId/sessionId/text/msgID", "开放平台 POST", "已实测 PASS"),
        ("搜索 → 入口/热搜/联想/结果", "opi:GetSearchEntryConf、opi:fcg_music_custom_get_hotkeylist.fcg、opi:fcg_music_custom_get_smartbox.fcg、opi:fcg_music_custom_search.fcg", "w/t(num,p,t)/mod", "开放平台 GET/POST", "已实测 PASS"),
        ("搜索 → 歌手索引", "opi:fcg_music_custom_query_singer_list.fcg", "query/page/page_size", "开放平台 GET", "已实测 PASS"),
        ("搜索 → 排行榜/分类歌单", "opi:GetCommerceCardInfo / host:y.qq.com H5（由 web 容器渲染）", "", "", ""),
        ("设置 → 音质/音效/装扮/更新", "opi:IotCommerceListSoundQualityInfos、opi:GetPlayerStyleList、host:c6.y.qq.com/upgrade/fcgi-bin/fcg_unite_update", "", "开放平台/u6", "已实测 PASS"),
        ("全局 → 首页配置", "music.qqmusicCar.UniteConfSvr/GetUniteConfV3、GetTextConf", "{}", "车机 musics.fcg", "已实测 PASS"),
        ("全局 → 统一配置(收拾台)", "UniteConfig.UniteConfigRead/GetUniteConfig", "timestamp/ct/cv", "车机 musics.fcg", "已实测 PASS"),
        ("全局 → 广告", "music.qqmusicCar.AdvertConfSvr/GetAdvertConf；tmead.y.qq.com/maproxy/getAd/getPbCompressAd", "", "", ""),
    ]
    out = {
        "meta": {
            "app": "com.tencent.qqmusiccar",
            "version": "3.19.0.2 (3190002)",
            "device": "MuMu Android 15 1920x1080",
            "flows": args.flows,
            "api_count": len(apis),
        },
        "apis": list(apis.values()),
        "features": [{"feature": f[0], "api": f[1], "param": f[2], "channel": f[3], "note": f[4]} for f in FEATURE_ROWS],
    }
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    json.dump(out, open(args.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(ui, open(args.pages_out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"apis={len(apis)} ui_actions={len(ui)} -> {args.out}")

    # 按通道统计
    from collections import Counter
    c = Counter(e["channel"] for e in apis.values())
    for k, v in c.most_common():
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
