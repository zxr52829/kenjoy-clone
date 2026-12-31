import hashlib, base64

BS = chr(92)

for p in ['fakehome/editor.properties', 'emptyhome/editor.properties']:
    try:
        d = open(p, 'rb').read().decode('latin1')
        for line in d.splitlines():
            if line.startswith('sign='):
                raw = line[5:].replace(BS, '')
                print(p, 'sign =', raw, ' -> decodes to', base64.b64decode(raw))
                h1 = hashlib.md5(raw.encode()).hexdigest()
                h2 = hashlib.md5(h1.encode()).hexdigest()
                print('   md5(sign) =', h1)
                print('   code md5(md5(sign)) =', h2)
    except Exception as e:
        print(p, e)
