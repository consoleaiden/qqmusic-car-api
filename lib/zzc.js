'use strict';
// zzc 签名（QQ 音乐 musics.fcg 通用签名；与 quaver-api-lab/lib/zzc.js 一致）
const crypto = require('crypto');

const PART1 = [23, 14, 6, 36, 16, 7, 19];
const PART2 = [16, 1, 32, 12, 19, 27, 8, 5];
const SCRAMBLE = Buffer.from([
  89, 39, 179, 150, 218, 82, 58, 252, 177, 52, 186, 123,
  120, 64, 242, 133, 143, 161, 121, 179,
]);

function zzcSign(payload) {
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf8');
  const hex = crypto.createHash('sha1').update(buf).digest('hex').toUpperCase();
  let p1 = '';
  for (const i of PART1) p1 += hex[i];
  let p2 = '';
  for (const i of PART2) p2 += hex[i];
  const part3 = Buffer.alloc(20);
  for (let i = 0; i < 20; i++) part3[i] = SCRAMBLE[i] ^ parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const b64 = part3.toString('base64').replace(/[\\/+=]/g, '');
  return ('zzc' + p1 + b64 + p2).toLowerCase();
}

/** 有序 JSON 序列化（保持 key 插入顺序，与原版一致）。 */
class JObj {
  constructor() { this._keys = []; this._vals = Object.create(null); }
  set(k, v) { if (!(k in this._vals)) this._keys.push(k); this._vals[k] = v; return this; }
  get(k) { return this._vals[k]; }
  del(k) { if (!(k in this._vals)) return this; delete this._vals[k]; this._keys = this._keys.filter((x) => x !== k); return this; }
  keys() { return this._keys.slice(); }
  marshal() { return serialize(this); }
  toJSON() { return this.marshal(); }
}

function esc(s) {
  let out = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === '"') out += '\\"';
    else if (ch === '\\') out += '\\\\';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (c < 0x20) out += '\\u00' + c.toString(16).padStart(2, '0');
    else out += ch;
  }
  return out + '"';
}

function serialize(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
  if (typeof v === 'string') return esc(v);
  if (v instanceof JObj) return '{' + v._keys.map((k) => esc(k) + ':' + serialize(v._vals[k])).join(',') + '}';
  if (Array.isArray(v)) return '[' + v.map(serialize).join(',') + ']';
  return '{' + Object.keys(v).map((k) => esc(k) + ':' + serialize(v[k])).join(',') + '}';
}

function fromPlain(v) {
  if (v instanceof JObj) return v;
  if (Array.isArray(v)) return v.map(fromPlain);
  if (v && typeof v === 'object') {
    const o = new JObj();
    for (const k of Object.keys(v)) o.set(k, fromPlain(v[k]));
    return o;
  }
  return v;
}

module.exports = { zzcSign, JObj, fromPlain, serialize };
