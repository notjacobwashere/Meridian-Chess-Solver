"""Build a reproducible Windows update using a clean source tree and pinned dependencies."""

from pathlib import Path
import argparse
import hashlib
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PRODUCT = (ROOT / "PRODUCT").read_text().strip()
ALLOWED = {
    "build.ps1", "PRODUCT", "VERSION", "LOGIC_VERSION", "README.md", "CHANGELOG.md", "LICENSE.md", "PROTOCOL.md", "GUIDE.md",
    "UPDATES.md", "RESEARCH.md", "BENCHMARKS.md", "tools", "tests", "licenses", "src", "benchmarks",
}
if PRODUCT == "Meridian-Chess-Solver":
    ALLOWED.update({"ui", "Meridian Chess Solver.exe",
                    "WebView2Loader.dll", "Microsoft.Web.WebView2.WinForms.dll", "Microsoft.Web.WebView2.Core.dll"})
    REQUIRED = {"ui/workspace.css", "ui/autoplay.js", "ui/board-tools.js", "src/TrackedPlay.cs",
                "ui/index.html", "ui/companion.js", "ui/companion.css", "ui/settings.js", "ui/vision.js", "ui/capture-position.js", "ui/capture.css", "src/Publisher.xml", "Meridian Chess Solver.exe",
                "WebView2Loader.dll", "Microsoft.Web.WebView2.WinForms.dll",
                "Microsoft.Web.WebView2.Core.dll"}
else:
    raise ValueError("Unknown product")


def selected(path):
    parts = path.relative_to(ROOT).parts
    if parts[0] not in ALLOWED or "__pycache__" in parts or not path.is_file():
        return False
    if path.suffix in (".pyc", ".partial", ".log"):
        return False
    if path.suffix.lower() in (".key", ".pem", ".pfx", ".dpapi", ".private", ".pgn", ".fen"):
        raise ValueError(f"Private file in package input: {path.name}")
    return True


def build(dest):
    dest.mkdir(parents=True, exist_ok=True)
    output = dest / "Solver.zip"
    entries = {p.relative_to(ROOT).as_posix(): p for p in ROOT.rglob("*") if selected(p)}
    missing = (REQUIRED | {"VERSION", "LOGIC_VERSION", "PRODUCT", "README.md", "CHANGELOG.md", "LICENSE.md"}) - entries.keys()
    if missing:
        raise ValueError(f"Missing files: {sorted(missing)}")
    with zipfile.ZipFile(output, "w") as archive:
        def add(name, data):
            item = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            item.create_system = 0
            item.external_attr = 0x20
            archive.writestr(item, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)

        checks = []
        for name, file in sorted(entries.items()):
            data = file.read_bytes()
            checks.append(hashlib.sha256(data).hexdigest() + "  " + name)
            add(name, data)
        add("SHA256SUMS.txt", ("\n".join(checks) + "\n").encode())
    with zipfile.ZipFile(output) as archive:
        if archive.testzip():
            raise OSError("ZIP integrity check failed")
    print(output.name, len(entries), "files", hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path, nargs="?", default=ROOT / "dist")
    build(parser.parse_args().directory.resolve())

