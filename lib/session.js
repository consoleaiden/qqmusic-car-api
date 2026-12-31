'use strict';
// 登录态管理：扫码登录三步（生成二维码 → 轮询扫码状态 → 换 token）+ 登录态持久化 + 从已登录的模拟器抓取凭证。
//
// 凭证来源优先级：
//   1) 运行时登录（API /api/login/*）得到的 token，写入 data/session.json
//   2) 环境变量 CAR_ACCESS_TOKEN 等（见 lib/car.js envCtx）
//   3) 从 adb 连接的模拟器读取 App 私有目录里的 mmkv（真机已登录时的现成凭证）
//
// 安全：data/session.json 已在 .gitignore 中，token 不会入库。

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { openApi } = require('./car');

const ROOT = path.join(__dirname, '..');
const SESSION_FILE = path.join(ROOT, 'data', 'session.json');

// 运行时登录态（覆盖环境变量）
let SESSION = null;
try {
  if (fs.existsSync(SESSION_FILE)) SESSION = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
} catch (e) { SESSION = null; }

// 扫码登录过程中的临时状态（authCode → 轮询结果）
const LOGIN = { authCode: null, qrUrl: null, createdAt: 0, lastPoll: null, polls: 0, code: null, token: null };

function getSession() {
  return SESSION;
}

function mask(s) {
  if (!s) return '';
  const v = String(s);
  return v.length <= 10 ? v : v.slice(0, 6) + '…' + v.slice(-4);
}

/** 对外暴露的登录态摘要（不返回完整 token） */
function sessionView() {
  if (!SESSION || !SESSION.accessToken) {
    return { loggedIn: false, source: null };
  }
  return {
    loggedIn: true,
    source: SESSION.source || 'login',
    nick: SESSION.nick || '',
    avatar: SESSION.avatar || '',
    uid: SESSION.uid || '',
    openId: SESSION.openId || '',
    accessToken: mask(SESSION.accessToken),
    refreshToken: mask(SESSION.refreshToken),
    expiresAt: SESSION.expiresAt || null,
    vipFlags: SESSION.vipFlags || null,
    updatedAt: SESSION.updatedAt || null,
  };
}

function saveSession(obj) {
  SESSION = Object.assign({}, obj, { updatedAt: new Date().toISOString() });
  try {
    fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
    fs.writeFileSync(SESSION_FILE, JSON.stringify(SESSION, null, 1), 'utf8');
  } catch (e) { /* 写盘失败不影响内存态 */ }
  return SESSION;
}

function clearSession() {
  SESSION = null;
  try { if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE); } catch (e) { /* ignore */ }
  LOGIN.authCode = null; LOGIN.qrUrl = null; LOGIN.code = null; LOGIN.token = null;
  return true;
}

/** 第一步：生成扫码登录二维码 */
async function genQrCode() {
  const out = await openApi('fcg_music_custom_sdk_get_qr_code.fcg', {
    qqmusic_dev_name: 'com.tencent.qqmusiccar',
    qqmusic_package_name: 'com.tencent.qqmusiccar',
    qqmusic_encrypt_auth: '{"response_type":"code","callbackUrl":"https://y.qq.com"}',
    qqmusic_qrcode_type: 'universal',
  });
  const d = out.data || {};
  if (out.ret !== 0 || !d.auth_code) {
    return { ok: false, ret: out.ret, msg: out.msg || '生成二维码失败', data: d };
  }
  LOGIN.authCode = d.auth_code;
  LOGIN.qrUrl = d.sdk_qr_code;
  LOGIN.createdAt = Date.now();
  LOGIN.lastPoll = null;
  LOGIN.polls = 0;
  LOGIN.code = null;
  return {
    ok: true,
    authCode: d.auth_code,
    qrUrl: d.sdk_qr_code,
    // qrUrl 是授权链接，前端自行渲染成二维码图片
    state: 'waiting_scan',
  };
}

/** 第二步：轮询扫码状态 */
async function pollQrCode(authCode) {
  const code = authCode || LOGIN.authCode;
  if (!code) return { ok: false, state: 'no_qrcode', msg: '请先生成二维码' };
  // 抓包实证：轮询接口的 query 里带的是 qqmusic_openid_appId（大写 I），且不带 qqmusic_open_appid，
  // 少这个字段服务端会直接返回 ret=-1 "invalid argument"。
  const out = await openApi('fcg_music_custom_qrcode_auth_poll.fcg', {
    qqmusic_openid_authCode: code,
    qqmusic_openid_appId: 10012,
  }, { comm: { qqmusic_open_appid: undefined } });
  const d = out.data || {};
  LOGIN.polls += 1;
  LOGIN.lastPoll = Date.now();
  const msg = out.msg || d.msg || '';
  if (out.ret === 0 && d.encryptString) {
    LOGIN.code = d.encryptString;
    return { ok: true, state: 'authorized', code: d.encryptString, msg };
  }
  if (/wait user auth/i.test(msg)) return { ok: true, state: 'waiting_confirm', msg };
  if (/pls scan qrcode first|please scan/i.test(msg)) return { ok: true, state: 'waiting_scan', msg };
  return { ok: false, state: 'error', ret: out.ret, msg, data: d };
}

/**
 * 解密 getToken / refreshToken 返回的 encryptString（纯 HTTP 登录的最后一步）。
 * 算法：AES-256-CBC / PKCS5Padding
 *   密钥：ASCII 字符串 "1193d9b982f817689b7d4b70f3a15adf"（32 字节，App 内固定常量）
 *   IV  ：密钥前 16 字节 ASCII "1193d9b982f8176"
 * 明文为 JSON：{ app_id, expireTime, login_type, music_id, qqmusic_access_token,
 *              qqmusic_open_id, qqmusic_refresh_token, refresh_token_expireTime, scan_app }
 * （密钥经 App 运行期 hook 实证，详见 docs/login.md）
 */
const TOKEN_AES_KEY = Buffer.from('1193d9b982f817689b7d4b70f3a15adf', 'ascii');
const TOKEN_AES_IV = TOKEN_AES_KEY.subarray(0, 16);

function decryptToken(encryptString) {
  if (!encryptString) return null;
  try {
    const buf = Buffer.from(String(encryptString), 'base64');
    const d = crypto.createDecipheriv('aes-256-cbc', TOKEN_AES_KEY, TOKEN_AES_IV);
    const out = Buffer.concat([d.update(buf), d.final()]).toString('utf8');
    const obj = JSON.parse(out);
    return obj && typeof obj === 'object' ? obj : null;
  } catch (e) {
    return null;
  }
}

function sessionFromToken(tok, source) {
  const s = {
    source: source || 'http',
    accessToken: tok.qqmusic_access_token || '',
    refreshToken: tok.qqmusic_refresh_token || '',
    openId: tok.qqmusic_open_id || '',
    // 注意：车机通道 comm.qq 用 '0'（与从设备 mmkv 读取时一致），music_id 只是音乐账号 ID，不能当 uin 用
    uid: '0',
    musicId: tok.music_id || '',
    expiresAt: tok.expireTime ? Number(tok.expireTime) * 1000 : null,
    refreshExpiresAt: tok.refresh_token_expireTime ? Number(tok.refresh_token_expireTime) * 1000 : null,
    appId: tok.app_id || '',
    loginType: tok.login_type || '',
    scanApp: tok.scan_app || '',
  };
  saveSession(s);
  return s;
}

/** 统一处理 getToken / refreshToken 的响应：解密 → 存登录态 → 拉昵称头像 */
async function finishToken(out, source) {
  const d = out.data || {};
  const es = d.encryptString || null;
  const tok = decryptToken(es);
  if (out.ret !== 0 || !tok || !tok.qqmusic_access_token) {
    return {
      ok: false,
      ret: out.ret,
      msg: out.msg || (es ? 'encryptString 解密失败' : '响应缺少 encryptString'),
      encryptString: es,
    };
  }
  const session = sessionFromToken(tok, source);
  let verify = null;
  try {
    const v = await verifySession();
    if (v.ok) {
      saveSession(Object.assign({}, session, { nick: v.nick, avatar: v.avatar, vipFlags: v.vip }));
      verify = v;
    }
  } catch (e) { /* 昵称拉取失败不影响登录态 */ }
  return {
    ok: true,
    ret: 0,
    msg: out.msg || 'OK',
    token: {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      openId: session.openId,
      uid: session.uid,
      expiresAt: session.expiresAt,
      refreshExpiresAt: session.refreshExpiresAt,
      appId: session.appId,
      loginType: session.loginType,
      scanApp: session.scanApp,
    },
    verify,
    session: sessionView(),
  };
}

/**
 * 第三步：用 code（或 refreshToken）换 token。
 * 返回的 encryptString 为 AES-256-CBC 密文，decryptToken() 解密后得到明文 token JSON，
 * 并自动写入 data/session.json（source=http / http-refresh），全程无需 adb / 模拟器。
 */
async function getToken({ code, refreshToken } = {}) {
  const c = code || LOGIN.code;
  if (c) {
    const out = await openApi('fcg_music_oauth_get_accesstoken.fcg', { cmd: 'getToken', code: c });
    return finishToken(out, 'http');
  }
  if (refreshToken) {
    const rt = String(refreshToken).replace(/^A@/, '');
    const at = (SESSION && SESSION.accessToken) || '';
    const out = await openApi('fcg_music_oauth_get_accesstoken.fcg', {
      cmd: 'refreshToken',
      qqmusic_refresh_token: rt,
      qqmusic_access_token: at,
    });
    return finishToken(out, 'http-refresh');
  }
  return { ok: false, msg: '缺少 code 或 refreshToken' };
}

/** 登录态自检：调用需要登录的用户信息接口，确认 token 有效 */
async function verifySession() {
  if (!SESSION || !SESSION.accessToken) return { ok: false, msg: '未登录' };
  const out = await openApi('fcg_music_rpc_green_vip_info.fcg', { need_acct_info: 1, qqmusic_access_token: SESSION.accessToken });
  const d = out.data || {};
  return {
    ok: out.ret === 0,
    ret: out.ret,
    msg: out.msg || '',
    nick: d.nick_name || '',
    avatar: d.head_img_url || '',
    vip: { green: d.green_vip_flag, superGreen: d.super_green_vip_flag, huge: d.huge_vip_flag, yearHuge: d.year_huge_vip_flag },
  };
}

// ───────────── 从已登录的模拟器读取凭证 ─────────────
const PKG = 'com.tencent.qqmusiccar';

// adb 可执行文件：优先 CAR_ADB / 已知绝对路径（避免 PATH 里挂着不兼容的旧版 adb），最后才用 PATH 里的 adb
const ADB_CANDIDATES = [
  process.env.CAR_ADB,
  'C:\\Program Files\\platform-tools\\adb.exe',
  'D:\\Android\\Sdk\\platform-tools\\adb.exe',
  process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe') : null,
  'adb',
].filter(Boolean);
let ADB_BIN = null;
let LAST_ADB_ERROR = null;

function adb(args, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const tryList = ADB_BIN ? [ADB_BIN] : ADB_CANDIDATES;
    const attempt = (i) => {
      if (i >= tryList.length) {
        LAST_ADB_ERROR = '找不到可用的 adb 可执行文件（可设置环境变量 CAR_ADB 指向 adb.exe）';
        return reject(new Error(LAST_ADB_ERROR));
      }
      execFile(tryList[i], args, { timeout, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err) {
          if (err.code === 'ENOENT') return attempt(i + 1);
          const detail = [err.message, stderr && String(stderr).trim(), stdout && String(stdout).trim()].filter(Boolean).join(' | ');
          LAST_ADB_ERROR = `${tryList[i]}: ${detail.slice(0, 300)}`;
          if (ADB_BIN) ADB_BIN = null;   // 缓存的 adb 挂了，下次重新探测
          return reject(new Error(LAST_ADB_ERROR));
        }
        ADB_BIN = tryList[i];
        LAST_ADB_ERROR = null;
        resolve(stdout || '');
      });
    };
    attempt(0);
  });
}

async function adbDevices() {
  try {
    const out = await adb(['devices']);
    return out.split('\n').slice(1).map((l) => l.trim()).filter(Boolean)
      .map((l) => { const [id, state] = l.split(/\s+/); return { id, state }; });
  } catch (e) {
    LAST_ADB_ERROR = String(e.message || e);
    return [];
  }
}

/**
 * 从模拟器（需 root / adb 可读 /data/data）读取 mmkv 里的 token。
 * mmkv 是二进制文件，用 strings 提取 `weak_qqmusic_access_token` / `weak_qqmusic_refresh_token` 后面的值。
 */
async function loadFromDevice(deviceId) {
  const devs = await adbDevices();
  const online = devs.filter((d) => d.state === 'device');
  if (!online.length) return { ok: false, msg: '没有可用的 adb 设备（请确认模拟器已启动并 adb connect）' };
  // 指定了设备就用指定值，否则依次尝试所有在线设备，取第一个能读出 token 的
  const targets = deviceId ? [deviceId] : online.map((d) => d.id);
  const errors = [];
  for (const target of targets) {
    const r = await readTokensFrom(target);
    if (r.ok) return r;
    errors.push(`${target}: ${r.msg}`);
  }
  return { ok: false, msg: errors.join('；') || '未能读取 token' };
}

/** 从单台设备读 token；失败时尝试 adb root 重连后再读一次 */
async function readTokensFrom(target) {
  const pull = () => adb(['-s', target, 'shell', `cat /data/data/${PKG}/files/mmkv/default`], 25000);
  let raw;
  try {
    raw = await pull();
  } catch (e) {
    // MuMu 需要 adb root 才能读 /data/data；自动尝试一次
    try {
      await adb(['-s', target, 'root'], 15000).catch(() => {});
      await new Promise((r) => setTimeout(r, 1200));
      raw = await pull();
    } catch (e2) {
      return { ok: false, msg: `读取失败（需 adb root）: ${String(e2.message || e2).slice(0, 160)}` };
    }
  }
  if (!raw || raw.length < 100) return { ok: false, msg: '读到空内容（App 未登录？）' };
  const tokens = [...new Set((raw.match(/auh[0-9a-f]{40,}/g) || []))];
  if (!tokens.length) return { ok: false, msg: '未找到 token（App 未登录？）' };
  // 取紧跟在 weak_qqmusic_access_token 之后的值（mmkv 末尾是当前最新值）
  const mA = [...raw.matchAll(/weak_qqmusic_access_token[^\w]{0,4}(auh[0-9a-f]{40,})/g)].map((m) => m[1]);
  const access = mA.length ? mA[mA.length - 1] : tokens[tokens.length - 1];
  const mR = [...raw.matchAll(/weak_qqmusic_refresh_token[^\w]{0,4}([A-Za-z0-9@+/=_-]{24,})/g)].map((m) => m[1]);
  const refresh = mR.length ? mR[mR.length - 1] : '';
  const oid = (raw.match(/"openId"\s*:\s*"(\d+)"/) || [])[1] || '';
  const uin = (raw.match(/(\d{20})/g) || [])[0] || '';
  return { ok: true, device: target, accessToken: access, refreshToken: refresh, openId: oid || uin, uid: '0', allTokens: tokens };
}

module.exports = { getSession, sessionView, saveSession, clearSession, genQrCode, pollQrCode, getToken, decryptToken, verifySession, loadFromDevice, adbDevices, LOGIN, SESSION_FILE, adb, ADB_CANDIDATES, getAdbBin: () => ADB_BIN };
