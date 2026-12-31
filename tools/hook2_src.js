// 开发期一次性：全量探测解密路径（Java Cipher 全重载 + Mac/Digest/KeySpec + native 加密符号）
// 运行方式：java-bridge.bundle.js（去头）+ 本文件 拼接后 create_script
var H2 = '[H2] ';
function emit(tag, obj) {
  try { console.log(H2 + tag + ' ' + JSON.stringify(obj)); } catch (e) { console.log(H2 + tag + ' ' + String(obj)); }
}
function hexArr(a, max) {
  if (!a) return '';
  var n = Math.min(a.length, max || 64);
  var s = '';
  for (var i = 0; i < n; i++) { s += ('0' + (a[i] & 255).toString(16)).slice(-2); }
  return s + (a.length > n ? '..(' + a.length + ')' : '');
}
function describe(v) {
  try {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return v;
    if (Array.isArray(v) || v instanceof Uint8Array) {
      var a = [];
      for (var i = 0; i < v.length; i++) a.push(v[i] & 255);
      return { len: a.length, hex: hexArr(a, 96) };
    }
    var cls = '';
    try { cls = '' + v.getClass().getName(); } catch (e) { cls = ''; }
    if (v.getAlgorithm && v.getEncoded) {
      var enc = null;
      try { enc = v.getEncoded(); } catch (e) {}
      var kb = [];
      if (enc) { for (var i2 = 0; i2 < enc.length; i2++) kb.push(enc[i2] & 255); }
      return { cls: cls, alg: '' + v.getAlgorithm(), keyHex: hexArr(kb, 64) };
    }
    if (v.getIV) {
      var iv = null;
      try { iv = v.getIV(); } catch (e) {}
      var ib = [];
      if (iv) { for (var i3 = 0; i3 < iv.length; i3++) ib.push(iv[i3] & 255); }
      return { cls: cls, ivHex: hexArr(ib, 32) };
    }
    if (v.$className === 'java.lang.String') return '' + v;
    return { cls: cls, s: ('' + v).slice(0, 160) };
  } catch (e) { return { err: '' + e }; }
}
function describeArgs(args) {
  var out = [];
  for (var i = 0; i < args.length; i++) out.push(describe(args[i]));
  return out;
}

function hookMethod(clsName, methodName, sig, tag) {
  try {
    var C = Java.use(clsName);
    var ov = C[methodName].overload.apply(C[methodName], sig);
    ov.implementation = function (a0, a1, a2, a3) {
      try { emit(tag + '.' + methodName, { sig: sig.join(','), args: [describe(a0), describe(a1), describe(a2), describe(a3)].slice(0, sig.length) }); } catch (e) {}
      var r;
      try {
        if (sig.length === 0) r = this[methodName]();
        else if (sig.length === 1) r = this[methodName](a0);
        else if (sig.length === 2) r = this[methodName](a0, a1);
        else if (sig.length === 3) r = this[methodName](a0, a1, a2);
        else r = this[methodName](a0, a1, a2, a3);
      } catch (e) {
        try { emit('callErr', { cls: clsName, m: methodName, sig: sig.join(','), err: '' + e }); } catch (e2) {}
        throw e;
      }
      try { emit(tag + '.' + methodName + '.ret', { sig: sig.join(','), ret: describe(r) }); } catch (e) {}
      return r;
    };
  } catch (e) { emit('miss', { cls: clsName, m: methodName, sig: sig.join(','), err: '' + e }); }
}

function hookCtor(clsName, sig, tag) {
  try {
    var C = Java.use(clsName);
    var ov = C.$init.overload.apply(C.$init, sig);
    ov.implementation = function () {
      var argsArr = Array.prototype.slice.call(arguments);
      try { emit(tag + '.<init>', { sig: sig.join(','), args: describeArgs(arguments) }); } catch (e) {}
      return C.$init.apply(this, argsArr);
    };
  } catch (e) { emit('missCtor', { cls: clsName, sig: sig.join(','), err: '' + e }); }
}

var SIGS = [
  ['javax.crypto.Cipher', [
    ['getInstance', ['java.lang.String']],
    ['getInstance', ['java.lang.String', 'java.lang.String']],
    ['getInstance', ['java.lang.String', 'java.security.Provider']],
    ['init', ['int', 'java.security.Key']],
    ['init', ['int', 'java.security.Key', 'java.security.SecureRandom']],
    ['init', ['int', 'java.security.Key', 'java.security.spec.AlgorithmParameterSpec']],
    ['init', ['int', 'java.security.Key', 'java.security.spec.AlgorithmParameterSpec', 'java.security.SecureRandom']],
    ['init', ['int', 'java.security.Key', 'java.security.AlgorithmParameters']],
    ['init', ['int', 'java.security.Key', 'java.security.AlgorithmParameters', 'java.security.SecureRandom']],
    ['update', ['[B']],
    ['update', ['[B', 'int', 'int']],
    ['update', ['[B', 'int', 'int', '[B', 'int']],
    ['update', ['java.nio.ByteBuffer', 'java.nio.ByteBuffer']],
    ['doFinal', []],
    ['doFinal', ['[B']],
    ['doFinal', ['[B', 'int']],
    ['doFinal', ['[B', 'int', 'int']],
    ['doFinal', ['[B', 'int', 'int', '[B', 'int']],
    ['doFinal', ['java.nio.ByteBuffer', 'java.nio.ByteBuffer']],
  ]],
];
var CTORS = [
  ['javax.crypto.spec.SecretKeySpec', [['[B', 'java.lang.String']]],
  ['javax.crypto.spec.IvParameterSpec', [['[B'], ['[B', 'int', 'int']]],
  ['javax.crypto.CipherInputStream', [['java.io.InputStream', 'javax.crypto.Cipher']]],
  ['javax.crypto.CipherOutputStream', [['java.io.OutputStream', 'javax.crypto.Cipher']]],
];

Java.perform(function () {
  emit('java.perform', {});
  SIGS.forEach(function (g) {
    g[1].forEach(function (m) { hookMethod(g[0], m[0], m[1], g[0].split('.').pop()); });
  });
  CTORS.forEach(function (g) {
    g[1].forEach(function (sig) { hookCtor(g[0], sig, g[0].split('.').pop()); });
  });
  emit('java.hooked', {});
});

// ── native 层：枚举加密相关导出符号 ──
function ptrHex(p, n) {
  try {
    if (!p || p.isNull()) return null;
    var r = Process.findRangeByAddress(p);
    if (!r || r.protection.indexOf('r') < 0) return null;
    var bs = new Uint8Array(p.readByteArray(n));
    var a = [];
    for (var i = 0; i < bs.length; i++) a.push(bs[i]);
    return hexArr(a, n);
  } catch (e) { return null; }
}
function findMod(modName) {
  try {
    var ms = Process.enumerateModules();
    for (var i = 0; i < ms.length; i++) {
      if (ms[i].name === modName || ms[i].path.indexOf('/' + modName) >= 0) return ms[i];
    }
  } catch (e) {}
  return null;
}
function hookNativeSymbols(modName, pat, tag) {
  var mod = findMod(modName);
  if (!mod) { emit('modMiss', { mod: modName }); return; }
  var syms = [];
  try { syms = mod.enumerateSymbols(); } catch (e) { emit('symErr', { mod: modName, err: '' + e }); return; }
  var n = 0;
  syms.forEach(function (s) {
    try {
      if (!s.name || !pat.test(s.name) || s.address.isNull()) return;
      Interceptor.attach(s.address, {
        onEnter: function (args) {
          try {
            emit('native.' + tag, {
              fn: s.name,
              a0: ptrHex(args[0], 32), a1: ptrHex(args[1], 32), a2: ptrHex(args[2], 32),
              a3: ptrHex(args[3], 32), a4: ptrHex(args[4], 32),
            });
          } catch (e) {}
        },
      });
      n++;
    } catch (e) {}
  });
  emit('native.hooked', { mod: modName, tag: tag, count: n, total: syms.length });
}

var PAT_SYS = /^(AES_|EVP_(De|En|crypt|Cipher|Digest|aes|des|BytesToKey|MD|SHA|Sign|Verify)|DES_|RC4|SM4|HMAC|PKCS5|CRYPTO_)/;
hookNativeSymbols('libcrypto.so', PAT_SYS, 'crypto');
hookNativeSymbols('libjavacrypto.so', PAT_SYS, 'javacrypto');
var PAT_APP = /(decrypt|encrypt|aes|des|sm4|rc4|cipher|Cipher)/i;
['libmer.so', 'libostar.so', 'libdesdecrypt.so', 'libekey_decrypt.so', 'libpay_encrypt.so', 'libqmp.so', 'libTNET_SOURCE.so', 'libTMEMars.so', 'libFireEye-rqd.so', 'libmmkv.so'].forEach(function (m) {
  hookNativeSymbols(m, PAT_APP, 'app');
});
emit('ready', {});
