"""Import a feature's translations from a pinned main revision into Tauri."""
import argparse
import json
import re
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--ref", required=True)
parser.add_argument("--prefix", required=True)
parser.add_argument("--target-prefix")
parser.add_argument("--parameter", default="transform")
parser.add_argument("--destination", default="TauriApp/src/i18n/locales")
parser.add_argument("--keys", help="Optional comma-separated subset of source keys")
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
pattern = re.compile(r'^("(?:[^"\\]|\\.)*")\s*=\s*("(?:[^"\\]|\\.)*")\s*;', re.MULTILINE)
parameters = args.parameter.split(",")
selected = set(args.keys.split(",")) if args.keys else None


def convert(value):
    position = 0

    def replace(match):
        nonlocal position
        position += 1
        index = int(match[1]) if match[1] else position
        if index > len(parameters):
            raise ValueError("Missing parameter name for " + value)
        return "{" + parameters[index - 1] + "}"

    return re.sub(r'%(?:(\d+)\$)?(?:@|(?:ll|l)?[du])', replace, value)


tables = []
for path in sorted((root / args.destination).glob("*.json")):
    source = subprocess.check_output([
        "git", "show", f"{args.ref}:Sources/Resources/{path.stem}.lproj/Localizable.strings",
    ], cwd=root).decode("utf-8-sig")
    additions = {(args.target_prefix or args.prefix) + json.loads(key)[len(args.prefix):]: convert(json.loads(value))
                 for key, value in pattern.findall(source) if json.loads(key).startswith(args.prefix)
                 and (selected is None or json.loads(key) in selected)}
    if not additions:
        raise ValueError(f"No matching translations for {path.stem}")
    tables.append((path, additions))
keys = set(tables[0][1])
for path, additions in tables:
    if set(additions) != keys:
        raise ValueError(f"Inconsistent source keys: {path.stem}")
    if any(re.search(r'%(?:\d+\$)?(?:@|(?:ll|l)?[du])', value) for value in additions.values()):
        raise ValueError(f"Unconverted placeholders: {path.stem}")
for path, additions in tables:
    values = json.loads(path.read_text(encoding="utf-8"))
    values.update(additions)
    path.write_text(json.dumps(values, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Imported {len(keys)} keys into {len(tables)} languages from {args.ref}")
