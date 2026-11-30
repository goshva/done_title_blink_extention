
#!/usr/bin/env bash
set -euo pipefail

ICON_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE="$ICON_DIR/android-chrome-512x512.png"

if [[ ! -f "$SOURCE" ]]; then
    echo "ERROR: Не найден $SOURCE"
    exit 1
fi

PYTHON=$(command -v py || command -v python || true)

if [[ -z "$PYTHON" ]]; then
    echo "ERROR: Python не найден"
    exit 1
fi

"$PYTHON" -c '
from PIL import Image
from pathlib import Path
import sys

source = Path(sys.argv[1])
icon_dir = source.parent

image = Image.open(source).convert("RGBA")

for size in (128, 48, 16):
    output = icon_dir / f"icon{size}.png"
    resized = image.resize((size, size), Image.Resampling.LANCZOS)
    resized.save(output, "PNG")
    print(f"Updated: {output.name} ({size}x{size})")
' "$SOURCE"

echo "Все иконки успешно обновлены."
