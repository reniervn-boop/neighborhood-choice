#!/usr/bin/env python3
"""
Turn the IEC's elected-councillor spreadsheet into the JSON the app ships.

    python3 scripts/build-councillors.py "/path/to/Final List of Elected Councillors LGE2026.xlsx"

Source: the IEC's "Final List of Elected Councillors LGE2026" workbook,
supplied by the committee on 2026-12-06. It is a public record of who was
elected. It carries NO phone numbers and NO email addresses, so nothing in the
app may claim to have them on the strength of this file. It also carries no
suburb names — only ward numbers — so "the councillor for Sundowner" cannot be
answered from it without a separate suburb-to-ward mapping.

Python rather than Node because BUILD-CONTRACT.md forbids adding npm
dependencies and there is no xlsx reader in the project; openpyxl is already
on this machine and this is a build-time script, not app code.

Why split by province rather than one file: the national list is ~1 MB of
JSON. On a suburb app, on a phone, on South African mobile data, that is not a
reasonable download so somebody can look up one name. Each province is fetched
only when searched. Gauteng, the one that matters here, is ~119 KB.

The "Ward \\ List Order" column is NOT a ward number. It is either `PR(n)` for
a proportional-representation seat, or a full ward id like 79800134 where 798
is the municipality code and the remainder is the ward — 134. Read as a ward
number directly it gives nonsense.
"""
import json
import os
import re
import sys

import openpyxl

PROVINCE_CODES = {
    "Eastern Cape": "EC",
    "Free State": "FS",
    "Gauteng": "GP",
    "KwaZulu-Natal": "KZN",
    "Limpopo": "LIM",
    "Mpumalanga": "MP",
    "North West": "NW",
    "Northern Cape": "NC",
    "Western Cape": "WC",
}

OUT_DIR = os.path.join("public", "data", "councillors")


def title_case(value) -> str:
    """Title Case, because the sheet shouts every field in capitals."""
    text = str(value or "").lower()
    return re.sub(r"(^|[\s'-])([a-z])", lambda m: m.group(1) + m.group(2).upper(), text).strip()


# Party names the title-caser gets wrong. A party's own spelling of its own
# name is not a style choice we get to make, and "Actionsa" on a councillor
# card looks like the app does not know what it is talking about.
PARTY_SPELLINGS = {
    "Actionsa": "ActionSA",
    "Good": "GOOD",
    "Onafhanklik": "Onafhanklik",
    "Baagi": "BAAGI",
    "Dbokke": "DBOKKE",
}

# Lower-cased inside a name, never as the first word.
SMALL_WORDS = {"Of", "And", "The", "For", "In", "On", "To", "A"}


def party_name(value) -> str:
    name = title_case(value)
    if name in PARTY_SPELLINGS:
        return PARTY_SPELLINGS[name]
    words = name.split(" ")
    fixed = [words[0]] + [w.lower() if w in SMALL_WORDS else w for w in words[1:]]
    return " ".join(fixed)


def ward_number(raw, seat_type):
    """A ward number from 79800134, or None for a PR seat."""
    if "Ward" not in str(seat_type or ""):
        return None
    digits = re.sub(r"\D", "", str(raw or ""))
    if len(digits) < 4:
        return None
    try:
        n = int(digits[3:])
    except ValueError:
        return None
    return n if n > 0 else None


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/build-councillors.py <path-to-xlsx>", file=sys.stderr)
        return 1

    wb = openpyxl.load_workbook(sys.argv[1], read_only=True)
    rows = list(wb["Full List"].iter_rows(values_only=True))
    header = [str(c or "").strip() for c in rows[0]]
    col = {name: i for i, name in enumerate(header)}

    by_province: dict[str, list[dict]] = {}
    ward_seats = 0

    for row in rows[1:]:
        province = str(row[col["Province"]] or "").strip()
        code = PROVINCE_CODES.get(province)
        if not code:
            continue

        seat = str(row[col["SeatType"]] or "").strip()
        ward = ward_number(row[col["Ward \\ List Order"]], seat)
        if ward is not None:
            ward_seats += 1

        name = f"{title_case(row[col['Full Name']])} {title_case(row[col['Surname']])}"
        by_province.setdefault(code, []).append(
            {
                "name": re.sub(r"\s+", " ", name).strip(),
                "party": party_name(row[col["Party"]]),
                "municipality": str(row[col["Municipality"]] or "").strip(),
                "ward": ward,
                "seat": seat,
            }
        )

    os.makedirs(OUT_DIR, exist_ok=True)
    index = []
    for code, people in sorted(by_province.items()):
        people.sort(key=lambda c: (c["municipality"], c["ward"] if c["ward"] else 9999, c["name"]))
        blob = json.dumps(people, separators=(",", ":"), ensure_ascii=False)
        with open(os.path.join(OUT_DIR, f"{code}.json"), "w", encoding="utf-8") as fh:
            fh.write(blob)
        kb = round(len(blob.encode("utf-8")) / 1024)
        index.append({"code": code, "count": len(people), "kb": kb})
        print(f"{code:<4} {len(people):>5} councillors  {kb} KB")

    with open(os.path.join(OUT_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, separators=(",", ":"))

    print(f"\n{len(rows) - 1} rows in, {ward_seats} ward seats, {len(by_province)} provinces out.")

    # ── The one thing the app hard-codes: Johannesburg ward councillors ──────
    # The ward selector and every escalation ticket need a councillor name for
    # a ward WITHOUT a network fetch. ~8 KB, and it is the difference between a
    # ticket naming the right councillor and one saying "not on file".
    jhb = sorted(
        (c for c in by_province.get("GP", []) if "Johannesburg" in c["municipality"] and c["ward"]),
        key=lambda c: c["ward"],
    )
    lines = "\n".join(
        f'  {c["ward"]}: {{ name: {json.dumps(c["name"])}, party: {json.dumps(c["party"])} }},'
        for c in jhb
    )
    with open(os.path.join("lib", "data", "jhbWardCouncillors.ts"), "w", encoding="utf-8") as fh:
        fh.write(
            '/**\n'
            ' * Every City of Johannesburg ward councillor, by ward number.\n'
            ' *\n'
            ' * GENERATED — do not edit by hand. Run:\n'
            ' *   python3 scripts/build-councillors.py <IEC xlsx>\n'
            ' *\n'
            ' * Source: the IEC\'s "Final List of Elected Councillors LGE2026". It records\n'
            ' * who was elected and nothing more: there are NO phone numbers or email\n'
            ' * addresses in it, and none may be inferred from it.\n'
            ' */\n\n'
            'export interface WardCouncillor {\n'
            '  name: string;\n'
            '  party: string;\n'
            '}\n\n'
            'export const JHB_WARD_COUNCILLORS: Record<number, WardCouncillor> = {\n'
            f'{lines}\n'
            '};\n\n'
            'export function jhbCouncillorFor(ward: number): WardCouncillor | null {\n'
            '  return JHB_WARD_COUNCILLORS[ward] ?? null;\n'
            '}\n'
        )
    print(f"lib/data/jhbWardCouncillors.ts — {len(jhb)} Johannesburg wards")
    return 0


if __name__ == "__main__":
    sys.exit(main())
