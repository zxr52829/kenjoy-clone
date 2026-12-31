import re, sys

pat = re.compile(r'\\u([0-9a-fA-F]{4})')


def unesc(s):
    return pat.sub(lambda m: chr(int(m.group(1), 16)), s)


p = sys.argv[1]
t = open(p, 'rb').read().decode('utf-8', 'replace')
u = unesc(t)
for line in u.splitlines():
    if len(sys.argv) > 2 and sys.argv[2] not in line:
        continue
    print(line[:400])
