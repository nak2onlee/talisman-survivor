#!/usr/bin/env python3
"""
subset-fonts.py — 게임에 실제로 쓰는 글자만 골라 갈무리 폰트를 작게 만든다.

사용법: python3 tools/subset-fonts.py <글자 목록 파일> <출력 폴더>
  - 글자 목록은 tools/build.js가 코드의 문자열에서 모아 만든다.
  - 출력: <출력 폴더>/fonts/*.woff2, <출력 폴더>/fonts.css (base64로 넣은 @font-face)
필요: pip install fonttools brotli
"""
import base64
import os
import sys

try:
    from fontTools import subset
    from fontTools.ttLib import TTFont
except ImportError:
    sys.exit("fonttools가 필요합니다: pip install fonttools brotli")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = [
    # (CSS 글꼴 이름, 파일)
    ("Galmuri9", "Galmuri9.ttf"),
    ("Galmuri11", "Galmuri11.ttf"),
    ("Galmuri11Bold", "Galmuri11-Bold.ttf"),
    ("Galmuri14", "Galmuri14.ttf"),
]


def main():
    chars_file, out_dir = sys.argv[1], sys.argv[2]
    with open(chars_file, encoding="utf-8") as f:
        text = f.read()
    os.makedirs(os.path.join(out_dir, "fonts"), exist_ok=True)

    css = []
    for family, filename in FONTS:
        src = os.path.join(ROOT, "fonts", filename)
        font = TTFont(src)
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["*"]
        opts.hinting = False
        opts.desubroutinize = True
        opts.notdef_outline = True
        opts.name_IDs = ["*"]          # 저작권·라이선스 이름표는 그대로 둔다 (OFL)
        opts.name_languages = ["*"]
        sub = subset.Subsetter(options=opts)
        sub.populate(text=text)
        sub.subset(font)
        out = os.path.join(out_dir, "fonts", family + ".woff2")
        font.flavor = "woff2"
        font.save(out)
        size = os.path.getsize(out)
        cmap = font.getBestCmap()
        missing = sorted({c for c in text if ord(c) >= 0x20 and ord(c) not in cmap})
        print(f"  {family:14s} {size / 1024:7.1f} KB" + (f"  (폰트에 없는 글자: {''.join(missing)})" if missing else ""))
        with open(out, "rb") as f:
            b64 = base64.b64encode(f.read()).decode("ascii")
        css.append(
            "@font-face{font-family:'%s';src:url(data:font/woff2;base64,%s) format('woff2');"
            "font-display:block;}" % (family, b64)
        )
    with open(os.path.join(out_dir, "fonts.css"), "w", encoding="utf-8") as f:
        f.write("\n".join(css) + "\n")


if __name__ == "__main__":
    main()
