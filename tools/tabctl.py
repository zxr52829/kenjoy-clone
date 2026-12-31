import re, glob, sys

names = {
    'NoteTab': '0314', 'k': '0322', 'ExcelTab': '0318', 'GridTab': '0309',
    'SquiggleTab': '0303', 'ThinningTab': '0306', 'EdgeTab': '0319',
    'LinesTab': '0326', 'SvgTab': '0320', 'DxfTab': '0304',
    'ImageTab': '0324', 'DotTab': '0307',
}

for nm in sys.argv[1:]:
    pref = names[nm]
    f = glob.glob(f'src_plain/{pref}__*{nm}.java')[0]
    t = open(f, encoding='utf-8').read()
    print('=' * 20, nm, '=' * 20)
    # fields
    for m in re.finditer(r'^    (?:private|protected|public) [^;{]+;', t, re.M):
        s = m.group(0).strip()
        if 'static' not in s and '(' not in s:
            print('  F:', s)
    # constructor body roughly: from 'public <nm>(' to first '\n    }'
    i = t.find(f'public {nm}(')
    if i < 0:
        print('  no ctor')
        continue
    seg = t[i:i + 9000]
    end = seg.find('\n    }\n')
    seg = seg[:end] if end > 0 else seg[:9000]
    for lit in re.findall(r'"([^"\n]*)"', seg):
        if lit.strip():
            print('  S:', lit)
