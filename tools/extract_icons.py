import os, shutil

m = {}
for line in open('classes_safe/_map.tsv', encoding='utf-8'):
    s, n = line.rstrip('\n').split('\t', 1)
    m[n] = s

out = 'redesign/assets/icons'
os.makedirs(out, exist_ok=True)
cnt = 0
for n, s in m.items():
    if '/resources/' in n and (n.endswith('.png') or n.endswith('.jpg')):
        base = n.rsplit('/', 1)[-1]
        if base.endswith('icon.png') or base.endswith('.jpg'):
            pass
        shutil.copy('classes_safe/' + s, os.path.join(out, base))
        cnt += 1
print('icons copied', cnt)
