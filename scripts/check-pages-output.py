"""Verify the actual Pages build without fetching any URL or deploying anything."""
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
SITE = Path(sys.argv[1]).resolve()
ORIGIN = "https://shinyuuan.jp"
EXTRA = {"404.html", "booking.html", "company.html", "privacy.html", "yoyaku.html"}


def require(condition, message):
    if not condition:
        sys.exit("Pages check failed: " + message)


def local_file(page, href):
    url = urlsplit(urljoin(ORIGIN + "/" + page, href))
    if url.hostname != "shinyuuan.jp":
        return None
    path = unquote(url.path).lstrip("/")
    return path + "index.html" if not path or path.endswith("/") else path


class References(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ("href", "src", "poster", "action") and value:
                check_ref(self.page, value)


def check_ref(page, value):
    target = local_file(page, value)
    if target is not None:
        require(target in actual, f"{page} -> {target}")


require((ROOT / "CNAME").read_text().strip() == "shinyuuan.jp", "custom domain source")
require(SITE.is_dir() and SITE != ROOT, "missing or invalid build directory")
actual = set()
for file in SITE.rglob("*"):
    require(not file.is_symlink(), f"unexpected symlink {file}")
    if file.is_file():
        actual.add(file.relative_to(SITE).as_posix())

sitemap = ET.parse(ROOT / "sitemap.xml")
locations = [el.text for el in sitemap.findall("{*}url/{*}loc")]
require(len(locations) == 22 and all(u.startswith(ORIGIN + "/") for u in locations), "sitemap URLs")
indexed = {local_file("", u) for u in locations}
require(len(indexed) == 22 and not indexed & EXTRA, "sitemap coverage")
pages = indexed | EXTRA
resources = {p.relative_to(ROOT).as_posix() for folder in ("assets", "data")
             for p in (ROOT / folder).rglob("*") if p.is_file()}
expected = pages | resources | {"sitemap.xml", "robots.txt"}
# Pages may add its own theme stylesheet or omit the domain marker and root README.
unexpected = actual - expected - {"assets/css/style.css", "CNAME", "README.md"}
require(not unexpected, f"non-production files {sorted(unexpected)}")
require(not expected - actual, f"missing files {sorted(expected - actual)}")
for name in sorted(actual):
    require(not re.search(r"(^|/)(scripts|docs|fixtures|tests?)(/|$)|\.(gs|py|cmd|mjs|bat|sh|yml|zip)$", name, re.I), name)
    path = SITE / name
    if name in expected or name == "CNAME":
        require((ROOT / name).read_bytes() == path.read_bytes(), f"changed file {name}")
    if name in pages:
        source = path.read_text(encoding="utf-8")
        require(not re.search(r"scripts/fixtures|REVIEW ONLY|mock-submission|serve-menu-review", source, re.I), name)
        if name == "booking.html":
            require('name="robots" content="noindex,follow"' in source, "booking robots")
        parser = References()
        parser.page = name
        parser.feed(source)
        parser.close()
    if name in expected and path.suffix in (".css", ".html"):
        css = path.read_text(encoding="utf-8")
        if path.suffix == ".html":
            css = "\n".join(re.findall(r"<style\b[^>]*>(.*?)</style>", css, re.I | re.S))
        for ref in re.findall(r'''(?<![\w-])url\(\s*["']?([^"')]+)''', css, re.I):
            check_ref(name, ref.strip())

print(f"Pages PASS: {len(actual)} files, 22 sitemap pages, 5 unlisted pages, {len(resources)} assets/data, robots + sitemap.")
print("Unlisted verified:", ", ".join(sorted(EXTRA)))
print("Zero internal scripts, fixtures, docs or unexpected files. CNAME source verified.")
