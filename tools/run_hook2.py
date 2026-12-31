import frida, sys, time, os, json

probe_path = sys.argv[1]
log_path = os.path.abspath(sys.argv[2])
duration = float(sys.argv[3]) if len(sys.argv) > 3 else 900
mode = sys.argv[4] if len(sys.argv) > 4 else 'attach'
base = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bundle_path = os.path.join(base, '.tools', 'npm', 'java-bridge.bundle.js')

raw = open(bundle_path, 'rb').read()
marker = '✄'.encode('utf-8')
first = raw.find(marker)
if first >= 0:
    raw = raw[first + len(marker):]
    second = raw.find(marker)
    if second >= 0:
        raw = raw[:second]
bundle = raw.decode('utf-8').strip()
probe = open(probe_path, encoding='utf-8').read()

dev = frida.get_device('127.0.0.1:16448')
logf = open(log_path, 'w', encoding='utf-8')

def on_msg(m, d):
    if m['type'] == 'send':
        line = str(m['payload'])
    elif m['type'] == 'log':
        line = str(m.get('payload', ''))
    else:
        line = 'MSG ' + json.dumps(m, ensure_ascii=False)[:800]
    logf.write(line + '\n'); logf.flush()
    print(line[:500], flush=True)

spawned = False
if mode == 'spawn':
    pid = dev.spawn(['com.tencent.qqmusiccar'])
    spawned = True
    print('spawned pid', pid, flush=True)
else:
    pid = None
    for p in dev.enumerate_processes():
        if p.name == 'QQ Music':
            pid = p.pid
    if pid is None:
        print('app not running'); sys.exit(1)
    print('attach pid', pid, flush=True)

sess = dev.attach(pid)
script = sess.create_script(bundle + '\n;\n' + probe)
script.on('message', on_msg)
script.load()
if spawned:
    dev.resume(pid)
print('loaded, waiting... log=', log_path, flush=True)
end = time.time() + duration
while time.time() < end:
    time.sleep(1)
try:
    sess.detach()
except Exception:
    pass
logf.close()
print('done', flush=True)
