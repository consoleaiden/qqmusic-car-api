// 扫描 App 进程内存中的 T_M_P_ 开头 tmp_token
var found = {};
var total = 0;
var ranges = Process.enumerateRanges('r--');
ranges = ranges.concat(Process.enumerateRanges('rw-'));
ranges.forEach(function (r) {
  if (r.size > 64 * 1024 * 1024) return;
  try {
    Memory.scanSync(r.base, r.size, '54 5f 4d 5f 50 5f').forEach(function (m) {
      total++;
      try {
        var s = m.address.readUtf8String(100) || '';
        var mm = /^T_M_P_[A-Za-z0-9_\-]{20,120}/.exec(s);
        if (mm) found[mm[0]] = 1;
      } catch (e) {}
    });
  } catch (e) {}
});
var keys = Object.keys(found);
console.log('[SCAN] hits=' + total + ' uniq=' + keys.length);
keys.forEach(function (k) { console.log('[SCAN] ' + k); });
