# -*- coding: utf-8 -*-
"""扫描 origin 下所有 jar，找引用 java/net/Network 的类（保护注入的回调点）。"""
import zipfile, os, sys

root = r"F:\xmdsh-two\projects\kenjoy-clone\origin"
needle = b"java/net/Network"
for dirpath, dirs, files in os.walk(root):
    for fn in files:
        if not fn.lower().endswith(".jar"):
            continue
        p = os.path.join(dirpath, fn)
        try:
            z = zipfile.ZipFile(p)
        except Exception:
            continue
        hits = []
        for n in z.namelist():
            if n.endswith(".class"):
                try:
                    if needle in z.read(n):
                        hits.append(n)
                except Exception:
                    pass
        if hits:
            print(p, "->", hits[:10], len(hits))
