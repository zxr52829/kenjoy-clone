import re, sys

pat = re.compile(r'\\u([0-9a-fA-F]{4})')
t = open(sys.argv[1], 'rb').read().decode('utf-8', 'ignore')
t = pat.sub(lambda m: chr(int(m.group(1), 16)), t)
for line in t.splitlines():
    if '=' in line:
        k, v = line.split('=', 1)
        print(k.strip()[:40], '|', v[:90])
