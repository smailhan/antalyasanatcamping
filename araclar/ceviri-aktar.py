"""Eski sitenin İngilizce çeviri sözlüğünü Astro'ya aktarır (çeviriler yeniden yazılmaz).

Kullanım:  python araclar/ceviri-aktar.py [eski_site_klasoru]
Varsayılan kaynak: ../camping  (yalnız okunur)
Çıktı:     src/i18n/en.json  ->  {"EN": {...}, "SPECIAL": [[tr, en], ...], "PAGES": {...}}

EN      : tools/translations_en.py içindeki EN sözlüğü (sıra korunur)
SPECIAL : tools/build_en.py içindeki bağlama özel değiştirmeler
PAGES   : tools/build_en.py içindeki TR dosya -> EN dosya eşlemesi
"""
import json
import os
import runpy
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
src = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(SITE, "..", "camping"))
tools = os.path.join(src, "tools")

sys.dont_write_bytecode = True  # kaynak klasöre __pycache__ yazılmasın
sys.stdout.reconfigure(encoding="utf-8")
tr = runpy.run_path(os.path.join(tools, "translations_en.py"))
sys.path.insert(0, tools)
b = runpy.run_path(os.path.join(tools, "build_en.py"), run_name="build_en_import")

out = {"EN": tr["EN"], "SPECIAL": [list(x) for x in b["SPECIAL"]], "PAGES": b["PAGES"]}
dst = os.path.join(SITE, "src", "i18n", "en.json")
with open(dst, "w", encoding="utf8", newline="\n") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print(f"{len(out['EN'])} çeviri, {len(out['SPECIAL'])} özel değiştirme -> {os.path.relpath(dst, SITE)}")
