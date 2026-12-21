"""Build a local validation manifest from six original FMPD TIFF files."""
import argparse
import csv
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Folder containing FMPD TIFF files")
    args = parser.parse_args()
    out = ROOT / ".runtime" / "fmpd"
    out.mkdir(parents=True, exist_ok=True)
    with (ROOT / "data/manifests/FMPD-image-split.csv").open(encoding="utf-8-sig") as stream:
        rows = {int(row["image_id"]): row for row in csv.DictReader(stream) if row["split"] == "val"}
    items = []
    for index in (2, 23, 26, 66, 86, 115):
        row = rows[index]
        dest = out / f"fmpd-{index}.png"
        with Image.open(args.directory / row["file_name"]) as image:
            image.convert("RGB").save(dest)
        items.append({
            "id": dest.stem, "kind": "positive", "source": "FMPD val " + row["file_name"],
            "file": dest.relative_to(ROOT).as_posix(), "synthetic": False,
            "truth": {"targets": int(row["phytoplankton_boxes"])},
        })
    fixtures = json.loads((ROOT / "samples/manifest.json").read_text(encoding="utf-8"))
    items.extend(item for item in fixtures if item["kind"] == "negative")
    (out / "manifest.json").write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
