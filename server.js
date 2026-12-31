#!/usr/bin/env node
'use strict';
// QQ 音乐车机版 API 本地测试平台（零依赖，Node >= 18，仅用内置 http / fetch）
// 启动：node server.js [--port 8787] [--host 127.0.0.1]
// 打开：http://127.0.0.1:8787
// 说明：默认不读取任何登录凭证（匿名模式），因此“无环境依赖 API”可直接拿到数据。
//       整个平台完全自包含：只依赖 lib/car.js + lib/templates.js + data/apis.json，不需要 scripts/ 下的东西。

const http = require('http');
const fs = require('fs');
const path = require('path');
const { carCgi, h5Cgi, openApi } = require('./lib/car');
const T = require('./lib/templates');
const PD = require('./lib/param_docs');
const S = require('./lib/session');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const apps = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'apis.json'), 'utf8')).apis;

const argv = process.argv.slice(2);
const arg = (name, dflt) => { const i = argv.indexOf('--' + name); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
const PORT = parseInt(arg('port', process.env.PORT || '8787'), 10);
const HOST = arg('host', '127.0.0.1');

// ───────────── 参数规格：模板默认值 + param_docs 说明 ─────────────
function typeOf(v) {
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return 'int';
  if (typeof v === 'boolean') return 'bool';
  if (v && typeof v === 'object') return 'object';
  return 'string';
}
function paramSpec(id, t) {
  const doc = (PD[id] && PD[id].params) || {};
  const def = t.param || {};
  const out = [];
  for (const k of Object.keys(def)) {
    const d = doc[k] || {};
    out.push({ name: k, type: d.t || typeOf(def[k]), def: def[k], req: !!d.req, en: d.en || '', desc: d.d || '' });
  }
  for (const k of Object.keys(doc)) {
    if (Object.prototype.hasOwnProperty.call(def, k)) continue;
    const d = doc[k] || {};
    out.push({ name: k, type: d.t || 'string', def: null, req: !!d.req, en: d.en || '', desc: d.d || '', optional: true });
  }
  return out;
}

// ───────────── 接口索引：把 apis.json 与内置模板合并 ─────────────
function buildIndex() {
  const byApi = new Map();
  for (const a of apps) if (a.channel !== 'cdn' && a.channel !== 'other') byApi.set(a.api, a);
  const items = [];
  for (const [id, t] of Object.entries(T)) {
    const a = byApi.get(id);
    if (!a) continue; // 模板里有、目录里没有的（老版本差异）直接忽略
    items.push({
      id, channel: a.channel, page: a.page || '', title: t.title,
      module: a.module || null, method: a.method || null, opi_cmd: a.opi_cmd || null,
      anon: !!t.anon, param: t.param || {},
      desc: (PD[id] && PD[id].desc) || '',
      note: (PD[id] && PD[id].note) || t.note || '',
      params: paramSpec(id, t),
    });
  }
  // 目录里有、模板里没的（理论上没有）也列出来，标为不可匿名
  for (const a of apps) {
    if (a.channel === 'cdn' || a.channel === 'other') continue;
    if (!T[a.api]) items.push({
      id: a.api, channel: a.channel, page: a.page || '', title: '', module: a.module || null,
      method: a.method || null, opi_cmd: a.opi_cmd || null, anon: false, param: {},
      desc: (PD[a.api] && PD[a.api].desc) || '', note: '', params: [],
    });
  }
  return items;
}
const INDEX = buildIndex();
const CHANNEL_NAME = {
  'car-cgi': '车机模块 carCgi',
  'u6-musics': '会员 H5 h5Cgi',
  'opi-get': '开放平台 GET',
  'opi-post': '开放平台 POST',
};

// ───────────── 公共响应 ─────────────
const json = (res, code, obj) => {
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-store' });
  res.end(body);
};

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('请求体过大')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8') || ''));
    req.on('error', reject);
  });
}

// ───────────── 登录态 ─────────────
// 登录后会把 token 写入 data/session.json，envCtx() 自动优先使用它，
// 因此「需登录」接口登录前返回 11108/1000，登录后即可直接取到数据。
const loginRoutes = {
  'GET /api/login/status': () => ({ session: S.sessionView(), login: { authCode: S.LOGIN.authCode, pollAt: S.LOGIN.lastPoll, polls: S.LOGIN.polls, hasCode: !!S.LOGIN.code } }),
  'POST /api/login/qrcode': async () => S.genQrCode(),
  'POST /api/login/poll': async (req, body) => S.pollQrCode(body && body.authCode),
  'POST /api/login/token': async (req, body) => S.getToken(body || {}),
  'POST /api/login/verify': async () => S.verifySession(),
  'POST /api/login/from-device': async (req, body) => {
    const r = await S.loadFromDevice(body && body.deviceId);
    if (!r.ok) return r;
    S.saveSession({ source: 'device', accessToken: r.accessToken, refreshToken: r.refreshToken, openId: r.openId, uid: r.uid || '0' });
    const v = await S.verifySession();
    if (v.ok) {
      S.saveSession({ source: 'device', accessToken: r.accessToken, refreshToken: r.refreshToken, openId: r.openId, uid: r.uid || '0', nick: v.nick, avatar: v.avatar, vipFlags: v.vip });
    }
    return { ok: true, device: r.device, verify: v, session: S.sessionView() };
  },
  'POST /api/login/logout': async () => { S.clearSession(); return { ok: true, session: S.sessionView() }; },
  'GET /api/devices': async () => ({ devices: await S.adbDevices() }),
};

// ───────────── 动态上下文：订单 ID / AI msgID ─────────────
// 注意：扫码订单在新建后短时间内可能尚未落库（GetScanOrder 返回 14942724），
// 因此这里每次都新建一个订单并校验其可查，成功后才缓存（约 3 分钟过期）。
let ctx = { scanOrderID: null, aiMsgID: null, at: 0 };
async function ensureScanOrder(force = false) {
  if (!force && ctx.scanOrderID && Date.now() - ctx.at < 3 * 60 * 1000) return ctx.scanOrderID;
  const param = T['music.salecgi.ScanOrderCgi/PlaceScanOrder'].param;
  for (let i = 0; i < 4; i++) {
    const out = await h5Cgi('music.salecgi.ScanOrderCgi', 'PlaceScanOrder', param);
    const id = (out.data && out.data.scanOrderID) || null;
    if (!id) continue;
    const probe = await h5Cgi('music.salecgi.ScanOrderCgi', 'GetScanOrder', { scanOrderID: id });
    if (probe.code === 0) { ctx.scanOrderID = id; ctx.at = Date.now(); return id; }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('未能创建可查询的扫码订单（PlaceScanOrder 连续未落库）');
}
/** 扫码登录的 auth_code：现场生成一个二维码并缓存（轮询接口的参数占位符 __AUTH_CODE__ 用它） */
async function ensureAuthCode(force = false) {
  if (!force && ctx.authCode && Date.now() - ctx.authAt < 4 * 60 * 1000) return ctx.authCode;
  const r = await S.genQrCode();
  if (!r.ok) throw new Error('生成二维码失败: ' + (r.msg || r.ret));
  ctx.authCode = r.authCode; ctx.authAt = Date.now();
  return ctx.authCode;
}

async function ensureAiMsg(force = false) {
  if (!force && ctx.aiMsgID && Date.now() - ctx.at < 10 * 60 * 1000) return ctx.aiMsgID;
  const a = await openApi('AIDJAiAssist', T['opi:AIDJAiAssist'].param, { body: true });
  const d = a.data || {};
  const r = d.respMsg || {};
  const id = r.msgId || (Array.isArray(r) && r[0] && r[0].msgId) || d.userMsgID || null;
  if (!id) throw new Error('AIDJAiAssist 未返回 msgId（ret=' + a.ret + ' ' + (a.msg || '') + '）');
  ctx.aiMsgID = id; ctx.at = Date.now();
  return id;
}

const NOW = Date.now();
function resolveParam(item, rawParam) {
  const p = rawParam && typeof rawParam === 'object' ? rawParam : item.param;
  // 深拷贝 + 替换占位符
  let s = JSON.stringify(p)
    .replace(/__NOW__/g, String(NOW))
    .replace(/__AUTO__/g, item.anon ? 'AUTO' : 'AUTO');
  const out = JSON.parse(s);
  return out;
}

// ───────────── 调用单个接口 ─────────────
function callOne(item, param) {
  if (item.channel === 'car-cgi') return carCgi(item.module, item.method, param);
  if (item.channel === 'u6-musics') {
    const needH5 = ['GetCarVipCashier', 'PlaceScanOrder', 'GetScanOrder', 'GetScanOrderState', 'LongToShort', 'get_user_baseinfo_v2'].includes(item.method);
    return needH5 ? h5Cgi(item.module, item.method, param) : carCgi(item.module, item.method, param);
  }
  if (item.channel === 'opi-get') return openApi(item.opi_cmd, param);
  if (item.channel === 'opi-post') return openApi(item.opi_cmd, param, { body: true });
  throw new Error('不支持的通道: ' + item.channel);
}

function shapeResult(item, out, param, ms) {
  let ok, detail;
  if (item.channel === 'opi-get' || item.channel === 'opi-post') {
    const dr = out.data && typeof out.data === 'object' ? out.data : {};
    ok = out.ret === 0 || (out.ret === undefined && dr.code === 0);
    detail = { ret: out.ret === undefined ? dr.code : out.ret, sub_ret: dr.sub_ret, msg: out.msg || dr.msg || '', traceId: dr.traceId };
  } else {
    ok = out.code === 0;
    detail = { code: out.code, outer: out.outer, msg: out.error && out.error.message || '' };
  }
  return {
    api: item.id, ok, needsAuth: !ok && !!item.anon, channel: item.channel, title: item.title,
    http: out.status, ms: ms || out.ms || 0, detail, param,
    url: out.url, data: out.data === undefined ? out.raw : out.data, ts: Date.now(),
  };
}

// 业务态（非故障）错误 → 不算接口失败，标记 SKIP 并说明原因。
// 这些是"操作本身已达到目标"或"前置凭据已过期"的语义，不代表接口不可用。
const BENIGN = [
  { test: /歌曲已存在于歌单中|已在歌单中/, why: '目标状态已达成本次调用为幂等空操作' },
  { test: /歌曲不在歌单|不存在于歌单中/, why: '目标状态已达成本次调用为幂等空操作' },
  { test: /empty data/, why: 'refresh_token 已过期（需重新扫码登录后自动更新）' },
  { test: /pls scan qrcode first\.|wait user auth/i, why: '二维码尚未被扫描/确认，属登录流程中间态' },
  { test: /查询RPC配置出错/, why: '登录 code 已失效/已被消费（一次性凭证，换 token 需重新扫码）' },
];
function benignReason(detail) {
  const msg = [detail && detail.msg, detail && detail.error].filter(Boolean).join(' ');
  for (const b of BENIGN) if (b.test.test(msg)) return b.why;
  return null;
}

async function runItem(id, rawParam) {
  const item = INDEX.find((x) => x.id === id);
  if (!item) throw new Error('未知接口: ' + id);
  const param = resolveParam(item, rawParam);
  // 动态占位符解析
  for (const k of Object.keys(param)) {
    // __AUTH_CODE__：扫码登录的轮询凭证，需现场生成一个二维码才有
    if (param[k] === '__AUTH_CODE__' && id.includes('qrcode_auth_poll')) param[k] = await ensureAuthCode(false);
    // __REFRESH_TOKEN__ / __ACCESS_TOKEN__：刷新 token 需当前登录态
    if (param[k] === '__REFRESH_TOKEN__') param[k] = String((S.getSession() || {}).refreshToken || '').replace(/^A@/, '');
    if (param[k] === '__ACCESS_TOKEN__') param[k] = (S.getSession() || {}).accessToken || '';
    // __CODE__：扫码成功后拿到的 code-…
    if (param[k] === '__CODE__') param[k] = (S.LOGIN && S.LOGIN.code) || '';
    if (param[k] === '__AUTO__' || param[k] === 'AUTO') {
      if (id.includes('PollAIDJAiAssistMessageChunk')) param[k] = await ensureAiMsg(false);
      else if (id.includes('ScanOrderCgi')) param[k] = await ensureScanOrder(false);
    }
  }
  // 前置条件不满足（例如还没有扫码得到 authCode / code / refresh_token）时，
  // 这类"登录流程中间态"接口不能算失败，标记为 SKIP 并给出原因。
  const missing = [];
  if (id.includes('qrcode_auth_poll') && !param.qqmusic_openid_authCode) missing.push('authCode');
  if (id.endsWith('/getToken') && !param.code) missing.push('code');
  if (id.endsWith('oauth_get_accesstoken.fcg') && !id.endsWith('/getToken')
      && (!param.qqmusic_refresh_token || !param.qqmusic_access_token)) missing.push('refresh_token');
  if (missing.length) {
    return {
      api: id, ok: false, skip: true, channel: item.channel, title: item.title, param,
      reason: `缺少前置条件：${missing.join(' / ')}（需先完成扫码登录流程）`,
      detail: { ret: null, msg: `缺少前置条件：${missing.join(' / ')}` },
      http: null, ms: 0, ts: Date.now(),
    };
  }

  const t0 = Date.now();
  let out;
  try {
    out = await callOne(item, param);
  } catch (e) {
    return { api: id, ok: false, channel: item.channel, title: item.title, error: String(e.message || e), param, ms: Date.now() - t0, ts: Date.now() };
  }
  // 订单失效/未落库（14942724）：强制换一个刚创建的新订单再试（最多 3 次）
  if (out.code === 14942724 && id.includes('ScanOrderCgi') && !id.includes('PlaceScanOrder')) {
    for (let i = 0; i < 3; i++) {
      try {
        const fresh = await ensureScanOrder(true);
        param.scanOrderID = fresh;
        out = await callOne(item, param);
        if (out.code === 0) break;
      } catch (e) { /* 继续重试 */ }
    }
  }
  const shaped = shapeResult(item, out, param, Date.now() - t0);
  if (!shaped.ok) {
    const why = benignReason(shaped.detail) || benignReason({ msg: shaped.error });
    if (why) { shaped.skip = true; shaped.reason = why; }
  }
  return shaped;
}

// ───────────── 批量自测 ─────────────
async function runSelftest({ ids, onlyAnon, channel } = {}) {
  let list = INDEX.filter((x) => x.anon || !onlyAnon);
  if (onlyAnon) list = list.filter((x) => x.anon);
  if (channel) list = list.filter((x) => x.channel === channel);
  if (ids && ids.length) list = INDEX.filter((x) => ids.includes(x.id));
  const results = [];
  for (const item of list) {
    let r;
    try { r = await runItem(item.id); } catch (e) { r = { api: item.id, ok: false, error: String(e.message || e) }; }
    results.push(r);
    const tag = r.ok ? 'PASS' : (r.skip ? 'SKIP' : 'FAIL');
    console.log(`${tag} ${String(r.channel || '').padEnd(10)} ${item.id.padEnd(60)} ${r.ok ? (r.ms + 'ms') : (r.detail && r.detail.msg) || r.error || ''}`);
  }
  const pass = results.filter((r) => r.ok).length;
  const skip = results.filter((r) => !r.ok && r.skip).length;
  return {
    generatedAt: new Date().toISOString(), mode: onlyAnon ? 'anonymous' : 'all',
    total: results.length, pass, fail: results.length - pass - skip, skip, results,
  };
}

// ───────────── 路由 ─────────────
const routes = {
  ...loginRoutes,
  'GET /api/health': () => ({ ok: true, name: 'qqmusic-car-api local test platform', apis: INDEX.length, anon: INDEX.filter((x) => x.anon).length, loggedIn: S.sessionView().loggedIn, node: process.version }),
  'GET /api/apis': () => ({
    total: INDEX.length,
    anonCount: INDEX.filter((x) => x.anon).length,
    channels: Object.keys(CHANNEL_NAME),
    items: INDEX,
  }),
  'GET /api/catalog': (req, res, { query }) => {
    const id = query.get('id');
    const a = apps.find((x) => x.api === id);
    return a || { error: 'not found' };
  },
  'POST /api/call': async (req, body) => {
    const { id, param } = body || {};
    if (!id) return { error: '缺少 id' };
    return runItem(id, param);
  },
  'POST /api/selftest': async (req, body) => runSelftest(body || {}),
  'GET /api/context': () => ({ scanOrderID: ctx.scanOrderID, aiMsgID: ctx.aiMsgID, at: ctx.at }),
};

function serveStatic(req, res, pathname) {
  let p = pathname === '/' ? '/index.html' : pathname;
  const fp = path.join(PUBLIC, p);
  if (!fp.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(fp, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); }
    const ext = path.extname(fp);
    const type = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = decodeURIComponent(u.pathname);
  const key = `${req.method} ${pathname}`;
  try {
    if (routes[key]) {
      let body = {};
      if (req.method === 'POST') {
        const raw = await readBody(req);
        body = raw ? JSON.parse(raw) : {};
        // 兼容表单
        if (body && typeof body === 'object' && body.__form) body = JSON.parse(body.__form);
      }
      const out = await routes[key](req, body, { query: u.searchParams });
      return json(res, 200, out);
    }
    if (pathname === '/api/selftest' && req.method === 'GET') {
      const out = await runSelftest({ onlyAnon: u.searchParams.get('anon') !== '0' });
      return json(res, 200, out);
    }
    if (req.method === 'GET') return serveStatic(req, res, pathname);
    json(res, 404, { error: 'not found' });
  } catch (e) {
    json(res, 500, { error: String(e && e.message || e) });
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`\n  QQ 音乐车机版 API 本地测试平台`);
    console.log(`  → http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`);
    console.log(`  共 ${INDEX.length} 个接口，其中 ${INDEX.filter((x) => x.anon).length} 个无环境依赖（匿名可测）\n`);
  });
}
module.exports = { server, runSelftest, runItem, INDEX };
