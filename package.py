"""Build the portable, offline Netform release from an explicit file list."""
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZipFile, ZIP_DEFLATED
import os

ROOT = Path(__file__).resolve().parent
NAMES = """
.gitignore Netform.html README.md DESIGN-BRIEF.md CONFIG-IMPORT.md CONFIG-EXPORT.md MAINTENANCE.md
package.json package-lock.json build.mjs serve.mjs catalog-check.mjs package.py
src/Configurations.jsx src/generate.mjs src/device-profiles.mjs
src/render-config.mjs src/config-package.mjs tests/config.test.mjs tests/config-browser.mjs
src/App.jsx src/Art.jsx src/Canvas.jsx src/Floor.jsx src/Library.jsx
src/Planning.jsx src/Review.jsx src/Tools.jsx src/catalog.mjs src/compare.mjs
src/compatibility.json src/engine.mjs src/expansion.mjs src/export.mjs
src/geometry.mjs src/model.mjs src/network.mjs src/review-copy.mjs
src/settings.mjs src/shared.jsx src/style.css src/vlan.mjs src/wireless.mjs
src/Importer.jsx src/config-read.mjs src/import-demo.mjs src/import-review.mjs
src/reconstruct.mjs src/source.mjs tests/import.test.mjs tests/import-browser.mjs
tests/browser.mjs tests/engine.test.mjs tests/planning-browser.mjs
tests/planning.test.mjs tests/server.mjs tests/shots.mjs
""".split()
for design in ("Office", "PoP", "Wi-Fi Office"):
    for suffix in (".json", " - Inventory.csv", " - Review.txt"):
        NAMES.append("examples/" + design + suffix)
NAMES.extend("examples/" + name for name in (
    "Office.png", "Office.svg", "PoP.png", "PoP - Mobile failure.txt",
    "Configuration Lab.zip", "Configuration Lab.json", "Configuration changes.png",
    "Device configurations.png", "Configuration settings.png",
    "Import configs.png", "Connection preview.png", "Import findings.png",
    "Imported topology.png", "Imported.json", "Imported - Review.txt", "Paired VPN.json",
    "configs/core-west.cfg", "configs/edge-north.set", "configs/access-east.cfg",
    "configs/access-south.json",
    "Failure drill.png", "Floor plan.png", "Floor plan.svg",
))


def package():
    for name in NAMES:
        file = ROOT / name
        if not file.is_file() or file.resolve() != file:
            raise ValueError(f"Missing or linked release file {name}")
    destination = ROOT / "Netform.zip"
    with NamedTemporaryFile(prefix=".netform-", dir=ROOT, delete=False) as f:
        staged = Path(f.name)
    try:
        with ZipFile(staged, "w", ZIP_DEFLATED, compresslevel=9) as archive:
            for name in NAMES:
                archive.write(ROOT / name, "Netform/" + name)
        with ZipFile(staged) as archive:
            if archive.testzip() or len(archive.namelist()) != len(set(NAMES)):
                raise ValueError("Release archive failed its integrity check.")
            for name in NAMES:
                if archive.read("Netform/" + name) != (ROOT / name).read_bytes():
                    raise ValueError(f"Changed during packaging: {name}")
        os.replace(staged, destination)
    finally:
        staged.unlink(missing_ok=True)
    print(f"Verified {len(NAMES)} files in {destination.name} ({destination.stat().st_size:,} bytes)")


if __name__ == "__main__":
    package()
