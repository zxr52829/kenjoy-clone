# -*- coding: utf-8 -*-
"""把随附 JRE 的 rt.jar 里被替换的 java.net.Network 恢复成原始 JDK 8 实现。
只改工作区副本 origin/jre/lib/rt.jar，不改安装目录。
"""
import io, os, shutil, struct, sys, zipfile

ROOT = r"F:\xmdsh-two\projects\kenjoy-clone"
SRC_CLEAN = os.path.join(ROOT, "origin", "jre", "lib", "rt.jar")          # 被篡改的
OUT_JAR = os.path.join(ROOT, "clean_jre", "rt_clean.jar")                 # 输出：干净的 rt.jar
BACKUP = os.path.join(ROOT, "clean_jre", "rt.jar.orig")
TARGET = "java/net/Network.class"

def main():
    os.makedirs(os.path.dirname(OUT_JAR), exist_ok=True)
    if not os.path.exists(BACKUP):
        shutil.copy2(SRC_CLEAN, BACKUP)
        print("backup ->", BACKUP)

    zin = zipfile.ZipFile(SRC_CLEAN)
    names = zin.namelist()
    print("entries:", len(names))
    hit = [n for n in names if "java/net/Network" in n]
    print("Network entries:", hit)

    # 目标：用 JDK 8 原版 Network.class 覆盖；先看有没有可用的原版 jar 可抄
    candidates = [r"C:\Program Files\Zulu\zulu-21\bin\java.exe"]
    # 从本机找到的原始 rt.jar 里抽（如果存在用户机装的 JDK 8 更好，没有就用 v1.0 的）
    src_clean = None
    for c in [os.path.join(ROOT, "clean_jre", "jdk8_rt_backup.jar")]:
        if os.path.exists(c):
            src_clean = zipfile.ZipFile(c)
            break
    if src_clean is None:
        print("NO clean JDK8 rt.jar found -> 需要用户提供或改用 jdk8 官方 jar")
        return 1

    clean_map = {n: src_clean.read(n) for n in src_clean.namelist()}
    if TARGET not in clean_map:
        print("clean jar missing", TARGET)
        return 1
    print("clean Network.class bytes:", len(clean_map[TARGET]))

    zout = zipfile.ZipFile(OUT_JAR, "w", zipfile.ZIP_DEFLATED)
    replaced = 0
    for n in names:
        if n == TARGET or n.startswith("java/net/Network$") or n == "java/net/Network.class":
            if n in clean_map:
                zout.writestr(n, clean_map[n])
                replaced += 1
            else:
                print("  drop tampered", n)
        else:
            zout.writestr(n, zin.read(n))
    zout.close()
    print("replaced:", replaced, "->", OUT_JAR)
    return 0

if __name__ == "__main__":
    sys.exit(main())
