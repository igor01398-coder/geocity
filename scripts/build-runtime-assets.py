#!/usr/bin/env python3
"""Build deterministic, display-sized PNG assets for the browser runtime."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
RUNTIME_ROOT = ROOT / "assets" / "runtime"

JOBS = (
    ("terrain/base", "assets/terrain/base", (768, 512), False),
    ("terrain/river", "assets/terrain/river", (768, 512), False),
    ("terrain/coast", "assets/terrain/coast", (768, 512), False),
    ("buildings", "assets/buildings/procedural-3d", (512, 384), False),
    ("portraits/story", "assets/portraits/story", (384, 576), False),
    ("ui/badges", "assets/ui/badges", (128, 128), True),
)


def source_digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def resize_image(source: Path, target: Path, size: tuple[int, int], contain: bool) -> dict:
    with Image.open(source) as opened:
        image = opened.convert("RGBA")
        original_size = image.size
        if contain:
            image.thumbnail(size, Image.Resampling.LANCZOS)
            canvas = Image.new("RGBA", size, (0, 0, 0, 0))
            offset = ((size[0] - image.width) // 2, (size[1] - image.height) // 2)
            canvas.alpha_composite(image, offset)
            image = canvas
        else:
            image = image.resize(size, Image.Resampling.LANCZOS)

        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target, format="PNG", optimize=True, compress_level=9)

    return {
        "file": str(target.relative_to(ROOT)),
        "source": str(source.relative_to(ROOT)),
        "sourceDigest": source_digest(source),
        "sourceSize": list(original_size),
        "runtimeSize": list(size),
        "sourceBytes": source.stat().st_size,
        "runtimeBytes": target.stat().st_size,
    }


def main() -> None:
    records = []
    expected_targets = set()

    for runtime_group, source_group, size, contain in JOBS:
        source_directory = ROOT / source_group
        target_directory = RUNTIME_ROOT / runtime_group
        for source in sorted(source_directory.glob("*.png")):
            target = target_directory / source.name
            expected_targets.add(target)
            records.append(resize_image(source, target, size, contain))

        if target_directory.exists():
            for stale in target_directory.glob("*.png"):
                if stale not in expected_targets:
                    stale.unlink()

    source_bytes = sum(record["sourceBytes"] for record in records)
    runtime_bytes = sum(record["runtimeBytes"] for record in records)
    manifest = {
        "profile": "browser-runtime-v1",
        "assetCount": len(records),
        "sourceBytes": source_bytes,
        "runtimeBytes": runtime_bytes,
        "savedBytes": source_bytes - runtime_bytes,
        "reductionPercent": round((1 - runtime_bytes / source_bytes) * 100, 1),
        "assets": records,
    }
    RUNTIME_ROOT.mkdir(parents=True, exist_ok=True)
    (RUNTIME_ROOT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"Generated {len(records)} runtime assets: "
        f"{source_bytes / 1024 / 1024:.2f} MiB -> {runtime_bytes / 1024 / 1024:.2f} MiB "
        f"({manifest['reductionPercent']}% reduction)."
    )


if __name__ == "__main__":
    main()
