# -*- coding: utf-8 -*-
"""把 classes_safe（已解密的明文类 + 资源）重建为普通 jar：
   clean_jre/plain_core.jar  —— 不再需要 licene/机器码来解密类。
   _map.tsv 的第一列是 classes_safe 里的扁平文件名，第二列是原 jar 内的路径。
"""
import os, zipfile, sys

ROOT = r"F:\xmdsh-two\projects\kenjoy-clone"
CS = os.path.join(ROOT, "classes_safe")
MAP = os.path.join(CS, "_map.tsv")
OUT = os.path.join(ROOT, "clean_jre", "plain_core.jar")

def main():
    entries = []
    with open(MAP, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if not line.strip():
                continue
            a, b = line.split("\t")
            if a == "_map.tsv" or b == "_map.tsv":
                continue
            entries.append((a, b))
    print("mapped entries:", len(entries))

    # 取原 core jar 的 MANIFEST（Main-Class + Class-Path）
    with zipfile.ZipFile(os.path.join(ROOT, "core_dec", "_core_decrypted.jar")) as z:
        manifest = z.read("META-INF/MANIFEST.MF")

    missing = [a for a, b in entries if not os.path.exists(os.path.join(CS, a))]
    print("missing files:", len(missing), missing[:5])

    out = zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED)
    for a, b in entries:
        data = manifest if b == "META-INF/MANIFEST.MF" else open(os.path.join(CS, a), "rb").read()
        out.writestr(b, data)
    out.close()
    print("wrote", OUT, os.path.getsize(OUT))

if __name__ == "__main__":
    main()
