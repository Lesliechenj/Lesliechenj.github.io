#!/usr/bin/env python3
"""按页面实际用字重新生成中文字体子集。

为什么需要这个脚本：
    页面为了加载快，只用「页面里真实出现过的字」来裁剪字体。
    所以一旦你改了中文文案、用了子集里没有的字，页面上那个字就会变成方框。
    改完文案跑一次本脚本，方框就没了。

用法：
    python tools/build-fonts.py            # 扫描文案并重新生成两个 woff2
    python tools/build-fonts.py --check    # 只扫描、只报告，不动任何文件

依赖（只需装一次）：
    pip install fonttools brotli
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GLYPHS = ROOT / "assets" / "fonts" / "glyphs.txt"

# 参与扫描的源文件：改这些文件之后就要重新跑
SOURCES = [
    ROOT / "index.html",
    ROOT / "404.html",
    ROOT / "design.html",
    ROOT / "assets" / "app.js",
    ROOT / "assets" / "wall.js",
    ROOT / "assets" / "demo.js",
    ROOT / "assets" / "design.js",
    ROOT / "assets" / "styles.css",
    ROOT / "assets" / "design.css",
]

# 字体源文件 → 输出文件。可以用环境变量覆盖路径（换电脑时不用改脚本）
FONTS = [
    {
        "output": ROOT / "assets" / "fonts" / "noto-sans-sc.woff2",
        "env": "NOTO_SANS_SC",
        "candidates": [
            "C:/Windows/Fonts/NotoSansSC-VF.ttf",
            "/Library/Fonts/NotoSansSC-VF.ttf",
            "/usr/share/fonts/truetype/noto/NotoSansSC-VF.ttf",
        ],
        "download": "https://fonts.google.com/noto/specimen/Noto+Sans+SC",
    },
    {
        "output": ROOT / "assets" / "fonts" / "noto-serif-sc.woff2",
        "env": "NOTO_SERIF_SC",
        "candidates": [
            "C:/Windows/Fonts/NotoSerifSC-VF.ttf",
            "/Library/Fonts/NotoSerifSC-VF.ttf",
            "/usr/share/fonts/truetype/noto/NotoSerifSC-VF.ttf",
        ],
        "download": "https://fonts.google.com/noto/specimen/Noto+Serif+SC",
    },
]

# ASCII 可打印字符全量收进来（体积可忽略，省得以后改英文文案又缺字）
ASCII = "".join(chr(code) for code in range(32, 127))


def strip_js_comments(text: str) -> str:
    """去掉 JS 注释（/* */ 和 //），不留中文在注释里占字符位。
    用 (?<!:) 保护 https:// 这类协议前缀。"""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return re.sub(r"(?<!:)//[^\n]*", "", text)


def strip_comments(text: str, suffix: str) -> str:
    """去掉注释，避免注释里的中文把字体撑大。"""
    if suffix in {".html", ".htm"}:
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)

        def clean_script(match: re.Match[str]) -> str:
            body = match.group(1)
            return "<script>" + strip_js_comments(body) + "</script>"

        return re.sub(r"<script[^>]*>(.*?)</script>", clean_script, text, flags=re.S)
    if suffix == ".css":
        return re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    if suffix == ".js":
        return strip_js_comments(text)
    return text


def collect_chars() -> tuple[str, dict[str, int]]:
    """收集页面真正用到的字。返回（字符表, 每个源文件贡献的字数）。"""
    seen: set[str] = set()
    stats: dict[str, int] = {}

    for path in SOURCES:
        if not path.is_file():
            continue
        raw = path.read_text(encoding="utf-8")
        text = strip_comments(raw, path.suffix)
        chars = {
            ch for ch in text
            if ch >= " " and ch not in "\u3000"
            # 假名只出现在矩阵皮肤的字符雨里，那处指定了 Courier New，不走中文字体
            and not ("\u3040" <= ch <= "\u30ff")
        }
        stats[str(path.relative_to(ROOT)).replace("\\", "/")] = len(chars)
        seen |= chars

    # 空格和全角空格单独补上：正文换行、中文排版都可能会用到
    seen.add(" ")
    seen.add("\u3000")

    others = sorted(ch for ch in seen if ch > "\x7e" or ch < " ")
    charset = ASCII + "".join(others)
    return charset, stats


def find_font_source(item: dict) -> Path | None:
    custom = os.environ.get(item["env"])
    if custom:
        path = Path(custom)
        if path.is_file():
            return path
        print(f"  ! 环境变量 {item['env']} 指向的文件不存在：{path}")
    for candidate in item["candidates"]:
        path = Path(candidate)
        if path.is_file():
            return path
    return None


def human(size: int) -> str:
    return f"{size / 1024:.0f} KB" if size >= 1024 else f"{size} B"


def main() -> int:
    parser = argparse.ArgumentParser(description="重新生成中文字体子集")
    parser.add_argument("--check", action="store_true", help="只扫描并报告，不生成文件")
    args = parser.parse_args()

    charset, stats = collect_chars()
    if not charset:
        print("没有扫描到任何字符，检查一下源文件路径。")
        return 1

    print("扫描结果：")
    for name, count in stats.items():
        print(f"  {name:<22} {count:>5} 个不同字符")
    print(f"  {'合并后子集':<20} {len(charset):>5} 个字符\n")

    old_charset = GLYPHS.read_text(encoding="utf-8") if GLYPHS.is_file() else ""
    added = sorted(set(charset) - set(old_charset))
    removed = sorted(set(old_charset) - set(charset))
    if added:
        print(f"新增 {len(added)} 个字：{''.join(added[:60])}{'…' if len(added) > 60 else ''}")
    if removed:
        print(f"移除 {len(removed)} 个不再使用的字（正常现象）")
    if not added and not removed:
        print("子集没有变化。")

    if args.check:
        print("\n--check 模式：只报告，未写入任何文件。")
        return 0

    GLYPHS.parent.mkdir(parents=True, exist_ok=True)
    GLYPHS.write_text(charset, encoding="utf-8")
    print(f"\n已写入 {GLYPHS.relative_to(ROOT)}（{len(charset)} 个字符）\n")

    try:
        import fontTools  # noqa: F401
    except ImportError:
        print("缺少依赖 fontTools。先装一次，再重新运行：")
        print("    pip install fonttools brotli")
        return 1

    failed = False
    print("开始生成 woff2：")
    for item in FONTS:
        source = find_font_source(item)
        output = item["output"]
        if source is None:
            print(f"  ✗ {output.name}：找不到源字体，请设置环境变量 {item['env']}，")
            print(f"    或到 {item['download']} 下载 NotoSansSC-VF.ttf / NotoSerifSC-VF.ttf")
            failed = True
            continue

        before = output.stat().st_size if output.is_file() else 0
        command = [
            sys.executable,
            "-m",
            "fontTools.subset",
            str(source),
            f"--text-file={GLYPHS}",
            "--flavor=woff2",
            f"--output-file={output}",
            "--no-hinting",
            "--desubroutinize",
        ]
        result = subprocess.run(command, capture_output=True, text=True)
        if result.returncode != 0:
            print(f"  ✗ {output.name} 生成失败：")
            print("    " + (result.stderr or result.stdout).strip().replace("\n", "\n    "))
            failed = True
            continue

        after = output.stat().st_size
        delta = f"{(after - before) / before * 100:+.1f}%" if before else "新建"
        print(f"  ✓ {output.name:<24} {human(before):>8} → {human(after):>8}  {delta}")

    print("\n完成。" if not failed else "\n有字体没能生成，见上面的提示。")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
