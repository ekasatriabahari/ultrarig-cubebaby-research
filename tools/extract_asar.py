import json, struct, sys
from pathlib import Path

source = Path(sys.argv[1] if len(sys.argv) > 1 else "resources/app.asar")
target = Path(sys.argv[2] if len(sys.argv) > 2 else "app-extracted")
with source.open("rb") as f:
    a, header_size, c, json_size = struct.unpack("<4I", f.read(16))
    if a != 4 or header_size != c + 4 or c < json_size + 4:
        raise ValueError("Invalid ASAR header")
    header = json.loads(f.read(json_size))
    data_start = 8 + header_size
    root = target.resolve()
    def extract(entries, prefix=Path()):
        for name, entry in entries.items():
            rel = prefix / name
            out = (root / rel).resolve()
            if not out.is_relative_to(root):
                raise ValueError("Unsafe path: " + str(rel))
            if "files" in entry:
                extract(entry["files"], rel)
            elif entry.get("unpacked") or "link" in entry:
                raise ValueError("Unsupported entry: " + str(rel))
            else:
                f.seek(data_start + int(entry["offset"]))
                data = f.read(entry["size"])
                if len(data) != entry["size"]:
                    raise ValueError("Truncated file: " + str(rel))
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_bytes(data)
    extract(header["files"])
