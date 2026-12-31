#!/usr/bin/env node
'use strict';
// 全量冒烟：逐个真打 data/apis.json 中的接口，产出 data/test_report.json + 控制台表格
// 用法:
//   node scripts/smoke_api.js                 # 全部
//   node scripts/smoke_api.js --channel car-cgi   # 只测某通道
//   node scripts/smoke_api.js --limit 20
// 环境变量（可选）: CAR_API_BASE / CAR_ACCESS_TOKEN / CAR_QIMEI36
const fs = require('fs');
const path = require('path');
const { carCgi, h5Cgi, openApi } = require('../lib/car');

// 登录态：环境变量优先，其次读 data/session.json（扫码登录后自动可用，无需手工 export）
let _sess = null;
try { _sess = require('../lib/session').getSession(); } catch (e) { /* 未登录 */ }
const ACCESS_TOKEN = process.env.CAR_ACCESS_TOKEN || (_sess && _sess.accessToken) || '';
const REFRESH_TOKEN = process.env.CAR_REFRESH_TOKEN || (_sess && _sess.refreshToken) || '';

const BASE = path.join(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(BASE, 'data', 'apis.json'), 'utf8'));

const argv = process.argv.slice(2);
const arg = (name) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : null; };
const onlyChannel = arg('channel');
const onlyApi = arg('api');
const limit = parseInt(arg('limit') || '0', 10);

// 各车机模块的参数模板（取自抓包样例）
const CAR_PARAMS = {
  'music.qqmusicCar.HomePageSvr/GetNavTabConf': {},
  'music.qqmusicCar.HomePageSvr/GetRecmPageConfV3': {},
  'music.qqmusicCar.AdvertConfSvr/GetAdvertConf': {},
  'music.qqmusicCar.UniteConfSvr/GetUniteConfV3': {},
  'music.qqmusicCar.UniteConfSvr/GetTextConf': {},
  'music.qqmusicCar.UniteConfSvr/GetOrnamentConf': { type: 0 },
  'music.qqmusicCar.MinePageSvr/GetMineConfV3': {},
  'music.qqmusicCar.SingerInfoSvr/GetSingerInfo': { singer_mid: '004Nd1Ks0sVf8b' },
  'music.qqmusicCar.HifiPageSvr/Get51AlbumInfo': { offset: 0, num: 5 },
  'music.longRadioCar.LongRadioCarContent/GetChannelPage': { categoryId: '7', channelId: '11', page: 1 },
  'music.longRadioCar.LongRadioCarCategoryRelationServer/getFstClsInfo': {},
  'music.longRadioCar.LongRadioCarCategoryRelationServer/getSndClsInfo': {
    fst_id: 1198, snd_id: 1203, sort_type: 5, begin: 0, number: 5, filters: [],
  },
  'music.longRadioCar.LongRadioCarModule/GetModuleContentPage': { moduleId: 142, page: 1 },
  'music.longRadioCar.LongRadioCarToplist/LongRadioCarGetTop': { topId: 4013, subId: 1198 },
  'UniteConfig.UniteConfigRead/GetUniteConfig': { timestamp: String(Date.now()), ct: 26, cv: 3190002 },
};

// u6 商业/VIP 模块（走 carCgi 即可）
const U6_PARAMS = {
  'music.vipsalecgi.CarCashierCgi/GetCarVipCashier': { thirdPartyChannelID: '10049404', priceOfferGroupIDs: [1000127], reportSource: 'jqy_car_apk', channelFilter: 1 },
  'music.vipsalecgi.CarCashierCgi/GetCarDeviceVipCashier': {},
  'music.vipsalecgi.CarCashierCgi/GetCarVipShop': {},
  'music.vipsalecgi.CarPlayCgi/GetWelfareActivityPage': { pageToken: '', pageSize: 1, channelID: '10049404' },
  'userInfo.VipQueryServer/SRFVipQuery_V2': { Encuins: [process.env.CAR_MASKED_UIN || 'NevioiEz7i4*'] },
  'music.giftsQuery.GiftsQuerySvr/CountAvailableAsserts': {},
  'userInfo.BaseUserInfoServer/get_user_baseinfo_v2': { euin: process.env.CAR_MASKED_UIN || 'NevioiEz7i4*' },
  'music.salecgi.ScanOrderCgi/PlaceScanOrder': {
    offerID: 'car_hhlz_1328362', activityIDs: [], businessType: 2,
    extra: { carChannelID: '10049404', timestamp: '1798597840', sign: '1509c986ab277735', after_payment: '{}', platform: '1' },
  },
};
// 依赖登录态的 u6 模块（缺登录/h5 上下文会返回 1000/104400）
const U6_LOGIN = new Set(['userInfo.BaseUserInfoServer/get_user_baseinfo_v2']);
const U6_PARAMS_EXTRA = {
  'userInfo.BaseUserInfoServer/get_user_baseinfo_v2': { euin: process.env.CAR_EUIN || process.env.CAR_OPEN_ID || '' },
  'music.salecgi.ScanOrderCgi/GetScanOrder': { scanOrderID: '202612304652597927762' },
  'music.salecgi.ScanOrderCgi/GetScanOrderState': { scanOrderID: '202612304652597927762' },
  'music.shortUrl.sUrl/LongToShort': { longUrl: 'https://y.qq.com/m/basic/client/carvip/home/index.html', expire: 864000, needQRCode: 1, qrParam: { size: 150, margin: 1, format: 1 }, token: 'backdoor' },
};

// 开放平台 GET 接口参数模板（Formal 字段，除 opi_cmd）
const OPI_GET_PARAMS = {
  'fcg_music_custom_search.fcg': { w: '周杰伦', t: 0, num: 10, p: 1, source: 0, support_dolby: 0, file_format: 264, max_file_type: 50 },
  'fcg_music_custom_get_hotkeylist.fcg': { mod: 1, t: '0,2,1,5,6,9' },
  'fcg_music_custom_get_smartbox.fcg': { w: '周杰伦' },
  'fcg_music_custom_query_singer_list.fcg': { query: '周杰伦', page: 1, page_size: 10 },
  'fcg_music_custom_get_song_info_batch.fcg': { song_id: 1340103, no_url: 1, player_status: 1 },
  'fcg_music_custom_get_lyric.fcg': { song_id: 371951260, song_mid: '001jiVJZ45D0Ee', qrc_no_enc: 0 },
  'fcg_music_custom_get_album_detail.fcg': { album_id: 13210184, page: 0, size: 1, fav_state: 1 },
  'fcg_music_custom_get_songlist_detail.fcg': { dissid: 2384797268, page: 0, page_size: 50, pagemode: 0, source: 0 },
  'fcg_get_fav_album_list.fcg': { limit: 20, offset: 0, type: 2 },
  'fcg_get_long_audio_fav_list.fcg': { limit: 20, offset: 0, type: 2 },
  'fcg_music_custom_get_play_recently.fcg': { type: 1, updateTime: 0 },
  'fcg_music_custom_get_songlist_self.fcg': {},
  'fcg_music_custom_oper_songlist_square.fcg': { cmd: 3 },
  'fcg_music_custom_buy_record.fcg': { pageToken: 1, tag: 1 },
  'fcg_music_custom_get_otherplat_listeninglist.fcg': {},
  'fcg_music_custom_get_therapy_list.fcg': {},
  'fcg_music_custom_individual_radio.fcg': { scene: 0 },
  'fcg_music_custom_get_area.fcg': { id: 661, types: '1004,1006,1005' },
  'fcg_music_get_cdn_config.fcg': { guid: '0000000014b1d70c000001a2b14a061a', use_new_domain: 1, protocol: 1 },
  'fcg_music_get_ocs_config.fcg': {},
  'fcg_music_rpc_green_vip_info.fcg': { need_acct_info: 1 },
  'fcg_music_custom_report_play_recently.fcg': { id: 371951260, type: 2 },
  'fcg_music_custom_report_listening_music.fcg': { PauseFlag: 'false', PlayList: '371951260,', RemainingTime: '180000', Songid: '371951260', Songmid: '001jiVJZ45D0Ee', SongPlayTime: '180000', Songtype: '13', speed: '1.0' },
  'fcg_music_oauth_get_accesstoken.fcg': { cmd: 'refreshToken' },
  'fcg_music_custom_get_toplist_info.fcg': { page_size: 50, page: 0, top_id: 62 },
  'fcg_music_custom_get_toplist.fcg': {},
  'fcg_music_custom_get_songlist_meta.fcg': { category_id: 100823, cmd: 2, size: 20, page: 0 },
  'fcg_music_custom_get_singer_list.fcg': { area: -100, page_num: 1, genre: -100, index: 'hot', type: -100 },
  'fcg_music_custom_get_singer_info.fcg': { fav_state: 1, wiki: 1, page_index: 0, singer_id: 0, singer_mid: '0025NhlN2yWrP4', num_per_page: 1, order: 1 },
  'fcg_music_custom_get_singer_album.fcg': { page_index: 0, singer_id: 0, singer_mid: '0025NhlN2yWrP4', num_per_page: 50, order: 0 },
  // 本轮补抓：MV / 收藏 / 加入歌单（写操作，需登录）
  'fcg_music_custom_get_mv_toplist.fcg': {},
  'fcg_music_custom_get_songlist_square.fcg': {},
  'fcg_music_custom_get_category_page.fcg': {},
  'fcg_music_get_scene_songlist_category.fcg': {},
  'fcg_music_custom_get_mv_info.fcg': { format: 264, maxFileType: 50, mv_vid: 't0013t82hr3', dolby: 0 },
  'fcg_music_custom_fav_mv.fcg': { cmd: 1, idType: 0, list: 't0013t82hr3' },
  'fcg_music_custom_list_my_fav_mvs.fcg': { page: 0, size: 20 },
  'fcg_music_custom_get_fav_singerlist.fcg': { page: 0, size: 20 },
  'fcg_music_custom_fav_singer.fcg': { cmd: 1, singer_ids: '4558' },
  'fcg_fav_album_opt.fcg': { cmd: 1, albumIds: '1853998' },
  'fcg_music_custom_oper_song_of_mylike_songlist.fcg': { cmd: 1, song_ids: '102209103', song_mids: '', song_types: '' },
  'fcg_music_custom_oper_song_of_songlist.fcg': { cmd: 1, song_ids: '9063002', song_mids: '', song_types: '', dissid: '2354674548' },
  'fcg_music_custom_oper_songlist_square.fcg': { cmd: 3, dissid: '' },
};

// 开放平台 POST 接口参数模板
const OPI_POST_PARAMS = {
  IotCommerceListSoundQualityInfos: {},
  GetCommerceGlobalConf: {},
  GetPlayerStyleList: { id: 8000001, type: 1 },
  GetCommerceCardInfo: { upgrade: 0, upgradeNum: 0 },
  IotCommerceQueryUnblockInfo: { blockID: 0, bizType: 1, code: 0, access: 0, cOrder: '', unplayCode: 2, bizID: 1340103, darkMode: 0, scene: '' },
  ListMemberGuideItems: { params: [{ position: 1 }] },
  ListPopupQueue: { extra: { disableCarActivityIDs: [] }, scene: 'homepage_cold_start' },
  GetSearchEntryConf: {},
  IotCommerceRegisterPushDeviceInfo: { qqmusic: { optype: 1, enablePush: '1', deviceToken: '0' } },
  GetAIDJSongText: { sessionId: '00000000-0000-0000-0000-000000000000', songId: 371951260 },
  GetAiDJSongTTS: { text: '测试' },
  GetSimpleTrackInfoForSdkInit: { song_id: [1340103], player_status: 0, simple_mode: 1 },
  AIDJAiAssist: { userMsgText: '', sessionID: '00000000-0000-0000-0000-000000000000', option: { context: { intent: 'continue' } } },
  PollAIDJAiAssistMessageChunk: { abortReason: 0, lastChunkIdx: 0, msgID: '00000000-0000-0000-0000-000000000000_0_0' },
  GetAlgorithmPlConf: { placeholder: 'aiPlayList' },
  GetPremiumAlbumList: { pageIndex: 1, pageSize: 10, order: 1 },
  GetSquareTab: {},
  GetSingerSecondPageTopFromOPI: { posFlag: 2 },
};

// 写操作接口（会真实修改账号收藏/歌单数据）：默认跳过，避免副作用。
// 这些接口已用最新登录态单独实测 ret=0（收藏→取消成对验证），
// 需要实测时设置环境变量 SMOKE_WRITE=1（会真实收藏/取消收藏）。
const WRITE_APIS = new Set([
  'fcg_music_custom_fav_mv.fcg',
  'fcg_music_custom_fav_singer.fcg',
  'fcg_fav_album_opt.fcg',
  'fcg_music_custom_oper_song_of_mylike_songlist.fcg',
  'fcg_music_custom_oper_song_of_songlist.fcg',
]);

// ---------------------------------------------------------------
// 动态上下文：订单、AI 会话等需要先建会话再查询的接口
// ---------------------------------------------------------------
async function createScanOrder() {
  // PlaceScanOrder 需要一个真实可用的 offerID + extra（carChannelID/timestamp/sign）；
  // 这里的参数取自抓包样例（下单不会产生扣款，仅生成待支付扫码订单）。
  const out = await h5Cgi('music.salecgi.ScanOrderCgi', 'PlaceScanOrder', {
    offerID: 'car_hhlz_1328362', activityIDs: [], businessType: 2,
    extra: { carChannelID: '10049404', timestamp: '1798597840', sign: '1509c986ab277735', after_payment: '{}', platform: '1' },
  });
  return (out.data && out.data.scanOrderID) || null;
}

async function aiAssistMsgId() {
  const a = await openApi('AIDJAiAssist', {
    userMsgText: '', sessionID: '00000000-0000-0000-0000-000000000000',
    option: { context: { intent: 'continue' } },
  }, { body: true });
  const d = a.data || {};
  const r = d.respMsg || {};
  return r.msgId || (Array.isArray(r) && r[0] && r[0].msgId) || d.userMsgID || null;
}

function summarize(d) {
  if (!d || typeof d !== 'object') return { ok: false, note: 'non-json' };
  const ret = d.ret !== undefined ? d.ret : d.code;
  const keys = Object.keys(d).slice(0, 12);
  let items = null;
  for (const k of ['list', 'songlist', 'albums', 'data', 'info', 'naviList', 'contentList', 'topList', 'radioList', 'items', 'v_shelf', 'v_fst']) {
    if (Array.isArray(d[k])) { items = `${k}[${d[k].length}]`; break; }
  }
  return { ret, keys, items, msg: d.msg };
}

(async () => {
  const results = [];
  // 动态上下文：提前为关联接口准备 scanOrderID / AI msgID
  let ctxScanOrderID = null;
  let ctxAiMsgID = null;
  const need = (name) => catalog.apis.some((e) => e.api === name);
  if (need('music.salecgi.ScanOrderCgi/GetScanOrder')) {
    try { ctxScanOrderID = await createScanOrder(); } catch (e) { /* 留空，后续逐条报错 */ }
  }
  if (need('opi:PollAIDJAiAssistMessageChunk')) {
    try { ctxAiMsgID = await aiAssistMsgId(); } catch (e) { /* ignore */ }
  }
  let list = catalog.apis.filter((e) => e.channel !== 'cdn' && e.channel !== 'other');
  if (onlyChannel) list = list.filter((e) => e.channel === onlyChannel);
  if (onlyApi) list = list.filter((e) => e.api.includes(onlyApi));
  if (limit) list = list.slice(0, limit);

  for (const e of list) {
    const r = { api: e.api, channel: e.channel, page: e.page };
    try {
      if (e.channel === 'car-cgi' || e.channel === 'u6-musics') {
        const p = CAR_PARAMS[e.api] || U6_PARAMS[e.api] || U6_PARAMS_EXTRA[e.api] || {};
        const isCommercial = (CAR_PARAMS[e.api] === undefined && U6_PARAMS[e.api] !== undefined);
        if (U6_LOGIN.has(e.api) && !ACCESS_TOKEN) { r.ok = null; r.note = '需登录态（扫码登录或设置 CAR_ACCESS_TOKEN）'; results.push(r); continue; }
        let out;
        if (isCommercial) {
          // 商业/VIP 模块走 h5 comm（tmp_token + traceid）
          out = await h5Cgi(e.module, e.method, p);
          if (e.api === 'music.salecgi.ScanOrderCgi/PlaceScanOrder' && out.code === 0 && out.data && out.data.scanOrderID) {
            ctxScanOrderID = out.data.scanOrderID;
          }
        } else if (e.api === 'music.salecgi.ScanOrderCgi/GetScanOrder' || e.api === 'music.salecgi.ScanOrderCgi/GetScanOrderState') {
          if (!ctxScanOrderID) { r.ok = null; r.note = '无可用 scanOrderID（PlaceScanOrder 未成功）'; results.push(r); continue; }
          out = await h5Cgi(e.module, e.method, Object.assign({}, p, { scanOrderID: ctxScanOrderID }));
          // 订单刚创建时偶发 14942724（未落库），重试一次
          if (out.code === 14942724) {
            await new Promise((res) => setTimeout(res, 800));
            out = await h5Cgi(e.module, e.method, Object.assign({}, p, { scanOrderID: ctxScanOrderID }));
          }
        } else if (e.api === 'userInfo.BaseUserInfoServer/get_user_baseinfo_v2') {
          out = await h5Cgi(e.module, e.method, { euin: process.env.CAR_MASKED_UIN || 'NevioiEz7i4*' });
        } else {
          out = await carCgi(e.module, e.method, p);
        }
        r.http = out.status;
        r.code = out.code;
        r.outer = out.outer && out.outer.code;
        r.dataKeys = out.data ? Object.keys(out.data).slice(0, 12) : null;
        r.ok = out.code === 0;
        r.note = r.ok ? '' : (out.error && out.error.message) || `outer=${r.outer}`;
        if (out.data) r.counts = countArrays(out.data);
      } else if (e.channel === 'opi-get') {
        const cmd = e.opi_cmd;
        const p = OPI_GET_PARAMS[cmd];
        if (cmd === 'fcg_music_oauth_get_accesstoken.fcg' && !REFRESH_TOKEN) {
          r.ok = null; r.note = '登录维护接口（刷新 token），需 refresh_token（扫码登录或设置 CAR_REFRESH_TOKEN）';
          results.push(r); continue;
        }
        if (!p) {
          r.ok = null; r.note = '无参数模板（跳过）';
          results.push(r); continue;
        }
        if (WRITE_APIS.has(cmd) && process.env.SMOKE_WRITE !== '1') {
          r.ok = null; r.note = '写操作（已单独实测 ret=0），冒烟默认跳过以免修改账号数据；SMOKE_WRITE=1 可强制实测';
          results.push(r); continue;
        }
        if (cmd === 'fcg_music_oauth_get_accesstoken.fcg') p.qqmusic_refresh_token = REFRESH_TOKEN;
        const out = await openApi(cmd, p || {});
        r.http = out.status;
        r.ret = out.ret;
        r.msg = out.msg;
        r.ok = out.ret === 0;
        r.dataKeys = out.data ? Object.keys(out.data).slice(0, 12) : null;
        r.note = r.ok ? '' : `${out.msg}`;
        if (out.data) r.counts = countArrays(out.data);
      } else if (e.channel === 'opi-post') {
        const p = OPI_POST_PARAMS[e.opi_cmd];
        if (!p) { r.ok = null; r.note = '无参数模板（跳过）'; results.push(r); continue; }
        let body = p;
        if (e.opi_cmd === 'PollAIDJAiAssistMessageChunk') {
          if (!ctxAiMsgID) { r.ok = null; r.note = '无可用 AI msgID（AIDJAiAssist 未返回）'; results.push(r); continue; }
          body = Object.assign({}, p, { msgID: ctxAiMsgID });
        }
        const out = await openApi(e.opi_cmd, body, { body: true });
        r.http = out.status;
        r.ret = out.ret;
        r.msg = out.msg;
        const dr = out.data && typeof out.data === 'object' ? out.data : {};
        r.ok = out.ret === 0 || (out.ret === undefined && dr.code === 0);
        r.ret = out.ret === undefined ? dr.code : out.ret;
        r.dataKeys = out.data ? Object.keys(out.data).slice(0, 12) : null;
        r.note = r.ok ? '' : String(out.msg || dr.msg || '');
        if (out.data) r.counts = countArrays(out.data);
      }
    } catch (err) {
      r.ok = false; r.note = String(err && err.message || err);
    }
    results.push(r);
    const tag = r.ok === true ? 'PASS' : r.ok === false ? 'FAIL' : 'SKIP';
    console.log(`${tag} ${String(r.channel).padEnd(10)} ${e.api.padEnd(62)} ${r.code !== undefined ? 'code=' + r.code : (r.ret !== undefined ? 'ret=' + r.ret : '')} ${r.counts ? JSON.stringify(r.counts).slice(0, 60) : ''} ${r.note || ''}`);
  }

  const pass = results.filter((r) => r.ok === true).length;
  const fail = results.filter((r) => r.ok === false).length;
  const skip = results.filter((r) => r.ok === null).length;
  const report = {
    generatedAt: new Date().toISOString(),
    base: process.env.CAR_API_BASE || 'u6(default)',
    total: results.length, pass, fail, skip, results,
  };
  fs.writeFileSync(path.join(BASE, 'data', 'test_report.json'), JSON.stringify(report, null, 1));
  console.log(`\n== PASS ${pass} / FAIL ${fail} / SKIP ${skip} / TOTAL ${results.length}`);
  if (fail) console.log('FAILED:', results.filter((r) => r.ok === false).map((r) => `${r.api}(${r.note})`).join('; '));
})();

function countArrays(o) {
  const out = {};
  for (const k of Object.keys(o)) if (Array.isArray(o[k])) out[k] = o[k].length;
  return out;
}
