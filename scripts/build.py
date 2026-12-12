#!/usr/bin/env python3
"""Сборка приложения: исходники из src/ -> один файл dist/index.html.

Спецификация: docs/specs/001-platform.md (требования B1-B8).

Использование:
    python scripts/build.py          собрать dist/index.html
    python scripts/build.py --check  проверить, что dist/index.html актуален,
                                     ничего не записывая (код возврата 1, если
                                     файл отсутствует или отличается от сборки)

Как подключаются исходники в src/index.html:
    <link rel="stylesheet" href="...">     -> содержимое вставляется в <style>
    <script src="..."></script>            -> содержимое вставляется в <script>
    <!-- @include html/fragment.html -->   -> вставка HTML-фрагмента
Пути относительно файла, в котором сделана ссылка.
"""

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
DIST = ROOT / "dist"
OUTPUT = DIST / "index.html"
TEMPLATE = "index.html"

BANNER = (
    "<!-- Файл собран скриптом scripts/build.py из исходников в src/. "
    "Не редактировать вручную: изменения будут потеряны при следующей сборке. -->"
)

INCLUDE = re.compile(r"[ \t]*<!--[ \t]*@include[ \t]+([^ \t]+)[ \t]*-->[ \t]*\r?\n?")
STYLESHEET = re.compile(r'<link\s+rel="stylesheet"\s+href="([^"]+)"\s*/?>')
SCRIPT = re.compile(r'<script\s+src="([^"]+)"\s*>\s*</script>')
DOCTYPE = re.compile(r"\s*<!doctype[^>]*>\n?", re.I)

BLOCK = re.compile(r"<(script|style)\b[^>]*>.*?</\1\s*>", re.S | re.I)
SCRIPT_TAG = re.compile(r"<script\b([^>]*)>", re.I)
LINK_TAG = re.compile(r"<link\b([^>]*)>", re.I)
ATTRIBUTE = re.compile(r"""\b(?:src|href)\s*=\s*(["'])(.*?)\1""", re.I | re.S)
CSS_URL = re.compile(r"""url\(\s*(["']?)(.*?)\1\s*\)""", re.I | re.S)
EXTERNAL_URL = re.compile(r"https?://", re.I)


class BuildError(Exception):
    """Ошибка сборки с сообщением для пользователя (B7)."""


def rel(path: Path) -> str:
    """Путь относительно корня репозитория — для сообщений."""
    try:
        return path.resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def read_text(path: Path) -> str:
    try:
        text = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        raise BuildError(f"{rel(path)}: файл не найден") from None
    except UnicodeDecodeError:
        raise BuildError(f"{rel(path)}: файл не является текстом в кодировке UTF-8") from None
    except OSError as exc:
        raise BuildError(f"{rel(path)}: не удалось прочитать файл ({exc.strerror})") from None
    return text.replace("\r\n", "\n")


def resolve(reference: str, owner: Path) -> Path:
    target = (owner.parent / reference).resolve()
    if not target.is_relative_to(SRC.resolve()):
        raise BuildError(f"{rel(owner)}: ссылка «{reference}» ведёт за пределы папки src/")
    return target


def assemble(template: Path, stack: tuple, stats: dict) -> str:
    if template in stack:
        chain = " -> ".join(rel(p) for p in (*stack, template))
        raise BuildError(f"циклическая вставка файлов: {chain}")

    html = read_text(template)
    stack = (*stack, template)

    def include(match: re.Match) -> str:
        stats["html"] += 1
        return assemble(resolve(match.group(1), template), stack, stats)

    def style(match: re.Match) -> str:
        path = resolve(match.group(1), template)
        css = read_text(path)
        if re.search(r"</style", css, re.I):
            raise BuildError(f"{rel(path)}: содержит «</style» — нельзя встроить в <style>")
        stats["css"] += 1
        return "<style>\n" + css.rstrip("\n") + "\n</style>"

    def script(match: re.Match) -> str:
        path = resolve(match.group(1), template)
        js = read_text(path)
        for token in ("</script", "<script", "<!--"):
            if token.lower() in js.lower():
                raise BuildError(
                    f"{rel(path)}: содержит «{token}» — нельзя встроить в <script>"
                )
        stats["js"] += 1
        return "<script>\n" + js.rstrip("\n") + "\n</script>"

    html = INCLUDE.sub(include, html)
    html = STYLESHEET.sub(style, html)
    html = SCRIPT.sub(script, html)
    return html


def check_assembled(html: str) -> None:
    """Все ресурсы должны быть встроены (B7): в шаблоне не осталось внешних ссылок."""
    leftovers = [m.group(0) for m in SCRIPT_TAG.finditer(html) if re.search(r"\bsrc\s*=", m.group(1))]
    leftovers += [m.group(0) for m in LINK_TAG.finditer(html) if re.search(r"\bhref\s*=", m.group(1))]
    leftovers += re.findall(r"<!--\s*@include[^>]*>", html)
    if leftovers:
        raise BuildError("не встроены ресурсы (ссылка не соответствует форме, которую обрабатывает сборка):\n  " + "\n  ".join(leftovers[:10]))


def check_external(html: str) -> None:
    """B8: в собранном файле нет ссылок на внешние ресурсы."""
    problems = []

    match = EXTERNAL_URL.search(html)
    if match:
        line = html.count("\n", 0, match.start()) + 1
        excerpt = html[match.start():].split()[0]
        problems.append(f"строка {line}: {excerpt[:80]!r}")

    markup = BLOCK.sub("", html)
    for pattern, what in ((ATTRIBUTE, "атрибут src/href"), (CSS_URL, "url() в стилях")):
        for match in pattern.finditer(markup):
            value = match.group(2).strip()
            if not value.startswith(("data:", "#")):
                problems.append(f"{what} указывает на ресурс «{value}»")

    for match in BLOCK.finditer(html):
        if match.group(1).lower() == "style":
            for url in CSS_URL.finditer(match.group(0)):
                if not url.group(2).strip().startswith(("data:", "#")):
                    problems.append(f"url() в стилях указывает на «{url.group(2).strip()}»")
            if re.search(r"@import", match.group(0)):
                problems.append("в стилях есть @import")

    if problems:
        raise BuildError("найдены ссылки на внешние ресурсы (B8):\n  " + "\n  ".join(problems[:10]))


def build() -> tuple:
    if not SRC.is_dir():
        raise BuildError("папка src/ не найдена")
    stats = {"html": 0, "css": 0, "js": 0}
    html = assemble(SRC / TEMPLATE, (), stats)

    if not DOCTYPE.match(html):
        raise BuildError(f"src/{TEMPLATE} должен начинаться с <!DOCTYPE html>")
    html = DOCTYPE.sub(lambda m: m.group(0) + BANNER + "\n", html, count=1)

    check_assembled(html)
    check_external(html)
    return html.rstrip("\n") + "\n", stats


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Сборка on-premise приложения в один HTML-файл.")
    parser.add_argument("--check", action="store_true", help="проверить актуальность dist/index.html, ничего не записывая")
    args = parser.parse_args(argv)

    try:
        html, stats = build()
        if args.check:
            current = OUTPUT.read_bytes() if OUTPUT.exists() else None
            if current != html.encode("utf-8"):
                print(f"{OUTPUT.relative_to(ROOT)}: устарел или отсутствует — выполните python scripts/build.py", file=sys.stderr)
                return 1
            print(f"{OUTPUT.relative_to(ROOT)}: актуален")
            return 0

        DIST.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_bytes(html.encode("utf-8"))
        print(f"Собрано: {OUTPUT.relative_to(ROOT)} — {len(html.encode('utf-8')) / 1024:.1f} КБ "
              f"(HTML-фрагментов: {stats['html']}, CSS: {stats['css']}, JS: {stats['js']})")
        return 0
    except BuildError as exc:
        print(f"Ошибка сборки: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
