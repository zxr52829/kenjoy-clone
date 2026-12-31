import os, re

pat = re.compile(r'\\u([0-9a-fA-F]{4})')
needles = ['激活', '机器码', '激活码', '注册码', '识别码']

for f in os.listdir('classes_safe'):
    p = os.path.join('classes_safe', f)
    if not os.path.isfile(p):
        continue
    low = f.lower()
    if not ('.properties' in low or '.txt' in low or 'json' in low):
        continue
    d = open(p, 'rb').read()
    try:
        t = d.decode('utf-8', 'ignore')
    except Exception:
        continue
    u = pat.sub(lambda m: chr(int(m.group(1), 16)), t)
    for n in needles:
        if n in u:
            print(n, '->', f, len(d))
            for line in u.splitlines():
                if n in line:
                    print('   ', line[:300])
