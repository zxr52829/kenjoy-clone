import os

root = r'F:\xmdsh-two\projects\kenjoy-clone\origin'
needles = {
    '激活 utf16': '激活'.encode('utf-16le'),
    '机器码 utf16': '机器码'.encode('utf-16le'),
    '激活码 utf16': '激活码'.encode('utf-16le'),
    '激活 gbk': '激活'.encode('gbk'),
    '激活 utf8': '激活'.encode('utf-8'),
    '激活码 gbk': '激活码'.encode('gbk'),
}
for dp, dn, fn in os.walk(root):
    if 'KenjoyDraw_lib' in dp or 'Launcher_lib' in dp or dp.endswith('jre') or 'jre\\' in dp:
        continue
    for f in fn:
        p = os.path.join(dp, f)
        try:
            if os.path.getsize(p) > 80_000_000:
                continue
            d = open(p, 'rb').read()
        except Exception:
            continue
        for n, v in needles.items():
            if v in d:
                print('HIT', n, p)
