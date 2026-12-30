"""Usage: python3 scripts/search_foods.py coach-score-items.csv FoodData_Central_branded_food_csv_2026-10-29.zip
See README for download links, attribution and update instructions.
"""
import csv
import gzip
import io
import json
from pathlib import Path
import re
import sys
import unicodedata
import zipfile

root = Path(__file__).resolve().parents[1]


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def clean(text):
    text = " ".join(text.split()).replace("`", "'").replace("’", "'")
    return text.title().replace("'S", "'s") if text.isupper() else text


def quantity(value):
    if not value:
        return None
    n = float(value)
    return int(n) if n.is_integer() else n


def restaurants(path):
    records = {}
    with open(path, encoding="utf-8-sig") as file:
        for row in csv.DictReader(file):
            if row["source"] not in ("official", "curated"):
                continue
            name = row["chain"] + " · " + row["item"]
            values = [quantity(row[key]) for key in
                      ("calories", "protein_g", "carbs_g", "fat_g", "sodium_mg", "fiber_g")]
            if None in values[:4] or any(n is not None and n < 0 for n in values):
                continue
            records.setdefault(name, [name, values, row["verified"] == "yes"])
    # US menu spot checks, documented in README. Keep these marked as estimates.
    updates = {
        "McDonald's · Big Mac": [580, 25, 45, 34, 1060, 3],
        "McDonald's · McChicken": [390, 14, 38, 21, 560, 1],
        "McDonald's · Filet-O-Fish": [380, 16, 38, 19, 580, 2],
        "McDonald's · Double Cheeseburger": [440, 25, 34, 24, 1120, 1],
        "Taco Bell · Crunchwrap Supreme": [530, 15, 74, 20, 1210, 6],
    }
    for name, values in updates.items():
        if name in records and not records[name][2]:
            records[name][1] = values
    (root / "public/menus-2026.json").write_text(encode(list(records.values())) + "\n")
    print(len(records), "menu items", flush=True)


def rows(table):
    path = next(n for n in archive.namelist() if n.endswith("/" + table + ".csv"))
    with archive.open(path) as data:
        reader = csv.reader(io.TextIOWrapper(data, encoding="utf-8-sig"))
        next(reader)
        yield from reader


def normalize(text):
    plain = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", " ", plain.replace("'", "")).strip()


def brands():
    products = {}
    for r in rows("branded_food"):
        if r[15] not in ("United States", "US") or r[16] or not r[4]:
            continue
        code = r[4].lstrip("0")
        if code not in products or int(r[0]) > int(products[code][0]):
            products[code] = (r[0], clean(r[2] or r[1]), quantity(r[7]), r[8].lower(), clean(r[9]))
    selected = {item[0]: item[1:] for item in products.values()}
    del products
    items = {}
    for r in rows("food"):
        if r[0] not in selected or not r[2].strip():
            continue
        brand, size, unit, label = selected[r[0]]
        name = clean(r[2])
        brand = brand.strip("[]")
        if brand and not normalize(name).startswith(normalize(brand)):
            name = brand + " · " + name
        unit = {"grm": "g", "mlt": "ml"}.get(unit, unit)
        if unit not in ("ml", "g") or not size or size <= 0:
            continue
        size = quantity(round(size, 3))
        if not size:
            continue
        portion = f"{size} {unit}"
        label = re.sub(r"\bOnz\b", "oz", label, flags=re.I)
        label = re.sub(r"\(\s*" + re.escape(str(size)) + r"\s*" + unit + r"\s*\)$", "", label, flags=re.I).strip()
        if label.lower() in ("amount per serving", "per serving", "per container"):
            label = ""
        if label and normalize(label) != normalize(portion):
            portion = f"{label} ({portion})"
        items[r[0]] = [name, portion, size, [None]*9]
    del selected
    print(len(items), "products before filtering nutrition", flush=True)
    keys = {k:i for i,k in enumerate(("1008","1003","1005","1004","1093","2000","1079","1258","1235"))}
    for r in rows("food_nutrient"):
        if r[2] in keys and r[1] in items and r[3]:
            item = items[r[1]]
            n = round(float(r[3])*item[2]/100, 2)
            if n >= 0:
                item[3][keys[r[2]]] = int(n) if n.is_integer() else n
    seen = set()
    with gzip.GzipFile(root / "data/brands-2026.tsv.gz", "wb", mtime=0, compresslevel=5) as out:
        for key, (name, portion, _, values) in items.items():
            if None in values[:4] or (name, portion) in seen:
                continue
            seen.add((name, portion))
            out.write((normalize(name)+"\t"+encode([int(key),name,portion,values])+"\n").encode())
    print(len(seen), "branded foods")


restaurants(sys.argv[1])
if len(sys.argv) > 2:
    with zipfile.ZipFile(sys.argv[2]) as archive:
        brands()
