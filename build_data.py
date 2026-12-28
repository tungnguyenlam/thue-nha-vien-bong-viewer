#!/usr/bin/env python3
"""Turn the private survey CSV into the public data.js used by the page.

Usage: ./build_data.py path/to/du-lieu-khao-sat.csv

Only whitelisted fields are exported. Poster names, phone numbers, profile
links and free-text notes stay in the private CSV.
"""
import csv
import datetime
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent

# Reposts of a flat that is already in the sample: {repost: original}.
DUPLICATES = {"B19": "B01", "B23": "B22", "B24": "B22"}
NOT_FLATS = {"nha_nguyen_can", "phong_tro"}

# Straight-line metres from the middle of CC Viện Bỏng (OpenStreetMap, 12/2026),
# matched against the CSV place name; the first hit wins. None = beyond 300 m.
NEIGHBOURS = [
    (r"Skyline|Mipec|Viện 103|Quân Y|BV103", None),       # 500 m to 3 km
    (r"CT6", None),                                    # about 830 m
    (r"Hemi|BMM|CT12|Nam Xa La|Mậu Lương", None),      # 360 to 430 m
    (r"Xa La.*CT5", 150),
    (r"Xa La.*CT1", 200),
    (r"Xa La.*CT2", 250),
    (r"Xa La.*(CT[34]|tòa 4)", 300),
    (r"^Xa La", 300),                                  # tower not named
]
# Use the first radius; widen to the second if it holds too few priced neighbours.
RADII = (200, 300)
MIN_NEIGHBOURS = 5
FURNITURE = {"Co_ban": "basic", "DHBD": "full", "ĐHBĐ": "full", "Full": "full"}


def number(text):
    """Return a float only for a clean number ('inbox', 'Chưa rõ' -> None)."""
    return float(text) if re.fullmatch(r"\d+(\.\d+)?", text.strip()) else None


def place(text):
    """'Viện Bỏng (CT1)' -> 'Viện Bỏng CT1'; other bracketed notes are dropped."""
    name = re.split(r"[(,]", text)[0].strip()
    block = re.search(r"\b(CT\d\w?|D3-C1|8B1|tầng \d+|tòa 4\w)\b", text)
    if block and block.group(1) not in name:
        name = f"{name} {block.group(1)}"
    return name


def furniture(text):
    if text.startswith("Full NT mới"):
        return "new"
    return FURNITURE.get(text.split()[0])


def post_link(url):
    """Keep group post links; personal-profile URLs would identify the poster."""
    return url if url.startswith("https://www.facebook.com/groups/") else None


def distance(row):
    """Metres from Viện Bỏng, or None when the flat is too far to compare."""
    if row["loai_mau"] == "cung_khu":
        return 0
    for pattern, metres in NEIGHBOURS:
        if re.search(pattern, row["du_an_toa"]):
            return metres
    print(f"warning: {row['ma_bai']} left out, no distance for {row['du_an_toa']!r}")
    return None


def is_priced_neighbour(item):
    return item["group"] == "near" and item["price"] and not item["duplicateOf"]


def listing(row, photos):
    code = row["ma_bai"]
    date = re.search(r"\d{4}-\d{2}(-\d{2})?", row["ngay_dang"])
    return {
        "id": code,
        "date": date.group(0) if date else None,
        "place": place(row["du_an_toa"]),
        "group": "vb" if row["loai_mau"] == "cung_khu" else "near",
        "distance": distance(row),
        "towerUnknown": bool(re.match(r"Xa La(?!.*(CT\d|tòa 4))", row["du_an_toa"])),
        "duplicateOf": DUPLICATES.get(code),
        "area": number(row["dien_tich_m2"]),
        "beds": number(row["so_pn"]),
        "furniture": furniture(row["noi_that"]),
        "price": number(row["gia_thue_trieu"]),
        "link": post_link(row["link_bai"]),
        "photos": [f"img/{name}" for name in photos.get(code, [])],
    }


def main(source):
    manifest = ROOT / "img" / "manifest.json"
    photos = json.loads(manifest.read_text()) if manifest.exists() else {}
    with open(source, encoding="utf-8-sig", newline="") as handle:
        flats = [listing(row, photos) for row in csv.DictReader(handle)
                 if row["loai_mau"] not in NOT_FLATS]

    near = [f for f in flats if is_priced_neighbour(f) and f["distance"] is not None]
    enough = sum(f["distance"] <= RADII[0] for f in near) >= MIN_NEIGHBOURS
    radius = RADII[0] if enough else RADII[1]
    rows = [f for f in flats if f["distance"] is not None and f["distance"] <= radius]
    inner = sum(f["distance"] <= RADII[0] for f in near)

    text = json.dumps(rows, ensure_ascii=False, indent=1)
    public_text = re.sub(r'"link": "[^"]*"', "", text)  # post ids are long digit runs
    if re.search(r"0\d{3}[ .]?\d{3}[ .]?\d{3}", public_text) or "/user/" in text:
        sys.exit("Refusing to write: a phone number or profile link slipped through.")

    today = datetime.date.today().isoformat()
    (ROOT / "data.js").write_text(
        f'window.UPDATED = "{today}";\nwindow.RADIUS = {radius};\n'
        f'window.NEAR_INSIDE_200 = {inner};\nwindow.LISTINGS = {text};\n', encoding="utf-8")
    priced = sum(1 for r in rows if r["price"] and not r["duplicateOf"])
    print(f"data.js: {len(rows)} rows within {radius} m, {priced} priced unique flats")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
