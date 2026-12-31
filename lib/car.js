'use strict';
// QQ 音乐车机版（com.tencent.qqmusiccar 3.19.0.2）请求层
//
// 三条实测可用的通道：
//   A. carCgi   : https://u6.y.qq.com/cgi-bin/musics.fcg?cgiKey=module.method + zzc 签名
//                 —— 车机专属模块 music.qqmusicCar.* / music.longRadioCar.* / UniteConfig.*
//                 原版 App 走 https://car.y.qq.com/cgi-bin/musics.fcg（zlib+随机前缀+自定义 sign），
//                 改走 u6+cgiKey 可免车机签名直接调用（11 个模块全部 code=0 实测）。
//   B. opiGet   : https://qplaycloud-quic.y.qq.com/rpc_proxy/fcgi-bin/music_open_api.fcg?...
//                 开放平台 GET 接口（搜索/歌曲/歌词/专辑/歌单/最近播放/榜单配置等）
//   C. opiPost  : 同 B 的 POST 形态，body = {cgi:{opi_cmd,...}, comm:{...}}，需 x-qyopi-sign 头
//                 （sign 算法未还原：可先用来记录字段；只读类接口可用 A/B 替代）
//
// 凭证来自环境变量（不要写进代码/仓库）：
//   CAR_ACCESS_TOKEN  车机开放平台 access_token（抓包 comm.authst / qqmusic_access_token）
//   CAR_REFRESH_TOKEN 可选，刷新 access_token 用
//   CAR_QQMUSIC_UID   车机账号 uid（可选）
//   CAR_OPEN_ID       车机 qqmusic_open_id（可选，POST opi 的 comm 用）
const crypto = require('crypto');
const { JObj, fromPlain, zzcSign } = require('./zzc');

const UA = 'QQMusic 3190002(android 15)';   // 车机原版 UA
const U6_UA = 'QQMusic 14090008(android 15)'; // u6 cgiKey 通道配套 UA（与 android comm 对应）
const U6 = 'https://u6.y.qq.com/cgi-bin/musics.fcg';
const CAR = 'https://car.y.qq.com/cgi-bin/musics.fcg';
const OPI = 'https://qplaycloud-quic.y.qq.com/rpc_proxy/fcgi-bin/music_open_api.fcg';
const CAR_FETCH = (process.env.CAR_API_BASE || U6);
// OPI 开放平台签名 key（来自车机 APK EdgeUtils.OPI_APP_KEY，反编译确认：
// X-QYOPI-Sign = hex(HMAC-SHA256(key, body + "&cookie="))，GET 时 body 为原始 query string；
// 全量 316 条抓包 100% 对上）。
const OPI_APP_KEYS = [process.env.CAR_OPI_APP_KEY || 'KTnYNMZgDvPSTrdD', 'C9dXRgxAP46Cej5l'];
function opiSign(payload, key) {
  return crypto.createHmac('sha256', key).update(payload + '&cookie=').digest('hex');
}

const DEVICE = {
  udid: process.env.CAR_UDID || '0000000014b1d70c000001a2b14a061a',
  qimei36: process.env.CAR_QIMEI36 || '',
};

function envCtx() {
  // 运行时登录态（data/session.json）优先于环境变量，便于在测试台里扫码登录后直接测试需登录接口
  let sess = null;
  try { sess = require('./session').getSession(); } catch (e) { sess = null; }
  return {
    accessToken: (sess && sess.accessToken) || process.env.CAR_ACCESS_TOKEN || '',
    refreshToken: (sess && sess.refreshToken) || process.env.CAR_REFRESH_TOKEN || '',
    uid: (sess && sess.uid) || process.env.CAR_QQMUSIC_UID || '0',
    openId: (sess && sess.openId) || process.env.CAR_OPEN_ID || '',
    deviceId: process.env.CAR_DEVICE_ID || DEVICE.udid,
    opiDeviceId: process.env.CAR_OPI_DEVICE_ID || '8066f6e111ed9f7c',
    device: DEVICE,
  };
}

/**
 * 车机模块经 u6+cgiKey 通道调用时使用的 comm。
 * 注意：原版车机 App 走 car.y.qq.com 时 comm 是 ct=26/cv=3190002/chid=10049404/app_id=10012，
 * 但把该 comm 原样搬到 u6 cgiKey 通道会被网关拒绝 (500001)；实测改用主版 Android comm
 * (ct=11/cv=14090008/chid=10003505) 后 11 个车机模块全部 code=0。
 * 需要时可通过 opts.comm 覆盖任意字段。
 */
function carComm(ctx = {}, kind = 'musics') {
  const c = envCtx();
  const comm = new JObj();
  comm.set('ct', '11');
  comm.set('cv', '14090008');
  comm.set('v', '14090008');
  comm.set('chid', '10003505');
  comm.set('tmeAppID', 'qqmusic');
  if (c.device.qimei36) comm.set('QIMEI36', c.device.qimei36);
  if (c.uid) comm.set('qq', String(c.uid));
  if (c.accessToken) comm.set('authst', c.accessToken);
  comm.set('OpenUDID', c.device.udid);
  comm.set('udid', c.device.udid);
  comm.set('OpenUDID2', '9f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6c');
  comm.set('aid', '3f2a1b0c9d8e7f60');
  comm.set('os_ver', '15');
  comm.set('phonetype', 'V2408A');
  return comm;
}

/**
 * 通道 A：调用车机 CGI 模块（u6 + cgiKey + zzc 签名）。
 * @param {string} module  例如 music.qqmusicCar.HomePageSvr
 * @param {string} method  例如 GetNavTabConf
 * @param {object} param
 * @param {object} [opts]  { base?: 'u6'|'car', timeoutMs, comm?: object }
 */
async function carCgi(module, method, param = {}, opts = {}) {
  const base = opts.base === 'car' ? CAR : CAR_FETCH;
  const comm = carComm();
  if (opts.comm) for (const [k, v] of Object.entries(opts.comm)) comm.set(k, v);
  const payload = new JObj()
    .set('comm', comm)
    .set('req_0', new JObj().set('module', module).set('method', method).set('param', fromPlain(param)));
  const body = payload.marshal();
  const sign = zzcSign(Buffer.from(body, 'utf8'));
  const cgiKey = `${module}.${method}`;
  const url = base === CAR
    ? `${CAR}?cgiKey=${encodeURIComponent(cgiKey)}&_=${Date.now()}&sign=${sign}`
    : `${U6}?cgiKey=${encodeURIComponent(cgiKey)}&_=${Date.now()}&sign=${sign}`;
  const started = Date.now();
  const resp = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': U6_UA },
    body,
  }, opts.timeoutMs);
  const text = await resp.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* keep raw */ }
  const out = { url, request: { module, method, param }, status: resp.status, ms: Date.now() - started };
  if (!json) { out.raw = text.slice(0, 500); return out; }
  out.outer = { code: json.code, ts: json.ts, ...(json.msg ? { msg: json.msg } : {}) };
  const item = json.req_0 || {};
  out.code = item.code === undefined ? json.code : item.code;
  out.data = item.data === undefined ? undefined : item.data;
  if (out.code !== 0) out.error = { code: out.code, message: item.msg || json.msg || 'cgi error' };
  return out;
}

/** 通道 B/C：开放平台接口（music_open_api.fcg）。
 *  GET 且 opi_cmd 在 query；body 为空。POST 时 body = {cgi:{opi_cmd,...}, comm:{...}}。
 */
async function openApi(opiCmd, params = {}, opts = {}) {
  const c = envCtx();
  const method = opts.method || (opts.body ? 'POST' : 'GET');
  const baseComm = {
    aes_version: 1,
    app_id: 10012,
    bus_cv: 3190002,
    chid: '10049404',
    ct: 'sdk_android',
    cv: 50362,
    login_type: 5,
    user_login_type: 6,
    qqmusic_open_appid: 10012,
    sign_version: 'v3',
    stream_format: 1,
    timestamp: Math.floor(Date.now() / 1000),
    uid: c.uid || '0',
  };
  if (c.accessToken) baseComm.qqmusic_access_token = c.accessToken;
  if (c.openId) baseComm.qqmusic_open_id = c.openId;
  if (c.deviceId) baseComm.device_id = c.deviceId;
  if (c.opiDeviceId) baseComm.opi_device_id = c.opiDeviceId;
  baseComm.client_ip = process.env.CAR_CLIENT_IP || '10.0.2.15';
  if (c.device.qimei36) baseComm.qimei36 = c.device.qimei36;
  const comm = Object.assign(baseComm, opts.comm || {});

  let url = OPI;
  let body = null;
  const headers = { 'User-Agent': UA, Accept: '*/*' };
  const key = opts.appKey || OPI_APP_KEYS[0];
  if (method === 'GET') {
    const q = new URLSearchParams();
    const all = Object.assign({}, params, comm, { opi_cmd: opiCmd });
    for (const [k, v] of Object.entries(all)) {
      if (v === undefined || v === null || v === '') continue;
      q.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    }
    const qs = q.toString();
    url = `${OPI}?${qs}`;
    headers['x-qyopi-sign'] = opiSign(qs, key);
    headers['Accept-Encoding'] = 'gzip';
  } else {
    body = JSON.stringify({ cgi: Object.assign({ opi_cmd: opiCmd }, params), comm });
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    headers['x-qyopi-sign'] = opts.qyopiSign || opiSign(body, key);
    headers['Accept-Encoding'] = 'gzip';
  }
  const started = Date.now();
  const resp = await fetchWithTimeout(url, { method, headers, body }, opts.timeoutMs);
  const text = await resp.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* keep raw */ }
  const out = { url, status: resp.status, ms: Date.now() - started };
  if (!json) { out.raw = text.slice(0, 400); return out; }
  out.ret = json.ret;
  out.msg = json.msg;
  out.data = json;
  return out;
}

async function fetchWithTimeout(url, init, timeoutMs = 15000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    return await fetch(url, Object.assign({}, init, { signal: ac.signal }));
  } finally {
    clearTimeout(t);
  }
}

// 车机会员 H5 抓包中出现的主版 h5 tmp_token（会随登录/时间过期；可用 CAR_TMP_TOKEN 覆盖刷新）。
const DEFAULT_TMP_TOKEN = 'T_M_P_63B12c9CQV_aQB-PH_1GE8T3wFa1DNQQPpLBbvIOvN89mR9XEoDe-jsgie3K09E_nphC_4UllS-4RKrMo';

/**
 * u6 商业/VIP 模块（车机会员 H5）：原版走主版 h5 comm（platform=h5, ct=23, g_tk=5381, uin 掩码字符串），
 * 与 carCgi 的 android comm 不同，单列一个 h5Cgi 更稳。
 * 关键：comm 必须带 tmp_token（缺失时网关 code=1000），可选 traceid。
 * opts.reqs 可传多个 {module, method, param} 一次批量调用（_webcgikey 用下划线拼接）。
 */
async function h5Cgi(module, method, param = {}, opts = {}) {
  const tmpToken = opts.tmpToken || process.env.CAR_TMP_TOKEN || DEFAULT_TMP_TOKEN;
  const comm = new JObj();
  comm.set('g_tk', 5381);
  comm.set('uin', process.env.CAR_MASKED_UIN || 'NevioiEz7i4*');
  comm.set('format', 'json');
  comm.set('inCharset', 'utf-8');
  comm.set('outCharset', 'utf-8');
  comm.set('notice', 0);
  comm.set('platform', 'h5');
  comm.set('needNewCode', 1);
  comm.set('ct', 23);
  comm.set('cv', 0);
  if (tmpToken) comm.set('tmp_token', tmpToken);
  comm.set('traceid', opts.traceid || crypto.randomBytes(16).toString('hex') + ':' + crypto.randomBytes(8).toString('hex') + ':0:0');
  const payload = new JObj().set('comm', comm);
  const reqs = opts.reqs && opts.reqs.length ? opts.reqs : [{ module, method, param }];
  const keys = [];
  reqs.forEach((r, i) => {
    payload.set(`req_${i}`, new JObj().set('module', r.module).set('method', r.method).set('param', fromPlain(r.param || {})));
    keys.push(r.method);
  });
  const body = payload.marshal();
  const sign = zzcSign(Buffer.from(body, 'utf8'));
  const wck = opts.webcgiKey || keys.join('_');
  const url = `${U6}?_webcgikey=${encodeURIComponent(wck)}&_=${Date.now()}&sign=${sign}`;
  const resp = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Linux; Android 15)' },
    body,
  }, opts.timeoutMs);
  const text = await resp.text();
  let json = null;
  try { json = JSON.parse(text); } catch { return { url, status: resp.status, outer: { code: null }, code: null, raw: text.slice(0, 300) }; }
  const items = [];
  for (let i = 0; i < reqs.length; i++) {
    const it = json[`req_${i}`] || {};
    items.push({ module: reqs[i].module, method: reqs[i].method, code: it.code, data: it.data });
  }
  const item = items[0];
  return { url, status: resp.status, outer: { code: json.code }, code: item.code, data: item.data, items };
}

// ---------- 车机模块方法便捷封装 ----------
const car = {
  navTabs: () => carCgi('music.qqmusicCar.HomePageSvr', 'GetNavTabConf', {}),
  recommendPage: () => carCgi('music.qqmusicCar.HomePageSvr', 'GetRecmPageConfV3', {}),
  advertConf: () => carCgi('music.qqmusicCar.AdvertConfSvr', 'GetAdvertConf', {}),
  minePage: () => carCgi('music.qqmusicCar.MinePageSvr', 'GetMineConfV3', {}),
  uniteConf: () => carCgi('music.qqmusicCar.UniteConfSvr', 'GetUniteConfV3', {}),
  textConf: () => carCgi('music.qqmusicCar.UniteConfSvr', 'GetTextConf', {}),
  ornamentConf: (type = 0) => carCgi('music.qqmusicCar.UniteConfSvr', 'GetOrnamentConf', { type }),
  hifiAlbum: (offset = 0, num = 20) => carCgi('music.qqmusicCar.HifiPageSvr', 'Get51AlbumInfo', { offset, num }),
  singerInfo: (singerMid) => carCgi('music.qqmusicCar.SingerInfoSvr', 'GetSingerInfo', { singer_mid: singerMid }),
  longRadioChannel: (categoryId = '7', channelId = '11', page = 1, extra = {}) =>
    carCgi('music.longRadioCar.LongRadioCarContent', 'GetChannelPage', Object.assign({ categoryId, channelId, page }, extra)),
  longRadioFstCls: () => carCgi('music.longRadioCar.LongRadioCarCategoryRelationServer', 'getFstClsInfo', {}),
  longRadioSndCls: (p = {}) => carCgi('music.longRadioCar.LongRadioCarCategoryRelationServer', 'getSndClsInfo', p),
  longRadioModule: (moduleId = 142, page = 1) =>
    carCgi('music.longRadioCar.LongRadioCarModule', 'GetModuleContentPage', { moduleId, page }),
  longRadioTop: (topId = 4013, subId = 1198) =>
    carCgi('music.longRadioCar.LongRadioCarToplist', 'LongRadioCarGetTop', { topId, subId }),
  uniteConfig: () => carCgi('UniteConfig.UniteConfigRead', 'GetUniteConfig', { timestamp: String(Date.now()), ct: 26, cv: 3190002 }),
};

module.exports = { carCgi, h5Cgi, openApi, opiSign, car, carComm, envCtx, U6, CAR, OPI, UA, OPI_APP_KEYS };
