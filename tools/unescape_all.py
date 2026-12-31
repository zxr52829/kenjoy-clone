import os, re, shutil

SRC = 'src_all'
DST = 'src_plain'
os.makedirs(DST, exist_ok=True)
pat = re.compile(r'\\u([0-9a-fA-F]{4})')
n = 0
for f in os.listdir(SRC):
    if not f.endswith('.java'):
        continue
    p = os.path.join(SRC, f)
    t = open(p, encoding='utf-8').read()
    t2 = pat.sub(lambda m: chr(int(m.group(1), 16)), t)
    open(os.path.join(DST, f), 'w', encoding='utf-8').write(t2)
    n += 1
print('unescaped', n)
