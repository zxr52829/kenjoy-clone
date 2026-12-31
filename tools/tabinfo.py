import re, glob

def unesc(s):
    return re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), s)

names = {
    'NoteTab': '0314', 'k': '0322', 'ExcelTab': '0318', 'GridTab': '0309',
    'SquiggleTab': '0303', 'ThinningTab': '0306', 'EdgeTab': '0319',
    'LinesTab': '0326', 'SvgTab': '0320', 'DxfTab': '0304',
    'ImageTab': '0324', 'DotTab': '0307',
}
for nm, pref in names.items():
    f = glob.glob(f'src_all/{pref}__*{nm}.java')
    if not f:
        print('missing', nm)
        continue
    t = open(f[0], encoding='utf-8').read()
    m = re.search(r'toString\(\)\s*\{\s*return "(.*?)";', t)
    print('==', nm, 'toString=', unesc(m.group(1)) if m else None, 'lines', t.count('\n'))
