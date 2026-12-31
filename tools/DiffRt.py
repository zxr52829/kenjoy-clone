# -*- coding: utf-8 -*-
"""对比随附 JRE 的 rt.jar 与干净 JDK8 rt.jar，列出同名但字节不同的类。"""
import zipfile, hashlib, sys

clean = r"C:\Program Files\Java\jre1.8.0_471\lib\rt.jar"
tampered = r"F:\xmdsh-two\projects\kenjoy-clone\origin\jre\lib\rt.jar"

za = zipfile.ZipFile(clean)
zb = zipfile.ZipFile(tampered)
a = {n: za.getinfo(n).CRC for n in za.namelist() if n.endswith('.class')}
b = {n: zb.getinfo(n).CRC for n in zb.namelist() if n.endswith('.class')}
common = set(a) & set(b)
diff = sorted(n for n in common if a[n] != b[n])
print("common", len(common), "diff", len(diff))
for n in diff:
    print(n)
print("extra in tampered:", len(set(b) - set(a)))
for n in sorted(set(b) - set(a)):
    print("  +", n)
