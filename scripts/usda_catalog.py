"""Build the local search index from USDA FoodData Central SR Legacy (April 2018).
Usage: python3 scripts/usda_catalog.py /path/to/FoodData_Central_sr_legacy_food_csv_2018-04.zip
Source: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
"""
import csv
import io
import json
from pathlib import Path
import re
import sys
import zipfile

archive = zipfile.ZipFile(sys.argv[1])


def rows(table):
    path = next(n for n in archive.namelist() if n.endswith("/" + table + ".csv"))
    with archive.open(path) as data:
        yield from csv.DictReader(io.TextIOWrapper(data, encoding="utf-8-sig"))


def number(raw):
    value = float(raw)
    return int(value) if value.is_integer() else value


# kcal, protein, carbohydrate, fat, sodium (mg), sugars, fiber, saturated fat
nutrients = ["1008", "1003", "1005", "1004", "1093", "2000", "1079", "1258"]
foods = {}
for row in rows("food"):
    name = re.sub(r" \(Includes foods for USDA.*?Program\)", "", row["description"], flags=re.I)
    foods[row["fdc_id"]] = [name.strip(), [None] * len(nutrients), []]
for row in rows("food_nutrient"):
    key = row["nutrient_id"]
    if key in nutrients and row["amount"]:
        foods[row["fdc_id"]][1][nutrients.index(key)] = number(row["amount"])
for row in rows("food_portion"):
    unit = row["modifier"].strip()
    if not unit or not row["amount"] or not row["gram_weight"] or "NLEA" in unit:
        continue
    grams = number(row["gram_weight"])
    if grams <= 0:
        continue
    label = f'{number(row["amount"])} {unit}'
    if row["fdc_id"] in ("173944", "171688", "171287"):
        noun = {"173944": "banana", "171688": "apple", "171287": "egg"}[row["fdc_id"]]
        label = re.sub(r"((?:extra )?(?:small|medium|large|jumbo))(?: \(.*\))?$", r"\1 " + noun, label)
    foods[row["fdc_id"]][2].append([label, grams])

output = []
for key, (name, values, portions) in foods.items():
    if None in values[:4]:
        continue
    if key in ("173944", "171688"):
        portions.sort(key=lambda p: not p[0].startswith("1 medium"))
    output.append([int(key), name, values, portions])
path = Path(__file__).resolve().parents[1] / "public" / "usda-sr-2018.json"
with path.open("w") as file:
    file.write("[\n" + ",\n".join(json.dumps(item, separators=(",", ":")) for item in output) + "\n]\n")
print(len(output), "foods")
